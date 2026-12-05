-- COM-13 (Pacote 11.2): Alinhamento de public.inspecionar_equipamento_mira_combate ao schema real de inventoryItems
-- (listId oficial de dist/data/equip/armas/*.json, attrs.alcance em metros > 30m = arma_longa, <= 30m = arma_curta,
-- slotCategory explícito e storageLocation='solto' para equipamentos comuns como Luneta Aprimorada).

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
  v_list_id text;
  v_name_norm text;
  v_slot_norm text;
  v_alcance_norm text;
  v_storage_norm text;
  v_cat_req text := lower(btrim(coalesce(p_weapon_category, '')));
  v_wid_req text := nullif(btrim(coalesce(p_weapon_id, '')), '');
  v_equipped boolean;
  v_item_cat text;
  v_meters numeric;
  v_m_match text[];
  v_has_weapons_catalog boolean := false;
  v_has_equipped_long_gun boolean := false;
  v_has_equipped_short_gun boolean := false;
  v_weapon_id_found boolean := false;
  v_weapon_id_matches boolean := false;
  v_has_enhanced_scope boolean := false;
  v_has_basic_scope_only boolean := false;
  v_scope_name text := NULL;
  v_sc_elem text;
  v_qty integer;
BEGIN
  IF p_sheet_dados IS NULL OR jsonb_typeof(p_sheet_dados) <> 'object' THEN
    RETURN jsonb_build_object(
      'hasWeaponsCatalog', false,
      'hasEquippedLongGun', false,
      'hasEquippedShortGun', false,
      'weaponIdFound', false,
      'weaponIdMatchesCategory', false,
      'hasEnhancedScope', false,
      'hasBasicScopeOnly', false,
      'scopeItemName', NULL
    );
  END IF;

  v_inv := p_sheet_dados->'inventoryItems';
  IF v_inv IS NULL OR jsonb_typeof(v_inv) <> 'array' THEN
    RETURN jsonb_build_object(
      'hasWeaponsCatalog', false,
      'hasEquippedLongGun', false,
      'hasEquippedShortGun', false,
      'weaponIdFound', false,
      'weaponIdMatchesCategory', false,
      'hasEnhancedScope', false,
      'hasBasicScopeOnly', false,
      'scopeItemName', NULL
    );
  END IF;

  FOR v_item IN SELECT e FROM jsonb_array_elements(v_inv) e
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      CONTINUE;
    END IF;

    v_group := lower(btrim(coalesce(v_item->>'group', '')));
    v_list_id := lower(btrim(coalesce(v_item->>'listId', '')));
    v_storage_norm := lower(btrim(coalesce(v_item->>'storageLocation', 'solto')));
    v_qty := CASE WHEN coalesce(v_item->>'qty', '') ~ '^\d+$' THEN (v_item->>'qty')::integer ELSE 1 END;
    v_name_norm := translate(
      lower(btrim(coalesce(v_item->>'name', v_item->>'nome', ''))),
      'áàâãäéèêëíìîïóòôõöúùûüç',
      'aaaaaeeeeiiiiooooouuuuc'
    );

    -- 1. Inspeção de armas equipadas (espelha OS.getEquippedCategories / OS.classifyRangedWeaponByAlcance)
    IF v_group = 'armas' THEN
      v_has_weapons_catalog := true;
      v_equipped := coalesce((v_item->>'equipped')::boolean, false);
      IF v_equipped AND v_storage_norm = 'solto' AND v_qty >= 1 THEN
        v_item_cat := NULL;
        v_slot_norm := translate(
          lower(btrim(coalesce(
            v_item->>'slotCategory',
            v_item->>'category',
            v_item->>'subtipo',
            v_item->'attrs'->>'subtipo',
            v_item->'attrs'->>'uso',
            ''
          ))),
          'áàâãäéèêëíìîïóòôõöúùûüç',
          'aaaaaeeeeiiiiooooouuuuc'
        );

        IF v_slot_norm IN ('arma_longa', 'armas_longas', 'combate_arma_longa', 'rifle', 'espingarda', 'escopeta', 'arco', 'besta') THEN
          v_item_cat := 'arma_longa';
          v_has_equipped_long_gun := true;
        ELSIF v_slot_norm IN ('arma_curta', 'armas_curtas', 'combate_arma_curta', 'pistola', 'revolver') THEN
          v_item_cat := 'arma_curta';
          v_has_equipped_short_gun := true;
        END IF;

        IF jsonb_typeof(v_item->'slotCategories') = 'array' THEN
          FOR v_sc_elem IN SELECT lower(btrim(x)) FROM jsonb_array_elements_text(v_item->'slotCategories') x
          LOOP
            IF v_sc_elem IN ('arma_longa', 'armas_longas', 'combate_arma_longa') THEN
              v_has_equipped_long_gun := true;
              IF v_cat_req = 'arma_longa' OR v_item_cat IS NULL THEN v_item_cat := 'arma_longa'; END IF;
            ELSIF v_sc_elem IN ('arma_curta', 'armas_curtas', 'combate_arma_curta') THEN
              v_has_equipped_short_gun := true;
              IF v_cat_req = 'arma_curta' OR v_item_cat IS NULL THEN v_item_cat := 'arma_curta'; END IF;
            END IF;
          END LOOP;
        END IF;

        -- Classificação por listId oficial do catálogo (dist/data/equip/armas/*.json)
        IF v_item_cat IS NULL THEN
          IF v_list_id IN ('rifles', 'espingardas_de_repeticao', 'escopetas', 'arcos_e_bestas', 'armas_fogo_longas') THEN
            v_item_cat := 'arma_longa';
            v_has_equipped_long_gun := true;
          ELSIF v_list_id IN ('revolveres', 'pistolas', 'explosivos_e_armas_de_arremesso', 'armas_fogo_curtas') THEN
            v_item_cat := 'arma_curta';
            v_has_equipped_short_gun := true;
          END IF;
        END IF;

        -- Classificação por attrs.alcance (regra oficial: > 30m => arma_longa, <= 30m => arma_curta, exceto corpo-a-corpo puro)
        IF v_item_cat IS NULL AND v_list_id <> 'armas_corpo_a_corpo' AND v_slot_norm <> 'corpo_a_corpo' THEN
          v_alcance_norm := translate(
            lower(btrim(coalesce(v_item->'attrs'->>'alcance', v_item->'attrs'->>'raio', ''))),
            'áàâãäéèêëíìîïóòôõöúùûüç',
            'aaaaaeeeeiiiiooooouuuuc'
          );
          IF v_alcance_norm <> '' AND position('corpo' IN v_alcance_norm) = 0 THEN
            v_m_match := regexp_match(v_alcance_norm, '(\d+(?:[.,]\d+)?)');
            IF v_m_match IS NOT NULL THEN
              v_meters := replace(v_m_match[1], ',', '.')::numeric;
              IF v_meters > 30 THEN
                v_item_cat := 'arma_longa';
                v_has_equipped_long_gun := true;
              ELSE
                v_item_cat := 'arma_curta';
                v_has_equipped_short_gun := true;
              END IF;
            END IF;
          END IF;
        END IF;

        -- Fallback determinístico por nome de arma quando slotCategory/listId/alcance foram normalizados em fichas legadas
        IF v_item_cat IS NULL AND v_list_id <> 'armas_corpo_a_corpo' AND v_slot_norm <> 'corpo_a_corpo' THEN
          IF v_name_norm ~ '(rifle|winchester|carabina|espingarda|escopeta|mosquete|arcabuz|arco|besta|sharps|henry|spencer|springfield)' THEN
            v_item_cat := 'arma_longa';
            v_has_equipped_long_gun := true;
          ELSIF v_name_norm ~ '(revolver|pistola|derringer|garrucha|colt|remington|smith|schofield|lemat)' THEN
            v_item_cat := 'arma_curta';
            v_has_equipped_short_gun := true;
          END IF;
        END IF;

        IF v_wid_req IS NOT NULL AND coalesce(v_item->>'id', '') = v_wid_req THEN
          v_weapon_id_found := true;
          IF v_cat_req <> '' AND v_item_cat = v_cat_req THEN
            v_weapon_id_matches := true;
          END IF;
        END IF;

        -- Suporte ao contrato mínimo de acoplamento explícito no próprio item de arma longa
        IF (coalesce((v_item->>'scopeAttached')::boolean, false)
            OR coalesce((v_item->>'lunetaAcoplada')::boolean, false))
           AND v_item_cat = 'arma_longa' THEN
          v_has_enhanced_scope := true;
          v_scope_name := coalesce(nullif(btrim(coalesce(v_item->>'scopeName', '')), ''), v_item->>'name', 'Luneta acoplada');
        END IF;
      END IF;
    END IF;

    -- 2. Inspeção de equipamentos de luneta (exclui Periscópio, itens guardados no alforge/bagagem ou qty <= 0)
    -- Nota de contrato real: em inventoryUI.js, itens de group='equipamentos' NÃO pertencem a EQUIPPABLE_GROUPS,
    -- portanto têm storageLocation='solto' (carregado) em vez de equipped=true. Itens guardados em 'alforge'/'bagagem'
    -- ou marcados explicitamente com scopeDisabled=true não concedem benefício.
    IF v_name_norm <> '' AND position('periscopio' IN v_name_norm) = 0 AND v_qty >= 1 THEN
      IF v_group <> 'armas'
         AND v_storage_norm = 'solto'
         AND NOT coalesce((v_item->>'scopeDisabled')::boolean, false) THEN
        IF coalesce((v_item->>'scopeAttached')::boolean, false)
           OR coalesce((v_item->>'lunetaAcoplada')::boolean, false)
           OR (position('luneta' IN v_name_norm) > 0 AND position('aprimorad' IN v_name_norm) > 0) THEN
          v_has_enhanced_scope := true;
          v_scope_name := coalesce(v_item->>'name', v_item->>'nome', 'Luneta Aprimorada');
        ELSIF position('luneta' IN v_name_norm) > 0 AND position('aprimorad' IN v_name_norm) = 0 THEN
          v_has_basic_scope_only := true;
        END IF;
      END IF;
    END IF;
  END LOOP;

  IF v_has_enhanced_scope THEN
    v_has_basic_scope_only := false;
  END IF;

  RETURN jsonb_build_object(
    'hasWeaponsCatalog', v_has_weapons_catalog,
    'hasEquippedLongGun', v_has_equipped_long_gun,
    'hasEquippedShortGun', v_has_equipped_short_gun,
    'weaponIdFound', v_weapon_id_found,
    'weaponIdMatchesCategory', v_weapon_id_matches,
    'hasEnhancedScope', v_has_enhanced_scope,
    'hasBasicScopeOnly', v_has_basic_scope_only,
    'scopeItemName', v_scope_name
  );
END $$;
REVOKE ALL ON FUNCTION public.inspecionar_equipamento_mira_combate(jsonb, text, text) FROM PUBLIC, anon, authenticated;
