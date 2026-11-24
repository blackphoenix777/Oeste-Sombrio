-- COM-13 (11.3D). Preserva o contrato público da M4 e centraliza a integridade
-- em triggers que também cobrem DML privilegiado. Aplicar atomicamente após M4.
BEGIN;

CREATE SCHEMA com13_integridade;
REVOKE ALL ON SCHEMA com13_integridade FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE com13_integridade.operacoes_luneta (
  ficha_id uuid NOT NULL REFERENCES public.fichas(id) ON DELETE CASCADE,
  op_id text NOT NULL,
  ator uuid NOT NULL,
  luneta_solicitada text NOT NULL,
  arma_solicitada text NOT NULL,
  motivo text,
  transacao_pendente xid8,
  resultado jsonb,
  PRIMARY KEY (ficha_id, op_id),
  CHECK (resultado IS NULL OR transacao_pendente IS NULL)
);

CREATE UNIQUE INDEX operacoes_luneta_escrita_pendente
  ON com13_integridade.operacoes_luneta (ficha_id)
  WHERE transacao_pendente IS NOT NULL;

CREATE TABLE com13_integridade.itens_descartados (
  ficha_id uuid NOT NULL REFERENCES public.fichas(id) ON DELETE CASCADE,
  item_id_sha256 bytea NOT NULL CHECK (octet_length(item_id_sha256) = 32),
  PRIMARY KEY (ficha_id, item_id_sha256)
);

ALTER TABLE com13_integridade.operacoes_luneta ENABLE ROW LEVEL SECURITY;
ALTER TABLE com13_integridade.itens_descartados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA com13_integridade FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION com13_integridade.metadados_item(p_item jsonb)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(k, v), '{}'::jsonb)
  FROM jsonb_each(CASE WHEN jsonb_typeof(p_item) = 'object' THEN p_item ELSE '{}'::jsonb END) AS e(k, v)
  WHERE k IN ('attachedWeaponId', 'installedScopeId', 'scopeBindingVersion',
              'scopeAttachedAt', 'scopeAttachedBy', 'installedScopeName');
$$;

CREATE FUNCTION com13_integridade.inventario(p_dados jsonb)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN jsonb_typeof(p_dados->'inventoryItems') = 'array'
              THEN p_dados->'inventoryItems' ELSE '[]'::jsonb END;
$$;

CREATE FUNCTION com13_integridade.verificar_par(p_dados jsonb, p_resultado jsonb, p_ator uuid)
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(com13_integridade.inventario(p_dados)) AS l(item)
    CROSS JOIN jsonb_array_elements(com13_integridade.inventario(p_dados)) AS a(item)
    WHERE l.item->>'id' = p_resultado->>'scopeItemId'
      AND a.item->>'id' = p_resultado->>'weaponItemId'
      AND l.item->>'attachedWeaponId' = a.item->>'id'
      AND a.item->>'installedScopeId' = l.item->>'id'
      AND l.item->>'scopeBindingVersion' = '1'
      AND l.item->>'scopeAttachedBy' = p_ator::text
      AND l.item->>'scopeAttachedAt' = p_resultado->>'attachedAt'
  );
$$;

CREATE FUNCTION com13_integridade.usuario_na_mesa(p_mesa uuid, p_usuario uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.mesas m
    WHERE m.id = p_mesa AND m.mestre_id = p_usuario
  ) OR EXISTS (
    SELECT 1 FROM public.membros_mesa mm
    WHERE mm.mesa_id = p_mesa AND mm.usuario_id = p_usuario
  );
$$;

CREATE FUNCTION com13_integridade.mesas_sem_combate(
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

CREATE FUNCTION com13_integridade.exigir_inventario_explicito()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Executa antes de preservar_recibos_inventario, que pode preencher uma omissão com [].
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(com13_integridade.inventario(OLD.dados)) AS a(item)
    WHERE com13_integridade.metadados_item(a.item) <> '{}'::jsonb
  ) THEN
    RAISE EXCEPTION 'A ficha com acoplamento deve conservar um inventário explícito'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION com13_integridade.proteger_ficha()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_anterior jsonb;
  v_novo jsonb;
  v_item jsonb;
  v_enviado jsonb;
  v_registro jsonb;
  v_meta jsonb;
  v_id text;
  v_par text;
  v_campo text;
  v_pos integer;
  v_total bigint;
  v_descartados text[] := ARRAY[]::text[];
  v_operacao text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM com13_integridade.mesas_sem_combate(OLD.id, OLD.mesa_id, NULL);
    RETURN OLD;
  END IF;

  IF jsonb_typeof(NEW.dados) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Dados da ficha devem ser um objeto JSON' USING ERRCODE = '22023';
  END IF;
  v_novo := com13_integridade.inventario(NEW.dados);

  IF TG_OP = 'INSERT' THEN
    IF NEW.dados ?| ARRAY['_scopeBindingOps', '_scopeBindingAudit']
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(v_novo) AS n(item)
         WHERE com13_integridade.metadados_item(n.item) <> '{}'::jsonb
            OR coalesce((n.item->>'scopeAttached')::boolean, false)
            OR coalesce((n.item->>'lunetaAcoplada')::boolean, false)
       ) THEN
      RAISE EXCEPTION 'Importação ou criação de ficha não pode gravar vínculos ou histórico de luneta'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.usuario_id IS DISTINCT FROM OLD.usuario_id THEN
    RAISE EXCEPTION 'Identidade e titularidade da ficha não podem ser substituídas'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.mesa_id IS DISTINCT FROM OLD.mesa_id THEN
    PERFORM com13_integridade.mesas_sem_combate(OLD.id, OLD.mesa_id, NEW.mesa_id);
    IF NEW.mesa_id IS NOT NULL AND auth.uid() IS NOT NULL
       AND NOT com13_integridade.usuario_na_mesa(NEW.mesa_id, auth.uid()) THEN
      RAISE EXCEPTION 'Operador sem acesso à mesa de destino' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NEW.dados IS NOT DISTINCT FROM OLD.dados THEN
    RETURN NEW;
  END IF;

  -- A RPC cria um recibo privado para esta ficha e transação. O trigger consome
  -- a autorização no primeiro UPDATE. Papel, GUC e JSON do cliente não a concedem.
  UPDATE com13_integridade.operacoes_luneta o
  SET transacao_pendente = NULL
  WHERE o.ficha_id = OLD.id AND o.ator = auth.uid()
    AND o.transacao_pendente = pg_current_xact_id_if_assigned()
    AND o.resultado IS NULL
  RETURNING o.op_id INTO v_operacao;
  IF FOUND THEN
    v_registro := NEW.dados->'_scopeBindingOps'->v_operacao;
    IF NEW.mesa_id IS DISTINCT FROM OLD.mesa_id
       OR (v_registro->>'actorUserId') IS DISTINCT FROM auth.uid()::text
       OR NOT com13_integridade.verificar_par(NEW.dados, v_registro, auth.uid()) THEN
      RAISE EXCEPTION 'Gravação de acoplamento não corresponde à autorização'
        USING ERRCODE = '42501';
    END IF;
    PERFORM public.validar_estrutura_vinculos_luneta(NEW.dados);
    RETURN NEW;
  END IF;

  FOREACH v_campo IN ARRAY ARRAY['_scopeBindingOps', '_scopeBindingAudit']
  LOOP
    IF NEW.dados ? v_campo THEN
      IF (NEW.dados->v_campo) IS DISTINCT FROM (OLD.dados->v_campo) THEN
        RAISE EXCEPTION 'Histórico de acoplamento é somente leitura' USING ERRCODE = '42501';
      END IF;
    ELSIF OLD.dados ? v_campo THEN
      NEW.dados := jsonb_set(NEW.dados, ARRAY[v_campo], OLD.dados->v_campo);
    END IF;
  END LOOP;

  IF (NEW.dados->'inventoryItems') IS NOT DISTINCT FROM (OLD.dados->'inventoryItems') THEN
    RETURN NEW;
  END IF;
  v_anterior := com13_integridade.inventario(OLD.dados);

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_novo) AS n(item)
    WHERE (coalesce((n.item->>'scopeAttached')::boolean, false)
           OR coalesce((n.item->>'lunetaAcoplada')::boolean, false))
       OR (com13_integridade.metadados_item(n.item) <> '{}'::jsonb AND NOT EXISTS (
         SELECT 1 FROM jsonb_array_elements(v_anterior) AS a(item)
         WHERE a.item->>'id' = n.item->>'id'
           AND com13_integridade.metadados_item(a.item) = com13_integridade.metadados_item(n.item)
       ))
       OR EXISTS (
         SELECT 1 FROM com13_integridade.itens_descartados d
         WHERE d.ficha_id = OLD.id
           AND d.item_id_sha256 = sha256(convert_to(n.item->>'id', 'UTF8'))
       )
  ) THEN
    RAISE EXCEPTION 'Vínculo, metadados ou identidade descartada não podem ser gravados diretamente'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_anterior) AS a(item)
    WHERE com13_integridade.metadados_item(a.item) <> '{}'::jsonb
       OR coalesce((a.item->>'scopeAttached')::boolean, false)
       OR coalesce((a.item->>'lunetaAcoplada')::boolean, false)
  ) THEN
    RETURN NEW;
  END IF;

  PERFORM public.validar_estrutura_vinculos_luneta(OLD.dados);
  IF jsonb_typeof(NEW.dados->'inventoryItems') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'A ficha com acoplamento deve conservar um inventário explícito'
      USING ERRCODE = '42501';
  END IF;

  FOR v_item IN
    SELECT a.item FROM jsonb_array_elements(v_anterior) AS a(item)
    WHERE com13_integridade.metadados_item(a.item) <> '{}'::jsonb
  LOOP
    v_id := nullif(v_item->>'id', '');
    v_par := coalesce(nullif(v_item->>'attachedWeaponId', ''), nullif(v_item->>'installedScopeId', ''));
    IF v_id IS NULL OR v_par IS NULL THEN
      RAISE EXCEPTION 'Metadados existentes não correspondem a um par válido'
        USING ERRCODE = '22023';
    END IF;

    SELECT count(*), (min(n.ordem) - 1)::integer
    INTO v_total, v_pos
    FROM jsonb_array_elements(v_novo) WITH ORDINALITY AS n(item, ordem)
    WHERE n.item->>'id' = v_id;

    IF v_total = 0 THEN
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_novo) AS n(item) WHERE n.item->>'id' = v_par) THEN
        RAISE EXCEPTION 'Arma e luneta instalada só podem ser descartadas juntas'
          USING ERRCODE = '42501';
      END IF;
      v_descartados := array_append(v_descartados, v_id);
      CONTINUE;
    END IF;

    v_enviado := v_novo->v_pos;
    IF v_total <> 1 OR (v_enviado->>'qty') IS DISTINCT FROM '1'
       OR lower(btrim(coalesce(v_enviado->>'name', v_enviado->>'nome', '')))
          IS DISTINCT FROM lower(btrim(coalesce(v_item->>'name', v_item->>'nome', '')))
       OR lower(btrim(coalesce(v_enviado->>'group', '')))
          IS DISTINCT FROM lower(btrim(coalesce(v_item->>'group', '')))
       OR lower(btrim(coalesce(v_enviado->>'listId', '')))
          IS DISTINCT FROM lower(btrim(coalesce(v_item->>'listId', ''))) THEN
      RAISE EXCEPTION 'Identidade ou quantidade de item vinculado diverge da ficha persistida'
        USING ERRCODE = '42501';
    END IF;

    v_meta := com13_integridade.metadados_item(v_item);
    IF com13_integridade.metadados_item(v_enviado) = '{}'::jsonb THEN
      v_novo := jsonb_set(v_novo, ARRAY[v_pos::text], v_enviado || v_meta, false);
    END IF;
  END LOOP;

  IF cardinality(v_descartados) > 0 THEN
    IF NEW.mesa_id IS DISTINCT FROM OLD.mesa_id OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_novo) AS n(item)
      WHERE NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_anterior) AS a(item)
        WHERE a.item->>'id' IS NOT DISTINCT FROM n.item->>'id'
      )
    ) THEN
      RAISE EXCEPTION 'Descarte de par deve ocorrer sem mudar de mesa ou substituir identidades'
        USING ERRCODE = '42501';
    END IF;
    PERFORM com13_integridade.mesas_sem_combate(OLD.id, OLD.mesa_id, NEW.mesa_id);
    INSERT INTO com13_integridade.itens_descartados (ficha_id, item_id_sha256)
    SELECT OLD.id, sha256(convert_to(d.item_id, 'UTF8')) FROM unnest(v_descartados) AS d(item_id)
    ON CONFLICT DO NOTHING;
  END IF;

  NEW.dados := jsonb_set(NEW.dados, '{inventoryItems}', v_novo, false);
  PERFORM public.validar_estrutura_vinculos_luneta(NEW.dados);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_novo) AS l(item)
    JOIN jsonb_array_elements(v_novo) AS a(item) ON a.item->>'id' = l.item->>'attachedWeaponId'
    WHERE lower(btrim(coalesce(l.item->>'storageLocation', 'solto')))
        IS DISTINCT FROM lower(btrim(coalesce(a.item->>'storageLocation', 'solto')))
  ) THEN
    RAISE EXCEPTION 'Arma e luneta instalada devem permanecer no mesmo local do inventário'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RAISE EXCEPTION 'Metadados ou quantidades inválidos no inventário'
    USING ERRCODE = '22023';
END;
$$;

CREATE FUNCTION com13_integridade.sincronizar_ficha_token()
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
  -- associação com descarte, exclusão ou transição da própria ficha.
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

CREATE FUNCTION com13_integridade.proteger_exclusao_mesa()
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

CREATE OR REPLACE TRIGGER trg_validar_acoplamento_luneta_ficha
  BEFORE INSERT OR UPDATE OR DELETE ON public.fichas
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.proteger_ficha();

CREATE TRIGGER com13_requer_inventario_explicito
  BEFORE UPDATE ON public.fichas
  FOR EACH ROW
  WHEN (jsonb_typeof(OLD.dados->'inventoryItems') = 'array'
        AND jsonb_typeof(NEW.dados->'inventoryItems') IS DISTINCT FROM 'array')
  EXECUTE FUNCTION com13_integridade.exigir_inventario_explicito();

CREATE TRIGGER trg_com13_proteger_exclusao_mesa
  BEFORE DELETE ON public.mesas
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.proteger_exclusao_mesa();

CREATE TRIGGER trg_com13_sincronizar_ficha_token
  BEFORE INSERT OR UPDATE OF owner_type, owner_ref, owner_user_id, mesa_id ON public.mesa_tokens
  FOR EACH ROW EXECUTE FUNCTION com13_integridade.sincronizar_ficha_token();

-- Reutiliza o algoritmo M4 auditado sem expor o caminho que consulta o JSON antigo.
ALTER FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)
  SET SCHEMA com13_integridade;

CREATE FUNCTION public.gerenciar_acoplamento_luneta_ficha(
  p_ficha_id uuid,
  p_operacao text,
  p_scope_item_id text,
  p_weapon_item_id text DEFAULT NULL,
  p_op_id text DEFAULT NULL,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ator uuid := auth.uid();
  v_ficha public.fichas%ROWTYPE;
  v_operacao text := lower(btrim(coalesce(p_operacao, '')));
  v_luneta text := nullif(btrim(coalesce(p_scope_item_id, '')), '');
  v_arma text := nullif(btrim(coalesce(p_weapon_item_id, '')), '');
  v_op_id text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_motivo text := nullif(left(btrim(coalesce(p_reason, '')), 200), '');
  v_recibo com13_integridade.operacoes_luneta%ROWTYPE;
  v_resultado jsonb;
BEGIN
  IF v_ator IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF v_operacao IN ('remove', 'uninstall', 'detach', 'transfer', 'reinstall') THEN
    RAISE EXCEPTION 'Remoção ou transferência de luneta instalada está bloqueada'
      USING ERRCODE = '0A000';
  END IF;
  IF p_ficha_id IS NULL OR v_operacao <> 'install' OR v_luneta IS NULL
     OR v_arma IS NULL OR v_op_id IS NULL OR octet_length(v_op_id) > 256 THEN
    RAISE EXCEPTION 'A instalação exige ficha, arma, luneta e operação válidas'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_ficha FROM public.fichas f WHERE f.id = p_ficha_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ficha não encontrada' USING ERRCODE = '22023';
  END IF;
  IF v_ficha.usuario_id IS DISTINCT FROM v_ator
     AND NOT coalesce(public.is_mestre_da_mesa(v_ficha.mesa_id), false) THEN
    RAISE EXCEPTION 'Sem permissão para alterar acoplamento nesta ficha'
      USING ERRCODE = '42501';
  END IF;
  PERFORM com13_integridade.mesas_sem_combate(v_ficha.id, v_ficha.mesa_id, NULL);

  SELECT * INTO v_recibo FROM com13_integridade.operacoes_luneta o
  WHERE o.ficha_id = p_ficha_id AND o.op_id = v_op_id;

  IF FOUND THEN
    IF v_recibo.ator IS DISTINCT FROM v_ator THEN
      RAISE EXCEPTION 'Operação pertence a outro usuário' USING ERRCODE = '42501';
    END IF;
    IF v_recibo.luneta_solicitada IS DISTINCT FROM v_luneta
       OR v_recibo.arma_solicitada IS DISTINCT FROM v_arma
       OR v_recibo.motivo IS DISTINCT FROM v_motivo
       OR v_recibo.resultado IS NULL THEN
      RAISE EXCEPTION 'Conflito de idempotência no acoplamento' USING ERRCODE = '22023';
    END IF;
    PERFORM public.validar_estrutura_vinculos_luneta(v_ficha.dados);
    IF NOT com13_integridade.verificar_par(v_ficha.dados, v_recibo.resultado, v_ator) THEN
      RAISE EXCEPTION 'Vínculo atual diverge do resultado da operação'
        USING ERRCODE = 'PT409';
    END IF;
    RETURN v_recibo.resultado || jsonb_build_object('idempotentReplay', true, 'dados', v_ficha.dados);
  END IF;

  IF coalesce((v_ficha.dados->'_scopeBindingOps') ? v_op_id, false) THEN
    RAISE EXCEPTION 'Identificador histórico sem recibo verificável'
      USING ERRCODE = 'PT409';
  END IF;
  INSERT INTO com13_integridade.operacoes_luneta
    (ficha_id, op_id, ator, luneta_solicitada, arma_solicitada, motivo, transacao_pendente)
  VALUES (p_ficha_id, v_op_id, v_ator, v_luneta, v_arma, v_motivo, pg_current_xact_id());

  v_resultado := com13_integridade.gerenciar_acoplamento_luneta_ficha(
    p_ficha_id, v_operacao, v_luneta, v_arma, v_op_id, p_reason
  );
  IF (v_resultado->'ok') IS DISTINCT FROM 'true'::jsonb
     OR (v_resultado->'idempotentReplay') IS DISTINCT FROM 'false'::jsonb
     OR (v_resultado->>'opId') IS DISTINCT FROM v_op_id
     OR (v_resultado->>'actorUserId') IS DISTINCT FROM v_ator::text THEN
    RAISE EXCEPTION 'Instalação sem resultado confirmável' USING ERRCODE = 'PT409';
  END IF;

  UPDATE com13_integridade.operacoes_luneta o
  SET resultado = v_resultado - 'dados'
  WHERE o.ficha_id = p_ficha_id AND o.op_id = v_op_id
    AND o.transacao_pendente IS NULL AND o.resultado IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A instalação não consumiu a autorização de escrita'
      USING ERRCODE = 'PT409';
  END IF;
  RETURN v_resultado;
END;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA com13_integridade FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)
  TO authenticated;

COMMIT;
