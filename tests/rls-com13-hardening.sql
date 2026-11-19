-- COM-13 Hardening (Pacote 11.2) — Suíte Transacional SQL/RLS para F1, F2, Autorização de Elevação e Consumo Confirmado
BEGIN;

CREATE TEMP TABLE _com13_hard_results (
  test_name text NOT NULL,
  status text NOT NULL
) ON COMMIT DROP;
GRANT SELECT, INSERT ON _com13_hard_results TO authenticated, anon;

DO $$
DECLARE
  v_gm uuid := '11111111-1111-4111-8111-111111112101';
  v_gm2 uuid := '11111111-1111-4111-8111-111111112102';
  v_pa uuid := '22222222-2222-4222-8222-222222222101';
  v_pb uuid := '33333333-3333-4333-8333-333333332101';
  v_out uuid := '44444444-4444-4444-8444-444444442101';
  v_mesa uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa2101';
  v_mesa2 uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa2102';
  v_map1 uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb2101';
  v_ficha_a uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee2101';
  v_ficha_b uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee2102';
  v_tok_a uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddd2101';
  v_tok_b uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddd2102';
  v_cid uuid;
  v_res jsonb;
  v_pub jsonb;
  v_as jsonb;
  v_sqlstate text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_gm, 'gm13h@test.local'), (v_gm2, 'gm213h@test.local'),
    (v_pa, 'pa13h@test.local'), (v_pb, 'pb13h@test.local'), (v_out, 'out13h@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.usuarios (id, username, email) VALUES
    (v_gm, 'gm_h13', 'gm13h@test.local'), (v_gm2, 'gm2_h13', 'gm213h@test.local'),
    (v_pa, 'pa_h13', 'pa13h@test.local'), (v_pb, 'pb_h13', 'pb13h@test.local'), (v_out, 'out_h13', 'out13h@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.mesas (id, nome, codigo_convite, mestre_id, mapas, mapa_ativo_jogadores_id, npcs_mesa, cena_ativa) VALUES
    (v_mesa, 'Mesa Hardening 13', 'H13M1', v_gm, jsonb_build_array(jsonb_build_object('id', v_map1, 'slot', 1, 'nome', 'Saloon', 'grid_cols', 24)), v_map1, '[]'::jsonb, '[]'::jsonb),
    (v_mesa2, 'Mesa Outra 13', 'H13M2', v_gm2, jsonb_build_array(jsonb_build_object('id', v_map1, 'slot', 1, 'nome', 'Mina', 'grid_cols', 24)), v_map1, '[]'::jsonb, '[]'::jsonb);

  INSERT INTO public.membros_mesa (mesa_id, usuario_id, cargo) VALUES
    (v_mesa, v_gm, 'mestre'), (v_mesa, v_pa, 'jogador'), (v_mesa, v_pb, 'jogador'), (v_mesa2, v_gm2, 'mestre');

  -- Ficha A: APENAS Revólver (arma_curta) + Luneta simples (SEM arma longa, SEM Luneta Aprimorada)
  INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados) VALUES
    (v_ficha_a, v_pa, v_mesa, 'Atirador A', 3, 'Pistoleiro', jsonb_build_object(
      'nome', 'Atirador A', 'iniciativa', '25',
      'inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'w-rev-a', 'name', 'Revólver', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_curta'),
        jsonb_build_object('id', 'eq-lun-a', 'name', 'Luneta', 'group', 'equipamentos', 'equipped', true)
      )
    )),
    -- Ficha B: Winchester (arma_longa) + Luneta Aprimorada equipada
    (v_ficha_b, v_pb, v_mesa, 'Franco B', 3, 'Caçador', jsonb_build_object(
      'nome', 'Franco B', 'iniciativa', '15',
      'inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'w-rif-b', 'name', 'Winchester', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_longa'),
        jsonb_build_object('id', 'eq-sc-b', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'equipped', true)
      )
    ));

  INSERT INTO public.mesa_tokens (id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id, display_name, grid_x, grid_y, iniciativa, visible_to_players) VALUES
    (v_tok_a, v_mesa, v_map1, 'player', v_ficha_a, v_pa, 'Atirador A', 2, 2, 25, true),
    (v_tok_b, v_mesa, v_map1, 'player', v_ficha_b, v_pb, 'Franco B', 5, 2, 15, true);

  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_res := public.gerenciar_combate(v_mesa, 'iniciar', NULL, jsonb_build_array(
    jsonb_build_object('token_id', v_tok_a::text, 'modo', 'ficha', 'prioridade', 1),
    jsonb_build_object('token_id', v_tok_b::text, 'modo', 'ficha', 'prioridade', 2)
  ));
  v_cid := (v_res->'combate'->>'id')::uuid;

  -- H01 (F1): Jogador A (sem arma longa) tenta falsificar arma_longa -> REJEITADO (22023)
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'h-f1-fake-long', 'arma_longa', NULL, NULL, false, false);
    RAISE EXCEPTION 'Expected fake long gun rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_hard_results VALUES ('H01_F1_fake_long_gun_rejected', 'PASS');
  END;

  -- H02 (F1): Jogador A tenta usar Luneta com arma_curta -> REJEITADO (22023)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'h-f1-short-scope', 'arma_curta', 'w-rev-a', 'Revólver', true, false);
    RAISE EXCEPTION 'Expected short gun scope rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_hard_results VALUES ('H02_F1_short_gun_scope_rejected', 'PASS');
  END;

  -- H03 (F1): Adiciona Rifle à ficha A (mas mantendo APENAS Luneta simples, sem Luneta Aprimorada) -> p_has_scope=true REJEITADO (22023)
  UPDATE public.fichas SET dados = jsonb_set(dados, '{inventoryItems}', (dados->'inventoryItems') || jsonb_build_array(
    jsonb_build_object('id', 'w-rif-a', 'name', 'Rifle Simples', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_longa')
  )) WHERE id = v_ficha_a;

  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'h-f1-basic-luneta', 'arma_longa', 'w-rif-a', 'Rifle Simples', true, false);
    RAISE EXCEPTION 'Expected basic Luneta rejection for d6';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_hard_results VALUES ('H03_F1_basic_luneta_rejected_for_d6', 'PASS');
  END;

  -- H04 (F1): Jogador A solicita posição elevada (+2) sem autorização do Xerife -> REJEITADO (42501)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'h-f1-elev-noauth', 'arma_longa', 'w-rif-a', 'Rifle Simples', false, true);
    RAISE EXCEPTION 'Expected unauthorized elevation rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_hard_results VALUES ('H04_F1_elevated_without_gm_auth_42501', 'PASS');
  END;

  -- H05 (F1): Jogador A tenta chamar authorize_elevation -> REJEITADO (42501)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'authorize_elevation', 'h-f1-self-auth');
    RAISE EXCEPTION 'Expected player authorize_elevation rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_hard_results VALUES ('H05_F1_player_authorize_elevation_denied', 'PASS');
  END;

  -- H06 (F1): Xerife de OUTRA mesa (v_gm2) tenta autorizar elevação na mesa 1 -> REJEITADO (42501)
  PERFORM set_config('request.jwt.claim.sub', v_gm2::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'authorize_elevation', 'h-f1-gm2-auth');
    RAISE EXCEPTION 'Expected other-mesa GM rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_hard_results VALUES ('H06_F1_other_gm_authorize_denied', 'PASS');
  END;

  -- H07 (F1): Jogador A com Luneta Aprimorada GUARDADA NO ALFORGE (storageLocation='alforge') -> p_has_scope=true REJEITADO (22023)
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  UPDATE public.fichas SET dados = jsonb_set(dados, '{inventoryItems}', (dados->'inventoryItems') || jsonb_build_array(
    jsonb_build_object('id', 'eq-un-a', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'equipped', false, 'storageLocation', 'alforge')
  )) WHERE id = v_ficha_a;

  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'h-f1-unequipped-scope', 'arma_longa', 'w-rif-a', 'Rifle Simples', true, false);
    RAISE EXCEPTION 'Expected stowed enhanced scope rejection';
  EXCEPTION WHEN invalid_parameter_value THEN
    INSERT INTO _com13_hard_results VALUES ('H07_F1_stowed_enhanced_scope_rejected', 'PASS');
  END;

  -- Avançar turno para Jogador B (que POSSUI Winchester + Luneta Aprimorada equipada)
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  v_pub := public.obter_combate_publico(v_mesa);
  PERFORM public.gerenciar_combate(v_mesa, 'proximo', (v_pub->'combate'->>'versao')::bigint, NULL, NULL, v_cid);

  -- H08 (F1): Xerife legítimo autoriza posição elevada para Jogador B -> PASS; Jogador B investe 1d6+2 e 1d8+2 -> PASS
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'authorize_elevation', 'h-f1-gm1-auth-b', NULL, NULL, NULL, false, false, NULL, NULL, NULL, NULL, NULL, NULL, 'Telhado do saloon');
  IF NOT coalesce((v_res->'result'->>'elevatedPositionAuthorized')::boolean, false) THEN
    RAISE EXCEPTION 'Expected GM authorize_elevation OK';
  END IF;

  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'h-b-1', 'arma_longa', 'w-rif-b', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd6' OR (v_res->'result'->>'elevationBonus')::int <> 2 THEN
    RAISE EXCEPTION 'Expected 1d6 +2 for valid Player B, got %', v_res->'result';
  END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'h-b-2', 'arma_longa', 'w-rif-b', 'Winchester', true, true);
  IF v_res->'result'->>'aimDie' <> 'd8' THEN
    RAISE EXCEPTION 'Expected 1d8 +2 on step 2';
  END IF;
  INSERT INTO _com13_hard_results VALUES ('H08_F1_gm_auth_and_valid_scope_pass', 'PASS');

  -- H09 (F2): Jogador B substitui Luneta Aprimorada por Luneta simples no meio do turno -> 3º invest REJEITADO (22023) E consume REJEITADO (22023)!
  UPDATE public.fichas SET dados = jsonb_build_object(
    'nome', 'Franco B', 'iniciativa', '15',
    'inventoryItems', jsonb_build_array(
      jsonb_build_object('id', 'w-rif-b', 'name', 'Winchester', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_longa'),
      jsonb_build_object('id', 'eq-sc-b', 'name', 'Luneta', 'group', 'equipamentos', 'equipped', true)
    )
  ) WHERE id = v_ficha_b;

  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'h-f2-inv-after-swap', 'arma_longa', 'w-rif-b', 'Winchester', true, true);
    RAISE EXCEPTION 'Expected F2 invest rejection after removing Luneta Aprimorada';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-f2-con-after-swap', 'arma_longa', 'w-rif-b', 'Winchester');
    RAISE EXCEPTION 'Expected F2 consume rejection after removing Luneta Aprimorada';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_hard_results VALUES ('H09_F2_removed_scope_blocks_invest_and_consume', 'PASS');

  -- H10 (F2): Restaura Luneta Aprimorada, mas troca Winchester por Revólver -> consume REJEITADO (22023)
  UPDATE public.fichas SET dados = jsonb_build_object(
    'nome', 'Franco B', 'iniciativa', '15',
    'inventoryItems', jsonb_build_array(
      jsonb_build_object('id', 'w-rev-b', 'name', 'Revólver', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_curta'),
      jsonb_build_object('id', 'eq-sc-b', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'equipped', true)
    )
  ) WHERE id = v_ficha_b;

  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-f2-no-long-gun', 'arma_longa', 'w-rif-b', 'Winchester');
    RAISE EXCEPTION 'Expected F2 consume rejection when long gun unequipped';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_hard_results VALUES ('H10_F2_swapped_long_gun_blocks_consume', 'PASS');

  -- H11 (F2): Restaura Winchester + Luneta Aprimorada, mas Xerife REVOGA posição elevada -> consume REJEITADO (42501)
  UPDATE public.fichas SET dados = jsonb_build_object(
    'nome', 'Franco B', 'iniciativa', '15',
    'inventoryItems', jsonb_build_array(
      jsonb_build_object('id', 'w-rif-b', 'name', 'Winchester', 'group', 'armas', 'equipped', true, 'slotCategory', 'arma_longa'),
      jsonb_build_object('id', 'eq-sc-b', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'equipped', true)
    )
  ) WHERE id = v_ficha_b;

  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'revoke_elevation', 'h-f2-gm-revoke');

  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-f2-con-revoked-elev', 'arma_longa', 'w-rif-b', 'Winchester');
    RAISE EXCEPTION 'Expected F2 consume rejection after elevation revoked';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO _com13_hard_results VALUES ('H11_F2_revoked_elevation_blocks_consume', 'PASS');

  -- H12 (G6/G7): Xerife reautoriza elevação -> consume confirmado (confirmed=true, consumeStatus='confirmed') + replay idempotente retorna 'idempotent_replay' + novo opId rejeitado
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'authorize_elevation', 'h-f2-gm-reauth');

  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-g6-consume-1', 'arma_longa', 'w-rif-b', 'Winchester');
  IF NOT coalesce((v_res->'result'->>'confirmed')::boolean, false)
     OR v_res->'result'->>'consumeStatus' <> 'confirmed'
     OR v_res->'result'->>'consumedAimDie' <> 'd8'
     OR (v_res->'result'->>'consumedElevationBonus')::int <> 2 THEN
    RAISE EXCEPTION 'Expected confirmed consume contract, got %', v_res->'result';
  END IF;

  -- Replay com mesmo opId retorna idempotent_replay (mesmo se equipamento mudar depois!)
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-g6-consume-1', 'arma_longa', 'w-rif-b', 'Winchester');
  IF v_res->'result'->>'consumeStatus' <> 'idempotent_replay' OR NOT coalesce((v_res->'result'->>'idempotentReplay')::boolean, false) THEN
    RAISE EXCEPTION 'Expected idempotent_replay contract, got %', v_res->'result';
  END IF;

  -- Segundo consume com novo opId rejeitado (22023)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'consume', 'h-g6-consume-2', 'arma_longa', 'w-rif-b', 'Winchester');
    RAISE EXCEPTION 'Expected second consume rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_hard_results VALUES ('H12_G6_G7_confirmed_consume_and_replay_contract', 'PASS');

  -- H13 (Privacidade): Jogador A não vê action_state/aimState/aimAuthorization de Jogador B
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  v_pub := public.obter_combate_publico(v_mesa);
  SELECT e.item INTO v_as FROM jsonb_array_elements(v_pub->'combate'->'ordem') e(item) WHERE e.item->>'token_id' = v_tok_b::text;
  IF v_as ? 'action_state' THEN
    RAISE EXCEPTION 'Privacy leak: Player A received Player B action_state!';
  END IF;
  INSERT INTO _com13_hard_results VALUES ('H13_privacy_preserved_no_leak', 'PASS');
END $$;

SELECT test_name || '|' || status FROM _com13_hard_results ORDER BY test_name;

ROLLBACK;
