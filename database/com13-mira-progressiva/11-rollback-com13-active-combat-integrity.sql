-- Depois da M6, antes de reverter M5. Reabre a lacuna após perda da participação.
BEGIN;

DO $$
DECLARE
  ddl text := pg_get_functiondef('public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure);
  antigo constant text := 'UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;';
  novo constant text := 'PERFORM com13_integridade.gravar_estado_combate(p_mesa_id, p_acao, estado);';
BEGIN
  IF cardinality(string_to_array(ddl, novo)) <> 2 OR strpos(ddl, antigo) <> 0 THEN
    RAISE EXCEPTION 'Definição inesperada de gerenciar_combate';
  END IF;
  EXECUTE replace(ddl, novo, antigo);
END;
$$;

DROP TRIGGER trg_com13_proteger_reuso_ficha ON public.fichas;
DROP TRIGGER trg_com13_proteger_ordem ON public.mesas;
DROP TRIGGER trg_com13_proteger_truncate ON public.mesas;
DROP TRIGGER trg_com13_proteger_truncate ON public.fichas;
DROP TRIGGER trg_com13_proteger_truncate ON public.mesa_tokens;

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
    EXISTS (SELECT 1 FROM public.fichas f WHERE f.mesa_id = OLD.id)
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
BEGIN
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
  RAISE EXCEPTION 'A ficha do token está sendo modificada. Recarregue e tente novamente'
    USING ERRCODE = 'PT409';
END;
$$;

CREATE OR REPLACE TRIGGER trg_com13_sincronizar_ficha_token
  BEFORE INSERT OR UPDATE OF owner_type, owner_ref, owner_user_id, mesa_id ON public.mesa_tokens
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.sincronizar_ficha_token();

DROP FUNCTION com13_integridade.proteger_reuso_ficha();
DROP FUNCTION com13_integridade.proteger_truncate_combate();
DROP FUNCTION com13_integridade.proteger_ordem();
DROP FUNCTION com13_integridade.identidades_ordem(jsonb);
DROP FUNCTION com13_integridade.verificar_formato_ordem(jsonb);
DROP FUNCTION com13_integridade.gravar_estado_combate(uuid, text, jsonb);
DROP TABLE com13_integridade.escrita_ordem;

COMMIT;
