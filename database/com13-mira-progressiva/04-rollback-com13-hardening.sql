-- Rollback específico da migração incremental 20261119200000_com13_aim_integrity_hardening.sql
-- Preserva o estado COM-13 original (20261119170000_com13_progressive_aim.sql) sem apagar tabelas ou dados.
-- ATENÇÃO: NUNCA executar em Produção. Uso restrito a validação PG17 ou recuperação controlada em Homologação.

BEGIN;

DROP FUNCTION IF EXISTS public.inspecionar_equipamento_mira_combate(jsonb, text, text);

-- Restaura exatamente a assinatura e o corpo da função original COM-13 (20261119170000)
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
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '42501'; END IF;
  IF v_op_id = '' THEN RAISE EXCEPTION 'Identificador único de operação (p_op_id) é obrigatório' USING ERRCODE = '22023'; END IF;
  IF v_op NOT IN ('invest', 'consume', 'clear') THEN RAISE EXCEPTION 'Operação de mira inválida: %', v_op USING ERRCODE = '22023'; END IF;
  v_gm := public.is_mestre_da_mesa(p_mesa_id);
  IF NOT v_gm AND NOT EXISTS (SELECT 1 FROM public.membros_mesa mm WHERE mm.mesa_id = p_mesa_id AND mm.usuario_id = auth.uid()) THEN
    RAISE EXCEPTION 'Acesso negado a esta mesa' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO mesa_row FROM public.mesas WHERE id = p_mesa_id FOR UPDATE;
  estado := mesa_row.combate_ativo;
  IF estado IS NULL OR NOT coalesce((estado->>'ativo')::boolean, false) THEN RAISE EXCEPTION 'Não há combate ativo nesta mesa' USING ERRCODE = '22023'; END IF;
  IF p_combate_id IS NULL OR p_combate_id::text <> estado->>'id' THEN RAISE EXCEPTION 'Identidade do combate não corresponde ao combate ativo' USING ERRCODE = 'PT409'; END IF;
  IF p_mapa_id IS NOT NULL AND estado->>'mapa_id' IS DISTINCT FROM p_mapa_id::text THEN RAISE EXCEPTION 'Operação de mira direcionada a mapa incorreto' USING ERRCODE = '22023'; END IF;
  v_round := greatest(1, coalesce((estado->>'round')::integer, 1));
  v_combat_ver := coalesce((estado->>'versao')::bigint, 1);
  IF p_round IS NOT NULL AND p_round <> v_round THEN RAISE EXCEPTION 'Operação de mira direcionada a rodada obsoleta' USING ERRCODE = 'PT409'; END IF;
  SELECT * INTO tok FROM public.mesa_tokens WHERE id = p_token_id AND mesa_id = p_mesa_id;
  IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN RAISE EXCEPTION 'Combatente não pertence a este combate/mapa' USING ERRCODE = '22023'; END IF;
  IF NOT v_gm THEN
    IF tok.owner_type <> 'player' OR tok.owner_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Jogador só pode controlar a mira do próprio personagem' USING ERRCODE = '42501'; END IF;
  END IF;
  IF p_target_token_id IS NOT NULL THEN
    SELECT * INTO target_tok FROM public.mesa_tokens WHERE id = p_target_token_id AND mesa_id = p_mesa_id;
    IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND target_tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN RAISE EXCEPTION 'Alvo de mira não pertence a este combate/mapa' USING ERRCODE = '22023'; END IF;
    IF NOT v_gm AND NOT target_tok.visible_to_players AND target_tok.owner_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Alvo de mira não está visível para este jogador' USING ERRCODE = '42501'; END IF;
  END IF;
  lista := coalesce(estado->'ordem', '[]'::jsonb);
  SELECT (e.n - 1)::integer, e.item INTO v_item_pos, v_item FROM jsonb_array_elements(lista) WITH ORDINALITY e(item, n) WHERE e.item->>'token_id' = p_token_id::text;
  IF v_item IS NULL THEN RAISE EXCEPTION 'Token não participa da ordem de combate' USING ERRCODE = '22023'; END IF;
  v_as := CASE WHEN jsonb_typeof(v_item->'action_state') = 'object' AND (v_item->'action_state'->>'round')::integer = v_round THEN v_item->'action_state'
    ELSE public.criar_action_state_combate(mesa_row, NULLIF(estado->>'id', '')::uuid, coalesce(NULLIF(estado->>'mapa_id', '')::uuid, tok.mapa_id), v_round, tok, public.normalizar_iniciativa_token(coalesce(v_item->>'current_initiative', v_item->>'iniciativa'))) END;
  v_action_ver := coalesce((v_as->>'version')::bigint, 1);
  v_op_results := coalesce(v_as->'opResults', '{}'::jsonb);
  IF v_op_results ? v_op_id THEN
    v_prev := v_op_results->v_op_id;
    v_pub := public.obter_combate_publico(p_mesa_id);
    RETURN jsonb_build_object('result', v_prev || jsonb_build_object('idempotentReplay', true), 'combate', v_pub->'combate', 'revisao', v_pub->'revisao');
  END IF;
  IF p_expected_combat_version IS NOT NULL AND p_expected_combat_version <> v_combat_ver THEN RAISE EXCEPTION 'Conflito de versão do combate' USING ERRCODE = 'PT409'; END IF;
  IF p_expected_action_version IS NOT NULL AND p_expected_action_version <> v_action_ver THEN RAISE EXCEPTION 'Conflito de versão do estado de ações' USING ERRCODE = 'PT409'; END IF;
  v_ledger := coalesce(v_as->'ledger', '[]'::jsonb);
  v_audit := coalesce(v_as->'auditLog', '[]'::jsonb);
  v_aim := CASE WHEN jsonb_typeof(v_as->'aimState') = 'object' THEN v_as->'aimState' ELSE NULL END;
  v_phase := public.calcular_fase_turno_combate(estado, v_item, v_item_pos);
  IF v_op = 'invest' THEN
    IF v_phase <> 'active_turn' THEN RAISE EXCEPTION 'Mirar exige turno ativo' USING ERRCODE = '22023'; END IF;
    IF v_weapon_cat NOT IN ('arma_curta', 'arma_longa') THEN RAISE EXCEPTION 'Categoria inválida' USING ERRCODE = '22023'; END IF;
    v_has_scope_eff := coalesce(p_has_scope, false) AND (v_weapon_cat = 'arma_longa');
    v_elev_eff := coalesce(p_elevated_position, false) AND (v_weapon_cat = 'arma_longa');
    v_prev_actions := CASE WHEN v_aim IS NOT NULL AND v_aim->>'status' = 'active' THEN coalesce((v_aim->>'actionsInvested')::integer, 0) ELSE 0 END;
    v_max_actions := CASE WHEN v_has_scope_eff THEN 4 ELSE 5 END;
    v_next_actions := v_prev_actions + 1;
    IF v_next_actions > v_max_actions THEN RAISE EXCEPTION 'Limite atingido' USING ERRCODE = '22023'; END IF;
    v_aim_die := public.calcular_dado_mira_combate(v_next_actions, v_weapon_cat, v_has_scope_eff);
    v_die_sides := substring(v_aim_die FROM 2)::integer;
    v_at_max := (v_next_actions >= v_max_actions OR v_aim_die = 'd12');
    v_elev_bonus := CASE WHEN v_elev_eff THEN 2 ELSE 0 END;
    v_ledger := v_ledger || jsonb_build_array(jsonb_build_object('opId', v_op_id, 'reservationId', 'aim_' || v_op_id, 'actionType', 'mirar', 'cost', 1, 'isReaction', false, 'authorizedByGm', v_gm, 'reason', v_reason, 'status', 'committed', 'resultRevealed', true, 'actorUserId', auth.uid(), 'createdAt', v_now, 'updatedAt', v_now));
    v_aim := jsonb_build_object('combatantId', p_token_id::text, 'mesaId', p_mesa_id::text, 'combateId', p_combate_id::text, 'round', v_round, 'turnPhase', v_phase, 'status', 'active', 'actionsInvested', v_next_actions, 'maxActions', v_max_actions, 'aimDie', v_aim_die, 'dieSides', v_die_sides, 'hasScope', v_has_scope_eff, 'elevatedPosition', v_elev_eff, 'elevationBonus', v_elev_bonus, 'atMax', v_at_max, 'nextActionCost', CASE WHEN v_at_max THEN 0 ELSE 1 END, 'weaponCategory', v_weapon_cat, 'lastOpId', v_op_id, 'updatedAt', v_now);
    v_out := jsonb_build_object('ok', true, 'idempotentReplay', false, 'operation', 'aim_invest', 'opId', v_op_id, 'actionType', 'mirar', 'cost', 1, 'weaponCategory', v_weapon_cat, 'hasScope', v_has_scope_eff, 'elevatedPosition', v_elev_eff, 'elevationBonus', v_elev_bonus, 'actionsInvested', v_next_actions, 'maxActions', v_max_actions, 'aimDie', v_aim_die, 'atMax', v_at_max, 'aimState', v_aim);
  ELSIF v_op = 'consume' THEN
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' THEN RAISE EXCEPTION 'Sem mira ativa' USING ERRCODE = '22023'; END IF;
    v_aim_die := v_aim->>'aimDie';
    v_aim := v_aim || jsonb_build_object('status', 'consumed', 'aimDie', NULL, 'dieSides', 0, 'elevationBonus', 0, 'atMax', false, 'consumedByOpId', v_op_id, 'updatedAt', v_now);
    v_out := jsonb_build_object('ok', true, 'idempotentReplay', false, 'operation', 'aim_consume', 'opId', v_op_id, 'consumedAimDie', v_aim_die, 'aimState', v_aim);
  ELSE
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' THEN RAISE EXCEPTION 'Sem mira ativa' USING ERRCODE = '22023'; END IF;
    v_aim := v_aim || jsonb_build_object('status', 'cleared', 'actionsInvested', 0, 'aimDie', NULL, 'dieSides', 0, 'elevationBonus', 0, 'atMax', false, 'updatedAt', v_now);
    v_out := jsonb_build_object('ok', true, 'idempotentReplay', false, 'operation', 'aim_clear', 'opId', v_op_id, 'refundedActions', 0, 'aimState', v_aim);
  END IF;
  SELECT coalesce(sum(CASE WHEN e->>'status' = 'committed' THEN (e->>'cost')::integer ELSE 0 END), 0), coalesce(sum(CASE WHEN e->>'status' = 'reserved' THEN (e->>'cost')::integer ELSE 0 END), 0) INTO v_spent, v_reserved FROM jsonb_array_elements(v_ledger) e;
  v_avail := greatest(0, coalesce((v_as->>'initialBudget')::integer, 0) - v_spent - v_reserved);
  v_out := v_out || jsonb_build_object('version', v_action_ver + 1, 'combatVersion', v_combat_ver + 1, 'spentActions', v_spent, 'reservedActions', v_reserved, 'availableActions', v_avail);
  v_as := v_as || jsonb_build_object('spentActions', v_spent, 'reservedActions', v_reserved, 'version', v_action_ver + 1, 'ledger', v_ledger, 'opResults', v_op_results || jsonb_build_object(v_op_id, v_out), 'aimState', v_aim);
  v_item := jsonb_set(v_item, '{action_state}', v_as, true);
  lista := jsonb_set(lista, ARRAY[v_item_pos::text], v_item, false);
  estado := estado || jsonb_build_object('ordem', lista, 'versao', v_combat_ver + 1);
  UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);
  RETURN jsonb_build_object('result', v_out, 'combate', v_pub->'combate', 'revisao', v_pub->'revisao');
END $$;
REVOKE ALL ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) TO authenticated;

COMMIT;
