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
 * Detecta equipamentos de luneta na ficha/inventário de forma pura.
 *
 * Divergência documentada entre fontes oficiais:
 *  - regras_combate.json / Livreto p. 5: "Com uma luneta acoplada a uma arma longa, o valor inicial começa em 1d6."
 *  - equipamentos_comuns.json: distingue "Luneta" ($7, 1d4) de "Luneta Aprimorada" ($80, acoplável a arma longa, 1d6 -> d12).
 *
 * Política segura (sem improvisar):
 *  - "Luneta Aprimorada" ou item/arma com flag explícita `scopeAttached`/`lunetaAcoplada` ativa `hasAttachedScope = true`.
 *  - "Luneta" comum sem "aprimorada" marca `hasBasicScopeOnly = true` (não força d6 silenciosamente, mas informa a opção).
 *
 * @param {Object|null} sheetData
 * @param {{ weaponItem?: Object|null }} [options]
 * @returns {{ hasAttachedScope: boolean, hasBasicScopeOnly: boolean, detectedItemName: string|null, ruleNote: string|null }}
 */
export function detectScopeEquipmentForLongGun(sheetData, options) {
  options = options || {};
  var weaponItem = options.weaponItem || null;

  if (weaponItem && (weaponItem.scopeAttached === true || weaponItem.lunetaAcoplada === true)) {
    return {
      hasAttachedScope: true,
      hasBasicScopeOnly: false,
      detectedItemName: String(weaponItem.scopeName || weaponItem.name || "Luneta acoplada"),
      ruleNote: "Luneta acoplada à arma longa: progressão inicia em 1d6 (máx. 1d12 em 4 ações)."
    };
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
    if (!nameNorm) continue;
    if (nameNorm.indexOf("periscopio") >= 0) continue;

    if (
      it.scopeAttached === true ||
      it.lunetaAcoplada === true ||
      (nameNorm.indexOf("luneta") >= 0 && nameNorm.indexOf("aprimorad") >= 0)
    ) {
      return {
        hasAttachedScope: true,
        hasBasicScopeOnly: false,
        detectedItemName: String(it.name || it.nome || "Luneta Aprimorada"),
        ruleNote: "Luneta Aprimorada detectada: com arma longa, mira inicia em 1d6 (máx. 1d12 em 4 ações)."
      };
    }
    if (nameNorm.indexOf("luneta") >= 0 && !basicScopeName) {
      basicScopeName = String(it.name || it.nome || "Luneta");
    }
  }

  var equipText = sheetData && typeof sheetData.equipamentos === "string" ? sheetData.equipamentos : "";
  if (equipText) {
    var eqNorm = normalizeTextSimple(equipText);
    if (eqNorm.indexOf("luneta aprimorad") >= 0) {
      return {
        hasAttachedScope: true,
        hasBasicScopeOnly: false,
        detectedItemName: "Luneta Aprimorada",
        ruleNote: "Luneta Aprimorada detectada no campo de equipamentos: com arma longa, mira inicia em 1d6."
      };
    }
    if (!basicScopeName && /\bluneta\b/.test(eqNorm) && eqNorm.indexOf("periscopio") < 0) {
      basicScopeName = "Luneta";
    }
  }

  if (basicScopeName) {
    return {
      hasAttachedScope: false,
      hasBasicScopeOnly: true,
      detectedItemName: basicScopeName,
      ruleNote:
        "Luneta simples detectada: no catálogo de equipamentos inicia em 1d4 (Luneta Aprimorada inicia em 1d6); ative 'Luneta acoplada' manualmente se a mesa aplicar a regra simplificada para lunetas em arma longa."
    };
  }

  return {
    hasAttachedScope: false,
    hasBasicScopeOnly: false,
    detectedItemName: null,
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
    aimDie: isActive ? prog.aimDie : null,
    dieSides: isActive ? prog.dieSides : 0,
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
    // Campos preparados para futura COM-14 (não ativados em COM-13)
    persistAcrossTurns: false,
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
