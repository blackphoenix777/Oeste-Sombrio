-- Instalar entre combates. A linha da mesa serializa todos os escritores do combate.
BEGIN;
LOCK TABLE public.mesas IN SHARE ROW EXCLUSIVE MODE NOWAIT;
DO $$ BEGIN
  IF EXISTS (SELECT FROM public.mesas WHERE combate_ativo->>'ativo' = 'true') THEN
    RAISE EXCEPTION 'Encerre os combates antes da atualização' USING ERRCODE='PT409';
  END IF;
END $$;

DO $$ BEGIN
  IF to_regnamespace('com14_recuperacao') IS NULL THEN
    CREATE SCHEMA com14;
  ELSE
    ALTER SCHEMA com14_recuperacao RENAME TO com14;
  END IF;
END $$;
REVOKE ALL ON SCHEMA com14 FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS com14.interrupcoes (
  mesa uuid NOT NULL REFERENCES public.mesas(id) ON DELETE CASCADE,
  operacao uuid NOT NULL,
  combate uuid NOT NULL,
  token uuid NOT NULL,
  geracao uuid NOT NULL,
  arma text,
  versao bigint NOT NULL,
  motivo text NOT NULL,
  origem text NOT NULL,
  ator uuid,
  ocorrido_em timestamptz NOT NULL DEFAULT transaction_timestamp(),
  PRIMARY KEY (mesa, operacao)
);
ALTER TABLE com14.interrupcoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON com14.interrupcoes FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION com14.continuar_mira(novo jsonb, mira jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT CASE WHEN mira->>'status'='active' AND mira->>'generation' IS NOT NULL
    AND (mira->>'actionsInvested')::integer > 0
    AND (mira->>'mesaId', mira->>'combateId', mira->>'combatantId') =
        (novo->>'mesaId', novo->>'combateId', novo->>'combatantId')
    THEN novo || jsonb_build_object('aimState', mira || jsonb_build_object('round', novo->'round'))
    ELSE novo END;
$$;

-- Núcleo privado. O chamador qualifica o evento no servidor e participa da mesma transação.
CREATE FUNCTION com14.interromper(p_mesa uuid, p_combate uuid, p_token uuid, p_geracao uuid,
  p_arma text, p_operacao uuid, p_versao bigint, p_motivo text, p_origem text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  estado jsonb;
  idx integer;
  acoes jsonb;
  mira jsonb;
  recibo com14.interrupcoes%ROWTYPE;
BEGIN
  SELECT m.combate_ativo INTO estado FROM public.mesas m WHERE m.id=p_mesa FOR UPDATE NOWAIT;
  IF p_operacao IS NULL OR p_versao IS NULL OR p_geracao IS NULL OR p_token IS NULL
     OR p_combate IS NULL OR p_origem IS NULL OR p_motivo IS NULL THEN
    RAISE EXCEPTION 'Identidade incompleta da interrupção' USING ERRCODE='22023';
  END IF;
  SELECT * INTO recibo FROM com14.interrupcoes WHERE mesa=p_mesa AND operacao=p_operacao;
  IF FOUND THEN
    IF (recibo.combate,recibo.token,recibo.geracao,recibo.arma,recibo.versao,recibo.motivo,recibo.origem,recibo.ator)
       IS DISTINCT FROM (p_combate,p_token,p_geracao,p_arma,p_versao,p_motivo,p_origem,auth.uid()) THEN
      RAISE EXCEPTION 'Operação de interrupção divergente' USING ERRCODE='PT409';
    END IF;
    RETURN;
  END IF;
  IF estado->>'ativo' IS DISTINCT FROM 'true' OR estado->>'id' IS DISTINCT FROM p_combate::text
     OR (estado->>'versao')::bigint IS DISTINCT FROM p_versao THEN
    RAISE EXCEPTION 'Combate atualizado. Confira a mira atual.' USING ERRCODE='PT409';
  END IF;
  SELECT (i-1)::integer, item->'action_state' INTO idx, acoes
    FROM jsonb_array_elements(estado->'ordem') WITH ORDINALITY e(item,i)
    WHERE item->>'token_id'=p_token::text;
  mira := acoes->'aimState';
  IF mira->>'status' IS DISTINCT FROM 'active' OR mira->>'generation' IS DISTINCT FROM p_geracao::text
     OR mira->>'weaponId' IS DISTINCT FROM p_arma THEN
    RAISE EXCEPTION 'A mira selecionada mudou' USING ERRCODE='PT409';
  END IF;
  INSERT INTO com14.interrupcoes(mesa,operacao,combate,token,geracao,arma,versao,motivo,origem,ator)
    VALUES(p_mesa,p_operacao,p_combate,p_token,p_geracao,p_arma,p_versao,p_motivo,p_origem,auth.uid());
  mira := mira || jsonb_build_object('status','interrupted','interruptionReason',p_motivo,
    'interruptedAt',transaction_timestamp(),'actionsInvested',0,'aimDie',NULL,'dieSides',0,
    'atMax',false,'elevationBonus',0);
  acoes := acoes || jsonb_build_object('aimState',mira,'version',(acoes->>'version')::bigint+1);
  UPDATE public.mesas SET combate_ativo =
    jsonb_set(estado,ARRAY['ordem',idx::text,'action_state'],acoes,false)
    || jsonb_build_object('versao',p_versao+1) WHERE id=p_mesa;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Mesa ocupada. Recarregue o combate.' USING ERRCODE='PT409';
END $$;

CREATE FUNCTION public.interromper_mira_xerife(p_mesa uuid, p_combate uuid, p_token uuid,
  p_geracao uuid, p_arma text, p_operacao uuid, p_versao bigint, p_motivo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  -- Conferir o titular na linha bloqueada antes de aceitar inclusive um replay.
  PERFORM FROM public.mesas WHERE id=p_mesa AND mestre_id=auth.uid() FOR UPDATE NOWAIT;
  IF NOT FOUND THEN RAISE EXCEPTION 'Operação exclusiva do Xerife' USING ERRCODE='42501'; END IF;
  IF p_motivo IS NULL OR p_motivo NOT IN ('ataque_sofrido','movimento','deslocamento_forcado','recarga',
    'troca_arma','acao_incompativel','incapacitacao','perda_concentracao','narrativa') THEN
    RAISE EXCEPTION 'Motivo inválido' USING ERRCODE='22023';
  END IF;
  PERFORM com14.interromper(p_mesa,p_combate,p_token,p_geracao,p_arma,p_operacao,p_versao,p_motivo,'xerife');
  RETURN public.obter_combate_publico(p_mesa);
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Mesa ocupada. Recarregue o combate.' USING ERRCODE='PT409';
END $$;
REVOKE ALL ON FUNCTION public.interromper_mira_xerife(uuid,uuid,uuid,uuid,text,uuid,bigint,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.interromper_mira_xerife(uuid,uuid,uuid,uuid,text,uuid,bigint,text) TO authenticated;

-- Somente para o produtor síncrono do evento. Eventos com identidade anterior usam interromper.
CREATE FUNCTION com14.evento_atual(p_mesa uuid,p_token uuid,p_motivo text,p_origem text)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  estado jsonb;
  mira jsonb;
BEGIN
  SELECT combate_ativo INTO estado FROM public.mesas WHERE id=p_mesa FOR UPDATE NOWAIT;
  SELECT item#>'{action_state,aimState}' INTO mira FROM jsonb_array_elements(estado->'ordem') item
    WHERE item->>'token_id'=p_token::text;
  IF mira->>'status'='active' THEN
    PERFORM com14.interromper(p_mesa,(estado->>'id')::uuid,p_token,(mira->>'generation')::uuid,
      mira->>'weaponId',gen_random_uuid(),(estado->>'versao')::bigint,p_motivo,p_origem);
  END IF;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Mesa ocupada. Recarregue o combate.' USING ERRCODE='PT409';
END $$;

CREATE FUNCTION com14.movimento() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM com14.evento_atual(NEW.mesa_id,NEW.id,'movimento','token');
  RETURN NULL;
END $$;
CREATE TRIGGER trg_com14_movimento AFTER UPDATE ON public.mesa_tokens FOR EACH ROW
  WHEN ((OLD.grid_x,OLD.grid_y,OLD.mapa_id) IS DISTINCT FROM (NEW.grid_x,NEW.grid_y,NEW.mapa_id))
  EXECUTE FUNCTION com14.movimento();

CREATE FUNCTION com14.incapacitacoes(dados jsonb) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT ARRAY(SELECT DISTINCT nome FROM (
    SELECT lower(trim(coalesce(x->>'nome',x->>'name',x->>'id',x#>>'{}'))) nome
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(dados->'activeConditions')='array'
      THEN dados->'activeConditions' ELSE '[]'::jsonb END) x
  ) c WHERE nome IN ('paralisado','paralizado','inconsciente') ORDER BY nome);
$$;

CREATE FUNCTION com14.ficha_alterada() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  t record;
  estado jsonb;
  mira jsonb;
  arma text;
  motivo text;
  incapacitado boolean := NOT (com14.incapacitacoes(NEW.dados) <@ com14.incapacitacoes(OLD.dados));
BEGIN
  FOR t IN SELECT id,mesa_id FROM public.mesa_tokens
    WHERE owner_type='player' AND owner_ref=NEW.id ORDER BY mesa_id,id LOOP
    SELECT combate_ativo INTO estado FROM public.mesas WHERE id=t.mesa_id FOR UPDATE NOWAIT;
    SELECT item#>'{action_state,aimState}' INTO mira FROM jsonb_array_elements(estado->'ordem') item
      WHERE item->>'token_id'=t.id::text;
    IF mira->>'status' IS DISTINCT FROM 'active' THEN CONTINUE; END IF;
    arma := mira->>'weaponId';
    motivo := NULL;
    IF incapacitado THEN motivo := 'incapacitacao';
    ELSIF EXISTS (SELECT FROM jsonb_array_elements(CASE WHEN jsonb_typeof(OLD.dados->'inventoryItems')='array'
      THEN OLD.dados->'inventoryItems' ELSE '[]'::jsonb END) i
      WHERE i->>'id'=arma AND i->>'equipped'='true' AND coalesce(i->>'storageLocation','solto')='solto')
      AND NOT EXISTS (SELECT FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.dados->'inventoryItems')='array'
      THEN NEW.dados->'inventoryItems' ELSE '[]'::jsonb END) i
      WHERE i->>'id'=arma AND i->>'equipped'='true' AND coalesce(i->>'storageLocation','solto')='solto')
    THEN motivo := 'troca_arma';
    END IF;
    IF motivo IS NOT NULL THEN PERFORM com14.evento_atual(t.mesa_id,t.id,motivo,'ficha'); END IF;
  END LOOP;
  RETURN NULL;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Mesa ocupada. Recarregue a ficha.' USING ERRCODE='PT409';
END $$;
CREATE TRIGGER trg_com14_ficha AFTER UPDATE OF dados ON public.fichas FOR EACH ROW
  WHEN ((OLD.dados->'activeConditions', OLD.dados->'inventoryItems')
    IS DISTINCT FROM (NEW.dados->'activeConditions', NEW.dados->'inventoryItems'))
  EXECUTE FUNCTION com14.ficha_alterada();

-- SECURITY INVOKER distingue a escrita da RPC proprietária do UPDATE direto do cliente.
CREATE FUNCTION com14.escrita_controlada() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF current_user <> pg_get_userbyid((SELECT proowner FROM pg_proc
      WHERE oid='public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure)) THEN
    RAISE EXCEPTION 'Utilize o controlador de combate' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_z_com14_escrita BEFORE UPDATE OF combate_ativo ON public.mesas FOR EACH ROW
  WHEN (OLD.combate_ativo IS DISTINCT FROM NEW.combate_ativo) EXECUTE FUNCTION com14.escrita_controlada();

DO $patch$
DECLARE
  ddl text;
  change record;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    ('public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure, $before$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);$before$, $after$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  IF v_op = 'commit' AND v_target_res->>'actionType' IN ('recarregar','ataque_oportunidade') THEN
    PERFORM com14.evento_atual(p_mesa_id,p_token_id,
      CASE WHEN v_target_res->>'actionType'='recarregar' THEN 'recarga' ELSE 'oportunidade_corpo_a_corpo' END,'acao');
  END IF;
  v_pub := public.obter_combate_publico(p_mesa_id);$after$),
    ('public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure, $before$public.criar_action_state_combate(mesa_row, v_combat_id, combat_map, rodada, t, promoted_val)$before$, $after$com14.continuar_mira(public.criar_action_state_combate(mesa_row, v_combat_id, combat_map, rodada, t, promoted_val), it.item->'action_state'->'aimState')$after$),
    ('public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)'::regprocedure, $before$'persistAcrossTurns', false$before$, $after$'generation', CASE WHEN v_prev_actions > 0 THEN (v_aim->>'generation')::uuid ELSE gen_random_uuid() END,
      'persistAcrossTurns', true$after$),
    ('public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text)'::regprocedure, $before$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);$before$, $after$UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  IF v_op IN ('execute_opportunity_reaction', 'approve_early_reaction') AND v_out->>'actionType' = 'ataque_oportunidade' THEN
    PERFORM com14.evento_atual(p_mesa_id, p_token_id, 'oportunidade_corpo_a_corpo', 'reacao');
  END IF;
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA com14 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
