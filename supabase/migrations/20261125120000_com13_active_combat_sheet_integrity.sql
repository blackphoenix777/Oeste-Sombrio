-- COM-13 M6. Requer M5 e o gerenciar_combate de COM-09/12.
BEGIN;

-- Capacidade de uma única escrita, sem histórico ou cópia da associação.
CREATE TABLE com13_integridade.escrita_ordem (
  mesa_id uuid PRIMARY KEY,
  transacao xid8 NOT NULL,
  acao text NOT NULL CHECK (acao IN ('iniciar', 'adicionar', 'encerrar'))
);
ALTER TABLE com13_integridade.escrita_ordem ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON com13_integridade.escrita_ordem FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION com13_integridade.gravar_estado_combate(p_mesa uuid, p_acao text, p_estado jsonb)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF p_acao IN ('iniciar', 'adicionar', 'encerrar') THEN
    INSERT INTO com13_integridade.escrita_ordem VALUES (p_mesa, pg_current_xact_id(), p_acao);
  END IF;
  UPDATE public.mesas SET combate_ativo = p_estado WHERE id = p_mesa;
  IF NOT FOUND OR EXISTS (SELECT FROM com13_integridade.escrita_ordem WHERE mesa_id = p_mesa) THEN
    RAISE EXCEPTION 'A escrita da ordem não foi confirmada' USING ERRCODE = 'PT409';
  END IF;
END;
$$;

-- Preserva OID, argumentos, ACL e verificações de ator/versão do controlador.
DO $$
DECLARE
  ddl text := pg_get_functiondef('public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure);
  antigo constant text := 'UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;';
  novo constant text := 'PERFORM com13_integridade.gravar_estado_combate(p_mesa_id, p_acao, estado);';
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_catalog.pg_proc rpc JOIN pg_catalog.pg_proc escrita ON rpc.proowner = escrita.proowner
    WHERE rpc.oid = 'public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure AND rpc.prosecdef
      AND escrita.oid = 'com13_integridade.gravar_estado_combate(uuid,text,jsonb)'::regprocedure
  ) THEN RAISE EXCEPTION 'Instale com o proprietário do controlador SECURITY DEFINER'; END IF;
  IF cardinality(string_to_array(ddl, antigo)) <> 2 OR strpos(ddl, novo) <> 0 THEN
    RAISE EXCEPTION 'Definição inesperada de gerenciar_combate';
  END IF;
  EXECUTE replace(ddl, antigo, novo);
END;
$$;

-- Somente estados ativos conhecidos podem servir de origem. Não tenta reparar legados.
CREATE FUNCTION com13_integridade.verificar_formato_ordem(estado jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  formato_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
BEGIN
  IF (estado->>'id' ~ formato_uuid AND estado->>'mapa_id' ~ formato_uuid
      AND jsonb_typeof(estado->'ordem') = 'array') IS NOT TRUE THEN
    RAISE EXCEPTION 'Combate ativo sem identidade, mapa ou ordem verificável' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT FROM jsonb_array_elements(estado->'ordem') e
    WHERE (e->>'token_id' ~ formato_uuid AND e->>'owner_ref' ~ formato_uuid
           AND e->>'owner_type' IN ('player', 'creature')) IS NOT TRUE
  ) OR EXISTS (
    SELECT FROM jsonb_array_elements(estado->'ordem') e GROUP BY e->>'token_id' HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Identidade ausente, inválida ou duplicada na ordem de combate' USING ERRCODE = '22023';
  END IF;
END;
$$;

CREATE FUNCTION com13_integridade.identidades_ordem(estado jsonb)
RETURNS TABLE(token_id uuid, owner_type text, owner_ref uuid)
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
  SELECT x.token_id, x.owner_type, x.owner_ref
  FROM jsonb_to_recordset(estado->'ordem') AS x(token_id uuid, owner_type text, owner_ref uuid);
$$;

CREATE FUNCTION com13_integridade.proteger_ordem()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  anterior jsonb;
  seguinte jsonb := NEW.combate_ativo;
  autorizacao text;
  item record;
  titular uuid;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    anterior := OLD.combate_ativo;
    IF anterior IS NOT DISTINCT FROM seguinte AND OLD.id = NEW.id THEN RETURN NEW; END IF;
    IF coalesce((anterior->>'ativo')::boolean, false) AND OLD.id <> NEW.id THEN
      RAISE EXCEPTION 'Mesa em combate não pode mudar de identidade' USING ERRCODE = '22023';
    END IF;
  END IF;

  DELETE FROM com13_integridade.escrita_ordem
  WHERE mesa_id = NEW.id AND transacao = pg_current_xact_id_if_assigned()
  RETURNING acao INTO autorizacao;

  IF coalesce((anterior->>'ativo')::boolean, false) THEN
    IF seguinte IS NULL AND autorizacao = 'encerrar' THEN RETURN NEW; END IF;
    IF (seguinte->>'ativo')::boolean IS DISTINCT FROM true
       OR (anterior->'id', anterior->'mapa_id') IS DISTINCT FROM (seguinte->'id', seguinte->'mapa_id') THEN
      RAISE EXCEPTION 'Encerre o combate pelo controlador antes de substituir seu estado' USING ERRCODE = '22023';
    END IF;
  ELSIF coalesce((seguinte->>'ativo')::boolean, false) THEN
    IF autorizacao IS DISTINCT FROM 'iniciar' THEN
      RAISE EXCEPTION 'Inicie o combate pelo controlador' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF seguinte IS NOT NULL AND (seguinte->>'ativo')::boolean IS NULL THEN
      RAISE EXCEPTION 'Estado de combate ambíguo' USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  PERFORM com13_integridade.verificar_formato_ordem(seguinte);
  -- O resumo pode ocultar órfãos. Nenhuma saída individual existe no controlador.
  IF EXISTS (
    SELECT * FROM com13_integridade.identidades_ordem(anterior)
    EXCEPT SELECT * FROM com13_integridade.identidades_ordem(seguinte)
  ) THEN
    RAISE EXCEPTION 'A ordem ativa deve preservar a identidade dos participantes' USING ERRCODE = '22023';
  END IF;
  FOR item IN
    SELECT * FROM com13_integridade.identidades_ordem(seguinte)
    EXCEPT SELECT * FROM com13_integridade.identidades_ordem(anterior)
    ORDER BY token_id
  LOOP
    IF autorizacao IS NULL OR autorizacao NOT IN ('iniciar', 'adicionar') THEN
      RAISE EXCEPTION 'Inclua o combatente pelo controlador' USING ERRCODE = '42501';
    END IF;
    SELECT t.owner_user_id INTO titular FROM public.mesa_tokens t
    WHERE t.id = item.token_id AND t.mesa_id = NEW.id AND t.mapa_id = (seguinte->>'mapa_id')::uuid
      AND t.owner_type = item.owner_type AND t.owner_ref = item.owner_ref
    FOR SHARE OF t NOWAIT;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Token incompatível com a admissão no combate' USING ERRCODE = '22023';
    END IF;
    IF item.owner_type = 'player' THEN
      PERFORM FROM public.fichas f WHERE f.id = item.owner_ref AND f.usuario_id = titular
        AND (f.mesa_id = NEW.id OR (f.mesa_id IS NULL AND com13_integridade.usuario_na_mesa(NEW.id, titular)))
      FOR SHARE OF f NOWAIT;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Ficha ou titular incompatível com a admissão no combate' USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;
  RETURN NEW;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Token ou ficha em alteração. Recarregue a mesa' USING ERRCODE = 'PT409';
END;
$$;

CREATE TRIGGER trg_com13_proteger_ordem BEFORE INSERT OR UPDATE OF combate_ativo, id ON public.mesas
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.proteger_ordem();

-- Falha atômica diante de estado legado ilegível. O DDL do trigger já estabilizou as mesas.
DO $$
DECLARE estado jsonb;
BEGIN
  FOR estado IN SELECT combate_ativo FROM public.mesas WHERE combate_ativo IS NOT NULL LOOP
    IF (estado->>'ativo')::boolean IS NULL THEN RAISE EXCEPTION 'Estado de combate legado ambíguo'; END IF;
    IF (estado->>'ativo')::boolean THEN PERFORM com13_integridade.verificar_formato_ordem(estado); END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION com13_integridade.mesas_sem_combate(
  p_ficha uuid, p_mesa_anterior uuid, p_mesa_nova uuid
) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_mesa record;
BEGIN
  -- A ficha já está bloqueada. NOWAIT evita esperar pela ordem inversa de locks.
  FOR v_mesa IN
    SELECT m.id, m.combate_ativo
    FROM public.mesas m
    WHERE m.id IN (p_mesa_anterior, p_mesa_nova)
       OR (coalesce((m.combate_ativo->>'ativo')::boolean, false)
           AND m.combate_ativo->'ordem' @> jsonb_build_array(jsonb_build_object('owner_type', 'player', 'owner_ref', p_ficha)))
       OR EXISTS (
         SELECT 1 FROM public.mesa_tokens t
         JOIN public.fichas f ON f.id = t.owner_ref AND f.usuario_id = t.owner_user_id
         WHERE t.mesa_id = m.id AND t.owner_type = 'player' AND t.owner_ref = p_ficha
           AND (f.mesa_id = m.id OR (f.mesa_id IS NULL
               AND com13_integridade.usuario_na_mesa(m.id, f.usuario_id)))
       )
    ORDER BY m.id
    FOR UPDATE OF m NOWAIT
  LOOP
    IF coalesce((v_mesa.combate_ativo->>'ativo')::boolean, false) THEN
      RAISE EXCEPTION 'A ficha está associada a uma mesa em combate ativo'
        USING ERRCODE = '22023';
    END IF;
  END LOOP;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'A mesa está sendo modificada. Recarregue e tente novamente'
    USING ERRCODE = 'PT409';
END;
$$;

CREATE OR REPLACE FUNCTION com13_integridade.proteger_exclusao_mesa()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- O FK pode disparar SET NULL depois de a mesa deixar de estar visível ao trigger de fichas.
  IF coalesce((OLD.combate_ativo->>'ativo')::boolean, false) AND (
    jsonb_array_length(OLD.combate_ativo->'ordem') > 0
    OR EXISTS (SELECT 1 FROM public.fichas f WHERE f.mesa_id = OLD.id)
    OR EXISTS (
      SELECT 1 FROM public.mesa_tokens t
      JOIN public.fichas f ON f.id = t.owner_ref AND f.usuario_id = t.owner_user_id
      WHERE t.mesa_id = OLD.id AND t.owner_type = 'player'
        AND (f.mesa_id = OLD.id OR (f.mesa_id IS NULL
            AND com13_integridade.usuario_na_mesa(OLD.id, f.usuario_id)))
    )
  ) THEN
    RAISE EXCEPTION 'Encerre o combate antes de excluir uma mesa com fichas associadas'
      USING ERRCODE = '22023';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION com13_integridade.sincronizar_ficha_token()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  anterior public.mesa_tokens;
  seguinte public.mesa_tokens;
  mesa record;
BEGIN
  IF TG_OP <> 'INSERT' THEN anterior := OLD; END IF;
  IF TG_OP <> 'DELETE' THEN seguinte := NEW; END IF;
  IF TG_OP = 'UPDATE' AND
    (anterior.id, anterior.mesa_id, anterior.mapa_id, anterior.owner_type, anterior.owner_ref, anterior.owner_user_id)
    IS NOT DISTINCT FROM
    (seguinte.id, seguinte.mesa_id, seguinte.mapa_id, seguinte.owner_type, seguinte.owner_ref, seguinte.owner_user_id)
  THEN RETURN NEW; END IF;

  -- Inclui UUID reservado por snapshot órfão, mesmo se reutilizado em outra mesa.
  FOR mesa IN
    SELECT m.combate_ativo AS estado FROM public.mesas m
    WHERE m.id IN (anterior.mesa_id, seguinte.mesa_id) OR
      (coalesce((m.combate_ativo->>'ativo')::boolean, false) AND
       (m.combate_ativo->'ordem' @> jsonb_build_array(jsonb_build_object('token_id', anterior.id))
        OR m.combate_ativo->'ordem' @> jsonb_build_array(jsonb_build_object('token_id', seguinte.id))))
    ORDER BY m.id FOR UPDATE OF m NOWAIT
  LOOP
    IF coalesce((mesa.estado->>'ativo')::boolean, false) AND
       (mesa.estado->'ordem' @> jsonb_build_array(jsonb_build_object('token_id', anterior.id))
        OR mesa.estado->'ordem' @> jsonb_build_array(jsonb_build_object('token_id', seguinte.id))) THEN
      RAISE EXCEPTION 'Token participante conserva sua identidade até o encerramento do combate' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.owner_type <> 'player' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.owner_type, NEW.owner_ref, NEW.owner_user_id, NEW.mesa_id)
       IS NOT DISTINCT FROM (OLD.owner_type, OLD.owner_ref, OLD.owner_user_id, OLD.mesa_id) THEN
      RETURN NEW;
    END IF;
  END IF;

  -- owner_ref é polimórfico e não tem FK para fichas. Serializa uma nova
  -- associação com a exclusão ou transição da própria ficha.
  PERFORM 1 FROM public.fichas f
  WHERE f.id = NEW.owner_ref AND f.usuario_id = NEW.owner_user_id
    AND (f.mesa_id = NEW.mesa_id OR (f.mesa_id IS NULL
        AND com13_integridade.usuario_na_mesa(NEW.mesa_id, f.usuario_id)))
  FOR SHARE OF f NOWAIT;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ficha ou titular incompatível com a mesa do token' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
EXCEPTION WHEN lock_not_available THEN
  RAISE EXCEPTION 'Mesa ou ficha do token em alteração. Recarregue e tente novamente'
    USING ERRCODE = 'PT409';
END;
$$;

CREATE OR REPLACE TRIGGER trg_com13_sincronizar_ficha_token
  BEFORE INSERT OR DELETE OR UPDATE OF id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id ON public.mesa_tokens
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.sincronizar_ficha_token();

CREATE FUNCTION com13_integridade.proteger_reuso_ficha()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT FROM public.mesas m WHERE coalesce((m.combate_ativo->>'ativo')::boolean, false)
      AND m.combate_ativo->'ordem' @> jsonb_build_array(jsonb_build_object('owner_type', 'player', 'owner_ref', NEW.id))
  ) THEN
    RAISE EXCEPTION 'Identidade da ficha reservada por combate ativo' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_com13_proteger_reuso_ficha AFTER INSERT ON public.fichas
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.proteger_reuso_ficha();

-- TRUNCATE CASCADE não executa triggers de DELETE. Os três alvos também
-- cobrem cascatas iniciadas em usuarios e mesas, antes de remover as linhas.
CREATE FUNCTION com13_integridade.proteger_truncate_combate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT FROM public.mesas m WHERE coalesce((m.combate_ativo->>'ativo')::boolean, false)
      AND jsonb_array_length(m.combate_ativo->'ordem') > 0
  ) THEN
    RAISE EXCEPTION 'Encerre os combates com participantes antes da manutenção em massa' USING ERRCODE = '22023';
  END IF;
  RETURN NULL;
END;
$$;
CREATE TRIGGER trg_com13_proteger_truncate BEFORE TRUNCATE ON public.mesas
  FOR EACH STATEMENT EXECUTE FUNCTION com13_integridade.proteger_truncate_combate();
CREATE TRIGGER trg_com13_proteger_truncate BEFORE TRUNCATE ON public.fichas
  FOR EACH STATEMENT EXECUTE FUNCTION com13_integridade.proteger_truncate_combate();
CREATE TRIGGER trg_com13_proteger_truncate BEFORE TRUNCATE ON public.mesa_tokens
  FOR EACH STATEMENT EXECUTE FUNCTION com13_integridade.proteger_truncate_combate();

REVOKE ALL ON FUNCTION com13_integridade.proteger_truncate_combate() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION com13_integridade.gravar_estado_combate(uuid, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION com13_integridade.verificar_formato_ordem(jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION com13_integridade.proteger_ordem() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION com13_integridade.identidades_ordem(jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION com13_integridade.proteger_reuso_ficha() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
