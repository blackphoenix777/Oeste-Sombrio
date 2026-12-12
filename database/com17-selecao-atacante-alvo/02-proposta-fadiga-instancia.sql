-- Revisão local. Fora de supabase/migrations. Nenhum grant novo.
-- Preserva locks, autenticação, versão, recibo, retorno e sincronização do XER-06.
BEGIN;
-- Conserva exatamente a implementação instalada das assinaturas XER-06 para as mesas sem adesão.
-- A cópia roda na transação de instalação, com assinaturas fixas e sem parâmetros de clientes.
do $copiar$
declare spec text; origem regprocedure; nome text; ddl text;
begin
 foreach spec in array array['xerife_6b.rolar_instancia(uuid,uuid,bigint,text)',
   'xerife_6b.renovar_instancia(uuid,uuid,bigint,text,boolean)',
   'xerife_6b.ajustar_fadiga_instancia(uuid,uuid,bigint,integer,text)',
   'xerife_6b.aplicar_dano_instancia(uuid,uuid,bigint,integer,integer[],text)',
   'xerife_6b.curar_dano_instancia(uuid,uuid,bigint,integer[],text)',
   'xerife_6b.consumir_instancia(uuid,uuid,bigint,integer[],text)',
   'xerife_6b.inicializar_instancia(uuid,uuid,integer[],text,uuid,uuid,text,text,integer,integer[],integer[],integer[])'] loop
   origem:=spec::regprocedure;
   select proname into nome from pg_catalog.pg_proc where oid=origem;
   ddl:=pg_catalog.pg_get_functiondef(origem);
   if left(ddl,length('CREATE OR REPLACE FUNCTION xerife_6b.'||nome||'(')) <> 'CREATE OR REPLACE FUNCTION xerife_6b.'||nome||'(' then
     raise exception 'Definição de origem inesperada: %',origem; end if;
   execute overlay(ddl placing 'CREATE FUNCTION xerife_6b.'||nome||'_148(' from 1 for length('CREATE OR REPLACE FUNCTION xerife_6b.'||nome||'('));
   execute 'revoke all on function '||replace(spec,nome||'(',nome||'_148(')||' from public,anon,authenticated,service_role';
 end loop;
end $copiar$;
ALTER TABLE public.mesa_6b_instancia ADD COLUMN fadiga_absorvida integer CHECK (fadiga_absorvida BETWEEN 0 AND 40);
-- Só existe evidência suficiente para inferir zero na ausência de fadiga e de zeros históricos.
UPDATE public.mesa_6b_instancia SET fadiga_absorvida=0 WHERE fadiga=0 AND cardinality(zerados_fadiga)=0;
ALTER TABLE public.mesa_6b_instancia ALTER COLUMN fadiga_absorvida SET DEFAULT 0;
ALTER TABLE xerife_6b.instancia_operacoes ADD COLUMN pedido jsonb;
-- A identidade e a impressão sobrevivem à eventual retirada do conteúdo detalhado.
ALTER TABLE xerife_6b.instancia_operacoes ADD COLUMN impressao bytea;
ALTER TABLE xerife_6b.instancia_operacoes ALTER COLUMN response_snapshot DROP NOT NULL;
CREATE FUNCTION xerife_6b.selar_pedido_instancia() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW.pedido IS NOT NULL THEN
    NEW.impressao := sha256(convert_to(NEW.pedido::text,'UTF8'));
    IF OLD.impressao IS NOT NULL AND OLD.impressao IS DISTINCT FROM NEW.impressao THEN
      RAISE EXCEPTION 'Impressão de pedido imutável' USING ERRCODE='PT409';
    END IF;
  ELSE
    NEW.impressao := OLD.impressao;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION xerife_6b.selar_pedido_instancia() FROM public,anon,authenticated,service_role;
CREATE TRIGGER selar_pedido BEFORE UPDATE OF pedido,impressao ON xerife_6b.instancia_operacoes
FOR EACH ROW EXECUTE FUNCTION xerife_6b.selar_pedido_instancia();
CREATE OR REPLACE FUNCTION xerife_6b.registrar_operacao_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_op_id text,
  p_op_type text,
  p_version_before bigint,
  p_version_after bigint,
  p_snapshot jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
BEGIN
  IF v_clean_op IS NULL THEN
    RETURN;
  END IF;
  IF char_length(v_clean_op) > 128 THEN
    RAISE EXCEPTION 'Identificador de operação excede 128 caracteres' USING ERRCODE = '22023';
  END IF;

  -- Retenção automática: remove entradas com mais de 24h ou além das 63 mais recentes desta instância
  IF NOT EXISTS (SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
  DELETE FROM xerife_6b.instancia_operacoes
   WHERE mesa_id = p_mesa
     AND instance_id = p_instance
     AND (
       created_at < clock_timestamp() - interval '24 hours'
       OR op_id IN (
         SELECT op_id
         FROM xerife_6b.instancia_operacoes
         WHERE mesa_id = p_mesa
           AND instance_id = p_instance
         ORDER BY created_at DESC, version_after DESC
         OFFSET 63
       )
     );

  END IF;

  INSERT INTO xerife_6b.instancia_operacoes (
    mesa_id, instance_id, op_id, op_type, actor_id, version_before, version_after, response_snapshot
  ) VALUES (
    p_mesa, p_instance, v_clean_op, p_op_type, coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid),
    p_version_before, p_version_after, p_snapshot
  )
  ON CONFLICT (mesa_id, instance_id, op_id) DO NOTHING;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.serializar_instancia(
  r public.mesa_6b_instancia,
  p_idempotent_replay boolean DEFAULT false,
  p_extra jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'schemaVersion', 1,
    'mesaId', r.mesa_id,
    'mapaId', r.mapa_id,
    'instanceId', r.instance_id,
    'tokenId', r.token_id,
    'sourceId', r.source_id,
    'sourceType', r.source_type,
    'enabled', r.enabled,
    'versao', r.versao,
    'dados', r.dados,
    'resultadosOriginais', r.resultados_originais,
    'resultados', r.resultados,
    'consumidos', r.consumidos,
    'bloqueados', r.bloqueados,
    'zeradosPorFadiga', r.zerados_fadiga,
    'usados', r.usados,
    'fadiga', r.fadiga,
    'fatigueAbsorbed6B', case when exists(select from com13_integridade.mesas_6b_ativo where mesa_id=r.mesa_id) and cardinality(r.zerados_fadiga)=0 then r.fadiga_absorvida end,
    'esgotado', r.esgotado,
    'lastOpId', r.last_op_id,
    'idempotentReplay', coalesce(p_idempotent_replay, false),
    'updatedAt', r.updated_at
  ) || coalesce(p_extra, '{}'::jsonb);
$$;
CREATE OR REPLACE FUNCTION xerife_6b.rolar_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_op_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('ROLL_INITIAL',p_versao);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_orig integer[] := '{}'::integer[];
  v_res integer[];
  v_zerados integer[];
  v_absorvida integer;
  v_usados integer[];
  v_esgotado boolean;
  v_i integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.rolar_instancia_148(p_mesa,p_instance,p_versao,p_op_id);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL THEN
    RAISE EXCEPTION 'Parâmetros inválidos para rolagem inicial' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada nesta mesa' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  IF v_estado.fadiga_absorvida IS NULL OR cardinality(v_estado.zerados_fadiga)>0 THEN RAISE EXCEPTION 'Fadiga legada exige conciliação' USING ERRCODE='55000'; END IF;
  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = 'PT409';
  END IF;

  v_n := cardinality(v_estado.dados);
  IF v_estado.versao > 0 AND cardinality(v_estado.resultados) = v_n THEN
    RAISE EXCEPTION 'Conjunto já foi rolado; use a renovação após esgotar os dados disponíveis' USING ERRCODE = '0A000';
  END IF;

  IF cardinality(v_estado.bloqueados) >= v_n THEN
    RAISE EXCEPTION 'Todos os dados da instância estão bloqueados por dano' USING ERRCODE = '55000';
  END IF;

  FOR v_i IN 1..v_n LOOP
    IF (v_i - 1) = ANY(v_estado.bloqueados) THEN
      v_orig := array_append(v_orig, 0);
    ELSE
      v_orig := array_append(v_orig, (floor(random() * v_estado.dados[v_i]) + 1)::integer);
    END IF;
  END LOOP;

  SELECT f.out_resultados, f.out_zerados_fadiga
    INTO v_res, v_zerados
    FROM xerife_6b.aplicar_fadiga_cascata(v_orig, v_estado.bloqueados, v_estado.fadiga - 0) f;
    SELECT 0 + coalesce(sum(v_orig[pos+1]),0)::integer INTO v_absorvida FROM unnest(v_zerados) pos;
    SELECT ARRAY(SELECT DISTINCT pos FROM unnest(v_estado.bloqueados || v_zerados) pos ORDER BY pos)
      INTO v_estado.bloqueados;
    v_zerados := '{}'::integer[];

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(v_estado.dados, v_res, '{}'::integer[], v_estado.bloqueados, v_zerados) d;

  UPDATE public.mesa_6b_instancia
     SET resultados_originais = v_orig,
         resultados = v_res,
         consumidos = '{}'::integer[],
         fadiga_absorvida = coalesce(v_absorvida, 0),
         bloqueados = v_estado.bloqueados,
         zerados_fadiga = v_zerados,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'ROLL_INITIAL', p_versao, v_estado.versao, v_snap
  );
  PERFORM xerife_6b.sincronizar_token_status_instancia(v_estado);
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.ajustar_fadiga_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_nova_fadiga integer,
  p_op_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('SET_FATIGUE',p_versao,p_nova_fadiga);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_res integer[];
  v_zerados integer[];
  v_absorvida integer;
  v_usados integer[];
  v_esgotado boolean;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.ajustar_fadiga_instancia_148(p_mesa,p_instance,p_versao,p_nova_fadiga,p_op_id);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL OR p_nova_fadiga IS NULL OR p_nova_fadiga NOT BETWEEN 0 AND 40 THEN
    RAISE EXCEPTION 'Valor de fadiga inválido (permitido 0..40)' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  IF v_estado.fadiga_absorvida IS NULL OR cardinality(v_estado.zerados_fadiga)>0 THEN RAISE EXCEPTION 'Fadiga legada exige conciliação' USING ERRCODE='55000'; END IF;
  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = 'PT409';
  END IF;

  v_n := cardinality(v_estado.dados);
  v_res := v_estado.resultados;
  v_zerados := v_estado.zerados_fadiga;

  IF cardinality(v_estado.resultados_originais) = v_n THEN
    SELECT f.out_resultados, f.out_zerados_fadiga
      INTO v_res, v_zerados
      FROM xerife_6b.aplicar_fadiga_cascata(v_estado.resultados_originais, v_estado.bloqueados, p_nova_fadiga - least(v_estado.fadiga_absorvida, p_nova_fadiga)) f;
    SELECT least(v_estado.fadiga_absorvida, p_nova_fadiga) + coalesce(sum(v_estado.resultados_originais[pos+1]),0)::integer INTO v_absorvida FROM unnest(v_zerados) pos;
    SELECT ARRAY(SELECT DISTINCT pos FROM unnest(v_estado.bloqueados || v_zerados) pos ORDER BY pos)
      INTO v_estado.bloqueados;
    v_zerados := '{}'::integer[];
  END IF;

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_res, v_estado.consumidos, v_estado.bloqueados, v_zerados
    ) d;

  UPDATE public.mesa_6b_instancia
     SET fadiga = p_nova_fadiga,
         resultados = v_res,
         fadiga_absorvida = coalesce(v_absorvida, 0),
         bloqueados = v_estado.bloqueados,
         zerados_fadiga = v_zerados,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'SET_FATIGUE', p_versao, v_estado.versao, v_snap
  );
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.renovar_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_op_id text DEFAULT NULL,
  p_aplicar_fadiga boolean DEFAULT true
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('RENEW',p_versao,p_aplicar_fadiga);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_next_fadiga integer;
  v_orig integer[] := '{}'::integer[];
  v_res integer[];
  v_zerados integer[];
  v_absorvida integer;
  v_usados integer[];
  v_esgotado boolean;
  v_i integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.renovar_instancia_148(p_mesa,p_instance,p_versao,p_op_id,p_aplicar_fadiga);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL THEN
    RAISE EXCEPTION 'Parâmetros inválidos para renovação' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  v_n := cardinality(v_estado.dados);
  IF v_estado.versao = 0 OR cardinality(v_estado.resultados) <> v_n THEN
    RAISE EXCEPTION 'Conjunto ainda não foi rolado inicialmente' USING ERRCODE = '55000';
  END IF;

  IF v_estado.fadiga_absorvida IS NULL OR cardinality(v_estado.zerados_fadiga)>0 THEN RAISE EXCEPTION 'Fadiga legada exige conciliação' USING ERRCODE='55000'; END IF;
  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = 'PT409';
  END IF;

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_estado.resultados, v_estado.consumidos, v_estado.bloqueados, v_estado.zerados_fadiga
    ) d;

  IF NOT v_esgotado THEN
    RAISE EXCEPTION 'Renovação permitida somente após esgotar todos os dados disponíveis da instância' USING ERRCODE = '55000';
  END IF;

  IF cardinality(v_estado.bloqueados) >= v_n THEN
    RAISE EXCEPTION 'Todos os dados da instância estão bloqueados por dano' USING ERRCODE = '55000';
  END IF;

  v_next_fadiga := CASE
    WHEN coalesce(p_aplicar_fadiga, true) THEN least(40, v_estado.fadiga + 1)
    ELSE v_estado.fadiga
  END;

  FOR v_i IN 1..v_n LOOP
    IF (v_i - 1) = ANY(v_estado.bloqueados) THEN
      v_orig := array_append(v_orig, 0);
    ELSE
      v_orig := array_append(v_orig, (floor(random() * v_estado.dados[v_i]) + 1)::integer);
    END IF;
  END LOOP;

  SELECT f.out_resultados, f.out_zerados_fadiga
    INTO v_res, v_zerados
    FROM xerife_6b.aplicar_fadiga_cascata(v_orig, v_estado.bloqueados, v_next_fadiga - 0) f;
    SELECT 0 + coalesce(sum(v_orig[pos+1]),0)::integer INTO v_absorvida FROM unnest(v_zerados) pos;
    SELECT ARRAY(SELECT DISTINCT pos FROM unnest(v_estado.bloqueados || v_zerados) pos ORDER BY pos)
      INTO v_estado.bloqueados;
    v_zerados := '{}'::integer[];

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_res, '{}'::integer[], v_estado.bloqueados, v_zerados
    ) d;

  UPDATE public.mesa_6b_instancia
     SET fadiga = v_next_fadiga,
         resultados_originais = v_orig,
         resultados = v_res,
         consumidos = '{}'::integer[],
         fadiga_absorvida = coalesce(v_absorvida, 0),
         bloqueados = v_estado.bloqueados,
         zerados_fadiga = v_zerados,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'RENEW', p_versao, v_estado.versao, v_snap
  );
  PERFORM xerife_6b.sincronizar_token_status_instancia(v_estado);
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;

CREATE OR REPLACE FUNCTION xerife_6b.inicializar_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_dados integer[],
  p_op_id text DEFAULT NULL,
  p_mapa uuid DEFAULT NULL,
  p_token uuid DEFAULT NULL,
  p_source_id text DEFAULT NULL,
  p_source_type text DEFAULT 'custom',
  p_fadiga integer DEFAULT 0,
  p_resultados_iniciais integer[] DEFAULT NULL,
  p_consumidos_iniciais integer[] DEFAULT NULL,
  p_bloqueados_iniciais integer[] DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_n integer;
  v_pedido jsonb:=jsonb_build_array('INIT',p_dados,p_mapa,p_token,p_source_id,p_source_type,p_fadiga,p_resultados_iniciais,p_consumidos_iniciais,p_bloqueados_iniciais);
  v_anterior xerife_6b.instancia_operacoes;
  v_source_type text := CASE WHEN p_source_type IN ('oficial', 'custom', 'mesa_npc') THEN p_source_type ELSE 'custom' END;
  v_fadiga integer := greatest(0, least(40, coalesce(p_fadiga, 0)));
  v_orig integer[] := '{}'::integer[];
  v_res integer[] := '{}'::integer[];
  v_zerados integer[] := '{}'::integer[];
  v_cons integer[] := '{}'::integer[];
  v_bloq integer[] := '{}'::integer[];
  v_usados integer[] := '{}'::integer[];
  v_esgotado boolean := false;
  v_versao bigint := 0;
  v_token_id uuid := NULL;
  v_mapa_id uuid := p_mapa;
  v_i integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.inicializar_instancia_148(p_mesa,p_instance,p_dados,p_op_id,p_mapa,p_token,p_source_id,p_source_type,p_fadiga,p_resultados_iniciais,p_consumidos_iniciais,p_bloqueados_iniciais);
  END IF;

  IF p_instance IS NULL OR p_dados IS NULL OR nullif(btrim(p_op_id),'') IS NULL THEN
    RAISE EXCEPTION 'Parâmetros inválidos para inicializar 6B da instância' USING ERRCODE = '22023';
  END IF;

  v_n := cardinality(p_dados);
  IF v_n IS NULL OR v_n NOT BETWEEN 1 AND 15 OR NOT (p_dados <@ ARRAY[4, 6, 8, 10, 12]::integer[]) THEN
    RAISE EXCEPTION 'Composição de dados inválida: permitido de 1 a 15 dados (d4, d6, d8, d10, d12)' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF FOUND THEN
    SELECT * INTO v_anterior FROM xerife_6b.instancia_operacoes WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=btrim(p_op_id);
    IF FOUND AND (v_anterior.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) OR v_anterior.actor_id IS DISTINCT FROM auth.uid()) THEN
      RAISE EXCEPTION 'Pedido de inicialização divergente' USING ERRCODE='PT409';
    END IF;
    IF FOUND THEN
      IF v_anterior.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_anterior.response_snapshot || jsonb_build_object('idempotentReplay',true);
    END IF;
    RETURN xerife_6b.serializar_instancia(v_estado, true);
  END IF;

  -- O estado existente retorna acima, inclusive na reconexão. Uma importação
  -- legada com fadiga carece de prova do valor já absorvido por ferimentos.
  IF v_fadiga > 0 AND cardinality(p_resultados_iniciais) > 0 THEN
    RAISE EXCEPTION 'A importação desta rolagem exige conciliação da fadiga anterior' USING ERRCODE = '55000';
  END IF;

  IF p_token IS NOT NULL THEN
    SELECT id, mapa_id INTO v_token_id, v_mapa_id
    FROM public.mesa_tokens
    WHERE id = p_token AND mesa_id = p_mesa AND owner_type = 'creature' AND owner_ref = p_instance;
  ELSE
    SELECT id, mapa_id INTO v_token_id, v_mapa_id
    FROM public.mesa_tokens
    WHERE mesa_id = p_mesa AND owner_type = 'creature' AND owner_ref = p_instance
    ORDER BY updated_at DESC NULLS LAST
    LIMIT 1;
  END IF;
  IF v_token_id IS NULL OR (p_mapa IS NOT NULL AND p_mapa IS DISTINCT FROM v_mapa_id) THEN
    RAISE EXCEPTION 'Token de instância ausente ou de outro mapa' USING ERRCODE='42501';
  END IF;

  IF p_bloqueados_iniciais IS NOT NULL AND cardinality(p_bloqueados_iniciais) > 0 THEN
    SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}'::integer[])
      INTO v_bloq
      FROM unnest(p_bloqueados_iniciais) AS t(x)
      WHERE x IS NOT NULL AND x >= 0 AND x < v_n;
  END IF;

  IF p_resultados_iniciais IS NOT NULL AND cardinality(p_resultados_iniciais) = v_n THEN
    FOR v_i IN 1..v_n LOOP
      IF (v_i - 1) = ANY(v_bloq) THEN
        v_orig := array_append(v_orig, 0);
      ELSE
        v_orig := array_append(
          v_orig,
          greatest(0, least(p_dados[v_i], coalesce(p_resultados_iniciais[v_i], 0)))
        );
      END IF;
    END LOOP;

    IF EXISTS (SELECT 1 FROM unnest(v_orig) AS x WHERE x > 0) OR cardinality(v_bloq) > 0 THEN
      SELECT f.out_resultados, f.out_zerados_fadiga
        INTO v_res, v_zerados
        FROM xerife_6b.aplicar_fadiga_cascata(v_orig, v_bloq, v_fadiga) f;

      IF p_consumidos_iniciais IS NOT NULL AND cardinality(p_consumidos_iniciais) > 0 THEN
        SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}'::integer[])
          INTO v_cons
          FROM unnest(p_consumidos_iniciais) AS t(x)
          WHERE x IS NOT NULL AND x >= 0 AND x < v_n AND NOT (x = ANY(v_bloq));
      END IF;

      SELECT d.out_usados, d.out_esgotado
        INTO v_usados, v_esgotado
        FROM xerife_6b.recalcular_derivados_instancia(p_dados, v_res, v_cons, v_bloq, v_zerados) d;

      v_versao := 1;
    ELSE
      v_orig := '{}'::integer[];
      v_usados := v_bloq;
    END IF;
  ELSE
    v_usados := v_bloq;
  END IF;

  INSERT INTO public.mesa_6b_instancia (
    mesa_id, instance_id, mapa_id, token_id, source_id, source_type,
    enabled, versao, dados, resultados_originais, resultados,
    consumidos, bloqueados, zerados_fadiga, usados, fadiga, esgotado,
    last_op_id, updated_at
  ) VALUES (
    p_mesa, p_instance, v_mapa_id, v_token_id, p_source_id, v_source_type,
    true, v_versao, p_dados, v_orig, v_res,
    v_cons, v_bloq, v_zerados, v_usados, v_fadiga, v_esgotado,
    nullif(btrim(coalesce(p_op_id, '')), ''), clock_timestamp()
  )
  RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(p_mesa, p_instance, p_op_id, 'INIT', 0, v_estado.versao, v_snap);
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=btrim(p_op_id);
  PERFORM xerife_6b.sincronizar_token_status_instancia(v_estado);
  RETURN v_snap;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.consumir_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_indices integer[],
  p_op_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('CONSUME',p_versao,p_indices);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_next_cons integer[];
  v_usados integer[];
  v_esgotado boolean;
  v_consumed_vals integer[] := '{}'::integer[];
  v_consumed_bonus integer := 0;
  v_idx integer;
  v_val integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.consumir_instancia_148(p_mesa,p_instance,p_versao,p_indices,p_op_id);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL OR p_indices IS NULL OR cardinality(p_indices) = 0 THEN
    RAISE EXCEPTION 'Parâmetros inválidos para consumo de dados' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  v_n := cardinality(v_estado.dados);
  IF v_estado.versao = 0 OR cardinality(v_estado.resultados) <> v_n THEN
    RAISE EXCEPTION 'Conjunto da instância ainda não foi rolado' USING ERRCODE = '55000';
  END IF;

  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = '40001';
  END IF;

  IF EXISTS (SELECT 1 FROM unnest(p_indices) x WHERE x IS NULL OR x < 0 OR x >= v_n) THEN
    RAISE EXCEPTION 'Índice de dado fora do intervalo válido' USING ERRCODE = '22023';
  END IF;

  IF (SELECT count(*) <> count(DISTINCT x) FROM unnest(p_indices) x) THEN
    RAISE EXCEPTION 'Índices duplicados na mesma operação de consumo' USING ERRCODE = '22023';
  END IF;

  FOREACH v_idx IN ARRAY p_indices LOOP
    IF v_idx = ANY(v_estado.usados)
       OR v_idx = ANY(v_estado.consumidos)
       OR v_idx = ANY(v_estado.bloqueados)
       OR v_idx = ANY(v_estado.zerados_fadiga)
       OR coalesce(v_estado.resultados[v_idx + 1], 0) <= 0 THEN
      RAISE EXCEPTION 'Dado % indisponível (já consumido, bloqueado por dano ou zerado por fadiga)', v_idx
        USING ERRCODE = '22023';
    END IF;
    v_val := v_estado.resultados[v_idx + 1];
    v_consumed_vals := array_append(v_consumed_vals, v_val);
    v_consumed_bonus := v_consumed_bonus + v_val;
  END LOOP;

  SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}'::integer[])
    INTO v_next_cons
    FROM unnest(v_estado.consumidos || p_indices) AS t(x);

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_estado.resultados, v_next_cons, v_estado.bloqueados, v_estado.zerados_fadiga
    ) d;

  UPDATE public.mesa_6b_instancia
     SET consumidos = v_next_cons,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(
    v_estado,
    false,
    jsonb_build_object(
      'consumedIndices', p_indices,
      'consumedValues', v_consumed_vals,
      'consumedBonus', v_consumed_bonus
    )
  );
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'CONSUME', p_versao, v_estado.versao, v_snap
  );
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.aplicar_dano_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_dano integer,
  p_indices_escolhidos integer[],
  p_op_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('APPLY_DAMAGE',p_versao,p_dano,p_indices_escolhidos);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_intact_count integer;
  v_required integer;
  v_next_bloq integer[];
  v_next_orig integer[];
  v_next_res integer[];
  v_next_zerados integer[];
  v_usados integer[];
  v_esgotado boolean;
  v_idx integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'defensor');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.aplicar_dano_instancia_148(p_mesa,p_instance,p_versao,p_dano,p_indices_escolhidos,p_op_id);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL OR p_dano IS NULL OR p_dano <= 0 OR p_indices_escolhidos IS NULL THEN
    RAISE EXCEPTION 'Parâmetros inválidos para aplicação de dano' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = '40001';
  END IF;

  v_n := cardinality(v_estado.dados);
  v_intact_count := greatest(0, v_n - cardinality(v_estado.bloqueados));
  IF v_intact_count = 0 THEN
    RAISE EXCEPTION 'Todos os dados já estão bloqueados por dano' USING ERRCODE = '55000';
  END IF;

  v_required := least(p_dano, v_intact_count);
  IF cardinality(p_indices_escolhidos) <> v_required THEN
    RAISE EXCEPTION 'O defensor deve escolher exatamente % dado(s) intacto(s) para bloquear', v_required
      USING ERRCODE = '22023';
  END IF;

  IF (SELECT count(*) <> count(DISTINCT x) FROM unnest(p_indices_escolhidos) x) THEN
    RAISE EXCEPTION 'Não é permitido escolher duas vezes o mesmo dado' USING ERRCODE = '22023';
  END IF;

  FOREACH v_idx IN ARRAY p_indices_escolhidos LOOP
    IF v_idx IS NULL OR v_idx < 0 OR v_idx >= v_n THEN
      RAISE EXCEPTION 'Índice de dado inválido (%): fora de 0..%', v_idx, v_n - 1 USING ERRCODE = '22023';
    END IF;
    IF v_idx = ANY(v_estado.bloqueados) THEN
      RAISE EXCEPTION 'O dado % já está bloqueado por dano', v_idx USING ERRCODE = '22023';
    END IF;
  END LOOP;

  SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}'::integer[])
    INTO v_next_bloq
    FROM unnest(v_estado.bloqueados || p_indices_escolhidos) AS t(x);

  v_next_orig := v_estado.resultados_originais;
  v_next_res := v_estado.resultados;
  IF cardinality(v_next_res) = v_n THEN
    FOREACH v_idx IN ARRAY p_indices_escolhidos LOOP
      v_next_orig[v_idx + 1] := 0;
      v_next_res[v_idx + 1] := 0;
    END LOOP;
  END IF;

  SELECT coalesce(array_agg(x ORDER BY x), '{}'::integer[])
    INTO v_next_zerados
    FROM unnest(v_estado.zerados_fadiga) AS t(x)
    WHERE NOT (x = ANY(v_next_bloq));

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_next_res, v_estado.consumidos, v_next_bloq, v_next_zerados
    ) d;

  UPDATE public.mesa_6b_instancia
     SET bloqueados = v_next_bloq,
         resultados_originais = v_next_orig,
         resultados = v_next_res,
         zerados_fadiga = v_next_zerados,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'APPLY_DAMAGE', p_versao, v_estado.versao, v_snap
  );
  PERFORM xerife_6b.sincronizar_token_status_instancia(v_estado);
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;
CREATE OR REPLACE FUNCTION xerife_6b.curar_dano_instancia(
  p_mesa uuid,
  p_instance uuid,
  p_versao bigint,
  p_indices_curados integer[],
  p_op_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_estado public.mesa_6b_instancia;
  v_op record;
  v_pedido jsonb := jsonb_build_array('HEAL_DAMAGE',p_versao,p_indices_curados);
  v_clean_op text := nullif(btrim(coalesce(p_op_id, '')), '');
  v_n integer;
  v_next_bloq integer[];
  v_usados integer[];
  v_esgotado boolean;
  v_idx integer;
  v_snap jsonb;
BEGIN
  PERFORM xerife_6b.autorizar_instancia(p_mesa, p_instance, 'mestre');
  IF NOT EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa) THEN
    RETURN xerife_6b.curar_dano_instancia_148(p_mesa,p_instance,p_versao,p_indices_curados,p_op_id);
  END IF;

  IF p_instance IS NULL OR p_versao IS NULL OR p_indices_curados IS NULL OR cardinality(p_indices_curados) = 0 THEN
    RAISE EXCEPTION 'Parâmetros inválidos para cura de dano' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_estado
  FROM public.mesa_6b_instancia
  WHERE mesa_id = p_mesa AND instance_id = p_instance
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Instância de 6B não encontrada' USING ERRCODE = '55000';
  END IF;

  IF v_clean_op IS NULL THEN RAISE EXCEPTION 'Identificador obrigatório' USING ERRCODE='22023'; END IF;
  IF v_clean_op IS NOT NULL THEN
    SELECT * INTO v_op
    FROM xerife_6b.instancia_operacoes
    WHERE mesa_id = p_mesa AND instance_id = p_instance AND op_id = v_clean_op;
    IF FOUND THEN
      IF v_op.actor_id IS DISTINCT FROM auth.uid() OR v_op.impressao IS DISTINCT FROM sha256(convert_to(v_pedido::text,'UTF8')) THEN
        RAISE EXCEPTION 'Pedido divergente ou recibo legado' USING ERRCODE='PT409';
      END IF;
      IF v_op.response_snapshot IS NULL THEN
        RAISE EXCEPTION 'Operação já confirmada. Resultado detalhado indisponível.' USING ERRCODE='PT410';
      END IF;
      RETURN v_op.response_snapshot || jsonb_build_object('idempotentReplay', true);
    END IF;
  END IF;

  IF v_estado.versao <> p_versao THEN
    RAISE EXCEPTION 'Versão desatualizada' USING ERRCODE = '40001';
  END IF;

  IF cardinality(p_indices_curados)<>(SELECT count(distinct i) FROM unnest(p_indices_curados) i) THEN
    RAISE EXCEPTION 'Posição repetida na cura' USING ERRCODE='22023'; END IF;
  v_n := cardinality(v_estado.dados);
  FOREACH v_idx IN ARRAY p_indices_curados LOOP
    IF v_idx IS NULL OR v_idx < 0 OR v_idx >= v_n OR NOT (v_idx = ANY(v_estado.bloqueados)) THEN
      RAISE EXCEPTION 'O dado % não está bloqueado por dano', v_idx USING ERRCODE = '22023';
    END IF;
  END LOOP;

  SELECT coalesce(array_agg(x ORDER BY x), '{}'::integer[])
    INTO v_next_bloq
    FROM unnest(v_estado.bloqueados) AS t(x)
    WHERE NOT (x = ANY(p_indices_curados));

  SELECT d.out_usados, d.out_esgotado
    INTO v_usados, v_esgotado
    FROM xerife_6b.recalcular_derivados_instancia(
      v_estado.dados, v_estado.resultados, v_estado.consumidos, v_next_bloq, v_estado.zerados_fadiga
    ) d;

  UPDATE public.mesa_6b_instancia
     SET bloqueados = v_next_bloq,
         usados = v_usados,
         esgotado = v_esgotado,
         versao = v_estado.versao + 1,
         last_op_id = coalesce(v_clean_op, last_op_id),
         updated_at = clock_timestamp()
   WHERE mesa_id = p_mesa AND instance_id = p_instance
   RETURNING * INTO v_estado;

  v_snap := xerife_6b.serializar_instancia(v_estado, false);
  PERFORM xerife_6b.registrar_operacao_instancia(
    p_mesa, p_instance, v_clean_op, 'HEAL_DAMAGE', p_versao, v_estado.versao, v_snap
  );
  PERFORM xerife_6b.sincronizar_token_status_instancia(v_estado);
  UPDATE xerife_6b.instancia_operacoes SET pedido=v_pedido
   WHERE mesa_id=p_mesa AND instance_id=p_instance AND op_id=v_clean_op;
  RETURN v_snap;
END $$;
COMMIT;
