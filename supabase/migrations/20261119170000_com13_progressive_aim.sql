-- COM-13: Mira Progressiva (Oeste Sombrio 2.0)
-- Persistência autoritativa do estado de mira dentro de mesas.combate_ativo->ordem[*]->action_state->aimState,
-- debitando ações diretamente no ledger único de COM-08 (sem orçamento paralelo e sem canal Realtime extra).
-- ATENÇÃO: Migração exclusivamente LOCAL. NÃO aplicar em Homologação ou Produção sem autorização explícita.

CREATE OR REPLACE FUNCTION public.calcular_dado_mira_combate(
  p_acoes integer,
  p_weapon_category text,
  p_has_scope boolean DEFAULT false
) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_cat text := lower(btrim(coalesce(p_weapon_category, '')));
  v_scope boolean;
  v_max integer;
  v_idx integer;
  v_dice text[] := ARRAY['d4', 'd6', 'd8', 'd10', 'd12'];
BEGIN
  IF v_cat NOT IN ('arma_curta', 'arma_longa') THEN
    RAISE EXCEPTION 'Mirar aplica-se apenas a ataques à distância (arma_curta ou arma_longa)' USING ERRCODE = '22023';
  END IF;

  v_scope := coalesce(p_has_scope, false) AND (v_cat = 'arma_longa');
  v_max := CASE WHEN v_scope THEN 4 ELSE 5 END;

  IF p_acoes IS NULL OR p_acoes < 1 OR p_acoes > v_max THEN
    RAISE EXCEPTION 'Quantidade de ações de mira inválida (%): limite permitido 1..%', p_acoes, v_max USING ERRCODE = '22023';
  END IF;

  -- Arrays em PostgreSQL são 1-based:
  -- Sem luneta: 1->d4(1), 2->d6(2), 3->d8(3), 4->d10(4), 5->d12(5)
  -- Com luneta acoplada em arma longa: 1->d6(2), 2->d8(3), 3->d10(4), 4->d12(5)
  v_idx := CASE WHEN v_scope THEN p_acoes + 1 ELSE p_acoes END;
  RETURN v_dice[v_idx];
END $$;
REVOKE ALL ON FUNCTION public.calcular_dado_mira_combate(integer, text, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.gerenciar_mira_combate(
  p_mesa_id uuid,
  p_combate_id uuid,
  p_token_id uuid,
  p_operacao text,
  p_op_id text,
  p_weapon_category text DEFAULT NULL,
  p_weapon_id text DEFAULT NULL,
  p_weapon_name text DEFAULT NULL,
  p_has_scope boolean DEFAULT false,
  p_elevated_position boolean DEFAULT false,
  p_target_token_id uuid DEFAULT NULL,
  p_roll_meta jsonb DEFAULT NULL,
  p_mapa_id uuid DEFAULT NULL,
  p_round integer DEFAULT NULL,
  p_expected_combat_version bigint DEFAULT NULL,
  p_expected_action_version bigint DEFAULT NULL,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  mesa_row public.mesas;
  tok public.mesa_tokens;
  target_tok public.mesa_tokens;
  estado jsonb;
  lista jsonb;
  v_item jsonb := NULL;
  v_item_pos integer := -1;
  v_as jsonb;
  v_ledger jsonb;
  v_audit jsonb;
  v_op_results jsonb;
  v_aim jsonb;
  v_gm boolean;
  v_op text := lower(btrim(coalesce(p_operacao, '')));
  v_op_id text := btrim(coalesce(p_op_id, ''));
  v_weapon_cat text := lower(btrim(coalesce(p_weapon_category, '')));
  v_weapon_id text := nullif(btrim(coalesce(p_weapon_id, '')), '');
  v_weapon_name text := nullif(left(btrim(coalesce(p_weapon_name, '')), 120), '');
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 200), '');
  v_phase text;
  v_round integer;
  v_combat_ver bigint;
  v_action_ver bigint;
  v_prev jsonb;
  v_evicted jsonb;
  v_idemp_match boolean;
  v_has_scope_eff boolean := false;
  v_elev_eff boolean := false;
  v_prev_actions integer := 0;
  v_next_actions integer := 0;
  v_max_actions integer := 5;
  v_aim_die text := NULL;
  v_next_aim_die text := NULL;
  v_die_sides integer := 0;
  v_elev_bonus integer := 0;
  v_at_max boolean := false;
  v_spent integer := 0;
  v_reserved integer := 0;
  v_avail integer := 0;
  v_next_seq integer := 1;
  v_safe_roll_meta jsonb := NULL;
  v_now text := to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_out jsonb;
  v_pub jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF v_op_id = '' THEN
    RAISE EXCEPTION 'Identificador único de operação (p_op_id) é obrigatório' USING ERRCODE = '22023';
  END IF;
  IF v_op NOT IN ('invest', 'consume', 'clear') THEN
    RAISE EXCEPTION 'Operação de mira inválida: %', v_op USING ERRCODE = '22023';
  END IF;

  v_gm := public.is_mestre_da_mesa(p_mesa_id);
  IF NOT v_gm AND NOT EXISTS (
    SELECT 1 FROM public.membros_mesa mm WHERE mm.mesa_id = p_mesa_id AND mm.usuario_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Acesso negado a esta mesa' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO mesa_row FROM public.mesas WHERE id = p_mesa_id FOR UPDATE;
  estado := mesa_row.combate_ativo;

  IF estado IS NULL OR NOT coalesce((estado->>'ativo')::boolean, false) THEN
    RAISE EXCEPTION 'Não há combate ativo nesta mesa' USING ERRCODE = '22023';
  END IF;
  IF p_combate_id IS NULL OR p_combate_id::text <> estado->>'id' THEN
    RAISE EXCEPTION 'Identidade do combate não corresponde ao combate ativo' USING ERRCODE = 'PT409';
  END IF;
  IF p_mapa_id IS NOT NULL AND estado->>'mapa_id' IS DISTINCT FROM p_mapa_id::text THEN
    RAISE EXCEPTION 'Operação de mira direcionada a mapa incorreto' USING ERRCODE = '22023';
  END IF;

  v_round := greatest(1, coalesce((estado->>'round')::integer, 1));
  v_combat_ver := coalesce((estado->>'versao')::bigint, 1);

  IF p_round IS NOT NULL AND p_round <> v_round THEN
    RAISE EXCEPTION 'Operação de mira direcionada a rodada obsoleta' USING ERRCODE = 'PT409';
  END IF;

  SELECT * INTO tok FROM public.mesa_tokens WHERE id = p_token_id AND mesa_id = p_mesa_id;
  IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN
    RAISE EXCEPTION 'Combatente não pertence a este combate/mapa' USING ERRCODE = '22023';
  END IF;

  IF NOT v_gm THEN
    IF tok.owner_type <> 'player' OR tok.owner_user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Jogador só pode controlar a mira do próprio personagem' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_target_token_id IS NOT NULL THEN
    SELECT * INTO target_tok FROM public.mesa_tokens WHERE id = p_target_token_id AND mesa_id = p_mesa_id;
    IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND target_tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN
      RAISE EXCEPTION 'Alvo de mira não pertence a este combate/mapa' USING ERRCODE = '22023';
    END IF;
    IF NOT v_gm AND NOT target_tok.visible_to_players AND target_tok.owner_user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Alvo de mira não está visível para este jogador' USING ERRCODE = '42501';
    END IF;
  END IF;

  lista := coalesce(estado->'ordem', '[]'::jsonb);
  SELECT (e.n - 1)::integer, e.item
  INTO v_item_pos, v_item
  FROM jsonb_array_elements(lista) WITH ORDINALITY e(item, n)
  WHERE e.item->>'token_id' = p_token_id::text;

  IF v_item IS NULL THEN
    RAISE EXCEPTION 'Token não participa da ordem de combate' USING ERRCODE = '22023';
  END IF;

  v_as := CASE
    WHEN jsonb_typeof(v_item->'action_state') = 'object'
         AND (v_item->'action_state'->>'round')::integer = v_round
      THEN v_item->'action_state'
    ELSE public.criar_action_state_combate(
      mesa_row,
      NULLIF(estado->>'id', '')::uuid,
      coalesce(NULLIF(estado->>'mapa_id', '')::uuid, tok.mapa_id),
      v_round,
      tok,
      public.normalizar_iniciativa_token(coalesce(v_item->>'current_initiative', v_item->>'iniciativa'))
    )
  END;

  v_action_ver := coalesce((v_as->>'version')::bigint, 1);
  v_op_results := coalesce(v_as->'opResults', '{}'::jsonb);

  -- Idempotência estrita: replay com mesmo p_op_id e mesmo payload retorna resultado já confirmado sem cobrar novamente.
  IF v_op_results ? v_op_id THEN
    v_prev := v_op_results->v_op_id;
    v_idemp_match := (coalesce(v_prev->>'operation', '') = ('aim_' || v_op));
    IF v_idemp_match AND v_op = 'invest' THEN
      v_idemp_match :=
        coalesce(v_prev->>'weaponCategory', '') = v_weapon_cat
        AND coalesce((v_prev->>'hasScope')::boolean, false) = (coalesce(p_has_scope, false) AND v_weapon_cat = 'arma_longa')
        AND coalesce((v_prev->>'elevatedPosition')::boolean, false) = (coalesce(p_elevated_position, false) AND v_weapon_cat = 'arma_longa');
    ELSIF v_idemp_match AND v_op = 'consume' THEN
      v_idemp_match := (v_weapon_cat = '' OR coalesce(v_prev->>'weaponCategory', '') = v_weapon_cat);
    END IF;
    IF NOT coalesce(v_idemp_match, false) THEN
      RAISE EXCEPTION 'Conflito de idempotência: p_op_id (%) já utilizado com payload diferente', v_op_id USING ERRCODE = '22023';
    END IF;
    v_pub := public.obter_combate_publico(p_mesa_id);
    RETURN jsonb_build_object(
      'result', v_prev || jsonb_build_object('idempotentReplay', true),
      'combate', v_pub->'combate',
      'revisao', v_pub->'revisao'
    );
  END IF;

  -- Proteção contra descarte na janela de 64 entradas de opResults (verifica ledger de investimentos).
  SELECT e INTO v_evicted
  FROM jsonb_array_elements(coalesce(v_as->'ledger', '[]'::jsonb)) e
  WHERE e->>'opId' = v_op_id
  LIMIT 1;
  IF v_evicted IS NOT NULL THEN
    IF v_op <> 'invest' OR coalesce(v_evicted->>'actionType', '') <> 'mirar' THEN
      RAISE EXCEPTION 'Conflito de idempotência: p_op_id (%) já utilizado em outra operação', v_op_id USING ERRCODE = '22023';
    END IF;
    v_pub := public.obter_combate_publico(p_mesa_id);
    RETURN jsonb_build_object(
      'result', jsonb_build_object(
        'ok', true,
        'idempotentReplay', true,
        'evictedFromRecentCache', true,
        'operation', 'aim_invest',
        'opId', v_op_id,
        'actionType', 'mirar',
        'cost', (v_evicted->>'cost')::integer,
        'version', v_action_ver,
        'combatVersion', v_combat_ver,
        'aimState', v_as->'aimState'
      ),
      'combate', v_pub->'combate',
      'revisao', v_pub->'revisao'
    );
  END IF;

  -- Controle otimista de concorrência (PT409)
  IF p_expected_combat_version IS NOT NULL AND p_expected_combat_version <> v_combat_ver THEN
    RAISE EXCEPTION 'Conflito de versão do combate (esperado: %, atual: %)', p_expected_combat_version, v_combat_ver USING ERRCODE = 'PT409';
  END IF;
  IF p_expected_action_version IS NOT NULL AND p_expected_action_version <> v_action_ver THEN
    RAISE EXCEPTION 'Conflito de versão do estado de ações (esperado: %, atual: %)', p_expected_action_version, v_action_ver USING ERRCODE = 'PT409';
  END IF;

  v_ledger := coalesce(v_as->'ledger', '[]'::jsonb);
  v_audit := coalesce(v_as->'auditLog', '[]'::jsonb);
  v_aim := CASE WHEN jsonb_typeof(v_as->'aimState') = 'object' THEN v_as->'aimState' ELSE NULL END;
  v_phase := public.calcular_fase_turno_combate(estado, v_item, v_item_pos);

  IF v_op = 'invest' THEN
    IF NOT coalesce((v_as->>'budgetDefined')::boolean, false) OR (v_as->>'initialBudget') IS NULL THEN
      RAISE EXCEPTION 'Orçamento de ações não definido para esta modalidade' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(v_ledger) >= 64 THEN
      RAISE EXCEPTION 'Limite de operações de ação por rodada atingido (64)' USING ERRCODE = '22023';
    END IF;
    IF v_phase <> 'active_turn' THEN
      RAISE EXCEPTION 'Mirar é ação ordinária e só pode ser executada durante o próprio turno ativo (fase atual: %)', v_phase USING ERRCODE = '22023';
    END IF;
    IF v_weapon_cat NOT IN ('arma_curta', 'arma_longa') THEN
      RAISE EXCEPTION 'Mirar aplica-se apenas a ataques à distância (arma_curta ou arma_longa)' USING ERRCODE = '22023';
    END IF;

    v_has_scope_eff := coalesce(p_has_scope, false) AND (v_weapon_cat = 'arma_longa');
    v_elev_eff := coalesce(p_elevated_position, false) AND (v_weapon_cat = 'arma_longa');

    IF v_aim IS NOT NULL AND v_aim->>'status' = 'active' AND coalesce((v_aim->>'actionsInvested')::integer, 0) >= 1 THEN
      IF coalesce(v_aim->>'weaponCategory', '') <> v_weapon_cat THEN
        RAISE EXCEPTION 'Mira ativa vinculada a outra categoria de arma (%): encerre a mira antes de trocar', v_aim->>'weaponCategory' USING ERRCODE = '22023';
      END IF;
      IF coalesce((v_aim->>'hasScope')::boolean, false) <> v_has_scope_eff THEN
        RAISE EXCEPTION 'Configuração de luneta diverge da mira ativa: encerre a mira antes de alterar' USING ERRCODE = '22023';
      END IF;
      IF coalesce((v_aim->>'elevatedPosition')::boolean, false) <> v_elev_eff THEN
        RAISE EXCEPTION 'Configuração de posição elevada diverge da mira ativa: encerre a mira antes de alterar' USING ERRCODE = '22023';
      END IF;
      v_prev_actions := (v_aim->>'actionsInvested')::integer;
    ELSE
      v_prev_actions := 0;
    END IF;

    v_max_actions := CASE WHEN v_has_scope_eff THEN 4 ELSE 5 END;
    v_next_actions := v_prev_actions + 1;
    IF v_next_actions > v_max_actions THEN
      RAISE EXCEPTION 'Limite máximo de mira atingido (1d12 · %/% ações)', v_max_actions, v_max_actions USING ERRCODE = '22023';
    END IF;

    SELECT
      coalesce(sum(CASE WHEN e->>'status' = 'committed' THEN (e->>'cost')::integer ELSE 0 END), 0),
      coalesce(sum(CASE WHEN e->>'status' = 'reserved' THEN (e->>'cost')::integer ELSE 0 END), 0)
    INTO v_spent, v_reserved
    FROM jsonb_array_elements(v_ledger) e;
    v_avail := greatest(0, (v_as->>'initialBudget')::integer - v_spent - v_reserved);

    IF v_avail < 1 THEN
      RAISE EXCEPTION 'Saldo de ações insuficiente para mirar (disponível: %, necessário: 1)', v_avail USING ERRCODE = '22023';
    END IF;

    v_aim_die := public.calcular_dado_mira_combate(v_next_actions, v_weapon_cat, v_has_scope_eff);
    v_die_sides := substring(v_aim_die FROM 2)::integer;
    v_at_max := (v_next_actions >= v_max_actions OR v_aim_die = 'd12');
    v_next_aim_die := CASE
      WHEN v_at_max THEN NULL
      ELSE public.calcular_dado_mira_combate(v_next_actions + 1, v_weapon_cat, v_has_scope_eff)
    END;
    v_elev_bonus := CASE WHEN v_elev_eff THEN 2 ELSE 0 END;

    -- Debita 1 ação no ledger autoritativo único de COM-08
    v_ledger := v_ledger || jsonb_build_array(
      jsonb_build_object(
        'opId', v_op_id,
        'reservationId', 'aim_' || v_op_id,
        'actionType', 'mirar',
        'cost', 1,
        'isReaction', false,
        'authorizedByGm', v_gm,
        'reason', v_reason,
        'status', 'committed',
        'resultRevealed', true,
        'actorUserId', auth.uid(),
        'createdAt', v_now,
        'updatedAt', v_now
      )
    );

    v_aim := jsonb_build_object(
      'combatantId', p_token_id::text,
      'mesaId', p_mesa_id::text,
      'combateId', p_combate_id::text,
      'round', v_round,
      'turnPhase', v_phase,
      'status', 'active',
      'actionsInvested', v_next_actions,
      'maxActions', v_max_actions,
      'aimDie', v_aim_die,
      'dieSides', v_die_sides,
      'hasScope', v_has_scope_eff,
      'elevatedPosition', v_elev_eff,
      'elevationBonus', v_elev_bonus,
      'atMax', v_at_max,
      'nextActionCost', CASE WHEN v_at_max THEN 0 ELSE 1 END,
      'nextAimDie', v_next_aim_die,
      'weaponId', coalesce(v_weapon_id, v_aim->>'weaponId'),
      'weaponName', coalesce(v_weapon_name, v_aim->>'weaponName'),
      'weaponCategory', v_weapon_cat,
      'targetTokenId', coalesce(p_target_token_id::text, v_aim->>'targetTokenId'),
      'lastOpId', v_op_id,
      'consumedByOpId', NULL,
      'consumedRollMeta', NULL,
      'persistAcrossTurns', false,
      'interruptionReason', NULL,
      'interruptedAt', NULL,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_invest',
      'opId', v_op_id,
      'actionType', 'mirar',
      'cost', 1,
      'weaponCategory', v_weapon_cat,
      'hasScope', v_has_scope_eff,
      'elevatedPosition', v_elev_eff,
      'elevationBonus', v_elev_bonus,
      'actionsInvested', v_next_actions,
      'maxActions', v_max_actions,
      'aimDie', v_aim_die,
      'atMax', v_at_max,
      'aimState', v_aim
    );

  ELSIF v_op = 'consume' THEN
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' OR coalesce((v_aim->>'actionsInvested')::integer, 0) < 1 THEN
      RAISE EXCEPTION 'Não há mira ativa para consumir neste combatente' USING ERRCODE = '22023';
    END IF;
    IF v_weapon_cat = '' THEN
      v_weapon_cat := coalesce(v_aim->>'weaponCategory', 'arma_curta');
    END IF;
    IF v_weapon_cat NOT IN ('arma_curta', 'arma_longa') THEN
      RAISE EXCEPTION 'Bônus de mira só pode ser consumido por ataque à distância (arma_curta ou arma_longa)' USING ERRCODE = '22023';
    END IF;
    IF coalesce(v_aim->>'weaponCategory', '') = 'arma_longa'
       AND (coalesce((v_aim->>'hasScope')::boolean, false) OR coalesce((v_aim->>'elevatedPosition')::boolean, false))
       AND v_weapon_cat <> 'arma_longa' THEN
      RAISE EXCEPTION 'Mira preparada com bônus de arma longa exige ataque com arma longa' USING ERRCODE = '22023';
    END IF;

    v_prev_actions := (v_aim->>'actionsInvested')::integer;
    v_aim_die := v_aim->>'aimDie';
    v_has_scope_eff := coalesce((v_aim->>'hasScope')::boolean, false);
    v_elev_eff := coalesce((v_aim->>'elevatedPosition')::boolean, false);
    v_elev_bonus := coalesce((v_aim->>'elevationBonus')::integer, 0);

    IF p_roll_meta IS NOT NULL AND jsonb_typeof(p_roll_meta) = 'object' THEN
      v_safe_roll_meta := jsonb_build_object(
        'aimDie', v_aim_die,
        'rolledValue', CASE WHEN (p_roll_meta->>'rolledValue') ~ '^\d+$' THEN (p_roll_meta->>'rolledValue')::integer ELSE NULL END,
        'elevationBonus', v_elev_bonus,
        'totalBonus', CASE WHEN (p_roll_meta->>'totalBonus') ~ '^\d+$' THEN (p_roll_meta->>'totalBonus')::integer ELSE NULL END,
        'exploded', false,
        'weaponCategory', v_weapon_cat,
        'weaponName', coalesce(v_weapon_name, nullif(left(btrim(coalesce(p_roll_meta->>'weaponName', '')), 120), ''))
      );
    ELSE
      v_safe_roll_meta := jsonb_build_object(
        'aimDie', v_aim_die,
        'elevationBonus', v_elev_bonus,
        'exploded', false,
        'weaponCategory', v_weapon_cat,
        'weaponName', v_weapon_name
      );
    END IF;

    v_aim := v_aim || jsonb_build_object(
      'status', 'consumed',
      'aimDie', NULL,
      'dieSides', 0,
      'elevationBonus', 0,
      'atMax', false,
      'nextActionCost', 1,
      'consumedByOpId', v_op_id,
      'consumedAt', v_now,
      'consumedRollMeta', v_safe_roll_meta,
      'lastOpId', v_op_id,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_consume',
      'opId', v_op_id,
      'weaponCategory', v_weapon_cat,
      'consumedActionsInvested', v_prev_actions,
      'consumedAimDie', v_aim_die,
      'consumedHasScope', v_has_scope_eff,
      'consumedElevationBonus', v_elev_bonus,
      'consumedRollMeta', v_safe_roll_meta,
      'aimState', v_aim
    );

  ELSE
    -- v_op = 'clear' (encerra mira ativa sem estornar ações já investidas)
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' THEN
      RAISE EXCEPTION 'Não há mira ativa para encerrar neste combatente' USING ERRCODE = '22023';
    END IF;
    v_prev_actions := coalesce((v_aim->>'actionsInvested')::integer, 0);
    v_aim := v_aim || jsonb_build_object(
      'status', 'cleared',
      'actionsInvested', 0,
      'clearedFromActions', v_prev_actions,
      'aimDie', NULL,
      'dieSides', 0,
      'elevationBonus', 0,
      'atMax', false,
      'nextActionCost', 1,
      'lastOpId', v_op_id,
      'interruptionReason', v_reason,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_clear',
      'opId', v_op_id,
      'clearedFromActions', v_prev_actions,
      'refundedActions', 0,
      'reason', v_reason,
      'aimState', v_aim
    );
  END IF;

  SELECT
    coalesce(sum(CASE WHEN e->>'status' = 'committed' THEN (e->>'cost')::integer ELSE 0 END), 0),
    coalesce(sum(CASE WHEN e->>'status' = 'reserved' THEN (e->>'cost')::integer ELSE 0 END), 0)
  INTO v_spent, v_reserved
  FROM jsonb_array_elements(v_ledger) e;
  v_avail := greatest(0, coalesce((v_as->>'initialBudget')::integer, 0) - v_spent - v_reserved);

  v_out := v_out || jsonb_build_object(
    'version', v_action_ver + 1,
    'combatVersion', v_combat_ver + 1,
    'spentActions', v_spent,
    'reservedActions', v_reserved,
    'availableActions', v_avail
  );

  v_next_seq := CASE
    WHEN jsonb_array_length(v_audit) > 0
      THEN coalesce((v_audit->(jsonb_array_length(v_audit) - 1)->>'seq')::integer, jsonb_array_length(v_audit)) + 1
    ELSE 1
  END;

  v_audit := v_audit || jsonb_build_array(
    (v_out - 'aimState') || jsonb_build_object(
      'seq', v_next_seq,
      'timestamp', v_now,
      'actorUserId', auth.uid()
    )
  );
  IF jsonb_array_length(v_audit) > 64 THEN
    SELECT coalesce(jsonb_agg(e.item ORDER BY e.n), '[]'::jsonb)
    INTO v_audit
    FROM jsonb_array_elements(v_audit) WITH ORDINALITY e(item, n)
    WHERE e.n > jsonb_array_length(v_audit) - 64;
  END IF;

  v_op_results := v_op_results || jsonb_build_object(v_op_id, v_out);
  IF (SELECT count(*) FROM jsonb_object_keys(v_op_results)) > 64 THEN
    SELECT coalesce(jsonb_object_agg(recent.k, recent.val), '{}'::jsonb)
    INTO v_op_results
    FROM (
      SELECT kv.key AS k, kv.value AS val
      FROM jsonb_each(v_op_results) AS kv
      ORDER BY coalesce((kv.value->>'version')::bigint, 0) DESC
      LIMIT 64
    ) recent;
  END IF;

  v_as := v_as || jsonb_build_object(
    'spentActions', v_spent,
    'reservedActions', v_reserved,
    'version', v_action_ver + 1,
    'ledger', v_ledger,
    'auditLog', v_audit,
    'opResults', v_op_results,
    'aimState', v_aim
  );

  IF v_item->>'current_initiative' IS NULL THEN
    v_item := v_item || jsonb_build_object(
      'current_initiative', (v_as->>'currentInitiative')::integer,
      'next_round_initiative', 'null'::jsonb
    );
  END IF;
  v_item := jsonb_set(v_item, '{action_state}', v_as, true);
  lista := jsonb_set(lista, ARRAY[v_item_pos::text], v_item, false);
  estado := estado || jsonb_build_object(
    'ordem', lista,
    'versao', v_combat_ver + 1
  );

  UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);

  RETURN jsonb_build_object(
    'result', v_out,
    'combate', v_pub->'combate',
    'revisao', v_pub->'revisao'
  );
END $$;
REVOKE ALL ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) TO authenticated;
