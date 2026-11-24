-- COM-13 (Pacote 11.3B): Acoplamento exclusivo 1:1 Luneta Aprimorada <-> Arma de Fogo Longa,
-- separação estrita de arcos/bestas (J03), vínculo autoritativo em invest/consume (J02/J10),
-- operação controlada de instalação (gerenciar_acoplamento_luneta_ficha) e trigger anti-adulteração em public.fichas.
-- NÃO modifica nenhuma das 3 migrações anteriores (170000, 200000, 203000).

-- 1. Classificação canônica de armas para mira e elegibilidade de Luneta Aprimorada (Fase D)
CREATE OR REPLACE FUNCTION public.classificar_arma_mira_combate(
  p_item jsonb
) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_group text;
  v_list_id text;
  v_name_norm text;
  v_slot_norm text;
  v_alcance_norm text;
  v_m_match text[];
  v_meters numeric := NULL;
  v_has_melee_alcance boolean := false;
  v_has_ranged_alcance boolean := false;
BEGIN
  IF p_item IS NULL OR jsonb_typeof(p_item) <> 'object' THEN
    RETURN jsonb_build_object(
      'aimCategory', 'desconhecida',
      'isRanged', false,
      'isLongFirearm', false,
      'weaponKind', 'invalid'
    );
  END IF;

  v_group := translate(
    lower(btrim(coalesce(p_item->>'group', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  IF v_group <> 'armas' THEN
    RETURN jsonb_build_object(
      'aimCategory', 'desconhecida',
      'isRanged', false,
      'isLongFirearm', false,
      'weaponKind', 'non_weapon'
    );
  END IF;

  v_list_id := translate(
    lower(btrim(coalesce(p_item->>'listId', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  v_name_norm := translate(
    lower(btrim(coalesce(p_item->>'name', p_item->>'nome', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  v_slot_norm := translate(
    lower(btrim(coalesce(
      p_item->>'slotCategory',
      p_item->>'category',
      p_item->>'subtipo',
      p_item->'attrs'->>'subtipo',
      p_item->'attrs'->>'uso',
      ''
    ))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  v_alcance_norm := translate(
    lower(btrim(coalesce(p_item->'attrs'->>'alcance', p_item->'attrs'->>'raio', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );

  v_has_melee_alcance := (
    position('corpo' IN v_alcance_norm) > 0
    OR position('c.a.c' IN v_alcance_norm) > 0
  );
  IF v_alcance_norm <> '' AND NOT v_has_melee_alcance THEN
    v_m_match := regexp_match(v_alcance_norm, '(\d+(?:[.,]\d+)?)');
    IF v_m_match IS NOT NULL THEN
      v_meters := replace(v_m_match[1], ',', '.')::numeric;
      v_has_ranged_alcance := (v_meters > 0);
    END IF;
  END IF;

  -- 1.1 Corpo a corpo (inclusive itens corpo-a-corpo presentes em arcos_e_bestas.json ou listId falsificado)
  IF v_list_id = 'armas_corpo_a_corpo'
     OR v_slot_norm IN ('corpo_a_corpo', 'combate_corpo_a_corpo', 'melee', 'desarmado')
     OR (v_has_melee_alcance AND NOT v_has_ranged_alcance)
     OR v_name_norm ~ '(^|[^a-z])(faca|machete|machado|machadinha|lanca de combate|lamina|laminas|espada|punhal|adaga|picareta|chicote|clava|porrete|bastao|soqueira|arma improvisada)([^a-z]|$)' THEN
    RETURN jsonb_build_object(
      'aimCategory', 'corpo_a_corpo',
      'isRanged', false,
      'isLongFirearm', false,
      'weaponKind', 'melee'
    );
  END IF;

  -- 1.2 Arcos e bestas (elegíveis para mira padrão 1d4, NUNCA para Luneta Aprimorada — J03 / AC04)
  -- Executado ANTES de armas de fogo longas para impedir falsificação via listId='rifles' em arco/besta.
  IF v_list_id = 'arcos_e_bestas'
     OR v_slot_norm IN ('arco', 'besta')
     OR v_name_norm ~ '(^|[^a-z])(arco|besta|crossbow|bow)([^a-z]|$)' THEN
    RETURN jsonb_build_object(
      'aimCategory', 'arma_longa',
      'isRanged', true,
      'isLongFirearm', false,
      'weaponKind', 'bow_or_crossbow'
    );
  END IF;

  -- 1.3 Explosivos, arremesso e armas estranhas (nunca armas de fogo longas elegíveis a luneta)
  IF v_list_id IN ('explosivos_e_armas_de_arremesso', 'armas_estranhas') THEN
    RETURN jsonb_build_object(
      'aimCategory', 'arma_curta',
      'isRanged', true,
      'isLongFirearm', false,
      'weaponKind', 'thrown_or_strange'
    );
  END IF;

  -- 1.4 Armas de fogo curtas (inclusive detecção de listId falsificado em revólver/pistola/cano serrado)
  IF v_list_id IN ('revolveres', 'pistolas', 'armas_fogo_curtas')
     OR v_slot_norm IN ('arma_curta', 'armas_curtas', 'combate_arma_curta', 'pistola', 'revolver')
     OR v_name_norm ~ '(^|[^a-z])(revolver|pistola|derringer|garrucha|colt|schofield|lemat|cano serrado)([^a-z]|$)' THEN
    RETURN jsonb_build_object(
      'aimCategory', 'arma_curta',
      'isRanged', true,
      'isLongFirearm', false,
      'weaponKind', 'short_firearm'
    );
  END IF;

  -- 1.5 Armas de fogo longas oficiais (únicas elegíveis para acoplamento de Luneta Aprimorada)
  IF v_list_id IN ('rifles', 'espingardas_de_repeticao', 'escopetas', 'armas_fogo_longas') THEN
    IF v_name_norm = '' THEN
      RETURN jsonb_build_object(
        'aimCategory', 'desconhecida',
        'isRanged', false,
        'isLongFirearm', false,
        'weaponKind', 'invalid_empty_name'
      );
    END IF;
    RETURN jsonb_build_object(
      'aimCategory', 'arma_longa',
      'isRanged', true,
      'isLongFirearm', true,
      'weaponKind', 'long_firearm'
    );
  END IF;

  -- 1.6 Fichas legadas SEM listId (somente quando listId é vazio — nunca aceita listId desconhecido/falsificado)
  IF v_list_id = '' THEN
    IF v_slot_norm IN ('arma_longa', 'armas_longas', 'combate_arma_longa', 'rifle', 'espingarda', 'escopeta')
       AND (
         v_name_norm ~ '(rifle|winchester|carabina|espingarda|escopeta|mosquete|arcabuz|sharps|henry|spencer|springfield|lancaster|litchfield|evans|carcano|ferrolho|remington|elefante|barril duplo|pump|semi auto|repetidora)'
         OR coalesce(v_meters, 0) > 30
       ) THEN
      RETURN jsonb_build_object(
        'aimCategory', 'arma_longa',
        'isRanged', true,
        'isLongFirearm', true,
        'weaponKind', 'long_firearm_legacy'
      );
    END IF;

    IF v_name_norm ~ '(rifle|winchester|carabina|espingarda|escopeta|mosquete|arcabuz|sharps|henry|spencer|springfield|lancaster|litchfield|evans|carcano|ferrolho|remington|elefante)' THEN
      RETURN jsonb_build_object(
        'aimCategory', 'arma_longa',
        'isRanged', true,
        'isLongFirearm', true,
        'weaponKind', 'long_firearm_legacy'
      );
    END IF;

    IF coalesce(v_meters, 0) > 30 THEN
      RETURN jsonb_build_object(
        'aimCategory', 'arma_longa',
        'isRanged', true,
        'isLongFirearm', false,
        'weaponKind', 'ranged_long_unverified'
      );
    ELSIF coalesce(v_meters, 0) > 0 THEN
      RETURN jsonb_build_object(
        'aimCategory', 'arma_curta',
        'isRanged', true,
        'isLongFirearm', false,
        'weaponKind', 'ranged_short_legacy'
      );
    END IF;
  END IF;

  -- 1.7 Categoria desconhecida ou listId não reconhecido -> rejeitado
  RETURN jsonb_build_object(
    'aimCategory', 'desconhecida',
    'isRanged', false,
    'isLongFirearm', false,
    'weaponKind', 'unknown'
  );
END $$;
REVOKE ALL ON FUNCTION public.classificar_arma_mira_combate(jsonb) FROM PUBLIC, anon, authenticated;

-- 2. Detector interno de item elegível como Luneta Aprimorada
CREATE OR REPLACE FUNCTION public.eh_item_luneta_aprimorada_mira(
  p_item jsonb
) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_group text;
  v_name_norm text;
BEGIN
  IF p_item IS NULL OR jsonb_typeof(p_item) <> 'object' THEN
    RETURN false;
  END IF;
  v_group := translate(
    lower(btrim(coalesce(p_item->>'group', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  IF v_group = 'armas' THEN
    RETURN false;
  END IF;
  IF coalesce((p_item->>'scopeDisabled')::boolean, false) THEN
    RETURN false;
  END IF;
  v_name_norm := translate(
    lower(btrim(coalesce(p_item->>'name', p_item->>'nome', ''))),
    'áàâãäéèêëíìîïóòôõöúùûüç',
    'aaaaaeeeeiiiiooooouuuuc'
  );
  IF v_name_norm = '' OR position('periscopio' IN v_name_norm) > 0 THEN
    RETURN false;
  END IF;
  RETURN (position('luneta' IN v_name_norm) > 0 AND position('aprimorad' IN v_name_norm) > 0);
END $$;
REVOKE ALL ON FUNCTION public.eh_item_luneta_aprimorada_mira(jsonb) FROM PUBLIC, anon, authenticated;

-- 3. Extrator determinístico dos vínculos de luneta em fichas.dados (usado pelo trigger anti-adulteração)
CREATE OR REPLACE FUNCTION public.extrair_vinculos_luneta_ficha(
  p_dados jsonb
) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', coalesce(e->>'id', ''),
          'group', lower(btrim(coalesce(e->>'group', ''))),
          'listId', lower(btrim(coalesce(e->>'listId', ''))),
          'name', lower(btrim(coalesce(e->>'name', e->>'nome', ''))),
          'qty', CASE WHEN coalesce(e->>'qty', '') ~ '^\d+$' THEN (e->>'qty')::integer ELSE 1 END,
          'attachedWeaponId', nullif(btrim(coalesce(e->>'attachedWeaponId', '')), ''),
          'installedScopeId', nullif(btrim(coalesce(e->>'installedScopeId', '')), ''),
          'scopeAttached', coalesce((e->>'scopeAttached')::boolean, false),
          'lunetaAcoplada', coalesce((e->>'lunetaAcoplada')::boolean, false),
          'scopeBindingVersion', e->>'scopeBindingVersion'
        )
        ORDER BY coalesce(e->>'id', ''), lower(btrim(coalesce(e->>'name', e->>'nome', '')))
      )
      FROM jsonb_array_elements(
        CASE
          WHEN p_dados IS NOT NULL AND jsonb_typeof(p_dados->'inventoryItems') = 'array'
            THEN p_dados->'inventoryItems'
          ELSE '[]'::jsonb
        END
      ) e
      WHERE jsonb_typeof(e) = 'object'
        AND (
          nullif(btrim(coalesce(e->>'attachedWeaponId', '')), '') IS NOT NULL
          OR nullif(btrim(coalesce(e->>'installedScopeId', '')), '') IS NOT NULL
          OR coalesce((e->>'scopeAttached')::boolean, false)
          OR coalesce((e->>'lunetaAcoplada')::boolean, false)
          OR (e ? 'scopeBindingVersion')
        )
    ),
    '[]'::jsonb
  );
$$;
REVOKE ALL ON FUNCTION public.extrair_vinculos_luneta_ficha(jsonb) FROM PUBLIC, anon, authenticated;

-- 4. Validador estrutural das invariantes I1..I5, I8, I9 sobre inventoryItems
CREATE OR REPLACE FUNCTION public.validar_estrutura_vinculos_luneta(
  p_dados jsonb
) RETURNS void
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_inv jsonb;
  v_item jsonb;
  v_partner jsonb;
  v_id text;
  v_att_wid text;
  v_inst_sid text;
  v_qty integer;
  v_cls jsonb;
  v_seen_ids text[] := ARRAY[]::text[];
  v_bound_weapons text[] := ARRAY[]::text[];
  v_bound_scopes text[] := ARRAY[]::text[];
BEGIN
  IF p_dados IS NULL OR jsonb_typeof(p_dados) <> 'object' THEN
    RETURN;
  END IF;
  v_inv := p_dados->'inventoryItems';
  IF v_inv IS NULL OR jsonb_typeof(v_inv) <> 'array' THEN
    RETURN;
  END IF;

  FOR v_item IN SELECT e FROM jsonb_array_elements(v_inv) e
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      CONTINUE;
    END IF;
    v_id := nullif(btrim(coalesce(v_item->>'id', '')), '');
    v_att_wid := nullif(btrim(coalesce(v_item->>'attachedWeaponId', '')), '');
    v_inst_sid := nullif(btrim(coalesce(v_item->>'installedScopeId', '')), '');
    v_qty := CASE WHEN coalesce(v_item->>'qty', '') ~ '^\d+$' THEN (v_item->>'qty')::integer ELSE 1 END;

    IF v_id IS NOT NULL THEN
      IF v_id = ANY(v_seen_ids) THEN
        RAISE EXCEPTION 'Integridade de inventário violada: identificador de instância duplicado (%)' , v_id USING ERRCODE = '22023';
      END IF;
      v_seen_ids := array_append(v_seen_ids, v_id);
    END IF;

    IF coalesce((v_item->>'scopeAttached')::boolean, false)
       OR coalesce((v_item->>'lunetaAcoplada')::boolean, false) THEN
      RAISE EXCEPTION 'Flags legadas scopeAttached/lunetaAcoplada não são permitidas como vínculo autoritativo' USING ERRCODE = '42501';
    END IF;

    IF v_att_wid IS NOT NULL THEN
      IF v_id IS NULL THEN
        RAISE EXCEPTION 'Luneta acoplada exige id de instância estável' USING ERRCODE = '22023';
      END IF;
      IF NOT public.eh_item_luneta_aprimorada_mira(v_item) THEN
        RAISE EXCEPTION 'Apenas Luneta Aprimorada válida pode possuir attachedWeaponId' USING ERRCODE = '22023';
      END IF;
      IF v_qty <> 1 THEN
        RAISE EXCEPTION 'Luneta acoplada deve ser instância individual (qty = 1)' USING ERRCODE = '22023';
      END IF;
      IF v_att_wid = ANY(v_bound_weapons) THEN
        RAISE EXCEPTION 'Invariante I2 violada: arma (%) já possui outra luneta acoplada', v_att_wid USING ERRCODE = '22023';
      END IF;
      v_bound_weapons := array_append(v_bound_weapons, v_att_wid);

      SELECT p INTO v_partner
      FROM jsonb_array_elements(v_inv) p
      WHERE jsonb_typeof(p) = 'object' AND coalesce(p->>'id', '') = v_att_wid
      LIMIT 1;

      IF v_partner IS NULL THEN
        RAISE EXCEPTION 'Invariante I9 violada: arma vinculada (%) não existe no inventário', v_att_wid USING ERRCODE = '22023';
      END IF;
      IF nullif(btrim(coalesce(v_partner->>'installedScopeId', '')), '') IS DISTINCT FROM v_id THEN
        RAISE EXCEPTION 'Vínculo bidirecional inconsistente entre luneta (%) e arma (%)', v_id, v_att_wid USING ERRCODE = '22023';
      END IF;
      v_cls := public.classificar_arma_mira_combate(v_partner);
      IF NOT coalesce((v_cls->>'isLongFirearm')::boolean, false) THEN
        RAISE EXCEPTION 'Invariante I4 violada: arma vinculada (%) não é arma de fogo longa elegível', v_att_wid USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_inst_sid IS NOT NULL THEN
      IF v_id IS NULL THEN
        RAISE EXCEPTION 'Arma com luneta instalada exige id de instância estável' USING ERRCODE = '22023';
      END IF;
      IF v_qty <> 1 THEN
        RAISE EXCEPTION 'Arma com luneta instalada deve ser instância individual (qty = 1)' USING ERRCODE = '22023';
      END IF;
      IF v_inst_sid = ANY(v_bound_scopes) THEN
        RAISE EXCEPTION 'Invariante I1 violada: luneta (%) não pode pertencer a duas armas', v_inst_sid USING ERRCODE = '22023';
      END IF;
      v_bound_scopes := array_append(v_bound_scopes, v_inst_sid);

      v_cls := public.classificar_arma_mira_combate(v_item);
      IF NOT coalesce((v_cls->>'isLongFirearm')::boolean, false) THEN
        RAISE EXCEPTION 'Invariante I4 violada: apenas arma de fogo longa elegível pode possuir installedScopeId' USING ERRCODE = '22023';
      END IF;

      SELECT p INTO v_partner
      FROM jsonb_array_elements(v_inv) p
      WHERE jsonb_typeof(p) = 'object' AND coalesce(p->>'id', '') = v_inst_sid
      LIMIT 1;

      IF v_partner IS NULL THEN
        RAISE EXCEPTION 'Invariante I9 violada: luneta instalada (%) não existe no inventário', v_inst_sid USING ERRCODE = '22023';
      END IF;
      IF nullif(btrim(coalesce(v_partner->>'attachedWeaponId', '')), '') IS DISTINCT FROM v_id THEN
        RAISE EXCEPTION 'Vínculo bidirecional inconsistente entre arma (%) e luneta (%)', v_id, v_inst_sid USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.validar_estrutura_vinculos_luneta(jsonb) FROM PUBLIC, anon, authenticated;

-- 5. Trigger anti-adulteração em public.fichas (cobre TODOS os caminhos de INSERT/UPDATE de authenticated/anon — AC06, AC07, AC08, AC10)
-- Nota de segurança: o trigger usa cláusula WHEN (current_user IN ('authenticated', 'anon')), avaliada no contexto
-- do chamador ANTES de entrar na função SECURITY DEFINER. Assim, nenhuma sessão comum consegue falsificar o bypass
-- via set_config/GUC (mesmo em erro, rollback ou reuso de conexão), enquanto a RPC autoritativa SECURITY DEFINER
-- (executada como owner do schema) valida estruturalmente com validar_estrutura_vinculos_luneta antes do UPDATE.
CREATE OR REPLACE FUNCTION public.validar_integridade_acoplamento_luneta_ficha()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_old_bind jsonb;
  v_new_bind jsonb;
  v_old_elem jsonb;
  v_new_elem jsonb;
  v_new_inv jsonb;
  v_old_id text;
  v_partner_id text;
  v_exists_self boolean;
  v_exists_partner boolean;
  v_combat_active boolean := false;
  v_only_full_pair_deletions boolean := true;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new_bind := public.extrair_vinculos_luneta_ficha(NEW.dados);
    IF jsonb_array_length(v_new_bind) > 0 THEN
      RAISE EXCEPTION 'Vínculo de luneta não pode ser criado diretamente na ficha; utilize a operação autoritativa controlada' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE' fora da RPC autoritativa
  IF OLD.dados IS NOT DISTINCT FROM NEW.dados THEN
    RETURN NEW;
  END IF;

  v_old_bind := public.extrair_vinculos_luneta_ficha(OLD.dados);
  v_new_bind := public.extrair_vinculos_luneta_ficha(NEW.dados);

  -- Preserva metadados autoritativos se o cliente os omitiu no save normal, mas bloqueia qualquer adulteração direta
  IF NOT (NEW.dados ? '_scopeBindingOps') AND (OLD.dados ? '_scopeBindingOps') THEN
    NEW.dados := NEW.dados || jsonb_build_object('_scopeBindingOps', OLD.dados->'_scopeBindingOps');
  ELSIF (OLD.dados->'_scopeBindingOps') IS DISTINCT FROM (NEW.dados->'_scopeBindingOps') THEN
    RAISE EXCEPTION 'Metadados autoritativos de acoplamento (_scopeBindingOps) são somente leitura' USING ERRCODE = '42501';
  END IF;

  IF NOT (NEW.dados ? '_scopeBindingAudit') AND (OLD.dados ? '_scopeBindingAudit') THEN
    NEW.dados := NEW.dados || jsonb_build_object('_scopeBindingAudit', OLD.dados->'_scopeBindingAudit');
  ELSIF (OLD.dados->'_scopeBindingAudit') IS DISTINCT FROM (NEW.dados->'_scopeBindingAudit') THEN
    RAISE EXCEPTION 'Trilha autoritativa de acoplamento (_scopeBindingAudit) é somente leitura' USING ERRCODE = '42501';
  END IF;

  IF v_old_bind = v_new_bind THEN
    IF jsonb_array_length(v_new_bind) > 0 THEN
      PERFORM public.validar_estrutura_vinculos_luneta(NEW.dados);
    END IF;
    RETURN NEW;
  END IF;

  -- Qualquer adição ou mutação em v_new_bind que não existia identicamente em v_old_bind é PROIBIDA
  FOR v_new_elem IN SELECT e FROM jsonb_array_elements(v_new_bind) e
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_old_bind) oe WHERE oe = v_new_elem
    ) THEN
      RAISE EXCEPTION 'Vínculo de luneta só pode ser criado ou alterado pela operação autoritativa controlada' USING ERRCODE = '42501';
    END IF;
  END LOOP;

  -- Verifica se a diferença consiste EXCLUSIVAMENTE na exclusão conjunta do par (arma + luneta instalada) fora de combate (I9/AC10).
  -- Se o item foi mantido no inventário sem vínculo (tentativa de desacoplar/remover luneta), BLOQUEIA (42501).
  v_new_inv := CASE
    WHEN NEW.dados IS NOT NULL AND jsonb_typeof(NEW.dados->'inventoryItems') = 'array'
      THEN NEW.dados->'inventoryItems'
    ELSE '[]'::jsonb
  END;

  FOR v_old_elem IN SELECT e FROM jsonb_array_elements(v_old_bind) e
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_new_bind) ne WHERE ne = v_old_elem
    ) THEN
      v_old_id := coalesce(v_old_elem->>'id', '');
      v_partner_id := coalesce(
        nullif(btrim(coalesce(v_old_elem->>'attachedWeaponId', '')), ''),
        nullif(btrim(coalesce(v_old_elem->>'installedScopeId', '')), '')
      );
      SELECT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_new_inv) x
        WHERE jsonb_typeof(x) = 'object' AND coalesce(x->>'id', '') = v_old_id
      ) INTO v_exists_self;

      SELECT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_new_inv) x
        WHERE jsonb_typeof(x) = 'object' AND coalesce(x->>'id', '') = coalesce(v_partner_id, '')
      ) INTO v_exists_partner;

      IF v_exists_self OR v_exists_partner THEN
        v_only_full_pair_deletions := false;
      END IF;
    END IF;
  END LOOP;

  IF NOT v_only_full_pair_deletions THEN
    RAISE EXCEPTION 'Vínculo de luneta só pode ser alterado pela operação autoritativa controlada (remoção/desacoplamento livre proibido)' USING ERRCODE = '42501';
  END IF;

  -- Mesmo exclusão conjunta do par (arma + luneta) é bloqueada durante combate ativo (AC06)
  IF NEW.mesa_id IS NOT NULL THEN
    SELECT coalesce((m.combate_ativo->>'ativo')::boolean, false)
    INTO v_combat_active
    FROM public.mesas m
    WHERE m.id = NEW.mesa_id;
    IF coalesce(v_combat_active, false) THEN
      RAISE EXCEPTION 'Não é permitido descartar arma com luneta instalada durante combate ativo' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF jsonb_array_length(v_new_bind) > 0 THEN
    PERFORM public.validar_estrutura_vinculos_luneta(NEW.dados);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validar_integridade_acoplamento_luneta_ficha() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER trg_validar_acoplamento_luneta_ficha
  BEFORE INSERT OR UPDATE ON public.fichas
  FOR EACH ROW
  WHEN (current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.validar_integridade_acoplamento_luneta_ficha();

-- 6. RPC autoritativa controlada para instalação exclusiva 1:1 de Luneta Aprimorada em Arma de Fogo Longa (Fase C)
CREATE OR REPLACE FUNCTION public.gerenciar_acoplamento_luneta_ficha(
  p_ficha_id uuid,
  p_operacao text,
  p_scope_item_id text,
  p_weapon_item_id text DEFAULT NULL,
  p_op_id text DEFAULT NULL,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ficha public.fichas%ROWTYPE;
  v_mesa public.mesas%ROWTYPE;
  v_op text := lower(btrim(coalesce(p_operacao, '')));
  v_scope_id text := nullif(btrim(coalesce(p_scope_item_id, '')), '');
  v_weapon_id text := nullif(btrim(coalesce(p_weapon_item_id, '')), '');
  v_op_id text := btrim(coalesce(p_op_id, ''));
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 200), '');
  v_gm boolean := false;
  v_dados jsonb;
  v_inv jsonb;
  v_ops jsonb;
  v_audit jsonb;
  v_prev jsonb;
  v_scope_pos integer := NULL;
  v_weapon_pos integer := NULL;
  v_scope_item jsonb := NULL;
  v_weapon_item jsonb := NULL;
  v_scope_qty integer := 1;
  v_weapon_qty integer := 1;
  v_final_scope_id text;
  v_final_weapon_id text;
  v_scope_name text;
  v_weapon_name text;
  v_cls jsonb;
  v_now text := to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_new_scope jsonb;
  v_new_weapon jsonb;
  v_out jsonb;
  v_other_ref boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_ficha_id IS NULL THEN
    RAISE EXCEPTION 'Identificador da ficha (p_ficha_id) é obrigatório' USING ERRCODE = '22023';
  END IF;
  IF v_op_id = '' THEN
    RAISE EXCEPTION 'Identificador único de operação (p_op_id) é obrigatório' USING ERRCODE = '22023';
  END IF;

  -- Regra obrigatória do proprietário (Seções 1 e 6): remoção/transferência bloqueada até definição de regra oficial
  IF v_op IN ('remove', 'uninstall', 'detach', 'transfer', 'reinstall') THEN
    RAISE EXCEPTION 'Remoção ou transferência de luneta instalada está bloqueada: uma luneta instalada pertence à arma até definição oficial de procedimento controlado' USING ERRCODE = '0A000';
  END IF;
  IF v_op <> 'install' THEN
    RAISE EXCEPTION 'Operação de acoplamento inválida: %', v_op USING ERRCODE = '22023';
  END IF;
  IF v_scope_id IS NULL OR v_weapon_id IS NULL THEN
    RAISE EXCEPTION 'Instalação exige p_scope_item_id e p_weapon_item_id válidos' USING ERRCODE = '22023';
  END IF;

  -- Lock exclusivo da ficha para impedir concorrência/duplicação (AC09)
  SELECT * INTO v_ficha FROM public.fichas WHERE id = p_ficha_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ficha não encontrada' USING ERRCODE = '22023';
  END IF;

  IF v_ficha.mesa_id IS NOT NULL THEN
    v_gm := public.is_mestre_da_mesa(v_ficha.mesa_id);
  END IF;
  IF v_ficha.usuario_id IS DISTINCT FROM auth.uid() AND NOT v_gm THEN
    RAISE EXCEPTION 'Sem permissão para alterar acoplamento de equipamentos nesta ficha' USING ERRCODE = '42501';
  END IF;

  -- Lock da mesa (quando vinculada) e bloqueio estrito durante combate ativo (AC06)
  IF v_ficha.mesa_id IS NOT NULL THEN
    SELECT * INTO v_mesa FROM public.mesas WHERE id = v_ficha.mesa_id FOR UPDATE;
    IF FOUND AND coalesce((v_mesa.combate_ativo->>'ativo')::boolean, false) THEN
      RAISE EXCEPTION 'Não é permitido instalar ou alterar acoplamento de luneta durante combate ativo' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_dados := coalesce(v_ficha.dados, '{}'::jsonb);
  v_ops := CASE WHEN jsonb_typeof(v_dados->'_scopeBindingOps') = 'object' THEN v_dados->'_scopeBindingOps' ELSE '{}'::jsonb END;
  v_audit := CASE WHEN jsonb_typeof(v_dados->'_scopeBindingAudit') = 'array' THEN v_dados->'_scopeBindingAudit' ELSE '[]'::jsonb END;

  -- Idempotência estrita (Fase C #9)
  IF v_ops ? v_op_id THEN
    v_prev := v_ops->v_op_id;
    IF coalesce(v_prev->>'operation', '') = v_op
       AND coalesce(v_prev->>'requestedScopeItemId', '') = v_scope_id
       AND coalesce(v_prev->>'requestedWeaponItemId', '') = v_weapon_id THEN
      RETURN v_prev || jsonb_build_object(
        'ok', true,
        'idempotentReplay', true,
        'dados', v_dados
      );
    ELSE
      RAISE EXCEPTION 'Conflito de idempotência: p_op_id (%) já utilizado em outra operação de acoplamento', v_op_id USING ERRCODE = '22023';
    END IF;
  END IF;

  v_inv := CASE WHEN jsonb_typeof(v_dados->'inventoryItems') = 'array' THEN v_dados->'inventoryItems' ELSE '[]'::jsonb END;

  SELECT (e.n - 1)::integer, e.item
  INTO v_scope_pos, v_scope_item
  FROM jsonb_array_elements(v_inv) WITH ORDINALITY e(item, n)
  WHERE jsonb_typeof(e.item) = 'object' AND coalesce(e.item->>'id', '') = v_scope_id
  LIMIT 1;

  IF v_scope_item IS NULL THEN
    RAISE EXCEPTION 'Luneta Aprimorada (%) não encontrada no inventário da ficha', v_scope_id USING ERRCODE = '22023';
  END IF;

  SELECT (e.n - 1)::integer, e.item
  INTO v_weapon_pos, v_weapon_item
  FROM jsonb_array_elements(v_inv) WITH ORDINALITY e(item, n)
  WHERE jsonb_typeof(e.item) = 'object' AND coalesce(e.item->>'id', '') = v_weapon_id
  LIMIT 1;

  IF v_weapon_item IS NULL THEN
    RAISE EXCEPTION 'Arma (%) não encontrada no inventário da ficha', v_weapon_id USING ERRCODE = '22023';
  END IF;

  IF v_scope_id = v_weapon_id THEN
    RAISE EXCEPTION 'Luneta e arma devem ser instâncias distintas' USING ERRCODE = '22023';
  END IF;

  -- Validação da luneta (I1, I4, storageLocation, qty)
  IF NOT public.eh_item_luneta_aprimorada_mira(v_scope_item) THEN
    RAISE EXCEPTION 'Item informado (%) não é uma Luneta Aprimorada elegível para acoplamento', v_scope_id USING ERRCODE = '22023';
  END IF;
  IF lower(btrim(coalesce(v_scope_item->>'storageLocation', 'solto'))) <> 'solto' THEN
    RAISE EXCEPTION 'Retire a Luneta Aprimorada da mochila/alforje antes de instalá-la' USING ERRCODE = '22023';
  END IF;
  v_scope_qty := CASE WHEN coalesce(v_scope_item->>'qty', '') ~ '^\d+$' THEN (v_scope_item->>'qty')::integer ELSE 1 END;
  IF v_scope_qty < 1 THEN
    RAISE EXCEPTION 'Quantidade insuficiente da Luneta Aprimorada' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(coalesce(v_scope_item->>'attachedWeaponId', '')), '') IS NOT NULL THEN
    RAISE EXCEPTION 'Esta Luneta Aprimorada já está instalada em outra arma e não pode ser transferida livremente' USING ERRCODE = '22023';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_inv) e
    WHERE jsonb_typeof(e) = 'object' AND nullif(btrim(coalesce(e->>'installedScopeId', '')), '') = v_scope_id
  ) INTO v_other_ref;
  IF v_other_ref THEN
    RAISE EXCEPTION 'Esta Luneta Aprimorada já está vinculada a uma arma no inventário' USING ERRCODE = '22023';
  END IF;

  -- Validação da arma (I2, I4, J03/AC04, storageLocation, qty)
  IF lower(btrim(coalesce(v_weapon_item->>'storageLocation', 'solto'))) <> 'solto' THEN
    RAISE EXCEPTION 'Retire a arma da mochila/alforje antes de instalar a luneta' USING ERRCODE = '22023';
  END IF;
  v_weapon_qty := CASE WHEN coalesce(v_weapon_item->>'qty', '') ~ '^\d+$' THEN (v_weapon_item->>'qty')::integer ELSE 1 END;
  IF v_weapon_qty < 1 THEN
    RAISE EXCEPTION 'Quantidade insuficiente da arma selecionada' USING ERRCODE = '22023';
  END IF;
  v_cls := public.classificar_arma_mira_combate(v_weapon_item);
  IF NOT coalesce((v_cls->>'isLongFirearm')::boolean, false) THEN
    RAISE EXCEPTION 'Luneta Aprimorada só pode ser acoplada a uma arma de fogo longa elegível (arcos, bestas, armas curtas e corpo a corpo não são permitidos)' USING ERRCODE = '22023';
  END IF;
  IF nullif(btrim(coalesce(v_weapon_item->>'installedScopeId', '')), '') IS NOT NULL THEN
    RAISE EXCEPTION 'Esta arma já possui uma luneta instalada no ponto de acoplamento' USING ERRCODE = '22023';
  END IF;
  SELECT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_inv) e
    WHERE jsonb_typeof(e) = 'object' AND nullif(btrim(coalesce(e->>'attachedWeaponId', '')), '') = v_weapon_id
  ) INTO v_other_ref;
  IF v_other_ref THEN
    RAISE EXCEPTION 'Esta arma já possui uma luneta vinculada no inventário' USING ERRCODE = '22023';
  END IF;

  v_scope_name := coalesce(nullif(btrim(coalesce(v_scope_item->>'name', v_scope_item->>'nome', '')), ''), 'Luneta Aprimorada');
  v_weapon_name := coalesce(nullif(btrim(coalesce(v_weapon_item->>'name', v_weapon_item->>'nome', '')), ''), 'Arma de fogo longa');

  -- Individualização de pilhas com qty > 1 (AC13): gera novo ID único para a unidade instalada sem duplicar identidade
  IF v_weapon_qty > 1 THEN
    v_final_weapon_id := 'wp_' || replace(gen_random_uuid()::text, '-', '');
    v_inv := jsonb_set(v_inv, ARRAY[v_weapon_pos::text, 'qty'], to_jsonb(v_weapon_qty - 1), false);
    v_new_weapon := (v_weapon_item - 'scopeAttached' - 'lunetaAcoplada') || jsonb_build_object(
      'id', v_final_weapon_id,
      'qty', 1,
      'equipped', false,
      'storageLocation', 'solto'
    );
  ELSE
    v_final_weapon_id := v_weapon_id;
    v_new_weapon := (v_weapon_item - 'scopeAttached' - 'lunetaAcoplada');
  END IF;

  IF v_scope_qty > 1 THEN
    v_final_scope_id := 'sc_' || replace(gen_random_uuid()::text, '-', '');
    v_inv := jsonb_set(v_inv, ARRAY[v_scope_pos::text, 'qty'], to_jsonb(v_scope_qty - 1), false);
    v_new_scope := (v_scope_item - 'scopeAttached' - 'lunetaAcoplada') || jsonb_build_object(
      'id', v_final_scope_id,
      'qty', 1,
      'storageLocation', 'solto'
    );
  ELSE
    v_final_scope_id := v_scope_id;
    v_new_scope := (v_scope_item - 'scopeAttached' - 'lunetaAcoplada');
  END IF;

  -- Aplica vínculo bidirecional 1:1 canônico
  v_new_scope := v_new_scope || jsonb_build_object(
    'attachedWeaponId', v_final_weapon_id,
    'scopeBindingVersion', 1,
    'scopeAttachedAt', v_now,
    'scopeAttachedBy', auth.uid()::text
  );
  v_new_weapon := v_new_weapon || jsonb_build_object(
    'installedScopeId', v_final_scope_id,
    'installedScopeName', v_scope_name
  );

  IF v_weapon_qty > 1 THEN
    v_inv := v_inv || jsonb_build_array(v_new_weapon);
  ELSE
    v_inv := jsonb_set(v_inv, ARRAY[v_weapon_pos::text], v_new_weapon, false);
  END IF;

  IF v_scope_qty > 1 THEN
    v_inv := v_inv || jsonb_build_array(v_new_scope);
  ELSE
    v_inv := jsonb_set(v_inv, ARRAY[v_scope_pos::text], v_new_scope, false);
  END IF;

  v_out := jsonb_build_object(
    'ok', true,
    'idempotentReplay', false,
    'operation', 'install',
    'opId', v_op_id,
    'fichaId', p_ficha_id::text,
    'requestedScopeItemId', v_scope_id,
    'requestedWeaponItemId', v_weapon_id,
    'scopeItemId', v_final_scope_id,
    'weaponItemId', v_final_weapon_id,
    'scopeName', v_scope_name,
    'weaponName', v_weapon_name,
    'splitScopeStack', (v_scope_qty > 1),
    'splitWeaponStack', (v_weapon_qty > 1),
    'attachedAt', v_now,
    'actorUserId', auth.uid()::text,
    'reason', v_reason
  );

  v_audit := v_audit || jsonb_build_array(v_out);
  IF jsonb_array_length(v_audit) > 32 THEN
    SELECT coalesce(jsonb_agg(e.item ORDER BY e.n), '[]'::jsonb)
    INTO v_audit
    FROM jsonb_array_elements(v_audit) WITH ORDINALITY e(item, n)
    WHERE e.n > jsonb_array_length(v_audit) - 32;
  END IF;

  v_ops := v_ops || jsonb_build_object(v_op_id, v_out);
  IF (SELECT count(*) FROM jsonb_object_keys(v_ops)) > 32 THEN
    SELECT coalesce(jsonb_object_agg(recent.k, recent.val), '{}'::jsonb)
    INTO v_ops
    FROM (
      SELECT kv.key AS k, kv.value AS val
      FROM jsonb_each(v_ops) AS kv
      ORDER BY coalesce(kv.value->>'attachedAt', '') DESC
      LIMIT 32
    ) recent;
  END IF;

  v_dados := jsonb_set(v_dados, '{inventoryItems}', v_inv, true);
  v_dados := v_dados || jsonb_build_object(
    '_scopeBindingOps', v_ops,
    '_scopeBindingAudit', v_audit
  );

  PERFORM public.validar_estrutura_vinculos_luneta(v_dados);
  UPDATE public.fichas
  SET dados = v_dados, updated_at = now()
  WHERE id = p_ficha_id;

  RETURN v_out || jsonb_build_object('dados', v_dados);
END $$;
REVOKE ALL ON FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text) TO authenticated;

-- 7. Atualização estrita de public.inspecionar_equipamento_mira_combate (J02, J03, AC01..AC15)
-- NUNCA concede hasEnhancedScope sem vínculo exclusivo 1:1 válido (attachedWeaponId <-> installedScopeId)
-- em uma arma de fogo longa equipada específica (p_weapon_id).
CREATE OR REPLACE FUNCTION public.inspecionar_equipamento_mira_combate(
  p_sheet_dados jsonb,
  p_weapon_category text DEFAULT NULL,
  p_weapon_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_inv jsonb;
  v_item jsonb;
  v_group text;
  v_name_norm text;
  v_storage_norm text;
  v_cat_req text := lower(btrim(coalesce(p_weapon_category, '')));
  v_wid_req text := nullif(btrim(coalesce(p_weapon_id, '')), '');
  v_equipped boolean;
  v_qty integer;
  v_cls jsonb;
  v_item_cat text;
  v_item_is_lf boolean;
  v_has_weapons_catalog boolean := false;
  v_has_equipped_long_gun boolean := false;
  v_has_equipped_long_firearm boolean := false;
  v_has_equipped_short_gun boolean := false;
  v_weapon_id_found boolean := false;
  v_weapon_id_matches boolean := false;
  v_weapon_is_long_firearm boolean := false;
  v_weapon_cat_resolved text := NULL;
  v_target_weapon jsonb := NULL;
  v_inst_sid text := NULL;
  v_bound_scope jsonb := NULL;
  v_scope_refs_on_weapon integer := 0;
  v_weapon_refs_on_scope integer := 0;
  v_has_enhanced_scope boolean := false;
  v_has_unbound_enhanced_scope boolean := false;
  v_has_basic_scope_only boolean := false;
  v_scope_item_id text := NULL;
  v_scope_name text := NULL;
  v_bound_weapon_id text := NULL;
BEGIN
  IF p_sheet_dados IS NULL OR jsonb_typeof(p_sheet_dados) <> 'object' THEN
    RETURN jsonb_build_object(
      'hasWeaponsCatalog', false,
      'hasEquippedLongGun', false,
      'hasEquippedLongFirearm', false,
      'hasEquippedShortGun', false,
      'weaponIdFound', false,
      'weaponIdMatchesCategory', false,
      'weaponIsLongFirearm', false,
      'weaponCategory', NULL,
      'hasEnhancedScope', false,
      'hasUnboundEnhancedScope', false,
      'hasBasicScopeOnly', false,
      'scopeItemId', NULL,
      'scopeItemName', NULL,
      'boundWeaponId', NULL
    );
  END IF;

  v_inv := p_sheet_dados->'inventoryItems';
  IF v_inv IS NULL OR jsonb_typeof(v_inv) <> 'array' THEN
    RETURN jsonb_build_object(
      'hasWeaponsCatalog', false,
      'hasEquippedLongGun', false,
      'hasEquippedLongFirearm', false,
      'hasEquippedShortGun', false,
      'weaponIdFound', false,
      'weaponIdMatchesCategory', false,
      'weaponIsLongFirearm', false,
      'weaponCategory', NULL,
      'hasEnhancedScope', false,
      'hasUnboundEnhancedScope', false,
      'hasBasicScopeOnly', false,
      'scopeItemId', NULL,
      'scopeItemName', NULL,
      'boundWeaponId', NULL
    );
  END IF;

  FOR v_item IN SELECT e FROM jsonb_array_elements(v_inv) e
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      CONTINUE;
    END IF;

    v_group := translate(lower(btrim(coalesce(v_item->>'group', ''))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
    v_storage_norm := lower(btrim(coalesce(v_item->>'storageLocation', 'solto')));
    v_qty := CASE WHEN coalesce(v_item->>'qty', '') ~ '^\d+$' THEN (v_item->>'qty')::integer ELSE 1 END;
    v_name_norm := translate(
      lower(btrim(coalesce(v_item->>'name', v_item->>'nome', ''))),
      'áàâãäéèêëíìîïóòôõöúùûüç',
      'aaaaaeeeeiiiiooooouuuuc'
    );

    -- 1. Inspeção de armas equipadas
    IF v_group = 'armas' THEN
      v_has_weapons_catalog := true;
      v_equipped := coalesce((v_item->>'equipped')::boolean, false);
      IF v_equipped AND v_storage_norm = 'solto' AND v_qty >= 1 THEN
        v_cls := public.classificar_arma_mira_combate(v_item);
        v_item_cat := v_cls->>'aimCategory';
        v_item_is_lf := coalesce((v_cls->>'isLongFirearm')::boolean, false);

        IF v_item_cat = 'arma_longa' THEN
          v_has_equipped_long_gun := true;
          IF v_item_is_lf THEN
            v_has_equipped_long_firearm := true;
          END IF;
        ELSIF v_item_cat = 'arma_curta' THEN
          v_has_equipped_short_gun := true;
        END IF;

        IF v_wid_req IS NOT NULL AND coalesce(v_item->>'id', '') = v_wid_req THEN
          v_weapon_id_found := true;
          v_target_weapon := v_item;
          v_weapon_cat_resolved := v_item_cat;
          v_weapon_is_long_firearm := v_item_is_lf;
          IF v_cat_req <> '' AND v_item_cat = v_cat_req THEN
            v_weapon_id_matches := true;
          ELSIF v_cat_req = '' AND v_item_cat IN ('arma_curta', 'arma_longa') THEN
            v_weapon_id_matches := true;
          END IF;
        END IF;
      END IF;
    ELSE
      -- 2. Detecção informativa de luneta simples ou Luneta Aprimorada ainda NÃO acoplada (nunca concede bônus sozinha!)
      IF v_name_norm <> '' AND position('periscopio' IN v_name_norm) = 0 AND v_qty >= 1
         AND v_storage_norm = 'solto'
         AND NOT coalesce((v_item->>'scopeDisabled')::boolean, false) THEN
        IF public.eh_item_luneta_aprimorada_mira(v_item) THEN
          IF nullif(btrim(coalesce(v_item->>'attachedWeaponId', '')), '') IS NULL THEN
            v_has_unbound_enhanced_scope := true;
          END IF;
        ELSIF position('luneta' IN v_name_norm) > 0 AND position('aprimorad' IN v_name_norm) = 0 THEN
          v_has_basic_scope_only := true;
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- 3. Validação autoritativa do vínculo exclusivo 1:1 para a arma específica v_target_weapon (p_weapon_id)
  -- Política fail-closed (AC14): sem p_weapon_id ou sem vínculo bidirecional válido em arma de fogo longa, hasEnhancedScope = false.
  IF v_target_weapon IS NOT NULL AND v_weapon_is_long_firearm THEN
    v_qty := CASE WHEN coalesce(v_target_weapon->>'qty', '') ~ '^\d+$' THEN (v_target_weapon->>'qty')::integer ELSE 1 END;
    v_inst_sid := nullif(btrim(coalesce(v_target_weapon->>'installedScopeId', '')), '');

    IF v_qty = 1 AND v_inst_sid IS NOT NULL THEN
      SELECT e INTO v_bound_scope
      FROM jsonb_array_elements(v_inv) e
      WHERE jsonb_typeof(e) = 'object' AND coalesce(e->>'id', '') = v_inst_sid
      LIMIT 1;

      IF v_bound_scope IS NOT NULL
         AND public.eh_item_luneta_aprimorada_mira(v_bound_scope)
         AND lower(btrim(coalesce(v_bound_scope->>'storageLocation', 'solto'))) = 'solto'
         AND (CASE WHEN coalesce(v_bound_scope->>'qty', '') ~ '^\d+$' THEN (v_bound_scope->>'qty')::integer ELSE 1 END) = 1
         AND nullif(btrim(coalesce(v_bound_scope->>'attachedWeaponId', '')), '') = v_wid_req THEN

        -- Invariantes I1 e I2 em tempo de leitura: exclusividade 1:1 absoluta
        SELECT count(*) INTO v_scope_refs_on_weapon
        FROM jsonb_array_elements(v_inv) e
        WHERE jsonb_typeof(e) = 'object'
          AND nullif(btrim(coalesce(e->>'attachedWeaponId', '')), '') = v_wid_req;

        SELECT count(*) INTO v_weapon_refs_on_scope
        FROM jsonb_array_elements(v_inv) e
        WHERE jsonb_typeof(e) = 'object'
          AND nullif(btrim(coalesce(e->>'installedScopeId', '')), '') = v_inst_sid;

        IF v_scope_refs_on_weapon = 1 AND v_weapon_refs_on_scope = 1 THEN
          v_has_enhanced_scope := true;
          v_scope_item_id := v_inst_sid;
          v_scope_name := coalesce(nullif(btrim(coalesce(v_bound_scope->>'name', v_bound_scope->>'nome', '')), ''), 'Luneta Aprimorada');
          v_bound_weapon_id := v_wid_req;
        END IF;
      END IF;
    END IF;
  END IF;

  IF v_has_enhanced_scope THEN
    v_has_basic_scope_only := false;
  END IF;

  RETURN jsonb_build_object(
    'hasWeaponsCatalog', v_has_weapons_catalog,
    'hasEquippedLongGun', v_has_equipped_long_gun,
    'hasEquippedLongFirearm', v_has_equipped_long_firearm,
    'hasEquippedShortGun', v_has_equipped_short_gun,
    'weaponIdFound', v_weapon_id_found,
    'weaponIdMatchesCategory', v_weapon_id_matches,
    'weaponIsLongFirearm', v_weapon_is_long_firearm,
    'weaponCategory', v_weapon_cat_resolved,
    'hasEnhancedScope', v_has_enhanced_scope,
    'hasUnboundEnhancedScope', v_has_unbound_enhanced_scope,
    'hasBasicScopeOnly', v_has_basic_scope_only,
    'scopeItemId', v_scope_item_id,
    'scopeItemName', v_scope_name,
    'boundWeaponId', v_bound_weapon_id
  );
END $$;
REVOKE ALL ON FUNCTION public.inspecionar_equipamento_mira_combate(jsonb, text, text) FROM PUBLIC, anon, authenticated;

-- 8. Atualização de public.gerenciar_mira_combate (mesma assinatura exata de 17 parâmetros — 100% compatível com v1.4.7)
-- Corrige J02, J03 e J10: exige weaponId real em invest/consume, proíbe consumo cruzado entre armas
-- e exige vínculo exclusivo 1:1 Luneta Aprimorada <-> arma de fogo longa.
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
  mesa_row public.mesas%ROWTYPE;
  tok public.mesa_tokens%ROWTYPE;
  target_tok public.mesa_tokens%ROWTYPE;
  ficha_row public.fichas%ROWTYPE;
  v_scene_inst jsonb := NULL;
  v_sheet_dados jsonb := NULL;
  v_equip jsonb := NULL;
  v_has_weapons_catalog boolean := false;
  v_has_equipped_long_gun boolean := false;
  v_has_equipped_short_gun boolean := false;
  v_weapon_id_found boolean := false;
  v_weapon_id_matches boolean := false;
  v_weapon_is_long_firearm boolean := false;
  v_has_enhanced_scope boolean := false;
  v_scope_item_id text := NULL;
  v_aim_auth jsonb := NULL;
  v_gm_elev_authorized boolean := false;
  estado jsonb;
  lista jsonb;
  v_item jsonb;
  v_item_pos integer;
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
  v_aim_weapon_id text := NULL;
  v_aim_scope_id text := NULL;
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
  v_ficha_uuid uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF v_op_id = '' THEN
    RAISE EXCEPTION 'Identificador único de operação (p_op_id) é obrigatório' USING ERRCODE = '22023';
  END IF;
  IF v_op NOT IN ('invest', 'consume', 'clear', 'authorize_elevation', 'revoke_elevation') THEN
    RAISE EXCEPTION 'Operação de mira inválida: %', v_op USING ERRCODE = '22023';
  END IF;

  v_gm := public.is_mestre_da_mesa(p_mesa_id);
  IF NOT v_gm AND NOT EXISTS (
    SELECT 1 FROM public.membros_mesa mm WHERE mm.mesa_id = p_mesa_id AND mm.usuario_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Acesso negado a esta mesa' USING ERRCODE = '42501';
  END IF;

  IF v_op IN ('authorize_elevation', 'revoke_elevation') AND NOT v_gm THEN
    RAISE EXCEPTION 'Somente o Xerife da mesa pode autorizar ou revogar posição elevada' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO mesa_row FROM public.mesas WHERE id = p_mesa_id FOR UPDATE;
  estado := mesa_row.combate_ativo;

  IF estado IS NULL OR NOT coalesce((estado->>'ativo')::boolean, false) THEN
    RAISE EXCEPTION 'Não há combate ativo nesta mesa' USING ERRCODE = '22023';
  END IF;
  IF p_combate_id IS NULL OR p_combate_id::text <> estado->>'id' THEN
    RAISE EXCEPTION 'Identidade do combate não corresponde ao combate ativo' USING ERRCODE = 'PT409';
  END IF;
  IF p_mapa_id IS NOT NULL AND estado->>'mapa_id' IS DISTINCT FROM p_mapa_id::text THEN
    RAISE EXCEPTION 'Operação de mira direcionada a mapa incorreto' USING ERRCODE = '22023';
  END IF;

  v_round := greatest(1, coalesce((estado->>'round')::integer, 1));
  v_combat_ver := coalesce((estado->>'versao')::bigint, 1);

  IF p_round IS NOT NULL AND p_round <> v_round THEN
    RAISE EXCEPTION 'Operação de mira direcionada a rodada obsoleta' USING ERRCODE = 'PT409';
  END IF;

  SELECT * INTO tok FROM public.mesa_tokens WHERE id = p_token_id AND mesa_id = p_mesa_id;
  IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN
    RAISE EXCEPTION 'Combatente não pertence a este combate/mapa' USING ERRCODE = '22023';
  END IF;

  IF NOT v_gm THEN
    IF tok.owner_type <> 'player' OR tok.owner_user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Jogador só pode controlar a mira do próprio personagem' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF p_target_token_id IS NOT NULL THEN
    SELECT * INTO target_tok FROM public.mesa_tokens WHERE id = p_target_token_id AND mesa_id = p_mesa_id;
    IF NOT FOUND OR (estado->>'mapa_id' IS NOT NULL AND target_tok.mapa_id::text IS DISTINCT FROM estado->>'mapa_id') THEN
      RAISE EXCEPTION 'Alvo de mira não pertence a este combate/mapa' USING ERRCODE = '22023';
    END IF;
    IF NOT v_gm AND NOT target_tok.visible_to_players AND target_tok.owner_user_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Alvo de mira não está visível para este jogador' USING ERRCODE = '42501';
    END IF;
  END IF;

  lista := coalesce(estado->'ordem', '[]'::jsonb);
  SELECT (e.n - 1)::integer, e.item
  INTO v_item_pos, v_item
  FROM jsonb_array_elements(lista) WITH ORDINALITY e(item, n)
  WHERE e.item->>'token_id' = p_token_id::text;

  IF v_item IS NULL THEN
    RAISE EXCEPTION 'Token não participa da ordem de combate' USING ERRCODE = '22023';
  END IF;

  v_as := CASE
    WHEN jsonb_typeof(v_item->'action_state') = 'object'
         AND (v_item->'action_state'->>'round')::integer = v_round
      THEN v_item->'action_state'
    ELSE public.criar_action_state_combate(
      mesa_row,
      NULLIF(estado->>'id', '')::uuid,
      coalesce(NULLIF(estado->>'mapa_id', '')::uuid, tok.mapa_id),
      v_round,
      tok,
      public.normalizar_iniciativa_token(coalesce(v_item->>'current_initiative', v_item->>'iniciativa'))
    )
  END;

  v_action_ver := coalesce((v_as->>'version')::bigint, 1);
  v_op_results := coalesce(v_as->'opResults', '{}'::jsonb);

  -- Idempotência estrita (inclui weaponId para impedir replay cruzado entre armas)
  IF v_op_results ? v_op_id THEN
    v_prev := v_op_results->v_op_id;
    v_idemp_match := (coalesce(v_prev->>'operation', '') = ('aim_' || v_op));
    IF v_idemp_match AND v_op = 'invest' THEN
      v_idemp_match :=
        coalesce(v_prev->>'weaponCategory', '') = v_weapon_cat
        AND coalesce(nullif(btrim(coalesce(v_prev->>'weaponId', '')), ''), '') = coalesce(v_weapon_id, '')
        AND coalesce((v_prev->>'hasScope')::boolean, false) = coalesce(p_has_scope, false)
        AND coalesce((v_prev->>'elevatedPosition')::boolean, false) = coalesce(p_elevated_position, false);
    ELSIF v_idemp_match AND v_op = 'consume' THEN
      v_idemp_match :=
        (v_weapon_cat = '' OR coalesce(v_prev->>'weaponCategory', '') = v_weapon_cat)
        AND (v_weapon_id IS NULL OR coalesce(nullif(btrim(coalesce(v_prev->>'weaponId', '')), ''), '') = v_weapon_id);
    END IF;
    IF NOT coalesce(v_idemp_match, false) THEN
      RAISE EXCEPTION 'Conflito de idempotência: p_op_id (%) já utilizado com payload diferente', v_op_id USING ERRCODE = '22023';
    END IF;
    v_pub := public.obter_combate_publico(p_mesa_id);
    IF v_op = 'consume' THEN
      RETURN jsonb_build_object(
        'result', v_prev || jsonb_build_object(
          'idempotentReplay', true,
          'confirmed', true,
          'consumeStatus', 'idempotent_replay'
        ),
        'combate', v_pub->'combate',
        'revisao', v_pub->'revisao'
      );
    END IF;
    RETURN jsonb_build_object(
      'result', v_prev || jsonb_build_object('idempotentReplay', true),
      'combate', v_pub->'combate',
      'revisao', v_pub->'revisao'
    );
  END IF;

  SELECT e INTO v_evicted
  FROM jsonb_array_elements(coalesce(v_as->'ledger', '[]'::jsonb)) e
  WHERE e->>'opId' = v_op_id
  LIMIT 1;
  IF v_evicted IS NOT NULL THEN
    IF v_op <> 'invest' OR coalesce(v_evicted->>'actionType', '') <> 'mirar' THEN
      RAISE EXCEPTION 'Conflito de idempotência: p_op_id (%) já utilizado em outra operação', v_op_id USING ERRCODE = '22023';
    END IF;
    v_pub := public.obter_combate_publico(p_mesa_id);
    RETURN jsonb_build_object(
      'result', jsonb_build_object(
        'ok', true,
        'idempotentReplay', true,
        'evictedFromRecentCache', true,
        'operation', 'aim_invest',
        'opId', v_op_id,
        'actionType', 'mirar',
        'cost', (v_evicted->>'cost')::integer,
        'version', v_action_ver,
        'combatVersion', v_combat_ver,
        'aimState', v_as->'aimState'
      ),
      'combate', v_pub->'combate',
      'revisao', v_pub->'revisao'
    );
  END IF;

  -- Controle otimista de concorrência (PT409)
  IF p_expected_combat_version IS NOT NULL AND p_expected_combat_version <> v_combat_ver THEN
    RAISE EXCEPTION 'Conflito de versão do combate (esperado: %, atual: %)', p_expected_combat_version, v_combat_ver USING ERRCODE = 'PT409';
  END IF;
  IF p_expected_action_version IS NOT NULL AND p_expected_action_version <> v_action_ver THEN
    RAISE EXCEPTION 'Conflito de versão do estado de ações (esperado: %, atual: %)', p_expected_action_version, v_action_ver USING ERRCODE = 'PT409';
  END IF;

  -- Carregamento autoritativo dos dados de equipamento/ficha sob lock da mesa (F1/F2)
  IF tok.owner_type = 'player' THEN
    IF tok.owner_ref IS NOT NULL THEN
      v_ficha_uuid := tok.owner_ref;
      SELECT * INTO ficha_row FROM public.fichas WHERE id = v_ficha_uuid;
      IF FOUND THEN
        IF (ficha_row.mesa_id IS NOT NULL AND ficha_row.mesa_id IS DISTINCT FROM p_mesa_id)
           OR (tok.owner_user_id IS NOT NULL AND ficha_row.usuario_id IS DISTINCT FROM tok.owner_user_id) THEN
          RAISE EXCEPTION 'Ficha vinculada ao combatente não pertence ao titular ou à mesa ativa' USING ERRCODE = '42501';
        END IF;
        v_sheet_dados := coalesce(ficha_row.dados, '{}'::jsonb);
      END IF;
    END IF;
  ELSE
    SELECT inst INTO v_scene_inst
    FROM jsonb_array_elements(coalesce(mesa_row.cena_ativa, '[]'::jsonb)) inst
    WHERE inst->>'instanceId' = coalesce(tok.owner_ref::text, '')
    LIMIT 1;
    IF v_scene_inst IS NOT NULL AND jsonb_typeof(v_scene_inst->'data') = 'object' THEN
      v_sheet_dados := v_scene_inst->'data';
    END IF;
  END IF;

  v_ledger := coalesce(v_as->'ledger', '[]'::jsonb);
  v_audit := coalesce(v_as->'auditLog', '[]'::jsonb);
  v_aim := CASE WHEN jsonb_typeof(v_as->'aimState') = 'object' THEN v_as->'aimState' ELSE NULL END;
  v_aim_auth := CASE WHEN jsonb_typeof(v_as->'aimAuthorization') = 'object' THEN v_as->'aimAuthorization' ELSE NULL END;
  v_gm_elev_authorized := (
    v_aim_auth IS NOT NULL
    AND coalesce((v_aim_auth->>'elevatedPosition')::boolean, false) = true
    AND coalesce((v_aim_auth->>'round')::integer, -1) = v_round
  );
  v_phase := public.calcular_fase_turno_combate(estado, v_item, v_item_pos);

  IF v_op = 'authorize_elevation' THEN
    v_aim_auth := jsonb_build_object(
      'elevatedPosition', true,
      'authorizedBy', auth.uid()::text,
      'authorizedAt', v_now,
      'round', v_round,
      'mesaId', p_mesa_id::text,
      'combateId', p_combate_id::text,
      'combatantId', p_token_id::text,
      'reason', v_reason
    );
    v_as := v_as || jsonb_build_object('aimAuthorization', v_aim_auth);
    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_authorize_elevation',
      'opId', v_op_id,
      'elevatedPositionAuthorized', true,
      'aimAuthorization', v_aim_auth,
      'aimState', v_aim
    );

  ELSIF v_op = 'revoke_elevation' THEN
    v_aim_auth := jsonb_build_object(
      'elevatedPosition', false,
      'revokedBy', auth.uid()::text,
      'revokedAt', v_now,
      'round', v_round,
      'mesaId', p_mesa_id::text,
      'combateId', p_combate_id::text,
      'combatantId', p_token_id::text,
      'reason', v_reason
    );
    v_as := v_as || jsonb_build_object('aimAuthorization', v_aim_auth);
    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_revoke_elevation',
      'opId', v_op_id,
      'elevatedPositionAuthorized', false,
      'aimAuthorization', v_aim_auth,
      'aimState', v_aim
    );

  ELSIF v_op = 'invest' THEN
    IF NOT coalesce((v_as->>'budgetDefined')::boolean, false) OR (v_as->>'initialBudget') IS NULL THEN
      RAISE EXCEPTION 'Orçamento de ações não definido para esta modalidade' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(v_ledger) >= 64 THEN
      RAISE EXCEPTION 'Limite de operações de ação por rodada atingido (64)' USING ERRCODE = '22023';
    END IF;
    IF v_phase <> 'active_turn' THEN
      RAISE EXCEPTION 'Mirar é ação ordinária e só pode ser executada durante o próprio turno ativo (fase atual: %)', v_phase USING ERRCODE = '22023';
    END IF;
    IF v_weapon_cat NOT IN ('arma_curta', 'arma_longa') THEN
      RAISE EXCEPTION 'Mirar aplica-se apenas a ataques à distância (arma_curta ou arma_longa)' USING ERRCODE = '22023';
    END IF;

    -- Inspeção autoritativa da arma específica e do vínculo 1:1 de luneta (J02, J03, F1, F2)
    v_equip := public.inspecionar_equipamento_mira_combate(v_sheet_dados, v_weapon_cat, v_weapon_id);
    v_has_weapons_catalog := coalesce((v_equip->>'hasWeaponsCatalog')::boolean, false);
    v_has_equipped_long_gun := coalesce((v_equip->>'hasEquippedLongGun')::boolean, false);
    v_has_equipped_short_gun := coalesce((v_equip->>'hasEquippedShortGun')::boolean, false);
    v_weapon_id_found := coalesce((v_equip->>'weaponIdFound')::boolean, false);
    v_weapon_id_matches := coalesce((v_equip->>'weaponIdMatchesCategory')::boolean, false);
    v_weapon_is_long_firearm := coalesce((v_equip->>'weaponIsLongFirearm')::boolean, false);
    v_has_enhanced_scope := coalesce((v_equip->>'hasEnhancedScope')::boolean, false);
    v_scope_item_id := nullif(btrim(coalesce(v_equip->>'scopeItemId', '')), '');

    IF v_has_weapons_catalog THEN
      IF v_weapon_id IS NULL THEN
        RAISE EXCEPTION 'Selecione uma arma equipada válida (p_weapon_id) para mirar' USING ERRCODE = '22023';
      END IF;
      IF NOT v_weapon_id_found OR NOT v_weapon_id_matches THEN
        RAISE EXCEPTION 'Arma informada (%) não está equipada ou não corresponde à categoria %', v_weapon_id, v_weapon_cat USING ERRCODE = '22023';
      END IF;
      IF v_weapon_cat = 'arma_longa' AND NOT v_has_equipped_long_gun THEN
        RAISE EXCEPTION 'Combatente não possui arma longa equipada na ficha' USING ERRCODE = '22023';
      END IF;
      IF v_weapon_cat = 'arma_curta' AND NOT v_has_equipped_short_gun THEN
        RAISE EXCEPTION 'Combatente não possui arma curta equipada na ficha' USING ERRCODE = '22023';
      END IF;
    END IF;

    -- Validação autoritativa de Luneta Aprimorada (J02, J03, AC01..AC14): exige vínculo exclusivo 1:1 nesta arma de fogo longa
    IF coalesce(p_has_scope, false) THEN
      IF v_weapon_cat <> 'arma_longa' THEN
        RAISE EXCEPTION 'Luneta acoplada aplica-se apenas a arma de fogo longa' USING ERRCODE = '22023';
      END IF;
      IF v_weapon_id IS NULL OR NOT v_weapon_is_long_firearm OR NOT v_has_enhanced_scope OR v_scope_item_id IS NULL THEN
        RAISE EXCEPTION 'Benefício de luneta (1d6) exige Luneta Aprimorada instalada exclusivamente nesta arma de fogo longa (arcos, bestas e lunetas desacopladas não são elegíveis)' USING ERRCODE = '22023';
      END IF;
      v_has_scope_eff := true;
    ELSE
      v_has_scope_eff := false;
    END IF;

    -- Validação autoritativa de Posição Elevada (+2) (F1/F2)
    IF coalesce(p_elevated_position, false) THEN
      IF v_weapon_cat <> 'arma_longa' THEN
        RAISE EXCEPTION 'Posição elevada (+2) aplica-se apenas a arma longa' USING ERRCODE = '22023';
      END IF;
      IF NOT v_gm AND NOT v_gm_elev_authorized THEN
        RAISE EXCEPTION 'Posição elevada (+2) exige autorização explícita do Xerife nesta rodada' USING ERRCODE = '42501';
      END IF;
      v_elev_eff := true;
    ELSE
      v_elev_eff := false;
    END IF;

    IF v_aim IS NOT NULL AND v_aim->>'status' = 'active' AND coalesce((v_aim->>'actionsInvested')::integer, 0) >= 1 THEN
      IF coalesce(v_aim->>'weaponCategory', '') <> v_weapon_cat THEN
        RAISE EXCEPTION 'Mira ativa vinculada a outra categoria de arma (%): encerre a mira antes de trocar', v_aim->>'weaponCategory' USING ERRCODE = '22023';
      END IF;
      v_aim_weapon_id := nullif(btrim(coalesce(v_aim->>'weaponId', '')), '');
      IF v_aim_weapon_id IS DISTINCT FROM v_weapon_id THEN
        RAISE EXCEPTION 'Mira ativa vinculada a outra arma (%): encerre a mira antes de trocar de arma', coalesce(v_aim_weapon_id, 'sem_id') USING ERRCODE = '22023';
      END IF;
      IF coalesce((v_aim->>'hasScope')::boolean, false) <> v_has_scope_eff THEN
        RAISE EXCEPTION 'Configuração de luneta diverge da mira ativa: encerre a mira antes de alterar' USING ERRCODE = '22023';
      END IF;
      IF v_has_scope_eff AND nullif(btrim(coalesce(v_aim->>'scopeItemId', '')), '') IS DISTINCT FROM v_scope_item_id THEN
        RAISE EXCEPTION 'Luneta instalada diverge da mira ativa: encerre a mira antes de continuar' USING ERRCODE = '22023';
      END IF;
      IF coalesce((v_aim->>'elevatedPosition')::boolean, false) <> v_elev_eff THEN
        RAISE EXCEPTION 'Configuração de posição elevada diverge da mira ativa: encerre a mira antes de alterar' USING ERRCODE = '22023';
      END IF;
      v_prev_actions := (v_aim->>'actionsInvested')::integer;
    ELSE
      v_prev_actions := 0;
    END IF;

    v_max_actions := CASE WHEN v_has_scope_eff THEN 4 ELSE 5 END;
    v_next_actions := v_prev_actions + 1;
    IF v_next_actions > v_max_actions THEN
      RAISE EXCEPTION 'Limite máximo de mira atingido (1d12 · %/% ações)', v_max_actions, v_max_actions USING ERRCODE = '22023';
    END IF;

    SELECT
      coalesce(sum(CASE WHEN e->>'status' = 'committed' THEN (e->>'cost')::integer ELSE 0 END), 0),
      coalesce(sum(CASE WHEN e->>'status' = 'reserved' THEN (e->>'cost')::integer ELSE 0 END), 0)
    INTO v_spent, v_reserved
    FROM jsonb_array_elements(v_ledger) e;
    v_avail := greatest(0, (v_as->>'initialBudget')::integer - v_spent - v_reserved);

    IF v_avail < 1 THEN
      RAISE EXCEPTION 'Saldo de ações insuficiente para mirar (disponível: %, necessário: 1)', v_avail USING ERRCODE = '22023';
    END IF;

    v_aim_die := public.calcular_dado_mira_combate(v_next_actions, v_weapon_cat, v_has_scope_eff);
    v_die_sides := substring(v_aim_die FROM 2)::integer;
    v_at_max := (v_next_actions >= v_max_actions OR v_aim_die = 'd12');
    v_next_aim_die := CASE
      WHEN v_at_max THEN NULL
      ELSE public.calcular_dado_mira_combate(v_next_actions + 1, v_weapon_cat, v_has_scope_eff)
    END;
    v_elev_bonus := CASE WHEN v_elev_eff THEN 2 ELSE 0 END;

    v_ledger := v_ledger || jsonb_build_array(
      jsonb_build_object(
        'opId', v_op_id,
        'reservationId', 'aim_' || v_op_id,
        'actionType', 'mirar',
        'cost', 1,
        'isReaction', false,
        'authorizedByGm', v_gm,
        'reason', v_reason,
        'status', 'committed',
        'resultRevealed', true,
        'actorUserId', auth.uid(),
        'createdAt', v_now,
        'updatedAt', v_now
      )
    );

    v_aim := jsonb_build_object(
      'combatantId', p_token_id::text,
      'mesaId', p_mesa_id::text,
      'combateId', p_combate_id::text,
      'round', v_round,
      'turnPhase', v_phase,
      'status', 'active',
      'actionsInvested', v_next_actions,
      'maxActions', v_max_actions,
      'aimDie', v_aim_die,
      'dieSides', v_die_sides,
      'hasScope', v_has_scope_eff,
      'scopeVerifiedByServer', v_has_scope_eff,
      'scopeItemId', CASE WHEN v_has_scope_eff THEN v_scope_item_id ELSE NULL END,
      'scopeItemName', CASE WHEN v_has_scope_eff THEN v_equip->>'scopeItemName' ELSE NULL END,
      'elevatedPosition', v_elev_eff,
      'elevationAuthorizedBy', CASE WHEN v_elev_eff THEN coalesce(v_aim_auth->>'authorizedBy', auth.uid()::text) ELSE NULL END,
      'elevationBonus', v_elev_bonus,
      'atMax', v_at_max,
      'nextActionCost', CASE WHEN v_at_max THEN 0 ELSE 1 END,
      'nextAimDie', v_next_aim_die,
      'weaponId', v_weapon_id,
      'weaponName', coalesce(v_weapon_name, v_aim->>'weaponName'),
      'weaponCategory', v_weapon_cat,
      'targetTokenId', coalesce(p_target_token_id::text, v_aim->>'targetTokenId'),
      'lastOpId', v_op_id,
      'consumedByOpId', NULL,
      'consumedRollMeta', NULL,
      'persistAcrossTurns', false,
      'interruptionReason', NULL,
      'interruptedAt', NULL,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_invest',
      'opId', v_op_id,
      'actionType', 'mirar',
      'cost', 1,
      'weaponId', v_weapon_id,
      'weaponCategory', v_weapon_cat,
      'hasScope', v_has_scope_eff,
      'scopeItemId', CASE WHEN v_has_scope_eff THEN v_scope_item_id ELSE NULL END,
      'elevatedPosition', v_elev_eff,
      'elevationBonus', v_elev_bonus,
      'actionsInvested', v_next_actions,
      'maxActions', v_max_actions,
      'aimDie', v_aim_die,
      'atMax', v_at_max,
      'aimState', v_aim
    );

  ELSIF v_op = 'consume' THEN
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' OR coalesce((v_aim->>'actionsInvested')::integer, 0) < 1 THEN
      RAISE EXCEPTION 'Não há mira ativa para consumir neste combatente' USING ERRCODE = '22023';
    END IF;
    IF v_weapon_cat = '' THEN
      v_weapon_cat := coalesce(v_aim->>'weaponCategory', 'arma_curta');
    END IF;
    IF v_weapon_cat NOT IN ('arma_curta', 'arma_longa') THEN
      RAISE EXCEPTION 'Bônus de mira só pode ser consumido por ataque à distância (arma_curta ou arma_longa)' USING ERRCODE = '22023';
    END IF;
    IF coalesce(v_aim->>'weaponCategory', '') <> v_weapon_cat THEN
      RAISE EXCEPTION 'Categoria da arma do ataque (%) diverge da categoria da mira ativa (%)', v_weapon_cat, coalesce(v_aim->>'weaponCategory', '') USING ERRCODE = '22023';
    END IF;

    -- Revalidação obrigatória de equipamento, vínculo 1:1 e identidade exata da arma (J10, AC12, AC15, F2, G6/G7)
    v_equip := public.inspecionar_equipamento_mira_combate(v_sheet_dados, v_weapon_cat, v_weapon_id);
    v_has_weapons_catalog := coalesce((v_equip->>'hasWeaponsCatalog')::boolean, false);
    v_has_equipped_long_gun := coalesce((v_equip->>'hasEquippedLongGun')::boolean, false);
    v_has_equipped_short_gun := coalesce((v_equip->>'hasEquippedShortGun')::boolean, false);
    v_weapon_id_found := coalesce((v_equip->>'weaponIdFound')::boolean, false);
    v_weapon_id_matches := coalesce((v_equip->>'weaponIdMatchesCategory')::boolean, false);
    v_weapon_is_long_firearm := coalesce((v_equip->>'weaponIsLongFirearm')::boolean, false);
    v_has_enhanced_scope := coalesce((v_equip->>'hasEnhancedScope')::boolean, false);
    v_scope_item_id := nullif(btrim(coalesce(v_equip->>'scopeItemId', '')), '');

    v_aim_weapon_id := nullif(btrim(coalesce(v_aim->>'weaponId', '')), '');
    v_aim_scope_id := nullif(btrim(coalesce(v_aim->>'scopeItemId', '')), '');
    v_has_scope_eff := coalesce((v_aim->>'hasScope')::boolean, false);
    v_elev_eff := coalesce((v_aim->>'elevatedPosition')::boolean, false);

    -- Correspondência obrigatória entre arma usada na mira e arma usada no disparo (J10 / AC12)
    IF v_aim_weapon_id IS NOT NULL THEN
      IF v_weapon_id IS NULL OR v_weapon_id <> v_aim_weapon_id THEN
        RAISE EXCEPTION 'Consumo de mira negado: a arma do disparo (%) não corresponde à arma utilizada na mira (%)', coalesce(v_weapon_id, 'ausente'), v_aim_weapon_id USING ERRCODE = '22023';
      END IF;
    ELSIF v_has_weapons_catalog OR v_has_scope_eff THEN
      -- Estado legado sem weaponId: política segura (não presumir identidade por nome/categoria)
      RAISE EXCEPTION 'Mira legada sem identificação autoritativa da arma é incompatível para consumo; encerre e reinicie a mira selecionando a arma' USING ERRCODE = '22023';
    END IF;

    IF v_has_weapons_catalog THEN
      IF v_weapon_id IS NULL OR NOT v_weapon_id_found OR NOT v_weapon_id_matches THEN
        RAISE EXCEPTION 'Arma utilizada no disparo não está equipada ou diverge da categoria %', v_weapon_cat USING ERRCODE = '22023';
      END IF;
      IF v_weapon_cat = 'arma_longa' AND NOT v_has_equipped_long_gun THEN
        RAISE EXCEPTION 'Disparo com arma longa exige arma longa equipada na ficha' USING ERRCODE = '22023';
      END IF;
      IF v_weapon_cat = 'arma_curta' AND NOT v_has_equipped_short_gun THEN
        RAISE EXCEPTION 'Disparo com arma curta exige arma curta equipada na ficha' USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_has_scope_eff THEN
      IF v_weapon_cat <> 'arma_longa'
         OR NOT v_weapon_is_long_firearm
         OR NOT v_has_enhanced_scope
         OR v_scope_item_id IS NULL
         OR (v_aim_scope_id IS NOT NULL AND v_scope_item_id <> v_aim_scope_id) THEN
        RAISE EXCEPTION 'Equipamento exigido pela mira (vínculo exclusivo Luneta Aprimorada / Arma de Fogo Longa) foi removido ou invalidado; consumo bloqueado' USING ERRCODE = '22023';
      END IF;
    END IF;

    IF v_elev_eff THEN
      IF v_weapon_cat <> 'arma_longa' THEN
        RAISE EXCEPTION 'Mira em posição elevada exige disparo com arma longa' USING ERRCODE = '22023';
      END IF;
      IF NOT v_gm AND NOT v_gm_elev_authorized THEN
        RAISE EXCEPTION 'Autorização de posição elevada foi revogada ou não é válida para este disparo' USING ERRCODE = '42501';
      END IF;
    END IF;

    v_prev_actions := (v_aim->>'actionsInvested')::integer;
    v_aim_die := v_aim->>'aimDie';
    v_die_sides := coalesce((v_aim->>'dieSides')::integer, substring(v_aim_die FROM 2)::integer);
    v_elev_bonus := coalesce((v_aim->>'elevationBonus')::integer, 0);

    IF p_roll_meta IS NOT NULL AND jsonb_typeof(p_roll_meta) = 'object' THEN
      v_safe_roll_meta := jsonb_build_object(
        'aimDie', v_aim_die,
        'rolledValue', CASE WHEN (p_roll_meta->>'rolledValue') ~ '^\d+$' THEN (p_roll_meta->>'rolledValue')::integer ELSE NULL END,
        'elevationBonus', v_elev_bonus,
        'totalBonus', CASE WHEN (p_roll_meta->>'totalBonus') ~ '^\d+$' THEN (p_roll_meta->>'totalBonus')::integer ELSE NULL END,
        'exploded', false,
        'weaponId', v_weapon_id,
        'weaponCategory', v_weapon_cat,
        'weaponName', coalesce(v_weapon_name, nullif(left(btrim(coalesce(p_roll_meta->>'weaponName', '')), 120), ''))
      );
    ELSE
      v_safe_roll_meta := jsonb_build_object(
        'aimDie', v_aim_die,
        'elevationBonus', v_elev_bonus,
        'exploded', false,
        'weaponId', v_weapon_id,
        'weaponCategory', v_weapon_cat,
        'weaponName', v_weapon_name
      );
    END IF;

    v_aim := v_aim || jsonb_build_object(
      'status', 'consumed',
      'aimDie', NULL,
      'dieSides', 0,
      'elevationBonus', 0,
      'atMax', false,
      'nextActionCost', 1,
      'consumedByOpId', v_op_id,
      'consumedAt', v_now,
      'consumedRollMeta', v_safe_roll_meta,
      'lastOpId', v_op_id,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'confirmed', true,
      'consumeStatus', 'confirmed',
      'idempotentReplay', false,
      'operation', 'aim_consume',
      'opId', v_op_id,
      'consumedOpId', v_op_id,
      'consumedAt', v_now,
      'weaponId', v_weapon_id,
      'weaponCategory', v_weapon_cat,
      'consumedActionsInvested', v_prev_actions,
      'consumedAimDie', v_aim_die,
      'consumedDieSides', v_die_sides,
      'consumedHasScope', v_has_scope_eff,
      'consumedScopeItemId', CASE WHEN v_has_scope_eff THEN v_scope_item_id ELSE NULL END,
      'consumedElevationBonus', v_elev_bonus,
      'consumedRollMeta', v_safe_roll_meta,
      'aimState', v_aim
    );

  ELSE
    -- v_op = 'clear'
    IF v_aim IS NULL OR v_aim->>'status' <> 'active' THEN
      RAISE EXCEPTION 'Não há mira ativa para encerrar neste combatente' USING ERRCODE = '22023';
    END IF;
    v_prev_actions := coalesce((v_aim->>'actionsInvested')::integer, 0);
    v_aim := v_aim || jsonb_build_object(
      'status', 'cleared',
      'actionsInvested', 0,
      'clearedFromActions', v_prev_actions,
      'aimDie', NULL,
      'dieSides', 0,
      'elevationBonus', 0,
      'atMax', false,
      'nextActionCost', 1,
      'lastOpId', v_op_id,
      'interruptionReason', v_reason,
      'updatedAt', v_now
    );

    v_out := jsonb_build_object(
      'ok', true,
      'idempotentReplay', false,
      'operation', 'aim_clear',
      'opId', v_op_id,
      'clearedFromActions', v_prev_actions,
      'refundedActions', 0,
      'reason', v_reason,
      'aimState', v_aim
    );
  END IF;

  SELECT
    coalesce(sum(CASE WHEN e->>'status' = 'committed' THEN (e->>'cost')::integer ELSE 0 END), 0),
    coalesce(sum(CASE WHEN e->>'status' = 'reserved' THEN (e->>'cost')::integer ELSE 0 END), 0)
  INTO v_spent, v_reserved
  FROM jsonb_array_elements(v_ledger) e;
  v_avail := greatest(0, coalesce((v_as->>'initialBudget')::integer, 0) - v_spent - v_reserved);

  v_out := v_out || jsonb_build_object(
    'version', v_action_ver + 1,
    'combatVersion', v_combat_ver + 1,
    'spentActions', v_spent,
    'reservedActions', v_reserved,
    'availableActions', v_avail
  );

  v_next_seq := CASE
    WHEN jsonb_array_length(v_audit) > 0
      THEN coalesce((v_audit->(jsonb_array_length(v_audit) - 1)->>'seq')::integer, jsonb_array_length(v_audit)) + 1
    ELSE 1
  END;

  v_audit := v_audit || jsonb_build_array(
    (v_out - 'aimState') || jsonb_build_object(
      'seq', v_next_seq,
      'timestamp', v_now,
      'actorUserId', auth.uid()
    )
  );
  IF jsonb_array_length(v_audit) > 64 THEN
    SELECT coalesce(jsonb_agg(e.item ORDER BY e.n), '[]'::jsonb)
    INTO v_audit
    FROM jsonb_array_elements(v_audit) WITH ORDINALITY e(item, n)
    WHERE e.n > jsonb_array_length(v_audit) - 64;
  END IF;

  v_op_results := v_op_results || jsonb_build_object(v_op_id, v_out);
  IF (SELECT count(*) FROM jsonb_object_keys(v_op_results)) > 64 THEN
    SELECT coalesce(jsonb_object_agg(recent.k, recent.val), '{}'::jsonb)
    INTO v_op_results
    FROM (
      SELECT kv.key AS k, kv.value AS val
      FROM jsonb_each(v_op_results) AS kv
      ORDER BY coalesce((kv.value->>'version')::bigint, 0) DESC
      LIMIT 64
    ) recent;
  END IF;

  v_as := v_as || jsonb_build_object(
    'spentActions', v_spent,
    'reservedActions', v_reserved,
    'version', v_action_ver + 1,
    'ledger', v_ledger,
    'auditLog', v_audit,
    'opResults', v_op_results,
    'aimState', v_aim
  );

  IF v_item->>'current_initiative' IS NULL THEN
    v_item := v_item || jsonb_build_object(
      'current_initiative', (v_as->>'currentInitiative')::integer,
      'next_round_initiative', 'null'::jsonb
    );
  END IF;
  v_item := jsonb_set(v_item, '{action_state}', v_as, true);
  lista := jsonb_set(lista, ARRAY[v_item_pos::text], v_item, false);
  estado := estado || jsonb_build_object(
    'ordem', lista,
    'versao', v_combat_ver + 1
  );

  UPDATE public.mesas SET combate_ativo = estado WHERE id = p_mesa_id;
  v_pub := public.obter_combate_publico(p_mesa_id);

  RETURN jsonb_build_object(
    'result', v_out,
    'combate', v_pub->'combate',
    'revisao', v_pub->'revisao'
  );
END $$;
REVOKE ALL ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gerenciar_mira_combate(uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text) TO authenticated;
