import {
  summarizeCombatantActionEconomy
} from "./reactionRules.js";

/**
 * COM-13 — Regras Puras de Mira Progressiva (Oeste Sombrio 2.0)
 *
 * Fontes oficiais:
 *  - dist/data/regras/regras_combate.json (regras_de_mira_ataques_a_distancia + altitude_e_posicionamento)
 *  - Oeste Sombrio 2.0 — Livreto de Bolso (Regras Principais), p. 1 e p. 5
 *  - dist/data/equip/equipamentos/equipamentos_comuns.json (Luneta e Luneta Aprimorada)
 *  - Decisão aprovada do Roadmap COM-13: 1→1d4, 2→1d6, 3→1d8, 4→1d10, 5→1d12 (teto absoluto 1d12).
 *
 * Módulo 100% puro: zero acesso a DOM, window, OS, localStorage ou Supabase.
 */

export var AIM_PROGRESSION_DICE = Object.freeze(["d4", "d6", "d8", "d10", "d12"]);
export var AIM_MIN_ACTIONS = 1;
export var AIM_MAX_ACTIONS_STANDARD = 5;
export var AIM_MAX_ACTIONS_SCOPED_LONG_GUN = 4;
export var AIM_ELEVATED_LONG_GUN_BONUS = 2;
export var AIM_ACTION_COST_PER_STEP = 1;
export var AIM_ELIGIBLE_WEAPON_CATEGORIES = Object.freeze(["arma_curta", "arma_longa"]);

export var AIM_STATUS = Object.freeze({
  IDLE: "idle",
  ACTIVE: "active",
  CONSUMED: "consumed",
  CLEARED: "cleared",
  INTERRUPTED: "interrupted" // Reservado para futura COM-14
});

function normalizeTextSimple(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Normaliza categoria de arma para validação de elegibilidade de mira.
 * @param {string|null|undefined} rawCategory
 * @returns {"arma_curta"|"arma_longa"|"corpo_a_corpo"|null}
 */
export function normalizeAimWeaponCategory(rawCategory) {
  var k = normalizeTextSimple(rawCategory).replace(/[\s-]+/g, "_");
  if (!k) return null;
  if (
    k === "arma_longa" ||
    k === "armas_longas" ||
    k === "combate_arma_longa" ||
    k === "rifle" ||
    k === "espingarda" ||
    k === "escopeta" ||
    k === "arco" ||
    k === "besta"
  ) {
    return "arma_longa";
  }
  if (
    k === "arma_curta" ||
    k === "armas_curtas" ||
    k === "combate_arma_curta" ||
    k === "pistola" ||
    k === "revolver"
  ) {
    return "arma_curta";
  }
  if (
    k === "corpo_a_corpo" ||
    k === "combate_corpo_a_corpo" ||
    k === "melee" ||
    k === "desarmado"
  ) {
    return "corpo_a_corpo";
  }
  return null;
}

/**
 * Verifica se a categoria de arma é elegível para a ação de Mirar (somente ataques à distância).
 * @param {string|null|undefined} weaponCategory
 * @returns {boolean}
 */
export function isRangedWeaponEligibleForAim(weaponCategory) {
  var norm = normalizeAimWeaponCategory(weaponCategory);
  return norm === "arma_curta" || norm === "arma_longa";
}

/**
 * Classificação canônica de uma arma do inventário para mira e elegibilidade de Luneta Aprimorada (Fase D / Pacote 11.3B).
 * Espelha exatamente public.classificar_arma_mira_combate(jsonb) no PostgreSQL.
 *
 * - arcos_e_bestas -> aimCategory='arma_longa', isLongFirearm=false (elegível a mira 1d4, NUNCA a Luneta Aprimorada).
 * - rifles / espingardas_de_repeticao / escopetas (exceto Cano Serrado) -> aimCategory='arma_longa', isLongFirearm=true.
 * - revolveres / pistolas / cano serrado -> aimCategory='arma_curta', isLongFirearm=false.
 * - armas_corpo_a_corpo / alcance corpo-a-corpo -> aimCategory='corpo_a_corpo', isLongFirearm=false.
 * - categoria ou listId desconhecido/falsificado -> aimCategory='desconhecida', isLongFirearm=false.
 *
 * @param {Object|null} item
 * @returns {{ aimCategory: string, isRanged: boolean, isLongFirearm: boolean, weaponKind: string }}
 */
export function classifyWeaponForAim(item) {
  if (!item || typeof item !== "object") {
    return { aimCategory: "desconhecida", isRanged: false, isLongFirearm: false, weaponKind: "invalid" };
  }
  var group = normalizeTextSimple(item.group || "");
  if (group !== "armas") {
    return { aimCategory: "desconhecida", isRanged: false, isLongFirearm: false, weaponKind: "non_weapon" };
  }

  var listId = normalizeTextSimple(item.listId || "").replace(/[\s-]+/g, "_");
  var nameNorm = normalizeTextSimple(item.name || item.nome || "");
  var attrs = item.attrs && typeof item.attrs === "object" ? item.attrs : {};
  var slotNorm = normalizeTextSimple(
    item.slotCategory || item.category || item.subtipo || attrs.subtipo || attrs.uso || ""
  ).replace(/[\s-]+/g, "_");
  var alcanceNorm = normalizeTextSimple(attrs.alcance || attrs.raio || "");

  var hasMeleeAlcance = alcanceNorm.indexOf("corpo") >= 0 || alcanceNorm.indexOf("c.a.c") >= 0;
  var meters = null;
  var hasRangedAlcance = false;
  if (alcanceNorm && !hasMeleeAlcance) {
    var mMatch = alcanceNorm.match(/(\d+(?:[.,]\d+)?)/);
    if (mMatch) {
      meters = parseFloat(mMatch[1].replace(",", "."));
      if (Number.isFinite(meters) && meters > 0) hasRangedAlcance = true;
    }
  }

  var meleeNameRe = /(^|[^a-z])(faca|machete|machado|machadinha|lanca de combate|lamina|laminas|espada|punhal|adaga|picareta|chicote|clava|porrete|bastao|soqueira|arma improvisada)([^a-z]|$)/;
  if (
    listId === "armas_corpo_a_corpo" ||
    slotNorm === "corpo_a_corpo" ||
    slotNorm === "combate_corpo_a_corpo" ||
    slotNorm === "melee" ||
    slotNorm === "desarmado" ||
    (hasMeleeAlcance && !hasRangedAlcance) ||
    meleeNameRe.test(nameNorm)
  ) {
    return { aimCategory: "corpo_a_corpo", isRanged: false, isLongFirearm: false, weaponKind: "melee" };
  }

  var bowNameRe = /(^|[^a-z])(arco|besta|crossbow|bow)([^a-z]|$)/;
  if (listId === "arcos_e_bestas" || slotNorm === "arco" || slotNorm === "besta" || bowNameRe.test(nameNorm)) {
    return { aimCategory: "arma_longa", isRanged: true, isLongFirearm: false, weaponKind: "bow_or_crossbow" };
  }

  if (listId === "explosivos_e_armas_de_arremesso" || listId === "armas_estranhas") {
    return { aimCategory: "arma_curta", isRanged: true, isLongFirearm: false, weaponKind: "thrown_or_strange" };
  }

  var shortNameRe = /(^|[^a-z])(revolver|pistola|derringer|garrucha|colt|schofield|lemat|cano serrado)([^a-z]|$)/;
  if (
    listId === "revolveres" ||
    listId === "pistolas" ||
    listId === "armas_fogo_curtas" ||
    slotNorm === "arma_curta" ||
    slotNorm === "armas_curtas" ||
    slotNorm === "combate_arma_curta" ||
    slotNorm === "pistola" ||
    slotNorm === "revolver" ||
    shortNameRe.test(nameNorm)
  ) {
    return { aimCategory: "arma_curta", isRanged: true, isLongFirearm: false, weaponKind: "short_firearm" };
  }

  if (
    listId === "rifles" ||
    listId === "espingardas_de_repeticao" ||
    listId === "escopetas" ||
    listId === "armas_fogo_longas"
  ) {
    if (!nameNorm) {
      return { aimCategory: "desconhecida", isRanged: false, isLongFirearm: false, weaponKind: "invalid_empty_name" };
    }
    return { aimCategory: "arma_longa", isRanged: true, isLongFirearm: true, weaponKind: "long_firearm" };
  }

  if (!listId) {
    var longFirearmNameRe = /(rifle|winchester|carabina|espingarda|escopeta|mosquete|arcabuz|sharps|henry|spencer|springfield|lancaster|litchfield|evans|carcano|ferrolho|remington|elefante|barril duplo|pump|semi auto|repetidora)/;
    if (
      (slotNorm === "arma_longa" ||
        slotNorm === "armas_longas" ||
        slotNorm === "combate_arma_longa" ||
        slotNorm === "rifle" ||
        slotNorm === "espingarda" ||
        slotNorm === "escopeta") &&
      (longFirearmNameRe.test(nameNorm) || (meters !== null && meters > 30))
    ) {
      return { aimCategory: "arma_longa", isRanged: true, isLongFirearm: true, weaponKind: "long_firearm_legacy" };
    }
    if (longFirearmNameRe.test(nameNorm)) {
      return { aimCategory: "arma_longa", isRanged: true, isLongFirearm: true, weaponKind: "long_firearm_legacy" };
    }
    if (meters !== null && meters > 30) {
      return { aimCategory: "arma_longa", isRanged: true, isLongFirearm: false, weaponKind: "ranged_long_unverified" };
    }
    if (meters !== null && meters > 0) {
      return { aimCategory: "arma_curta", isRanged: true, isLongFirearm: false, weaponKind: "ranged_short_legacy" };
    }
  }

  return { aimCategory: "desconhecida", isRanged: false, isLongFirearm: false, weaponKind: "unknown" };
}

/**
 * Verifica se o item de inventário é uma Luneta Aprimorada elegível para acoplamento.
 * Espelha public.eh_item_luneta_aprimorada_mira(jsonb).
 *
 * @param {Object|null} item
 * @returns {boolean}
 */
export function isEnhancedScopeItem(item) {
  if (!item || typeof item !== "object") return false;
  if (normalizeTextSimple(item.group || "") === "armas") return false;
  if (item.scopeDisabled === true) return false;
  var nameNorm = normalizeTextSimple(item.name || item.nome || "");
  if (!nameNorm || nameNorm.indexOf("periscopio") >= 0) return false;
  return nameNorm.indexOf("luneta") >= 0 && nameNorm.indexOf("aprimorad") >= 0;
}

/**
 * Resolve o resumo de vínculos exclusivos 1:1 Luneta Aprimorada <-> Arma de Fogo Longa na ficha.
 * Nunca considera flags legadas soltas (scopeAttached/lunetaAcoplada) nem lunetas desacopladas como vínculo válido.
 *
 * @param {Object|null} sheetData
 * @returns {Object}
 */
export function getScopeBindingSummaryForSheet(sheetData) {
  var inv = sheetData && Array.isArray(sheetData.inventoryItems) ? sheetData.inventoryItems : [];
  var byId = {};
  var scopeRefsByWeapon = {};
  var weaponRefsByScope = {};

  for (var i = 0; i < inv.length; i++) {
    var it = inv[i];
    if (!it || typeof it !== "object" || !it.id) continue;
    var id = String(it.id).trim();
    if (!id) continue;
    byId[id] = it;
    var attWid = it.attachedWeaponId ? String(it.attachedWeaponId).trim() : "";
    if (attWid) scopeRefsByWeapon[attWid] = (scopeRefsByWeapon[attWid] || 0) + 1;
    var instSid = it.installedScopeId ? String(it.installedScopeId).trim() : "";
    if (instSid) weaponRefsByScope[instSid] = (weaponRefsByScope[instSid] || 0) + 1;
  }

  var bindingsByWeaponId = {};
  var bindingsByScopeId = {};
  var unboundScopes = [];
  var eligibleLongFirearms = [];

  for (var j = 0; j < inv.length; j++) {
    var item = inv[j];
    if (!item || typeof item !== "object") continue;
    var itemId = item.id ? String(item.id).trim() : "";
    var qty = item.qty !== undefined ? parseInt(item.qty, 10) : 1;
    if (isNaN(qty)) qty = 1;
    var loc = normalizeTextSimple(item.storageLocation || "solto") || "solto";

    if (normalizeTextSimple(item.group || "") === "armas") {
      var cls = classifyWeaponForAim(item);
      var instId = item.installedScopeId ? String(item.installedScopeId).trim() : "";
      var partnerScope = instId ? byId[instId] : null;
      var validBinding = !!(
        itemId &&
        cls.isLongFirearm &&
        qty === 1 &&
        instId &&
        partnerScope &&
        isEnhancedScopeItem(partnerScope) &&
        (partnerScope.qty === undefined || parseInt(partnerScope.qty, 10) === 1) &&
        String(partnerScope.attachedWeaponId || "").trim() === itemId &&
        scopeRefsByWeapon[itemId] === 1 &&
        weaponRefsByScope[instId] === 1
      );
      if (validBinding) {
        var bEntry = {
          weaponId: itemId,
          weaponName: String(item.name || item.nome || "Arma longa"),
          scopeId: instId,
          scopeName: String(partnerScope.name || partnerScope.nome || "Luneta Aprimorada"),
          weaponEquipped: !!item.equipped,
          weaponLocation: loc,
          scopeLocation: normalizeTextSimple(partnerScope.storageLocation || "solto") || "solto",
          combatReady: !!item.equipped && loc === "solto" && (normalizeTextSimple(partnerScope.storageLocation || "solto") || "solto") === "solto"
        };
        bindingsByWeaponId[itemId] = bEntry;
        bindingsByScopeId[instId] = bEntry;
      } else if (cls.isLongFirearm && !instId && qty >= 1 && loc === "solto" && !scopeRefsByWeapon[itemId]) {
        eligibleLongFirearms.push({
          id: itemId,
          name: String(item.name || item.nome || "Arma longa"),
          equipped: !!item.equipped,
          qty: qty
        });
      }
    } else if (isEnhancedScopeItem(item)) {
      var attId = item.attachedWeaponId ? String(item.attachedWeaponId).trim() : "";
      if (!attId && qty >= 1 && loc === "solto" && !weaponRefsByScope[itemId]) {
        unboundScopes.push({
          id: itemId,
          name: String(item.name || item.nome || "Luneta Aprimorada"),
          qty: qty
        });
      }
    }
  }

  return {
    bindingsByWeaponId: bindingsByWeaponId,
    bindingsByScopeId: bindingsByScopeId,
    unboundScopes: unboundScopes,
    eligibleLongFirearms: eligibleLongFirearms
  };
}

/**
 * Lista todas as armas à distância atualmente equipadas na ficha (em 'solto') com classificação e status de luneta 1:1.
 *
 * @param {Object|null} sheetData
 * @returns {Array<Object>}
 */
export function getEquippedRangedWeaponsForAim(sheetData) {
  var inv = sheetData && Array.isArray(sheetData.inventoryItems) ? sheetData.inventoryItems : [];
  var summary = getScopeBindingSummaryForSheet(sheetData);
  var list = [];
  for (var i = 0; i < inv.length; i++) {
    var it = inv[i];
    if (!it || typeof it !== "object" || !it.equipped) continue;
    var loc = normalizeTextSimple(it.storageLocation || "solto") || "solto";
    var qty = it.qty !== undefined ? parseInt(it.qty, 10) : 1;
    if (loc !== "solto" || (Number.isFinite(qty) && qty < 1)) continue;
    var cls = classifyWeaponForAim(it);
    if (!cls.isRanged || (cls.aimCategory !== "arma_curta" && cls.aimCategory !== "arma_longa")) continue;
    var id = it.id ? String(it.id).trim() : "";
    var binding = id ? summary.bindingsByWeaponId[id] || null : null;
    list.push({
      id: id,
      name: String(it.name || it.nome || "Arma"),
      aimCategory: cls.aimCategory,
      isLongFirearm: cls.isLongFirearm,
      weaponKind: cls.weaponKind,
      hasVerifiedScope: !!(binding && binding.combatReady),
      scopeItemId: binding && binding.combatReady ? binding.scopeId : null,
      scopeItemName: binding && binding.combatReady ? binding.scopeName : null
    });
  }
  return list;
}

/**
 * Detecta equipamentos de luneta na ficha de forma estrita (Pacote 11.3B — fail-closed).
 *
 * Política estrita (I1..I10 / AC01..AC15):
 *  - `hasAttachedScope` é `true` SOMENTE quando existe vínculo exclusivo 1:1 válido
 *    (`weapon.installedScopeId <-> scope.attachedWeaponId`) em uma arma de fogo longa equipada.
 *  - Nunca concede `hasAttachedScope = true` para `arcos_e_bestas`, para `Luneta` simples,
 *    para `Luneta Aprimorada` desacoplada (AC14) ou para flags soltas (`scopeAttached`).
 *
 * @param {Object|null} sheetData
 * @param {{ weaponItem?: Object|null, weaponId?: string|null }} [options]
 * @returns {{ hasAttachedScope: boolean, hasUnboundEnhancedScope: boolean, hasBasicScopeOnly: boolean, detectedItemName: string|null, scopeItemId: string|null, boundWeaponId: string|null, ruleNote: string|null }}
 */
export function detectScopeEquipmentForLongGun(sheetData, options) {
  options = options || {};
  var summary = getScopeBindingSummaryForSheet(sheetData);
  var targetWeaponId =
    options.weaponId
      ? String(options.weaponId).trim()
      : options.weaponItem && options.weaponItem.id
      ? String(options.weaponItem.id).trim()
      : "";

  if (targetWeaponId) {
    var bound = summary.bindingsByWeaponId[targetWeaponId] || null;
    if (bound && bound.combatReady) {
      return {
        hasAttachedScope: true,
        hasUnboundEnhancedScope: summary.unboundScopes.length > 0,
        hasBasicScopeOnly: false,
        detectedItemName: bound.scopeName,
        scopeItemId: bound.scopeId,
        boundWeaponId: bound.weaponId,
        ruleNote: "Luneta Aprimorada instalada nesta arma de fogo longa: mira inicia em 1d6 (máx. 1d12 em 4 ações)."
      };
    }
  } else {
    var readyIds = Object.keys(summary.bindingsByWeaponId).filter(function (wid) {
      return summary.bindingsByWeaponId[wid] && summary.bindingsByWeaponId[wid].combatReady;
    });
    if (readyIds.length === 1) {
      var singleBound = summary.bindingsByWeaponId[readyIds[0]];
      return {
        hasAttachedScope: true,
        hasUnboundEnhancedScope: summary.unboundScopes.length > 0,
        hasBasicScopeOnly: false,
        detectedItemName: singleBound.scopeName,
        scopeItemId: singleBound.scopeId,
        boundWeaponId: singleBound.weaponId,
        ruleNote: "Luneta Aprimorada instalada em " + singleBound.weaponName + ": mira inicia em 1d6 (máx. 1d12 em 4 ações)."
      };
    }
  }

  var inv = sheetData && Array.isArray(sheetData.inventoryItems) ? sheetData.inventoryItems : [];
  var basicScopeName = null;
  for (var i = 0; i < inv.length; i++) {
    var it = inv[i];
    if (!it || typeof it !== "object") continue;
    if (it.storageLocation && normalizeTextSimple(it.storageLocation) !== "solto") continue;
    if (it.qty !== undefined && Number(it.qty) < 1) continue;
    if (it.scopeDisabled === true) continue;
    var nameNorm = normalizeTextSimple(it.name || it.nome || "");
    if (!nameNorm || nameNorm.indexOf("periscopio") >= 0) continue;
    if (nameNorm.indexOf("luneta") >= 0 && nameNorm.indexOf("aprimorad") < 0 && !basicScopeName) {
      basicScopeName = String(it.name || it.nome || "Luneta");
    }
  }

  if (summary.unboundScopes.length > 0) {
    return {
      hasAttachedScope: false,
      hasUnboundEnhancedScope: true,
      hasBasicScopeOnly: false,
      detectedItemName: summary.unboundScopes[0].name,
      scopeItemId: null,
      boundWeaponId: null,
      ruleNote: "Luneta Aprimorada presente mas desacoplada: instale-a em uma arma de fogo longa no Inventário fora de combate para liberar 1d6."
    };
  }

  if (basicScopeName) {
    return {
      hasAttachedScope: false,
      hasUnboundEnhancedScope: false,
      hasBasicScopeOnly: true,
      detectedItemName: basicScopeName,
      scopeItemId: null,
      boundWeaponId: null,
      ruleNote: "Luneta simples detectada (inicia em 1d4; apenas Luneta Aprimorada instalada em arma de fogo longa inicia em 1d6)."
    };
  }

  return {
    hasAttachedScope: false,
    hasUnboundEnhancedScope: false,
    hasBasicScopeOnly: false,
    detectedItemName: null,
    scopeItemId: null,
    boundWeaponId: null,
    ruleNote: null
  };
}

/**
 * Retorna o teto de ações investíveis em mira para a combinação arma/luneta.
 * Nunca excede 5 ações (nem 1d12). Com luneta acoplada em arma longa, atinge 1d12 em 4 ações.
 *
 * @param {{ weaponCategory?: string|null, hasScope?: boolean }} [options]
 * @returns {number}
 */
export function getAimMaxActions(options) {
  options = options || {};
  var cat = normalizeAimWeaponCategory(options.weaponCategory);
  var scopeEffective = options.hasScope === true && cat === "arma_longa";
  return scopeEffective ? AIM_MAX_ACTIONS_SCOPED_LONG_GUN : AIM_MAX_ACTIONS_STANDARD;
}

/**
 * Calcula a progressão pura da mira (COM-13).
 *
 * Sem luneta (ou arma curta): 1→d4, 2→d6, 3→d8, 4→d10, 5→d12 (máx. 5 ações).
 * Com luneta acoplada em arma longa: 1→d6, 2→d8, 3→d10, 4→d12 (máx. 4 ações; 5ª ação bloqueada).
 * Posição elevada em arma longa: +2 fixo ao dado de mira (somente quando actionsInvested >= 1).
 *
 * @param {number} actionsInvested
 * @param {{ weaponCategory?: string|null, hasScope?: boolean, elevatedPosition?: boolean }} [options]
 * @returns {Object}
 */
export function computeAimProgression(actionsInvested, options) {
  options = options || {};
  var hasExplicitCat =
    options.weaponCategory !== undefined &&
    options.weaponCategory !== null &&
    String(options.weaponCategory).trim() !== "";
  var weaponCategory = hasExplicitCat
    ? normalizeAimWeaponCategory(options.weaponCategory)
    : "arma_curta";

  if (hasExplicitCat && !isRangedWeaponEligibleForAim(weaponCategory)) {
    return {
      valid: false,
      errorCode: "AIM_REQUIRES_RANGED_WEAPON",
      actionsInvested: 0,
      maxActions: AIM_MAX_ACTIONS_STANDARD,
      aimDie: null,
      dieSides: 0,
      weaponCategory: weaponCategory,
      hasScopeEffective: false,
      elevatedPositionEffective: false,
      elevationBonus: 0,
      atMax: false,
      nextActionCost: 0,
      nextAimDie: null
    };
  }

  if (
    typeof actionsInvested === "boolean" ||
    actionsInvested === null ||
    actionsInvested === undefined ||
    actionsInvested === "" ||
    !Number.isFinite(Number(actionsInvested)) ||
    Math.trunc(Number(actionsInvested)) !== Number(actionsInvested)
  ) {
    return {
      valid: false,
      errorCode: "INVALID_AIM_ACTIONS_COUNT",
      actionsInvested: 0,
      maxActions: getAimMaxActions({ weaponCategory: weaponCategory, hasScope: options.hasScope === true }),
      aimDie: null,
      dieSides: 0,
      weaponCategory: weaponCategory,
      hasScopeEffective: false,
      elevatedPositionEffective: false,
      elevationBonus: 0,
      atMax: false,
      nextActionCost: 0,
      nextAimDie: null
    };
  }

  var n = Math.trunc(Number(actionsInvested));
  var hasScopeEffective = options.hasScope === true && weaponCategory === "arma_longa";
  var elevatedPositionEffective = options.elevatedPosition === true && weaponCategory === "arma_longa";
  var maxActions = hasScopeEffective ? AIM_MAX_ACTIONS_SCOPED_LONG_GUN : AIM_MAX_ACTIONS_STANDARD;

  if (n < 0) {
    return {
      valid: false,
      errorCode: "NEGATIVE_AIM_ACTIONS",
      actionsInvested: 0,
      maxActions: maxActions,
      aimDie: null,
      dieSides: 0,
      weaponCategory: weaponCategory,
      hasScopeEffective: hasScopeEffective,
      elevatedPositionEffective: elevatedPositionEffective,
      elevationBonus: 0,
      atMax: false,
      nextActionCost: AIM_ACTION_COST_PER_STEP,
      nextAimDie: hasScopeEffective ? "d6" : "d4"
    };
  }

  if (n > maxActions) {
    return {
      valid: false,
      errorCode: "AIM_MAX_EXCEEDED",
      actionsInvested: n,
      maxActions: maxActions,
      aimDie: null,
      dieSides: 0,
      weaponCategory: weaponCategory,
      hasScopeEffective: hasScopeEffective,
      elevatedPositionEffective: elevatedPositionEffective,
      elevationBonus: 0,
      atMax: true,
      nextActionCost: 0,
      nextAimDie: null
    };
  }

  if (n === 0) {
    return {
      valid: true,
      errorCode: null,
      actionsInvested: 0,
      maxActions: maxActions,
      aimDie: null,
      dieSides: 0,
      weaponCategory: weaponCategory,
      hasScopeEffective: hasScopeEffective,
      elevatedPositionEffective: elevatedPositionEffective,
      elevationBonus: 0,
      atMax: false,
      nextActionCost: AIM_ACTION_COST_PER_STEP,
      nextAimDie: hasScopeEffective ? "d6" : "d4"
    };
  }

  var dieIndex = hasScopeEffective ? n : n - 1;
  var aimDie = AIM_PROGRESSION_DICE[dieIndex];
  var dieSides = parseInt(aimDie.slice(1), 10);
  var atMax = n >= maxActions || dieIndex >= AIM_PROGRESSION_DICE.length - 1;

  return {
    valid: true,
    errorCode: null,
    actionsInvested: n,
    maxActions: maxActions,
    aimDie: aimDie,
    dieSides: dieSides,
    weaponCategory: weaponCategory,
    hasScopeEffective: hasScopeEffective,
    elevatedPositionEffective: elevatedPositionEffective,
    elevationBonus: elevatedPositionEffective ? AIM_ELEVATED_LONG_GUN_BONUS : 0,
    atMax: atMax,
    nextActionCost: atMax ? 0 : AIM_ACTION_COST_PER_STEP,
    nextAimDie: atMax ? null : AIM_PROGRESSION_DICE[dieIndex + 1]
  };
}

/**
 * Cria/normaliza o contrato de estado de mira do combatente (COM-13, extensível para COM-14).
 *
 * @param {Object} [raw]
 * @returns {Object}
 */
export function normalizeCombatantAimState(raw) {
  raw = raw && typeof raw === "object" ? raw : {};
  var status = String(raw.status || AIM_STATUS.IDLE).trim().toLowerCase();
  if (
    status !== AIM_STATUS.IDLE &&
    status !== AIM_STATUS.ACTIVE &&
    status !== AIM_STATUS.CONSUMED &&
    status !== AIM_STATUS.CLEARED &&
    status !== AIM_STATUS.INTERRUPTED
  ) {
    status = AIM_STATUS.IDLE;
  }

  var weaponCategory = normalizeAimWeaponCategory(raw.weaponCategory) || "arma_curta";
  var hasScope = raw.hasScope === true && weaponCategory === "arma_longa";
  var elevatedPosition = raw.elevatedPosition === true && weaponCategory === "arma_longa";
  var actionsInvested = Math.max(0, Math.trunc(Number(raw.actionsInvested) || 0));
  var maxActions = getAimMaxActions({ weaponCategory: weaponCategory, hasScope: hasScope });

  var prog = computeAimProgression(Math.min(actionsInvested, maxActions), {
    weaponCategory: weaponCategory,
    hasScope: hasScope,
    elevatedPosition: elevatedPosition
  });

  var isActive = status === AIM_STATUS.ACTIVE && prog.valid && prog.actionsInvested >= 1;

  return {
    combatantId: raw.combatantId ? String(raw.combatantId) : null,
    mesaId: raw.mesaId ? String(raw.mesaId) : null,
    combateId: raw.combateId ? String(raw.combateId) : null,
    round: Math.max(0, Math.trunc(Number(raw.round) || 0)),
    turnPhase: raw.turnPhase ? String(raw.turnPhase) : null,
    status: isActive ? AIM_STATUS.ACTIVE : status === AIM_STATUS.ACTIVE ? AIM_STATUS.IDLE : status,
    actionsInvested: isActive ? prog.actionsInvested : (status === AIM_STATUS.CONSUMED ? prog.actionsInvested : 0),
    maxActions: prog.maxActions,
    aimDie: isActive ? (raw.generation ? raw.aimDie : prog.aimDie) : null,
    dieSides: isActive ? (raw.generation ? Number(raw.dieSides) : prog.dieSides) : 0,
    hasScope: hasScope,
    elevatedPosition: elevatedPosition,
    elevationBonus: isActive ? prog.elevationBonus : 0,
    atMax: isActive ? prog.atMax : false,
    nextActionCost: isActive ? prog.nextActionCost : AIM_ACTION_COST_PER_STEP,
    nextAimDie: isActive ? prog.nextAimDie : (hasScope ? "d6" : "d4"),
    weaponId: raw.weaponId ? String(raw.weaponId) : null,
    weaponName: raw.weaponName ? String(raw.weaponName) : null,
    weaponCategory: weaponCategory,
    targetTokenId: raw.targetTokenId ? String(raw.targetTokenId) : null,
    lastOpId: raw.lastOpId ? String(raw.lastOpId) : null,
    consumedByOpId: raw.consumedByOpId ? String(raw.consumedByOpId) : null,
    consumedRollMeta: raw.consumedRollMeta && typeof raw.consumedRollMeta === "object" ? raw.consumedRollMeta : null,
    generation: raw.generation || null,
    persistAcrossTurns: raw.persistAcrossTurns === true,
    interruptionReason: raw.interruptionReason ? String(raw.interruptionReason) : null,
    interruptedAt: raw.interruptedAt ? String(raw.interruptedAt) : null,
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : null
  };
}

/**
 * Avalia elegibilidade completa do comando de Mirar (COM-13) na barra contextual e controlador.
 *
 * @param {Object} params
 * @returns {Object}
 */
export function evaluateAimActionEligibility(params) {
  params = params || {};
  var combat = params.combatState || null;
  var selectedItem = params.selectedItem || null;
  var canOperate = params.canOperateCombatant === true;
  var busy = params.busy === true;

  var summary =
    params.summary ||
    summarizeCombatantActionEconomy(combat, selectedItem, {
      opportunities: params.opportunities,
      requests: params.requests
    });

  var actionState =
    (selectedItem && (selectedItem.actionState || selectedItem.action_state)) || null;
  var rawAim = actionState && actionState.aimState ? actionState.aimState : null;
  var currentAim = normalizeCombatantAimState(rawAim);
  var isAimActive = currentAim.status === AIM_STATUS.ACTIVE && currentAim.actionsInvested >= 1;

  var requestedCategory = isAimActive
    ? currentAim.weaponCategory
    : normalizeAimWeaponCategory(params.weaponCategory || "arma_curta");
  var requestedHasScope = isAimActive
    ? currentAim.hasScope
    : (params.hasScope === true && requestedCategory === "arma_longa");
  var requestedElevated = isAimActive
    ? currentAim.elevatedPosition
    : (params.elevatedPosition === true && requestedCategory === "arma_longa");

  var currentActions = isAimActive ? currentAim.actionsInvested : 0;
  var currentProg = computeAimProgression(currentActions, {
    weaponCategory: requestedCategory,
    hasScope: requestedHasScope,
    elevatedPosition: requestedElevated
  });
  if (isAimActive && currentAim.generation) {
    currentProg.aimDie = currentAim.aimDie;
    currentProg.dieSides = currentAim.dieSides;
  }
  var nextProg = currentProg.valid && !currentProg.atMax
    ? computeAimProgression(currentActions + 1, {
        weaponCategory: requestedCategory,
        hasScope: requestedHasScope,
        elevatedPosition: requestedElevated
      })
    : null;

  var blockedReason = null;
  if (!combat || !combat.ativo) {
    blockedReason = "Combate inativo.";
  } else if (!selectedItem) {
    blockedReason = "Selecione um combatente.";
  } else if (!canOperate) {
    blockedReason = "Sem permissão para operar a mira deste combatente.";
  } else if (summary.turnPhase === "post_turn") {
    blockedReason = "Turno encerrado: Mirar é ação ordinária e exige turno ativo.";
  } else if (summary.turnPhase === "pre_turn") {
    blockedReason = "Aguarde sua vez: Mirar exige turno ativo.";
  } else if (summary.turnPhase === "round_ended") {
    blockedReason = "Rodada encerrada.";
  } else if (!summary.budgetDefined || summary.availableActions === null) {
    blockedReason = (summary.blockReasons && summary.blockReasons[0]) || "Orçamento de ações indefinido.";
  } else if (!isRangedWeaponEligibleForAim(requestedCategory)) {
    blockedReason = "Mirar aplica-se apenas a ataques à distância (Arma Curta ou Arma Longa).";
  } else if (
    isAimActive &&
    params.weaponCategory &&
    normalizeAimWeaponCategory(params.weaponCategory) !== currentAim.weaponCategory
  ) {
    blockedReason = "Mira ativa vinculada a outra categoria de arma; encerre a mira atual para trocar.";
  } else if (currentProg.atMax) {
    blockedReason = "Limite máximo de mira atingido (1d12 · " + currentProg.maxActions + "/" + currentProg.maxActions + " ações).";
  } else if (summary.availableActions < AIM_ACTION_COST_PER_STEP) {
    blockedReason = "Saldo de ações insuficiente (disponível: " + summary.availableActions + ", custo: 1 ação).";
  }

  return {
    canInvest: !busy && blockedReason === null,
    blockedReason: blockedReason,
    canClear: !busy && canOperate && isAimActive && !!(combat && combat.ativo),
    canConsume: !busy && canOperate && isAimActive && !!(combat && combat.ativo),
    cost: currentProg.atMax ? 0 : AIM_ACTION_COST_PER_STEP,
    availableActions: summary.availableActions,
    turnPhase: summary.turnPhase,
    currentState: currentAim,
    isAimActive: isAimActive,
    currentProgression: currentProg,
    nextProgression: nextProg,
    effectiveWeaponCategory: requestedCategory,
    effectiveHasScope: requestedHasScope,
    effectiveElevatedPosition: requestedElevated
  };
}

/**
 * Rola o dado de mira (NUNCA explode; apenas o Dado de Perícia explode no Oeste Sombrio 2.0).
 * Aplica +2 fixo se arma longa em posição elevada.
 *
 * @param {Object|null} aimState
 * @param {() => number} [rng]
 * @returns {{ applied: boolean, aimDie: string|null, dieSides: number, rolledValue: number, elevationBonus: number, totalBonus: number, exploded: false, breakdown: string }}
 */
export function rollAimBonusDie(aimState, rng) {
  var norm = normalizeCombatantAimState(aimState);
  if (norm.status !== AIM_STATUS.ACTIVE || !norm.aimDie || norm.dieSides <= 0) {
    return {
      applied: false,
      aimDie: null,
      dieSides: 0,
      rolledValue: 0,
      elevationBonus: 0,
      totalBonus: 0,
      exploded: false,
      breakdown: ""
    };
  }
  var randomFn = typeof rng === "function" ? rng : Math.random;
  var r = Number(randomFn());
  if (!Number.isFinite(r) || r < 0) r = 0;
  if (r >= 1) r = 0.999999999;
  var rolled = Math.floor(r * norm.dieSides) + 1;
  if (rolled < 1) rolled = 1;
  if (rolled > norm.dieSides) rolled = norm.dieSides;

  var elevBonus = norm.elevationBonus || 0;
  var totalBonus = rolled + elevBonus;
  var label = "1" + norm.aimDie + "(" + rolled + ")" + (elevBonus > 0 ? " +" + elevBonus + " elevado" : "");

  return {
    applied: true,
    aimDie: norm.aimDie,
    dieSides: norm.dieSides,
    rolledValue: rolled,
    elevationBonus: elevBonus,
    totalBonus: totalBonus,
    exploded: false,
    breakdown: label
  };
}

/**
 * Aplica o bônus da mira ativa a um ataque à distância pertinente (sem conceder ações extras).
 *
 * @param {{ baseTotal: number, weaponCategory: string }} attackInput
 * @param {Object|null} aimState
 * @param {{ rng?: () => number }} [options]
 * @returns {{ applied: boolean, errorCode: string|null, aimRoll: Object|null, finalTotal: number, consumedAimState: Object|null }}
 */
export function applyAimBonusToRangedAttack(attackInput, aimState, options) {
  attackInput = attackInput || {};
  options = options || {};
  var baseTotal = Number(attackInput.baseTotal) || 0;
  var norm = normalizeCombatantAimState(aimState);
  var atkCat = normalizeAimWeaponCategory(attackInput.weaponCategory);

  if (norm.status !== AIM_STATUS.ACTIVE || norm.actionsInvested < 1 || !norm.aimDie) {
    return {
      applied: false,
      errorCode: "NO_ACTIVE_AIM",
      aimRoll: null,
      finalTotal: baseTotal,
      consumedAimState: null
    };
  }
  if (!isRangedWeaponEligibleForAim(atkCat)) {
    return {
      applied: false,
      errorCode: "AIM_REQUIRES_RANGED_ATTACK",
      aimRoll: null,
      finalTotal: baseTotal,
      consumedAimState: null
    };
  }
  if (
    norm.weaponCategory === "arma_longa" &&
    (norm.hasScope || norm.elevatedPosition) &&
    atkCat !== "arma_longa"
  ) {
    return {
      applied: false,
      errorCode: "AIM_LONG_GUN_BONUS_REQUIRES_LONG_GUN",
      aimRoll: null,
      finalTotal: baseTotal,
      consumedAimState: null
    };
  }

  var aimRoll = rollAimBonusDie(norm, options.rng);
  var consumedState = Object.assign({}, norm, {
    status: AIM_STATUS.CONSUMED,
    aimDie: null,
    dieSides: 0,
    elevationBonus: 0,
    consumedRollMeta: {
      aimDie: aimRoll.aimDie,
      rolledValue: aimRoll.rolledValue,
      elevationBonus: aimRoll.elevationBonus,
      totalBonus: aimRoll.totalBonus,
      exploded: false,
      weaponCategory: atkCat,
      breakdown: aimRoll.breakdown
    }
  });

  return {
    applied: true,
    errorCode: null,
    aimRoll: aimRoll,
    finalTotal: baseTotal + aimRoll.totalBonus,
    consumedAimState: consumedState
  };
}
