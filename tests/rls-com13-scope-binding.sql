-- COM-13 (Pacote 11.3B) — Suíte Transacional SQL/RLS Completa:
-- J01–J10 + AC01–AC15 + Classificação Fase D + Matriz de Segurança Fase J + Integridade do Ledger
BEGIN;

CREATE TEMP TABLE _com13_113b_results (
  test_name text NOT NULL,
  status text NOT NULL
) ON COMMIT DROP;
GRANT SELECT, INSERT ON _com13_113b_results TO authenticated, anon;

DO $$
DECLARE
  v_gm uuid := '11111111-1111-4111-8111-111111113101';
  v_gm2 uuid := '11111111-1111-4111-8111-111111113102';
  v_pa uuid := '22222222-2222-4222-8222-222222223101';
  v_pb uuid := '33333333-3333-4333-8333-333333333101';
  v_out uuid := '44444444-4444-4444-8444-444444443101';
  v_mesa uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa3101';
  v_mesa2 uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa3102';
  v_map1 uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb3101';
  v_ficha_a uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee3101';
  v_ficha_b uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee3102';
  v_ficha_stack uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee3103';
  v_ficha_legacy uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeee3104';
  v_tok_a uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddd3101';
  v_tok_b uuid := 'dddddddd-dddd-4ddd-8ddd-dddddddd3102';
  v_cid uuid;
  v_res jsonb;
  v_pub jsonb;
  v_dados jsonb;
  v_eq jsonb;
  v_cls jsonb;
  v_split_scope_id text;
  v_split_weapon_id text;
  v_ledger_before int;
  v_ledger_after int;
BEGIN
  INSERT INTO auth.users (id, email) VALUES
    (v_gm, 'gm13b@test.local'), (v_gm2, 'gm213b@test.local'),
    (v_pa, 'pa13b@test.local'), (v_pb, 'pb13b@test.local'), (v_out, 'out13b@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.usuarios (id, username, email) VALUES
    (v_gm, 'gm_13b', 'gm13b@test.local'), (v_gm2, 'gm2_13b', 'gm213b@test.local'),
    (v_pa, 'pa_13b', 'pa13b@test.local'), (v_pb, 'pb_13b', 'pb13b@test.local'), (v_out, 'out_13b', 'out13b@test.local')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.mesas (id, nome, codigo_convite, mestre_id, mapas, mapa_ativo_jogadores_id, npcs_mesa, cena_ativa) VALUES
    (v_mesa, 'Mesa 11.3B', 'B113M1', v_gm, jsonb_build_array(jsonb_build_object('id', v_map1, 'slot', 1, 'nome', 'Canyon', 'grid_cols', 24)), v_map1, '[]'::jsonb, '[]'::jsonb),
    (v_mesa2, 'Mesa Outra 11.3B', 'B113M2', v_gm2, jsonb_build_array(jsonb_build_object('id', v_map1, 'slot', 1, 'nome', 'Forte', 'grid_cols', 24)), v_map1, '[]'::jsonb, '[]'::jsonb);

  INSERT INTO public.membros_mesa (mesa_id, usuario_id, cargo) VALUES
    (v_mesa, v_gm, 'mestre'), (v_mesa, v_pa, 'jogador'), (v_mesa, v_pb, 'jogador'), (v_mesa2, v_gm2, 'mestre');

  -- Ficha A: Winchester + Escopeta + Arco Longo + Besta + Revólver + Faca + Categoria desconhecida + listId falsificado + 2 Lunetas Aprimoradas + Luneta simples
  INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados) VALUES
    (v_ficha_a, v_pa, v_mesa, 'Caçador A', 4, 'Atirador', jsonb_build_object(
      'nome', 'Caçador A', 'iniciativa', '25',
      'inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'w-win-1', 'name', 'Winchester', 'group', 'armas', 'listId', 'espingardas_de_repeticao', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '60m/40q')),
        jsonb_build_object('id', 'w-rif-2', 'name', 'Springfield', 'group', 'armas', 'listId', 'rifles', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '90m/80q')),
        jsonb_build_object('id', 'w-bow-1', 'name', 'Arco Longo', 'group', 'armas', 'listId', 'arcos_e_bestas', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '60m/40q')),
        jsonb_build_object('id', 'w-xbow-1', 'name', 'Besta Pesada', 'group', 'armas', 'listId', 'arcos_e_bestas', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '60m/40q')),
        jsonb_build_object('id', 'w-rev-1', 'name', 'Revólver Colt', 'group', 'armas', 'listId', 'revolveres', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '20m/14q')),
        jsonb_build_object('id', 'w-melee-1', 'name', 'Faca de Caça', 'group', 'armas', 'listId', 'armas_corpo_a_corpo', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', 'corpo-a-corpo')),
        jsonb_build_object('id', 'w-unk-1', 'name', 'Engenhoca X', 'group', 'armas', 'listId', 'categoria_invalida', 'equipped', true, 'storageLocation', 'solto', 'qty', 1),
        jsonb_build_object('id', 'w-forged-bow', 'name', 'Arco Longo', 'group', 'armas', 'listId', 'rifles', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '60m/40q')),
        jsonb_build_object('id', 'w-forged-rev', 'name', 'Revólver Colt', 'group', 'armas', 'listId', 'rifles', 'equipped', true, 'storageLocation', 'solto', 'qty', 1),
        jsonb_build_object('id', 'sc-enh-1', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'listId', 'equipamentos_comuns', 'storageLocation', 'solto', 'qty', 1),
        jsonb_build_object('id', 'sc-enh-2', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'listId', 'equipamentos_comuns', 'storageLocation', 'solto', 'qty', 1),
        jsonb_build_object('id', 'sc-basic-1', 'name', 'Luneta', 'group', 'equipamentos', 'listId', 'equipamentos_comuns', 'storageLocation', 'solto', 'qty', 1)
      )
    )),
    -- Ficha B: Inventário legado (1 rifle + 1 Luneta Aprimorada SEM acoplamento explícito — AC14)
    (v_ficha_b, v_pb, v_mesa, 'Legado B', 3, 'Pistoleiro', jsonb_build_object(
      'nome', 'Legado B', 'iniciativa', '15',
      'inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'w-leg-rif', 'name', 'Carabina', 'group', 'armas', 'listId', 'espingardas_de_repeticao', 'equipped', true, 'storageLocation', 'solto', 'qty', 1, 'attrs', jsonb_build_object('alcance', '60m/40q')),
        jsonb_build_object('id', 'sc-leg-1', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'storageLocation', 'solto', 'qty', 1)
      )
    )),
    -- Ficha Stack: pilhas qty=2 de luneta e qty=2 de rifles (AC13)
    (v_ficha_stack, v_pa, v_mesa, 'Empilhado', 2, 'Mercador', jsonb_build_object(
      'nome', 'Empilhado', 'iniciativa', '10',
      'inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'w-stk-rif', 'name', 'Springfield', 'group', 'armas', 'listId', 'rifles', 'equipped', false, 'storageLocation', 'solto', 'qty', 2),
        jsonb_build_object('id', 'sc-stk-1', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'storageLocation', 'solto', 'qty', 2)
      )
    ));

  INSERT INTO public.mesa_tokens (id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id, display_name, grid_x, grid_y, iniciativa, visible_to_players) VALUES
    (v_tok_a, v_mesa, v_map1, 'player', v_ficha_a, v_pa, 'Caçador A', 2, 2, 25, true),
    (v_tok_b, v_mesa, v_map1, 'player', v_ficha_b, v_pb, 'Legado B', 6, 2, 15, true);

  -- ═══ FASE D: CLASSIFICAÇÃO DE ARMAS ═══
  v_cls := public.classificar_arma_mira_combate(jsonb_build_object('name','Winchester','group','armas','listId','espingardas_de_repeticao','attrs',jsonb_build_object('alcance','60m/40q')));
  IF v_cls->>'aimCategory' <> 'arma_longa' OR NOT (v_cls->>'isLongFirearm')::boolean THEN RAISE EXCEPTION 'Winchester must be long firearm'; END IF;
  v_cls := public.classificar_arma_mira_combate(jsonb_build_object('name','Arco Longo','group','armas','listId','arcos_e_bestas','attrs',jsonb_build_object('alcance','60m/40q')));
  IF v_cls->>'aimCategory' <> 'arma_longa' OR (v_cls->>'isLongFirearm')::boolean THEN RAISE EXCEPTION 'Bow must be arma_longa + isLongFirearm=false'; END IF;
  v_cls := public.classificar_arma_mira_combate(jsonb_build_object('name','Arco Longo','group','armas','listId','rifles'));
  IF (v_cls->>'isLongFirearm')::boolean THEN RAISE EXCEPTION 'Forged listId on bow must fail'; END IF;
  v_cls := public.classificar_arma_mira_combate(jsonb_build_object('name','Revólver Colt','group','armas','listId','rifles'));
  IF (v_cls->>'isLongFirearm')::boolean THEN RAISE EXCEPTION 'Forged listId on revolver must fail'; END IF;
  v_cls := public.classificar_arma_mira_combate(jsonb_build_object('name','Engenhoca X','group','armas','listId','categoria_invalida'));
  IF v_cls->>'aimCategory' <> 'desconhecida' OR (v_cls->>'isLongFirearm')::boolean THEN RAISE EXCEPTION 'Unknown category must be rejected'; END IF;
  INSERT INTO _com13_113b_results VALUES ('D01_weapon_classification_and_forged_listId_rejected', 'PASS');

  -- ═══ AC07 (INSERT FORJADO) + SEGURANÇA DE PAPÉIS ═══
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  BEGIN
    INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados) VALUES (
      v_ficha_legacy, v_pa, v_mesa, 'Forjada', 1, 'Bandido',
      jsonb_build_object('inventoryItems', jsonb_build_array(
        jsonb_build_object('id', 'fw1', 'name', 'Springfield', 'group', 'armas', 'listId', 'rifles', 'installedScopeId', 'fs1'),
        jsonb_build_object('id', 'fs1', 'name', 'Luneta Aprimorada', 'group', 'equipamentos', 'attachedWeaponId', 'fw1')
      ))
    );
    RAISE EXCEPTION 'Expected forged INSERT rejection';
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO _com13_113b_results VALUES ('AC07_forged_binding_on_insert_blocked_42501', 'PASS');
  END;

  -- Segurança: Jogador externo (v_out) e Jogador B tentando instalar na ficha de A -> 42501
  PERFORM set_config('request.jwt.claim.sub', v_out::text, true);
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-win-1', 'op-sec-out');
    RAISE EXCEPTION 'Expected external user denial';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub', v_gm2::text, true);
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-win-1', 'op-sec-gm2');
    RAISE EXCEPTION 'Expected other-mesa GM denial';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('SEC01_external_and_other_mesa_gm_denied_42501', 'PASS');

  -- ═══ AC04 / J03: BLOQUEIO DE INSTALAÇÃO EM ARCO, BESTA, REVÓLVER, FACA, DESCONHECIDA, LISTID FORJADO E LUNETA SIMPLES ═══
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-bow-1', 'op-bad-bow');
    RAISE EXCEPTION 'Expected bow install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-xbow-1', 'op-bad-xbow');
    RAISE EXCEPTION 'Expected crossbow install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-rev-1', 'op-bad-rev');
    RAISE EXCEPTION 'Expected revolver install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-melee-1', 'op-bad-melee');
    RAISE EXCEPTION 'Expected melee install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-unk-1', 'op-bad-unk');
    RAISE EXCEPTION 'Expected unknown category install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-forged-bow', 'op-bad-fbow');
    RAISE EXCEPTION 'Expected forged bow listId rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-forged-rev', 'op-bad-frev');
    RAISE EXCEPTION 'Expected forged revolver listId rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-basic-1', 'w-win-1', 'op-bad-basic');
    RAISE EXCEPTION 'Expected basic Luneta install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('AC04_J03_bow_xbow_short_melee_forged_basic_rejected', 'PASS');

  -- ═══ AC01 / J01: INSTALAÇÃO VÁLIDA 1:1 (sc-enh-1 -> w-win-1) + IDEMPOTÊNCIA + CONFLITO DE REPLAY ═══
  v_res := public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-win-1', 'op-inst-1', 'Instalação legítima');
  IF NOT coalesce((v_res->>'ok')::boolean, false) OR v_res->>'scopeItemId' <> 'sc-enh-1' OR v_res->>'weaponItemId' <> 'w-win-1' THEN
    RAISE EXCEPTION 'AC01 failed: %', v_res;
  END IF;
  -- Replay idempotente
  v_res := public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-win-1', 'op-inst-1');
  IF NOT coalesce((v_res->>'idempotentReplay')::boolean, false) THEN
    RAISE EXCEPTION 'Expected idempotentReplay=true';
  END IF;
  -- Conflito de idempotência (mesmo opId, arma diferente)
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-2', 'w-rif-2', 'op-inst-1');
    RAISE EXCEPTION 'Expected idempotency conflict';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('AC01_J01_valid_install_and_idempotency', 'PASS');

  -- ═══ AC02 / J02: MESMA LUNETA NÃO PODE SER INSTALADA OU USADA NA 2ª ARMA (w-rif-2) ═══
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-1', 'w-rif-2', 'op-ac02-reuse');
    RAISE EXCEPTION 'Expected already-installed scope rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- Inspeção de w-rif-2 (sem luneta) retorna hasEnhancedScope=false; inspeção de w-win-1 retorna true
  -- Também confirma que authenticated NÃO tem EXECUTE direto no helper interno inspecionar_equipamento_mira_combate (42501)
  BEGIN
    PERFORM public.inspecionar_equipamento_mira_combate('{}'::jsonb, 'arma_longa', 'w-rif-2');
    RAISE EXCEPTION 'Expected helper permission denied for authenticated';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  SELECT dados INTO v_dados FROM public.fichas WHERE id = v_ficha_a;
  v_eq := public.inspecionar_equipamento_mira_combate(v_dados, 'arma_longa', 'w-rif-2');
  IF coalesce((v_eq->>'hasEnhancedScope')::boolean, false) THEN
    RAISE EXCEPTION 'J02/AC02 regression: second rifle received scope bonus!';
  END IF;
  v_eq := public.inspecionar_equipamento_mira_combate(v_dados, 'arma_longa', 'w-win-1');
  IF NOT coalesce((v_eq->>'hasEnhancedScope')::boolean, false) OR v_eq->>'scopeItemId' <> 'sc-enh-1' THEN
    RAISE EXCEPTION 'Expected valid scope on w-win-1, got %', v_eq;
  END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  INSERT INTO _com13_113b_results VALUES ('AC02_J02_second_weapon_denied_and_no_reuse', 'PASS');

  -- ═══ AC03: DUAS LUNETAS NA MESMA ARMA BLOQUEADAS ═══
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-2', 'w-win-1', 'op-ac03-dup');
    RAISE EXCEPTION 'Expected duplicate scope on same weapon rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('AC03_two_scopes_same_weapon_rejected', 'PASS');

  -- ═══ REMOÇÃO / TRANSFERÊNCIA BLOQUEADA (REGRAS 8 e 9) ═══
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'remove', 'sc-enh-1', 'w-win-1', 'op-rm-1');
    RAISE EXCEPTION 'Expected remove blocked (0A000)';
  EXCEPTION WHEN feature_not_supported THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'transfer', 'sc-enh-1', 'w-rif-2', 'op-tr-1');
    RAISE EXCEPTION 'Expected transfer blocked (0A000)';
  EXCEPTION WHEN feature_not_supported THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('RULE08_09_remove_and_transfer_blocked_0A000', 'PASS');

  -- ═══ AC08: SALVAMENTO ALTERNATIVO DIRETO EM public.fichas (TENTATIVA DE FORJAR / TRANSFERIR / DESACOPLAR / ADULTERAR) ═══
  -- 8a) Tentar transferir attachedWeaponId para w-rif-2 via UPDATE direto -> 42501
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(
        CASE
          WHEN e->>'id' = 'sc-enh-1' THEN e || jsonb_build_object('attachedWeaponId', 'w-rif-2')
          WHEN e->>'id' = 'w-win-1' THEN e - 'installedScopeId' - 'installedScopeName'
          WHEN e->>'id' = 'w-rif-2' THEN e || jsonb_build_object('installedScopeId', 'sc-enh-1')
          ELSE e
        END
      ) FROM jsonb_array_elements(dados->'inventoryItems') e
    ))
    WHERE id = v_ficha_a;
    RAISE EXCEPTION 'Expected direct transfer UPDATE rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- 8b) Tentar desacoplar removendo attachedWeaponId mas mantendo luneta no inventário -> 42501
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(
        CASE
          WHEN e->>'id' = 'sc-enh-1' THEN e - 'attachedWeaponId' - 'scopeBindingVersion'
          WHEN e->>'id' = 'w-win-1' THEN e - 'installedScopeId' - 'installedScopeName'
          ELSE e
        END
      ) FROM jsonb_array_elements(dados->'inventoryItems') e
    ))
    WHERE id = v_ficha_a;
    RAISE EXCEPTION 'Expected direct unmount UPDATE rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- 8c) Tentar injetar flag legada scopeAttached=true em w-rif-2 -> 42501
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(
        CASE WHEN e->>'id' = 'w-rif-2' THEN e || jsonb_build_object('scopeAttached', true) ELSE e END
      ) FROM jsonb_array_elements(dados->'inventoryItems') e
    ))
    WHERE id = v_ficha_a;
    RAISE EXCEPTION 'Expected forged scopeAttached UPDATE rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  -- 8c-guc) Sessão authenticated comum tenta falsificar GUC app.com13_scope_binding_rpc='1' e forjar vínculo -> BLOQUEADO (42501)!
  PERFORM set_config('app.com13_scope_binding_rpc', '1', true);
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(
        CASE
          WHEN e->>'id' = 'sc-enh-2' THEN e || jsonb_build_object('attachedWeaponId', 'w-rif-2')
          WHEN e->>'id' = 'w-rif-2' THEN e || jsonb_build_object('installedScopeId', 'sc-enh-2')
          ELSE e
        END
      ) FROM jsonb_array_elements(dados->'inventoryItems') e
    ))
    WHERE id = v_ficha_a;
    RAISE EXCEPTION 'CRITICAL: authenticated session bypassed trigger using spoofed GUC!';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('app.com13_scope_binding_rpc', '0', true);
  -- 8d) AC05 + AC11: Save normal (altera campo HP/dinheiro e desequipa/reequipa w-win-1 sem mexer no vínculo) -> PASS e preserva _scopeBindingOps/_scopeBindingAudit!
  UPDATE public.fichas
  SET dados = (dados - '_scopeBindingOps' - '_scopeBindingAudit') || jsonb_build_object('dinheiro', '99')
  WHERE id = v_ficha_a;
  SELECT dados INTO v_dados FROM public.fichas WHERE id = v_ficha_a;
  IF NOT (v_dados ? '_scopeBindingOps') OR NOT (v_dados ? '_scopeBindingAudit') THEN
    RAISE EXCEPTION 'Normal client save wiped server _scopeBinding metadata!';
  END IF;
  INSERT INTO _com13_113b_results VALUES ('AC05_AC08_AC11_direct_bypass_blocked_and_normal_save_preserves_binding', 'PASS');

  -- ═══ AC13: ITENS EMPILHADOS (qty=2) SPLIT ATOMICO COM IDS UNICOS ═══
  v_res := public.gerenciar_acoplamento_luneta_ficha(v_ficha_stack, 'install', 'sc-stk-1', 'w-stk-rif', 'op-ac13-split');
  IF NOT coalesce((v_res->>'splitScopeStack')::boolean, false)
     OR NOT coalesce((v_res->>'splitWeaponStack')::boolean, false)
     OR v_res->>'scopeItemId' = 'sc-stk-1'
     OR v_res->>'weaponItemId' = 'w-stk-rif' THEN
    RAISE EXCEPTION 'AC13 expected unique split IDs, got %', v_res;
  END IF;
  v_split_scope_id := v_res->>'scopeItemId';
  v_split_weapon_id := v_res->>'weaponItemId';
  -- Verifica que sobrou 1 unidade desacoplada de cada pilha e 1 unidade vinculada (total 4 itens, 0 IDs duplicados)
  SELECT dados INTO v_dados FROM public.fichas WHERE id = v_ficha_stack;
  IF jsonb_array_length(v_dados->'inventoryItems') <> 4 THEN
    RAISE EXCEPTION 'AC13 expected 4 inventory lines after split, got %', jsonb_array_length(v_dados->'inventoryItems');
  END IF;
  -- AC10: Tentar deletar somente a arma vinculada mantendo a luneta órfã -> BLOQUEADO (42501); deletar par completo fora de combate -> PASS sem órfão!
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(e) FROM jsonb_array_elements(dados->'inventoryItems') e WHERE e->>'id' <> v_split_weapon_id
    ))
    WHERE id = v_ficha_stack;
    RAISE EXCEPTION 'AC10 expected orphan scope rejection';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE public.fichas
  SET dados = jsonb_set(dados, '{inventoryItems}', (
    SELECT jsonb_agg(e) FROM jsonb_array_elements(dados->'inventoryItems') e
    WHERE e->>'id' NOT IN (v_split_weapon_id, v_split_scope_id)
  ))
  WHERE id = v_ficha_stack;
  EXECUTE 'RESET ROLE';
  SELECT dados INTO v_dados FROM public.fichas WHERE id = v_ficha_stack;
  v_eq := public.inspecionar_equipamento_mira_combate(v_dados, 'arma_longa', v_split_weapon_id);
  IF coalesce((v_eq->>'hasEnhancedScope')::boolean, false) THEN
    RAISE EXCEPTION 'AC10 deleted weapon still granted scope bonus!';
  END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  INSERT INTO _com13_113b_results VALUES ('AC10_AC13_stack_split_unique_ids_and_clean_pair_deletion', 'PASS');

  -- ═══ INICIAR COMBATE PARA TESTAR AC06, J10/AC12, AC14, AC15 ═══
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  v_res := public.gerenciar_combate(v_mesa, 'iniciar', NULL, jsonb_build_array(
    jsonb_build_object('token_id', v_tok_a::text, 'modo', 'ficha', 'prioridade', 1),
    jsonb_build_object('token_id', v_tok_b::text, 'modo', 'ficha', 'prioridade', 2)
  ));
  v_cid := (v_res->'combate'->>'id')::uuid;

  -- AC06: Tentar instalar a 2ª luneta em w-rif-2 DURANTE combate ativo -> BLOQUEADO (22023)!
  PERFORM set_config('request.jwt.claim.sub', v_pa::text, true);
  BEGIN
    PERFORM public.gerenciar_acoplamento_luneta_ficha(v_ficha_a, 'install', 'sc-enh-2', 'w-rif-2', 'op-ac06-combat');
    RAISE EXCEPTION 'AC06 expected active combat install rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- AC06b: Tentar descartar par (w-win-1 + sc-enh-1) durante combate ativo -> BLOQUEADO (22023)!
  BEGIN
    UPDATE public.fichas
    SET dados = jsonb_set(dados, '{inventoryItems}', (
      SELECT jsonb_agg(e) FROM jsonb_array_elements(dados->'inventoryItems') e
      WHERE e->>'id' NOT IN ('w-win-1', 'sc-enh-1')
    ))
    WHERE id = v_ficha_a;
    RAISE EXCEPTION 'AC06b expected active combat discard rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('AC06_install_and_discard_blocked_during_active_combat', 'PASS');

  -- J03 em combate: Arco Longo com hasScope=true -> REJEITADO (22023); Arco Longo com hasScope=false -> PASS (1d4)!
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-j03-bow-scope', 'arma_longa', 'w-bow-1', 'Arco Longo', true, false);
    RAISE EXCEPTION 'J03 expected bow scoped aim rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- J02 em combate: 2º rifle (w-rif-2 sem luneta instalada) com hasScope=true -> REJEITADO (22023)!
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-j02-rif2-scope', 'arma_longa', 'w-rif-2', 'Springfield', true, false);
    RAISE EXCEPTION 'J02 expected unbound rifle scoped aim rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- Investimento sem p_weapon_id em ficha com catálogo de armas -> REJEITADO (22023)!
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-no-wid', 'arma_longa', NULL, NULL, true, false);
    RAISE EXCEPTION 'Expected missing weaponId rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Investimento VÁLIDO em w-win-1 (com luneta instalada sc-enh-1) -> 1d6!
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-win-1', 'arma_longa', 'w-win-1', 'Winchester', true, false);
  IF v_res->'result'->>'aimDie' <> 'd6' OR v_res->'result'->>'weaponId' <> 'w-win-1' OR v_res->'result'->>'scopeItemId' <> 'sc-enh-1' THEN
    RAISE EXCEPTION 'Expected 1d6 bound to w-win-1/sc-enh-1, got %', v_res->'result';
  END IF;

  -- Captura tamanho do ledger antes dos ataques negativos
  SELECT jsonb_array_length(e->'action_state'->'ledger') INTO v_ledger_before
  FROM public.mesas m, jsonb_array_elements(m.combate_ativo->'ordem') e
  WHERE m.id = v_mesa AND e->>'token_id' = v_tok_a::text;

  -- J10 / AC12: Tentar continuar mira ou CONSUMIR mira de w-win-1 usando Arco Longo (w-bow-1) OU 2º rifle (w-rif-2) OU sem weaponId -> REJEITADO (22023)!
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-j10-inv-swap', 'arma_longa', 'w-rif-2', 'Springfield', true, false);
    RAISE EXCEPTION 'Expected invest weapon switch rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-j10-con-bow', 'arma_longa', 'w-bow-1', 'Arco Longo');
    RAISE EXCEPTION 'J10 expected cross-weapon consume with bow rejection!';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-j10-con-rif2', 'arma_longa', 'w-rif-2', 'Springfield');
    RAISE EXCEPTION 'AC12 expected cross-weapon consume with second rifle rejection!';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-j10-con-null', 'arma_longa', NULL, NULL);
    RAISE EXCEPTION 'Expected NULL weaponId consume rejection!';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Verifica integridade do ledger após todas as rejeições
  SELECT jsonb_array_length(e->'action_state'->'ledger') INTO v_ledger_after
  FROM public.mesas m, jsonb_array_elements(m.combate_ativo->'ordem') e
  WHERE m.id = v_mesa AND e->>'token_id' = v_tok_a::text;
  IF v_ledger_after <> v_ledger_before THEN
    RAISE EXCEPTION 'Denied operations mutated ledger (% -> %)!', v_ledger_before, v_ledger_after;
  END IF;
  INSERT INTO _com13_113b_results VALUES ('J10_AC12_cross_weapon_consume_rejected_and_ledger_intact', 'PASS');

  -- AC15: Desequipar w-win-1 após investir mira -> consume REJEITADO (22023); reequipar -> consume CONFIRMADO (1d6)!
  UPDATE public.fichas
  SET dados = jsonb_set(dados, '{inventoryItems}', (
    SELECT jsonb_agg(
      CASE WHEN e->>'id' = 'w-win-1' THEN e || jsonb_build_object('equipped', false) ELSE e END
    ) FROM jsonb_array_elements(dados->'inventoryItems') e
  ))
  WHERE id = v_ficha_a;
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-ac15-unequip', 'arma_longa', 'w-win-1', 'Winchester');
    RAISE EXCEPTION 'AC15 expected unequipped rifle consume rejection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  UPDATE public.fichas
  SET dados = jsonb_set(dados, '{inventoryItems}', (
    SELECT jsonb_agg(
      CASE WHEN e->>'id' = 'w-win-1' THEN e || jsonb_build_object('equipped', true) ELSE e END
    ) FROM jsonb_array_elements(dados->'inventoryItems') e
  ))
  WHERE id = v_ficha_a;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-win-con-ok', 'arma_longa', 'w-win-1', 'Winchester');
  IF NOT coalesce((v_res->'result'->>'confirmed')::boolean, false) OR v_res->'result'->>'consumedAimDie' <> 'd6' OR v_res->'result'->>'weaponId' <> 'w-win-1' THEN
    RAISE EXCEPTION 'Expected confirmed 1d6 consume on w-win-1, got %', v_res->'result';
  END IF;
  -- Replay com weaponId divergente no mesmo opId -> REJEITADO (22023)
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-win-con-ok', 'arma_longa', 'w-bow-1', 'Arco Longo');
    RAISE EXCEPTION 'Expected cross-weapon idempotency conflict';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  INSERT INTO _com13_113b_results VALUES ('AC15_unequip_blocks_consume_and_reequip_confirms_1d6', 'PASS');

  -- Arco Longo ainda pode mirar e consumir normalmente no modo padrão 1d4 (sem regressão de ataques à distância!)
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'invest', 'op-bow-std-1', 'arma_longa', 'w-bow-1', 'Arco Longo', false, false);
  IF v_res->'result'->>'aimDie' <> 'd4' OR coalesce((v_res->'result'->>'hasScope')::boolean, false) THEN
    RAISE EXCEPTION 'Expected standard 1d4 aim on Arco Longo, got %', v_res->'result';
  END IF;
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_a, 'consume', 'op-bow-std-con', 'arma_longa', 'w-bow-1', 'Arco Longo');
  IF NOT coalesce((v_res->'result'->>'confirmed')::boolean, false) OR v_res->'result'->>'consumedAimDie' <> 'd4' THEN
    RAISE EXCEPTION 'Expected standard 1d4 consume on Arco Longo, got %', v_res->'result';
  END IF;
  INSERT INTO _com13_113b_results VALUES ('D02_bow_standard_1d4_aim_preserved_without_scope', 'PASS');

  -- ═══ AC14: INVENTÁRIO LEGADO (1 RIFLE + 1 LUNETA APRIMORADA DESACOPLADA) NUNCA CONCEDE 1d6 AUTOMATICAMENTE ═══
  PERFORM set_config('request.jwt.claim.sub', v_gm::text, true);
  v_pub := public.obter_combate_publico(v_mesa);
  PERFORM public.gerenciar_combate(v_mesa, 'proximo', (v_pub->'combate'->>'versao')::bigint, NULL, NULL, v_cid);

  PERFORM set_config('request.jwt.claim.sub', v_pb::text, true);
  BEGIN
    PERFORM public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'op-ac14-legacy-scope', 'arma_longa', 'w-leg-rif', 'Carabina', true, false);
    RAISE EXCEPTION 'AC14 expected unbound legacy enhanced scope rejection even with 1 rifle!';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  -- Mas mira padrão 1d4 com w-leg-rif funciona normalmente!
  v_res := public.gerenciar_mira_combate(v_mesa, v_cid, v_tok_b, 'invest', 'op-ac14-legacy-std', 'arma_longa', 'w-leg-rif', 'Carabina', false, false);
  IF v_res->'result'->>'aimDie' <> 'd4' THEN
    RAISE EXCEPTION 'AC14 expected standard 1d4 on legacy rifle, got %', v_res->'result';
  END IF;
  INSERT INTO _com13_113b_results VALUES ('AC14_legacy_unbound_scope_never_auto_grants_1d6', 'PASS');
END $$;

SELECT test_name || '|' || status FROM _com13_113b_results ORDER BY test_name;

ROLLBACK;
