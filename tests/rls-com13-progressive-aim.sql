-- COM-13 — Suíte Transacional de Segurança, RLS, Progressão, Idempotência e Sigilo (PostgreSQL 17)
BEGIN;

CREATE TEMP TABLE _com13_results (
  test_name text NOT NULL,
  status text NOT NULL
) ON COMMIT DROP;
GRANT SELECT, INSERT ON _com13_results TO authenticated, anon;

DO $$
DECLARE
  v_gm uuid := '11111111-1111-4111-8111-111111111101';
  v_pa uuid := '22222222-2222-4222-8222-222222222201';
  v_pb uuid := '33333333-3333-4333-8333-333333333301';
  v_out uuid := '44444444-4444-4444-8444-444444444401';
  v_mesa uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01';
  v_map1 uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
  v_ficha_a uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01';
  v_ficha_b uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02';
  v_tok_a uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddd01';
  v_tok_b uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddd02';
  v_tok_hid uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddddd03';
  v_inst_hid uuid := 'ffffffff-ffff-4fff-8fff-ffffffffff03';
  v_cid uuid;
  v_res jsonb;
  v_pub jsonb;
  v_as jsonb;
  v_err text;
  v_sqlstate text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_gm, 'gm13@test.local'),
    (v_pa, 'pa13@test.local'),
    (v_pb, 'pb13@test.local'),
    (v_out, 'out13@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.usuarios (id, username, email) VALUES
    (v_gm, 'xerife_com13', 'gm13@test.local'),
    (v_pa, 'atirador_com13', 'pa13@test.local'),
    (v_pb, 'franco_com13', 'pb13@test.local'),
    (v_out, 'estranho_com13', 'out13@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.mesas (id, nome, codigo_convite, mestre_id, mapas, mapa_ativo_jogadores_id, npcs_mesa, cena_ativa)
  VALUES (
    v_mesa,
    'Mesa COM-13',
    'COM13X',
    v_gm,
    jsonb_build_array(jsonb_build_object('id', v_map1, 'slot', 1, 'nome', 'Saloon', 'grid_cols', 24)),
    v_map1,
    '[]'::jsonb,
    jsonb_build_array(
      jsonb_build_object(
        'instanceId', v_inst_hid,
        'sourceType', 'custom',
        'sourceCategory', 'NPC',
        'operationalMode', 'creature_mode',
        'data', jsonb_build_object('nome', 'Emboscador Oculto', 'operationalMode', 'creature_mode', 'isCriatura', true)
      )
    )
  );

  INSERT INTO public.membros_mesa (mesa_id, usuario_id, cargo) VALUES
    (v_mesa, v_gm, 'mestre'),
    (v_mesa, v_pa, 'jogador'),
    (v_mesa, v_pb, 'jogador');

  INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados) VALUES
    (v_ficha_a, v_pa, v_mesa, 'Atirador A', 3, 'Pistoleiro', jsonb_build_object('nome', 'Atirador A', 'iniciativa', '25')),
    (v_ficha_b, v_pb, v_mesa, 'Franco B', 3, 'Atirador', jsonb_build_object('nome', 'Franco B', 'iniciativa', '15'));

  INSERT INTO public.mesa_tokens (id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id, display_name, grid_x, grid_y, iniciativa, visible_to_players) VALUES
    (v_tok_a, v_mesa, v_map1, 'player', v_ficha_a, v_pa, 'Atirador A', 2, 2, 25, true),
    (v_tok_b, v_mesa, v_map1, 'player', v_ficha_b, v_pb, 'Franco B', 5, 2, 15, true),
    (v_tok_hid, v_mesa, v_map1, 'creature', v_inst_hid, NULL, 'Emboscador Oculto', 8, 2, 10, false);

  -- GM inicia combate (Atirador A = 25 -> 6 ações, Franco B = 15 -> 4 ações)
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_res := public.gerenciar_combate(
    v_mesa, 'iniciar', NULL,
    jsonb_build_array(
      jsonb_build_object('token_id', v_tok_a::text, 'modo', 'ficha', 'prioridade', 1),
      jsonb_build_object('token_id', v_tok_b::text, 'modo', 'ficha', 'prioridade', 2),
      jsonb_build_object('token_id', v_tok_hid::text, 'modo', 'ficha', 'prioridade', 3)
    )
  );
  v_cid := (v_res->'combate'->>'id')::uuid;
  INSERT INTO _com13_results VALUES ('T01_combat_started', 'PASS');

  -- T02: Anônimo bloqueado (42501)
  EXECUTE 'SET LOCAL ROLE anon';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-anon', 'arma_curta');
    RAISE EXCEPTION 'Expected anon rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_results VALUES ('T02_anon_denied_42501', 'PASS');
  END;

  -- T03: Usuário fora da mesa bloqueado (42501)
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', v_out::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-out', 'arma_curta');
    RAISE EXCEPTION 'Expected outsider rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_results VALUES ('T03_outsider_denied_42501', 'PASS');
  END;

  -- T04: Jogador B tentando controlar mira do Jogador A (42501)
  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-pb-on-pa', 'arma_curta');
    RAISE EXCEPTION 'Expected cross-player rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_results VALUES ('T04_cross_player_denied_42501', 'PASS');
  END;

  -- T05: Jogador B em pre_turn bloqueado de mirar fora da vez (22023)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'op-pb-preturn', 'arma_longa');
    RAISE EXCEPTION 'Expected pre_turn rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_results VALUES ('T05_pre_turn_rejected_22023', 'PASS');
  END;

  -- T06: Jogador A tentando mirar com arma corpo_a_corpo rejeitado (22023)
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-melee', 'corpo_a_corpo');
    RAISE EXCEPTION 'Expected melee rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_results VALUES ('T06_melee_rejected_22023', 'PASS');
  END;

  -- T07: Jogador A tentando mirar em token oculto bloqueado (42501)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-hid-target', 'arma_curta', NULL, NULL, false, false, v_tok_hid);
    RAISE EXCEPTION 'Expected hidden target rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_results VALUES ('T07_hidden_target_denied_42501', 'PASS');
  END;

  -- T08: Progressão completa 1→d4, 2→d6, 3→d8, 4→d10, 5→d12 + iniciativa preservada
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-1', 'arma_curta');
  IF v_res->'result'->>'aimDie' <> 'd4' OR (v_res->'result'->>'availableActions')::int <> 5 THEN RAISE EXCEPTION 'Step 1 failed: %', v_res->'result'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-2', 'arma_curta');
  IF v_res->'result'->>'aimDie' <> 'd6' OR (v_res->'result'->>'availableActions')::int <> 4 THEN RAISE EXCEPTION 'Step 2 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-3', 'arma_curta');
  IF v_res->'result'->>'aimDie' <> 'd8' OR (v_res->'result'->>'availableActions')::int <> 3 THEN RAISE EXCEPTION 'Step 3 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-4', 'arma_curta');
  IF v_res->'result'->>'aimDie' <> 'd10' OR (v_res->'result'->>'availableActions')::int <> 2 THEN RAISE EXCEPTION 'Step 4 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-5', 'arma_curta');
  IF v_res->'result'->>'aimDie' <> 'd12' OR (v_res->'result'->>'availableActions')::int <> 1 OR NOT (v_res->'result'->>'atMax')::boolean THEN RAISE EXCEPTION 'Step 5 failed'; END IF;
  INSERT INTO _com13_results VALUES ('T08_five_steps_d4_to_d12', 'PASS');

  -- T09: 6ª ação bloqueada no teto 1d12 mesmo havendo 1 ação restante
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-6', 'arma_curta');
    RAISE EXCEPTION 'Expected cap rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_results VALUES ('T09_sixth_action_blocked_at_d12', 'PASS');
  END;

  -- T10: Replay idempotente com mesmo opId não cobra dupla ação; payload divergente falha
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-5', 'arma_curta');
  IF NOT (v_res->'result'->>'idempotentReplay')::boolean OR (v_res->'result'->>'availableActions')::int <> 1 THEN
    RAISE EXCEPTION 'Idempotent replay failed: %', v_res->'result';
  END IF;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-aim-5', 'arma_longa');
    RAISE EXCEPTION 'Expected idempotency payload conflict';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_results VALUES ('T10_idempotency_strict', 'PASS');
  END;

  -- T11: Sigilo — Jogador B via obter_combate_publico NÃO vê action_state/aimState do Jogador A
  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  v_pub := public.obter_combate_publico(v_mesa);
  SELECT e.item INTO v_as FROM jsonb_array_elements(v_pub->'combate'->'ordem') e(item) WHERE e.item->>'token_id' = v_tok_a::text;
  IF v_as ? 'action_state' THEN
    RAISE EXCEPTION 'Privacy leak: Player B received Player A action_state/aimState!';
  END IF;
  INSERT INTO _com13_results VALUES ('T11_privacy_isolation_no_leak', 'PASS');

  -- T12: Consumo da mira em ataque à distância (rejeita melee; aceita arma_curta; sem cobrar nova ação)
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'pa-c-melee', 'corpo_a_corpo');
    RAISE EXCEPTION 'Expected melee consume rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'pa-c-ok', 'arma_curta', NULL, 'Revólver', false, false, v_tok_b, '{"rolledValue":9,"totalBonus":9}'::jsonb);
  IF v_res->'result'->>'consumedAimDie' <> 'd12' OR (v_res->'result'->>'availableActions')::int <> 1 OR v_res->'result'->'aimState'->>'status' <> 'consumed' THEN
    RAISE EXCEPTION 'Consume failed: %', v_res->'result';
  END IF;
  INSERT INTO _com13_results VALUES ('T12_consume_ranged_ok_no_extra_cost', 'PASS');

  -- T13: Investir última ação (1 -> 0) e validar bloqueio por saldo insuficiente + clear sem reembolso
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-last', 'arma_curta');
  IF (v_res->'result'->>'availableActions')::int <> 0 OR v_res->'result'->>'aimDie' <> 'd4' THEN RAISE EXCEPTION 'Last action invest failed'; END IF;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-zero', 'arma_curta');
    RAISE EXCEPTION 'Expected zero balance rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'clear', 'pa-clear', NULL, NULL, NULL, false, false, NULL, NULL, NULL, NULL, NULL, NULL, 'Teste clear');
  IF (v_res->'result'->>'refundedActions')::int <> 0 OR (v_res->'result'->>'availableActions')::int <> 0 THEN
    RAISE EXCEPTION 'Clear should not refund spent actions';
  END IF;
  INSERT INTO _com13_results VALUES ('T13_zero_balance_and_clear_no_refund', 'PASS');

  -- T14: Avança turno para Jogador B -> testa Arma Longa + Luneta (1→d6, 2→d8, 3→d10, 4→d12) + Posição Elevada (+2) + bloqueio na 5ª e em post_turn para A
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  v_pub := public.obter_combate_publico(v_mesa);
  PERFORM public.gerenciar_combate(v_mesa, 'proximo', (v_pub->'combate'->>'versao')::bigint, NULL, NULL, v_cid);

  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'pa-post', 'arma_curta');
    RAISE EXCEPTION 'Expected post_turn rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'pb-1', 'arma_longa', 'w1', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd6' OR (v_res->'result'->>'elevationBonus')::int <> 2 THEN RAISE EXCEPTION 'Scoped 1 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'pb-2', 'arma_longa', 'w1', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd8' THEN RAISE EXCEPTION 'Scoped 2 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'pb-3', 'arma_longa', 'w1', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd10' THEN RAISE EXCEPTION 'Scoped 3 failed'; END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'pb-4', 'arma_longa', 'w1', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd12' OR NOT (v_res->'result'->>'atMax')::boolean THEN RAISE EXCEPTION 'Scoped 4 failed'; END IF;
  -- Consumo com arma_curta rejeitado quando mira tem bônus de arma longa!
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'pb-bad-cat', 'arma_curta');
    RAISE EXCEPTION 'Expected long-gun mismatch rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- Conflito PT409 com versão obsoleta
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'clear', 'pb-stale', NULL, NULL, NULL, false, false, NULL, NULL, NULL, NULL, 1, NULL, NULL);
    RAISE EXCEPTION 'Expected PT409';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_sqlstate = RETURNED_SQLSTATE;
    IF v_sqlstate <> 'PT409' THEN RAISE EXCEPTION 'Expected PT409 got %', v_sqlstate; END IF;
  END;
  INSERT INTO _com13_results VALUES ('T14_scoped_long_gun_elevated_post_turn_pt409', 'PASS');
END $$;

SELECT test_name || '|' || status FROM _com13_results ORDER BY test_name;

ROLLBACK;
