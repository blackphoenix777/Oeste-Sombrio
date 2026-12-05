-- Usar o proprietário da migração. A auditoria privada sobrevive ao rollback.
BEGIN;
LOCK TABLE public.mesas IN SHARE ROW EXCLUSIVE MODE NOWAIT;
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.mesas WHERE combate_ativo->>'ativo'='true') THEN
    RAISE EXCEPTION 'Encerre os combates antes de reverter' USING ERRCODE='PT409';
  END IF;
END $$;
DO $patch$
DECLARE
  ddl text;
  change record;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    ('public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure, $before$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  IF v_op = 'commit' AND v_target_res->>'actionType' IN ('recarregar','ataque_oportunidade') THEN
    PERFORM com14.evento_atual(p_mesa_id,p_token_id,
      CASE WHEN v_target_res->>'actionType'='recarregar' THEN 'recarga' ELSE 'oportunidade_corpo_a_corpo' END,'acao');
  END IF;
  v_pub := public.obter_combate_publico(p_mesa_id);$before$, $after$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);$after$),
    ('public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure, $before$com14.continuar_mira(public.criar_action_state_combate(mesa_row, v_combat_id, combat_map, rodada, t, promoted_val), it.item->'action_state'->'aimState')$before$, $after$public.criar_action_state_combate(mesa_row, v_combat_id, combat_map, rodada, t, promoted_val)$after$),
    ('public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)'::regprocedure, $before$'generation', CASE WHEN v_prev_actions > 0 THEN (v_aim->>'generation')::uuid ELSE gen_random_uuid() END,
      'persistAcrossTurns', true$before$, $after$'persistAcrossTurns', false$after$),
    ('public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text)'::regprocedure, $before$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  IF v_op IN ('execute_opportunity_reaction', 'approve_early_reaction') AND v_out->>'actionType' = 'ataque_oportunidade' THEN
    PERFORM com14.evento_atual(p_mesa_id, p_token_id, 'oportunidade_corpo_a_corpo', 'reacao');
  END IF;
  v_pub := public.obter_combate_publico(p_mesa_id);$before$, $after$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);$after$)
  ) AS changes(target, original, replacement) LOOP
    ddl := pg_get_functiondef(change.target);
    IF strpos(ddl, E'\r\n') > 0 THEN
      change.original := replace(change.original, E'\n', E'\r\n');
      change.replacement := replace(change.replacement, E'\n', E'\r\n');
    END IF;
    IF cardinality(string_to_array(ddl, change.original)) <> 2 THEN
      RAISE EXCEPTION 'Definição inesperada de %', change.target;
    END IF;
    EXECUTE replace(ddl, change.original, change.replacement);
  END LOOP;
END $patch$;
DROP TRIGGER trg_com14_movimento ON public.mesa_tokens;
DROP TRIGGER trg_com14_ficha ON public.fichas;
DROP TRIGGER trg_z_com14_escrita ON public.mesas;
DROP FUNCTION com14.escrita_controlada(), com14.movimento(), com14.ficha_alterada();
DROP FUNCTION com14.incapacitacoes(jsonb), com14.continuar_mira(jsonb,jsonb);
DROP FUNCTION public.interromper_mira_xerife(uuid,uuid,uuid,uuid,text,uuid,bigint,text);
DROP FUNCTION com14.evento_atual(uuid,uuid,text,text);
DROP FUNCTION com14.interromper(uuid,uuid,uuid,uuid,text,uuid,bigint,text,text);
ALTER SCHEMA com14 RENAME TO com14_recuperacao;
COMMIT;
