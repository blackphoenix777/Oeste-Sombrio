import { skillDice } from "./rules/skill-progression.js";
import { sameCreation, sheetOrigin, openPlayerOrigin, confirmedInsert, sameJson, sheetConflict, changedFields, mergeSheet, confirmedSheet, latestSheet, writeSheet, sheetColumns } from "./sheetRevision.js";
import { projectFatigueTransition, cumulativeSheetPenalty, distributeEffective6B } from "./rules/fatigueRules.js";
import { eligibleDamageIndices, validateDamageChoice, changeSheetWound, consumedSheetIndices } from "./rules/vitalityRules.js";
/**
 * Tela de Mesa dividida entre Mestre e Jogador (#mesa-screen),
 * Bestiário Oficial (dist/data/bestiario/), NPCs Customizados (public.fichas com mesa_id = NULL),
 * Cards em Cena persistentes (public.mesas.cena_ativa + localStorage oesteSombrioMesaScene_<mesa_id>),
 * Compilado de Magias somente leitura e Modal de Resumo de Regras (#regras-modal).
 */
import { OS } from "./app.js";
import { observeSave, sheetKey } from "./updateSafety.js";
import { previewMeleeSelection, supportsMeleeEffort, usesMeleeSelection, rollMeleeEffort } from "./rules/effortRules.js";
import { snapshotPreview, consumeInstanceSelection, isPlayerCharacterSheet } from "./meleeEffort.js";
import { computeTurnActionBudget, resolveIndividual6BInitiative, resolveCombatantInitiativeMode, computeCascadeInitiatives, extractMonsterFixedActions, inspectCombatConditionsForActions, evaluateSheetOverloadForActions, CANONICAL_ACTION_COSTS, ALLOWED_REACTION_ACTION_TYPES, resolveCanonicalActionCost, createCombatantActionState, computeAvailableActionsFromState, hasPendingActionReservations, applyActionControllerOperation, GRID_SQUARE_METERS, DEFAULT_MELEE_REACH_METERS, CONTEXTUAL_ACTION_CATALOG, getContextualActionSpec, deriveCombatantTurnPhase, getTurnPhaseLabel, summarizeCombatantActionEconomy, computeGridDistanceBetweenTokens, inspectPassiveSkillForReaction, evaluateContextualOpportunity, evaluateContextualBarCommands, AIM_PROGRESSION_DICE, AIM_MIN_ACTIONS, AIM_MAX_ACTIONS_STANDARD, AIM_MAX_ACTIONS_SCOPED_LONG_GUN, AIM_ELEVATED_LONG_GUN_BONUS, AIM_ACTION_COST_PER_STEP, AIM_ELIGIBLE_WEAPON_CATEGORIES, AIM_STATUS, normalizeAimWeaponCategory, isRangedWeaponEligibleForAim, classifyWeaponForAim, isEnhancedScopeItem, getScopeBindingSummaryForSheet, getEquippedRangedWeaponsForAim, detectScopeEquipmentForLongGun, getAimMaxActions, computeAimProgression, normalizeCombatantAimState, evaluateAimActionEligibility, rollAimBonusDie, applyAimBonusToRangedAttack, applyFatigueCascadeToInstanceRoll, createOwn6BInstanceStateContract, validateAndProjectOwn6BInstanceCommand, extractOwn6BTemplate, entityHasExplicitOwn6B } from "./rules/index.js";

var BESTIARIO_INDEX_URL = "data/bestiario/bestiario-index.json";
var SCENE_LS_PREFIX = "oesteSombrioMesaScene_";
var CUSTOM_NPCS_LS_PREFIX = "oesteSombrioCustomNpcs_";
var GM_POPUPS_LS_PREFIX = "darkwest_gm_popups_";
var SCENE_SAVE_DEBOUNCE_MS = 1200;

OS.bestiaryCatalog = {
  loaded: false,
  loading: null,
  official: [],
  byId: {},
  custom: []
};

OS.activeMesaChannel = null;

OS.activeMesaState = {
  mesaId: null,
  mesa: null,
  membro: null,
  currentUserId: null,
  isMestre: false,
  activeSidebarTab: "chat", // "chat" | "fichas"
  mapaUrl: "",
  gridCols: 24,
  npcsMesa: [],
  mesaTokens: [],
  selectedMapToken: null,
  tokenDeletePending: false,
  sceneCreatures: [],
  gmPopups: [],
  gmPopupsHubExpanded: false,
  sceneUpdatedAt: null,
  sceneSaveTimer: null,
  isDraggingLocal: false,
  draggingTokenId: null,
  pendingLocalTokenUpdates: {},
  realtimeStatus: "idle",
  _hasSubscribedOnce: false,
  _needsResyncOnSubscribe: false,
  _isFlushingSceneRemote: false,
  gmEditingSheet: null, // { mode: "custom" | "mesa-npc" | "scene" | "player-readonly", customId, mesaNpcId, instanceId, title }
  playerFichaId: null,
  playerSheets: [],
  feedEvents: [],
  instance6BStates: {},
  instance6BSelected: {},
  instance6BFeedback: {},
  instance6BBusy: {}
};

var mesaRealtimeGeneration=0;
var mesaNavigationGeneration=0;
var mesaReadInFlight=false;
var mesaReadQueued=null;
function mesaSessionKey() {
  const s=OS.activeMesaState;
  return s?.mesaId && s.currentUserId ? JSON.stringify([s.mesaId,s.currentUserId,!!s.isMestre,mesaNavigationGeneration]) : "";
}
OS.mesaSessionKey = mesaSessionKey;
// O mesmo objeto de estado é reutilizado em outras visitas, inclusive à mesma mesa.
let playerWrites;
function writesForVisit() {
  const key=mesaSessionKey();
  if (playerWrites?.key!==key) playerWrites={key,pending:0,revision:0,failed:false};
  return playerWrites;
}
function renderSheetSnapshot(render) {
  const previous=OS.applyingMesaSnapshot;
  OS.applyingMesaSnapshot=true;
  try { return render(); } finally { OS.applyingMesaSnapshot=previous; }
}
var mesaRealtimeReconnectTimer = null;
var mesaRealtimeReconnectAttempts = 0;

// Compatibilidade com a API de combate: um único cache, sem duplicar arrays.
Object.defineProperty(OS.activeMesaState, "tokens", {
  get: function () { return this.mesaTokens; },
  set: function (value) { this.mesaTokens = value; }
});

OS.normalizeMesaInitiative = function (value) {
  var text = String(value == null ? "" : value).trim();
  if (!/^[+-]?[0-9]+([.][0-9]+)?$/.test(text)) return 0;
  var n = Number(text);
  return Number.isFinite(n) ? Math.max(-2147483648, Math.min(2147483647, Math.trunc(n))) : 0;
};

OS.getMesaCombatantsIniciative = function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return [];
  return (st.mesaTokens || []).filter(function (t) {
    return t && (!t.mesa_id || String(t.mesa_id) === String(st.mesaId)) &&
      (st.isMestre || t.visible_to_players === true || t.is_own === true ||
        (st.currentUserId && t.owner_user_id === st.currentUserId));
  }).map(function (t) {
    return { tokenId: t.id, ownerRef: t.owner_ref, ownerType: t.owner_type,
      name: String(t.display_name || ""), imageUrl: t.image_url || null,
      iniciativa: OS.normalizeMesaInitiative(t.iniciativa), visibleToPlayers: t.visible_to_players === true,
      isOwner: t.is_own === true || !!(st.currentUserId && t.owner_user_id === st.currentUserId) };
  }).sort(function (a, b) {
    return b.iniciativa - a.iniciativa || a.name.localeCompare(b.name) ||
      String(a.tokenId).localeCompare(String(b.tokenId));
  });
};

OS.dispatchMesaCombatantsChange = function () {
  var st = OS.activeMesaState;
  var detail = { mesaId: st && st.mesaId, combatants: OS.getMesaCombatantsIniciative() };
  var signature = JSON.stringify(detail);
  if (st && st._combatantsSignature === signature) return;
  if (st) st._combatantsSignature = signature;
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent("mesa-combatants-change", { detail: detail }));
  }
};

// Serializa por instância para que edições rápidas não invertam os UPDATEs.
var sceneInitiativeWrites = new Map();
OS.syncSceneTokenInitiative = function (instance) {
  var st = OS.activeMesaState;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!st || !st.isMestre || !st.mesaId || !instance || !client) return Promise.resolve(false);
  var mesaId = st.mesaId, instanceId = instance.instanceId;
  var iniciativa = OS.normalizeMesaInitiative(instance.data && instance.data.iniciativa);
  var key = mesaId + ":" + instanceId;
  var cached = OS.getSceneToken(instanceId);
  if (!sceneInitiativeWrites.has(key) && cached && OS.normalizeMesaInitiative(cached.iniciativa) === iniciativa) {
    return Promise.resolve(true);
  }
  var write = (sceneInitiativeWrites.get(key) || Promise.resolve()).then(async function () {
    var res = await client.from("mesa_tokens").update({ iniciativa: iniciativa, updated_at: new Date().toISOString() })
      .eq("mesa_id", mesaId).eq("owner_type", "creature").eq("owner_ref", instanceId);
    if (res && res.error) throw res.error;
    // O save de cena também sincroniza no servidor, inclusive se esta chamada falhar.
    if (st.mesaId === mesaId) {
      var token = OS.getSceneToken(instanceId);
      if (token) token.iniciativa = iniciativa;
      if (st.combateAtivo && st.combateAtivo.ativo && OS.recordNextRoundInitiative) {
        OS.recordNextRoundInitiative(instanceId, iniciativa);
      }
      OS.dispatchMesaCombatantsChange();
    }
    return true;
  }).catch(function (err) {
    console.warn("[syncSceneTokenInitiative] Falha ao sincronizar iniciativa:", err);
    return false;
  });
  sceneInitiativeWrites.set(key, write);
  write.then(function () { if (sceneInitiativeWrites.get(key) === write) sceneInitiativeWrites.delete(key); });
  return write;
};

var bestiarioModalState = {
  activeTab: "oficial", // "oficial" | "custom"
  searchQuery: "",
  selectedKey: null
};

var RULES_TABS_DEF = [
  { key: "sistema_de_testes", label: "Sistema de Testes", file: "sistema_de_testes.json" },
  { key: "regras_combate", label: "Regras de Combate", file: "regras_combate.json" },
  { key: "fichas_do_destino", label: "Fichas do Destino", file: "fichas_do_destino.json" },
  { key: "itens_e_equipamentos", label: "Itens e Equipamentos", file: "itens_e_equipamentos.json" },
  { key: "tempo_livre", label: "Tempo Livre", file: "tempo_livre.json" },
  { key: "veteranos", label: "Veteranos", file: "veteranos.json" }
];

var regrasModalState = {
  activeKey: "sistema_de_testes",
  selectedSectionKey: null,
  searchQuery: ""
};

/* ─── Utilitários ─────────────────────────────────────────────── */

function deepClone(obj) {
  if (obj === null || obj === undefined) return obj;
  return JSON.parse(JSON.stringify(obj));
}

function escHtml(str) {
  return String(str === null || str === undefined ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeSearch(str) {
  return String(str === null || str === undefined ? "" : str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function generateUid(prefix) {
  return (
    (prefix || "id") +
    "_" +
    Date.now().toString(36) +
    "_" +
    Math.random().toString(36).slice(2, 8)
  );
}

var UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(val) {
  return UUID_REGEX.test(String(val || "").trim());
}

function generateUuidV4() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    var r = (Math.random() * 16) | 0;
    var v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function ensureValidUuid(raw) {
  var s = String(raw || "").trim();
  if (UUID_REGEX.test(s)) return s.toLowerCase();
  if (!s) return generateUuidV4();
  // Deterministic UUID v4-shaped hash for any legacy non-UUID id
  var h1 = 0x811c9dc5;
  var h2 = 0x01000193;
  var h3 = 0x9e3779b9;
  var h4 = 0x85ebca6b;
  for (var i = 0; i < s.length; i++) {
    var ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch * 131), 0x27d4eb2f) >>> 0;
  }
  var hex =
    ("00000000" + h1.toString(16)).slice(-8) +
    ("00000000" + h2.toString(16)).slice(-8) +
    ("00000000" + h3.toString(16)).slice(-8) +
    ("00000000" + h4.toString(16)).slice(-8);
  return (
    hex.slice(0, 8) +
    "-" +
    hex.slice(8, 12) +
    "-4" +
    hex.slice(13, 16) +
    "-a" +
    hex.slice(17, 20) +
    "-" +
    hex.slice(20, 32)
  );
}

function generateInviteCode() {
  var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var out = "";
  for (var i = 0; i < 6; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

if (typeof OS.parse6BConfigString !== "function") {
  OS.parse6BConfigString = function (str) {
    var raw = String(str || "").trim();
    if (!raw) return {};
    var result = {};
    var regex = /(\d+)\s*(d4|d6|d8|d10|d12)/gi;
    var m;
    while ((m = regex.exec(raw)) !== null) {
      var count = parseInt(m[1], 10);
      var die = m[2].toLowerCase();
      if (!isNaN(count) && count > 0) {
        result[die] = (result[die] || 0) + count;
      }
    }
    return result;
  };
}

if (typeof OS.format6BConfig !== "function") {
  OS.format6BConfig = function (config) {
    var cfg = config && typeof config === "object" ? config : { d6: 6 };
    var keys = Object.keys(cfg).filter(function (k) {
      return (parseInt(String(cfg[k] || 0), 10) || 0) > 0;
    });
    if (!keys.length) return "1d6";
    var order = cfg.d12 >= 6 && keys.length > 1
      ? ["d12", "d4", "d6", "d8", "d10"]
      : ["d4", "d6", "d8", "d10", "d12"];
    keys.sort(function (a, b) {
      return order.indexOf(a) - order.indexOf(b);
    });
    return keys
      .map(function (k) {
        return cfg[k] + k;
      })
      .join(" + ");
  };
}

function isPlayerSheetData(d, options) {
  if (options && options.isPlayer) return true;
  if (!d || typeof d !== "object") return false;
  if (
    d.tipo_ficha === "npc" ||
    d.tipo_ficha === "monstro" ||
    d.isBestiaryCustom === true ||
    d.freeEdit === true
  ) {
    return false;
  }
  return (
    d.tipo_ficha === "jogador" ||
    d.freeEdit === false ||
    (Array.isArray(d.tipo_dados_6b) && d.tipo_dados_6b.length > 0) ||
    (d.fateTokens !== undefined && d.fateTokens !== null) ||
    (d.fatePool !== undefined && d.fatePool !== null) ||
    d.classe !== undefined ||
    d.antecedente !== undefined
  );
}

/**
 * Resolve e sincroniza config-6b (string) e config6B (objeto) de uma criatura,
 * tratando config-6b (string) como fonte de verdade quando presente/válida.
 */
OS.resolveCreature6BInfo = function (data, options) {
  var d =
    data && typeof data === "object" && (data.data || data.dados)
      ? data.data || data.dados
      : data && typeof data === "object"
      ? data
      : {};

  var isExplicitNoOwn6B =
    !isPlayerSheetData(d, options) &&
    (d.hasOwn6B === false ||
      d["has-own-6b"] === false ||
      Boolean(d.own6B && typeof d.own6B === "object" && d.own6B.enabled === false));

  if (isExplicitNoOwn6B) {
    var mutOff = false;
    if (d["config-6b"] !== "" && d["config-6b"] !== undefined) {
      d["config-6b"] = "";
      mutOff = true;
    }
    if (d.config6B && typeof d.config6B === "object" && Object.keys(d.config6B).length > 0) {
      d.config6B = {};
      mutOff = true;
    }
    return {
      hasOwn6B: false,
      cfg: {},
      cfgText: "Sem 6B próprio",
      diceList: [],
      count: 0,
      mutated: mutOff
    };
  }

  var rawStr =
    d["config-6b"] !== undefined && d["config-6b"] !== null
      ? String(d["config-6b"]).trim()
      : "";
  if (
    !rawStr &&
    d.own6B &&
    typeof d.own6B === "object" &&
    d.own6B.enabled === true &&
    d.own6B.formatted
  ) {
    rawStr = String(d.own6B.formatted).trim();
  }
  var parsedFromStr =
    rawStr && typeof OS.parse6BConfigString === "function"
      ? OS.parse6BConfigString(rawStr)
      : {};
  var existingObj =
    d.config6B && typeof d.config6B === "object" ? d.config6B : {};
  if (
    !Object.keys(existingObj).length &&
    d.own6B &&
    typeof d.own6B === "object" &&
    d.own6B.enabled === true &&
    d.own6B.counts &&
    typeof d.own6B.counts === "object"
  ) {
    var compactFromOwn = {};
    ["d4", "d6", "d8", "d10", "d12"].forEach(function (dk) {
      var q = parseInt(String(d.own6B.counts[dk] || 0), 10) || 0;
      if (q > 0) compactFromOwn[dk] = q;
    });
    if (Object.keys(compactFromOwn).length > 0) {
      existingObj = compactFromOwn;
    }
  }

  var cfg = null;
  var mutated = false;

  if (Object.keys(parsedFromStr).length > 0) {
    cfg = deepClone(parsedFromStr);
    if (JSON.stringify(existingObj) !== JSON.stringify(cfg)) {
      d.config6B = deepClone(cfg);
      mutated = true;
    }
  } else if (Object.keys(existingObj).length > 0) {
    cfg = deepClone(existingObj);
    var formatted =
      typeof OS.format6BConfig === "function"
        ? OS.format6BConfig(cfg)
        : "1d6";
    if (!rawStr) {
      d["config-6b"] = formatted;
      mutated = true;
    }
  } else {
    var cfgFromArray = {};
    if (Array.isArray(d.tipo_dados_6b) && d.tipo_dados_6b.length > 0) {
      d.tipo_dados_6b.forEach(function (die) {
        var k = String(die || "").trim().toLowerCase();
        if (/^d(?:4|6|8|10|12)$/.test(k)) {
          cfgFromArray[k] = (cfgFromArray[k] || 0) + 1;
        }
      });
    }
    if (Object.keys(cfgFromArray).length > 0) {
      cfg = cfgFromArray;
    } else if (isPlayerSheetData(d, options)) {
      var nivelNum = parseInt(String(d.nivel || 1), 10) || 1;
      cfg =
        typeof OS.calculate6BConfig === "function"
          ? deepClone(OS.calculate6BConfig(nivelNum))
          : { d6: 6 };
    } else {
      cfg = { d6: 1 };
    }
    d.config6B = deepClone(cfg);
    var defaultFmt =
      typeof OS.format6BConfig === "function"
        ? OS.format6BConfig(cfg)
        : isPlayerSheetData(d, options)
        ? "6d6"
        : "1d6";
    if (!rawStr) {
      d["config-6b"] = defaultFmt;
    }
    mutated = true;
  }

  var diceList = [];
  ["d4", "d6", "d8", "d10", "d12"].forEach(function (die) {
    var qty = parseInt(String(cfg[die] || 0), 10) || 0;
    for (var i = 0; i < qty; i++) {
      diceList.push(die);
    }
  });
  if (!diceList.length) {
    diceList.push("d6");
  }
  if (diceList.length > 15) {
    diceList = diceList.slice(0, 15);
  }

  var cfgText =
    d["config-6b"] ||
    (typeof OS.format6BConfig === "function"
      ? OS.format6BConfig(cfg)
      : "1d6");

  var explicitHasOwn =
    d.hasOwn6B === true ||
    d["has-own-6b"] === true ||
    Boolean(d.own6B && typeof d.own6B === "object" && d.own6B.enabled === true);

  return {
    hasOwn6B: explicitHasOwn ? true : null,
    cfg: cfg,
    cfgText: cfgText,
    diceList: diceList,
    count: diceList.length,
    mutated: mutated
  };
};

/**
 * Sanitiza câmaras excedentes (ci >= N, onde N vem de config6B) e garante sincronia
 * entre config-6b e config6B para qualquer criatura/NPC em modo freeEdit.
 */
OS.sanitizeCreature6BData = function (data, options) {
  if (!data || typeof data !== "object") {
    var fallbackPlayer = !!(options && options.isPlayer);
    var fallbackCount = fallbackPlayer ? 6 : 1;
    return {
      cfg: { d6: fallbackCount },
      cfgText: fallbackCount + "d6",
      diceList: Array.from({ length: fallbackCount }, function () {
        return "d6";
      }),
      count: fallbackCount,
      mutated: false
    };
  }
  var info = OS.resolveCreature6BInfo(data, options);
  var n = info.count;
  var mutated = !!info.mutated;

  // Inclui câmaras de configurações anteriores maiores que seis.
  var storedCount = Math.max(6, (data.originalChambers || []).length);
  Object.keys(data).forEach(function (key) {
    var match = /^chamber-(\d+)(?:-mark)?$/.exec(key);
    if (match) storedCount = Math.max(storedCount, Number(match[1]) + 1);
  });
  for (var ci = n; ci < storedCount; ci++) {
    var chKey = "chamber-" + ci;
    if (data[chKey] !== undefined && String(data[chKey]) !== "0") {
      data[chKey] = "0";
      mutated = true;
    } else if (data[chKey] === undefined) {
      data[chKey] = "0";
    }
    var markKey = chKey + "-mark";
    if (data[markKey]) {
      data[markKey] = false;
      mutated = true;
    }
    if (
      Array.isArray(data.originalChambers) &&
      ci < data.originalChambers.length &&
      String(data.originalChambers[ci]) !== "0"
    ) {
      data.originalChambers[ci] = "0";
      mutated = true;
    }
  }

  if (Array.isArray(data.usedChambers)) {
    var filteredUsed = data.usedChambers.filter(function (idx) {
      var num = parseInt(String(idx), 10);
      return !isNaN(num) && num >= 0 && num < n;
    });
    if (filteredUsed.length !== data.usedChambers.length) {
      data.usedChambers = filteredUsed;
      mutated = true;
    }
  } else {
    data.usedChambers = [];
  }

  if (Array.isArray(data.markedChambers)) {
    var filteredMarked = data.markedChambers.filter(function (idx) {
      var num = parseInt(String(idx), 10);
      return !isNaN(num) && num >= 0 && num < n;
    });
    if (filteredMarked.length !== data.markedChambers.length) {
      data.markedChambers = filteredMarked;
      mutated = true;
    }
  }

  if (n > 0 && Array.isArray(data.damagedChambers)) {
    var wounds = data.damagedChambers.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < n; });
    if (wounds.length !== data.damagedChambers.length) { data.damagedChambers = wounds; mutated = true; }
  }
  info.mutated = mutated;
  return info;
};

/**
 * Retorna informações normalizadas de exibição e rolagem do tambor 6B para
 * criaturas, NPCs e jogadores (usado em Em Cena, popups e barras de token).
 */
OS.getCreature6BDisplayInfo = function (targetOrData, options) {
  var d =
    targetOrData && typeof targetOrData === "object" && (targetOrData.data || targetOrData.dados)
      ? targetOrData.data || targetOrData.dados
      : targetOrData && typeof targetOrData === "object"
      ? targetOrData
      : {};
  var info = OS.sanitizeCreature6BData(d, options);
  var count = info.count;
  var usedChambers = Array.isArray(d.usedChambers) ? d.usedChambers : [];
  var markedChambers = Array.isArray(d.markedChambers) ? d.markedChambers : [];
  var damagedChambers = OS.getRealDamagedChambers
    ? OS.getRealDamagedChambers(d, count)
    : Array.isArray(d.damagedChambers)
    ? d.damagedChambers.filter(function (i) {
        return Number.isInteger(i) && i >= 0 && i < count;
      })
    : [];

  var chambers = [];
  var availableValues = [];
  for (var ci = 0; ci < count; ci++) {
    var rawVal = d["chamber-" + ci];
    var cVal =
      rawVal !== undefined && rawVal !== null && String(rawVal) !== ""
        ? String(rawVal)
        : "0";
    var isUsed = usedChambers.indexOf(ci) >= 0;
    var isDamaged = damagedChambers.indexOf(ci) >= 0;
    if (!isUsed && !isDamaged && cVal !== "0") {
      availableValues.push(cVal);
    }
    chambers.push({
      index: ci,
      value: cVal,
      die: info.diceList[ci] || "d6",
      isUsed: isUsed,
      isDamaged: isDamaged
    });
  }

  var intactCount = Math.max(0, count - damagedChambers.length);
  var vidaText = intactCount + "/" + count;

  return {
    cfg: info.cfg,
    cfgText: info.cfgText,
    diceList: info.diceList,
    count: count,
    chamberCount: count,
    mutated: info.mutated,
    usedChambers: usedChambers,
    markedChambers: markedChambers,
    damagedChambers: damagedChambers,
    intactCount: intactCount,
    vidaText: vidaText,
    healthText: vidaText,
    chambers: chambers,
    availableValues: availableValues,
    compactSummary: availableValues.length ? availableValues.join(",") : info.cfgText
  };
};

/**
 * Resolve o tipo de combatente (CombatantKind) e a modalidade operacional
 * (OperationalMode: "creature_mode" | "full_sheet" | null) sem alterar a natureza
 * da ficha e sem usar owner_type === "creature" como único critério.
 */
OS.resolveCombatantOperationalInfo = function (targetOrData, context) {
  context = context || {};
  var rawObj = targetOrData && typeof targetOrData === "object" ? targetOrData : {};
  var st = OS.activeMesaState;

  // Se for um token de mesa_tokens, resolve metadados/entidade associada quando disponível
  if (rawObj.owner_type && rawObj.owner_ref !== undefined && !rawObj.data && !rawObj.dados) {
    var tokOwnerType = rawObj.owner_type;
    if (tokOwnerType === "player") {
      var pRow =
        (st && Array.isArray(st.playerSheets)
          ? st.playerSheets.find(function (r) {
              return r && String(r.id) === String(rawObj.owner_ref);
            })
          : null) || null;
      return OS.resolveCombatantOperationalInfo(
        pRow || { dados: { tipo_ficha: "jogador", freeEdit: false } },
        Object.assign({}, context, { ownerType: "player", isPlayer: true })
      );
    }
    var sceneInst =
      st && Array.isArray(st.sceneCreatures)
        ? st.sceneCreatures.find(function (c) {
            return c && String(c.instanceId) === String(rawObj.owner_ref);
          })
        : null;
    if (sceneInst) {
      return OS.resolveCombatantOperationalInfo(
        sceneInst,
        Object.assign({}, context, { ownerType: "creature" })
      );
    }
  }

  var d =
    rawObj.data && typeof rawObj.data === "object"
      ? rawObj.data
      : rawObj.dados && typeof rawObj.dados === "object"
      ? rawObj.dados
      : rawObj;

  var sourceType = context.sourceType || rawObj.sourceType || null;
  var sourceId = context.sourceId || rawObj.sourceId || rawObj.id || null;
  var sourceCategory = context.sourceCategory || rawObj.sourceCategory || rawObj.category || null;
  if (!sourceCategory && sourceId && OS.bestiaryCatalog && OS.bestiaryCatalog.byId) {
    var catEntry = OS.bestiaryCatalog.byId[sourceId];
    if (catEntry) {
      sourceCategory = catEntry.category || null;
      if (!sourceType) sourceType = catEntry.sourceType || "oficial";
    }
  }

  var ownerType = context.ownerType || rawObj.ownerType || null;
  var isExplicitPlayer = !!(
    context.isPlayer ||
    ownerType === "player" ||
    d.tipo_ficha === "jogador" ||
    (d.freeEdit === false &&
      !d.isBestiaryCustom &&
      d.tipo_ficha !== "npc" &&
      d.tipo_ficha !== "monstro" &&
      sourceType !== "oficial" &&
      sourceType !== "custom" &&
      sourceType !== "mesa_npc")
  );

  if (isExplicitPlayer) {
    return {
      kind: "player",
      operationalMode: "full_sheet",
      effectiveMode: "full_sheet",
      rawChoice: null,
      isExplicit: true,
      isLegacyUnset: false,
      isOfficialMonster: false,
      isVeterano: !!(d.isVeterano === true || d["is-veterano"] === true),
      statusLabel: "Ficha Completa"
    };
  }

  var isVeterano = !!(d.isVeterano === true || d["is-veterano"] === true);
  var catLower = String(sourceCategory || "").trim().toLowerCase();
  var tipoLower = String(d.tipo_ficha || context.classe || rawObj.classe || "").trim().toLowerCase();
  var isOfficialMonster = !!(
    sourceType === "oficial" &&
    catLower !== "npc" &&
    tipoLower !== "npc" &&
    !d.isBestiaryCustom
  );
  var isExplicitMonster = !!(
    isOfficialMonster ||
    tipoLower === "monstro" ||
    (catLower === "monstro" && sourceType !== "custom")
  );

  var kind = "npc_human";
  if (isVeterano && (catLower === "npc" || tipoLower === "npc" || !isExplicitMonster)) {
    kind = "npc_veteran";
  } else if (isExplicitMonster) {
    kind = "bestiary_monster";
  }

  var rawChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(rawObj)
    : d.operationalMode === "creature_mode" || d.isCriatura === true || d["is-criatura"] === true
    ? true
    : d.operationalMode === "full_sheet" || d.isCriatura === false || d["is-criatura"] === false
    ? false
    : null;

  if (rawChoice === true) {
    return {
      kind: kind,
      operationalMode: "creature_mode",
      effectiveMode: "creature_mode",
      rawChoice: true,
      isExplicit: true,
      isLegacyUnset: false,
      isOfficialMonster: isOfficialMonster,
      isVeterano: isVeterano,
      statusLabel: "Modo Criatura"
    };
  }
  if (rawChoice === false) {
    return {
      kind: kind,
      operationalMode: "full_sheet",
      effectiveMode: "full_sheet",
      rawChoice: false,
      isExplicit: true,
      isLegacyUnset: false,
      isOfficialMonster: false,
      isVeterano: isVeterano,
      statusLabel: "Ficha Completa"
    };
  }

  if (isOfficialMonster) {
    return {
      kind: "bestiary_monster",
      operationalMode: "creature_mode",
      effectiveMode: "creature_mode",
      rawChoice: null,
      isExplicit: true,
      isLegacyUnset: false,
      isOfficialMonster: true,
      isVeterano: isVeterano,
      statusLabel: "Modo Criatura (Bestiário)"
    };
  }

  return {
    kind: kind,
    operationalMode: null,
    effectiveMode: "full_sheet",
    rawChoice: null,
    isExplicit: false,
    isLegacyUnset: true,
    isOfficialMonster: false,
    isVeterano: isVeterano,
    statusLabel: "Modo não definido"
  };
};

/**
 * Normaliza campos legados de NPC/criatura apenas em leitura (sem mutar o objeto de entrada).
 */
OS.normalizeLegacyNpcDataReadOnly = function (targetOrData, context) {
  var rawObj = targetOrData && typeof targetOrData === "object" ? targetOrData : {};
  var rawData =
    rawObj.data && typeof rawObj.data === "object"
      ? rawObj.data
      : rawObj.dados && typeof rawObj.dados === "object"
      ? rawObj.dados
      : rawObj;
  var copyData = deepClone(rawData || {});
  var opInfo = OS.resolveCombatantOperationalInfo(rawObj, context);
  var sixBInfo = OS.getCreature6BDisplayInfo(copyData, {
    isPlayer: opInfo.kind === "player"
  });
  var hasExplicitTipo =
    Object.prototype.hasOwnProperty.call(rawData, "tipo_ficha") &&
    rawData.tipo_ficha !== undefined &&
    rawData.tipo_ficha !== null &&
    String(rawData.tipo_ficha).trim() !== "";
  var tipoEfetivo = hasExplicitTipo
    ? String(rawData.tipo_ficha)
    : opInfo.kind === "bestiary_monster"
    ? "monstro"
    : "npc";

  return {
    data: copyData,
    operationalInfo: opInfo,
    tipoFichaEfetivo: tipoEfetivo,
    hasExplicitTipoFicha: hasExplicitTipo,
    damagedChambers: sixBInfo.damagedChambers.slice(),
    hasExplicitDamagedChambers: Array.isArray(rawData.damagedChambers),
    inventoryItems: Array.isArray(rawData.inventoryItems)
      ? deepClone(rawData.inventoryItems)
      : [],
    hasExplicitInventoryItems: Array.isArray(rawData.inventoryItems),
    attacks: OS.getSceneCreatureAttacks ? OS.getSceneCreatureAttacks(copyData) : [],
    sixBInfo: sixBInfo
  };
};

if (typeof resolveIndividual6BInitiative === "function") {
  OS.resolveIndividual6BInitiative = resolveIndividual6BInitiative;
} else {
  OS.resolveIndividual6BInitiative = function (sheetData) {
    var d = sheetData && sheetData.data ? sheetData.data : sheetData && sheetData.dados ? sheetData.dados : sheetData || {};
    var sum = (parseInt(d["chamber-0"] || 0, 10) || 0) + (parseInt(d["chamber-1"] || 0, 10) || 0) + (parseInt(d["chamber-2"] || 0, 10) || 0);
    var exp = OS.normalizeMesaInitiative(d.iniciativa);
    return exp !== 0 ? exp : sum;
  };
}
if (typeof resolveCombatantInitiativeMode === "function") {
  OS.resolveCombatantInitiativeMode = resolveCombatantInitiativeMode;
}
if (typeof computeCascadeInitiatives === "function") {
  OS.computeCascadeInitiatives = computeCascadeInitiatives;
}
if (typeof extractMonsterFixedActions === "function") {
  OS.extractMonsterFixedActions = extractMonsterFixedActions;
}
if (typeof inspectCombatConditionsForActions === "function") {
  OS.inspectCombatConditionsForActions = inspectCombatConditionsForActions;
}
if (typeof evaluateSheetOverloadForActions === "function") {
  OS.evaluateSheetOverloadForActions = evaluateSheetOverloadForActions;
}
if (typeof computeTurnActionBudget === "function") {
  OS.computeTurnActionBudget = computeTurnActionBudget;
}
if (typeof CANONICAL_ACTION_COSTS !== "undefined") {
  OS.CANONICAL_ACTION_COSTS = CANONICAL_ACTION_COSTS;
}
if (typeof ALLOWED_REACTION_ACTION_TYPES !== "undefined") {
  OS.ALLOWED_REACTION_ACTION_TYPES = ALLOWED_REACTION_ACTION_TYPES;
}
if (typeof resolveCanonicalActionCost === "function") {
  OS.resolveCanonicalActionCost = resolveCanonicalActionCost;
}
if (typeof createCombatantActionState === "function") {
  OS.createCombatantActionState = createCombatantActionState;
}
if (typeof computeAvailableActionsFromState === "function") {
  OS.computeAvailableActionsFromState = computeAvailableActionsFromState;
}
if (typeof hasPendingActionReservations === "function") {
  OS.hasPendingActionReservations = hasPendingActionReservations;
}
if (typeof applyActionControllerOperation === "function") {
  OS.applyActionControllerOperation = applyActionControllerOperation;
}
if (typeof GRID_SQUARE_METERS !== "undefined") {
  OS.GRID_SQUARE_METERS = GRID_SQUARE_METERS;
}
if (typeof DEFAULT_MELEE_REACH_METERS !== "undefined") {
  OS.DEFAULT_MELEE_REACH_METERS = DEFAULT_MELEE_REACH_METERS;
}
if (typeof CONTEXTUAL_ACTION_CATALOG !== "undefined") {
  OS.CONTEXTUAL_ACTION_CATALOG = CONTEXTUAL_ACTION_CATALOG;
}
if (typeof getContextualActionSpec === "function") {
  OS.getContextualActionSpec = getContextualActionSpec;
}
if (typeof deriveCombatantTurnPhase === "function") {
  OS.deriveCombatantTurnPhase = deriveCombatantTurnPhase;
}
if (typeof getTurnPhaseLabel === "function") {
  OS.getTurnPhaseLabel = getTurnPhaseLabel;
}
if (typeof summarizeCombatantActionEconomy === "function") {
  OS.summarizeCombatantActionEconomy = summarizeCombatantActionEconomy;
}
if (typeof computeGridDistanceBetweenTokens === "function") {
  OS.computeGridDistanceBetweenTokens = computeGridDistanceBetweenTokens;
}
if (typeof inspectPassiveSkillForReaction === "function") {
  OS.inspectPassiveSkillForReaction = inspectPassiveSkillForReaction;
}
if (typeof evaluateContextualOpportunity === "function") {
  OS.evaluateContextualOpportunity = evaluateContextualOpportunity;
}
if (typeof evaluateContextualBarCommands === "function") {
  OS.evaluateContextualBarCommands = evaluateContextualBarCommands;
}
if (typeof AIM_PROGRESSION_DICE !== "undefined") OS.AIM_PROGRESSION_DICE = AIM_PROGRESSION_DICE;
if (typeof AIM_MAX_ACTIONS_STANDARD !== "undefined") OS.AIM_MAX_ACTIONS_STANDARD = AIM_MAX_ACTIONS_STANDARD;
if (typeof AIM_MAX_ACTIONS_SCOPED_LONG_GUN !== "undefined") OS.AIM_MAX_ACTIONS_SCOPED_LONG_GUN = AIM_MAX_ACTIONS_SCOPED_LONG_GUN;
if (typeof AIM_ELEVATED_LONG_GUN_BONUS !== "undefined") OS.AIM_ELEVATED_LONG_GUN_BONUS = AIM_ELEVATED_LONG_GUN_BONUS;
if (typeof AIM_STATUS !== "undefined") OS.AIM_STATUS = AIM_STATUS;
if (typeof normalizeAimWeaponCategory === "function") OS.normalizeAimWeaponCategory = normalizeAimWeaponCategory;
if (typeof isRangedWeaponEligibleForAim === "function") OS.isRangedWeaponEligibleForAim = isRangedWeaponEligibleForAim;
if (typeof classifyWeaponForAim === "function") OS.classifyWeaponForAim = classifyWeaponForAim;
if (typeof isEnhancedScopeItem === "function") OS.isEnhancedScopeItem = isEnhancedScopeItem;
if (typeof getScopeBindingSummaryForSheet === "function") OS.getScopeBindingSummaryForSheet = getScopeBindingSummaryForSheet;
if (typeof getEquippedRangedWeaponsForAim === "function") OS.getEquippedRangedWeaponsForAim = getEquippedRangedWeaponsForAim;
if (typeof detectScopeEquipmentForLongGun === "function") OS.detectScopeEquipmentForLongGun = detectScopeEquipmentForLongGun;
if (typeof getAimMaxActions === "function") OS.getAimMaxActions = getAimMaxActions;
if (typeof computeAimProgression === "function") OS.computeAimProgression = computeAimProgression;
if (typeof normalizeCombatantAimState === "function") OS.normalizeCombatantAimState = normalizeCombatantAimState;
if (typeof evaluateAimActionEligibility === "function") OS.evaluateAimActionEligibility = evaluateAimActionEligibility;
if (typeof rollAimBonusDie === "function") OS.rollAimBonusDie = rollAimBonusDie;
if (typeof applyAimBonusToRangedAttack === "function") OS.applyAimBonusToRangedAttack = applyAimBonusToRangedAttack;
if (typeof applyFatigueCascadeToInstanceRoll === "function" && !OS.applyFatigueCascadeToInstanceRoll) {
  OS.applyFatigueCascadeToInstanceRoll = applyFatigueCascadeToInstanceRoll;
}
if (typeof createOwn6BInstanceStateContract === "function" && !OS.createOwn6BInstanceStateContract) {
  OS.createOwn6BInstanceStateContract = createOwn6BInstanceStateContract;
}
if (typeof validateAndProjectOwn6BInstanceCommand === "function" && !OS.validateAndProjectOwn6BInstanceCommand) {
  OS.validateAndProjectOwn6BInstanceCommand = validateAndProjectOwn6BInstanceCommand;
}
if (typeof extractOwn6BTemplate === "function" && !OS.extractOwn6BTemplate) {
  OS.extractOwn6BTemplate = extractOwn6BTemplate;
}
if (typeof entityHasExplicitOwn6B === "function" && !OS.entityHasOwn6B) {
  OS.entityHasOwn6B = entityHasExplicitOwn6B;
}

/* ─── XER-05 & XER-06: Motor de Estado e Combate 6B por Instância ─── */

function isUserAuthorizedForInstance6B(instanceId, mode) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.currentUserId || !instanceId) return false;
  if (st.isMestre) return true;
  if (mode === "read" || mode === "defender") {
    var tokens = Array.isArray(st.mesaTokens) ? st.mesaTokens : [];
    return tokens.some(function (t) {
      return (
        t &&
        t.owner_type === "creature" && (!t.mesa_id || t.mesa_id === st.mesaId) &&
        String(t.owner_ref) === String(instanceId) &&
        (t.owner_user_id ? String(t.owner_user_id) === String(st.currentUserId) : t.is_own === true)
      );
    });
  }
  return false;
}

function isInstance6BConflictError(error) {
  if (!error || typeof error !== "object") return false;
  var code = String(error.code || error.errorCode || "").toUpperCase();
  var status = Number(error.status || error.statusCode || 0) || 0;
  var reason = String(error.reason || error.message || "");
  return (
    code === "PT409" ||
    code === "409" ||
    status === 409 ||
    code === "40001" ||
    code === "P0409" ||
    reason === "VERSION_CONFLICT"
  );
}

function isInstance6BGatewayTimeoutError(error) {
  if (!error || typeof error !== "object") return false;
  var code = String(error.code || error.errorCode || "").toUpperCase();
  var status = Number(error.status || error.statusCode || 0) || 0;
  var reason = String(error.reason || error.message || "");
  return (
    status === 504 ||
    code === "504" ||
    /upstream request timeout|gateway time-?out|timed?\s*out/i.test(reason)
  );
}

function formatInstance6BError(error, cmdType) {
  var code = error && (error.code || error.errorCode);
  var reason = error && (error.reason || error.message || "");
  if (code === "42501" || reason === "UNAUTHORIZED") {
    return "Operação não autorizada para este usuário.";
  }
  if (isInstance6BConflictError(error)) {
    return "O conjunto 6B da instância mudou em outra sessão. Estado atualizado; tente novamente se necessário.";
  }
  if (isInstance6BGatewayTimeoutError(error)) {
    return "Tempo esgotado na comunicação com o servidor (timeout de gateway). Estado recarregado; confira antes de tentar novamente.";
  }
  if (code === "0A000" || reason === "ALREADY_ROLLED") {
    return "O conjunto já foi rolado. Gaste os dados disponíveis antes de renovar.";
  }
  if (code === "55000") {
    if (cmdType === "RENEW" || reason === "POOL_NOT_EXHAUSTED") {
      return "Renovação exige esgotar todos os dados intactos disponíveis.";
    }
    if (reason === "ALL_CHAMBERS_DAMAGED") {
      return "Todos os dados da instância estão bloqueados por dano.";
    }
    return "Conjunto ainda não foi rolado ou está indisponível.";
  }
  if (code === "22023") {
    if (reason === "CHAMBER_ALREADY_SPENT_OR_BLOCKED") {
      return "Dado indisponível (já consumido, bloqueado por dano ou zerado por fadiga).";
    }
    if (reason === "DEFENDER_CHOICE_COUNT_MISMATCH" || reason === "INVALID_DEFENDER_DAMAGE_CHOICE") {
      return "Escolha de dados perdidos pelo defensor inválida ou já bloqueada.";
    }
    return "Parâmetros inválidos para a operação no 6B da instância.";
  }
  return "Não foi possível concluir a operação no 6B da instância.";
}

function normalizeRawInstance6BSnapshot(raw, fallbackMesaId) {
  if (!raw || typeof raw !== "object") return null;
  var instId = String(raw.instanceId || raw.instance_id || "").trim();
  if (!instId) return null;
  var dados = Array.isArray(raw.dados) ? raw.dados.map(Number) : [];
  var n = dados.length;
  var bloqueados = Array.isArray(raw.bloqueados)
    ? Array.from(new Set(raw.bloqueados.map(Number))).filter(function (i) { return Number.isInteger(i) && i >= 0 && i < n; }).sort(function (a, b) { return a - b; })
    : [];
  var orig = Array.isArray(raw.resultadosOriginais || raw.resultados_originais)
    ? (raw.resultadosOriginais || raw.resultados_originais).map(Number)
    : [];
  var fadiga = Math.max(0, Math.min(40, Math.trunc(Number(raw.fadiga || 0) || 0)));
  var res = Array.isArray(raw.resultados) ? raw.resultados.map(Number) : [];
  var zerados = Array.isArray(raw.zeradosPorFadiga || raw.zerados_fadiga)
    ? (raw.zeradosPorFadiga || raw.zerados_fadiga).map(Number)
    : [];

  if (orig.length === n && (res.length !== n || !Array.isArray(raw.zeradosPorFadiga || raw.zerados_fadiga)) && OS.applyFatigueCascadeToInstanceRoll) {
    var casc = OS.applyFatigueCascadeToInstanceRoll(orig, bloqueados, fadiga);
    res = casc.values;
    zerados = casc.zeroedByFatigue;
  }

  var rawUsados = Array.isArray(raw.usados) ? raw.usados.map(Number) : [];
  var consumidos = Array.isArray(raw.consumidos)
    ? raw.consumidos.map(Number)
    : rawUsados.filter(function (i) { return bloqueados.indexOf(i) === -1 && zerados.indexOf(i) === -1; });
  consumidos = Array.from(new Set(consumidos)).filter(function (i) {
    return Number.isInteger(i) && i >= 0 && i < n && bloqueados.indexOf(i) === -1;
  }).sort(function (a, b) { return a - b; });

  var unionSet = {};
  consumidos.forEach(function (i) { unionSet[i] = true; });
  bloqueados.forEach(function (i) { unionSet[i] = true; });
  zerados.forEach(function (i) { unionSet[i] = true; });
  var usados = Object.keys(unionSet).map(Number).sort(function (a, b) { return a - b; });

  var esgotado = false;
  if (n > 0 && res.length === n) {
    esgotado = true;
    for (var k = 0; k < n; k++) {
      if (bloqueados.indexOf(k) === -1 && usados.indexOf(k) === -1 && Number(res[k]) > 0) {
        esgotado = false;
        break;
      }
    }
  }

  return {
    schemaVersion: 1,
    mesaId: String(raw.mesaId || raw.mesa_id || fallbackMesaId || ""),
    mapaId: raw.mapaId || raw.mapa_id || null,
    instanceId: instId,
    tokenId: raw.tokenId || raw.token_id || null,
    sourceId: raw.sourceId || raw.source_id || null,
    sourceType: raw.sourceType || raw.source_type || "custom",
    enabled: raw.enabled !== false && n > 0,
    versao: Math.max(0, Math.trunc(Number(raw.versao || 0) || 0)),
    dados: dados,
    resultadosOriginais: orig,
    resultados: res,
    consumidos: consumidos,
    bloqueados: bloqueados,
    zeradosPorFadiga: zerados,
    usados: usados,
    fatigueAbsorbed6B: raw.fatigueAbsorbed6B ?? raw.fadiga_absorvida,
    fadiga: fadiga,
    esgotado: esgotado,
    lastOpId: raw.lastOpId || raw.last_op_id || null,
    opLedger: (raw.opLedger && typeof raw.opLedger === "object") ? deepClone(raw.opLedger) : {},
    opOrder: Array.isArray(raw.opOrder) ? raw.opOrder.slice() : Object.keys(raw.opLedger || {})
  };
}

OS.syncInstanceDataFromOwn6BState = function (instance, stateSnapshot) {
  if (!instance || !instance.data || !stateSnapshot) return null;
  var st = OS.activeMesaState;
  var norm = normalizeRawInstance6BSnapshot(stateSnapshot, st && st.mesaId);
  if (!norm || norm.instanceId !== instance.instanceId || (st?.mesaId && norm.mesaId !== st.mesaId)) return null;

  if (st?.instance6BStates?.[norm.instanceId]?.versao > norm.versao) return null;
  if (st && st.instance6BStates) {
    st.instance6BStates[norm.instanceId] = deepClone(norm);
    // Limpa seleções de consumo que não estejam mais disponíveis
    if (st.instance6BSelected && Array.isArray(st.instance6BSelected[norm.instanceId])) {
      st.instance6BSelected[norm.instanceId] = st.instance6BSelected[norm.instanceId].filter(function (idx) {
        return (
          Number.isInteger(idx) &&
          idx >= 0 &&
          idx < norm.dados.length &&
          norm.usados.indexOf(idx) === -1 &&
          norm.bloqueados.indexOf(idx) === -1 &&
          Number(norm.resultados[idx]) > 0
        );
      });
    }
  }

  var publicCopy = deepClone(norm);
  delete publicCopy.opLedger;
  delete publicCopy.opOrder;
  instance.own6BInstance = publicCopy;

  var d = instance.data;
  var n = norm.dados.length;
  d.fatigueAbsorbed6B = norm.fatigueAbsorbed6B;
  d.damagedChambers = norm.bloqueados.slice();
  d.consumedChambers = norm.consumidos.slice();
  d.fatigueZeroedChambers = norm.zeradosPorFadiga.slice();
  d.usedChambers = norm.usados.slice();
  setFadigaInState(d, norm.fadiga);

  if (norm.resultados.length === n) {
    var prevOrigLen = Array.isArray(d.originalChambers) ? d.originalChambers.length : 0;
    var nextOrig = norm.resultadosOriginais.map(function (v) { return String(v); });
    for (var oi = nextOrig.length; oi < prevOrigLen; oi++) {
      nextOrig.push("0");
    }
    d.originalChambers = nextOrig;
    for (var i = 0; i < n; i++) {
      d["chamber-" + i] = String(norm.resultados[i] !== undefined ? norm.resultados[i] : 0);
    }
  } else {
    d.originalChambers = [];
    for (var j = 0; j < n; j++) {
      d["chamber-" + j] = "0";
    }
  }

  // Sincroniza mesa_token_status em memória para o Mestre
  if (st && st.isMestre && Array.isArray(st.mesaTokens)) {
    var tok = st.mesaTokens.find(function (t) {
      return t && t.owner_type === "creature" && String(t.owner_ref) === String(norm.instanceId);
    });
    if (tok) {
      st.tokenStatus = st.tokenStatus || {};
      var curStatus = st.tokenStatus[tok.id] || {
        token_id: tok.id,
        mesa_id: st.mesaId,
        mapa_id: tok.mapa_id,
        owner_type: "creature",
        owner_ref: norm.instanceId
      };
      curStatus.six_b_total = Math.max(1, n);
      curStatus.danos_bloqueados = Math.min(n, norm.bloqueados.length);
      st.tokenStatus[tok.id] = curStatus;
      if (OS.refreshTokenBars) OS.refreshTokenBars();
    }
  }

  return norm;
};

OS.ensureInstanceOwn6BState = function (instanceOrId, options) {
  options = options || {};
  var st = OS.activeMesaState;
  var inst =
    typeof instanceOrId === "string"
      ? OS.getSceneCreatureById(instanceOrId)
      : instanceOrId;
  if (!inst || !inst.instanceId || !inst.data) return null;

  var d = inst.data;
  var isExplicitDisabled =
    d.hasOwn6B === false ||
    d["has-own-6b"] === false ||
    Boolean(d.own6B && typeof d.own6B === "object" && d.own6B.enabled === false);
  if (isExplicitDisabled) {
    if (st && st.instance6BStates) {
      delete st.instance6BStates[inst.instanceId];
    }
    delete inst.own6BInstance;
    return null;
  }

  if (st && !st.instance6BStates) st.instance6BStates = {};
  var existing = st && st.instance6BStates ? st.instance6BStates[inst.instanceId] : null;
  if (existing && !options.forceReinit) {
    var tokRef = OS.getSceneToken ? OS.getSceneToken(inst.instanceId) : null;
    if (tokRef) {
      existing.tokenId = tokRef.id || existing.tokenId;
      existing.mapaId = tokRef.mapa_id || existing.mapaId;
    }
    return existing;
  }

  if (
    !options.resetRuntimeIfTemplate &&
    inst.own6BInstance &&
    typeof inst.own6BInstance === "object" &&
    String(inst.own6BInstance.instanceId) === String(inst.instanceId) &&
    Array.isArray(inst.own6BInstance.dados) &&
    inst.own6BInstance.dados.length > 0
  ) {
    return OS.syncInstanceDataFromOwn6BState(inst, inst.own6BInstance);
  }

  var info6B = OS.resolveCreature6BInfo(d);
  if (!info6B || !info6B.count || info6B.hasOwn6B === false) return null;

  var diceSides =
    d.own6B && Array.isArray(d.own6B.diceSides) && d.own6B.diceSides.length > 0
      ? d.own6B.diceSides.slice(0, 15).map(Number)
      : info6B.diceList.slice(0, 15).map(function (dt) {
          return parseInt(String(dt).replace(/\D/g, ""), 10) || 6;
        });

  var sceneTok = OS.getSceneToken ? OS.getSceneToken(inst.instanceId) : null;
  var fadigaInit = countFadigaFromState(d);

  var contract = OS.createOwn6BInstanceStateContract
    ? OS.createOwn6BInstanceStateContract(
        {
          schemaVersion: 1,
          enabled: true,
          totalDice: diceSides.length,
          diceSides: diceSides
        },
        {
          mesaId: (st && st.mesaId) || "",
          mapaId: (sceneTok && sceneTok.mapa_id) || (st && st.activeMapId) || null,
          instanceId: inst.instanceId,
          tokenId: (sceneTok && sceneTok.id) || null,
          sourceId: inst.sourceId || null,
          sourceType: inst.sourceType || "custom",
          fadiga: fadigaInit
        }
      )
    : {
        schemaVersion: 1,
        mesaId: (st && st.mesaId) || null,
        mapaId: (sceneTok && sceneTok.mapa_id) || (st && st.activeMapId) || null,
        instanceId: inst.instanceId,
        tokenId: (sceneTok && sceneTok.id) || null,
        sourceId: inst.sourceId || null,
        sourceType: inst.sourceType || "custom",
        enabled: true,
        versao: 0,
        dados: diceSides,
        resultados: [],
        resultadosOriginais: [],
        consumidos: [],
        bloqueados: [],
        zeradosPorFadiga: [],
        usados: [],
        fadiga: fadigaInit,
        esgotado: false,
        lastOpId: null,
        opLedger: {},
        opOrder: []
      };

  if (!options.resetRuntimeIfTemplate) {
    var n = diceSides.length;
    var damaged = OS.getRealDamagedChambers
      ? OS.getRealDamagedChambers(d, n)
      : Array.isArray(d.damagedChambers)
      ? d.damagedChambers.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < n; })
      : [];
    var hasAnyChamberVal = false;
    var rawOrig = [];
    for (var ci = 0; ci < n; ci++) {
      var origEntry = Array.isArray(d.originalChambers) && d.originalChambers[ci] !== undefined
        ? parseInt(String(d.originalChambers[ci]), 10)
        : parseInt(String(d["chamber-" + ci] || "0"), 10);
      if (isNaN(origEntry) || origEntry < 0) origEntry = 0;
      if (damaged.indexOf(ci) >= 0) origEntry = 0;
      if (origEntry > 0) hasAnyChamberVal = true;
      rawOrig.push(origEntry);
    }
    contract.bloqueados = damaged.slice().sort(function (a, b) { return a - b; });
    if (hasAnyChamberVal) {
      contract.resultadosOriginais = rawOrig;
      var cascHydrate = OS.applyFatigueCascadeToInstanceRoll
        ? OS.applyFatigueCascadeToInstanceRoll(rawOrig, contract.bloqueados, fadigaInit)
        : { values: rawOrig.slice(), zeroedByFatigue: [] };
      contract.resultados = cascHydrate.values;
      contract.zeradosPorFadiga = cascHydrate.zeroedByFatigue;
      contract.consumidos = consumedSheetIndices({ ...d, fatigueZeroedChambers: contract.zeradosPorFadiga }, damaged)
        .filter(idx => Number.isInteger(idx) && idx >= 0 && idx < n);
      contract.versao = 1;
    } else {
      contract.usados = contract.bloqueados.slice();
    }
  } else {
    // Nova instância a partir de molde XER-04: inicia sempre com saldo limpo e independente do molde
    for (var rst = 0; rst < diceSides.length; rst++) {
      d["chamber-" + rst] = "0";
    }
    d.originalChambers = [];
    d.usedChambers = [];
    d.consumedChambers = [];
    d.damagedChambers = [];
    d.fatigueZeroedChambers = [];
  }

  return OS.syncInstanceDataFromOwn6BState(inst, contract);
};

OS.getInstanceOwn6BState = function (instanceId) {
  if (!isUserAuthorizedForInstance6B(instanceId, "read")) return null;
  var st = OS.activeMesaState;
  var state = st && st.instance6BStates ? st.instance6BStates[instanceId] : null;
  if (!state) {
    var inst = OS.getSceneCreatureById(instanceId);
    if (inst) {
      state = OS.ensureInstanceOwn6BState(inst);
    }
  }
  if (!state) return null;
  var copy = deepClone(state);
  delete copy.opLedger;
  delete copy.opOrder;
  return copy;
};

// A capacidade remota só pode ser reconhecida em uma resposta oficial da mesa.
const fatigueContractBySession = new WeakMap();
function observeInstanceFatigueContract(st, room, snapshot) {
  if (OS.activeMesaState !== st || room !== st.mesaId || !snapshot) return;
  const instance = snapshot.instanceId || snapshot.instance_id;
  if (!instance || (snapshot.mesaId || snapshot.mesa_id) !== room) return;
  let record = fatigueContractBySession.get(st);
  if (!record || record.room !== room || record.user !== st.currentUserId) {
    record = {room, user:st.currentUserId, instances:new Set()};
    fatigueContractBySession.set(st, record);
  }
  const absorbed = snapshot.fatigueAbsorbed6B ?? snapshot.fadiga_absorvida;
  if (Number.isInteger(absorbed) && absorbed >= 0) record.instances.add(instance);
  else record.instances.delete(instance);
}

OS.initInstanceOwn6BOnServer = async function (instanceOrId, options) {
  options = options || {};
  var st = OS.activeMesaState;
  var inst =
    typeof instanceOrId === "string"
      ? OS.getSceneCreatureById(instanceOrId)
      : instanceOrId;
  if (!st || !st.mesaId || !st.isMestre || !inst || !inst.instanceId) return null;
  var localState = OS.ensureInstanceOwn6BState(inst, options);
  if (!localState || !localState.enabled || !localState.dados.length) return null;

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client || typeof client.rpc !== "function") return null;

  try {
    var room = st.mesaId;
    const existing=await client.rpc("ler_6b_instancia",{p_mesa:room,p_instance:inst.instanceId});
    if (OS.activeMesaState!==st || room!==st.mesaId) return null;
    if (!existing.error && (existing.data?.instanceId || existing.data?.instance_id)===inst.instanceId) {
      observeInstanceFatigueContract(st,room,existing.data);
      return OS.syncInstanceDataFromOwn6BState(inst,existing.data);
    }
    var opId = options.opId || "init_" + inst.instanceId;
    var res = await client.rpc("inicializar_6b_instancia", {
      p_mesa: st.mesaId,
      p_instance: inst.instanceId,
      p_dados: localState.dados.slice(),
      p_op_id: opId,
      p_mapa: options.mapaId || localState.mapaId || st.activeMapId || null,
      p_token: options.tokenId || localState.tokenId || null,
      p_source_id: inst.sourceId || localState.sourceId || null,
      p_source_type: inst.sourceType || localState.sourceType || "custom",
      p_fadiga: localState.fadiga || 0,
      p_resultados_iniciais: localState.resultadosOriginais.length === localState.dados.length
        ? localState.resultadosOriginais.slice()
        : null,
      p_consumidos_iniciais: localState.consumidos.slice(),
      p_bloqueados_iniciais: localState.bloqueados.slice()
    });
    if (res && !res.error && res.data && typeof res.data === "object" && !Array.isArray(res.data) && (res.data.instanceId || res.data.instance_id)) {
      if (OS.activeMesaState !== st || room !== st.mesaId) return null;
      observeInstanceFatigueContract(st, room, res.data);
      return OS.syncInstanceDataFromOwn6BState(inst, res.data);
    }
  } catch (e) { OS.showToast?.("Inicialização da instância sem confirmação.","error"); }
  return null;
};

OS.refreshInstanceOwn6B = async function (instanceId) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.currentUserId) return null;
  if (instanceId && !isUserAuthorizedForInstance6B(instanceId, "read")) return null;
  if (!instanceId && !st.isMestre) {
    // Jogador comum só sincroniza instâncias das quais seja defensor explícito
    var anyOwned = Array.isArray(st.mesaTokens) && st.mesaTokens.some(function (t) {
      return t && t.owner_type === "creature" && isUserAuthorizedForInstance6B(t.owner_ref,"read");
    });
    const owned=new Set((st.mesaTokens||[]).filter(t=>t.owner_type==="creature" && isUserAuthorizedForInstance6B(t.owner_ref,"read")).map(t=>t.owner_ref));
    for(const id of Object.keys(st.instance6BStates||{})) if(!owned.has(id))delete st.instance6BStates[id];
    if (!anyOwned) return [];
  }

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client || typeof client.rpc !== "function") {
    return instanceId ? OS.getInstanceOwn6BState(instanceId) : [];
  }

  var room = st.mesaId, key=mesaSessionKey(), map=st.activeMapId, epoch=mesaRealtimeGeneration;
  try {
    var res = await client.rpc("ler_6b_instancia", {
      p_mesa: room,
      p_instance: instanceId || null
    });
    if (OS.activeMesaState !== st || key!==mesaSessionKey() || map!==st.activeMapId || epoch!==mesaRealtimeGeneration) return null;
    if (res && res.error) {if(res.error.code==="42501")OS.invalidateMesaAuthority();return null;}

    if (instanceId) {
      if(!isUserAuthorizedForInstance6B(instanceId,"read"))return null;
      var singleData = res && res.data;
      if (singleData && typeof singleData === "object" && !Array.isArray(singleData) && (singleData.instanceId || singleData.instance_id)) {
        observeInstanceFatigueContract(st, room, singleData);
        var targetInst = OS.getSceneCreatureById(instanceId);
        if (targetInst) {
          OS.syncInstanceDataFromOwn6BState(targetInst, singleData);
        } else {
          st.instance6BStates = st.instance6BStates || {};
          st.instance6BStates[instanceId] = normalizeRawInstance6BSnapshot(singleData, room);
        }
        if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
        if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
        return OS.getInstanceOwn6BState(instanceId);
      }
      return OS.getInstanceOwn6BState(instanceId);
    }

    var list = res && Array.isArray(res.data) ? res.data : [];
    const permitted=new Set(list.map(i=>String(i.instanceId || i.instance_id)));
    for(const id of Object.keys(st.instance6BStates||{})) if(!permitted.has(id)) delete st.instance6BStates[id];
    var synced = [];
    list.forEach(function (item) {
      if (!item || typeof item !== "object" || !(item.instanceId || item.instance_id)) return;
      var iId = String(item.instanceId || item.instance_id);
      observeInstanceFatigueContract(st, room, item);
      var instObj = OS.getSceneCreatureById(iId);
      if (instObj) {
        var s = OS.syncInstanceDataFromOwn6BState(instObj, item);
        if (s) synced.push(s);
      } else {
        st.instance6BStates = st.instance6BStates || {};
        if(!isUserAuthorizedForInstance6B(iId,"read"))return;
        var normItem = normalizeRawInstance6BSnapshot(item, room);
        if (normItem) {
          st.instance6BStates[iId] = normItem;
          synced.push(normItem);
        }
      }
    });
    if (synced.length > 0) {
      if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
      if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
    }
    return synced;
  } catch (e) {
    return null;
  }
};

OS.handleRealtimeInstance6BChange = function (payload) {
  var st = OS.activeMesaState;
  var row = payload && payload.new;
  if (!st || !st.mesaId || !row) return;
  var rowMesaId = String(row.mesaId || row.mesa_id || "");
  var instId = String(row.instanceId || row.instance_id || "");
  if (!instId || (rowMesaId && rowMesaId !== String(st.mesaId))) return;
  if (!isUserAuthorizedForInstance6B(instId, "read")) return;

  var current = st.instance6BStates && st.instance6BStates[instId];
  var incomingVer = Number(row.versao);
  if (current && Number.isFinite(incomingVer) && incomingVer < Number(current.versao)) {
    return;
  }

  var inst = OS.getSceneCreatureById(instId);
  if (inst) {
    observeInstanceFatigueContract(st, st.mesaId, row);
    OS.syncInstanceDataFromOwn6BState(inst, row);
    if (st.isMestre) {
      OS.persistMesaSceneImmediateLocal();
    }
  } else {
    st.instance6BStates = st.instance6BStates || {};
    st.instance6BStates[instId] = normalizeRawInstance6BSnapshot(row, st.mesaId);
  }
  if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
};

// O diário contém somente o pedido daquela instância. Uma reemissão conserva o UUID.
async function sendInstanceCommand(client, name, args, st) {
  const allowed = ["rolar_6b_instancia","renovar_6b_instancia","ajustar_fadiga_6b_instancia",
    "consumir_6b_instancia","aplicar_dano_6b_instancia","curar_dano_6b_instancia"];
  if (!allowed.includes(name)) return {error:{code:"22023",message:"Comando de instância desconhecido."}};
  const prefix="oeste.instancia.pendente."+st.currentUserId+"."+args.p_mesa+"."+args.p_instance+".";
  const pending=Object.keys(localStorage).filter(k=>k.startsWith(prefix));
  for (const key of pending) {
    const prev=JSON.parse(localStorage.getItem(key));
    if (!allowed.includes(prev.name) || prev.args.p_mesa!==args.p_mesa || prev.args.p_instance!==args.p_instance || key!==prefix+prev.args.p_op_id)
      return {error:{code:"22023",message:"Pedido pendente incompatível."}};
    const user=st.currentUserId;
    const receipt=await client.rpc("consultar_registros_operacao",{p_mesa:args.p_mesa,p_recurso:"instancia",
      p_entidade:args.p_instance,p_op:prev.args.p_op_id});
    if (OS.activeMesaState!==st || st.currentUserId!==user || st.mesaId!==args.p_mesa ||
        receipt.error || !receipt.data?.some(r=>r.op===prev.args.p_op_id && r.versao===prev.args.p_versao+1))
      return {error:{code:"UNCERTAIN",message:"Recibo da instância sem confirmação. Conserve o pedido anterior."}};
    const recovered=await client.rpc("ler_6b_instancia",{p_mesa:args.p_mesa,p_instance:args.p_instance});
    if (recovered.error || (recovered.data?.instanceId || recovered.data?.instance_id)!==args.p_instance ||
        OS.activeMesaState!==st || st.currentUserId!==user || st.mesaId!==args.p_mesa)
      return {error:{code:"UNCERTAIN",message:"Releitura da instância pendente."}};
    localStorage.removeItem(key);
    return {data:{...recovered.data,idempotentReplay:true}};
  }
  const key=prefix+args.p_op_id;
  localStorage.setItem(key,JSON.stringify({name,args}));
  const res=await client.rpc(name,args);
  const confirmed=(res.data?.instanceId || res.data?.instance_id)===args.p_instance &&
    (res.data?.lastOpId || res.data?.last_op_id)===args.p_op_id;
  if (confirmed || ["PT409","P0409","40001","42501","22023","55000","55P03","PGRST202","42883","0A000"].includes(res.error?.code)) localStorage.removeItem(key);
  if (!res.error && !confirmed) return {error:{code:"UNCERTAIN",message:"Resposta sem o UUID da instância."}};
  return res;
}

OS.executeInstanceOwn6BCommand = async function (instanceId, command, rpcSpec) {
  var st = OS.activeMesaState;
  command = command || {};
  var cmdType = String(command.type || "").toUpperCase();
  var authMode = cmdType === "APPLY_DAMAGE" ? "defender" : "mestre";

  if (!isUserAuthorizedForInstance6B(instanceId, authMode)) {
    return {
      ok: false,
      errorCode: "42501",
      reason: "UNAUTHORIZED",
      errorMessage: formatInstance6BError({ code: "42501" }, cmdType)
    };
  }

  var inst = OS.getSceneCreatureById(instanceId);
  if (!inst || !inst.data) {
    return {
      ok: false,
      errorCode: "55000",
      reason: "INSTANCE_NOT_FOUND",
      errorMessage: "Instância não encontrada na cena."
    };
  }

  var curState = (st.instance6BStates && st.instance6BStates[instanceId]) || OS.ensureInstanceOwn6BState(inst);
  if (!curState || !curState.enabled) {
    return {
      ok: false,
      errorCode: "55000",
      reason: "OWN_6B_DISABLED",
      errorMessage: "Esta instância não utiliza 6B próprio."
    };
  }

  var opId = command.opId ? String(command.opId).trim() : generateUuidV4();
  var expectedVer =
    command.expectedVersion !== undefined && command.expectedVersion !== null
      ? Number(command.expectedVersion)
      : Number(curState.versao);

  st.instance6BBusy = st.instance6BBusy || {};
  st.instance6BFeedback = st.instance6BFeedback || {};
  if (st.instance6BBusy[instanceId]) return {ok:false,errorMessage:"Operação em andamento."};
  st.instance6BBusy[instanceId] = true;

  var room = st.mesaId, actor = st.currentUserId;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;

  try {
    const contract = fatigueContractBySession.get(st);
    if (client && st.legacy6BRoom !== room &&
        !(contract?.room === room && contract.user === st.currentUserId && contract.instances.has(instanceId))) {
      return {ok: false, errorCode: "55000", errorMessage: "O servidor ainda não confirmou o contrato de ferimentos por fadiga."};
    }
    if (client && typeof client.rpc === "function" && rpcSpec && rpcSpec.name) {
      var rpcArgs = Object.assign({}, rpcSpec.args || {}, {
        p_mesa: room,
        p_instance: instanceId,
        p_versao: expectedVer,
        p_op_id: opId
      });
      var rpcRes = await sendInstanceCommand(client, rpcSpec.name, rpcArgs, st);
      if (OS.activeMesaState !== st || st.mesaId !== room || st.currentUserId !== actor || !isUserAuthorizedForInstance6B(instanceId,authMode)) {
        return { ok: false, errorCode: "ABORTED", reason: "SESSION_CHANGED" };
      }

      if (rpcRes && rpcRes.error) {
        var httpStatus = Number(rpcRes.status || rpcRes.error.status || rpcRes.error.statusCode || 0) || 0;
        var normErr = Object.assign({}, rpcRes.error, { status: httpStatus });
        var isTimeout = isInstance6BGatewayTimeoutError(normErr);
        var isConflict = !isTimeout && isInstance6BConflictError(normErr);
        var errCode = String(
          normErr.code ||
          normErr.errorCode ||
          (isConflict ? "PT409" : isTimeout ? "504" : "55000")
        );
        if (errCode !== "PGRST202" && errCode !== "42883") {
          var errMsg = formatInstance6BError(normErr, cmdType);
          st.instance6BFeedback[instanceId] = { text: errMsg, isError: true };
          if (isConflict || isTimeout) {
            await OS.refreshInstanceOwn6B(instanceId);
          }
          if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
          if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
          return {
            ok: false,
            errorCode: errCode,
            httpStatus: httpStatus || (isConflict ? 409 : isTimeout ? 504 : 0),
            isConflict: isConflict,
            isGatewayTimeout: isTimeout,
            reason: normErr.reason || normErr.message || "RPC_ERROR",
            errorMessage: errMsg,
            state: OS.getInstanceOwn6BState(instanceId)
          };
        }
      } else if (
        rpcRes &&
        rpcRes.data &&
        typeof rpcRes.data === "object" &&
        !Array.isArray(rpcRes.data) &&
        (rpcRes.data.instanceId || rpcRes.data.instance_id)
      ) {
        if (rpcRes.data.idempotentReplay || Number(rpcRes.data.versao)<Number(st.instance6BStates?.[instanceId]?.versao || 0)) {
          await OS.refreshInstanceOwn6B(instanceId);
          return {ok:false,idempotentReplay:!!rpcRes.data.idempotentReplay,reason:"RECONCILED",errorMessage:"Estado reconciliado. Confira o 6B."};
        }
        var syncedRpcState = OS.syncInstanceDataFromOwn6BState(inst, rpcRes.data);
        if (!syncedRpcState) return {ok: false, reason: "INVALID_RPC_SNAPSHOT", errorCode: "55000"};
        st.instance6BFeedback[instanceId] = {
          text: rpcSpec.successMessage || "",
          isError: false
        };
        if (
          (cmdType === "ROLL_INITIAL" || cmdType === "RENEW") &&
          OS.resolveCombatantOperationalInfo &&
          OS.resolveIndividual6BInitiative
        ) {
          var opInfo = OS.resolveCombatantOperationalInfo(inst);
          if (opInfo && opInfo.operationalMode === "full_sheet" && opInfo.kind !== "bestiary_monster") {
            inst.data.iniciativa = String(OS.resolveIndividual6BInitiative(inst.data, { fromChambersOnly: true }));
            inst.data._initiativeFrom6B = true;
            OS.syncSceneTokenInitiative(inst);
          }
        }
        if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
        if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
        OS.scheduleMesaSceneSave();
        return {
          ok: true,
          idempotentReplay: !!rpcRes.data.idempotentReplay,
          opId: opId,
          versionBefore: expectedVer,
          versionAfter: syncedRpcState.versao,
          consumedIndices: rpcRes.data.consumedIndices || [],
          consumedValues: rpcRes.data.consumedValues || [],
          consumedBonus: rpcRes.data.consumedBonus || 0,
          state: OS.getInstanceOwn6BState(instanceId)
        };
      }
    }

    if (st.mesaId || command.requireRemote) {
      return { ok: false, reason: "RPC_UNAVAILABLE", errorCode: "55000", errorMessage: "Não foi possível confirmar a operação na mesa." };
    }
    // Projeção local usando o contrato puro XER-05/XER-06
    var latestState = (st.instance6BStates && st.instance6BStates[instanceId]) || curState;
    var localCmd = Object.assign({}, command, {
      opId: opId,
      expectedVersion: expectedVer
    });
    if ((cmdType === "ROLL_INITIAL" || cmdType === "RENEW") && !Array.isArray(localCmd.rolls)) {
      localCmd.rolls = latestState.dados.map(function (sides, idx) {
        if (latestState.bloqueados.indexOf(idx) >= 0) return 1;
        return OS.generateDiceResult
          ? OS.generateDiceResult("d" + sides)
          : Math.floor(Math.random() * sides) + 1;
      });
    }

    var proj = OS.validateAndProjectOwn6BInstanceCommand(latestState, localCmd);
    if (!proj.ok) {
      var localErrMsg = formatInstance6BError({ code: proj.errorCode, reason: proj.reason }, cmdType);
      st.instance6BFeedback[instanceId] = { text: localErrMsg, isError: true };
      if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
      if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
      return Object.assign({}, proj, {
        errorMessage: localErrMsg,
        state: OS.getInstanceOwn6BState(instanceId)
      });
    }

    OS.syncInstanceDataFromOwn6BState(inst, proj.state);
    st.instance6BFeedback[instanceId] = {
      text: rpcSpec && rpcSpec.successMessage ? rpcSpec.successMessage : "",
      isError: false
    };
    if (
      (cmdType === "ROLL_INITIAL" || cmdType === "RENEW") &&
      OS.resolveCombatantOperationalInfo &&
      OS.resolveIndividual6BInitiative
    ) {
      var opInfoLocal = OS.resolveCombatantOperationalInfo(inst);
      if (opInfoLocal && opInfoLocal.operationalMode === "full_sheet" && opInfoLocal.kind !== "bestiary_monster") {
        inst.data.iniciativa = String(OS.resolveIndividual6BInitiative(inst.data, { fromChambersOnly: true }));
        inst.data._initiativeFrom6B = true;
        OS.syncSceneTokenInitiative(inst);
      }
    }
    if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
    if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
    OS.scheduleMesaSceneSave();
    return Object.assign({}, proj, {
      state: OS.getInstanceOwn6BState(instanceId)
    });
  } catch (e) {
    st.instance6BFeedback[instanceId]={text:"Pedido sem confirmação. Reconcilie a instância.",isError:true};
    return {ok:false,errorMessage:st.instance6BFeedback[instanceId].text};
  } finally {
    if (st && st.instance6BBusy) {
      st.instance6BBusy[instanceId] = false;
    }
  }
};

OS.rollInstanceOwn6B = async function (instanceId, options) {
  options = options || {};
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "ROLL_INITIAL",
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      rolls: options.rolls
    },
    {
      name: "rolar_6b_instancia",
      args: {},
      successMessage: "6B da instância rolado com sucesso."
    }
  );
};

OS.consumeInstanceOwn6B = async function (instanceId, indices, options) {
  options = options || {};
  var cleanIndices = Array.isArray(indices)
    ? indices.map(function (i) { return Number(i); })
    : [];
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "CONSUME",
      requireRemote: options.requireRemote === true,
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      indices: cleanIndices
    },
    {
      name: "consumir_6b_instancia",
      args: { p_indices: cleanIndices },
      successMessage: "Dados consumidos (" + cleanIndices.length + ")."
    }
  );
};

OS.applyDamageInstanceOwn6B = async function (instanceId, damagePoints, chosenIndices, options) {
  options = options || {};
  if (!Number.isSafeInteger(damagePoints) || damagePoints < 1 || !Array.isArray(chosenIndices) ||
      !chosenIndices.length || !chosenIndices.every(Number.isInteger) || new Set(chosenIndices).size !== chosenIndices.length) {
    return {ok: false, errorCode: "22023", reason: "INVALID_DEFENDER_DAMAGE_CHOICE"};
  }
  const cleanChosen = chosenIndices.slice();
  const dmg = damagePoints;
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "APPLY_DAMAGE",
      requireRemote: options.requireRemote === true,
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      damagePoints: dmg,
      chosenIndices: cleanChosen
    },
    {
      name: "aplicar_dano_6b_instancia",
      args: {
        p_dano: dmg,
        p_indices_escolhidos: cleanChosen
      },
      successMessage: "Dano aplicado: " + cleanChosen.length + " dado(s) bloqueado(s)."
    }
  );
};

OS.healDamageInstanceOwn6B = async function (instanceId, healedIndices, options) {
  options = options || {};
  if (!Array.isArray(healedIndices) || !healedIndices.length || !healedIndices.every(Number.isInteger) ||
      new Set(healedIndices).size !== healedIndices.length) return {ok:false, errorCode:"22023", reason:"INVALID_HEAL_INDICES"};
  const cleanHeal = healedIndices.slice();
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "HEAL_DAMAGE",
      requireRemote: options.requireRemote === true,
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      healedIndices: cleanHeal
    },
    {
      name: "curar_dano_6b_instancia",
      args: { p_indices_curados: cleanHeal },
      successMessage: "Dano curado: " + cleanHeal.length + " dado(s) desbloqueado(s)."
    }
  );
};

OS.setFatigueInstanceOwn6B = async function (instanceId, newFatigue, options) {
  options = options || {};
  var fat = Math.trunc(Number(newFatigue));
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "SET_FATIGUE",
      requireRemote: options.requireRemote === true,
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      fatigue: fat
    },
    {
      name: "ajustar_fadiga_6b_instancia",
      args: { p_nova_fadiga: fat },
      successMessage: "Fadiga atualizada para " + fat + " (redução automática aplicada nos maiores dados)."
    }
  );
};

OS.renewInstanceOwn6B = async function (instanceId, options) {
  options = options || {};
  var applyFatigue = options.applyFatigue !== false;
  return OS.executeInstanceOwn6BCommand(
    instanceId,
    {
      type: "RENEW",
      expectedVersion: options.expectedVersion,
      opId: options.opId,
      rolls: options.rolls,
      applyFatigue: applyFatigue
    },
    {
      name: "renovar_6b_instancia",
      args: { p_aplicar_fadiga: applyFatigue },
      successMessage: "6B renovado (+1 Fadiga aplicada automaticamente)."
    }
  );
};

OS.toggleSelectInstance6BChamber = function (instanceId, chamberIndex) {
  var st = OS.activeMesaState;
  if (!st || !st.isMestre || !instanceId) return [];
  var state = OS.getInstanceOwn6BState(instanceId);
  if (!state || !state.enabled) return [];
  var idx = Number(chamberIndex);
  if (
    !Number.isInteger(idx) ||
    idx < 0 ||
    idx >= state.dados.length ||
    state.usados.indexOf(idx) >= 0 ||
    state.bloqueados.indexOf(idx) >= 0 ||
    Number(state.resultados[idx]) <= 0
  ) {
    return (st.instance6BSelected && st.instance6BSelected[instanceId]) || [];
  }
  st.instance6BSelected = st.instance6BSelected || {};
  var list = Array.isArray(st.instance6BSelected[instanceId])
    ? st.instance6BSelected[instanceId].slice()
    : [];
  var pos = list.indexOf(idx);
  if (pos >= 0) list.splice(pos, 1);
  else list.push(idx);
  list.sort(function (a, b) { return a - b; });
  st.instance6BSelected[instanceId] = list;
  if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  return list;
};

/* ─── Modal de Escolha dos Dados Perdidos pelo Defensor (XER-06) ─── */

var defenderDamageModalState = {
  instanceId: null,
  damagePoints: 1,
  selectedIndices: [],
  onConfirmed: null
};

function renderDefenderDamageModalUi() {
  var modal = OS.$("defender-damage-modal");
  if (!modal) return;
  var grid = OS.$("defender-damage-dice-grid");
  var hint = OS.$("defender-damage-modal-hint");
  var confirmBtn = OS.$("defender-damage-confirm");
  var ptsInp = OS.$("defender-damage-points-input");

  const { sheet, instanceId } = defenderDamageModalState;
  var state = sheet ? sheet.read() : OS.getInstanceOwn6BState(instanceId);
  if (!state || !state.enabled) {
    if (grid) grid.innerHTML = "";
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  var n = state.dados.length;
  var intactIndices = eligibleDamageIndices(n, state.bloqueados);
  var maxDmg = Math.max(1, intactIndices.length);
  var dmgPts = Math.max(1, Math.min(15, parseInt(ptsInp ? ptsInp.value : defenderDamageModalState.damagePoints, 10) || 1));
  defenderDamageModalState.damagePoints = dmgPts;
  var required = Math.min(dmgPts, intactIndices.length);

  defenderDamageModalState.selectedIndices = (defenderDamageModalState.selectedIndices || []).filter(function (idx) {
    return intactIndices.indexOf(idx) >= 0;
  }).slice(0, required);

  if (grid) {
    grid.innerHTML = "";
    state.dados.forEach(function (sides, idx) {
      var isDamaged = state.bloqueados.indexOf(idx) >= 0;
      var isSel = defenderDamageModalState.selectedIndices.indexOf(idx) >= 0;
      var isSpent = state.consumidos.indexOf(idx) >= 0;
      var isFatZero = state.zeradosPorFadiga.indexOf(idx) >= 0;
      var valTxt = state.resultados.length === n ? String(state.resultados[idx]) : "—";

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "defender-die-choice-btn" +
        (isSel ? " selected" : "") +
        (isDamaged ? " is-already-damaged" : "");
      btn.dataset.dieIndex = String(idx);
      btn.disabled = isDamaged || (!isSel && defenderDamageModalState.selectedIndices.length >= required);
      btn.innerHTML =
        "<strong>#" + (idx + 1) + " (d" + sides + ")</strong>" +
        "<span>" + (isDamaged ? "✕ Bloqueado" : "Valor: " + escHtml(valTxt)) + "</span>" +
        "<small>" +
        (isDamaged
          ? "Dano anterior"
          : isFatZero
          ? "Zerado (Fadiga)"
          : isSpent
          ? "Consumido"
          : "Disponível") +
        "</small>";
      btn.addEventListener("click", function () {
        if (isDamaged) return;
        var cur = defenderDamageModalState.selectedIndices.slice();
        var p = cur.indexOf(idx);
        if (p >= 0) cur.splice(p, 1);
        else if (cur.length < required) cur.push(idx);
        cur.sort(function (a, b) { return a - b; });
        defenderDamageModalState.selectedIndices = cur;
        renderDefenderDamageModalUi();
      });
      grid.appendChild(btn);
    });
  }

  var ready = required > 0 && defenderDamageModalState.selectedIndices.length === required;
  if (confirmBtn) confirmBtn.disabled = !ready;
  if (hint) {
    if (intactIndices.length === 0) {
      hint.textContent = "Todos os dados desta instância já estão bloqueados por dano.";
    } else {
      hint.textContent =
        "Selecionados: " +
        defenderDamageModalState.selectedIndices.length +
        " / " +
        required +
        " dado(s) intacto(s) a perder.";
    }
  }
  if (ptsInp) {
    ptsInp.max = String(maxDmg);
  }
}

OS.openSheetDamageChoice = function (points, read, apply, onConfirmed) {
  return openDamageChoice(null, points, onConfirmed, { read, apply });
};

OS.openDefenderDamageModal = function (instanceId, initialDamagePoints, onConfirmed) {
  if (!isUserAuthorizedForInstance6B(instanceId, "defender")) return false;
  return openDamageChoice(instanceId, initialDamagePoints, onConfirmed, null);
};

function openDamageChoice(instanceId, initialDamagePoints, onConfirmed, sheet) {
  var modal = OS.$("defender-damage-modal");
  if (!modal) return false;
  var inst = !sheet && OS.getSceneCreatureById(instanceId);
  var state = sheet ? sheet.read() : OS.getInstanceOwn6BState(instanceId);
  if ((!sheet && !inst) || !state?.enabled || defenderDamageModalState.busy) return false;
  defenderDamageModalState.sheet = sheet;
  defenderDamageModalState.payload = null;
  defenderDamageModalState.version = state.versao;
  defenderDamageModalState.room = OS.activeMesaState?.mesaId;
  defenderDamageModalState.opId = generateUuidV4();

  defenderDamageModalState.instanceId = instanceId;
  defenderDamageModalState.damagePoints = Math.max(1, Math.min(15, parseInt(initialDamagePoints || 1, 10) || 1));
  defenderDamageModalState.selectedIndices = [];
  defenderDamageModalState.onConfirmed = typeof onConfirmed === "function" ? onConfirmed : null;

  var titleEl = OS.$("defender-damage-modal-title");
  if (titleEl) {
    titleEl.textContent = "Escolha do Defensor — " + (inst?.name || inst?.data?.nome || "Ficha");
  }
  var ptsInp = OS.$("defender-damage-points-input");
  if (ptsInp) {
    ptsInp.disabled = !!sheet;
    ptsInp.value = String(defenderDamageModalState.damagePoints);
    if (!ptsInp._bound) {
      ptsInp._bound = true;
      ptsInp.addEventListener("input", function () {
        renderDefenderDamageModalUi();
      });
      ptsInp.addEventListener("change", function () {
        renderDefenderDamageModalUi();
      });
    }
  }
  var cancelBtn = OS.$("defender-damage-cancel");
  if (cancelBtn && !cancelBtn._bound) {
    cancelBtn._bound = true;
    cancelBtn.addEventListener("click", function () {
      OS.closeDefenderDamageModal();
    });
  }
  var confirmBtn = OS.$("defender-damage-confirm");
  if (confirmBtn && !confirmBtn._bound) {
    confirmBtn._bound = true;
    confirmBtn.addEventListener("click", function () {
      OS.confirmDefenderDamageModal();
    });
  }

  renderDefenderDamageModalUi();
  modal.classList.add("open");
  return true;
};

OS.closeDefenderDamageModal = function () {
  var modal = OS.$("defender-damage-modal");
  if (defenderDamageModalState.busy) return;
  if (modal) modal.classList.remove("open");
  defenderDamageModalState.sheet = null;
  defenderDamageModalState.instanceId = null;
  defenderDamageModalState.selectedIndices = [];
  defenderDamageModalState.onConfirmed = null;
};

OS.confirmDefenderDamageModal = async function () {
  var instId = defenderDamageModalState.instanceId;
  const sheet = defenderDamageModalState.sheet;
  if ((!instId && !sheet) || defenderDamageModalState.busy || defenderDamageModalState.room !== OS.activeMesaState?.mesaId) return null;
  var dmg = defenderDamageModalState.damagePoints;
  var chosen = defenderDamageModalState.selectedIndices.slice();
  var cb = defenderDamageModalState.onConfirmed;
  const state = sheet ? sheet.read() : OS.getInstanceOwn6BState(instId);
  const payload = JSON.stringify([dmg, chosen]);
  const retry = !sheet && defenderDamageModalState.payload === payload;
  if (!state || (!retry && !validateDamageChoice(state.dados.length, state.bloqueados, dmg, chosen).ok)) return null;
  if (!sheet && !isUserAuthorizedForInstance6B(instId, "defender")) return null;
  if (defenderDamageModalState.payload !== payload) defenderDamageModalState.opId = generateUuidV4();
  defenderDamageModalState.payload = payload;
  defenderDamageModalState.busy = true;
  let res;
  try {
    res = sheet ? await sheet.apply(dmg, chosen) : await OS.applyDamageInstanceOwn6B(instId, dmg, chosen, {
      expectedVersion: defenderDamageModalState.version, opId: defenderDamageModalState.opId, requireRemote: true
    });
  } catch {
    res = {ok: false, errorMessage: "Sem confirmação da mesa. Retome a mesma escolha para consultar a operação."};
  } finally { defenderDamageModalState.busy = false; }
  if (res && res.ok) {
    OS.closeDefenderDamageModal();
    if (cb) cb(res);
  } else {
    var hint = OS.$("defender-damage-modal-hint");
    if (hint && res && res.errorMessage) {
      hint.textContent = res.errorMessage;
    }
  }
  return res;
};



/**
 * Resolve o orçamento de ações inicial (COM-06) para qualquer item de combate,
 * token, instância de cena, NPC da mesa ou ficha de jogador, usando apenas a
 * iniciativa vigente da rodada e sem depender do DOM.
 */
OS.computeCombatantTurnBudget = function (targetOrItem, roundNum, options) {
  options = options || {};
  var st = OS.activeMesaState || {};
  var raw = targetOrItem && typeof targetOrItem === "object" ? targetOrItem : {};
  var combatantId = null;
  var sheetData = null;
  var opInfo = null;
  var linkedToken = null;
  var sceneInst = null;
  var playerRow = null;

  if (raw.token_id || (raw.id && raw.owner_ref !== undefined && raw.owner_type)) {
    combatantId = String(raw.token_id || raw.id);
    if (Array.isArray(st.mesaTokens)) {
      linkedToken =
        st.mesaTokens.find(function (t) {
          return t && String(t.id) === combatantId;
        }) || null;
    }
    var oType = raw.owner_type || (linkedToken && linkedToken.owner_type);
    var oRef = raw.owner_ref !== undefined ? raw.owner_ref : linkedToken && linkedToken.owner_ref;
    if (oType === "player") {
      if (Array.isArray(st.playerSheets)) {
        playerRow =
          st.playerSheets.find(function (r) {
            return r && String(r.id) === String(oRef);
          }) || null;
      }
      sheetData = (playerRow && playerRow.dados) || null;
      opInfo = OS.resolveCombatantOperationalInfo(
        playerRow || { dados: { tipo_ficha: "jogador", freeEdit: false } },
        { ownerType: "player", isPlayer: true }
      );
    } else {
      if (Array.isArray(st.sceneCreatures)) {
        sceneInst =
          st.sceneCreatures.find(function (c) {
            return c && String(c.instanceId) === String(oRef);
          }) || null;
      }
      sheetData = (sceneInst && sceneInst.data) || null;
      opInfo = sceneInst
        ? OS.resolveCombatantOperationalInfo(sceneInst)
        : OS.resolveCombatantOperationalInfo(linkedToken || raw);
    }
  } else if (raw.instanceId) {
    if (Array.isArray(st.mesaTokens)) {
      linkedToken =
        st.mesaTokens.find(function (t) {
          return t && t.owner_type === "creature" && String(t.owner_ref) === String(raw.instanceId);
        }) || null;
    }
    combatantId =
      options.preferTokenId && linkedToken
        ? String(linkedToken.id)
        : String(raw.instanceId);
    sheetData = raw.data || null;
    opInfo = OS.resolveCombatantOperationalInfo(raw);
  } else if (raw.dados) {
    combatantId = raw.id ? String(raw.id) : options.combatantId || null;
    sheetData = raw.dados;
    opInfo = OS.resolveCombatantOperationalInfo(raw, options);
  } else {
    combatantId = options.combatantId || null;
    sheetData = raw.data || raw;
    opInfo = OS.resolveCombatantOperationalInfo(raw, options);
  }

  var currentInit =
    options.currentInitiative !== undefined
      ? OS.normalizeMesaInitiative(options.currentInitiative)
      : raw.currentInitiative !== undefined
      ? OS.normalizeMesaInitiative(raw.currentInitiative)
      : raw.iniciativa !== undefined
      ? OS.normalizeMesaInitiative(raw.iniciativa)
      : linkedToken && linkedToken.iniciativa !== undefined &&
        (opInfo.kind !== "player" && opInfo.operationalMode !== "full_sheet")
      ? OS.normalizeMesaInitiative(linkedToken.iniciativa)
      : (opInfo.kind === "player" || opInfo.operationalMode === "full_sheet") && sheetData
      ? OS.resolveIndividual6BInitiative(sheetData)
      : linkedToken && linkedToken.iniciativa !== undefined
      ? OS.normalizeMesaInitiative(linkedToken.iniciativa)
      : 0;

  // Para full_sheet fora do combate (ou sem valor no token), garante leitura do 6B se token/item = 0 e sheetData > 0
  if (
    options.currentInitiative === undefined &&
    raw.currentInitiative === undefined &&
    (opInfo.kind === "player" || opInfo.operationalMode === "full_sheet") &&
    currentInit === 0 &&
    sheetData
  ) {
    var derived6B = OS.resolveIndividual6BInitiative(sheetData);
    if (derived6B !== 0) currentInit = derived6B;
  }

  var rNum =
    roundNum !== undefined && roundNum !== null
      ? roundNum
      : (st.combateAtivo && st.combateAtivo.round) || 1;

  if (typeof computeTurnActionBudget === "function") {
    return computeTurnActionBudget({
      combatantId: combatantId,
      round: rNum,
      kind: opInfo.kind,
      operationalMode: opInfo.operationalMode,
      isOfficialMonster: opInfo.isOfficialMonster,
      currentInitiative: currentInit,
      sheetData: sheetData,
      conditions: options.conditions,
      isOverloaded: options.isOverloaded,
      overloadBonusPenalty: options.overloadBonusPenalty,
      inTotalCover: options.inTotalCover,
      fixedActions: options.fixedActions
    });
  }

  // Fallback seguro quando importado sem ./rules/index.js (ex.: harnesses Node vm isolados)
  if (opInfo.operationalMode === null && opInfo.kind !== "player" && !opInfo.isOfficialMonster) {
    return { combatantId: combatantId, round: rNum, kind: opInfo.kind, operationalMode: null, currentInitiative: currentInit, budgetDefined: false, pendingReason: "legacy_npc_operational_mode_unset", initialBudget: null, availableActions: null, ledger: [] };
  }
  if (opInfo.isOfficialMonster || opInfo.kind === "bestiary_monster") {
    return { combatantId: combatantId, round: rNum, kind: "bestiary_monster", operationalMode: opInfo.operationalMode || "creature_mode", currentInitiative: currentInit, budgetDefined: false, pendingReason: "bestiary_monster_fixed_actions_undefined", initialBudget: null, availableActions: null, ledger: [] };
  }
  if (opInfo.operationalMode === "creature_mode") {
    return { combatantId: combatantId, round: rNum, kind: opInfo.kind, operationalMode: "creature_mode", currentInitiative: currentInit, budgetDefined: true, pendingReason: null, baseActions: 1, bonusActionsRaw: 0, initialBudget: 1, availableActions: 1, ledger: [] };
  }
  var fallbackBonus = Math.floor(Math.max(0, currentInit) / 5);
  return { combatantId: combatantId, round: rNum, kind: opInfo.kind, operationalMode: "full_sheet", currentInitiative: currentInit, budgetDefined: true, pendingReason: null, baseActions: 1, bonusActionsRaw: fallbackBonus, initialBudget: 1 + fallbackBonus, availableActions: 1 + fallbackBonus, ledger: [] };
};

function sanitizeNpcsMesaListInPlace(list) {
  var anyMutated = false;
  if (!Array.isArray(list)) return false;
  list.forEach(function (item) {
    if (item && item.data && typeof item.data === "object") {
      var san = OS.sanitizeCreature6BData(item.data);
      if (san.mutated) anyMutated = true;
    }
  });
  return anyMutated;
}

OS.getCurrentUserId = async function () {
  if (OS.authSession && OS.authSession.userId) {
    return OS.authSession.userId;
  }
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (client && client.auth && client.auth.getUser) {
    try {
      var res = await client.auth.getUser();
      if (res && res.data && res.data.user && res.data.user.id) {
        if (OS.authSession) OS.authSession.userId = res.data.user.id;
        return res.data.user.id;
      }
    } catch (e) {
      /* ignore */
    }
  }
  return null;
};

async function ensureUsuarioProfile() {
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!client || !uid) return null;
  var email = (OS.authSession && OS.authSession.email) || "";
  var username =
    (OS.authSession && OS.authSession.username) ||
    (email ? email.split("@")[0] : "usuario_" + uid.slice(0, 6));
  try {
    await client.from("usuarios").upsert(
      {
        id: uid,
        email: email || username + "@darkwest.local",
        username: username + "_" + uid.slice(0, 4)
      },
      { onConflict: "id", ignoreDuplicates: true }
    );
  } catch (e) {
    /* ignore */
  }
  return uid;
}

/* ─── 1. Listagem, Criação e Entrada em Mesas (#home-panel-mesas) ─── */

OS.readAccessibleMesa = async function (mesaId) {
  var client = OS.getSupabaseClient();
  var res = await client.rpc("listar_mesas_acessiveis", { p_mesa_id: mesaId });
  if (res.error) return res;
  var mesa = (res.data || [])[0];
  if (!mesa) return { data: null, error: { code:"42501", message: "Mesa não encontrada ou acesso negado" } };
  if (String(mesa.mestre_id) === String(await OS.getCurrentUserId())) {
    return client.from("mesas").select("*").eq("id", mesaId).single();
  }
  return { data: mesa, error: null };
};

OS.getSceneToken = function (instanceId) {
  return (OS.activeMesaState.mesaTokens || []).find(function (t) {
    return t.owner_type === "creature" && String(t.owner_ref) === String(instanceId);
  });
};

OS.getPlayerSceneToken = function (fichaId) {
  return (OS.activeMesaState.mesaTokens || []).find(function (t) {
    return t.owner_type === "player" && String(t.owner_ref) === String(fichaId);
  }) || null;
};

OS.appendTokenVisibilityButton = function (container, token) {
  if (!container || !OS.activeMesaState.isMestre) return;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-secondary btn-small mesa-token-visibility";
  btn.textContent = token && token.visible_to_players ? "🙈 Ocultar dos Players" : "👁 Mostrar aos Players";
  btn.disabled = !token;
  btn.title = token ? "Visibilidade no mapa dos outros jogadores" : "Coloque esta criatura em cena primeiro";
  btn.addEventListener("click", async function (ev) {
    ev.stopPropagation();
    if (!token || btn.disabled) return;
    btn.disabled = true;
    var mesaId = OS.activeMesaState.mesaId;
    try {
      var res = await OS.getSupabaseClient().rpc("definir_visibilidade_token", {
        p_token_id: token.id, p_visible: !token.visible_to_players
      });
      if (res.error) throw res.error;
      if (OS.activeMesaState.mesaId !== mesaId) return;
      await OS.loadMesaTokens(mesaId);
      OS.renderMesaFloatingPopups();
    } catch (err) {
      alert("Não foi possível alterar a visibilidade: " + (err.message || err));
    } finally { btn.disabled = false; }
  });
  container.appendChild(btn);
};

OS.fetchUserMesas = async function () {
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!client || !uid) {
    return { gmTables: [], playerTables: [] };
  }

  var mesasRes = await client.rpc("listar_mesas_acessiveis", {});
  var membrosRes = await client
    .from("membros_mesa")
    .select("*")
    .eq("usuario_id", uid);

  var mesas = (mesasRes && Array.isArray(mesasRes.data)) ? mesasRes.data : [];
  var membros = (membrosRes && Array.isArray(membrosRes.data)) ? membrosRes.data : [];
  var membroByMesa = {};
  membros.forEach(function (m) {
    if (m && m.mesa_id) membroByMesa[m.mesa_id] = m;
  });

  var gmTables = [];
  var playerTables = [];

  mesas.forEach(function (mesa) {
    var membro = membroByMesa[mesa.id] || null;
    var isMestre = mesa.mestre_id === uid;
    var entry = {
      id: mesa.id,
      nome: mesa.nome || "Mesa sem nome",
      descricao: mesa.descricao || "",
      sistema: mesa.sistema || "Dark West",
      mestre_id: mesa.mestre_id,
      codigo_convite: mesa.codigo_convite || "",
      mapa_url: mesa.mapa_url || "",
      npcs_mesa: Array.isArray(mesa.npcs_mesa) ? mesa.npcs_mesa : [],
      grid_cols: parseInt(String(mesa.grid_cols || 24), 10) || 24,
      cena_ativa: mesa.cena_ativa,
      versao_cena_6b: mesa.versao_cena_6b,
      created_at: mesa.created_at,
      membro: membro,
      isMestre: isMestre,
      papel: isMestre ? "GM" : "Player"
    };
    if (isMestre) {
      gmTables.push(entry);
    } else {
      playerTables.push(entry);
    }
  });

  return { gmTables: gmTables, playerTables: playerTables };
};

function buildRealMesaCard(entry) {
  var card = document.createElement("article");
  card.className =
    "mesa-card " + (entry.isMestre ? "mesa-card-gm" : "mesa-card-player");
  card.dataset.mesaId = entry.id;
  card.style.cursor = "pointer";

  var topRow = document.createElement("div");
  topRow.className = "mesa-card-top";

  var title = document.createElement("h3");
  title.className = "mesa-card-title";
  title.textContent = entry.nome;

  var badge = document.createElement("span");
  badge.className =
    "mesa-role-badge " + (entry.isMestre ? "badge-gm" : "badge-player");
  badge.textContent = entry.isMestre ? "Mestre" : "Jogador";

  topRow.appendChild(title);
  topRow.appendChild(badge);

  var infoRow = document.createElement("div");
  infoRow.className = "mesa-card-info";

  if (entry.codigo_convite) {
    var codeTag = document.createElement("span");
    codeTag.className = "mesa-info-pill";
    codeTag.textContent = "Código: " + entry.codigo_convite;
    infoRow.appendChild(codeTag);
  }

  var sysTag = document.createElement("span");
  sysTag.className = "mesa-info-pill";
  sysTag.textContent = entry.sistema || "Dark West";
  infoRow.appendChild(sysTag);

  var footerRow = document.createElement("div");
  footerRow.className = "mesa-card-footer";

  var detail = document.createElement("span");
  detail.className = "mesa-card-meta";
  detail.textContent = entry.descricao || "Clique para entrar na mesa";

  var footerActions = document.createElement("div");
  footerActions.style.display = "flex";
  footerActions.style.alignItems = "center";
  footerActions.style.gap = "8px";

  if (entry.isMestre) {
    var delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-secondary btn-small btn-excluir-mesa-card";
    delBtn.textContent = "Excluir Mesa";
    delBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      OS.confirmDeleteMesa(entry.id, entry.nome);
    });
    footerActions.appendChild(delBtn);
  }

  var openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "btn btn-danger btn-small btn-entrar-mesa-card";
  openBtn.textContent = "Abrir Mesa";
  openBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    OS.openMesa(entry.id);
  });
  footerActions.appendChild(openBtn);

  footerRow.appendChild(detail);
  footerRow.appendChild(footerActions);

  card.appendChild(topRow);
  card.appendChild(infoRow);
  card.appendChild(footerRow);

  card.addEventListener("click", function () {
    OS.openMesa(entry.id);
  });

  return card;
}

OS.confirmDeleteMesa = function (mesaId, mesaNome) {
  if (!mesaId) return;
  var existing = document.getElementById("modal-delete-mesa");
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  var overlay = document.createElement("div");
  overlay.id = "modal-delete-mesa";
  overlay.className = "modal-overlay open";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "modal-delete-mesa-title");

  var safeName = escHtml(mesaNome || "esta mesa");
  overlay.innerHTML =
    '<div class="modal-box">' +
    '<p id="modal-delete-mesa-title">Tem certeza que deseja excluir a mesa ' +
    safeName +
    "? Esta ação não pode ser desfeita.</p>" +
    '<div class="modal-actions">' +
    '<button type="button" class="btn btn-danger" id="modal-delete-mesa-confirm">Excluir Mesa</button>' +
    '<button type="button" class="btn btn-secondary" id="modal-delete-mesa-cancel">Cancelar</button>' +
    "</div></div>";

  document.body.appendChild(overlay);

  var closeModal = function () {
    overlay.classList.remove("open");
    if (overlay.parentNode) {
      overlay.parentNode.removeChild(overlay);
    }
  };

  var btnConfirm = document.getElementById("modal-delete-mesa-confirm");
  var btnCancel = document.getElementById("modal-delete-mesa-cancel");

  if (btnConfirm) {
    btnConfirm.addEventListener("click", async function () {
      btnConfirm.disabled = true;
      try {
        await OS.deleteMesa(mesaId);
      } finally {
        closeModal();
      }
    });
  }

  if (btnCancel) {
    btnCancel.addEventListener("click", function () {
      closeModal();
    });
  }

  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) closeModal();
  });
};

OS.deleteMesa = async function (mesaId) {
  if (!mesaId) return false;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!client || !uid) return false;

  // Só limpar os espelhos após confirmar a mesa efetivamente excluída.
  // O banco já faz ON DELETE SET NULL na coluna fichas.mesa_id para todos os jogadores.
  var delRes = await client
    .from("mesas")
    .delete()
    .eq("id", mesaId).eq("mestre_id",uid).select("id").maybeSingle();

  if (delRes?.error || delRes?.data?.id!==mesaId || OS.authSession?.userId!==uid) {
    OS.showToast?.("Exclusão não confirmada. Confira a mesa antes de tentar novamente.","error");
    return false;
  }

  // Limpa o espelho local da cena da mesa excluída
  try {
    localStorage.removeItem(getSceneLocalStorageKey(mesaId));
  } catch (e) {
    /* ignore */
  }

  // Limpa dados.mesa_id nas fichas próprias no Supabase caso o JSONB ainda guardasse o ID antigo
  try {
    var ownFichas = await client
      .from("fichas")
      .select("id,usuario_id,dados,mesa_id,created_at,updated_at")
      .eq("usuario_id", uid)
      .is("mesa_id", null);
    if (ownFichas && Array.isArray(ownFichas.data)) {
      for (var rIdx = 0; rIdx < ownFichas.data.length; rIdx++) {
        var r = ownFichas.data[rIdx];
        if (r?.usuario_id===uid && r.mesa_id===null && OS.authSession?.userId===uid &&
            r.dados && (r.dados.mesa_id === mesaId || r.dados.mesaId === mesaId)) {
          var updatedDados = deepClone(r.dados);
          delete updatedDados.mesa_id;
          delete updatedDados.mesaId;
          const result=await writeSheet(client,r,updatedDados);
          if(result.error || !confirmedSheet(result.data,r,updatedDados))
            OS.showToast?.("Confira o vínculo da ficha. A limpeza não foi confirmada.","error");
        }
      }
    }
  } catch (e) {
    OS.showToast?.("Confira o vínculo. A limpeza da ficha não foi confirmada.","error");
  }

  // Limpa dados.mesa_id no cache local de personagens
  if (OS.listCharacters && OS.loadCharacterFile && OS.saveCharacterFile) {
    try {
      var chars = (await OS.listCharacters()) || [];
      for (var i = 0; i < chars.length; i++) {
        var item = chars[i];
        var payload = null;
        try {
          payload = await OS.loadCharacterFile(item.filename);
        } catch (readErr) {
          payload = null;
        }
        if (!payload || payload.meta?.usuario_id && payload.meta.usuario_id!==uid) continue;
        if(OS.authSession?.userId!==uid)return false;
        var currentMesaId = OS.getCharacterMesaId ? OS.getCharacterMesaId(payload, item) : null;
        if (currentMesaId === String(mesaId)) {
          if (payload.meta && typeof payload.meta === "object") {
            delete payload.meta.mesa_id;
            delete payload.meta.mesaId;
          }
          var dataObj = OS.unwrapCharacterPayload ? OS.unwrapCharacterPayload(payload) : payload.data;
          if (dataObj && typeof dataObj === "object") {
            delete dataObj.mesa_id;
            delete dataObj.mesaId;
          }
          await OS.saveCharacterFile(item.filename, payload);
        }
      }
    } catch (localErr) {
      console.warn("[deleteMesa] Falha ao limpar mesa_id local:", localErr);
    }
  }

  await OS.renderMesasList();
  if (OS.renderCharactersList) {
    await OS.renderCharactersList();
  }
  return true;
};

OS.renderMesasList = async function () {
  var gmGrid = OS.$("mesas-gm-grid");
  var playerGrid = OS.$("mesas-player-grid");
  if (!gmGrid && !playerGrid) return;

  try {
    var res = await OS.fetchUserMesas();
    if (gmGrid) {
      gmGrid.innerHTML = "";
      if (!res.gmTables.length) {
        gmGrid.innerHTML =
          '<p class="characters-empty">Nenhuma mesa onde você é Mestre. Clique em "Criar Mesa".</p>';
      } else {
        res.gmTables.forEach(function (entry) {
          gmGrid.appendChild(buildRealMesaCard(entry));
        });
      }
    }
    if (playerGrid) {
      playerGrid.innerHTML = "";
      if (!res.playerTables.length) {
        playerGrid.innerHTML =
          '<p class="characters-empty">Nenhuma mesa onde você participa como Jogador. Use "Entrar com Código".</p>';
      } else {
        res.playerTables.forEach(function (entry) {
          playerGrid.appendChild(buildRealMesaCard(entry));
        });
      }
    }
  } catch (err) {
    console.error("[mesaScreen] Erro ao carregar mesas:", err);
  }
};

OS.createMesa = async function (nomeArg, descricaoArg) {
  var nome =
    nomeArg !== undefined
      ? String(nomeArg).trim()
      : window.prompt("Nome da nova Mesa:");
  if (!nome) return null;

  var descricao =
    descricaoArg !== undefined ? String(descricaoArg).trim() : "";

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await ensureUsuarioProfile();
  if (!client || !uid) {
    alert("Faça login antes de criar uma mesa.");
    return null;
  }

  var code = generateInviteCode();
  var insertRes = await client
    .from("mesas")
    .insert({
      nome: nome,
      descricao: descricao,
      sistema: "Dark West",
      mestre_id: uid,
      codigo_convite: code,
      cena_ativa: []
    })
    .select("*")
    .single();

  if (insertRes.error || !insertRes.data) {
    console.error("[mesaScreen] Erro ao criar mesa:", insertRes.error);
    alert(
      "Não foi possível criar a mesa: " +
        ((insertRes.error && insertRes.error.message) || "Erro desconhecido")
    );
    return null;
  }

  var novaMesa = insertRes.data;
  var memberRes = await client.from("membros_mesa").insert({
    mesa_id: novaMesa.id,
    usuario_id: uid,
    cargo: "mestre"
  });
  if (memberRes.error) {
    console.error("[mesaScreen] Erro ao registrar o Mestre:", memberRes.error);
    alert("A mesa foi criada, mas não foi possível registrar seu vínculo de Mestre: " + memberRes.error.message);
  }

  await OS.renderMesasList();
  return novaMesa;
};

OS.joinMesaByCode = async function (codeArg) {
  var code =
    codeArg !== undefined
      ? String(codeArg).trim().toUpperCase()
      : window.prompt("Digite o código de convite da mesa:");
  if (!code) return null;
  code = String(code).trim().toUpperCase();

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await ensureUsuarioProfile();
  if (!client || !uid) {
    alert("Faça login antes de entrar em uma mesa.");
    return null;
  }

  var rpcRes = await client.rpc("entrar_na_mesa_por_codigo", { p_codigo: code });
  if (rpcRes.error) {
    console.error("[mesaScreen] Erro ao entrar na mesa:", rpcRes.error);
    alert(
      "Não foi possível entrar na mesa: " +
        (rpcRes.error.message || "Código inválido")
    );
    return null;
  }

  await OS.renderMesasList();
  return rpcRes.data;
};

/* ─── 2 & 3. Identificação de Papel (isMestre) e Abertura da #mesa-screen ─── */

OS.calculateIsMestre = function (mesa, membro, currentUserId) {
  if (!mesa || !currentUserId) return false;
  return mesa.mestre_id === currentUserId;
};

function moveFichaIntoMesaSlot() {
  var container = OS.$("mesa-sheet-container");
  var ficha = OS.$("ficha");
  var toolbar = document.querySelector(".toolbar");
  if (!container) return;
  if (ficha && ficha.parentElement !== container) {
    container.appendChild(ficha);
  }
  if (toolbar && toolbar.parentElement !== container) {
    container.appendChild(toolbar);
  }
}

/* ─── Palco do Mapa (#mesa-map-stage), Upload de Mapa e Grade 1:1 ─── */

function showMesaMapUploadStatus(msg, isError, isLoading) {
  var el = OS.$("mesa-map-upload-status");
  if (!el) return;
  if (!msg) {
    el.textContent = "";
    el.hidden = true;
    el.setAttribute("hidden", "");
    el.className = "mesa-map-upload-status";
    return;
  }
  el.textContent = msg;
  el.className =
    "mesa-map-upload-status" +
    (isError ? " is-error" : isLoading ? " is-loading" : " is-success");
  el.hidden = false;
  el.removeAttribute("hidden");
}

// Câmera exclusivamente local: nunca integra o estado persistido da mesa.
OS.mapCamera = { zoom: 1, minZoom: 0.25, maxZoom: 3, panX: 0, panY: 0,
  isPanning: false, startX: 0, startY: 0, pointerId: null };

OS.applyMapCamera = function () {
  var c = OS.mapCamera;
  var canvas = OS.$("mesa-map-canvas");
  if (canvas) canvas.style.transform = "translate(" + c.panX + "px, " + c.panY + "px) scale(" + c.zoom + ")";
  var viewport = OS.$("mesa-map-viewport");
  if (viewport) viewport.classList.toggle("is-panning", c.isPanning);
};

OS.stopMapPan = function () {
  var c = OS.mapCamera, pointerId = c.pointerId;
  c.isPanning = false;
  c.pointerId = null;
  var viewport = OS.$("mesa-map-viewport");
  if (viewport && pointerId != null && viewport.hasPointerCapture(pointerId)) {
    viewport.releasePointerCapture(pointerId);
  }
  OS.applyMapCamera();
};

OS.resetMapCamera = function () {
  if (OS.activeMesaState.isDraggingLocal) return;
  OS.stopMapPan();
  Object.assign(OS.mapCamera, { zoom: 1, panX: 0, panY: 0, startX: 0, startY: 0 });
  OS.applyMapCamera();
};

OS.zoomMapCamera = function (zoom, clientX, clientY) {
  var c = OS.mapCamera, viewport = OS.$("mesa-map-viewport");
  if (!viewport || c.isPanning || OS.activeMesaState.isDraggingLocal) return;
  var rect = viewport.getBoundingClientRect();
  var x = clientX == null ? viewport.clientWidth / 2 : clientX - rect.left - viewport.clientLeft;
  var y = clientY == null ? viewport.clientHeight / 2 : clientY - rect.top - viewport.clientTop;
  var next = Math.max(c.minZoom, Math.min(c.maxZoom, zoom));
  c.panX = x - (x - c.panX) * next / c.zoom;
  c.panY = y - (y - c.panY) * next / c.zoom;
  c.zoom = next;
  OS.applyMapCamera();
};

OS.fitMapCamera = function () {
  var c = OS.mapCamera, viewport = OS.$("mesa-map-viewport"), canvas = OS.$("mesa-map-canvas");
  if (!viewport || !canvas || !canvas.offsetWidth || !canvas.offsetHeight ||
      !viewport.clientWidth || !viewport.clientHeight || OS.activeMesaState.isDraggingLocal) return;
  OS.stopMapPan();
  c.zoom = Math.max(c.minZoom, Math.min(c.maxZoom,
    viewport.clientWidth / canvas.offsetWidth, viewport.clientHeight / canvas.offsetHeight));
  c.panX = (viewport.clientWidth - canvas.offsetWidth * c.zoom) / 2;
  c.panY = (viewport.clientHeight - canvas.offsetHeight * c.zoom) / 2;
  OS.applyMapCamera();
};

OS.positionMapCameraControls = function () {
  var stage = OS.$("mesa-map-stage");
  var controls = stage && stage.querySelector(".mesa-map-zoom-controls");
  if (!controls) return;
  controls.style.bottom = "16px";
  var hub = OS.$("mesa-popups-hub");
  if (!hub || hub.hidden) return;
  var h = hub.getBoundingClientRect(), r = controls.getBoundingClientRect();
  if (h.width && h.height && r.left < h.right + 8 && r.right > h.left && r.bottom > h.top - 8 && r.top < h.bottom) {
    controls.style.bottom = Math.max(16, stage.getBoundingClientRect().bottom - h.top + 8) + "px";
  }
};

OS.bindMapCameraEvents = function () {
  var viewport = OS.$("mesa-map-viewport");
  if (!viewport || viewport._cameraBound) return;
  viewport._cameraBound = true;
  viewport.tabIndex = 0;
  viewport.addEventListener("pointerdown", function (ev) {
    if (ev.button !== 0 || ev.target.closest(".mesa-map-token")) return;
    OS.selectMesaMapToken(null);
    viewport.focus({ preventScroll: true });
  });
  viewport.addEventListener("keydown", async function (ev) {
    var st = OS.activeMesaState;
    if (ev.key !== "Delete" || ev.repeat || ev.isComposing || ev.ctrlKey || ev.altKey || ev.metaKey || ev.shiftKey) return;
    if (ev.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
    if (!viewport.getClientRects().length || !st.isMestre || st.isDraggingLocal || OS.mapCamera.isPanning || st.tokenDeletePending) return;
    var token = OS.getSelectedMesaMapToken();
    if (!token || !["player", "creature"].includes(token.owner_type)) return;
    ev.preventDefault();
    st.tokenDeletePending = true;
    try {
      var removed = token.owner_type === "player"
        ? await OS.removePlayerFromScene(token.owner_ref, token.id)
        : await OS.removeCreatureFromScene(token.owner_ref, token.id);
      if (removed && st === OS.activeMesaState && st.selectedMapToken && st.selectedMapToken.id === String(token.id)) OS.selectMesaMapToken(null);
      if (!removed && OS.showToast) OS.showToast("Não foi possível remover o token da cena.", "error");
    } catch (err) {
      if (OS.showToast) OS.showToast("Não foi possível remover o token da cena.", "error");
    } finally { st.tokenDeletePending = false; }
  });
  viewport.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
  viewport.addEventListener("wheel", function (ev) {
    ev.preventDefault();
    // Normaliza linhas/páginas e limita saltos em dispositivos de roda diferentes.
    var delta = ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? viewport.clientHeight : 1);
    OS.zoomMapCamera(OS.mapCamera.zoom * Math.exp(-Math.max(-200, Math.min(200, delta)) * 0.002), ev.clientX, ev.clientY);
  }, { passive: false });
  viewport.addEventListener("pointerdown", function (ev) {
    var c = OS.mapCamera;
    if (ev.button !== 2 || c.isPanning || OS.activeMesaState.isDraggingLocal) return;
    ev.preventDefault();
    c.isPanning = true;
    c.pointerId = ev.pointerId;
    c.startX = ev.clientX - c.panX;
    c.startY = ev.clientY - c.panY;
    try { viewport.setPointerCapture(ev.pointerId); } catch (_) { /* ponteiro sintético */ }
    OS.applyMapCamera();
  });
  window.addEventListener("pointermove", function (ev) {
    var c = OS.mapCamera;
    if (!c.isPanning || c.pointerId !== ev.pointerId) return;
    if (!(ev.buttons & 2)) { OS.stopMapPan(); return; }
    c.panX = ev.clientX - c.startX;
    c.panY = ev.clientY - c.startY;
    OS.applyMapCamera();
  });
  function endPan(ev) {
    if (OS.mapCamera.isPanning && OS.mapCamera.pointerId === ev.pointerId) OS.stopMapPan();
  }
  window.addEventListener("pointerup", endPan);
  window.addEventListener("pointercancel", endPan);
  viewport.addEventListener("lostpointercapture", endPan);
  window.addEventListener("blur", OS.stopMapPan);
  var actions = {
    "btn-mesa-map-zoom-in": function () { OS.zoomMapCamera(OS.mapCamera.zoom + 0.25); },
    "btn-mesa-map-zoom-out": function () { OS.zoomMapCamera(OS.mapCamera.zoom - 0.25); },
    "btn-mesa-map-zoom-reset": OS.resetMapCamera,
    "btn-mesa-map-zoom-fit": OS.fitMapCamera
  };
  Object.keys(actions).forEach(function (id) {
    var button = OS.$(id);
    if (button) button.addEventListener("click", actions[id]);
  });
  window.addEventListener("resize", OS.positionMapCameraControls);
  if (typeof ResizeObserver === "function") {
    var cameraLayoutObserver = new ResizeObserver(OS.positionMapCameraControls);
    [OS.$("mesa-map-stage"), OS.$("mesa-popups-hub")].forEach(function (el) {
      if (el) cameraLayoutObserver.observe(el);
    });
  }
  OS.positionMapCameraControls();
  OS.applyMapCamera();
};

OS.getMesaGridMetrics = function () {
  var cols = Math.max(
    4,
    Math.min(
      64,
      parseInt(
        String((OS.activeMesaState && OS.activeMesaState.gridCols) || 24),
        10
      ) || 24
    )
  );
  var canvasEl = OS.$("mesa-map-canvas");
  var viewportEl = OS.$("mesa-map-viewport");
  // clientWidth/clientHeight são lógicos e não incluem o transform da câmera.
  var refWidth =
    (canvasEl && canvasEl.clientWidth) ||
    (viewportEl && viewportEl.clientWidth) ||
    960;
  var cellPx = refWidth > 0 ? refWidth / cols : 40;
  var refHeight =
    (canvasEl && canvasEl.clientHeight) ||
    (viewportEl && viewportEl.clientHeight) ||
    Math.max(360, cellPx * 10);
  var rows = Math.max(1, Math.floor(refHeight / cellPx));
  return {
    cols: cols,
    rows: rows,
    cellPx: cellPx,
    width: refWidth,
    height: refHeight
  };
};

OS.syncMesaGridOverlay = function () {
  var metrics = OS.getMesaGridMetrics();
  var cols = metrics.cols;
  var cellPx = metrics.cellPx;

  var valEl = OS.$("mesa-grid-cols-value");
  if (valEl) {
    valEl.textContent = cols + " col";
  }

  var canvasEl = OS.$("mesa-map-canvas");
  if (canvasEl) {
    canvasEl.style.setProperty("--grid-cols", String(cols));
    canvasEl.style.setProperty("--grid-cell-px", cellPx.toFixed(3) + "px");
  }

  var overlayEl = OS.$("mesa-map-grid-overlay");
  if (overlayEl) {
    overlayEl.dataset.gridCols = String(cols);
    overlayEl.style.setProperty("--grid-cols", String(cols));
    overlayEl.style.setProperty("--grid-cell-px", cellPx.toFixed(3) + "px");
  }

  if (OS.positionMesaMapTokens) {
    OS.positionMesaMapTokens();
  }
};

OS.updateMesaMapBackdropDom = function () {
  var st = OS.activeMesaState || {};
  var isMestre = !!st.isMestre;
  var mapaUrl = st.mapaUrl ? String(st.mapaUrl).trim() : "";

  var mapToolbar = OS.$("mesa-map-toolbar");
  if (mapToolbar) {
    if (isMestre) {
      mapToolbar.removeAttribute("hidden");
      mapToolbar.hidden = false;
    } else {
      mapToolbar.setAttribute("hidden", "");
      mapToolbar.hidden = true;
    }
  }

  var btnEmptyUpload = OS.$("btn-mesa-map-empty-upload");
  if (btnEmptyUpload) {
    if (isMestre) {
      btnEmptyUpload.removeAttribute("hidden");
      btnEmptyUpload.hidden = false;
    } else {
      btnEmptyUpload.setAttribute("hidden", "");
      btnEmptyUpload.hidden = true;
    }
  }

  var canvasEl = OS.$("mesa-map-canvas");
  var imgEl = OS.$("mesa-map-image");
  var emptyEl = OS.$("mesa-map-empty-state");

  if (mapaUrl) {
    if (canvasEl) canvasEl.classList.add("has-map");
    if (imgEl) {
      if (imgEl.getAttribute("src") !== mapaUrl) {
        imgEl.src = mapaUrl;
      }
      imgEl.removeAttribute("hidden");
      imgEl.hidden = false;
    }
    if (emptyEl) {
      emptyEl.setAttribute("hidden", "");
      emptyEl.hidden = true;
    }
  } else {
    if (canvasEl) canvasEl.classList.remove("has-map");
    if (imgEl) {
      imgEl.removeAttribute("src");
      imgEl.setAttribute("hidden", "");
      imgEl.hidden = true;
    }
    if (emptyEl) {
      emptyEl.removeAttribute("hidden");
      emptyEl.hidden = false;
    }
  }

  OS.syncMesaGridOverlay();
  if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(function () {
      OS.syncMesaGridOverlay();
    });
  }
};

OS.renderMesaMapStage = function () {
  OS.updateMesaMapBackdropDom();
  if (
    OS.renderMesaMapTokens &&
    !(OS.activeMesaState && OS.activeMesaState.isDraggingLocal)
  ) {
    OS.renderMesaMapTokens();
  }
};

OS.canCurrentUserMoveToken = function (token) {
  var st = OS.activeMesaState;
  if (!token || !st || !st.mesaId) return false;
  if (st.isMestre) return true;
  var uid =
    st.currentUserId || (OS.authSession && OS.authSession.userId) || null;
  if (!uid) return false;
  return (
    token.owner_type === "player" &&
    (token.is_own === true || String(token.owner_user_id || "") === String(uid))
  );
};

OS.findFirstFreeGridCell = function () {
  var metrics = OS.getMesaGridMetrics();
  var cols = metrics.cols;
  var maxRowsScan = Math.max(metrics.rows, 64);
  var occupied = {};
  var tokens = (OS.activeMesaState && OS.activeMesaState.mesaTokens) || [];
  tokens.forEach(function (t) {
    if (!t) return;
    var gx = Math.max(0, parseInt(String(t.grid_x || 0), 10) || 0);
    var gy = Math.max(0, parseInt(String(t.grid_y || 0), 10) || 0);
    occupied[gx + "," + gy] = true;
  });

  for (var y = 0; y < maxRowsScan; y++) {
    for (var x = 0; x < cols; x++) {
      if (!occupied[x + "," + y]) {
        return { x: x, y: y };
      }
    }
  }
  return { x: 0, y: maxRowsScan };
};

OS.positionMesaMapTokens = function () {
  var layerEl = OS.$("mesa-map-tokens-layer");
  if (!layerEl) return;
  var metrics = OS.getMesaGridMetrics();
  var cellPx = metrics.cellPx;
  var cols = metrics.cols;

  var nodes = layerEl.querySelectorAll(".mesa-map-token");
  nodes.forEach(function (node) {
    if (node.classList.contains("is-dragging")) return;
    var gx = Math.max(
      0,
      Math.min(cols - 1, parseInt(node.dataset.gridX || "0", 10) || 0)
    );
    var gy = Math.max(0, parseInt(node.dataset.gridY || "0", 10) || 0);
    node.style.width = cellPx.toFixed(3) + "px";
    node.style.height = cellPx.toFixed(3) + "px";
    node.style.left = (gx * cellPx).toFixed(3) + "px";
    node.style.top = (gy * cellPx).toFixed(3) + "px";
  });
};

var DEFAULT_PLAYER_TOKEN_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="66%" height="66%" fill="currentColor" aria-hidden="true">' +
  '<path d="M12 3c-2.2 0-3.8 1.5-4.1 3.7L7.5 9H3.8c-.7 0-1.1.8-.6 1.3C4.8 11.8 8 12.6 12 12.6s7.2-.8 8.8-2.3c.5-.5.1-1.3-.6-1.3h-3.7l-.4-2.3C15.8 4.5 14.2 3 12 3zm0 11.2c-3.9 0-7 1.9-7 4.3V20h14v-1.5c0-2.4-3.1-4.3-7-4.3z"/>' +
  "</svg>";

var DEFAULT_CREATURE_TOKEN_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="64%" height="64%" fill="currentColor" aria-hidden="true">' +
  '<path d="M12 2C7.6 2 4 5.4 4 9.6c0 2.7 1.5 5.1 3.8 6.4V19c0 .6.4 1 1 1h1.2v-2h1.3v2h1.4v-2H14v2h1.2c.6 0 1-.4 1-1v-3c2.3-1.3 3.8-3.7 3.8-6.4C20 5.4 16.4 2 12 2zm-3 8.5c-.8 0-1.5-.7-1.5-1.5S8.2 7.5 9 7.5s1.5.7 1.5 1.5S9.8 10.5 9 10.5zm6 0c-.8 0-1.5-.7-1.5-1.5s.7-1.5 1.5-1.5 1.5.7 1.5 1.5-.7 1.5-1.5 1.5z"/>' +
  "</svg>";

// A seleção pertence ao mapa atual, nunca à ficha de origem ou ao template do NPC.
OS.getSelectedMesaMapToken = function () {
  var st = OS.activeMesaState, selected = st && st.selectedMapToken;
  if (!selected) return null;
  var token = selected.mesaId === st.mesaId && selected.mapId === st.activeMapId
    ? (st.mesaTokens || []).find(function (t) { return String(t.id) === selected.id; }) : null;
  if (!token) st.selectedMapToken = null;
  return token || null;
};

OS.selectMesaMapToken = function (tokenId) {
  var st = OS.activeMesaState;
  st.selectedMapToken = tokenId ? { id: String(tokenId), mesaId: st.mesaId, mapId: st.activeMapId } : null;
  var selected = OS.getSelectedMesaMapToken();
  var layer = OS.$("mesa-map-tokens-layer");
  if (layer) layer.querySelectorAll(".mesa-map-token").forEach(function (node) {
    var active = !!selected && node.dataset.tokenId === String(selected.id);
    node.classList.toggle("is-selected", active);
    node.setAttribute("aria-pressed", String(active));
  });
  if (OS.syncContextualActionBarSelection) {
    OS.syncContextualActionBarSelection(selected ? selected.id : null);
  }
};

function syncMesaMapTokenDom(el, token, metricsArg) {
  if (!el || !token || !token.id) return;
  var metrics = metricsArg || OS.getMesaGridMetrics();
  var cellPx = metrics.cellPx;
  var cols = metrics.cols;
  var gx = Math.max(0, parseInt(String(token.grid_x || 0), 10) || 0);
  var gy = Math.max(0, parseInt(String(token.grid_y || 0), 10) || 0);
  var visX = Math.min(cols - 1, gx);
  var movable = OS.canCurrentUserMoveToken(token);
  var isPlayer = token.owner_type === "player";
  var dispName = String(
    token.display_name || (isPlayer ? "Jogador" : "Criatura")
  );
  var imgUrl = token.image_url ? String(token.image_url).trim() : "";
  var wasDragging = el.classList.contains("is-dragging");
  var selected = OS.getSelectedMesaMapToken();
  var isSelected = !!selected && String(selected.id) === String(token.id);

  el.className =
    "mesa-map-token " +
    (isPlayer ? "token-type-player" : "token-type-creature") +
    (movable ? " is-movable" : " is-locked") +
    (wasDragging ? " is-dragging" : "") + (isSelected ? " is-selected" : "");
  el.tabIndex = 0;
  el.setAttribute("role", "button");
  el.setAttribute("aria-label", dispName);
  el.setAttribute("aria-pressed", String(isSelected));
  el.dataset.tokenId = token.id;
  el.dataset.ownerType = token.owner_type;
  el.dataset.ownerRef = token.owner_ref;
  el.dataset.ownerUserId = token.owner_user_id || "";
  el.dataset.gridX = String(gx);
  el.dataset.gridY = String(gy);
  el.title = dispName + (movable ? " (arraste para mover)" : "");

  if (!wasDragging) {
    el.style.width = cellPx.toFixed(3) + "px";
    el.style.height = cellPx.toFixed(3) + "px";
    el.style.left = (visX * cellPx).toFixed(3) + "px";
    el.style.top = (gy * cellPx).toFixed(3) + "px";
  }

  var prevImgUrl = el.dataset.renderedImgUrl;
  var avatarWrap = el.querySelector(".mesa-map-token-avatar");
  var labelNode = el.querySelector(".mesa-map-token-label");

  if (!avatarWrap || !labelNode || prevImgUrl !== imgUrl) {
    el.dataset.renderedImgUrl = imgUrl;
    var fallbackSvg = isPlayer
      ? DEFAULT_PLAYER_TOKEN_ICON_SVG
      : DEFAULT_CREATURE_TOKEN_ICON_SVG;

    var avatarInner = imgUrl
      ? '<img class="mesa-map-token-img" src="' +
        escHtml(imgUrl) +
        '" alt="' +
        escHtml(dispName) +
        '" draggable="false">' +
        '<span class="mesa-map-token-fallback-icon" hidden>' +
        fallbackSvg +
        "</span>"
      : '<span class="mesa-map-token-fallback-icon">' +
        fallbackSvg +
        "</span>";

    el.innerHTML =
      '<div class="mesa-map-token-avatar">' +
      avatarInner +
      "</div>" +
      '<span class="mesa-map-token-label">' +
      escHtml(dispName) +
      "</span>";

    var imgNode = el.querySelector(".mesa-map-token-img");
    var fbNode = el.querySelector(".mesa-map-token-fallback-icon");
    if (imgNode && fbNode) {
      imgNode.addEventListener("error", function () {
        imgNode.hidden = true;
        imgNode.setAttribute("hidden", "");
        fbNode.hidden = false;
        fbNode.removeAttribute("hidden");
      });
    }
  } else {
    if (labelNode.textContent !== dispName) {
      labelNode.textContent = dispName;
    }
    var curImg = el.querySelector(".mesa-map-token-img");
    if (curImg && curImg.getAttribute("alt") !== dispName) {
      curImg.setAttribute("alt", dispName);
    }
  }
}

function buildMesaMapTokenElement(token, metricsArg) {
  if (!token || !token.id) return null;
  var el = document.createElement("div");
  syncMesaMapTokenDom(el, token, metricsArg);
  if (OS.renderMesaTokenBars) OS.renderMesaTokenBars(el, token);

  var tokenId = String(token.id);
  var tokenMesaId = OS.activeMesaState.mesaId, tokenMapId = OS.activeMesaState.activeMapId;
  var suppressDoubleClickUntil = 0;
  function currentToken() {
    var st = OS.activeMesaState;
    if (st.mesaId !== tokenMesaId || st.activeMapId !== tokenMapId) return null;
    return (st.mesaTokens || []).find(function (t) { return String(t.id) === tokenId; });
  }
  el.addEventListener("focus", function () { if (currentToken()) OS.selectMesaMapToken(tokenId); });
  el.addEventListener("dblclick", function (ev) {
    var liveTok = currentToken();
    if (ev.button !== 0 || !liveTok || Date.now() < suppressDoubleClickUntil || OS.activeMesaState.isDraggingLocal || OS.mapCamera.isPanning) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (liveTok.owner_type === "player") OS.openOrFocusPlayerPopup(liveTok.owner_ref);
    else if (liveTok.owner_type === "creature") OS.openOrFocusCreaturePopup({ from: "scene", instanceId: liveTok.owner_ref });
  });
  el.addEventListener("pointerdown", function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (OS.mapCamera.isPanning || OS.activeMesaState.isDraggingLocal) return;
    var stNow = OS.activeMesaState;
    var liveTok = currentToken();
    if (!liveTok) return;
    OS.selectMesaMapToken(tokenId);
    el.focus({ preventScroll: true });

    if (!OS.canCurrentUserMoveToken(liveTok)) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();

    var dragMetrics = OS.getMesaGridMetrics();
    var curCellPx = dragMetrics.cellPx;
    var curCols = dragMetrics.cols;
    var maxLeft = Math.max(0, dragMetrics.width - curCellPx);
    var maxTop = Math.max(0, dragMetrics.height - curCellPx);

    var origX = Math.max(0, parseInt(String(liveTok.grid_x || 0), 10) || 0);
    var origY = Math.max(0, parseInt(String(liveTok.grid_y || 0), 10) || 0);
    var startClientX = ev.clientX;
    var startClientY = ev.clientY;
    var dragZoom = OS.mapCamera.zoom;
    var dragPointerId = ev.pointerId;
    var startLeftPx = Math.min(curCols - 1, origX) * curCellPx;
    var startTopPx = origY * curCellPx;
    var currentLeftPx = startLeftPx;
    var currentTopPx = startTopPx;

    if (stNow) {
      stNow.isDraggingLocal = true;
      stNow.draggingTokenId = tokenId;
    }

    el.classList.add("is-dragging");
    if (el.setPointerCapture && ev.pointerId !== undefined) {
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (capErr) {
        /* synthetic or unsupported pointerId */
      }
    }

    var finished = false;
    function onPointerMove(moveEv) {
      if (finished || moveEv.pointerId !== dragPointerId) return;
      var dx = (moveEv.clientX - startClientX) / dragZoom;
      var dy = (moveEv.clientY - startClientY) / dragZoom;
      if (Math.abs(moveEv.clientX - startClientX) > 4 || Math.abs(moveEv.clientY - startClientY) > 4) suppressDoubleClickUntil = Date.now() + 500;
      currentLeftPx = Math.max(0, Math.min(maxLeft, startLeftPx + dx));
      currentTopPx = Math.max(0, Math.min(maxTop, startTopPx + dy));
      el.style.left = currentLeftPx.toFixed(2) + "px";
      el.style.top = currentTopPx.toFixed(2) + "px";
    }

    async function onPointerEnd(endEv) {
      if (finished || (endEv && endEv.pointerId !== dragPointerId)) return;
      if (endEv && endEv.type === "pointerup") onPointerMove(endEv);
      finished = true;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      window.removeEventListener("blur", cancelDrag);
      el.removeEventListener("lostpointercapture", cancelDrag);
      OS.cancelMapTokenDrag = null;
      if (el.hasPointerCapture && el.hasPointerCapture(dragPointerId)) el.releasePointerCapture(dragPointerId);
      el.classList.remove("is-dragging");

      var stEnd = OS.activeMesaState;

      if (endEv && endEv.type === "pointercancel") {
        if (stEnd && String(stEnd.draggingTokenId) === tokenId) {
          stEnd.isDraggingLocal = false;
          stEnd.draggingTokenId = null;
        }
        el.style.left = startLeftPx.toFixed(3) + "px";
        el.style.top = startTopPx.toFixed(3) + "px";
        return;
      }

      var endMetrics = OS.getMesaGridMetrics();
      var endCellPx = endMetrics.cellPx || curCellPx;
      var endCols = endMetrics.cols || curCols;
      var maxGridY = Math.max(
        0,
        Math.round(Math.max(0, endMetrics.height - endCellPx) / endCellPx)
      );

      var snappedX = Math.max(
        0,
        Math.min(endCols - 1, Math.round(currentLeftPx / endCellPx))
      );
      var snappedY = Math.max(
        0,
        Math.min(maxGridY, Math.round(currentTopPx / endCellPx))
      );

      el.style.width = endCellPx.toFixed(3) + "px";
      el.style.height = endCellPx.toFixed(3) + "px";
      el.style.left = (snappedX * endCellPx).toFixed(3) + "px";
      el.style.top = (snappedY * endCellPx).toFixed(3) + "px";
      el.dataset.gridX = String(snappedX);
      el.dataset.gridY = String(snappedY);

      if (snappedX === origX && snappedY === origY) {
        if (stEnd && String(stEnd.draggingTokenId) === tokenId) {
          stEnd.isDraggingLocal = false;
          stEnd.draggingTokenId = null;
        }
        return;
      }

      // Marca confirmação local pendente antes de encerrar isDraggingLocal para evitar eco elástico
      liveTok.grid_x = snappedX;
      liveTok.grid_y = snappedY;
      if (stEnd) {
        if (!stEnd.pendingLocalTokenUpdates) {
          stEnd.pendingLocalTokenUpdates = {};
        }
        stEnd.pendingLocalTokenUpdates[tokenId] =
          (stEnd.pendingLocalTokenUpdates[tokenId] || 0) + 1;
        if (String(stEnd.draggingTokenId) === tokenId) {
          stEnd.isDraggingLocal = false;
          stEnd.draggingTokenId = null;
        }
      }

      try {
        var saved = await OS.updateMesaTokenPosition(
          tokenId,
          snappedX,
          snappedY
        );
        if (!saved) {
          liveTok.grid_x = origX;
          liveTok.grid_y = origY;
          el.dataset.gridX = String(origX);
          el.dataset.gridY = String(origY);
          el.style.left =
            (Math.min(endCols - 1, origX) * endCellPx).toFixed(3) + "px";
          el.style.top = (origY * endCellPx).toFixed(3) + "px";
        }
      } finally {
        var stFin = OS.activeMesaState;
        if (stFin && stFin.pendingLocalTokenUpdates) {
          var nextCnt =
            (stFin.pendingLocalTokenUpdates[tokenId] || 1) - 1;
          if (nextCnt <= 0) {
            delete stFin.pendingLocalTokenUpdates[tokenId];
          } else {
            stFin.pendingLocalTokenUpdates[tokenId] = nextCnt;
          }
        }
      }
    }

    function cancelDrag() { onPointerEnd({ type: "pointercancel", pointerId: dragPointerId }); }
    OS.cancelMapTokenDrag = cancelDrag;
    window.addEventListener("blur", cancelDrag);
    el.addEventListener("lostpointercapture", cancelDrag);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerEnd);
    window.addEventListener("pointercancel", onPointerEnd);
  });

  return el;
}

OS.renderSingleMesaMapToken = function (token) {
  OS.refreshAttackPreparation?.();
  var layerEl = OS.$("mesa-map-tokens-layer");
  if (!layerEl || !token || !token.id) return null;
  var existingNode = layerEl.querySelector(
    '.mesa-map-token[data-token-id="' + String(token.id) + '"]'
  );
  var metrics = OS.getMesaGridMetrics();
  if (existingNode) {
    syncMesaMapTokenDom(existingNode, token, metrics);
    if (OS.renderMesaTokenBars) OS.renderMesaTokenBars(existingNode, token);
    return existingNode;
  }
  var el = buildMesaMapTokenElement(token, metrics);
  if (el) {
    layerEl.appendChild(el);
  }
  return el;
};

OS.renderMesaMapTokens = function () {
  OS.refreshAttackPreparation?.();
  OS.dispatchMesaCombatantsChange();
  var layerEl = OS.$("mesa-map-tokens-layer");
  if (!layerEl) return;
  var hadTokenFocus = layerEl.contains(document.activeElement);

  var st = OS.activeMesaState;
  var tokens = st && Array.isArray(st.mesaTokens) ? st.mesaTokens : [];
  OS.getSelectedMesaMapToken();
  layerEl.innerHTML = "";

  if (!st || !st.mesaId || !tokens.length) {
    if (hadTokenFocus && OS.$("mesa-map-viewport")) OS.$("mesa-map-viewport").focus({ preventScroll: true });
    return;
  }

  var metrics = OS.getMesaGridMetrics();
  tokens.forEach(function (token) {
    var el = buildMesaMapTokenElement(token, metrics);
    if (el) {
      layerEl.appendChild(el);
    }
  });
  if (hadTokenFocus) {
    var focusTarget = layerEl.querySelector(".is-selected") || OS.$("mesa-map-viewport");
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }
};

OS.updateMesaTokenPosition = async function (tokenId, newGridX, newGridY) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !tokenId) return null;

  var token = (st.mesaTokens || []).find(function (t) {
    return t && t.id === tokenId;
  });
  if (!token || !OS.canCurrentUserMoveToken(token)) {
    return null;
  }

  var gx = Math.max(0, parseInt(String(newGridX || 0), 10) || 0);
  var gy = Math.max(0, parseInt(String(newGridY || 0), 10) || 0);

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return null;

  var nowIso = new Date().toISOString();
  var res = await client
    .from("mesa_tokens")
    .update({
      grid_x: gx,
      grid_y: gy,
      updated_at: nowIso
    })
    .eq("id", tokenId)
    .eq("mesa_id", st.mesaId)
    .select("*")
    .maybeSingle();

  if (!res || res.error || !res.data) {
    console.warn("[updateMesaTokenPosition] Falha ou bloqueio RLS:", res && res.error);
    return null;
  }

  token.grid_x = res.data.grid_x;
  token.grid_y = res.data.grid_y;
  token.updated_at = res.data.updated_at || nowIso;
  return res.data;
};

OS.loadMesaTokens = async function (mesaIdArg) {
  if (OS.loadMesaMapView) return OS.loadMesaMapView();
  var st = OS.activeMesaState;
  var mesaId = mesaIdArg || (st && st.mesaId);
  if (!mesaId) return [];

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) {
    if (st) st.mesaTokens = [];
    OS.renderMesaMapTokens();
    return [];
  }

  try {
    var requestId = st._tokenReadId = (st._tokenReadId || 0) + 1;
    var res = st.isMestre
      ? await client.from("mesa_tokens").select("*").eq("mesa_id", mesaId).order("created_at", { ascending: true })
      : await client.rpc("obter_cena_publica", { p_mesa_id: mesaId });
    if (st.mesaId !== mesaId || st._tokenReadId !== requestId) return [];

    if (res && res.error) {
      console.warn("[loadMesaTokens] Erro na consulta mesa_tokens:", res.error);
      if (st && st.mesaId === mesaId) {
        st.mesaTokens = [];
        st._tokensLoadedOk = false;
      }
      OS.renderMesaMapTokens();
      return [];
    }

    var rows = res && Array.isArray(res.data) ? res.data : [];
    if (!st.isMestre) {
      rows = rows.map(function (row) { return Object.assign({}, row, { id: row.token_id, mesa_id: mesaId }); });
    }
    rows.forEach(function (row) { row.iniciativa = OS.normalizeMesaInitiative(row.iniciativa); });
    if (st && st.mesaId === mesaId) {
      st.mesaTokens = rows;
      st._tokensLoadedOk = true;
      OS.dispatchMesaCombatantsChange();
    }
    OS.renderMesaMapTokens();
    if (st && OS.renderMesaSceneCards) {
      OS.renderMesaSceneCards();
    }
    return rows;
  } catch (err) {
    if (st.mesaId !== mesaId || st._tokenReadId !== requestId) return [];
    console.warn("[loadMesaTokens] Erro ao buscar mesa_tokens:", err);
    if (st && st.mesaId === mesaId) {
      st.mesaTokens = [];
      st._tokensLoadedOk = false;
    }
    OS.renderMesaMapTokens();
    return [];
  }
};

function normalizeRemoteCenaList(remoteCena) {
  var rawList = [];
  if (Array.isArray(remoteCena)) {
    rawList = deepClone(remoteCena);
  } else if (
    remoteCena &&
    typeof remoteCena === "object" &&
    Array.isArray(remoteCena.cena_ativa)
  ) {
    rawList = deepClone(remoteCena.cena_ativa);
  }
  return rawList
    .map(function (c) {
      if (!c || typeof c !== "object") return null;
      c.instanceId = ensureValidUuid(c.instanceId);
      if (c.collapsed === undefined) {
        c.collapsed = true;
      }
      if (c.data && typeof c.data === "object") {
        OS.sanitizeCreature6BData(c.data);
      }
      return c;
    })
    .filter(Boolean);
}

OS.refreshMesaStageAndTokens = async function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return;

  var refreshId = st.mesaId, key=mesaSessionKey(), sequence=st._stageRead=(st._stageRead||0)+1;
  var [mesaRes] = await Promise.all([
    OS.readAccessibleMesa(refreshId),
    OS.refreshIndividual6BProtocol?.(refreshId, true)
  ]);
  if (key!==mesaSessionKey() || sequence!==st._stageRead) return;
  if (mesaRes?.error?.code==="42501" || (mesaRes?.data && (mesaRes.data.mestre_id===st.currentUserId)!==!!st.isMestre)) { OS.invalidateMesaAuthority();return; }

  if (mesaRes && mesaRes.data) {
    var m = mesaRes.data;
    st.mesa = m;
    if (OS.loadMesaMapView && st.isMestre) { st.mapas = m.mapas || []; st.playerMapId = m.mapa_ativo_jogadores_id; }
    if (!OS.loadMesaMapView) st.mapaUrl = m.mapa_url || "";
    st.gridCols = Math.max(
      4,
      Math.min(64, parseInt(String(m.grid_cols || 24), 10) || 24)
    );
    acceptNpcList(st,m.npcs_mesa);
    if (st.isMestre) {
      await OS.restoreMesaSceneState(m);
      OS.renderMesaNpcsList();
    } else {
      st.sceneCreatures = [];
    }
  }

  if (st.isMestre) {
    await Promise.all([
      OS.loadMesaPlayersSheets(st.mesaId),
      OS.loadMesaTokens(st.mesaId)
    ]);
    await OS.reconcileSceneCreaturesWithTokens();
  } else {
    await OS.loadMesaTokens(st.mesaId);
  }
  if (OS.renderMesaSceneCards) {
    OS.renderMesaSceneCards();
  }
  if (OS.renderMesaFloatingPopups) {
    OS.renderMesaFloatingPopups();
  }
  OS.renderMesaMapStage();
  if (OS.loadMesaCombat) await OS.loadMesaCombat();
};

/* ─── Etapa 3: Sincronização em Tempo Real (Supabase Realtime) ─── */

OS.setMesaRealtimeStatusUi = function (statusKey, customLabel) {
  var st = OS.activeMesaState;
  if (st) {
    st.realtimeStatus = statusKey || "idle";
    OS.refreshAttackPreparation?.();
  }
  var hintEl = OS.$("mesa-map-sync-hint");
  if (!hintEl) return;

  if (statusKey === "live") {
    hintEl.className = "mesa-map-sync-hint is-live";
    hintEl.dataset.realtimeState = "live";
    hintEl.textContent = customLabel || "🟢 Sincronizado em tempo real";
  } else if (statusKey === "reconnecting") {
    hintEl.className = "mesa-map-sync-hint is-reconnecting";
    hintEl.dataset.realtimeState = "reconnecting";
    hintEl.textContent = customLabel || "🟡 Reconectando...";
  } else {
    hintEl.className = "mesa-map-sync-hint is-connecting";
    hintEl.dataset.realtimeState = statusKey || "connecting";
    hintEl.textContent = customLabel || "🟡 Conectando em tempo real...";
  }
};

OS.teardownMesaRealtimeChannel = async function (opts) {
  ++mesaRealtimeGeneration;
  opts = opts || {};
  if(!opts.preserveAttempts){clearInterval(OS.publicSceneTimer);OS.publicSceneTimer=null;}
  if (!opts.keepTimer && mesaRealtimeReconnectTimer) {
    clearTimeout(mesaRealtimeReconnectTimer);
    mesaRealtimeReconnectTimer = null;
  }
  if (!opts.preserveAttempts) {
    mesaRealtimeReconnectAttempts = 0;
  }

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var ch = OS.activeMesaChannel;
  OS.activeMesaChannel = null;

  var removals = [];
  if (ch) {
    clearTimeout(ch._joinDeadline);clearInterval(ch._guardRead);
    ch._intentionalClose = true;
    if (client && typeof client.removeChannel === "function") {
      try {
        removals.push(Promise.resolve(client.removeChannel(ch)));
      } catch (remErr) {
        console.warn("[Realtime] Aviso ao remover canal ativo:", remErr);
      }
    } else if (typeof ch.unsubscribe === "function") {
      try {
        removals.push(Promise.resolve(ch.unsubscribe()));
      } catch (unsubErr) {
        /* ignore */
      }
    }
  }

  if (removals.length) {
    try {
      await Promise.all(removals);
    } catch (e) {
      /* ignore */
    }
  }
};

OS.scheduleMesaRealtimeReconnect = function (mesaIdArg) {
  var st = OS.activeMesaState;
  var targetMesaId = mesaIdArg || (st && st.mesaId);
  if (!st || !st.mesaId || String(st.mesaId) !== String(targetMesaId)) {
    return;
  }
  if (mesaRealtimeReconnectTimer) return;

  const sessionKey=mesaSessionKey(), generation=mesaRealtimeGeneration;
  var delays = [800, 1600, 3000, 5000, 10000, 30000];
  var delayMs =
    delays[Math.min(mesaRealtimeReconnectAttempts, delays.length - 1)];
  mesaRealtimeReconnectAttempts++;

  mesaRealtimeReconnectTimer = setTimeout(function () {
    mesaRealtimeReconnectTimer = null;
    var curSt = OS.activeMesaState;
    if (!curSt || generation!==mesaRealtimeGeneration || sessionKey!==mesaSessionKey() || String(curSt.mesaId) !== String(targetMesaId)) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      OS.setMesaRealtimeStatusUi("reconnecting");
      OS.scheduleMesaRealtimeReconnect(targetMesaId);
      return;
    }
    OS.reconnectMesaRealtimeNow(targetMesaId);
  }, delayMs);
};

OS.invalidateMesaAuthority=function(skipNavigation){
  OS.stash?.reset();
  ++mesaNavigationGeneration;
  const room=OS.activeMesaState.mesaId;
  if(room && typeof localStorage!=="undefined"){
    const mirror=getSceneLocalStorageKey(room);
    for(const key of Object.keys(localStorage)) if(key===mirror || key.startsWith(mirror+"_conflito_")) localStorage.removeItem(key);
  }
  OS.teardownMesaRealtimeChannel();OS.clearXerife6B?.();OS.closeAllGmPopups?.();OS.clearMesaNotes?.();
  OS.attackResolution?.reset();OS.attackConsequences?.reset?.();OS.attackReview?.reset();
  const s=OS.activeMesaState;
  clearInterval(OS.deliveryTimer);clearTimeout(s.sceneSaveTimer);s.sceneSaveTimer=null;
  clearTimeout(OS.saveTimer);OS.saveTimer=null;
  s._pendingPlayerSheetUpsert=null;
  OS.clearMesaMaps?.();
  OS.activeCharacterFilename=null;OS.activeCharacterName=null;OS.activeCharacterMesaId=null;
  s._playerForm=null;s._playerOrigin=null;s._statsDraft=null;s._npcWrite=null;s._npcBase=null;
  s._npcRemoved=null;s._npcConflict=false;
  Object.assign(s,{mesaId:null,currentUserId:null,mesa:null,membro:null,isMestre:false,playerFichaId:null,gmEditingSheet:null,
    supernaturalAmmo:[],instance6BStates:{},activeMapId:null,mapas:[],mapaUrl:"",sceneCreatures:[],playerSheets:[],npcsMesa:[],gmPopups:[],mesaTokens:[],feedEvents:[],tokenStatus:{},_ownPlayerSheetDados:null,_ownPlayerFichaRow:null});
  OS.setMesaRealtimeStatusUi("idle","Fora da mesa");
  OS.clearForm?.({freeEdit:false});
  OS.renderMesaFeedEvents?.([]);OS.renderMesaPlayersCards?.();OS.renderMesaMapStage?.();
  OS.renderMesaSceneCards?.();OS.renderMesaNpcsList?.();OS.renderMesaFloatingPopups?.();
  OS.resetMesaCombat?.();OS.$("mesa-attack-review")?.close?.();if(!skipNavigation)OS.showHomeScreen({tab:"mesas"});
};
OS.reconnectMesaRealtimeNow = async function (mesaIdArg) {
  var st = OS.activeMesaState;
  var targetMesaId = mesaIdArg || (st && st.mesaId);
  if (!st || !st.mesaId || String(st.mesaId) !== String(targetMesaId)) {
    return null;
  }
  st._needsResyncOnSubscribe = true;
  OS.stash?.reset();
  OS.setMesaRealtimeStatusUi("reconnecting");
  const key=mesaSessionKey();
  const teardown=OS.teardownMesaRealtimeChannel({preserveAttempts:true});
  const generation=mesaRealtimeGeneration;
  await teardown;
  if(generation!==mesaRealtimeGeneration || mesaSessionKey()!==key)return null;
  if (!OS.activeMesaState || String(OS.activeMesaState.mesaId) !== String(targetMesaId)) {
    return null;
  }
  return OS.subscribeMesaRealtimeChannel(targetMesaId, { isReconnect: true });
};

OS.subscribeMesaRealtimeChannel = function (mesaId, opts) {
  opts = opts || {};
  if (!mesaId) return null;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client || typeof client.channel !== "function") return null;

  if (OS.activeMesaChannel) {
    var prev = OS.activeMesaChannel;
    prev._intentionalClose = true;
    OS.activeMesaChannel = null;
    clearTimeout(prev._joinDeadline);clearInterval(prev._guardRead);
    if (typeof client.removeChannel === "function") {
      try {
        client.removeChannel(prev);
      } catch (e) {
        /* ignore */
      }
    }
  }

  OS.setMesaRealtimeStatusUi(opts.isReconnect ? "reconnecting" : "connecting");

  const generation=++mesaRealtimeGeneration, key=mesaSessionKey();
  var channel = client.channel("mesa-" + mesaId + "-" + generation);
  const current=()=>generation===mesaRealtimeGeneration && key===mesaSessionKey() && OS.activeMesaChannel===channel && !channel._intentionalClose;
  channel._mesaId = mesaId;
  channel._intentionalClose = false;
  OS.activeMesaChannel = channel;
  // Eventos apenas invalidam a leitura. Uma invalidação durante uma leitura exige outra passagem.
  let reading=false, dirty=false, joined=false, refused=false, changesReady=false;
  let statusEpoch=0;
  async function sync(probe){
    if(!current() || (probe!==true && (!joined || refused)))return;
    dirty=true;
    if(reading)return;
    if(mesaReadInFlight){mesaReadQueued=()=>sync(true);return;}
    mesaReadInFlight=true;reading=true;
    const epoch=statusEpoch;
    try{
      do{
        dirty=false;
        const st=OS.activeMesaState, map=st.activeMapId;
        const access=await OS.readAccessibleMesa(mesaId);
        if(!current() || epoch!==statusEpoch)return;
        if(access.error || !access.data){
          if(["42501","PGRST116"].includes(access.error?.code)){OS.invalidateMesaAuthority();return;}
          throw Error("Leitura autorizada indisponível");
        }
        if((access.data.mestre_id===st.currentUserId)!==!!st.isMestre){OS.invalidateMesaAuthority();return;}
        const validRead=()=>current() && epoch===statusEpoch && map===st.activeMapId && !dirty;
        if (!st.isMestre) {
          const sheet=st.playerFichaId, writes=writesForVisit(), revision=writes.revision;
          const baseline=st._ownPlayerSheetDados, receipt=st._inventoryRead;
          const query=client.from("fichas").select("id,usuario_id,mesa_id,nome_personagem,dados,created_at")
            .eq("mesa_id",mesaId).eq("usuario_id",st.currentUserId);
          const owner=await (sheet ? query.eq("id",sheet) : query.order("updated_at",{ascending:false}).limit(1)).maybeSingle();
          if (!current() || epoch!==statusEpoch) return;
          if (!validRead() || sheet!==st.playerFichaId) {dirty=true;continue;}
          if (owner.error && owner.error.code!=="42501") throw Error("Titularidade indisponível");
          if (owner.error || (sheet && !owner.data)) {
            if(sheet && OS.saveTimer && st._playerOrigin && OS.authSession?.userId===st.currentUserId){
              try { OS.saveLinkedDraft(st,OS.collectState()); }
              catch { OS.showToast?.("Não foi possível guardar o rascunho local.","error"); }
            }
            OS.invalidateMesaAuthority();
            OS.showToast?.("Ficha indisponível. Confira o rascunho antes de reabrir a mesa.","error");
            return;
          }
          if(sheet && !sameCreation(owner.data,st._playerOrigin)){
            OS.showMesaToast?.("A ficha mudou de identidade. Confira o rascunho e reabra a mesa.",true);
            return;
          }
          // Não substituir um rascunho por criação de outra sessão nem criar ficha no polling.
          if (!sheet && owner.data && !st._pendingPlayerSheetUpsert) {
            OS.showToast?.("Ficha vinculada em outra sessão. Reabra a mesa.","info");
            OS.invalidateMesaAuthority();return;
          }
          if (sheet && baseline && baseline===st._ownPlayerSheetDados && receipt===st._inventoryRead &&
              !writes.pending && !writes.failed && revision===writes.revision &&
              !OS.saveTimer && !st._pendingPlayerSheetUpsert && !st.deliveryTask) {
            renderSheetSnapshot(()=>OS.applyOwnMesaSnapshot(owner.data));
          }
        }
        if(map!==st.activeMapId){dirty=true;continue;}
        st.mesa=access.data;
        if(st.isMestre){
          acceptNpcList(st,access.data.npcs_mesa);
          // Uma releitura de sinal jamais publica a cópia local da cena.
          if(!st.gmEditingSheet && !st.sceneSaveTimer && !st._isFlushingSceneRemote && !st.sceneVersionConflict)
            await OS.restoreMesaSceneState(access.data,true);
        }
        if(!current() || epoch!==statusEpoch)return;
        if(!st._requestedMapId)await OS.loadMesaMapView?.(map,{refresh:st.isMestre,strict:true});
        if(!current() || epoch!==statusEpoch)return;
        if(!validRead()){dirty=true;continue;}
        const loaded=await Promise.allSettled([OS.loadMesaFeedEvents(mesaId,true),OS.attackResolution?.refresh(mesaId),
          st.isMestre ? OS.loadMesaPlayersSheets(mesaId,true,validRead) : null,
          OS.refreshInstanceOwn6B?.(),OS.refreshXerife6B?.(),OS.refreshMesaEconomia?.(),
          client.rpc("ler_municao_sobrenatural",{p_mesa:mesaId}).then(res=>{
            if(validRead())st.supernaturalAmmo=res.data||[];
          })]);
        if(loaded.some(r=>r.status==="rejected"))throw Error("Releitura indisponível");
        if(validRead() && (probe===true || joined && changesReady))await OS.stash?.refresh(validRead);
        if(!current() || epoch!==statusEpoch)return;
        if(map!==st.activeMapId)dirty=true;
      }while(dirty);
      if(joined && !refused && changesReady){mesaRealtimeReconnectAttempts=0;OS.setMesaRealtimeStatusUi("live");}
    }catch(e){if(current() && epoch===statusEpoch)failed();}
    finally{
      reading=false;mesaReadInFlight=false;
      const next=mesaReadQueued || (current() && dirty && joined && !refused ? sync : null);
      mesaReadQueued=null;
      if(next)Promise.resolve().then(next);
    }
  }
  function failed(){
    if(!current() || refused)return;
    refused=true;joined=false;changesReady=false;++statusEpoch;
    OS.stash?.reset();
    OS.activeMesaState._needsResyncOnSubscribe=true;OS.attackConsequences?.offline();
    OS.setMesaRealtimeStatusUi("reconnecting");OS.scheduleMesaRealtimeReconnect(mesaId);
    Promise.resolve().then(()=>sync(true));
  }
  for(const table of ["mesa_mapa_sinais","mesa_combate_sinais"]){
    for(const event of ["INSERT","UPDATE"])
      channel.on("postgres_changes",{event,schema:"public",table,filter:"mesa_id=eq."+mesaId},sync);
  }
  channel._guardRead=setInterval(()=>sync(true),30000);
  channel.on("system",{},event=>{
    if(!current())return;
    if(event?.status==="error" || (event?.extension==="postgres_changes" && event.status!=="ok"))failed();
    else if(event?.extension==="postgres_changes" && event?.status==="ok"){changesReady=true;sync();}
  });
  // Abrange também join sem callback e socket aberto sem confirmação do Postgres Changes.
  channel._joinDeadline=setTimeout(()=>{if(current() && !(joined && changesReady))failed();},15000);
  function onStatus(status){
    if(!current() || refused)return;
    if(status==="SUBSCRIBED"){joined=true;OS.activeMesaState._hasSubscribedOnce=true;sync();}
    else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status))failed();
  }
  Promise.resolve().then(async()=>{
    if(client.auth && client.realtime?.setAuth){
      const res=await client.auth.getSession();
      if(!current())return;
      if(res.error || res.data?.session?.user?.id!==OS.activeMesaState.currentUserId)throw Error("Sessão da mesa alterada");
      await client.realtime.setAuth(res.data.session.access_token);
    }
    if(current())channel.subscribe(onStatus);
  }).catch(failed);
  return channel;
};

OS.handleRealtimeTokenChange = function (payload) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !payload) return;
  var eventType = String(payload.eventType || payload.event || "").toUpperCase();
  if (["INSERT", "UPDATE", "DELETE"].indexOf(eventType) < 0) return;
  var incoming = eventType === "DELETE" ? payload.old : payload.new;
  if (!incoming || !incoming.id || (incoming.mesa_id && String(incoming.mesa_id) !== String(st.mesaId))) return;

  // A RPC é a autoridade da visão pública. Não copia old/new privados para o cache.
  // DELETE pode trazer só a chave primária; nunca usa seus outros campos.
  if (!st.isMestre) return OS.loadMesaTokens(st.mesaId);
  if (incoming.mapa_id && st.activeMapId && incoming.mapa_id !== st.activeMapId) return;
  if (!Array.isArray(st.mesaTokens)) st.mesaTokens = [];
  var id = String(incoming.id);
  var index = st.mesaTokens.findIndex(function (t) { return t && String(t.id) === id; });
  var refreshCards = eventType !== "UPDATE" || index < 0;
  if (eventType === "DELETE") {
    if (index < 0) return;
    st.mesaTokens.splice(index, 1);
    OS.renderMesaMapTokens();
  } else {
    var existing = index >= 0 ? st.mesaTokens[index] : null;
    if (existing && existing.updated_at && incoming.updated_at &&
        Date.parse(incoming.updated_at) < Date.parse(existing.updated_at)) return;
    var prevInitRT = existing ? OS.normalizeMesaInitiative(existing.iniciativa) : null;
    var next = Object.assign({}, existing || {}, deepClone(incoming));
    next.iniciativa = OS.normalizeMesaInitiative(next.iniciativa);
    refreshCards = refreshCards || !existing || existing.display_name !== next.display_name ||
      existing.image_url !== next.image_url || existing.visible_to_players !== next.visible_to_players;
    // Arraste suprime somente o eco da posição: iniciativa e visibilidade continuam entrando.
    if (existing && ((st.isDraggingLocal && String(st.draggingTokenId) === id) ||
        (st.pendingLocalTokenUpdates && st.pendingLocalTokenUpdates[id] > 0))) {
      next.grid_x = existing.grid_x;
      next.grid_y = existing.grid_y;
    }
    if (existing) Object.assign(existing, next);
    else { existing = next; st.mesaTokens.push(existing); }
    OS.renderSingleMesaMapToken(existing);
    if (
      eventType === "UPDATE" &&
      prevInitRT !== null &&
      prevInitRT !== next.iniciativa &&
      st.combateAtivo &&
      st.combateAtivo.ativo &&
      OS.recordNextRoundInitiative
    ) {
      OS.recordNextRoundInitiative(existing.id, next.iniciativa);
    }
  }
  OS.dispatchMesaCombatantsChange();
  if (refreshCards) {
    if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
    if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
    if (OS.renderMesaPlayersCards) OS.renderMesaPlayersCards();
  }
};

OS.handleRealtimeMesaChange = function (payload) {
  var st = OS.activeMesaState;
  var m = payload && payload.new;
  if (!st || !st.mesaId || !m || String(m.id) !== String(st.mesaId)) {
    return;
  }

  st.mesa = Object.assign({}, st.mesa || {}, deepClone(m));
  if (Object.prototype.hasOwnProperty.call(m, "combate_ativo") && OS.loadMesaCombat) OS.loadMesaCombat();

  if (OS.loadMesaMapView && Array.isArray(m.mapas)) {
    st.mapas = m.mapas; st.playerMapId = m.mapa_ativo_jogadores_id;
    OS.loadMesaMapView(st.activeMapId);
  }

  // 1. mapa_url alterado
  if (!OS.loadMesaMapView && m.mapa_url !== undefined) {
    var incomingMapa = m.mapa_url ? String(m.mapa_url).trim() : "";
    var currentMapa = st.mapaUrl ? String(st.mapaUrl).trim() : "";
    if (incomingMapa !== currentMapa) {
      st.mapaUrl = incomingMapa;
      OS.updateMesaMapBackdropDom();
    }
  }

  // 2. grid_cols alterado
  if (!OS.loadMesaMapView && m.grid_cols !== undefined && m.grid_cols !== null) {
    var incomingCols = Math.max(
      4,
      Math.min(64, parseInt(String(m.grid_cols || 24), 10) || 24)
    );
    if (incomingCols !== st.gridCols) {
      st.gridCols = incomingCols;
      OS.syncMesaGridOverlay();
    }
  }

  // 3. cena_ativa alterada
  if (m.cena_ativa !== undefined) {
    var incomingCena = normalizeRemoteCenaList(m.cena_ativa);
    var localCenaJson = JSON.stringify(st.sceneCreatures || []);
    var remoteCenaJson = JSON.stringify(incomingCena);
    var gmHasUnsavedLocalDebounce = !!(
      st.isMestre &&
      (st.sceneSaveTimer || st._isFlushingSceneRemote)
    );
    if (Number.isInteger(m.versao_cena_6b) && Number.isInteger(st.sceneBaseVersion) && m.versao_cena_6b<st.sceneBaseVersion) return;
    if (!gmHasUnsavedLocalDebounce && !st.sceneVersionConflict && m.versao_cena_6b!=null) st.sceneBaseVersion=m.versao_cena_6b;
    if (remoteCenaJson !== localCenaJson && !gmHasUnsavedLocalDebounce && !st.sceneVersionConflict) {
      st.sceneCreatures = incomingCena;
      if (st.isMestre) {
        OS.persistMesaSceneImmediateLocal();
      }
      if (OS.renderMesaSceneCards) {
        OS.renderMesaSceneCards();
      }
      if (OS.renderMesaFloatingPopups) {
        OS.renderMesaFloatingPopups();
      }
    }
  }

  // 4. npcs_mesa alterada
  if (m.npcs_mesa !== undefined) {
    if (acceptNpcList(st,m.npcs_mesa)) {
      if (st.isMestre && OS.renderMesaNpcsList) {
        OS.renderMesaNpcsList();
      }
      if (st.isMestre && OS.renderMesaFloatingPopups) {
        OS.renderMesaFloatingPopups();
      }
    }
  }
};

OS.handleRealtimeEventoMesa = function (payload) {
  var st = OS.activeMesaState;
  var ev = payload && payload.new;
  if (!st || !st.mesaId || !ev || !ev.id) return;
  if (ev.mesa_id && String(ev.mesa_id) !== String(st.mesaId)) return;

  // Defesa adicional em profundidade (além da policy RLS eventos_select_visiveis no banco)
  if (ev.visivel_para === "mestre" && !st.isMestre) {
    return;
  }

  OS.appendMesaFeedEventIfNew(ev);

  // Sincronização automática quando o Mestre dispara Nova Sessão
  if (ev.tipo === "sistema" && ev.conteudo && ev.conteudo.subtipo === "nova_sessao") {
    if (st.isMestre) {
      OS.loadMesaPlayersSheets().then(function () {
        if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
        if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
      });
    } else {
      OS.loadPlayerSheetForMesa(st.mesaId, st.currentUserId).then(function (loaded) {
        if (loaded && typeof OS.showToast === "function") {
          OS.showToast("O Mestre iniciou uma Nova Sessão! Novas Fichas do Destino foram sorteadas e o 6B foi preparado.", "info");
        }
      });
    }
  }
};

OS.adjustMesaGridCols = async function (delta) {
  var st = OS.activeMesaState;
  var cur = (st && st.gridCols) || 24;
  return await OS.setMesaGridCols(cur + (parseInt(String(delta), 10) || 0));
};

/* ─── Alternância da Lateral Direita (💬 Chat | 👤 Fichas) ──────── */

OS.bindMesaSidebarResize = function () {
  var panel = OS.$("mesa-sidebar-feed"), handle = OS.$("mesa-sidebar-resizer");
  if (!panel || !handle || handle._resizeBound) return;
  handle._resizeBound = true;
  var preferenceKey = "oesteSombrio.mesa.sheetPanelWidth", drag = null;
  function bounds() { var max = Math.max(1, window.innerWidth - 32); return { min: Math.min(330, max), max: max }; }
  function syncAria() {
    var b = bounds();
    handle.setAttribute("aria-valuemin", b.min);
    handle.setAttribute("aria-valuemax", b.max);
    handle.setAttribute("aria-valuenow", Math.round(panel.getBoundingClientRect().width));
  }
  function resize(width) {
    var b = bounds();
    panel.style.setProperty("--mesa-sheet-panel-width", Math.max(b.min, Math.min(b.max, width)) + "px");
    syncAria();
  }
  function persist() {
    try { localStorage.setItem(preferenceKey, String(parseFloat(panel.style.getPropertyValue("--mesa-sheet-panel-width")))); } catch (err) { /* preferência opcional */ }
  }
  try {
    var saved = Number(localStorage.getItem(preferenceKey));
    if (Number.isFinite(saved) && saved > 0) resize(saved);
  } catch (err) { /* armazenamento indisponível */ }
  function move(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    resize(drag.width + drag.x - ev.clientX);
  }
  function finish(ev) {
    if (!drag || (ev && ev.pointerId !== undefined && ev.pointerId !== drag.id)) return;
    var previous = drag;
    if (ev && ev.type === "pointerup") { move(ev); persist(); }
    else panel.style.setProperty("--mesa-sheet-panel-width", previous.preference);
    drag = null;
    panel.classList.remove("is-resizing");
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    window.removeEventListener("blur", finish);
    if (handle.hasPointerCapture && handle.hasPointerCapture(previous.id)) handle.releasePointerCapture(previous.id);
    syncAria();
  }
  OS.cancelMesaSidebarResize = function () { finish(); };
  handle.addEventListener("lostpointercapture", finish);
  handle.addEventListener("pointerdown", function (ev) {
    if (ev.button !== 0 || drag || !panel.classList.contains("is-fichas-expanded") || OS.activeMesaState.isDraggingLocal || OS.mapCamera.isPanning) return;
    ev.preventDefault();
    ev.stopPropagation();
    drag = { id: ev.pointerId, x: ev.clientX, width: panel.getBoundingClientRect().width, preference: panel.style.getPropertyValue("--mesa-sheet-panel-width") };
    panel.classList.add("is-resizing");
    handle.focus({ preventScroll: true });
    try { handle.setPointerCapture(ev.pointerId); } catch (err) { /* pointer sintético */ }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  });
  handle.addEventListener("keydown", function (ev) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
    ev.preventDefault();
    var b = bounds();
    resize(ev.key === "Home" ? b.min : ev.key === "End" ? b.max : panel.getBoundingClientRect().width + (ev.key === "ArrowLeft" ? 20 : -20));
    persist();
  });
  window.addEventListener("resize", function () { finish(); syncAria(); });
  panel.addEventListener("transitionend", syncAria);
  syncAria();
};

OS.switchMesaSidebarTab = function (tabName) {
  if (OS.cancelMesaSidebarResize) OS.cancelMesaSidebarResize();
  var target = tabName === "notes" && OS.activeMesaState.isMestre ? "notes" : tabName === "fichas" ? "fichas" : "chat";
  var notesPanel = OS.$("mesa-sidebar-panel-notes"), notesTab = OS.$("btn-mesa-tab-notes");
  if (notesPanel) notesPanel.hidden = target !== "notes";
  if (notesTab) { notesTab.classList.toggle("active", target === "notes"); notesTab.setAttribute("aria-selected", String(target === "notes")); }
  if (OS.activeMesaState) {
    OS.activeMesaState.activeSidebarTab = target;
  }

  var sidebarEl = OS.$("mesa-sidebar-feed");
  var btnChat = OS.$("btn-mesa-tab-chat");
  var btnFichas = OS.$("btn-mesa-tab-fichas");
  var panelChat = OS.$("mesa-sidebar-panel-chat");
  var panelFichas = OS.$("mesa-sidebar-panel-fichas");

  var isFichas = target === "fichas";
  if (sidebarEl) {
    sidebarEl.classList.toggle("is-fichas-expanded", isFichas);
  }
  if (btnChat) {
    btnChat.classList.toggle("active", target === "chat");
    btnChat.setAttribute("aria-selected", target === "chat" ? "true" : "false");
  }
  if (btnFichas) {
    btnFichas.classList.toggle("active", isFichas);
    btnFichas.setAttribute("aria-selected", isFichas ? "true" : "false");
  }
  if (panelChat) {
    if (target === "chat") {
      panelChat.removeAttribute("hidden");
      panelChat.hidden = false;
    } else {
      panelChat.setAttribute("hidden", "");
      panelChat.hidden = true;
    }
  }
  if (panelFichas) {
    if (isFichas) {
      panelFichas.removeAttribute("hidden");
      panelFichas.hidden = false;
    } else {
      panelFichas.setAttribute("hidden", "");
      panelFichas.hidden = true;
    }
  }
};

// Resolve the previous visit before rotating its identity. A failed write
// requires a deliberate save, never an implicit retry by navigation.
OS.prepareStashWrite = async function(delivery) {
  const st=OS.activeMesaState, writes=writesForVisit(), visit=mesaSessionKey();
  if (writes.pending || writes.failed || st._pendingPlayerSheetUpsert || (!delivery && st.deliveryTask))return false;
  if (OS.saveTimer && (!OS.saveToStorage() || await OS._lastSheetSavePromise!==true))return false;
  return visit===mesaSessionKey() && !OS.saveTimer && !writes.pending && !writes.failed;
};
OS.applyStashSnapshot = function(row) {
  const writes=writesForVisit(), st=OS.activeMesaState;
  if(writes.failed || writes.pending || OS.saveTimer || st._pendingPlayerSheetUpsert || row.id!==st.playerFichaId)return false;
  // A projeção protegida do stash não inclui created_at. Ela nunca define
  // a origem de uma edição. Toda escrita da ficha volta à abertura verificada.
  if(!st._playerOrigin || st._playerOrigin.id!==row.id ||
     (Object.hasOwn(row,"created_at") && !sameCreation(row,st._playerOrigin)))return false;
  st._inventoryRead=(st._inventoryRead||0)+1;
  return renderSheetSnapshot(()=>OS.applyOwnMesaSnapshot(row));
};
// Guardar uma cópia à parte ao sair de um conflito. Não confirmar a
// gravação, liberar o atualizador ou importar a cópia em outra abertura.
function archiveConflict(owner,key,payload) {
  if(!owner || owner!==OS.authSession?.userId || !OS.isAuthenticated?.())return false;
  try {
    const raw=JSON.stringify(payload);
    const path=["oeste.rascunho",owner,"conflito",key,crypto.randomUUID()].join(".");
    localStorage.setItem(path,raw);
    if(localStorage.getItem(path)!==raw)throw sheetConflict();
    clearTimeout(OS.saveTimer);
    OS.saveTimer=null;
    return true;
  } catch {
    OS.showToast?.("Não foi possível guardar o rascunho. O editor continua aberto.","error");
    return false;
  }
}

async function finishPlayerVisit(exit) {
  if(OS.stash?.busy()){OS.showMesaToast?.("Aguarde a confirmação da operação.",true);return false;}
  const st=OS.activeMesaState;
  if (!st.mesaId || st.isMestre) return true;
  const visit=mesaSessionKey(), writes=writesForVisit();
  if(exit && writes.failed && !writes.pending && !writes.unknown && !st._pendingPlayerSheetUpsert &&
      !st.deliveryError && !st.deliveryTask && st._playerOrigin && st._playerOrigin.usuario_id===st.currentUserId){
    // Só oferecer a saída especial após ausência comprovada da criação aberta.
    const origin=st._playerOrigin, session=OS.authSession, revision=writes.revision;
    try { await latestSheet(OS.getSupabaseClient(),origin); }
    catch(error){
      if(!error?.missingCreation || visit!==mesaSessionKey() || session!==OS.authSession ||
          st!==OS.activeMesaState || origin!==st._playerOrigin || revision!==writes.revision ||
          writes.pending || st.deliveryTask || st.deliveryError || OS.stash?.busy())return false;
      const payload={origin,state:OS.collectState(),form:st._playerForm,attributes:st._statsDraft};
      if(exit.saved===JSON.stringify(payload) && !OS.saveTimer)return true;
      if(!window.confirm("A ficha não está mais disponível nesta criação. Guardar o rascunho local e sair sem gravar na mesa?"))return false;
      if(!archiveConflict(st.currentUserId,origin.id,payload))return false;
      exit.saved=JSON.stringify(payload);
      return true;
    }
  }
  if (st._pendingPlayerSheetUpsert || st.deliveryError || writes.pending || writes.failed) {
    OS.showMesaToast?.("Aguarde a confirmação ou revise o rascunho e salve antes de sair.",true);
    return false;
  }
  if (OS.saveTimer && (!st.playerFichaId || !OS.saveToStorage() || await OS._lastSheetSavePromise!==true)) return false;
  return visit===mesaSessionKey() && !OS.saveTimer && !writes.failed && !writes.pending;
}
OS.playerSaveBlocked = () => !!OS.activeMesaState?.mesaId && !OS.activeMesaState.isMestre && writesForVisit().failed;

OS.openMesa = async function (mesaId) {
  if (OS.activeMesaState.deliveryTask) await OS.activeMesaState.deliveryTask;
  if (!await finishPlayerVisit()) return false;
  if(OS.activeMesaState._npcWrite || OS.activeMesaState._npcConflict){
    OS.showMesaToast?.("Confira a gravação dos NPCs antes de mudar de mesa.",true);return false;
  }
  OS.stash?.reset();
  const navigation=++mesaNavigationGeneration;
  const visiting=()=>navigation===mesaNavigationGeneration;
  if (OS.clearXerife6B) OS.clearXerife6B();
  if (OS.flushMesaNotes && !(await OS.flushMesaNotes())) return false;
  if (!(await OS.verifyAuthSession())) return false;
  if (!mesaId) return false;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!client || !uid) return false;

  // Se já estava em uma mesa com alterações pendentes ou canal ativo, faz flush e remove o canal anterior
  const previousRoom = OS.activeMesaState;
  if (previousRoom?.mesaId && previousRoom.isMestre) {
    if (previousRoom.sceneWrite && !await previousRoom.sceneWrite) return false;
    if (previousRoom.sceneVersionConflict || previousRoom._isFlushingSceneRemote) return false;
    if (previousRoom.sceneSaveTimer && !await OS.flushMesaSceneRemoteSave()) return false;
  }
  if (!visiting()) return false;
  await OS.teardownMesaRealtimeChannel();

  var mesaRes = await OS.readAccessibleMesa(mesaId);
  if (mesaRes.error || !mesaRes.data) {
    console.error("[mesaScreen] Mesa não encontrada:", mesaRes.error);
    return false;
  }

  var membroRes = await client
    .from("membros_mesa")
    .select("*")
    .eq("mesa_id", mesaId)
    .eq("usuario_id", uid)
    .maybeSingle();

  if(!visiting() || OS.authSession?.userId!==uid)return false;
  var mesa = mesaRes.data;
  var membro = (membroRes && membroRes.data) || null;
  var isMestre = OS.calculateIsMestre(mesa, membro, uid);

  if (!await finishPlayerVisit() || !visiting()) return false;
  clearInterval(OS.deliveryTimer);
  if (OS.clearMesaMaps) OS.clearMesaMaps();
  OS.activeMesaState.legacy6BRoom = null;
  OS.activeMesaState.mesaId = mesa.id;
  if (OS.cancelMapTokenDrag) OS.cancelMapTokenDrag();
  OS.resetMapCamera();
  if (OS.resetMesaCombat) OS.resetMesaCombat();
  OS.activeMesaState.mesa = mesa;
  OS.activeMesaState.membro = membro;
  OS.activeMesaState.currentUserId = uid;
  OS.activeMesaState.isMestre = isMestre;
  OS.activeMesaState._playerOrigin=null;
  OS.activeMesaState._ownPlayerSheetDados=null;
  OS.activeMesaState._playerForm=null;
  OS.activeMesaState._statsDraft=null;
  OS.activeMesaState._ownPlayerFichaRow=null;
  OS.activeMesaState._pendingPlayerSheetUpsert=null;
  OS.activeMesaState.playerSheets=[];
  OS.attackResolution?.reset();
  OS.attackResolution?.refresh(mesa.id);
  void OS.refreshIndividual6BProtocol?.(mesa.id);
  OS.activeMesaState.mapaUrl = OS.loadMesaMapView ? "" : (mesa.mapa_url || "");
  if (OS.loadMesaMapView) { OS.activeMesaState.mapas = isMestre ? (mesa.mapas || []) : []; OS.activeMesaState.playerMapId = mesa.mapa_ativo_jogadores_id; }
  OS.activeMesaState.gridCols = Math.max(
    4,
    Math.min(64, parseInt(String(mesa.grid_cols || 24), 10) || 24)
  );
  OS.activeMesaState._npcWrite=null;
  OS.activeMesaState._npcConflict=false;
  OS.activeMesaState._npcBase=null;
  acceptNpcList(OS.activeMesaState,mesa.npcs_mesa);
  OS.activeMesaState._npcRemoved=null;
  OS.activeMesaState.mesaTokens = [];
  OS.activeMesaState.gmPopups = [];
  OS.activeMesaState.gmPopupsHubExpanded = false;
  OS.activeMesaState._tokensLoadedOk = false;
  OS.activeMesaState.isDraggingLocal = false;
  OS.activeMesaState.draggingTokenId = null;
  OS.activeMesaState.pendingLocalTokenUpdates = {};
  OS.activeMesaState._hasSubscribedOnce = false;
  OS.activeMesaState._needsResyncOnSubscribe = false;
  OS.activeMesaState._isFlushingSceneRemote = false;
  OS.activeMesaState.gmEditingSheet = null;
  OS.activeMesaState.playerFichaId = null;
  OS.activeMesaState.instance6BStates = {};
  OS.activeMesaState.supernaturalAmmo = [];
  OS.activeMesaState.instance6BSelected = {};
  OS.activeMesaState.instance6BFeedback = {};
  OS.activeMesaState.instance6BBusy = {};
  OS.setMesaRealtimeStatusUi("connecting");

  // Esconder outras telas e exibir #mesa-screen em tela cheia (100vw × 100vh)
  if (!OS.isAuthenticated() || !OS.authSession || OS.authSession.userId !== uid) {
    OS.clearAuthSession();
    return false;
  }
  if (OS.hideAuthScreens) OS.hideAuthScreens();
  var homeEl = OS.$("home-screen");
  var mesaEl = OS.$("mesa-screen");
  if (homeEl) homeEl.style.display = "none";
  if (mesaEl) mesaEl.style.display = "";
  document.body.classList.add("mesa-fullscreen-active");
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(false);
  showMesaMapUploadStatus("", false, false);

  // Atualizar cabeçalho da #mesa-screen e ferramentas compactas do Mestre
  var titleEl = OS.$("mesa-header-title");
  var codeEl = OS.$("mesa-header-code");
  var roleBadgeEl = OS.$("mesa-header-role-badge");
  var gmTopTools = OS.$("mesa-topbar-gm-tools");
  if (titleEl) titleEl.textContent = mesa.nome || "Mesa";
  if (codeEl) {
    codeEl.textContent = mesa.codigo_convite
      ? "Convite: " + mesa.codigo_convite
      : "";
  }
  if (roleBadgeEl) {
    roleBadgeEl.textContent = isMestre ? "Mestre" : "Jogador";
    roleBadgeEl.className =
      "mesa-role-badge " + (isMestre ? "badge-gm" : "badge-player");
  }
  if (gmTopTools) {
    if (isMestre) {
      gmTopTools.removeAttribute("hidden");
      gmTopTools.hidden = false;
    } else {
      gmTopTools.setAttribute("hidden", "");
      gmTopTools.hidden = true;
    }
  }

  // Visibilidade do seletor de eventos secretos no feed
  var visRow = OS.$("mesa-feed-vis-row");
  if (visRow) {
    if (isMestre) {
      visRow.removeAttribute("hidden");
      visRow.hidden = false;
    } else {
      visRow.setAttribute("hidden", "");
      visRow.hidden = true;
    }
  }

  // Renderiza o palco permanente de mapa + grade e inicia lateral em 💬 Chat (330px)
  OS.renderMesaMapStage();
  OS.switchMesaSidebarTab("chat");

  var gmListsView = OS.$("mesa-gm-lists-view");
  var sheetSlot = OS.$("mesa-sheet-slot");
  var gmSheetBar = OS.$("mesa-gm-sheet-bar");

  if (isMestre) {
    if (gmListsView) {
      gmListsView.removeAttribute("hidden");
      gmListsView.hidden = false;
    }
    if (sheetSlot) {
      sheetSlot.setAttribute("hidden", "");
      sheetSlot.hidden = true;
    }
    if (gmSheetBar) {
      gmSheetBar.setAttribute("hidden", "");
      gmSheetBar.hidden = true;
    }
    var fichaEl = OS.$("ficha");
    var toolbarEl = document.querySelector(".toolbar");
    if (fichaEl) fichaEl.style.display = "none";
    if (toolbarEl) toolbarEl.style.display = "none";

    var localMirror = OS.readMesaSceneLocal(mesa.id);
    var terrorInp = OS.$("mesa-terror-input");
    if (terrorInp) {
      terrorInp.value = String(
        localMirror && localMirror.sceneTerrorLevel !== undefined
          ? localMirror.sceneTerrorLevel
          : 0
      );
    }

    OS.renderMesaEmCenaPlaceholder();
    OS.renderMesaNpcsList();
    // A real difference in the mirror may require a versioned scene write.
    // Load the map first so that the write has a confirmed destination.
    await Promise.all([OS.loadMesaPlayersSheets(mesa.id), OS.loadMesaTokens(mesa.id)]);
    if (!visiting()) return false;
    await OS.restoreMesaSceneState(mesa);
    if (!visiting()) return false;
    await OS.reconcileSceneCreaturesWithTokens();
    if (OS.loadGmPopupsStateLocal) {
      OS.loadGmPopupsStateLocal();
    }
    OS.renderMesaSceneCards();
    if (OS.renderMesaFloatingPopups) {
      OS.renderMesaFloatingPopups();
    }
    OS.renderMesaMapStage();
  } else {
    // Modo Jogador (Opção A): sem listas do Mestre; aba 👤 Fichas abre diretamente a própria #ficha completa
    if (gmListsView) {
      gmListsView.setAttribute("hidden", "");
      gmListsView.hidden = true;
    }
    if (gmSheetBar) {
      gmSheetBar.setAttribute("hidden", "");
      gmSheetBar.hidden = true;
    }
    if (sheetSlot) {
      sheetSlot.removeAttribute("hidden");
      sheetSlot.hidden = false;
    }
    moveFichaIntoMesaSlot();
    OS.activeMesaState.sceneCreatures = [];
    OS.activeMesaState.gmPopups = [];
    OS.activeMesaState.gmPopupsHubExpanded = false;
    const [loaded]=await Promise.all([
      OS.loadPlayerSheetForMesa(mesa.id, uid),
      OS.loadMesaTokens(mesa.id)
    ]);
    if(!visiting())return false;
    if(!loaded){
      OS.invalidateMesaAuthority();
      OS.showToast?.("Não foi possível confirmar a ficha vinculada. Confira a mesa.","error");
      return false;
    }
    OS.renderMesaSceneCards();
    if (OS.renderMesaFloatingPopups) {
      OS.renderMesaFloatingPopups();
    }
    OS.showSheetScreen({ insideMesa: true, readOnlyMode: false });
    OS.renderMesaMapStage();
  }

  if(!visiting())return false;
  if (OS.initMesaNotes) OS.initMesaNotes();
  if (OS.initXerife6B) await OS.initXerife6B();
  if(!visiting())return false;
  if (OS.refreshInstanceOwn6B) await OS.refreshInstanceOwn6B();
  clearInterval(OS.deliveryTimer);
  await OS.stash?.refresh(visiting,true);
  if(!visiting())return false;
  if (!isMestre && OS.processMesaDeliveries) {
    await OS.processMesaDeliveries();
    if(!visiting())return false;
    OS.deliveryTimer = setInterval(function () { OS.processMesaDeliveries(); }, 8000);
  }
  await OS.loadMesaFeedEvents(mesa.id);
  if (!OS.isAuthenticated() || !OS.authSession || OS.authSession.userId !== uid) {
    OS.clearAuthSession();
    return false;
  }
  if (OS.loadMesaCombat) await OS.loadMesaCombat();
  if(!visiting())return false;
  OS.subscribeMesaRealtimeChannel(mesa.id, { isReconnect: false });
  return true;
};

OS.isBlankPlayerMesaSheet = function (dados) {
  if (!dados || typeof dados !== "object") return true;
  var keys = Object.keys(dados);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (
      (k.indexOf("pericia-") === 0 || k.indexOf("combate-") === 0) &&
      dados[k] === true
    ) {
      return false;
    }
  }
  if (Array.isArray(dados.inventoryItems) && dados.inventoryItems.length > 0) {
    return false;
  }
  if (typeof dados.inventario === "string" && dados.inventario.trim().length > 0) {
    return false;
  }
  return true;
};

OS.loadPlayerSheetForMesa = async function (mesaId, userId) {
  const key=mesaSessionKey(), session=OS.authSession, st=OS.activeMesaState;
  const sheet=st.playerFichaId, writes=writesForVisit(), revision=writes.revision, opened=st._ownPlayerSheetDados;
  const request=st._loadPlayerSequence=(st._loadPlayerSequence || 0)+1;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client || !mesaId || !userId) return;

  var res = await client
    .from("fichas")
    .select("*")
    .eq("mesa_id", mesaId)
    .eq("usuario_id", userId)
    .order("updated_at", { ascending: false })
    .limit(2);

  if(session!==OS.authSession || session?.userId!==userId || st!==OS.activeMesaState ||
     request!==st._loadPlayerSequence || sheet!==st.playerFichaId || key!==mesaSessionKey() ||
     mesaId!==st.mesaId || userId!==st.currentUserId || st.isMestre || res.error)return false;
  if(!Array.isArray(res.data) || res.data.length>1){
    OS.showMesaToast?.("Vínculo ambíguo. Confira as fichas da mesa.",true);return;
  }
  var fichaRow =
    res && Array.isArray(res.data) && res.data.length ? res.data[0] : null;
  if(res.data.some(r=>!r?.id || r.usuario_id!==userId || r.mesa_id!==mesaId)){
    OS.showMesaToast?.("Vínculo não confirmado. Confira a mesa.",true);return;
  }
  if(sheet){
    if(!sameCreation(fichaRow,st._playerOrigin)){
      OS.showMesaToast?.("Ficha ausente ou recriada. Confira o rascunho e reabra a mesa.",true);
      return false;
    }
    if(!opened || opened!==st._ownPlayerSheetDados || writes.revision!==revision || writes.pending ||
        writes.failed || OS.saveTimer || st._pendingPlayerSheetUpsert || st.deliveryTask){
      OS.showMesaToast?.("Ficha em edição. Confira o rascunho antes de sincronizar.",true);
      return false;
    }
    return renderSheetSnapshot(()=>OS.applyOwnMesaSnapshot(fichaRow));
  }

  if (!fichaRow) {
    if (OS.switchMesaSidebarTab) OS.switchMesaSidebarTab("fichas");
    await OS.createNewCharacter({
      mesaId: mesaId,
      userId: userId,
      existingFichaId: null
    });
    return true;
  }

  var existingDados =
    fichaRow.dados && typeof fichaRow.dados === "object"
      ? fichaRow.dados
      : {};

  try {
    sheetOrigin(fichaRow);
    st.playerFichaId=fichaRow.id;
    openPlayerOrigin(st,fichaRow,key);
  } catch {
    OS.showMesaToast?.("Criação da ficha não identificada. Reabra a mesa.",true);
    return false;
  }
  if (OS.isBlankPlayerMesaSheet(existingDados)) {
    var existingDefaultName =
      fichaRow.nome_personagem || existingDados.nome || "";
    if (OS.switchMesaSidebarTab) OS.switchMesaSidebarTab("fichas");
    await OS.createNewCharacter({
      mesaId: mesaId,
      userId: userId,
      existingFichaId: fichaRow.id,
      originalCreatedAt: fichaRow.created_at, originalUpdatedAt: fichaRow.updated_at, originalDados: deepClone(existingDados),
      defaultName: existingDefaultName
    });
    return true;
  }

  var dados = deepClone(existingDados);
  dados.freeEdit = false;
  dados.mesa_id = mesaId;
  OS.activeMesaState._ownPlayerSheetDados = deepClone(dados);
  OS.clearForm({ freeEdit: false });
  OS.applyState(dados, { readOnlyMode: false });
  if (fichaRow.nome_personagem && !dados.nome) {
    var nEl = OS.$("nome");
    if (nEl) nEl.value = fichaRow.nome_personagem;
  }
  var charName = fichaRow.nome_personagem || dados.nome || "Personagem";
  OS.activeCharacterName = charName;
  OS.activeCharacterFilename = OS.toCharacterFilename("mesa_"+fichaRow.id);
  OS.activeCharacterMesaId = mesaId;
  OS.initCylinder();
  OS.rememberPlayerForm();
  if (OS.renderMesaCombat) OS.renderMesaCombat();
  return true;
};

OS.leaveMesaScreen = async function () {
  const exit={};
  if (!await finishPlayerVisit(exit)) return false;
  if (OS.flushMesaNotes && !(await OS.flushMesaNotes())) return false;
  if (OS.activeMesaState.deliveryTask) await OS.activeMesaState.deliveryTask;
  // Do not let a pending inventory debounce run later against the Home form.
  // Flush while the original room, sheet and ownership are still available.
  const leaving = OS.activeMesaState;
  const sheet = leaving.playerFichaId;
  const roomId = leaving.mesaId;
  if (OS.saveTimer && !OS.isReadOnlySheet && (sheet || leaving.gmEditingSheet)) {
    if (!OS.saveToStorage()) return false;
    const confirmation = OS._lastSheetSavePromise;
    if (!confirmation || (await confirmation) !== true || leaving !== OS.activeMesaState ||
        leaving.mesaId !== roomId || leaving.playerFichaId !== sheet || OS.saveTimer) return false;

  }
  if (!await finishPlayerVisit(exit)) return false;
  if(leaving.isMestre && leaving.gmEditingSheet && leaving.gmEditingSheet.mode!=="player-readonly" &&
     !await OS.saveActiveGmEditedSheet())return false;
  if(leaving._npcWrite || leaving._npcConflict)return false;
  OS.stash?.reset();
  ++mesaNavigationGeneration;
  if (OS.clearXerife6B) OS.clearXerife6B();
  clearInterval(OS.deliveryTimer);
  if (OS.clearMesaNotes) OS.clearMesaNotes();
  OS.activeMesaState.tokenStatus = {};
  if (OS.cancelMapTokenDrag) OS.cancelMapTokenDrag();
  OS.resetMapCamera();
  var channelTeardownPromise = OS.teardownMesaRealtimeChannel();

  if (OS.activeMesaState && OS.activeMesaState.mesaId) {
    if (OS.activeMesaState.isMestre) {
      const room = OS.activeMesaState;
      if (room.sceneWrite) await room.sceneWrite;
      if (room.sceneVersionConflict) {
        clearTimeout(room.sceneSaveTimer);
        room.sceneSaveTimer = null;
      } else if (room.sceneSaveTimer) {
        await OS.flushMesaSceneRemoteSave();
      }
    }
  }

  if (OS.clearMesaMaps) OS.clearMesaMaps();
  await channelTeardownPromise;

  OS.activeMesaState.mesaId = null;
  OS.attackResolution?.reset();
  if (OS.resetMesaCombat) OS.resetMesaCombat();
  OS.activeMesaState.mesa = null;
  OS.activeMesaState.membro = null;
  OS.activeMesaState.currentUserId = null;
  OS.activeMesaState.isMestre = false;
  OS.activeMesaState.activeSidebarTab = "chat";
  OS.activeMesaState.mapaUrl = "";
  OS.activeMesaState.gridCols = 24;
  OS.activeMesaState.npcsMesa = [];
  OS.activeMesaState.mesaTokens = [];
  OS.activeMesaState.sceneCreatures = [];
  OS.activeMesaState.gmPopups = [];
  OS.activeMesaState.gmPopupsHubExpanded = false;
  OS.activeMesaState.isDraggingLocal = false;
  OS.activeMesaState.draggingTokenId = null;
  OS.activeMesaState.pendingLocalTokenUpdates = {};
  OS.setMesaRealtimeStatusUi("idle","Fora da mesa");
  OS.activeMesaState._hasSubscribedOnce = false;
  OS.activeMesaState._needsResyncOnSubscribe = false;
  OS.activeMesaState._isFlushingSceneRemote = false;
  OS.activeMesaState.gmEditingSheet = null;
  OS.activeMesaState.playerFichaId = null;
  OS.activeMesaState._playerOrigin=null;
  OS.activeMesaState._ownPlayerSheetDados = null;
  OS.activeMesaState._playerForm=null;
  OS.activeMesaState._statsDraft=null;
  OS.activeMesaState._npcRemoved=null;
  OS.activeMesaState._ownPlayerFichaRow = null;
  OS.activeMesaState.playerSheets = [];
  OS.activeMesaState.feedEvents = [];
  if (OS.renderMesaMapTokens) OS.renderMesaMapTokens();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();

  OS.switchMesaSidebarTab("chat");

  document.body.classList.remove("mesa-fullscreen-active");
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(false);
  if (OS.setFreeEditMode) OS.setFreeEditMode(false);
  if (OS.restoreFichaToHomeSlot) OS.restoreFichaToHomeSlot();
  OS.showHomeScreen({ tab: "mesas" });
};

OS.closeMesaToHome = OS.leaveMesaScreen;

// A representação de abertura é distinta da linha confirmada. A serialização
// pode preencher campos ausentes, mudar tipos e normalizar itens históricos.
OS.rememberPlayerForm = function(form=OS.collectState()) {
  const st=OS.activeMesaState;
  st._playerForm={origin:st._playerOrigin,visit:mesaSessionKey(),id:st.playerFichaId,fields:deepClone(form),
    base:deepClone(OS.sheetSaveBaseline?.(st._ownPlayerSheetDados)||st._ownPlayerSheetDados)};
};

OS.saveActivePlayerMesaSheet = async function (stateArg,panelEdit) {
  const captured=deepClone(stateArg || OS.collectState());
  const session=OS.authSession, room=OS.activeMesaState, sheet=room?.playerFichaId, origin=room?._playerOrigin;
  const writes=writesForVisit(), revision=++writes.revision;
  const prior=writes.tail;
  writes.pending++;
  let saved=false;
  try {
    // Serialize writes to one visit. Never resubmit a rejected/unknown write
    // through another queued save or a delivery poll.
    const next=(async()=>{
      if (prior && await prior!==true) return false;
      if (writes.unknown || writes.key!==mesaSessionKey()) return false;
      if(session!==OS.authSession || room!==OS.activeMesaState || sheet!==room?.playerFichaId)return false;
      if(!origin || room._playerOrigin!==origin || (panelEdit && panelEdit.origin!==origin))throw sheetConflict();
      return savePlayerInVisit(captured,writes.key,panelEdit,origin);
    })();
    writes.tail=next;
    saved=await next;
    return saved;
  } catch {
    if(writes.key===mesaSessionKey())OS.showMesaToast?.("Gravação não confirmada. Confira o rascunho.",true);
    return false;
  } finally {
    writes.pending--;
    if (revision===writes.revision) {
      writes.tail=null;
      writes.failed=saved!==true;
    }
  }
};

async function savePlayerInVisit(stateArg,visit,panelEdit,origin) {
  if (OS.activeMesaState && OS.activeMesaState._pendingPlayerSheetUpsert) {
    try {
      if (!await OS.activeMesaState._pendingPlayerSheetUpsert) return false;
    } catch (e) {
      return false;
    }
  }
  if (
    !visit || visit!==mesaSessionKey() ||
    !OS.activeMesaState ||
    !OS.activeMesaState.mesaId ||
    OS.activeMesaState.isMestre ||
    !OS.activeMesaState.playerFichaId
  ) {
    return false;
  }
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  const st=OS.activeMesaState, snapshot=st._ownPlayerSheetDados, session=OS.authSession;
  const mesaId=st.mesaId, fichaId=st.playerFichaId, userId=st.currentUserId;
  const current=()=>visit===mesaSessionKey() && OS.activeMesaState===st && session===OS.authSession &&
    session?.userId===userId && OS.isAuthenticated?.() && st.playerFichaId===fichaId && !st.isMestre &&
    st._playerOrigin===origin && origin.id===fichaId && origin.mesa_id===mesaId && origin.usuario_id===userId;
  if(!client || !snapshot || !current())return false;
  const form=st._playerForm?.visit===visit && st._playerForm.id===fichaId ? st._playerForm : null;
  const baseline=panelEdit?.base || form?.base || OS.sheetSaveBaseline?.(snapshot) || snapshot;
  const changes=changedFields(panelEdit?.base || form?.fields || baseline,stateArg);
  if(st._playerForm && form?.origin!==origin)throw sheetConflict();
  const target=origin;
  const needsMode=Object.keys(changes).some(k=>OS.stash.protectedField(k) ||
    ["downtimeDays","downtime-days","downtimeWeeks","downtime-weeks"].includes(k));
  const regime=needsMode ? await OS.stash.requireMode() : OS.stash.mode();
  if(!current() || needsMode && ["outside","unknown"].includes(regime))return false;
  const latest=await latestSheet(client,target);
  if(!current() || needsMode && OS.stash.mode()!==regime)return false;
  const remote=latest.dados;
  let state={...baseline,...changes};
  const remoteChanged=!sameJson(remote,baseline);
  // Retreino e Profissão usam o mesmo contador. O mesmo ordinal não pode
  // representar dois trabalhos concorrentes, mesmo se os valores coincidirem.
  if(OS.stash?.mode()==="traditional"){
    const weeks=d=>String(d.downtimeWeeks??d["downtime-weeks"]??0);
    if(weeks(state)!==weeks(baseline) && weeks(remote)!==weeks(baseline)){
      OS.showMesaToast?.("O período mudou em outra sessão. Confira a semana antes de salvar o retreino.",true);
      return false;
    }
  }
  // O formulário completa controles ausentes e serializa câmaras como texto.
  // Em ficha já vinculada ao 6B, só o protocolo individual grava o cilindro.
  const preserveCylinder = OS.activeMesaState.confirmed6BRoom === mesaId &&
    remote.tipo_ficha === "jogador" && Array.isArray(remote.originalChambers);
  const cylinderKeys = new Set([
    "originalChambers", "consumedChambers", "damagedChambers", "usedChambers",
    "markedChambers", "fatigueZeroedChambers", "fatigueAbsorbed6B", "defenseIndices6B",
    "versao6B", "hasPerformedInitialReload", "tipo_ficha", "freeEdit"
  ]);
  if(needsMode && OS.stash.guarded() && Object.hasOwn(changes,"inventoryItems") &&
      form && !sameJson(changes.inventoryItems,remote.inventoryItems)){
    OS.showMesaToast?.("Inventário protegido. Confira o rascunho e concilie pelo depósito.",true);
    return false;
  }
  for (const key of Object.keys(changes)) {
    if (preserveCylinder && (key.startsWith("chamber-") || cylinderKeys.has(key))) delete changes[key];
    if (OS.stash.guarded() && OS.stash.protectedField(key))delete changes[key];
  }
  if(Object.hasOwn(changes,"inventoryItems") && !sameJson(remote.inventoryItems,baseline.inventoryItems))
    throw sheetConflict();
  state=mergeSheet(baseline,changes,remote);
  const columns=sheetColumns(remote,state);
  let res;
  try { res=await writeSheet(client,latest,state,columns,target); }
  catch { res={status:0,error:{}}; }
  if (!current()) return false;
  if (res?.error || !confirmedSheet(res?.data,target,state) ||
      Object.entries(columns).some(([key,value])=>res.data[key]!==value)) {
    const code=res?.error?.code;
    const busy=code==="55P03", conflict=code==="PT409" || (!res?.error && !res?.data);
    const unknown=!busy && !conflict && (!res || !res.status || res.status>=500 || !res.error);
    if (unknown) writesForVisit().unknown=true;
    OS.showMesaToast?.(unknown
      ? "Resultado desconhecido. Rascunho mantido. Confira o servidor antes de retomar em outra sessão."
      : (busy ? "Mesa ocupada." : conflict ? "Conflito de alterações." : "Gravação recusada.") +
        " Rascunho mantido. Revise e use Salvar para tentar de novo.",true);
    return false;
  }
  state=res.data.dados;
  if(snapshot!==st._ownPlayerSheetDados || Number(state.versao6B||0)<Number(snapshot.versao6B||0))return false;
  const writes=writesForVisit();
  const render=(remoteChanged || panelEdit) && writes.pending===1 && !OS.saveTimer &&
    renderSheetSnapshot(()=>OS.applyOwnMesaSnapshot?.(res.data));
  if(!render){
    st._ownPlayerSheetDados=deepClone(state);
    // Uma resposta anterior não torna o restante do formulário enfileirado
    // uma nova intenção contra os campos vindos de outra sessão.
    if(form){
      form.base={...form.base,...changes};
      if(!panelEdit)form.fields={...form.fields,...stateArg};
    }
  }
  OS.refreshAttackPreparation?.();
  await OS.loadMesaTokens(mesaId);
  if(current())OS.renderMesaCombat?.();
  return current();
}

/* ─── 4a. Bestiário Oficial (dist/data/bestiario/) ───────────── */

OS.loadOfficialBestiary = async function () {
  if (OS.bestiaryCatalog.loaded && OS.bestiaryCatalog.official.length > 0) {
    return OS.bestiaryCatalog.official;
  }
  if (OS.bestiaryCatalog.loading) {
    return OS.bestiaryCatalog.loading;
  }

  OS.bestiaryCatalog.loading = (async function () {
    var idxRes = await fetch(BESTIARIO_INDEX_URL);
    if (!idxRes.ok) {
      throw new Error("Falha ao carregar bestiario-index.json");
    }
    var index = await idxRes.json();
    var basePath = (index.basePath || "data/bestiario").replace(/\/+$/, "");
    var files = Array.isArray(index.files) ? index.files : [];
    var loadedList = [];

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var url = basePath + "/" + f.path;
      var r = await fetch(url);
      if (!r.ok) continue;
      var payload = await r.json();
      var data = OS.unwrapCharacterPayload
        ? OS.unwrapCharacterPayload(payload)
        : (payload && payload.data) || payload || {};
      var entry = {
        key: "oficial:" + f.id,
        id: f.id,
        sourceType: "oficial",
        name:
          data.nome ||
          f.name ||
          (payload && payload.meta && payload.meta.name) ||
          f.id,
        category: f.category || "Criatura",
        meta: deepClone((payload && payload.meta) || {}),
        data: deepClone(data)
      };
      // Oficial sempre tem freeEdit=true quando aberto ou clonado
      entry.data.freeEdit = true;
      loadedList.push(entry);
      OS.bestiaryCatalog.byId[f.id] = entry;
    }

    OS.bestiaryCatalog.official = loadedList;
    OS.bestiaryCatalog.loaded = true;
    OS.bestiaryCatalog.loading = null;
    return loadedList;
  })();

  return OS.bestiaryCatalog.loading;
};

OS.getOfficialBestiaryEntry = function (id) {
  var found = OS.bestiaryCatalog.byId[id];
  return found ? deepClone(found) : null;
};

/* ─── 4b. NPCs / Monstros Customizados do Mestre (public.fichas com mesa_id = NULL) ─── */

function getCustomNpcsLocalCache(uid) {
  if (!uid) return [];
  try {
    var raw = localStorage.getItem(CUSTOM_NPCS_LS_PREFIX + uid);
    var parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function setCustomNpcsLocalCache(uid, list) {
  if (!uid) return;
  try {
    localStorage.setItem(CUSTOM_NPCS_LS_PREFIX + uid, JSON.stringify(list || []));
  } catch (e) {
    /* ignore */
  }
}

function modelDraftSuffix(createdAt) {
  return encodeURIComponent(createdAt || "sem-origem")+"-"+crypto.randomUUID();
}

function customSheet(row) {
  const d=row?.dados;
  return !!d && (d.isBestiaryCustom===true || d.freeEdit===true ||
    ["npc","monstro"].includes(d.tipo_ficha) || ["npc","monstro"].includes(row.classe) ||
    d.isCriatura!==undefined || d["is-criatura"]!==undefined || d.operationalMode!==undefined);
}

OS.loadCustomNpcs = async function () {
  const session=OS.authSession;
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!uid) {
    OS.bestiaryCatalog.custom = [];
    return [];
  }

  var entries = [];
  if (client) {
    try {
      var res = await client
        .from("fichas")
        .select("*")
        .eq("usuario_id", uid)
        .is("mesa_id", null)
        .order("updated_at", { ascending: false });

      if(session!==OS.authSession || session?.userId!==uid)return [];
      if (!res?.error && Array.isArray(res?.data)) {
        res.data.forEach(function (row) {
          var d = row.dados && typeof row.dados === "object" ? row.dados : {};
          if (customSheet(row)) {
            var copyData = deepClone(d);
            copyData.freeEdit = true;
            copyData.isBestiaryCustom = true;
            if (!copyData.nome && row.nome_personagem) {
              copyData.nome = row.nome_personagem;
            }
            entries.push({
              key: "custom:" + row.id,
              id: row.id,
              sourceType: "custom",
              name:
                copyData.nome ||
                row.nome_personagem ||
                "NPC Customizado",
              category:
                (copyData.tipo_ficha || row.classe) === "monstro" ? "Monstro" : "NPC",
              updatedAt: row.updated_at,
              data: copyData, original: deepClone(d), owner:uid, created_at:row.created_at
            });
          }
        });
        setCustomNpcsLocalCache(uid, entries);
        OS.bestiaryCatalog.custom = entries;
        return entries;
      }
    } catch (err) {
      console.warn("[mesaScreen] Falha ao buscar NPCs no Supabase, usando cache local:", err);
    }
  }

  if(session!==OS.authSession || session?.userId!==uid)return [];
  entries = getCustomNpcsLocalCache(uid);
  OS.bestiaryCatalog.custom = entries;
  return entries;
};

OS.saveCustomNpcToSupabase = async function (stateData, existingId, tipoFicha, source) {
  const session=OS.authSession, visit=mesaSessionKey();
  const current=()=>session===OS.authSession && session?.userId && OS.isAuthenticated?.() && visit===mesaSessionKey() &&
    (!source?.mode || OS.activeMesaState.gmEditingSheet===source);
  if (OS.activeMesaState && OS.activeMesaState.mesaId && !OS.activeMesaState.isMestre) {
    return null;
  }
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await ensureUsuarioProfile();
  if (!uid || !client || !current() || session.userId!==uid) return null;

  var cleanData = deepClone(stateData || {});
  cleanData.freeEdit = true;
  cleanData.isBestiaryCustom = true;
  // XER-05: O molde mantém somente a configuração de dados, nunca estado vivo de instância
  delete cleanData.own6BInstance;
  delete cleanData.consumedChambers;
  delete cleanData.fatigueZeroedChambers;
  if (tipoFicha && (!cleanData.tipo_ficha || String(cleanData.tipo_ficha).trim() === "")) {
    cleanData.tipo_ficha = tipoFicha;
  }
  var modeChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(cleanData)
    : null;
  if (modeChoice === true) {
    cleanData.isCriatura = true;
    cleanData["is-criatura"] = true;
    cleanData.operationalMode = "creature_mode";
  } else if (modeChoice === false) {
    cleanData.isCriatura = false;
    cleanData["is-criatura"] = false;
    cleanData.operationalMode = "full_sheet";
  }
  OS.sanitizeCreature6BData(cleanData);

  var nome = String(cleanData.nome || "NPC Customizado").trim() || "NPC Customizado";
  cleanData.nome = nome;
  var rawLv = parseInt(String(cleanData.nivel || 0), 10);
  var nivelInt = isNaN(rawLv) ? 0 : rawLv;
  var sqlClasse = cleanData.tipo_ficha || tipoFicha || "npc";
  try {
    let result, expected=cleanData;
    const target={id:existingId,usuario_id:uid,mesa_id:null};
    if(source && source.owner!==uid)throw sheetConflict();
    let columns={nome_personagem:nome,nivel:nivelInt,classe:sqlClasse};
    if(existingId){
      if(!source?.original || !source.form || source.owner!==uid ||
          (source.customId || source.id)!==existingId)throw sheetConflict();
      target.created_at=source.created_at;
      const row=await latestSheet(client,target);
      if(!current())return null;
      if(!customSheet(row))throw sheetConflict();
      const delta=changedFields(source.form,stateData);
      for(const k of Object.keys(delta))if(!Object.hasOwn(cleanData,k))delete delta[k];
      const patch=Object.fromEntries(Object.keys(delta).map(k=>[k,cleanData[k]]));
      expected=mergeSheet(source.original,patch,row.dados);
      columns=sheetColumns(row.dados,expected);
      if("tipo_ficha" in patch)columns.classe=sqlClasse;
      if("nivel" in patch)columns.nivel=nivelInt;
      result=await writeSheet(client,row,expected,columns,target);
    }else{
      // O mesmo editor não pode criar outra cópia ao perder a confirmação.
      if(source?.insertId){
        // Sem comprovante não há como diferenciar ausência, exclusão ou reutilização.
        // Mesmo um modelo compatível exige abertura explícita na lista.
        const check=await client.from("fichas").select("*").eq("id",source.insertId)
          .eq("usuario_id",uid).is("mesa_id",null).maybeSingle();
        if(!current())return null;
        source.creationConflict=true;
        const found=!check.error && check.data?.id===source.insertId && check.data.usuario_id===uid &&
          check.data.mesa_id===null && customSheet(check.data);
        OS.showMesaToast?.(found
          ? "Confira o modelo em Meus NPCs e reabra-o antes de editar. Rascunho mantido."
          : "Criação incerta. Confira Meus NPCs antes de criar outra cópia. Rascunho mantido.",true);
        return null;
      }
      target.id=crypto.randomUUID();
      if(source?.mode)source.insertId=target.id;
      result=await client.from("fichas").insert({...target,...columns,dados:expected}).select("*").single();
    }
    if(!current() || result.error || !(existingId?confirmedSheet:confirmedInsert)(result.data,target,expected) ||
       Object.entries(columns).some(([k,v])=>!sameJson(v,result.data[k])))throw sheetConflict();
    if(source?.mode){
      source.original=deepClone(result.data.dados);
      source.form=deepClone(stateData);
      source.creationConflict=false;
      source.created_at=result.data.created_at;
      source.customId=result.data.id;
      if(!existingId)source._uploadSuffix=modelDraftSuffix(source.created_at);
    }
    await OS.loadCustomNpcs();
    return current()?result.data:null;
  } catch(error) {
    if(current() && source?.mode && (error?.missingCreation || existingId && !source.created_at))
      source.creationConflict=true;
    if(current())OS.showMesaToast?.("Modelo sem confirmação. Confira o rascunho antes de salvar.",true);
    return null;
  }
};

/* ─── 4c. Cards em Cena (cena_ativa em public.mesas + localStorage) ─── */

function getSceneLocalStorageKey(mesaId) {
  return SCENE_LS_PREFIX + String(mesaId || "");
}

OS.readMesaSceneLocal = function (mesaId) {
  if (!mesaId || OS.activeMesaState.mesaId!==mesaId || !OS.activeMesaState.isMestre) return null;
  try {
    var raw = localStorage.getItem(getSceneLocalStorageKey(mesaId));
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.usuario!==OS.activeMesaState.currentUserId) return null;
    return parsed;
  } catch (e) {
    return null;
  }
};

OS.persistMesaSceneImmediateLocal = function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return null;
  var nowIso = new Date().toISOString();
  st.sceneUpdatedAt = nowIso;
  var terrorInp = OS.$("mesa-terror-input");
  var terrorLv = terrorInp ? parseInt(String(terrorInp.value || 0), 10) || 0 : 0;
  var envelope = {
    mesaId: st.mesaId,
    updatedAt: nowIso,
    sceneTerrorLevel: terrorLv,
    versaoBase: st.sceneBaseVersion, usuario: st.currentUserId,
    cena_ativa: deepClone(st.sceneCreatures || [])
  };
  try {
    localStorage.setItem(getSceneLocalStorageKey(st.mesaId), JSON.stringify(envelope));
  } catch (e) {
    console.warn("[mesaScreen] Falha ao gravar espelho local da cena:", e);
  }
  return envelope;
};

OS.flushMesaSceneRemoteSave = function (woundEdit) {
  const room = OS.activeMesaState;
  if (!room?.mesaId || !room.isMestre || room._isFlushingSceneRemote) return Promise.resolve(false);
  const key = "scene/" + room.mesaId + "/" + room.activeMapId;
  const write = observeSave(key, flushScene(woundEdit));
  room.sceneWrite = write;
  return write.finally(() => {
    if (room.sceneWrite === write) room.sceneWrite = null;
  });
};

async function flushScene(woundEdit) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) return false;
  if (st.sceneSaveTimer) {
    clearTimeout(st.sceneSaveTimer);
    st.sceneSaveTimer = null;
  }
  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return false;

  var statusEl = OS.$("mesa-scene-save-status");
  if (statusEl) statusEl.textContent = "Salvando cena…";

  var payload = deepClone(st.sceneCreatures || []);
  if (woundEdit) {
    const target=payload.find(i=>i.instanceId===woundEdit.instance);
    if (!target || !applyEntityWound(target,woundEdit.wound,woundEdit.count)) return false;
  }
  if (st._isFlushingSceneRemote) return false;
  const room=st.mesaId, user=st.currentUserId, map=st.activeMapId;
  const legacyKey="oeste.cena.pendente."+room+"."+user;
  const prefix=legacyKey+"."+map+".";

  if (!Number.isSafeInteger(st.sceneBaseVersion) || !map) {
    if (statusEl) statusEl.textContent="A cena precisa de uma versão confirmada pelo servidor.";
    return false;
  }
  st._isFlushingSceneRemote = true;
  try {
    const legacy=JSON.parse(localStorage.getItem(legacyKey) || "null");
    const key=legacy?.p_mapa===map ? legacyKey : Object.keys(localStorage).find(k=>k.startsWith(prefix)) || prefix+crypto.randomUUID();
    const previous=localStorage.getItem(key);
    if (previous) {
      const marker=JSON.parse(previous);
      if (marker.p_mesa!==room || marker.p_mapa!==map || !marker.p_op || (key!==legacyKey && key!==prefix+marker.p_op))
        throw Error("Contexto do pedido divergente.");
      localStorage.setItem(key,JSON.stringify({p_mesa:room,p_mapa:map,p_op:marker.p_op}));
      const read=await client.rpc("consultar_registros_operacao",{p_mesa:room,p_recurso:"cena",p_op:marker.p_op});
      if (OS.activeMesaState!==st || st.currentUserId!==user || st.mesaId!==room || st.activeMapId!==map) return false;
      if (read.error || !read.data?.some(r=>r.op===marker.p_op)) throw Error("Cena sem confirmação. Concilie o registro.");
      localStorage.removeItem(key);
      st.sceneVersionConflict=true;
      if (statusEl) statusEl.textContent="Gravação anterior confirmada. Reabra a mesa antes de editar.";
      return false;
    }
    const args={p_mesa:room,p_mapa:map,p_op:key.slice(prefix.length),p_versao:st.sceneBaseVersion,p_cena:payload,p_entidade:woundEdit?.instance || null,p_token:woundEdit?.token || null};
    localStorage.setItem(key,JSON.stringify({p_mesa:room,p_mapa:map,p_op:args.p_op}));
    const res=await client.rpc("salvar_cena_6b",args);
    if (OS.activeMesaState!==st || st.mesaId!==room || st.currentUserId!==user) return false;
    if (res.error) {
      if (!previous && ["PT409","42501","22023","PGRST202"].includes(res.error.code)) {
        localStorage.removeItem(key);
        if (res.error.code==="PT409") st.sceneVersionConflict=true;
      }
      if (statusEl) statusEl.textContent="Cena sem confirmação · "+res.error.message;
      return false;
    }
    if (!Number.isSafeInteger(res.data) || ![args.p_versao,args.p_versao+1].includes(res.data))
      throw Error("Resposta sem a versão da cena.");
    localStorage.removeItem(key);
    if (st.sceneBaseVersion!==args.p_versao && st.sceneBaseVersion!==Number(res.data)) {
      if (statusEl) statusEl.textContent="A cena mudou. Reabra a mesa antes de editar.";
      return false;
    }
    if (args.p_entidade) {
      const confirmed=args.p_cena.find(i=>i.instanceId===args.p_entidade);
      const target=st.sceneCreatures?.find(i=>i.instanceId===args.p_entidade);
      if (target && confirmed) target.data.damagedChambers=confirmed.data.damagedChambers.slice();
    }
    st.sceneBaseVersion=Number(res.data);
    if (st.mesa) st.mesa.cena_ativa=deepClone(args.p_cena);
    OS.persistMesaSceneImmediateLocal();
    if (JSON.stringify(st.sceneCreatures)!==JSON.stringify(args.p_cena)) OS.scheduleMesaSceneSave();
    if (statusEl) statusEl.textContent="Cena sincronizada";
    return true;
  } catch (e) {
    if (statusEl) statusEl.textContent="Sincronização pendente · "+e.message;
    return false;
  } finally {
    st._isFlushingSceneRemote = false;
  }
}

OS.scheduleMesaSceneSave = function () {
  OS.persistMesaSceneImmediateLocal();
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) return;

  var statusEl = OS.$("mesa-scene-save-status");
  if (statusEl) statusEl.textContent = "Salvando alterações…";

  if (st.sceneSaveTimer) {
    clearTimeout(st.sceneSaveTimer);
  }
  st.sceneSaveTimer = setTimeout(function () {
    OS.flushMesaSceneRemoteSave();
  }, SCENE_SAVE_DEBOUNCE_MS);
};

OS.restoreMesaSceneState = async function (mesaRow,readOnlySignal) {
  var mesaId = mesaRow && mesaRow.id;
  if (!mesaId) return [];

  var localMirror = OS.readMesaSceneLocal(mesaId);
  var remoteCena = mesaRow.cena_ativa;
  var remoteList = [];
  var remoteMaxTs = 0;

  if (Array.isArray(remoteCena)) {
    remoteList = deepClone(remoteCena);
    remoteList.forEach(function (item) {
      var ts = item && item.updatedAt ? Date.parse(item.updatedAt) : 0;
      if (!isNaN(ts) && ts > remoteMaxTs) remoteMaxTs = ts;
    });
  } else if (remoteCena && typeof remoteCena === "object" && Array.isArray(remoteCena.cena_ativa)) {
    remoteList = deepClone(remoteCena.cena_ativa);
    var rTs = remoteCena.updatedAt ? Date.parse(remoteCena.updatedAt) : 0;
    if (!isNaN(rTs)) remoteMaxTs = rTs;
  }

  if(readOnlySignal){
    OS.activeMesaState.sceneCreatures=remoteList;
    OS.activeMesaState.sceneBaseVersion=mesaRow.versao_cena_6b??null;
    OS.renderMesaSceneCards?.();return remoteList;
  }
  var localList =
    localMirror && Array.isArray(localMirror.cena_ativa)
      ? deepClone(localMirror.cena_ativa)
      : null;
  var localTs =
    localMirror && localMirror.updatedAt
      ? Date.parse(localMirror.updatedAt)
      : 0;
  if (isNaN(localTs)) localTs = 0;

  var chosenList = remoteList;
  var shouldSyncLocalToRemote = false;

  OS.activeMesaState.sceneBaseVersion=mesaRow.versao_cena_6b ?? null;
  OS.activeMesaState.sceneVersionConflict=false;
  if (localList && JSON.stringify(localList)!==JSON.stringify(remoteList) &&
      (localMirror.versaoBase!==mesaRow.versao_cena_6b || localMirror.usuario!==OS.activeMesaState.currentUserId)) {
    localStorage.setItem(getSceneLocalStorageKey(mesaId)+"_conflito_"+String(localMirror.updatedAt),JSON.stringify(localMirror));
  }
  if (localList && Number.isSafeInteger(mesaRow.versao_cena_6b) && localMirror.versaoBase===mesaRow.versao_cena_6b &&
      localMirror.usuario===OS.activeMesaState.currentUserId && localTs>=remoteMaxTs) {
    chosenList = localList;
    if (localTs > remoteMaxTs && JSON.stringify(localList)!==JSON.stringify(remoteList)) {
      shouldSyncLocalToRemote = true;
    }
  }

  var mutatedIds = false;
  chosenList = (Array.isArray(chosenList) ? chosenList : [])
    .map(function (c) {
      if (!c || typeof c !== "object") return null;
      var normId = ensureValidUuid(c.instanceId);
      if (normId !== c.instanceId) {
        c.instanceId = normId;
        mutatedIds = true;
      }
      if (c.collapsed === undefined) {
        c.collapsed = true;
      }
      if (c.data && typeof c.data === "object") {
        var san = OS.sanitizeCreature6BData(c.data);
        if (san && san.mutated) {
          mutatedIds = true;
        }
      }
      return c;
    })
    .filter(Boolean);

  if (mutatedIds) {
    shouldSyncLocalToRemote = true;
  }

  OS.activeMesaState.sceneCreatures = chosenList;
  chosenList.forEach(function (c) {
    if (c && OS.ensureInstanceOwn6BState) {
      OS.ensureInstanceOwn6BState(c);
    }
  });
  OS.persistMesaSceneImmediateLocal();

  if (shouldSyncLocalToRemote) {
    await OS.flushMesaSceneRemoteSave();
  }

  return chosenList;
};

/**
 * Reconcilia cena_ativa (st.sceneCreatures) com mesa_tokens (owner_type = 'creature')
 * garantindo sincronia estrita 1-para-1 entre a lista "Em Cena" e os tokens no mapa.
 */
OS.reconcileSceneCreaturesWithTokens = async function () {
  // O cache contém somente o mapa visualizado. Ausência aqui não significa exclusão da cena global.
  var st = OS.activeMesaState;
  if (!st || !st.isMestre || !st._tokensLoadedOk) return;
  st.mesaTokens = (st.mesaTokens || []).filter(function (t) { return !st.activeMapId || t.mapa_id === st.activeMapId; });
  OS.renderMesaSceneCards();
};

/**
 * Adiciona um clone profundo de uma criatura (de npcs_mesa, Bestiário Oficial ou Meus NPCs)
 * na cena ativa da mesa atual, com instanceId UUID único e numeração automática quando houver repetição.
 */
OS.addCreatureToScene = function (sourceEntry, options) {
  options = options || {};
  if (!sourceEntry || !sourceEntry.data) return null;
  var st = OS.activeMesaState;
  if (!Array.isArray(st.sceneCreatures)) {
    st.sceneCreatures = [];
  }

  var clonedData = deepClone(sourceEntry.data);
  clonedData.freeEdit = true;
  // XER-05: Cada instância recebe estado próprio isolado do molde e de outras instâncias
  delete clonedData.own6BInstance;
  delete clonedData.consumedChambers;
  delete clonedData.fatigueZeroedChambers;
  var wrapperModeChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(sourceEntry)
    : null;
  if (
    wrapperModeChoice !== null &&
    OS.extractCreatureModeChoice &&
    OS.extractCreatureModeChoice(clonedData) === null
  ) {
    clonedData.isCriatura = wrapperModeChoice;
    clonedData["is-criatura"] = wrapperModeChoice;
    clonedData.operationalMode = wrapperModeChoice ? "creature_mode" : "full_sheet";
  }
  if (!Array.isArray(clonedData.usedChambers)) clonedData.usedChambers = [];
  if (!Array.isArray(clonedData.activeConditions)) clonedData.activeConditions = [];
  OS.sanitizeCreature6BData(clonedData);

  var baseName = String(
    clonedData.nome || sourceEntry.name || "Criatura"
  )
    .replace(/\s+#\d+$/, "")
    .trim();

  // Verifica se já existem instâncias com o mesmo baseName em cena
  var sameBaseInstances = st.sceneCreatures.filter(function (c) {
    var cBase = String(c.baseName || c.name || "")
      .replace(/\s+#\d+$/, "")
      .trim();
    return cBase.toLowerCase() === baseName.toLowerCase();
  });

  var renamedFirstSibling = null;
  var displayName = baseName;
  if (sameBaseInstances.length >= 1) {
    // Se a primeira instância ainda não estava numerada com #1, numera-a agora como #1
    if (sameBaseInstances.length === 1 && !/#\d+$/.test(sameBaseInstances[0].name)) {
      var prevFirstName = sameBaseInstances[0].name;
      sameBaseInstances[0].name = baseName + " #1";
      if (sameBaseInstances[0].data) {
        sameBaseInstances[0].data.nome = sameBaseInstances[0].name;
      }
      sameBaseInstances[0].updatedAt = new Date().toISOString();
      renamedFirstSibling = {
        instanceRef: sameBaseInstances[0],
        instanceId: sameBaseInstances[0].instanceId,
        previousName: prevFirstName,
        newName: sameBaseInstances[0].name
      };
    }
    // Encontra o próximo número disponível
    var maxNum = 0;
    sameBaseInstances.forEach(function (inst, idx) {
      var m = String(inst.name || "").match(/#(\d+)$/);
      var n = m ? parseInt(m[1], 10) : idx + 1;
      if (n > maxNum) maxNum = n;
    });
    displayName = baseName + " #" + (maxNum + 1);
  }

  clonedData.nome = displayName;
  var nowIso = new Date().toISOString();
  var instanceModeChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(clonedData)
    : null;
  if (
    instanceModeChoice === false &&
    (clonedData.iniciativa === undefined ||
      clonedData.iniciativa === "" ||
      String(clonedData.iniciativa).trim() === "0") &&
    OS.resolveIndividual6BInitiative
  ) {
    var derivedInitOnAdd = OS.resolveIndividual6BInitiative(clonedData, { fromChambersOnly: true });
    if (derivedInitOnAdd !== 0) {
      clonedData.iniciativa = String(derivedInitOnAdd);
      clonedData._initiativeFrom6B = true;
    }
  }
  var instance = {
    instanceId: generateUuidV4(),
    baseName: baseName,
    name: displayName,
    collapsed: true,
    sourceType: sourceEntry.sourceType || "oficial",
    sourceCategory: sourceEntry.sourceCategory || sourceEntry.category || null,
    sourceId: sourceEntry.mesaNpcId || sourceEntry.id || null,
    bestiaryId: sourceEntry.sourceType === "oficial" ? (sourceEntry.sourceId || sourceEntry.id || null) : null,
    isCriatura: instanceModeChoice,
    operationalMode:
      instanceModeChoice === true
        ? "creature_mode"
        : instanceModeChoice === false
        ? "full_sheet"
        : null,
    updatedAt: nowIso,
    data: clonedData
  };

  st.sceneCreatures.push(instance);
  if (OS.ensureInstanceOwn6BState) {
    OS.ensureInstanceOwn6BState(instance);
  }

  if (options.returnMeta) {
    return {
      instance: instance,
      renamedFirstSibling: renamedFirstSibling
    };
  }

  OS.renderMesaSceneCards();
  OS.scheduleMesaSceneSave();
  return instance;
};

OS.getSceneCreatureById = function (instanceId) {
  var list = (OS.activeMesaState && OS.activeMesaState.sceneCreatures) || [];
  return (
    list.find(function (c) {
      return c.instanceId === instanceId;
    }) || null
  );
};

function countFadigaFromState(data) {
  if (!data) return 0;
  if (Array.isArray(data.activeConditions)) {
    for (var j = 0; j < data.activeConditions.length; j++) {
      var c = data.activeConditions[j];
      var cName = typeof c === "string" ? c : c && (c.nome || c.name || c.id);
      if (String(cName || "").toLowerCase() === "fatigado") {
        var g = typeof c === "object" && c ? parseInt(String(c.grau), 10) : 1;
        return isNaN(g) ? 1 : Math.max(0, g);
      }
    }
  }
  if (!data._fatigueMigrated) {
    var legacyCount = 0;
    for (var i = 0; i < 40; i++) {
      if (data["fadiga-" + i]) legacyCount++;
    }
    data._fatigueMigrated = true;
    if (legacyCount > 0) {
      if (!Array.isArray(data.activeConditions)) data.activeConditions = [];
      data.activeConditions.push({
        nome: "Fatigado",
        grau: legacyCount,
        possui_grau: true,
        cumulativo: true
      });
      return legacyCount;
    }
  }
  return 0;
}

function setFadigaInState(data, newCount) {
  if (!data) return;
  var clamped = Math.max(0, Math.min(40, parseInt(String(newCount || 0), 10) || 0));
  data._fatigueMigrated = true;
  for (var i = 0; i < 40; i++) {
    delete data["fadiga-" + i];
  }
  if (!Array.isArray(data.activeConditions)) {
    data.activeConditions = [];
  }
  var idx = data.activeConditions.findIndex(function (c) {
    var cName = typeof c === "string" ? c : c && (c.nome || c.name || c.id);
    return String(cName || "").toLowerCase() === "fatigado";
  });
  if (clamped <= 0) {
    if (idx >= 0) {
      data.activeConditions.splice(idx, 1);
    }
  } else if (idx >= 0) {
    var existing = data.activeConditions[idx];
    if (typeof existing === "object" && existing) {
      existing.nome = "Fatigado";
      existing.grau = clamped;
      existing.possui_grau = true;
      existing.cumulativo = true;
    } else {
      data.activeConditions[idx] = {
        nome: "Fatigado",
        grau: clamped,
        possui_grau: true,
        cumulativo: true
      };
    }
  } else {
    data.activeConditions.push({
      nome: "Fatigado",
      grau: clamped,
      possui_grau: true,
      cumulativo: true
    });
  }
}

function refreshSheetFatigue(data, count, commitFatigue = false) {
  if (!count || !Array.isArray(data.originalChambers) || data.originalChambers.length < count) return;
  const raw = data.originalChambers.slice(0, count).map(Number);
  const blocked = OS.getRealDamagedChambers?.(data, count) || data.damagedChambers || [];
  const consumed = consumedSheetIndices(data, blocked);
  const fatigue = countFadigaFromState(data); // Normaliza fichas anteriores a activeConditions.
  const penalty = cumulativeSheetPenalty(data.activeConditions);
  const cascade = projectFatigueTransition(raw, fatigue, Math.max(0, penalty - fatigue), blocked, data.fatigueAbsorbed6B);
  if (commitFatigue) data.fatigueAbsorbed6B = cascade.absorbed;
  data.consumedChambers = consumed;
  data.fatigueZeroedChambers = commitFatigue ? cascade.temporaryZeros : cascade.zeroedIndices;
  data.damagedChambers = commitFatigue ? cascade.damaged : blocked.slice();
  data.markedChambers = [...new Set([...data.damagedChambers, ...data.fatigueZeroedChambers])].sort((a, b) => a - b);
  data.usedChambers = [...new Set([...consumed, ...data.markedChambers])].sort((a, b) => a - b);
  cascade.values.forEach((v, i) => {
    data["chamber-" + i] = String(v);
    data["chamber-" + i + "-mark"] = data.markedChambers.includes(i);
  });
}

function canChoosePlayerWound(row) {
  const mesa = OS.activeMesaState;
  return !!row && !!mesa?.mesaId && !!mesa.currentUserId && (!row.mesa_id || row.mesa_id === mesa.mesaId) &&
    (row.usuario_id ? row.usuario_id === mesa.currentUserId : row.id === mesa.playerFichaId);
}

function vitalityCount(entity, count) {
  if (count > 0) return count;
  const mesa = OS.activeMesaState;
  const token = entity.instanceId && mesa?.mesaTokens?.find(t => t.owner_ref === entity.instanceId &&
    t.owner_type === "creature" && t.mesa_id === mesa.mesaId && t.mapa_id === mesa.activeMapId);
  const status = token && mesa.tokenStatus?.[token.id];
  return status && status.mesa_id === mesa.mesaId && status.mapa_id === mesa.activeMapId ? status.six_b_total : 0;
}

function applyEntityWound(entity, wound, rollCount) {
  const count = vitalityCount(entity, rollCount);
  const damaged = OS.getRealDamagedChambers?.(entity.data, count) || entity.data.damagedChambers || [];
  if (JSON.stringify(damaged) !== wound.before) return false;
  const next = changeSheetWound({ ...entity.data, damagedChambers: damaged }, count, wound.operation, wound.index);
  if (!next) return false;
  if (rollCount) {
    Object.assign(entity.data, next);
    refreshSheetFatigue(entity.data, rollCount);
  } else entity.data.damagedChambers = next.damagedChambers;
  return true;
}

function woundControls(count, damaged, allowed) {
  if (!allowed || !count) return "";
  const options = Array.from({ length: count }, (_, i) => '<option value="' + i + '">#' + (i + 1) +
    (damaged.includes(i) ? ' — ferida' : ' — intacta') + '</option>').join("");
  return '<label class="field-label">Posição do defensor <select class="wound-position"><option value="">Escolher</option>' +
    options + '</select></label> <button type="button" class="btn btn-small" data-action="apply-wound">Aplicar dano</button> ' +
    '<button type="button" class="btn btn-small" data-action="heal-wound">Recuperar posição</button>';
}

function submitWound(body, act, damaged, version, callbacks) {
  const value = body.querySelector(".wound-position")?.value;
  if (!value) return;
  callbacks.onUpdateStats?.({ wound: { operation: act === "apply-wound" ? "APPLY_DAMAGE" : "HEAL_DAMAGE",
    index: Number(value), before: JSON.stringify(damaged), version, opId: generateUuidV4() } });
}

function applyCreatureStatsChanges(entity, changes) {
  if (!entity || !entity.data) return false;
  changes = changes || {};
  var d = entity.data;
  if (changes.config6BText !== undefined) {
    var configText = String(changes.config6BText).trim();
    if (OS.validateOwn6BComposition) {
      var vRes = OS.validateOwn6BComposition(configText, { enabled: true });
      if (!vRes.valid) return false;
      d["config-6b"] = vRes.formatted;
      d.config6B = deepClone(vRes.compactCounts);
      if (d.hasOwn6B === true || (d.own6B && typeof d.own6B === "object")) {
        d.hasOwn6B = true;
        d["has-own-6b"] = true;
        d.own6B = {
          schemaVersion: 1,
          enabled: true,
          totalDice: vRes.totalDice,
          counts: deepClone(vRes.counts),
          diceTypes: vRes.diceTypes.slice(),
          diceSides: vRes.diceSides.slice(),
          formatted: vRes.formatted
        };
      }
    } else {
      if (!/^[1-9]\d*d(?:4|6|8|10|12)(?:\s*\+\s*[1-9]\d*d(?:4|6|8|10|12))*$/i.test(configText)) return false;
      d["config-6b"] = configText.toLowerCase();
    }
  }
  var info6B = OS.resolveCreature6BInfo(d);
  var maxChambers = info6B.count;
  if (
    changes.config6BText !== undefined &&
    entity.instanceId &&
    OS.activeMesaState &&
    OS.activeMesaState.instance6BStates &&
    OS.activeMesaState.instance6BStates[entity.instanceId]
  ) {
    var stCfg = OS.activeMesaState.instance6BStates[entity.instanceId];
    stCfg.dados = info6B.diceList.map(function (dt) {
      return parseInt(String(dt).replace(/\D/g, ""), 10) || 6;
    });
    stCfg.resultadosOriginais = (stCfg.resultadosOriginais || []).slice(0, maxChambers);
    stCfg.resultados = (stCfg.resultados || []).slice(0, maxChambers);
    stCfg.consumidos = (stCfg.consumidos || []).filter(function (i) { return i < maxChambers; });
    stCfg.bloqueados = (stCfg.bloqueados || []).filter(function (i) { return i < maxChambers; });
    stCfg.zeradosPorFadiga = (stCfg.zeradosPorFadiga || []).filter(function (i) { return i < maxChambers; });
    stCfg.usados = (stCfg.usados || []).filter(function (i) { return i < maxChambers; });
  }

  if (changes.defesa !== undefined) {
    d.defesa = String(changes.defesa);
  }
  if (changes.iniciativa !== undefined) {
    d.iniciativa = String(changes.iniciativa);
  }
  if (changes.fadiga !== undefined) {
    setFadigaInState(d, changes.fadiga);
    var nextFad = countFadigaFromState(d);
    if (
      entity.instanceId &&
      OS.activeMesaState &&
      OS.activeMesaState.instance6BStates &&
      OS.activeMesaState.instance6BStates[entity.instanceId] &&
      OS.validateAndProjectOwn6BInstanceCommand
    ) {
      var curInstState = OS.activeMesaState.instance6BStates[entity.instanceId];
      var fatProj = OS.validateAndProjectOwn6BInstanceCommand(curInstState, {
        type: "SET_FATIGUE",
        fatigue: nextFad
      });
      if (fatProj && fatProj.ok) {
        OS.syncInstanceDataFromOwn6BState(entity, fatProj.state);
      }
    } else refreshSheetFatigue(d, maxChambers, true);
  }
  if (changes.addCondition) {
    if (!Array.isArray(d.activeConditions)) {
      d.activeConditions = [];
    }
    var condName = String(changes.addCondition).trim();
    if (condName) {
      var exists = d.activeConditions.some(function (c) {
        var n = typeof c === "string" ? c : c && (c.nome || c.name || c.id);
        return String(n || "").toLowerCase() === condName.toLowerCase();
      });
      if (!exists) {
        d.activeConditions.push({
          id: generateUid("cond"),
          nome: condName
        });
      }
    }
  }
  if (changes.removeConditionIndex !== undefined) {
    if (Array.isArray(d.activeConditions)) {
      d.activeConditions.splice(changes.removeConditionIndex, 1);
    }
  }
  if (changes.toggleChamber !== undefined) {
    var chIdx = parseInt(String(changes.toggleChamber), 10);
    if (!isNaN(chIdx) && chIdx >= 0 && chIdx < maxChambers) {
      var realDmg = OS.getRealDamagedChambers ? OS.getRealDamagedChambers(d, maxChambers) : (d.damagedChambers || []);
      var fatZeros = Array.isArray(d.fatigueZeroedChambers) ? d.fatigueZeroedChambers : [];
      if (realDmg.indexOf(chIdx) === -1 && fatZeros.indexOf(chIdx) === -1) {
        if (!Array.isArray(d.usedChambers)) d.usedChambers = [];
        var pos = d.usedChambers.indexOf(chIdx);
        if (pos >= 0) d.usedChambers.splice(pos, 1);
        else d.usedChambers.push(chIdx);
        d.consumedChambers = consumedSheetIndices(d);
        if (
          entity.instanceId &&
          OS.activeMesaState &&
          OS.activeMesaState.instance6BStates &&
          OS.activeMesaState.instance6BStates[entity.instanceId]
        ) {
          var instSt = OS.activeMesaState.instance6BStates[entity.instanceId];
          instSt.consumidos = d.usedChambers.filter(function (u) {
            return instSt.bloqueados.indexOf(u) === -1 && instSt.zeradosPorFadiga.indexOf(u) === -1;
          });
          instSt.usados = d.usedChambers.slice();
          OS.syncInstanceDataFromOwn6BState(entity, instSt);
        }
      }
    }
  }
  if (changes.notas !== undefined) {
    // Notes on a creature remain separate from the GM notebook.
    d.notas = String(changes.notas);
  }
  if ((changes.addCondition || changes.removeConditionIndex !== undefined) && !entity.instanceId) refreshSheetFatigue(d, maxChambers);
  if (changes.wound && !applyEntityWound(entity, changes.wound, maxChambers)) return false;
  if (changes.isCriatura !== undefined) {
    if (changes.isCriatura === true) {
      d.isCriatura = true;
      d["is-criatura"] = true;
      d.operationalMode = "creature_mode";
      entity.isCriatura = true;
      entity.operationalMode = "creature_mode";
    } else if (changes.isCriatura === false) {
      d.isCriatura = false;
      d["is-criatura"] = false;
      d.operationalMode = "full_sheet";
      entity.isCriatura = false;
      entity.operationalMode = "full_sheet";
    } else {
      delete d.isCriatura;
      delete d["is-criatura"];
      delete d.operationalMode;
      delete entity.isCriatura;
      delete entity.operationalMode;
    }
  }

  OS.sanitizeCreature6BData(d);
  entity.updatedAt = new Date().toISOString();
  return true;
}

OS.updateSceneCreatureStats = function (instanceId, changes) {
  if (!OS.activeMesaState || !OS.activeMesaState.isMestre) return null;
  var inst = OS.getSceneCreatureById(instanceId);
  if (!inst || !inst.data) return null;
  const hasRuntimePool = OS.entityHasOwn6B(inst) || (inst.data.hasOwn6B !== false && OS.activeMesaState.instance6BStates?.[instanceId]?.enabled);
  if (changes?.fadiga !== undefined && hasRuntimePool) {
    const state = OS.getInstanceOwn6BState(instanceId);
    if (!state?.enabled || (changes.expectedVersion != null && changes.expectedVersion !== state.versao)) return null;
    return OS.setFatigueInstanceOwn6B(instanceId, changes.fadiga, {expectedVersion: state.versao, requireRemote: true});
  }
  if (changes?.wound && hasRuntimePool) {
    const w = changes.wound;
    const state = OS.activeMesaState.instance6BStates?.[instanceId];
    if (!state || state.versao !== w.version || !Number.isInteger(w.index)) return null;
    const opts = { expectedVersion: w.version, opId: w.opId, requireRemote: true };
    if (w.operation === "APPLY_DAMAGE") return OS.applyDamageInstanceOwn6B(instanceId, 1, [w.index], opts);
    if (w.operation === "HEAL_DAMAGE") return OS.healDamageInstanceOwn6B(instanceId, [w.index], opts);
    return null;
  }
  if (changes?.wound && !hasRuntimePool) {
    const st=OS.activeMesaState;
    const tok=st.mesaTokens?.find(t=>t.mesa_id===st.mesaId && t.mapa_id===st.activeMapId && t.owner_ref===instanceId && t.owner_type==="creature");
    if (!tok || st.sceneVersionConflict) return null;
    return OS.flushMesaSceneRemoteSave({instance:instanceId,token:tok.id,wound:changes.wound,count:0}).then(ok=>{
      if (ok) { OS.renderMesaSceneCards?.(); OS.renderMesaFloatingPopups?.(); }
      return ok;
    });
  }
  if (hasRuntimePool && changes?.toggleChamber!==undefined) {
    const snap=OS.activeMesaState.instance6BStates?.[instanceId];
    return snap && OS.consumeInstanceOwn6B(instanceId,[Number(changes.toggleChamber)],{expectedVersion:snap.versao,requireRemote:true});
  }
  if (!applyCreatureStatsChanges(inst, changes)) return null;
  var st = OS.activeMesaState;
  if (st.combateAtivo && st.combateAtivo.ativo) {
    if (changes && changes.iniciativa !== undefined && OS.recordNextRoundInitiative) {
      OS.recordNextRoundInitiative(instanceId, inst.data.iniciativa);
    }
    if (
      changes &&
      (changes.addCondition !== undefined ||
        changes.removeConditionIndex !== undefined ||
        changes.isCriatura !== undefined) &&
      OS.recalculateCombatantTurnBudget
    ) {
      OS.recalculateCombatantTurnBudget(instanceId);
    }
  }
  OS.renderMesaSceneCards();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  OS.syncSceneTokenInitiative(inst);
  OS.scheduleMesaSceneSave();
  return inst;
};

OS.updateMesaNpcStats = function (mesaNpcId, changes) {
  if (!OS.activeMesaState || !OS.activeMesaState.isMestre) return null;
  var item = OS.getMesaNpcById(mesaNpcId);
  if (!item || !item.data) return null;
  if (!applyCreatureStatsChanges(item, changes)) return null;
  OS.renderMesaNpcsList();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  OS.saveMesaNpcsRemote();
  return item;
};

function rollCreatureEntity6B(entity, forcedValues) {
  if (!entity || !entity.data) return null;
  var info = OS.sanitizeCreature6BData(entity.data);
  var diceList = info.diceList;
  var forced = Array.isArray(forcedValues) ? forcedValues : null;
  var d = entity.data;
  var maxChambers = diceList.length;
  if (!maxChambers) return null;
  var blocked = OS.getRealDamagedChambers
    ? OS.getRealDamagedChambers(d, maxChambers)
    : Array.isArray(d.damagedChambers)
    ? d.damagedChambers.filter(function (i) { return Number.isInteger(i) && i >= 0 && i < maxChambers; })
    : [];
  var rawRolls = [];

  for (var c = 0; c < maxChambers; c++) {
    var sides = parseInt(diceList[c].slice(1), 10) || 6;
    if (blocked.indexOf(c) >= 0) {
      rawRolls.push(0);
    } else {
      var rolled =
        forced && c < forced.length && Number.isFinite(Number(forced[c]))
          ? Math.max(1, Math.min(sides, Math.trunc(Number(forced[c]))))
          : Math.floor(Math.random() * sides) + 1;
      rawRolls.push(rolled);
    }
  }

  var fadigaCount = countFadigaFromState(d);
  const cascade = projectFatigueTransition(rawRolls, fadigaCount, Math.max(0, cumulativeSheetPenalty(d.activeConditions) - fadigaCount), blocked);
  const effVals = cascade.values, fatZeroed = cascade.temporaryZeros;
  d.fatigueAbsorbed6B = cascade.absorbed;
  blocked = d.damagedChambers = cascade.damaged;

  var prevOrigLen = Array.isArray(d.originalChambers) ? d.originalChambers.length : 0;
  var nextOrig = rawRolls.map(function (v) { return String(v); });
  for (var oi = nextOrig.length; oi < prevOrigLen; oi++) {
    nextOrig.push("0");
  }
  d.originalChambers = nextOrig;
  for (var idx = 0; idx < maxChambers; idx++) {
    d["chamber-" + idx] = String(effVals[idx] !== undefined ? effVals[idx] : 0);
  }
  d.consumedChambers = [];
  d.fatigueZeroedChambers = fatZeroed.slice();
  var unionU = {};
  blocked.forEach(function (b) { unionU[b] = true; });
  fatZeroed.forEach(function (z) { unionU[z] = true; });
  d.usedChambers = Object.keys(unionU).map(Number).sort(function (a, b) { return a - b; });

  if (
    entity.instanceId &&
    OS.activeMesaState &&
    OS.activeMesaState.instance6BStates &&
    OS.activeMesaState.instance6BStates[entity.instanceId]
  ) {
    var instSt = OS.activeMesaState.instance6BStates[entity.instanceId];
    instSt.dados = diceList.map(function (dt) {
      return parseInt(String(dt).replace(/\D/g, ""), 10) || 6;
    });
    instSt.fatigueAbsorbed6B = cascade.absorbed;
    instSt.resultadosOriginais = rawRolls.slice();
    instSt.resultados = effVals.slice();
    instSt.consumidos = [];
    instSt.bloqueados = blocked.slice();
    instSt.zeradosPorFadiga = fatZeroed.slice();
    instSt.usados = d.usedChambers.slice();
    instSt.versao = Math.max(1, (Number(instSt.versao) || 0) + 1);
    OS.syncInstanceDataFromOwn6BState(entity, instSt);
  }

  var opInfo = OS.resolveCombatantOperationalInfo
    ? OS.resolveCombatantOperationalInfo(entity)
    : null;
  if (
    opInfo &&
    opInfo.operationalMode === "full_sheet" &&
    opInfo.kind !== "bestiary_monster" &&
    OS.resolveIndividual6BInitiative
  ) {
    entity.data.iniciativa = String(
      OS.resolveIndividual6BInitiative(entity.data, { fromChambersOnly: true })
    );
    entity.data._initiativeFrom6B = true;
  }

  entity.updatedAt = new Date().toISOString();
  return entity;
}

OS.rollSceneCreature6B = function (instanceId, forcedValues) {
  var inst = OS.getSceneCreatureById(instanceId);
  if (!inst || !inst.data) return null;
  if (OS.activeMesaState?.mesaId && OS.entityHasOwn6B(inst)) {
    if (forcedValues) return null;
    const pool=OS.activeMesaState.instance6BStates?.[instanceId];
    if (!pool?.enabled) return null;
    return pool.resultados?.length ? OS.renewInstanceOwn6B(instanceId,{expectedVersion:pool.versao}) :
      OS.rollInstanceOwn6B(instanceId,{expectedVersion:pool.versao});
  }
  rollCreatureEntity6B(inst, forcedValues);
  var st = OS.activeMesaState;
  if (
    st &&
    st.combateAtivo &&
    st.combateAtivo.ativo &&
    inst.data._initiativeFrom6B &&
    OS.recordNextRoundInitiative
  ) {
    OS.recordNextRoundInitiative(instanceId, inst.data.iniciativa);
  }
  OS.renderMesaSceneCards();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  OS.syncSceneTokenInitiative(inst);
  OS.scheduleMesaSceneSave();
  return inst;
};

OS.rollMesaNpc6B = function (mesaNpcId) {
  var item = OS.getMesaNpcById(mesaNpcId);
  if (!item || !item.data) return null;
  rollCreatureEntity6B(item);
  OS.renderMesaNpcsList();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  OS.saveMesaNpcsRemote();
  return item;
};

function getSlotSelectedDieFromData(d, slotCategory) {
  if (!d || typeof d !== "object") return "";
  var slug = String(slotCategory || "corpo_a_corpo").replace(/_/g, "-");
  return skillDice(d, "combate-" + slug).reverse().join(" + ");
}

OS.getSceneCreatureAttacks = function (instOrData) {
  var d = instOrData && instOrData.data ? instOrData.data : instOrData || {};
  var parsed = OS.parseEquipmentAttackLines
    ? OS.parseEquipmentAttackLines(d.equipamentos || "", d)
    : [];
  var out = [];
  var seenNames = {};

  parsed.forEach(function (atk, idx) {
    var key = atk.naturalKey || "natural-" + idx;
    var saved =
      (d.sceneAttackRolls && d.sceneAttackRolls[key]) ||
      (d.skillRollResults && d.skillRollResults[key]);
    var rollText = saved
      ? typeof saved === "string"
        ? saved
        : saved.text || ""
      : atk.lastWeaponRollText || "";
    seenNames[String(atk.name || "").trim().toLowerCase()] = true;
    out.push({
      index: out.length,
      key: key,
      name: atk.name,
      rawLine: atk.rawLine,
      skillDie: atk.naturalSkillDie || getSlotSelectedDieFromData(d, atk.slotCategory),
      damageExpr: atk.damageExpr || "d6",
      slotCategory: atk.slotCategory || "corpo_a_corpo",
      lastRollText: rollText
    });
  });

  if (Array.isArray(d.inventoryItems)) {
    d.inventoryItems.forEach(function (invItem, wIdx) {
      if (!invItem || invItem.group !== "armas" || !invItem.equipped) return;
      var lower = String(invItem.name || "").trim().toLowerCase();
      if (seenNames[lower]) return;
      seenNames[lower] = true;
      var cats = OS.getEquippedCategories ? OS.getEquippedCategories(invItem) : ["arma_curta"];
      var slot = cats[0] || "arma_curta";
      var sDie = getSlotSelectedDieFromData(d, slot);
      var dmg = (invItem.attrs && invItem.attrs.dano) || "d6";
      var key = "inv-" + (invItem.id || wIdx);
      var saved = d.sceneAttackRolls && d.sceneAttackRolls[key];
      var rollText = saved
        ? typeof saved === "string"
          ? saved
          : saved.text || ""
        : invItem.lastWeaponRollText || invItem.lastMeleeRollText || invItem.lastRangedRollText || "";
      out.push({
        index: out.length,
        key: key,
        invId: invItem.id,
        name: invItem.name,
        rawLine: "⚙ " + invItem.name + " — Perícia " + (sDie || "d4-2") + " + Dano " + dmg,
        skillDie: sDie,
        damageExpr: dmg,
        slotCategory: slot,
        lastRollText: rollText
      });
    });
  }

  return out;
};

function executeCreatureAttackRoll(entity, atk, chosenChambers, chamberValues, chamberBonus, isXerife6B, afterUpdate, withEffort) {
  var d = entity.data;
  var combatantRef = entity.instanceId || entity.id || null;
  var atkSlot = atk.slotCategory || "corpo_a_corpo";
  var hasActiveAim =
    !withEffort &&
    OS.combatActionController &&
    typeof OS.combatActionController.hasActiveAimForCombatant === "function" &&
    OS.combatActionController.hasActiveAimForCombatant(combatantRef, atkSlot);

  function completeCreatureAttackRoll(aimEval) {
    var skillDie = atk.skillDie || getSlotSelectedDieFromData(d, atk.slotCategory);
    var skillTotal = 0;
    var skillBreakdown = "";
    if (skillDie) {
      const pool = skillDie.split(" + ");
      const sRoll = OS.rollSelectedDiceDetailed
        ? OS.rollSelectedDiceDetailed(pool)
        : { results: pool.map(face => OS.generateDiceResult(face)) };
      skillTotal = Math.max(...sRoll.results);
      skillBreakdown = pool.map(face => "1" + face).join(" · ") + "(" + skillTotal + ")";
    } else {
      var rawD4 = OS.generateDiceResult
        ? OS.generateDiceResult("d4")
        : Math.floor(Math.random() * 4) + 1;
      skillTotal = rawD4 - 2;
      skillBreakdown = "1d4(" + rawD4 + ")-2";
    }

    var dmgExpr = atk.damageExpr || "d6";
    var dmgRoll = OS.rollWeaponDamageString
      ? OS.rollWeaponDamageString(dmgExpr)
      : { total: 1, label: dmgExpr };

    var aimBonus =
      aimEval && aimEval.confirmed === true && aimEval.applied && aimEval.aimRoll
        ? aimEval.aimRoll.totalBonus
        : 0;

    const effortRoll = withEffort ? rollMeleeEffort(chamberValues, OS.generateDiceResult) : null;
    const effortText = effortRoll?.die ? "Esforço 1" + effortRoll.die + " (+" + effortRoll.total + ")" : "";
    var finalTotal = skillTotal + dmgRoll.total + chamberBonus + aimBonus + (effortRoll?.total || 0);
    var rollText =
      "Perícia " +
      skillTotal +
      " + Dano " +
      dmgRoll.label +
      "(" +
      dmgRoll.total +
      ")" +
      (aimBonus > 0 ? " + Mira " + aimEval.aimRoll.breakdown + "(+" + aimBonus + ")" : "") +
      (effortText ? " + " + effortText : "") +
      " + " +
      (isXerife6B ? "6B Xerife" : "6B") +
      "(+" +
      chamberBonus +
      ") = " +
      finalTotal;

    if (!d.sceneAttackRolls || typeof d.sceneAttackRolls !== "object") {
      d.sceneAttackRolls = {};
    }
    d.sceneAttackRolls[atk.key] = {
      text: rollText,
      total: finalTotal,
      rolled: true,
      updatedAt: new Date().toISOString()
    };

    if (!d.skillRollResults || typeof d.skillRollResults !== "object") {
      d.skillRollResults = {};
    }
    d.skillRollResults[atk.key] = {
      text: rollText,
      total: finalTotal,
      rolled: true
    };
    var slotRollKey =
      "combate-" + String(atk.slotCategory || "corpo_a_corpo").replace(/_/g, "-");
    d.skillRollResults[slotRollKey] = {
      text: atk.name + ": " + rollText,
      rolled: true
    };

    if (atk.invId && Array.isArray(d.inventoryItems)) {
      var matchInv = d.inventoryItems.find(function (it) {
        return it && it.id === atk.invId;
      });
      if (matchInv) {
        matchInv.lastWeaponRoll = finalTotal;
        matchInv.lastWeaponRollText = rollText;
        if (atk.slotCategory === "corpo_a_corpo") {
          matchInv.lastMeleeRollText = rollText;
        } else {
          matchInv.lastRangedRollText = rollText;
        }
      }
    }

    entity.updatedAt = new Date().toISOString();
    if (typeof afterUpdate === "function") {
      afterUpdate();
    }

    var rollModal = document.getElementById("roll-modal");
    if (rollModal) {
      if (OS.syncTestCalcModalPlacement) {
        OS.syncTestCalcModalPlacement("roll-modal-test-calc-slot", false);
      }
      var creatureTitle = entity.name || d.nome || "Criatura";
      var titleEl = document.getElementById("roll-modal-title");
      var subEl = document.getElementById("roll-modal-sub");
      var detailsEl = document.getElementById("roll-modal-details");
      var totalEl = document.getElementById("roll-modal-total");
      var totalLabel = rollModal.querySelector(".roll-total-label");
      if (titleEl) titleEl.textContent = creatureTitle + " — " + atk.name;
      if (subEl) subEl.textContent = isXerife6B ? "Perícia + Dano + 6B Aberto do Xerife" : "Perícia + Dano + Valores do 6B";
      if (totalLabel) totalLabel.textContent = "Resultado Final";
      if (totalEl) totalEl.textContent = String(finalTotal);
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="roll-line">Perícia (' +
          escHtml(skillDie || "d4-2") +
          "): <strong>" +
          skillTotal +
          "</strong> (" +
          escHtml(skillBreakdown) +
          ")</div>" +
          '<div class="roll-line">Dano (' +
          escHtml(dmgExpr) +
          "): <strong>" +
          dmgRoll.total +
          "</strong> (" +
          escHtml(dmgRoll.label) +
          ")</div>" +
          (aimBonus > 0
            ? '<div class="roll-line">Mira (' +
              escHtml(aimEval.aimRoll.breakdown) +
              "): <strong>+" +
              aimBonus +
              "</strong></div>"
            : "") +
          '<div class="roll-line">' +
          (isXerife6B ? "6B Aberto do Xerife" : "Câmaras 6B") +
          " (" +
          (chamberValues.length
            ? chamberValues
                .map(function (v) {
                  return "+" + v;
                })
                .join(", ")
            : "0") +
          "): <strong>+" +
          chamberBonus +
          "</strong></div>" +
          (effortText ? '<div class="roll-line">' + effortText + '</div>' : '') +
          '<div class="roll-line roll-line-best">Total Final: <strong>' +
          finalTotal +
          "</strong></div>";
      }
      rollModal.classList.add("open");
    }

    if (OS.sendMesaFeedEvent && OS.activeMesaState && OS.activeMesaState.mesaId) {
      var visSel = OS.$("mesa-feed-visibilidade");
      var vis = visSel && visSel.value ? visSel.value : "todos";
      var feedText =
        "🎲 " +
        (entity.name || d.nome || "Criatura") +
        " rolou " +
        atk.name +
        ": " +
        rollText;
      OS.sendMesaFeedEvent(feedText, vis, "rolagem").catch(function (err) {
        console.warn("[rollCreatureEntityAttack feed]", err);
      });
    }

    return {
      instanceId: entity.instanceId || entity.mesaNpcId,
      attackKey: atk.key,
      attackName: atk.name,
      skillRoll: skillTotal,
      damageRoll: dmgRoll.total,
      aimBonus: aimBonus,
      aimRoll: aimBonus > 0 ? aimEval.aimRoll : null,
      aimOpId: aimEval && aimEval.opId ? aimEval.opId : null,
      chamberBonus: chamberBonus,
      selectedChambers: chosenChambers,
      effortRoll: effortRoll,
      total: finalTotal,
      rollText: rollText
    };
  }

  if (hasActiveAim) {
    // G6/G7: Aguarda confirmação autoritativa no servidor ANTES de aplicar o dado de mira à rolagem
    return OS.combatActionController
      .consumeAndApplyActiveAimForRangedAttack({
        combatantRef: combatantRef,
        weaponCategory: atkSlot,
        weaponId: atk.invId || null,
        weaponName: atk.name || null
      })
      .then(function (aimEval) {
        if (!aimEval || aimEval.confirmed !== true) {
          var errMsg = (aimEval && aimEval.message) || "Consumo de mira não confirmado pelo servidor.";
          if (typeof OS.showToast === "function") OS.showToast(errMsg, "error");
          return {
            aborted: true,
            aimBlocked: true,
            aimBonus: 0,
            aimEval: aimEval || null,
            error: errMsg
          };
        }
        return completeCreatureAttackRoll(aimEval);
      });
  }

  return completeCreatureAttackRoll({ applied: false, confirmed: false, aimRoll: null, totalBonus: 0 });
}

function rollCreatureEntityAttack(entity, attackSpec, optSelectedChambers, onReload6B, afterUpdate, playerCharacter = false) {
  if (!entity || !entity.data) return null;

  var attacks = OS.getSceneCreatureAttacks(entity);
  var atk = null;

  if (typeof attackSpec === "number") {
    atk = attacks[attackSpec] || attacks[0] || null;
  } else if (typeof attackSpec === "string") {
    var trimmed = attackSpec.trim();
    var asNum = /^\d+$/.test(trimmed) ? parseInt(trimmed, 10) : NaN;
    if (!isNaN(asNum) && attacks[asNum]) {
      atk = attacks[asNum];
    } else {
      atk =
        attacks.find(function (a) {
          return (
            a.key === trimmed ||
            a.name.toLowerCase() === trimmed.toLowerCase() ||
            a.rawLine === trimmed
          );
        }) ||
        attacks[0] ||
        null;
    }
  } else if (attackSpec && typeof attackSpec === "object") {
    atk =
      attacks.find(function (a) {
        return (
          (attackSpec.key && a.key === attackSpec.key) ||
          (typeof attackSpec.index === "number" && a.index === attackSpec.index) ||
          (attackSpec.name && a.name.toLowerCase() === String(attackSpec.name).toLowerCase())
        );
      }) || {
        index: typeof attackSpec.index === "number" ? attackSpec.index : 0,
        key: attackSpec.key || "natural-0",
        name: attackSpec.name || "Ataque",
        rawLine: attackSpec.rawLine || attackSpec.name || "Ataque",
        skillDie: attackSpec.skillDie || "",
        damageExpr: attackSpec.damageExpr || "d6",
        slotCategory: attackSpec.slotCategory || "corpo_a_corpo"
      };
  } else {
    atk = attacks[0] || null;
  }

  if (!atk) return null;

  var hasExplicitChambers =
    (Array.isArray(optSelectedChambers) && optSelectedChambers.length > 0) ||
    (attackSpec && typeof attackSpec === "object" && Array.isArray(attackSpec.selectedChambers) && attackSpec.selectedChambers.length > 0);
  var entityUsesOwn6B = OS.entityHasOwn6B
    ? OS.entityHasOwn6B(entity)
    : Boolean(
        entity &&
          entity.data &&
          (entity.data.hasOwn6B === true ||
            entity.data["has-own-6b"] === true ||
            (entity.data.own6B && entity.data.own6B.enabled === true))
      );

  const info = entity.ownerType === "player"
    ? OS.resolveCombatantOperationalInfo(entity.data, { isPlayer: playerCharacter })
    : OS.resolveCombatantOperationalInfo(entity);
  const validateSelection = attacks.includes(atk) && usesMeleeSelection(info, atk.slotCategory);
  const withEffort = validateSelection && playerCharacter && supportsMeleeEffort(info, atk.slotCategory);
  const supplied = optSelectedChambers ?? attackSpec?.selectedChambers;
  if (validateSelection || (entity.instanceId && OS.activeMesaState?.mesaId)) {
    if (entity.instanceId && !attacks.includes(atk)) return null;
    const mesa = OS.activeMesaState;
    const room = mesa?.mesaId;
    const isPlayer = entity.ownerType === "player";
    if (!mesa || (!isPlayer && !mesa.isMestre) || (supplied != null && !Array.isArray(supplied))) return null;
    const finish = (indices, values, bonus, shared) =>
      executeCreatureAttackRoll(entity, atk, indices, values, bonus, shared, afterUpdate, false);
    if (!isPlayer && !entityUsesOwn6B) {
      if (!OS.isXerife6BAvailable?.()) return null;
      if (!supplied) {
        OS.openXerife6BCreatureAttackModal(entity, atk, (i, v, b) => finish(i, v, b, true), true);
        return null;
      }
      const selection = snapshotPreview(OS.getXerife6BSnapshot("aberto"), supplied, "aberto", entity.instanceId || entity.mesaNpcId);
      if (!selection.valid) return null;
      if (!supplied.length) return finish([], [], 0, true);
      return OS.consumeXerife6B("aberto", selection.indices, selection.version).then(ok =>
        ok && OS.activeMesaState === mesa && mesa.mesaId === room
          ? finish(selection.indices, selection.values, selection.values.reduce((a, b) => a + b, 0), true) : null);
    }
    if (!isPlayer && entity.instanceId) {
      const pool = mesa.instance6BStates?.[entity.instanceId];
      if (!pool?.enabled || !Array.isArray(pool.resultados)) return null;
      const first = pool.resultados.findIndex((v, i) => v > 0 && !pool.usados.includes(i));
      const selection = snapshotPreview(pool, supplied ?? [first], "instancia", entity.instanceId);
      if (!selection.valid || !selection.indices.length) return null;
      return consumeInstanceSelection(selection).then(ok =>
        ok ? finish(selection.indices, selection.values, selection.values.reduce((a, b) => a + b, 0), false) : null);
    }
  }

  if (
    !validateSelection && !hasExplicitChambers &&
    !entityUsesOwn6B &&
    OS.isXerife6BAvailable &&
    OS.isXerife6BAvailable() &&
    OS.openXerife6BCreatureAttackModal
  ) {
    OS.openXerife6BCreatureAttackModal(entity, atk, function (chosen, values, bonus) {
      return executeCreatureAttackRoll(entity, atk, chosen, values, bonus, true, afterUpdate);
    });
    return null;
  }

  var d = entity.data;
  OS.sanitizeCreature6BData(d);
  var info6B = OS.resolveCreature6BInfo(d);
  var maxChambers = info6B.count;
  if (!Array.isArray(d.usedChambers)) d.usedChambers = [];

  var getAvailableChamberIndices = function () {
    var avail = [];
    for (var c = 0; c < maxChambers; c++) {
      var val = parseInt(String(d["chamber-" + c] || "0"), 10) || 0;
      if (val > 0 && d.usedChambers.indexOf(c) < 0 && !(OS.getRealDamagedChambers && OS.getRealDamagedChambers(d, maxChambers).includes(c))) {
        avail.push(c);
      }
    }
    return avail;
  };

  var availIndices = getAvailableChamberIndices();
  if (!availIndices.length && !validateSelection) {
    if (typeof onReload6B === "function") {
      onReload6B();
    } else {
      rollCreatureEntity6B(entity);
    }
    d = entity.data;
    availIndices = getAvailableChamberIndices();
  }

  var chosenChambers = null;
  if (Array.isArray(optSelectedChambers) && optSelectedChambers.length > 0) {
    chosenChambers = optSelectedChambers.slice();
  } else if (
    attackSpec &&
    typeof attackSpec === "object" &&
    Array.isArray(attackSpec.selectedChambers) &&
    attackSpec.selectedChambers.length > 0
  ) {
    chosenChambers = attackSpec.selectedChambers.slice();
  } else if (availIndices.length > 0) {
    chosenChambers = [availIndices[0]];
  } else {
    chosenChambers = [0];
  }

  if (validateSelection) {
    chosenChambers = supplied ?? chosenChambers;
    const selection = previewMeleeSelection({
      source: "ficha", room: OS.activeMesaState.mesaId, actor: entity.id || entity.mesaNpcId,
      results: Array.from({ length: maxChambers }, (_, i) => Number(d["chamber-" + i])),
      unavailable: Array.from({ length: maxChambers }, (_, i) => i).filter(i => !availIndices.includes(i))
    }, chosenChambers);
    if (!selection.valid || !chosenChambers.length) return null;
  }
  var chamberValues = [];
  var chamberBonus = 0;
  var consumedNow = [];
  chosenChambers.forEach(function (idx) {
    var cIdx = parseInt(String(idx), 10);
    if (isNaN(cIdx) || cIdx < 0 || cIdx >= maxChambers) return;
    if (d.usedChambers.indexOf(cIdx) >= 0) return;
    if (OS.getRealDamagedChambers && OS.getRealDamagedChambers(d, maxChambers).includes(cIdx)) return;
    var val = parseInt(String(d["chamber-" + cIdx] || "0"), 10) || 0;
    if (val <= 0) return;
    chamberValues.push(val);
    chamberBonus += val;
    consumedNow.push(cIdx);
    if (d.usedChambers.indexOf(cIdx) < 0) {
      d.usedChambers.push(cIdx);
    }
  });

  d.consumedChambers = consumedSheetIndices(d);
  if (
    consumedNow.length > 0 &&
    entity.instanceId &&
    OS.activeMesaState &&
    OS.activeMesaState.instance6BStates &&
    OS.activeMesaState.instance6BStates[entity.instanceId] &&
    OS.validateAndProjectOwn6BInstanceCommand
  ) {
    var instStateBeforeAtk = OS.activeMesaState.instance6BStates[entity.instanceId];
    var atkConsumeProj = OS.validateAndProjectOwn6BInstanceCommand(instStateBeforeAtk, {
      type: "CONSUME",
      indices: consumedNow
    });
    if (atkConsumeProj && atkConsumeProj.ok) {
      OS.syncInstanceDataFromOwn6BState(entity, atkConsumeProj.state);
    }
  }

  return executeCreatureAttackRoll(entity, atk, chosenChambers, chamberValues, chamberBonus, false, afterUpdate, withEffort);
}

OS.rollSceneCreatureAttack = function (instanceId, attackSpec, optSelectedChambers) {
  var inst = OS.getSceneCreatureById(instanceId);
  if (!inst || !inst.data) return null;
  const st=OS.activeMesaState;
  if(st?.mesaId && st.combateAtivo?.ativo && OS.getSupabaseClient && OS.attackResolution) {
    const key=mesaSessionKey(), map=st.activeMapId, combat=st.combateAtivo.id;
    return OS.getSupabaseClient().rpc("ler_resolucao_ataque",{p_mesa:st.mesaId}).then(reply=>{
      if(key!==mesaSessionKey() || !st.isMestre || st.activeMapId!==map || st.combateAtivo?.id!==combat)return null;
      if(reply.data?.ativo===true){
        const attacks=OS.getSceneCreatureAttacks(inst);
        const attack=typeof attackSpec==="object"?attackSpec:attacks.find(a=>a.key===attackSpec || a.name===attackSpec || a.index===attackSpec);
        if(!OS.prepareCreatureAttack?.(instanceId,attack))OS.showToast?.("Selecione o participante desta instância no Turn Tracker.");
        return null;
      }
      if(reply.data?.ativo===false || reply.error?.code==="PGRST202")return local();
      OS.showToast?.("A autorização do combate está indisponível.");return null;
    });
  }
  return local();
  function local(){return rollCreatureEntityAttack(
    inst,
    attackSpec,
    optSelectedChambers,
    function () {
      rollCreatureEntity6B(inst);
    },
    function () {
      OS.renderMesaSceneCards();
      if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
      OS.scheduleMesaSceneSave();
    }
  );}
};

OS.rollMesaNpcAttack = function (mesaNpcId, attackSpec, optSelectedChambers) {
  var item = OS.getMesaNpcById(mesaNpcId);
  if (!item || !item.data) return null;
  return rollCreatureEntityAttack(
    item,
    attackSpec,
    optSelectedChambers,
    function () {
      rollCreatureEntity6B(item);
    },
    function () {
      OS.renderMesaNpcsList();
      if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
      OS.saveMesaNpcsRemote();
    }
  );
};

OS.addPlayerToScene = async function (fichaId) {
  var st = OS.activeMesaState;
  var targetMapId = st.activeMapId, targetMesaId = st.mesaId;
  if (OS.loadMesaMapView && !targetMapId) return null;
  if (!st || !st.mesaId || !st.isMestre || !fichaId) return null;

  var fichaRow = (st.playerSheets || []).find(function (r) {
    return r && String(r.id) === String(fichaId);
  });
  if (!fichaRow) return null;

  var existingToken = (st.mesaTokens || []).find(function (t) {
    return (
      t &&
      t.owner_type === "player" &&
      String(t.owner_ref) === String(fichaRow.id)
    );
  });
  if (existingToken) {
    OS.renderMesaSceneCards();
    OS.renderMesaMapTokens();
    return existingToken;
  }

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return null;

  var d =
    fichaRow.dados && typeof fichaRow.dados === "object" ? fichaRow.dados : {};
  var charName =
    String(d.nome || fichaRow.nome_personagem || "Personagem").trim() ||
    "Personagem";
  var portraitUrl = d.retrato_url ? String(d.retrato_url).trim() : "";
  var freeCell = OS.findFirstFreeGridCell();

  var insRes = await client
    .from("mesa_tokens")
    .insert({
      mesa_id: targetMesaId,
      mapa_id: targetMapId,
      owner_type: "player",
      owner_ref: fichaRow.id,
      owner_user_id: fichaRow.usuario_id || null,
      display_name: charName.slice(0, 100),
      image_url: portraitUrl || null,
      grid_x: freeCell.x,
      grid_y: freeCell.y,
      iniciativa: OS.normalizeMesaInitiative(d.iniciativa)
    })
    .select("*")
    .single();

  if (!insRes || insRes.error || !insRes.data) {
    console.warn("[addPlayerToScene] Falha ao inserir token de jogador:", insRes && insRes.error);
    return null;
  }

  if (st.mesaId !== targetMesaId || st.activeMapId !== targetMapId) return insRes.data;
  if (!Array.isArray(st.mesaTokens)) st.mesaTokens = [];
  var alreadyInArr = st.mesaTokens.some(function (t) {
    return t && t.id === insRes.data.id;
  });
  if (!alreadyInArr) {
    st.mesaTokens.push(insRes.data);
  }

  OS.renderMesaSceneCards();
  OS.renderMesaPlayersCards();
  OS.renderMesaMapTokens();
  return insRes.data;
};

OS.removePlayerFromScene = async function (fichaId, tokenId) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.activeMapId || !st.isMestre || !fichaId) return false;
  var room = st.mesaId, mid = st.activeMapId;

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return false;
  var query = client
    .from("mesa_tokens")
    .delete()
    .eq("mesa_id", room)
    .eq("mapa_id", mid)
    .eq("owner_type", "player")
    .eq("owner_ref", fichaId);
  if (tokenId) query = query.eq("id", tokenId);
  var delRes = await query.select("id");

  if (!delRes || delRes.error || !delRes.data || !delRes.data.length) return false;
  if (OS.activeMesaState !== st || st.mesaId !== room || st.activeMapId !== mid) return false;

  st.mesaTokens = (st.mesaTokens || []).filter(function (t) {
    return !delRes.data.some(function (deleted) { return String(deleted.id) === String(t.id); });
  });

  OS.renderMesaSceneCards();
  OS.renderMesaPlayersCards();
  OS.renderMesaMapTokens();
  return true;
};

OS.addNpcMesaToScene = async function (mesaNpcId) {
  var st = OS.activeMesaState;
  var targetMapId = st.activeMapId, targetMesaId = st.mesaId;
  if (OS.loadMesaMapView && !targetMapId) return null;
  if (!st || !st.mesaId || !st.isMestre || !mesaNpcId) return null;

  var npcEntry = OS.getMesaNpcById(mesaNpcId);
  if (!npcEntry || !npcEntry.data) return null;

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return null;

  var createdMeta = OS.addCreatureToScene(npcEntry, { returnMeta: true });
  if (!createdMeta || !createdMeta.instance) return null;

  var instance = createdMeta.instance;
  var renamedFirst = createdMeta.renamedFirstSibling;
  var d = instance.data || {};
  var portraitUrl = d.retrato_url ? String(d.retrato_url).trim() : "";
  var freeCell = OS.findFirstFreeGridCell();

  var insRes = await client
    .from("mesa_tokens")
    .insert({
      mesa_id: targetMesaId,
      mapa_id: targetMapId,
      owner_type: "creature",
      owner_ref: instance.instanceId,
      owner_user_id: null,
      display_name: String(instance.name || d.nome || "Criatura").slice(0, 100),
      image_url: portraitUrl || null,
      grid_x: freeCell.x,
      grid_y: freeCell.y,
      iniciativa: OS.normalizeMesaInitiative(d.iniciativa)
    })
    .select("*")
    .single();

  if (!insRes || insRes.error || !insRes.data) {
    console.warn("[addNpcMesaToScene] Falha ao inserir token de criatura:", insRes && insRes.error);
    st.sceneCreatures = (st.sceneCreatures || []).filter(function (c) {
      return c && c.instanceId !== instance.instanceId;
    });
    if (renamedFirst && renamedFirst.instanceRef) {
      renamedFirst.instanceRef.name = renamedFirst.previousName;
      if (renamedFirst.instanceRef.data) {
        renamedFirst.instanceRef.data.nome = renamedFirst.previousName;
      }
    }
    return null;
  }

  // Se a 1ª instância do mesmo nome foi renomeada para "#1", atualiza o token dela também
  if (renamedFirst && renamedFirst.instanceId) {
    var newFirstLabel = String(renamedFirst.newName || "").slice(0, 100);
    var firstTok = (st.mesaTokens || []).find(function (t) {
      return (
        t &&
        t.owner_type === "creature" &&
        String(t.owner_ref) === String(renamedFirst.instanceId)
      );
    });
    if (firstTok) {
      firstTok.display_name = newFirstLabel;
    }
    await client
      .from("mesa_tokens")
      .update({
        display_name: newFirstLabel,
        updated_at: new Date().toISOString()
      })
      .eq("mesa_id", st.mesaId)
      .eq("owner_type", "creature")
      .eq("owner_ref", renamedFirst.instanceId);
  }

  if (st.mesaId !== targetMesaId) return { instance: instance, token: insRes.data };
  if (!Array.isArray(st.mesaTokens)) st.mesaTokens = [];
  if (st.activeMapId === targetMapId && !st.mesaTokens.some(function (t) { return t.id === insRes.data.id; })) st.mesaTokens.push(insRes.data);

  if (OS.initInstanceOwn6BOnServer) {
    await OS.initInstanceOwn6BOnServer(instance, {
      tokenId: insRes.data.id,
      mapaId: targetMapId
    });
  }

  // Se havia um popup apontando para este mesaNpcId (targetType === "mesa-npc") e esta é a única instância em cena,
  // redireciona/atualiza automaticamente o popup para a instância viva em cena (targetType === "scene")
  if (Array.isArray(st.gmPopups) && st.gmPopups.length > 0) {
    var sameSourceInScene = (st.sceneCreatures || []).filter(function (c) {
      return c && String(c.sourceId) === String(mesaNpcId);
    });
    if (sameSourceInScene.length === 1) {
      var upgradedPopup = false;
      st.gmPopups.forEach(function (p) {
        if (p && p.targetType === "mesa-npc" && String(p.targetId) === String(mesaNpcId)) {
          p.targetType = "scene";
          p.targetId = instance.instanceId;
          upgradedPopup = true;
        }
      });
      if (upgradedPopup && OS.saveGmPopupsStateLocal) {
        OS.saveGmPopupsStateLocal();
      }
    }
  }

  OS.persistMesaSceneImmediateLocal();
  await OS.flushMesaSceneRemoteSave();
  OS.renderMesaSceneCards();
  OS.renderMesaMapTokens();
  if (OS.renderMesaFloatingPopups) {
    OS.renderMesaFloatingPopups();
  }

  return {
    instance: instance,
    token: insRes.data
  };
};

OS.removeCreatureFromScene = async function (instanceId, tokenId) {
  var st = OS.activeMesaState, room = st.mesaId, mid = st.activeMapId;
  if (!st.isMestre || !room || !mid || !instanceId) return false;
  var client = OS.getSupabaseClient();
  if (!client) return false;
  var query = client.from("mesa_tokens").delete().eq("mesa_id", room).eq("mapa_id", mid).eq("owner_type", "creature").eq("owner_ref", instanceId);
  if (tokenId) query = query.eq("id", tokenId);
  var result = await query.select("id");
  if (result.error || !result.data || !result.data.length || OS.activeMesaState !== st || st.mesaId !== room || st.activeMapId !== mid) return false;
  var remaining = await client.from("mesa_tokens").select("id").eq("mesa_id", room).eq("owner_type", "creature").eq("owner_ref", instanceId);
  if (remaining.error || OS.activeMesaState !== st || st.mesaId !== room || st.activeMapId !== mid) return false;
  if (!remaining.data.length) {
    st.sceneCreatures = st.sceneCreatures.filter(function (c) { return c.instanceId !== instanceId; });
    st.gmPopups = st.gmPopups.filter(function (p) { return !(p.targetType === "scene" && p.targetId === instanceId); });
    if (st.instance6BStates) delete st.instance6BStates[instanceId];
    if (st.instance6BSelected) delete st.instance6BSelected[instanceId];
    if (st.instance6BFeedback) delete st.instance6BFeedback[instanceId];
    if (client && typeof client.rpc === "function") {
      Promise.resolve(client.rpc("remover_6b_instancia", { p_mesa: room, p_instance: instanceId })).catch(function () {});
    }
    OS.persistMesaSceneImmediateLocal(); await OS.flushMesaSceneRemoteSave();
  }
  await OS.loadMesaTokens();
  if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  return true;
};

function resolvePlayerFichaRow(fichaId) {
  var st = OS.activeMesaState;
  if (!st || !fichaId || (!st.isMestre && !st.currentUserId)) return null;
  var fichaRow = (st.playerSheets || []).find(function (r) {
    return r && String(r.id) === String(fichaId);
  });
  // Mesmo com cache antigo, a UI nunca abre a ficha de outro jogador.
  if (!st.isMestre && !(st.playerFichaId && String(st.playerFichaId) === String(fichaId)) &&
      !(fichaRow && st.currentUserId && String(fichaRow.usuario_id) === String(st.currentUserId))) return null;
  if (fichaRow && fichaRow.mesa_id && String(fichaRow.mesa_id) !== String(st.mesaId)) return null;
  if (!fichaRow && st.playerFichaId && String(st.playerFichaId) === String(fichaId)) {
    var liveData =
      OS.activeCharacterState && typeof OS.activeCharacterState === "object"
        ? OS.activeCharacterState
        : OS.getCharacterState
        ? OS.getCharacterState()
        : {};
    if (!st._ownPlayerFichaRow || String(st._ownPlayerFichaRow.id) !== String(fichaId)) {
      st._ownPlayerFichaRow = {
        id: st.playerFichaId,
        nome_personagem: (st.mesa && st.mesa.player_nome) || liveData.nome || "Meu Personagem",
        dados: liveData
      };
    } else if (liveData && st._ownPlayerFichaRow.dados !== liveData) {
      st._ownPlayerFichaRow.dados = liveData;
    }
    fichaRow = st._ownPlayerFichaRow;
  }
  return fichaRow || null;
}

/**
 * Constrói o corpo de combate do jogador para exibição na ficha flutuante (.mesa-floating-popup).
 */
OS.buildPlayerCombatCardBody = function (fichaRow, callbacks) {
  callbacks = callbacks || {};
  var d = (fichaRow && fichaRow.dados && typeof fichaRow.dados === "object") ? fichaRow.dados : {};

  var info6B = OS.getCreature6BDisplayInfo(d, { isPlayer: true });
  var chamberCount = info6B.count;
  var fadigaCount = countFadigaFromState(d);
  var usedChambers = info6B.usedChambers;
  var markedChambers = info6B.markedChambers;
  var damagedChambers = info6B.damagedChambers;
  var activeConds = Array.isArray(d.activeConditions) ? d.activeConditions : [];
  var fateTokens = (d.fateTokens && typeof d.fateTokens === "object") ? d.fateTokens : { vermelha: 0, azul: 0, verde: 0, preta: 0 };

  var remVal = d["rem-atual"] !== undefined && d["rem-atual"] !== "" ? d["rem-atual"] : (d.rem || 0);

  var chambersHtml = "";
  for (var ci = 0; ci < chamberCount; ci++) {
    var cVal = d["chamber-" + ci] !== undefined && d["chamber-" + ci] !== "" ? d["chamber-" + ci] : "0";
    var isUsed = usedChambers.indexOf(ci) >= 0 || markedChambers.indexOf(ci) >= 0;
    var isDamaged = damagedChambers.indexOf(ci) >= 0;
    var chamberClass = "scene-chamber-pill" + (isUsed ? " is-used" : "") + (isDamaged ? " is-damaged" : "");
    var chamberTitle = isDamaged
      ? "Câmara " + (ci + 1) + " (Bloqueada por Ferimento)"
      : "Clique para marcar/desmarcar câmara " + (ci + 1) + " (Valor: " + cVal + ")";
    chambersHtml +=
      '<button type="button" class="' + chamberClass + '" data-action="toggle-chamber" data-chamber="' + ci + '" title="' + chamberTitle + '">' +
      (isDamaged ? "✕" : escHtml(cVal)) +
      '</button>';
  }

  var condsHtml = "";
  if (!activeConds.length) {
    condsHtml = '<span class="scene-cond-empty">Sem condições ativas</span>';
  } else {
    activeConds.forEach(function (c, cIdx) {
      var cLabel = typeof c === "string" ? c : (c && (c.nome || c.name || c.id)) || "Condição";
      var cDeg = typeof c === "object" && c && c.grau !== undefined && c.grau !== null ? " " + c.grau : "";
      condsHtml +=
        '<span class="scene-cond-tag" data-cond-index="' + cIdx + '">' +
        escHtml(cLabel + cDeg) +
        ' <button type="button" class="scene-cond-remove" data-action="remove-cond" data-cond-index="' + cIdx + '" aria-label="Remover condição">×</button></span>';
    });
  }

  var attacks = OS.getSceneCreatureAttacks(d);
  var ataquesHtml = attacks.length
    ? attacks.map(function (atk, atkIdx) {
        var rollBadgeHtml = atk.lastRollText
          ? '<span class="weapon-roll-result rolled" data-attack-key="' + escHtml(atk.key) + '">' + escHtml(atk.lastRollText) + '</span>'
          : '<span class="weapon-roll-result" data-attack-key="' + escHtml(atk.key) + '" hidden></span>';
        return (
          '<div class="scene-attack-line" data-attack-index="' + atkIdx + '" data-attack-key="' + escHtml(atk.key) + '">' +
          '  <div class="scene-attack-main">' +
          '    <span class="scene-attack-label">' + escHtml(atk.rawLine || atk.name) + '</span>' +
          '    <button type="button" class="btn btn-secondary btn-small scene-attack-roll-btn" data-action="roll-attack" data-attack-index="' + atkIdx + '" data-attack-key="' + escHtml(atk.key) + '" title="Rolar ' + escHtml(atk.name) + '">🎲 Rolar</button>' +
          '  </div>' +
          rollBadgeHtml +
          '</div>'
        );
      }).join("")
    : '<div class="scene-attack-empty">Sem armas/ataques equipados</div>';

  var bodyEl = document.createElement("div");
  bodyEl.className = "player-combat-card-body";
  bodyEl.innerHTML =
    '<div class="scene-card-compact-summary">' +
    '  <span>Def: <strong>' + escHtml(d.defesa || "0") + '</strong></span>' +
    '  <span>Inic: <strong>' + escHtml(d.iniciativa || "0") + '</strong></span>' +
    '  <span>Fadiga: <strong>' + fadigaCount + '</strong></span>' +
    '  <span>REM: <strong>' + escHtml(remVal) + '</strong></span>' +
    '</div>' +
    '<div class="scene-card-stats-row">' +
    '  <label class="scene-stat-field">' +
    '    <span>Defesa</span>' +
    '    <input type="number" class="field-line player-defesa-input" value="' + escHtml(d.defesa || "0") + '">' +
    '  </label>' +
    '  <label class="scene-stat-field">' +
    '    <span>Iniciativa</span>' +
    '    <input type="number" class="field-line player-init-input" value="' + escHtml(d.iniciativa || "0") + '">' +
    '  </label>' +
    '  <div class="scene-stat-field">' +
    '    <span>Fadiga</span>' +
    '    <div class="scene-fadiga-controls">' +
    '      <button type="button" class="btn btn-secondary btn-small" data-action="fadiga-minus">-</button>' +
    '      <strong class="scene-fadiga-val">' + fadigaCount + '</strong>' +
    '      <button type="button" class="btn btn-secondary btn-small" data-action="fadiga-plus">+</button>' +
    '    </div>' +
    '  </div>' +
    '</div>' +
    '<div class="player-fate-row">' +
    '  <div class="player-fate-pill pill-vermelha" title="Fichas Vermelhas (Ataque / Ação)">' +
    '    <span>🔴 Vermelha</span>' +
    '    <strong>' + (fateTokens.vermelha || 0) + '</strong>' +
    '  </div>' +
    '  <div class="player-fate-pill pill-azul" title="Fichas Azuis (Defesa / Reação)">' +
    '    <span>🔵 Azul</span>' +
    '    <strong>' + (fateTokens.azul || 0) + '</strong>' +
    '  </div>' +
    '  <div class="player-fate-pill pill-verde" title="Fichas Verdes (Cura / Recuperação)">' +
    '    <span>🟢 Verde</span>' +
    '    <strong>' + (fateTokens.verde || 0) + '</strong>' +
    '  </div>' +
    '  <div class="player-fate-pill pill-preta" title="Fichas Pretas (Sobrevivência)">' +
    '    <span>⚫ Preta</span>' +
    '    <strong>' + (fateTokens.preta || 0) + '</strong>' +
    '  </div>' +
    '</div>' +
    '<div class="scene-card-6b-block">' +
    '  <div class="scene-card-6b-top">' +
    '    <span class="field-label">Tambor 6B (' + (damagedChambers.length ? (chamberCount - damagedChambers.length) + "/" + chamberCount + " livres" : chamberCount + " câmaras") + ')</span>' +
    '    <button type="button" class="btn btn-secondary btn-small" data-action="roll-6b">🎲 Rolar 6B</button>' +
    '  </div>' +
    '  <div class="scene-chambers-row" data-chamber-count="' + chamberCount + '">' +
    chambersHtml +
    '  </div>' +
    '</div>' +
    woundControls(chamberCount, damagedChambers, canChoosePlayerWound(fichaRow)) +
    '<div class="scene-card-conds-block">' +
    '  <div class="scene-conds-list">' + condsHtml + '</div>' +
    '  <div class="scene-cond-add-row">' +
    '    <input type="text" class="field-line player-cond-input" placeholder="Adicionar condição (ex: Sangrando)">' +
    '    <button type="button" class="btn btn-secondary btn-small" data-action="add-cond">+</button>' +
    '  </div>' +
    '</div>' +
    '<div class="scene-card-attacks">' + ataquesHtml + '</div>' +
    '<footer class="scene-card-footer">' +
    '  <button type="button" class="btn btn-secondary btn-small btn-player-open-sheet" data-action="open-full-sheet">Visualizar Ficha Completa</button>' +
    '</footer>';

  var defInp = bodyEl.querySelector(".player-defesa-input");
  if (defInp && typeof callbacks.onUpdateStats === "function") {
    defInp.addEventListener("change", function () {
      callbacks.onUpdateStats({ defesa: defInp.value });
    });
  }
  var initInp = bodyEl.querySelector(".player-init-input");
  if (initInp && typeof callbacks.onUpdateStats === "function") {
    initInp.addEventListener("change", function () {
      callbacks.onUpdateStats({ iniciativa: initInp.value });
    });
  }

  bodyEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var act = btn.getAttribute("data-action");
    if (act === "apply-wound" || act === "heal-wound") {
      submitWound(bodyEl, act, damagedChambers, Number(d.versao6B || 0), callbacks);
    } else if (act === "fadiga-minus") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ fadiga: Math.max(0, fadigaCount - 1) });
      }
    } else if (act === "fadiga-plus") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ fadiga: Math.min(40, fadigaCount + 1) });
      }
    } else if (act === "roll-6b") {
      if (typeof callbacks.onRoll6B === "function") {
        callbacks.onRoll6B();
      }
    } else if (act === "consume-selected-6b" && isSceneInstance) {
      var stNow = OS.getInstanceOwn6BState ? OS.getInstanceOwn6BState(target.instanceId) : null;
      var toConsume = selectedConsume.slice();
      if (!toConsume.length && stNow && Array.isArray(stNow.resultados)) {
        for (var k = 0; k < stNow.dados.length; k++) {
          if (
            stNow.usados.indexOf(k) === -1 &&
            stNow.bloqueados.indexOf(k) === -1 &&
            Number(stNow.resultados[k]) > 0
          ) {
            toConsume = [k];
            break;
          }
        }
      }
      if (toConsume.length && OS.consumeInstanceOwn6B) {
        OS.consumeInstanceOwn6B(target.instanceId, toConsume);
      }
    } else if (act === "open-defender-damage-modal" && isSceneInstance) {
      if (OS.openDefenderDamageModal) {
        OS.openDefenderDamageModal(target.instanceId, 1);
      }
    } else if (act === "renew-6b" && isSceneInstance) {
      if (OS.renewInstanceOwn6B) {
        OS.renewInstanceOwn6B(target.instanceId);
      }
    } else if (act === "toggle-chamber") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({
          toggleChamber: btn.getAttribute("data-chamber")
        });
      }
    } else if (act === "add-cond") {
      var cInp = bodyEl.querySelector(".player-cond-input");
      if (cInp && cInp.value.trim() && typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ addCondition: cInp.value.trim() });
      }
    } else if (act === "remove-cond") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({
          removeConditionIndex: parseInt(btn.getAttribute("data-cond-index"), 10)
        });
      }
    } else if (act === "roll-attack") {
      var atkIdx = parseInt(btn.getAttribute("data-attack-index"), 10);
      var atkKey = btn.getAttribute("data-attack-key");
      if (typeof callbacks.onRollAttack === "function") {
        callbacks.onRollAttack(!isNaN(atkIdx) ? atkIdx : atkKey);
      }
    } else if (act === "open-full-sheet") {
      if (typeof callbacks.onOpenFullSheet === "function") {
        callbacks.onOpenFullSheet();
      }
    }
  });

  return bodyEl;
};

OS.updatePlayerSheetStats = function (fichaId, changes) {
  var st = OS.activeMesaState;
  if (!st) return null;
  changes = changes || {};
  var fichaRow = resolvePlayerFichaRow(fichaId);
  if (!fichaRow || !fichaRow.dados) return null;
  const base=deepClone(fichaRow.dados), d=deepClone(base);
  if(st.legacy6BRoom===st.mesaId && !Object.keys(changes).length && st._ownPlayerSheetDados){
    // A rolagem legada prepara os campos do cilindro antes de chamar o painel.
    const original=OS.sheetSaveBaseline?.(st._ownPlayerSheetDados)||st._ownPlayerSheetDados;
    for(const k of Object.keys(d)){
      if(!k.startsWith("chamber-") && !["activeConditions","defesa","iniciativa","originalChambers","defenseIndices6B",
        "fatigueAbsorbed6B","fatigueZeroedChambers","damagedChambers","usedChambers","consumedChambers",
        "markedChambers","hasPerformedInitialReload"].includes(k))continue;
      if(Object.hasOwn(original,k))base[k]=original[k];else delete base[k];
    }
  }
  const protectedChange=changes.wound || changes.toggleChamber!==undefined || changes.fadiga!==undefined;
  const removed=d.activeConditions?.[changes.removeConditionIndex];
  const name=String(changes.addCondition || removed?.nome || removed?.name || removed || "").toLowerCase();
  if (st.mesaId && st.legacy6BRoom !== st.mesaId && (protectedChange || ["fatigado","envenenado","doente"].includes(name))) {
    if (fichaId!==st.playerFichaId || !OS.individual6BConnected?.() || !canChoosePlayerWound(fichaRow)) { OS.showToast?.("Operação reservada ao titular na mesa.","error"); return null; }
    const versao=Number(d.versao6B || 0);
    if (changes.wound) {
      if (changes.wound.version!==versao || changes.wound.before!==JSON.stringify(OS.getRealDamagedChambers?.(d,6) || [])) return null;
      return OS.commandIndividual6B(changes.wound.operation==="HEAL_DAMAGE"?"CURA":"DANO",[changes.wound.index],{}, {},versao);
    }
    if (changes.toggleChamber!==undefined) return OS.commandIndividual6B("CONSUMO",[Number(changes.toggleChamber)],{}, {},versao);
    return OS.commandIndividual6B("CONDICAO",[],{nome:changes.fadiga!==undefined?"Fatigado":name[0].toUpperCase()+name.slice(1),grau:changes.fadiga ?? (changes.addCondition?1:0)}, {},versao);
  }
  const previousFatigue = countFadigaFromState(deepClone(d));
  const distribution = () => distributeEffective6B(Array.from({ length: 6 }, (_, i) => d["chamber-" + i]), d.defenseIndices6B);
  const before = distribution();
  var info6B = OS.getCreature6BDisplayInfo(deepClone(d), { isPlayer: true });
  var maxChambers = info6B.count;

  if (changes.defesa !== undefined) {
    d.defesa = String(changes.defesa);
  }
  if (changes.iniciativa !== undefined) {
    d.iniciativa = String(changes.iniciativa);
  }
  if (changes.fadiga !== undefined) {
    setFadigaInState(d, changes.fadiga);
    refreshSheetFatigue(d, maxChambers, true);
  }
  if (changes.wound) {
    if (!canChoosePlayerWound(fichaRow) || !applyEntityWound({ data: d }, changes.wound, maxChambers)) return null;
  }
  if (changes.toggleChamber !== undefined) {
    var chIdx = parseInt(String(changes.toggleChamber), 10);
    if (!isNaN(chIdx) && chIdx >= 0 && chIdx < maxChambers) {
      const blocked = OS.getRealDamagedChambers?.(d, maxChambers) || d.damagedChambers || [];
      if (blocked.includes(chIdx) || d.fatigueZeroedChambers?.includes(chIdx)) return null;
      if (!Array.isArray(d.usedChambers)) d.usedChambers = [];
      var pos = d.usedChambers.indexOf(chIdx);
      if (pos >= 0) d.usedChambers.splice(pos, 1);
      else d.usedChambers.push(chIdx);
      d.consumedChambers = consumedSheetIndices(d);
    }
  }
  if (changes.addCondition) {
    if (!Array.isArray(d.activeConditions)) d.activeConditions = [];
    var condName = String(changes.addCondition).trim();
    if (condName) {
      var exists = d.activeConditions.some(function (c) {
        var n = typeof c === "string" ? c : c && (c.nome || c.name || c.id);
        return String(n || "").toLowerCase() === condName.toLowerCase();
      });
      if (!exists) {
        d.activeConditions.push({ id: generateUid("cond"), nome: condName });
      }
    }
  }
  if (changes.removeConditionIndex !== undefined) {
    if (Array.isArray(d.activeConditions)) {
      d.activeConditions.splice(changes.removeConditionIndex, 1);
    }
  }

  if (changes.addCondition || changes.removeConditionIndex !== undefined) refreshSheetFatigue(d, maxChambers, previousFatigue !== countFadigaFromState(d));

  const statsChanged = (changes.fadiga !== undefined || changes.wound || changes.addCondition || changes.removeConditionIndex !== undefined)
    && Array.isArray(d.originalChambers) && d.originalChambers.length === 6 && maxChambers === 6 && !d.freeEdit;
  if (statsChanged) {
    const after = distribution();
    if (changes.defesa === undefined && after.defense !== before.defense) d.defesa = String((Number(d.defesa) || 0) + after.defense - before.defense);
    if (changes.iniciativa === undefined && after.initiative !== before.initiative) d.iniciativa = String(resolveIndividual6BInitiative(d, {fromChambersOnly:true}));
  }
  if(!st.mesaId || st.isMestre || st.playerFichaId!==fichaId ||
     (fichaRow.usuario_id && fichaRow.usuario_id!==st.currentUserId))return null;
  const visit=mesaSessionKey(), session=OS.authSession;
  const patch=changedFields(base,d);
  const intent={base,patch,visit,id:fichaId,origin:st._playerOrigin};
  st._statsDraft=intent;
  return observeSave("stats/"+sheetKey(),(async()=>{
    const saved=await OS.saveActivePlayerMesaSheet(patch,intent);
    if(visit!==mesaSessionKey() || session!==OS.authSession || st.playerFichaId!==fichaId)return null;
    if(!saved){
      OS.showMesaToast?.("Atributos sem confirmação. Revise o rascunho antes de salvar.",true);
      return null;
    }
    if(st._statsDraft===intent)st._statsDraft=null;
    fichaRow.dados=deepClone(st._ownPlayerSheetDados);
    if (st.combateAtivo && st.combateAtivo.ativo) {
      if ((changes.iniciativa !== undefined || (statsChanged && distribution().initiative !== before.initiative)) && OS.recordNextRoundInitiative) {
        OS.recordNextRoundInitiative(fichaRow.id, d.iniciativa);
      }
      if (
        (changes.addCondition !== undefined || changes.removeConditionIndex !== undefined) &&
        OS.recalculateCombatantTurnBudget
      ) {
        OS.recalculateCombatantTurnBudget(fichaRow.id);
      }
    }

    OS.renderMesaSceneCards?.();
    OS.renderMesaFloatingPopups?.();
    return fichaRow;
  })(),Boolean);
};

OS.rollPlayerPopup6B = function (fichaId) {
  if (OS.activeMesaState?.mesaId && OS.activeMesaState.legacy6BRoom !== OS.activeMesaState.mesaId) return fichaId===OS.activeMesaState.playerFichaId && OS.individual6BConnected?.() ? OS.rollCylinderDice() : null;
  var st = OS.activeMesaState;
  if (!st) return null;
  var fichaRow = resolvePlayerFichaRow(fichaId);
  if (!fichaRow || !fichaRow.dados) return null;

  var d = fichaRow.dados;
  if (d.freeEdit === undefined) d.freeEdit = false;

  var rolledViaCylinder = false;
  if (
    st.playerFichaId &&
    String(st.playerFichaId) === String(fichaId) &&
    typeof OS.rollCylinderDice === "function" &&
    typeof document !== "undefined" &&
    document.querySelectorAll(".chamber-input").length > 0 &&
    (!OS.isCylinderEmpty || OS.isCylinderEmpty())
  ) {
    OS.rollCylinderDice();
    if (typeof OS.collectState === "function") {
      var collected = OS.collectState();
      Object.assign(d, collected);
      OS.activeCharacterState = d;
    }
    rolledViaCylinder = true;
  }

  if (!rolledViaCylinder) {
    var info6B = OS.getCreature6BDisplayInfo(d, { isPlayer: true });
    if (!eligibleDamageIndices(info6B.count, info6B.damagedChambers).length) return null;
    const previouslyRolled = d.hasPerformedInitialReload !== false && (d.originalChambers || []).some(v => Number(v) > 0);
    if (previouslyRolled && info6B.availableValues.length) return null;
    if (previouslyRolled) setFadigaInState(d, countFadigaFromState(d) + 1);
    var diceList = info6B.diceList;
    var rawRolls = [];
    for (var c = 0; c < diceList.length; c++) {
      var dieStr = diceList[c] || "d6";
      var rolled = OS.generateDiceResult
        ? OS.generateDiceResult(dieStr)
        : Math.floor(Math.random() * (parseInt(dieStr.slice(1), 10) || 6)) + 1;
      rawRolls.push(parseInt(rolled, 10) || 0);
    }
    d.originalChambers = rawRolls.map(String);
    d.consumedChambers = [];
    d.usedChambers = [];
    d.fatigueZeroedChambers = [];
    d.fatigueAbsorbed6B = 0;
    refreshSheetFatigue(d, diceList.length, true);
    const values = diceList.map((_, i) => Number(d["chamber-" + i]));
    const allocation = distributeEffective6B(values, d.defenseIndices6B);
    d.defesa = String(allocation.defense);
    d.iniciativa = String(resolveIndividual6BInitiative(d, {fromChambersOnly:true}));
    if (st.combateAtivo?.ativo) OS.recordNextRoundInitiative?.(fichaId,d.iniciativa);
    d.hasPerformedInitialReload = true;
    if (diceList.length === 6 && OS.openDefenseModal && OS.defenseRollState) {
      const room = st.mesaId, user = st.currentUserId;
      const raw = d.originalChambers.slice();
      Object.assign(OS.defenseRollState, {originalRoll:rawRolls, roll:values, selected:[], distribute(indices) {
        if (OS.activeMesaState !== st || room !== st.mesaId || user !== st.currentUserId) return false;
        const latest = resolvePlayerFichaRow(fichaId);
        if (!latest || JSON.stringify(latest.dados.originalChambers) !== JSON.stringify(raw) ||
            values.some((v,i)=>Number(latest.dados["chamber-"+i]) !== v)) return false;
        const before = distributeEffective6B(values, latest.dados.defenseIndices6B);
        const after = distributeEffective6B(values, indices);
        latest.dados.defenseIndices6B = indices.slice();
        latest.dados.defesa=String(Number(latest.dados.defesa) + after.defense - before.defense);
        latest.dados.iniciativa=String(resolveIndividual6BInitiative(latest.dados,{fromChambersOnly:true}));
        OS.updatePlayerSheetStats(fichaId, {});
        return true;
      }});
      OS.openDefenseModal();
    }
  }

  OS.updatePlayerSheetStats(fichaId, {});
  return fichaRow;
};

OS.rollPlayerPopupAttack = function (fichaId, attackSpec, optSelectedChambers) {
  if (OS.activeMesaState?.mesaId && OS.activeMesaState.legacy6BRoom !== OS.activeMesaState.mesaId) {
    if (OS.activeMesaState.playerFichaId!==fichaId || !OS.individual6BConnected?.()) return null;
    const row=resolvePlayerFichaRow(fichaId);
    const attacks=OS.getSceneCreatureAttacks(row?.dados || {});
    const atk=Number.isInteger(attackSpec) ? attacks[attackSpec] : attacks.find(a=>a.key===attackSpec);
    if (!atk) return null;
    const natural=atk.key.match(/^natural-([0-9]+)$/);
    const id=natural ? "__natural_"+natural[1]+"__" : atk.key.startsWith("inv-") ? atk.key.slice(4) : null;
    return id ? OS.rollEquippedWeapon(id,atk.slotCategory,optSelectedChambers) : null;
  }
  var st = OS.activeMesaState;
  if (!st) return null;
  var fichaRow = resolvePlayerFichaRow(fichaId);
  if (!fichaRow || !fichaRow.dados) return null;
  OS.getCreature6BDisplayInfo(fichaRow.dados, { isPlayer: true });
  var pseudoEntity = {
    id: fichaRow.id,
    ownerType: "player",
    name: fichaRow.dados.nome || fichaRow.nome_personagem || "Jogador",
    data: fichaRow.dados
  };
  return rollCreatureEntityAttack(
    pseudoEntity,
    attackSpec,
    optSelectedChambers,
    function () {
      OS.rollPlayerPopup6B(fichaId);
    },
    function () {
      OS.updatePlayerSheetStats(fichaId, {});
    },
    isPlayerCharacterSheet(fichaRow.dados, fichaRow.classe)
  );
};

/**
 * Constrói o corpo de combate compartilhado entre .scene-creature-card (Em Cena)
 * e .mesa-floating-popup (ficha flutuante de criatura).
 * Lê e grava diretamente sobre a mesma referência de dados (target.data).
 */
OS.buildCreatureCombatCardBody = function (target, callbacks) {
  callbacks = callbacks || {};
  var d = (target && target.data) || {};
  var isSceneInstance = !!(target && target.instanceId);
  var inst6BState =
    isSceneInstance && OS.getInstanceOwn6BState
      ? OS.getInstanceOwn6BState(target.instanceId)
      : null;

  OS.sanitizeCreature6BData(d);
  var info6B = OS.resolveCreature6BInfo(d);
  var chamberCount = info6B.count;
  var cfg6bText = info6B.cfgText;

  var fadigaCount = inst6BState ? inst6BState.fadiga : countFadigaFromState(d);
  var usedChambers = Array.isArray(d.usedChambers) ? d.usedChambers : [];
  var damagedChambers = inst6BState?.enabled
    ? inst6BState.bloqueados
    : OS.getRealDamagedChambers
    ? OS.getRealDamagedChambers(d, vitalityCount(target, chamberCount))
    : Array.isArray(d.damagedChambers)
    ? d.damagedChambers
    : [];
  var fatigueZeroed = inst6BState
    ? inst6BState.zeradosPorFadiga
    : Array.isArray(d.fatigueZeroedChambers)
    ? d.fatigueZeroedChambers
    : [];
  var consumedChambers = inst6BState
    ? inst6BState.consumidos
    : usedChambers.filter(function (i) {
        return damagedChambers.indexOf(i) === -1 && fatigueZeroed.indexOf(i) === -1;
      });
  var selectedConsume =
    isSceneInstance &&
    OS.activeMesaState &&
    OS.activeMesaState.instance6BSelected &&
    Array.isArray(OS.activeMesaState.instance6BSelected[target.instanceId])
      ? OS.activeMesaState.instance6BSelected[target.instanceId]
      : [];
  var activeConds = Array.isArray(d.activeConditions) ? d.activeConditions : [];

  var chambersHtml = "";
  var compactChambersVals = [];
  var availableCount = 0;
  for (var ci = 0; ci < chamberCount; ci++) {
    var cVal =
      d["chamber-" + ci] !== undefined && d["chamber-" + ci] !== ""
        ? d["chamber-" + ci]
        : "0";
    var isUsed = usedChambers.indexOf(ci) >= 0;
    var isDamaged = damagedChambers.indexOf(ci) >= 0;
    var isFatZero = !isDamaged && fatigueZeroed.indexOf(ci) >= 0;
    var isConsumed = !isDamaged && !isFatZero && consumedChambers.indexOf(ci) >= 0;
    var isAvail = !isUsed && !isDamaged && !isFatZero && parseInt(String(cVal), 10) > 0;
    var isSelConsume = isAvail && selectedConsume.indexOf(ci) >= 0;

    if (isAvail) {
      availableCount++;
      compactChambersVals.push(String(cVal));
    }

    var pillCls =
      "scene-chamber-pill" +
      (isUsed ? " is-used" : "") +
      (isConsumed ? " is-consumed" : "") +
      (isDamaged ? " is-damaged" : "") +
      (isFatZero ? " is-fatigue-zero" : "") +
      (isAvail ? " is-available" : "") +
      (isSelConsume ? " is-selected-consume" : "");

    var dieLabel = (info6B.diceList && info6B.diceList[ci]) || "d6";
    var pillTitle = isDamaged
      ? "Câmara " + (ci + 1) + " (" + dieLabel + ") — Bloqueada por Dano"
      : isFatZero
      ? "Câmara " + (ci + 1) + " (" + dieLabel + ") — Zerada por Fadiga"
      : isConsumed
      ? "Câmara " + (ci + 1) + " (" + dieLabel + ") — Consumida"
      : "Clique para selecionar/alternar câmara " + (ci + 1) + " (" + dieLabel + ": " + cVal + ")";

    chambersHtml +=
      '<button type="button" class="' +
      pillCls +
      '" data-action="toggle-chamber" data-chamber="' +
      ci +
      '" data-die-type="' +
      escHtml(dieLabel) +
      '" data-chamber-state="' +
      (isDamaged ? "damaged" : isFatZero ? "fatigue-zero" : isConsumed ? "consumed" : isAvail ? "available" : "unrolled") +
      '" title="' +
      escHtml(pillTitle) +
      '">' +
      escHtml(cVal) +
      "</button>";
  }
  var compact6bSummary = compactChambersVals.length
    ? compactChambersVals.join(",")
    : cfg6bText;

  var instanceStatusHtml = "";
  var instanceActionsHtml = "";
  var instanceFeedbackHtml = "";
  if (isSceneInstance && chamberCount > 0) {
    var verNum = inst6BState ? inst6BState.versao : 0;
    var isExhausted = inst6BState ? !!inst6BState.esgotado : (verNum > 0 && availableCount === 0);
    var allDamaged = damagedChambers.length >= chamberCount;
    var fbObj =
      OS.activeMesaState &&
      OS.activeMesaState.instance6BFeedback &&
      OS.activeMesaState.instance6BFeedback[target.instanceId];

    instanceStatusHtml =
      '<div class="instance-6b-status-bar" data-instance-id="' +
      escHtml(target.instanceId) +
      '">' +
      '  <span class="instance-6b-stat-chip chip-available">Disponíveis: <strong data-stat="available">' +
      availableCount +
      "</strong></span>" +
      '  <span class="instance-6b-stat-chip chip-consumed">Consumidos: <strong data-stat="consumed">' +
      consumedChambers.length +
      "</strong></span>" +
      '  <span class="instance-6b-stat-chip chip-damaged">Bloqueados: <strong data-stat="damaged">' +
      damagedChambers.length +
      "</strong></span>" +
      '  <span class="instance-6b-stat-chip chip-fatigue">Fadiga: <strong data-stat="fatigue">' +
      fadigaCount +
      "</strong></span>" +
      '  <span class="instance-6b-stat-chip">v<strong data-stat="version">' +
      verNum +
      "</strong></span>" +
      "</div>";

    instanceActionsHtml =
      '<div class="instance-6b-actions-row">' +
      '  <button type="button" class="btn btn-secondary btn-small" data-action="consume-selected-6b"' +
      (availableCount === 0 ? " disabled" : "") +
      ' title="Consumir dados disponíveis selecionados (ou o primeiro disponível)">' +
      (selectedConsume.length > 0 ? "Consumir (" + selectedConsume.length + ")" : "Consumir 1º Disponível") +
      "</button>" +
      '  <button type="button" class="btn btn-secondary btn-small" data-action="open-defender-damage-modal"' +
      (allDamaged ? " disabled" : "") +
      ' title="Abrir modal para o defensor escolher quais dados intactos perderá por dano">🛡️ Dano (Escolha do Defensor)</button>' +
      '  <button type="button" class="btn btn-secondary btn-small" data-action="renew-6b"' +
      (!isExhausted || allDamaged ? " disabled" : "") +
      ' title="Renovar 6B da instância (disponível ao esgotar todos os dados intactos; aplica +1 Fadiga)">🔄 Renovar 6B (+1 Fadiga)</button>' +
      "</div>";

    instanceFeedbackHtml =
      '<div class="instance-6b-feedback' +
      (fbObj && fbObj.isError ? " is-error" : "") +
      '" data-instance-feedback="' +
      escHtml(target.instanceId) +
      '"' +
      (fbObj && fbObj.text ? "" : " hidden") +
      ">" +
      escHtml((fbObj && fbObj.text) || "") +
      "</div>";
  }

  var condsHtml = "";
  if (!activeConds.length) {
    condsHtml = '<span class="scene-cond-empty">Sem condições</span>';
  } else {
    activeConds.forEach(function (c, cIdx) {
      var cLabel =
        typeof c === "string"
          ? c
          : (c && (c.nome || c.name || c.id)) || "Condição";
      var cDeg =
        typeof c === "object" && c && c.grau !== undefined && c.grau !== null
          ? " " + c.grau
          : "";
      condsHtml +=
        '<span class="scene-cond-tag" data-cond-index="' +
        cIdx +
        '">' +
        escHtml(cLabel + cDeg) +
        ' <button type="button" class="scene-cond-remove" data-action="remove-cond" data-cond-index="' +
        cIdx +
        '" aria-label="Remover condição">×</button></span>';
    });
  }

  var sceneAttacks = OS.getSceneCreatureAttacks(target);
  var ataquesHtml = sceneAttacks.length
    ? sceneAttacks
        .map(function (atk, atkIdx) {
          var rollBadgeHtml = atk.lastRollText
            ? '<span class="weapon-roll-result rolled" data-attack-key="' +
              escHtml(atk.key) +
              '">' +
              escHtml(atk.lastRollText) +
              "</span>"
            : '<span class="weapon-roll-result" data-attack-key="' +
              escHtml(atk.key) +
              '" hidden></span>';
          return (
            '<div class="scene-attack-line" data-attack-index="' +
            atkIdx +
            '" data-attack-key="' +
            escHtml(atk.key) +
            '">' +
            '  <div class="scene-attack-main">' +
            '    <span class="scene-attack-label">' +
            escHtml(atk.rawLine || atk.name) +
            "</span>" +
            '    <button type="button" class="btn btn-secondary btn-small scene-attack-roll-btn" data-action="roll-attack" data-attack-index="' +
            atkIdx +
            '" data-attack-key="' +
            escHtml(atk.key) +
            '" title="Rolar ' +
            escHtml(atk.name) +
            '">🎲 Rolar</button>' +
            "  </div>" +
            rollBadgeHtml +
            "</div>"
          );
        })
        .join("")
    : '<div class="scene-attack-empty">Sem ataques listados</div>';

  var bodyEl = document.createElement("div");
  bodyEl.className = "creature-combat-card-body";
  bodyEl.innerHTML =
    '<div class="scene-card-compact-summary">' +
    '  <span>Def: <strong>' +
    escHtml(d.defesa || "0") +
    "</strong></span>" +
    '  <span>Inic: <strong>' +
    escHtml(d.iniciativa || "0") +
    "</strong></span>" +
    '  <span>Fadiga: <strong>' +
    fadigaCount +
    "</strong></span>" +
    '  <span>6B: <strong>' +
    escHtml(compact6bSummary) +
    "</strong></span>" +
    "</div>" +
    '<div class="scene-card-stats-row">' +
    '  <label class="scene-stat-field">' +
    "    <span>Defesa</span>" +
    '    <input type="number" class="field-line scene-defesa-input" value="' +
    escHtml(d.defesa || "0") +
    '">' +
    "  </label>" +
    '  <label class="scene-stat-field">' +
    "    <span>Iniciativa</span>" +
    '    <input type="number" class="field-line scene-init-input" value="' +
    escHtml(d.iniciativa || "0") +
    '">' +
    "  </label>" +
    '  <div class="scene-stat-field">' +
    "    <span>Fadiga</span>" +
    '    <div class="scene-fadiga-controls">' +
    '      <button type="button" class="btn btn-secondary btn-small" data-action="fadiga-minus">-</button>' +
    '      <strong class="scene-fadiga-val">' +
    fadigaCount +
    "</strong>" +
    '      <button type="button" class="btn btn-secondary btn-small" data-action="fadiga-plus">+</button>' +
    "    </div>" +
    "  </div>" +
    "</div>" +
    '<div class="scene-card-6b-block">' +
    '  <div class="scene-card-6b-top">' +
    '    <span class="field-label">6B (' +
    escHtml(cfg6bText) +
    ")</span>" +
    '    <button type="button" class="btn btn-secondary btn-small" data-action="roll-6b">🎲 Rolar 6B</button>' +
    "  </div>" +
    instanceStatusHtml +
    '  <label class="field-label">Configuração 6B <input type="text" class="field-line scene-config-6b-input" aria-label="Configuração 6B" value="' + escHtml(cfg6bText) + '" placeholder="2d6" pattern="[1-9][0-9]*[dD](4|6|8|10|12)(\\s*\\+\\s*[1-9][0-9]*[dD](4|6|8|10|12))*" required></label>' +
    '  <button type="button" class="btn btn-secondary btn-small" data-action="save-6b-config">Salvar 6B</button>' +
    '  <div class="scene-chambers-row" data-chamber-count="' +
    chamberCount +
    '">' +
    chambersHtml +
    "</div>" +
    instanceActionsHtml +
    instanceFeedbackHtml +
    "</div>" +
    woundControls(vitalityCount(target, chamberCount), damagedChambers, OS.activeMesaState?.isMestre) +
    '<div class="scene-card-conds-block">' +
    '  <div class="scene-conds-list">' +
    condsHtml +
    "</div>" +
    '  <div class="scene-cond-add-row">' +
    '    <input type="text" class="field-line scene-cond-input" placeholder="Adicionar condição (ex: Sangrando)">' +
    '    <button type="button" class="btn btn-secondary btn-small" data-action="add-cond">+</button>' +
    "  </div>" +
    "</div>" +
    '<div class="scene-card-attacks">' +
    ataquesHtml +
    "</div>" +
    (d.notas
      ? '<div class="scene-card-notes">' + escHtml(d.notas) + "</div>"
      : "") +
    '<footer class="scene-card-footer">' +
    '  <button type="button" class="btn btn-secondary btn-small btn-scene-open-sheet" data-action="open-sheet">Editar Ficha Completa</button>' +
    "</footer>";

  var defInp = bodyEl.querySelector(".scene-defesa-input");
  if (defInp && typeof callbacks.onUpdateStats === "function") {
    defInp.addEventListener("change", function () {
      callbacks.onUpdateStats({ defesa: defInp.value });
    });
  }
  var initInp = bodyEl.querySelector(".scene-init-input");
  if (initInp && typeof callbacks.onUpdateStats === "function") {
    initInp.addEventListener("change", function () {
      callbacks.onUpdateStats({ iniciativa: initInp.value });
    });
  }

  bodyEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var act = btn.getAttribute("data-action");
    if (act === "apply-wound" || act === "heal-wound") {
      submitWound(bodyEl, act, damagedChambers, inst6BState?.versao, callbacks);
    } else if (act === "save-6b-config") {
      var configInput = bodyEl.querySelector(".scene-config-6b-input");
      if (configInput && configInput.reportValidity() && typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ config6BText: configInput.value });
      }
    } else if (act === "fadiga-minus") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ fadiga: Math.max(0, fadigaCount - 1), expectedVersion: inst6BState?.versao });
      }
    } else if (act === "fadiga-plus") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ fadiga: Math.min(40, fadigaCount + 1), expectedVersion: inst6BState?.versao });
      }
    } else if (act === "roll-6b") {
      if (typeof callbacks.onRoll6B === "function") {
        callbacks.onRoll6B();
      }
    } else if (act === "consume-selected-6b" && isSceneInstance) {
      var stNow = OS.getInstanceOwn6BState ? OS.getInstanceOwn6BState(target.instanceId) : null;
      var toConsume = selectedConsume.slice();
      if (!toConsume.length && stNow && Array.isArray(stNow.resultados)) {
        for (var k = 0; k < stNow.dados.length; k++) {
          if (
            stNow.usados.indexOf(k) === -1 &&
            stNow.bloqueados.indexOf(k) === -1 &&
            Number(stNow.resultados[k]) > 0
          ) {
            toConsume = [k];
            break;
          }
        }
      }
      if (toConsume.length && OS.consumeInstanceOwn6B) {
        OS.consumeInstanceOwn6B(target.instanceId, toConsume);
      }
    } else if (act === "open-defender-damage-modal" && isSceneInstance) {
      if (OS.openDefenderDamageModal) {
        OS.openDefenderDamageModal(target.instanceId, 1);
      }
    } else if (act === "renew-6b" && isSceneInstance) {
      if (OS.renewInstanceOwn6B) {
        OS.renewInstanceOwn6B(target.instanceId);
      }
    } else if (act === "toggle-chamber") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({
          toggleChamber: btn.getAttribute("data-chamber")
        });
      }
    } else if (act === "add-cond") {
      var cInp = bodyEl.querySelector(".scene-cond-input");
      if (cInp && cInp.value.trim() && typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({ addCondition: cInp.value.trim() });
      }
    } else if (act === "remove-cond") {
      if (typeof callbacks.onUpdateStats === "function") {
        callbacks.onUpdateStats({
          removeConditionIndex: parseInt(btn.getAttribute("data-cond-index"), 10)
        });
      }
    } else if (act === "roll-attack") {
      var atkIdx = parseInt(btn.getAttribute("data-attack-index"), 10);
      var atkKey = btn.getAttribute("data-attack-key");
      if (typeof callbacks.onRollAttack === "function") {
        callbacks.onRollAttack(!isNaN(atkIdx) ? atkIdx : atkKey);
      }
    } else if (act === "open-sheet") {
      if (typeof callbacks.onOpenSheet === "function") {
        callbacks.onOpenSheet();
      }
    }
  });

  return bodyEl;
};

function getCombatantModeBadgeMeta(opInfo) {
  if (!opInfo) return { cls: "is-unset", label: "Modo não definido" };
  if (opInfo.operationalMode === "creature_mode") {
    return { cls: "is-creature-mode", label: "Modo Criatura" };
  }
  if (opInfo.operationalMode === "full_sheet") {
    return { cls: "is-full-sheet", label: "Ficha Completa" };
  }
  return { cls: "is-unset", label: "Modo não definido" };
}

OS.renderMesaSceneCards = function () {
  OS.refreshAttackPreparation?.();
  var grid = OS.$("mesa-em-cena-list");
  if (!OS.activeMesaState || !OS.activeMesaState.isMestre) {
    if (grid) grid.innerHTML = "";
    return;
  }
  var badge = OS.$("mesa-em-cena-count-badge");
  var st = OS.activeMesaState;
  var creatures = (st && Array.isArray(st.sceneCreatures)) ? st.sceneCreatures : [];
  var allTokens = (st && Array.isArray(st.mesaTokens)) ? st.mesaTokens : [];
  if (st.activeMapId) {
    creatures = creatures.filter(function (c) {
      return allTokens.some(function (t) {
        return t.owner_type === "creature" && t.owner_ref === c.instanceId && t.mapa_id === st.activeMapId;
      });
    });
  }
  var playerTokens = allTokens.filter(function (t) {
    return t && t.owner_type === "player";
  });
  var totalCount = playerTokens.length + creatures.length;

  if (badge) {
    badge.textContent = totalCount + " em cena";
  }

  var toggleAllBtn = OS.$("btn-toggle-all-scene-cards");
  if (toggleAllBtn) {
    toggleAllBtn.setAttribute("hidden", "");
    toggleAllBtn.hidden = true;
  }

  if (!grid) return;

  grid.innerHTML = "";
  if (totalCount === 0) {
    grid.classList.add("is-empty");
    grid.innerHTML =
      '<p class="mesa-dropzone-placeholder">Nenhuma ficha ou criatura em cena. Use "Colocar em Cena" nas listas abaixo.</p>';
    return;
  }

  grid.classList.remove("is-empty");

  // 1) Jogadores em cena: tira compacta (.mesa-scene-card.mesa-compact-row.is-player-entity)
  playerTokens.forEach(function (pToken) {
    var fichaRow = (st.playerSheets || []).find(function (r) {
      return r && String(r.id) === String(pToken.owner_ref);
    });
    var d =
      fichaRow && fichaRow.dados && typeof fichaRow.dados === "object"
        ? fichaRow.dados
        : {};

    var charName =
      d.nome ||
      (fichaRow && fichaRow.nome_personagem) ||
      pToken.display_name ||
      "Personagem";
    var defesaVal =
      d.defesa !== undefined && d.defesa !== "" ? String(d.defesa) : "10";
    var initVal =
      d.iniciativa !== undefined && d.iniciativa !== ""
        ? String(d.iniciativa)
        : "0";
    var fadigaVal = fichaRow ? countFadigaFromState(d) : 0;
    var portraitUrl = d.retrato_url
      ? String(d.retrato_url).trim()
      : pToken.image_url
      ? String(pToken.image_url).trim()
      : "";

    var playerInfo6B = OS.getCreature6BDisplayInfo(d, { isPlayer: true });
    var vidaText = playerInfo6B.vidaText;
    var activeConds = Array.isArray(d.activeConditions) ? d.activeConditions : [];

    var pCard = document.createElement("article");
    pCard.className = "mesa-scene-card mesa-compact-row is-player-entity";
    pCard.dataset.fichaId = pToken.owner_ref;
    pCard.dataset.tokenId = pToken.id || "";

    var avatarHtml = portraitUrl
      ? '<div class="mesa-compact-avatar is-circular"><img src="' +
        escHtml(portraitUrl) +
        '" alt="Retrato de ' +
        escHtml(charName) +
        '"></div>'
      : '<div class="mesa-compact-avatar is-circular">🤠</div>';

    pCard.innerHTML =
      '<div class="mesa-compact-row-main">' +
      avatarHtml +
      '  <div class="mesa-compact-info">' +
      '    <div class="mesa-scene-title-row">' +
      '      <strong class="mesa-compact-title scene-player-name" title="' + escHtml(charName) + '">' +
      escHtml(charName) +
      '      </strong>' +
      '      <span class="mesa-entity-badge type-player">Jogador</span>' +
      '    </div>' +
      '    <div class="mesa-scene-badges-row">' +
      '      <span class="scene-badge badge-init" title="Iniciativa">⚡ ' + escHtml(initVal) + '</span>' +
      '      <span class="scene-badge badge-def" title="Defesa">🛡️ ' + escHtml(defesaVal) + '</span>' +
      '      <span class="scene-badge badge-health" title="Câmaras / Vida">❤️ ' + vidaText + '</span>' +
      (fadigaVal > 0 ? '      <span class="scene-badge badge-fadiga" title="Fadiga">💤 ' + fadigaVal + '</span>' : '') +
      (activeConds.length > 0 ? '      <span class="scene-badge badge-conds" title="Condições Ativas: ' + escHtml(activeConds.map(function(c){return typeof c === "string" ? c : c.nome;}).join(", ")) + '">⚠️ ' + activeConds.length + '</span>' : '') +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<div class="mesa-compact-actions">' +
      '  <button type="button" class="btn btn-secondary btn-small btn-scene-open-sheet" data-action="open-popup" title="Abrir ficha flutuante (Popup)">⧉ Ficha</button>' +
      '  <button type="button" class="btn btn-secondary btn-small scene-player-remove-btn" data-action="remove-player-scene" title="Remover jogador de Em Cena">×</button>' +
      '</div>';

    var viewBtn = pCard.querySelector(".btn-scene-open-sheet");
    if (viewBtn) {
      viewBtn.addEventListener("click", function () {
        OS.openOrFocusPlayerPopup(pToken.owner_ref);
      });
    }
    var remBtn = pCard.querySelector(".scene-player-remove-btn");
    if (remBtn) {
      remBtn.addEventListener("click", function () {
        OS.removePlayerFromScene(pToken.owner_ref);
      });
    }

    var actionsEl = pCard.querySelector(".mesa-compact-actions");
    OS.appendTokenVisibilityButton(actionsEl, pToken);
    if (OS.appendCombatJoinButton) OS.appendCombatJoinButton(actionsEl, pToken);
    grid.appendChild(pCard);
  });

  // 2) Criaturas / NPCs em cena: tira compacta (.mesa-scene-card.mesa-compact-row.is-creature-entity)
  creatures.forEach(function (inst) {
    var d = inst.data || {};
    var norm = OS.normalizeLegacyNpcDataReadOnly ? OS.normalizeLegacyNpcDataReadOnly(inst) : null;
    var opInfo = norm ? norm.operationalInfo : OS.resolveCombatantOperationalInfo(inst);
    var modeMeta = getCombatantModeBadgeMeta(opInfo);
    var charName = inst.name || d.nome || "Criatura";
    var tipoEfetivo = norm ? norm.tipoFichaEfetivo : (d.tipo_ficha || "criatura");
    var tipoLabel = tipoEfetivo === "monstro" ? "Monstro" : (tipoEfetivo === "npc" ? "NPC" : "Criatura");
    var badgeClass = tipoEfetivo === "npc" ? "type-npc" : "type-creature";
    var defesaVal = d.defesa !== undefined && d.defesa !== "" ? String(d.defesa) : "10";
    var initVal = d.iniciativa !== undefined && d.iniciativa !== "" ? String(d.iniciativa) : "0";
    var fadigaVal = countFadigaFromState(norm ? norm.data : d);
    var portraitUrl = d.retrato_url ? String(d.retrato_url).trim() : "";

    var info6B = norm ? norm.sixBInfo : OS.getCreature6BDisplayInfo(d);
    var chamberCount = info6B.count;
    var damagedChambers = info6B.damagedChambers;
    const totalVida = vitalityCount(inst, chamberCount);
    const feridas = OS.getRealDamagedChambers?.(d, totalVida) || damagedChambers;
    var vidaText = totalVida ? (totalVida - feridas.length) + "/" + totalVida : "—";
    var activeConds = Array.isArray(d.condicoes) ? d.condicoes : (Array.isArray(d.activeConditions) ? d.activeConditions : []);

    var card = document.createElement("article");
    card.className = "mesa-scene-card scene-creature-card mesa-compact-row is-creature-entity";
    card.dataset.instanceId = inst.instanceId;
    card.dataset.operationalMode = opInfo.operationalMode || "unset";

    var avatarHtml = portraitUrl
      ? '<div class="mesa-compact-avatar is-circular"><img src="' +
        escHtml(portraitUrl) +
        '" alt="Retrato de ' +
        escHtml(charName) +
        '"></div>'
      : '<div class="mesa-compact-avatar is-circular">' + (tipoEfetivo === "npc" ? '👤' : '💀') + '</div>';

    card.innerHTML =
      '<div class="mesa-compact-row-main">' +
      avatarHtml +
      '  <div class="mesa-compact-info">' +
      '    <div class="mesa-scene-title-row">' +
      '      <strong class="mesa-compact-title scene-creature-name" title="' + escHtml(charName) + '">' +
      escHtml(charName) +
      '      </strong>' +
      '      <span class="mesa-entity-badge ' + badgeClass + '">' + escHtml(tipoLabel) + '</span>' +
      '      <span class="mesa-mode-badge ' + modeMeta.cls + '" title="Modalidade operacional em combate">' + escHtml(modeMeta.label) + '</span>' +
      '    </div>' +
      '    <div class="mesa-scene-badges-row">' +
      '      <span class="scene-badge badge-init" title="Iniciativa">⚡ ' + escHtml(initVal) + '</span>' +
      '      <span class="scene-badge badge-def" title="Defesa">🛡️ ' + escHtml(defesaVal) + '</span>' +
      '      <span class="scene-badge badge-health" title="Câmaras / Vida">❤️ ' + vidaText + '</span>' +
      (fadigaVal > 0 ? '      <span class="scene-badge badge-fadiga" title="Fadiga">💤 ' + fadigaVal + '</span>' : '') +
      (activeConds.length > 0 ? '      <span class="scene-badge badge-conds" title="Condições Ativas: ' + escHtml(activeConds.map(function(c){return typeof c === "string" ? c : (c.nome || c.name);}).join(", ")) + '">⚠️ ' + activeConds.length + '</span>' : '') +
      '    </div>' +
      '  </div>' +
      '</div>' +
      '<div class="mesa-compact-actions">' +
      '  <button type="button" class="btn btn-secondary btn-small btn-scene-open-sheet" data-action="open-popup" title="Abrir ficha flutuante (Popup)">⧉ Ficha</button>' +
      '  <button type="button" class="btn btn-secondary btn-small scene-card-remove-btn" data-action="remove-scene" title="Remover da cena">×</button>' +
      '</div>';

    var cActionsEl = card.querySelector(".mesa-compact-actions");
    card.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-action]");
      if (!btn) return;
      var act = btn.getAttribute("data-action");
      if (act === "open-popup") {
        OS.openOrFocusCreaturePopup({
          from: "scene",
          instanceId: inst.instanceId
        });
      } else if (act === "remove-scene") {
        OS.removeCreatureFromScene(inst.instanceId);
      }
    });

    OS.appendTokenVisibilityButton(cActionsEl, OS.getSceneToken(inst.instanceId));
    if (OS.appendCombatJoinButton) OS.appendCombatJoinButton(cActionsEl, OS.getSceneToken(inst.instanceId));

    grid.appendChild(card);
  });
};

OS.toggleAllSceneCreatureCards = function () {
  var list = (OS.activeMesaState && OS.activeMesaState.sceneCreatures) || [];
  if (!list.length) return;
  var allCollapsed = list.every(function (c) {
    return c && c.collapsed === true;
  });
  var nextState = !allCollapsed;
  var nowIso = new Date().toISOString();
  list.forEach(function (c) {
    if (c) {
      c.collapsed = nextState;
      c.updatedAt = nowIso;
    }
  });
  OS.renderMesaSceneCards();
  OS.scheduleMesaSceneSave();
};

/* ─── 4d. Jogadores da Mesa (Visualização Somente Leitura pelo Mestre) ─── */

OS.loadMesaPlayersSheets = async function (mesaIdArg,strict,validRead) {
  var mesaId =
    mesaIdArg || (OS.activeMesaState && OS.activeMesaState.mesaId);
  if (!mesaId) return [];

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) {
    OS.activeMesaState.playerSheets = [];
    OS.renderMesaPlayersCards();
    return [];
  }

  const member=mesaSessionKey(),state=OS.activeMesaState;
  if (!member || !state.isMestre || mesaId!==state.mesaId) return [];
  const request=state._sheetsRead=(state._sheetsRead||0)+1;
  const stale=()=>!member || member!==mesaSessionKey() || state._sheetsRead!==request ||
    mesaId!==state.mesaId || !state.isMestre || (validRead && !validRead());
  try {
    var res = await client
      .from("fichas")
      .select("*")
      .eq("mesa_id", mesaId)
      .order("updated_at", { ascending: false });

    if(stale())return [];
    if(res.error)throw res.error;
    var rows = (res && Array.isArray(res.data)) ? res.data : [];
    var filtered = rows.filter(function (row) {
      var d = row.dados && typeof row.dados === "object" ? row.dados : {};
      return !(
        d.isBestiaryCustom === true ||
        d.tipo_ficha === "npc" ||
        d.tipo_ficha === "monstro" ||
        row.classe === "npc" ||
        row.classe === "monstro"
      );
    });

    const edit=state.gmEditingSheet;
    const old=state.playerSheets?.find(r=>r.id===edit?.fichaId);
    state.playerSheets = filtered;
    if (edit?.mode==="player-readonly") {
      const row=filtered.find(r=>r.id===edit.fichaId);
      renderSheetSnapshot(()=>{
        if (!row) {
          OS.clearForm({freeEdit:false});
          OS.closeMesaSheetEditor();
        } else if (JSON.stringify(old)!==JSON.stringify(row)) {
          OS.openPlayerSheetReadOnlyForGm(row,true);
        }
      });
    }
    OS.renderMesaPlayersCards();
    OS.renderMesaFloatingPopups?.();
    if (OS.activeMesaState.isMestre && OS.renderMesaSceneCards) {
      OS.renderMesaSceneCards();
    }
    return filtered;
  } catch (err) {
    if(stale())return [];
    if(err?.code==="42501"){OS.invalidateMesaAuthority();return [];}
    if(strict===true)throw err;
    console.warn("[mesaScreen] Erro ao carregar fichas dos jogadores da mesa:", err);
    OS.activeMesaState.playerSheets = [];
    OS.renderMesaPlayersCards();
    return [];
  }
};

OS.renderMesaEmCenaPlaceholder = function () {
  var listEl = OS.$("mesa-em-cena-list");
  var badgeEl = OS.$("mesa-em-cena-count-badge");
  var toggleAllBtn = OS.$("btn-toggle-all-scene-cards");
  if (badgeEl) badgeEl.textContent = "0 em cena";
  if (toggleAllBtn) {
    toggleAllBtn.setAttribute("hidden", "");
    toggleAllBtn.hidden = true;
  }
  if (listEl) {
    listEl.classList.add("is-empty");
    listEl.innerHTML =
      '<p class="mesa-dropzone-placeholder">Nenhuma ficha ou criatura em cena. Use "Colocar em Cena" nas listas abaixo.</p>';
  }
};

OS.renderMesaPlayersCards = function () {
  var grid = OS.$("mesa-players-grid");
  var badge = OS.$("mesa-players-count-badge");
  var list = (OS.activeMesaState && OS.activeMesaState.playerSheets) || [];
  var tokens = (OS.activeMesaState && OS.activeMesaState.mesaTokens) || [];
  var inScenePlayerRefs = {};
  tokens.forEach(function (t) {
    if (t && t.owner_type === "player" && t.owner_ref) {
      inScenePlayerRefs[String(t.owner_ref)] = true;
    }
  });

  if (badge) {
    badge.textContent = list.length + " na mesa";
  }
  if (!grid) return;

  grid.innerHTML = "";
  if (!list.length) {
    grid.innerHTML =
      '<p class="mesa-compact-empty">Nenhuma ficha de jogador vinculada a esta mesa no momento.</p>';
    return;
  }

  list.forEach(function (row) {
    var d = row.dados && typeof row.dados === "object" ? row.dados : {};
    var isInScene = !!inScenePlayerRefs[String(row.id)];
    var card = document.createElement("article");
    card.className =
      "mesa-compact-row mesa-player-card" + (isInScene ? " is-in-scene" : "");
    card.dataset.fichaId = row.id;

    var charName =
      d.nome || row.nome_personagem || "Personagem sem nome";
    var charClass =
      row.classe || d.antecedente || d.alcunha || "Forasteiro";
    var charLevel =
      row.nivel !== undefined && row.nivel !== null
        ? row.nivel
        : d.nivel || 1;
    var defesaVal = d.defesa || "10";
    var initVal = d.iniciativa || "0";
    var portraitUrl = d.retrato_url ? String(d.retrato_url).trim() : "";

    var avatarHtml = portraitUrl
      ? '<div class="mesa-compact-avatar"><img src="' +
        escHtml(portraitUrl) +
        '" alt="Retrato de ' +
        escHtml(charName) +
        '"></div>'
      : '<div class="mesa-compact-avatar">🤠</div>';

    card.innerHTML =
      '<div class="mesa-compact-row-main">' +
      avatarHtml +
      '  <div class="mesa-compact-info">' +
      '    <strong class="mesa-compact-title mesa-player-name">' +
      escHtml(charName) +
      (isInScene
        ? ' <span class="mesa-in-scene-pill" title="Já está em cena">Em Cena</span>'
        : "") +
      "</strong>" +
      '    <span class="mesa-compact-meta mesa-player-sub">Nv ' +
      escHtml(charLevel) +
      " • " +
      escHtml(charClass) +
      " • Def " +
      escHtml(defesaVal) +
      " • Inic " +
      escHtml(initVal) +
      "</span>" +
      "  </div>" +
      "</div>" +
      '<div class="mesa-compact-actions mesa-player-actions">' +
      '  <button type="button" class="btn btn-secondary btn-small btn-player-scene-toggle" data-ficha-id="' +
      escHtml(row.id) +
      '">' +
      (isInScene ? "Remover de Cena" : "Colocar em Cena") +
      "</button>" +
      '  <button type="button" class="btn btn-secondary btn-small btn-view-player-sheet" data-ficha-id="' +
      escHtml(row.id) +
      '">Visualizar Ficha</button>' +
      "</div>";

    var sceneToggleBtn = card.querySelector(".btn-player-scene-toggle");
    if (sceneToggleBtn) {
      sceneToggleBtn.addEventListener("click", function () {
        if (isInScene) {
          OS.removePlayerFromScene(row.id);
        } else {
          OS.addPlayerToScene(row.id);
        }
      });
    }

    var viewBtn = card.querySelector(".btn-view-player-sheet");
    if (viewBtn) {
      viewBtn.addEventListener("click", function () {
        OS.openOrFocusPlayerPopup(row.id);
      });
    }

    grid.appendChild(card);
  });
};

/* ─── Lista 3 do Mestre: NPCs/Monstros na Mesa (mesas.npcs_mesa) ─── */

function acceptNpcList(st,raw){
  if(st._npcWrite || st._npcConflict || st.gmEditingSheet?.mode==="mesa-npc" && st._npcBase)return false;
  const list=deepClone(raw??[]);
  if(!Array.isArray(list))return false;
  sanitizeNpcsMesaListInPlace(list);
  st._npcBase=deepClone(list);
  st.npcsMesa=list;
  return true;
}

function npcIndex(rows) {
  if(!Array.isArray(rows))throw sheetConflict();
  const index=new Map();
  for(const row of rows){
    if(!row?.mesaNpcId || index.has(row.mesaNpcId) || !row.data)throw sheetConflict();
    index.set(row.mesaNpcId,row);
  }
  return index;
}

function mergeNpcList(base, draft, latest, removed) {
  const opened=npcIndex(base), wanted=npcIndex(draft), now=npcIndex(latest);
  for(const [id,old] of opened){
    if(!wanted.has(id)){
      if(!removed.has(id) || !sameJson(old,now.get(id)))throw sheetConflict();
      now.delete(id);
    }
  }
  for(const [id,item] of wanted){
    const old=opened.get(id), remote=now.get(id);
    if(!old){
      if(remote)throw sheetConflict();
      now.set(id,item);
    }else if(!sameJson(old,item)){
      if(!remote)throw sheetConflict();
      const {data,updatedAt,...fields}=changedFields(old,item);
      const merged=mergeSheet(old,fields,remote);
      if(data)merged.data=mergeSheet(old.data,changedFields(old.data,data),remote.data);
      if(updatedAt)merged.updatedAt=updatedAt;
      now.set(id,merged);
    }
  }
  return [...now.values()];
}

OS.saveMesaNpcsRemote = function (removeId) {
  const st=OS.activeMesaState, visit=mesaSessionKey(), session=OS.authSession;
  const room=st?.mesaId, user=st?.currentUserId, client=OS.getSupabaseClient?.();
  const current=()=>visit && visit===mesaSessionKey() && st===OS.activeMesaState && st.isMestre &&
    session===OS.authSession && session?.userId===user && OS.isAuthenticated?.();
  if(!current() || !client || !st._npcBase)return Promise.resolve(false);
  if(removeId)(st._npcRemoved??=new Set()).add(removeId);
  const prior=st._npcWrite, draft=deepClone(st.npcsMesa);
  const save=(async()=>{
    if(prior && !await prior || !current())throw sheetConflict();
    const base=st._npcBase;
    const read=await client.from("mesas").select("id,mestre_id,npcs_mesa")
      .eq("id",room).eq("mestre_id",user).maybeSingle();
    if(!current() || read.error || read.data?.id!==room || read.data.mestre_id!==user ||
        read.data.npcs_mesa===undefined)throw sheetConflict();
    const raw=read.data.npcs_mesa;
    const payload=mergeNpcList(base,draft,raw??[],st._npcRemoved || new Set());
    // O documento com dados privados nunca vai em parâmetros da URL.
    const {data,error}=await client.rpc("plat02_gravar_npcs_se_iguais",
      {p_mesa:room,p_antes:raw,p_depois:payload});
    if(!current() || error || data?.id!==room || data.mestre_id!==user || !sameJson(data.npcs_mesa,payload))
      throw sheetConflict();
    st.mesa.npcs_mesa=deepClone(payload);
    st._npcConflict=false;
    if(sameJson(st.npcsMesa,draft)){
      st._npcBase=deepClone(payload);
      st.npcsMesa=deepClone(payload);
      st._npcRemoved=null;
      OS.renderMesaNpcsList?.();
    }else st._npcBase=draft;
    return true;
  })().catch(()=>{
    if(current()){
      st._npcConflict=true;
      OS.showMesaToast?.("Coleção sem confirmação. Rascunho mantido. Confira os NPCs.",true);
    }
    return false;
  }).finally(()=>{if(st._npcWrite===save)st._npcWrite=null;});
  st._npcWrite=save;
  return observeSave("npcs/"+room+"/"+user,save);
};

OS.getMesaNpcById = function (mesaNpcId) {
  var list = (OS.activeMesaState && OS.activeMesaState.npcsMesa) || [];
  return (
    list.find(function (item) {
      return item && item.mesaNpcId === mesaNpcId;
    }) || null
  );
};

OS.addBestiarioEntryToMesa = async function (sourceEntry) {
  if (!sourceEntry || !sourceEntry.data) return null;
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) return null;
  if (!Array.isArray(st.npcsMesa)) {
    st.npcsMesa = [];
  }

  var clonedData = deepClone(sourceEntry.data);
  clonedData.freeEdit = true;
  // XER-05: Cada instância recebe estado próprio isolado do molde e de outras instâncias
  delete clonedData.own6BInstance;
  delete clonedData.consumedChambers;
  delete clonedData.fatigueZeroedChambers;
  var wrapperModeChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(sourceEntry)
    : null;
  if (
    wrapperModeChoice !== null &&
    OS.extractCreatureModeChoice &&
    OS.extractCreatureModeChoice(clonedData) === null
  ) {
    clonedData.isCriatura = wrapperModeChoice;
    clonedData["is-criatura"] = wrapperModeChoice;
    clonedData.operationalMode = wrapperModeChoice ? "creature_mode" : "full_sheet";
  }
  if (!Array.isArray(clonedData.usedChambers)) clonedData.usedChambers = [];
  if (!Array.isArray(clonedData.activeConditions)) clonedData.activeConditions = [];
  OS.sanitizeCreature6BData(clonedData);

  var baseName = String(clonedData.nome || sourceEntry.name || "Criatura")
    .replace(/\s+#\d+$/, "")
    .trim();

  var sameBase = st.npcsMesa.filter(function (c) {
    var cBase = String((c && (c.baseName || c.name)) || "")
      .replace(/\s+#\d+$/, "")
      .trim();
    return cBase.toLowerCase() === baseName.toLowerCase();
  });

  var displayName = baseName;
  if (sameBase.length >= 1) {
    if (sameBase.length === 1 && !/#\d+$/.test(sameBase[0].name)) {
      sameBase[0].name = baseName + " #1";
      if (sameBase[0].data) sameBase[0].data.nome = sameBase[0].name;
      sameBase[0].updatedAt = new Date().toISOString();
    }
    var maxNum = 0;
    sameBase.forEach(function (inst, idx) {
      var m = String(inst.name || "").match(/#(\d+)$/);
      var n = m ? parseInt(m[1], 10) : idx + 1;
      if (n > maxNum) maxNum = n;
    });
    displayName = baseName + " #" + (maxNum + 1);
  }

  clonedData.nome = displayName;
  var nowIso = new Date().toISOString();
  var npcModeChoice = OS.extractCreatureModeChoice
    ? OS.extractCreatureModeChoice(clonedData)
    : null;
  var npcItem = {
    mesaNpcId: generateUid("mnpc"),
    baseName: baseName,
    name: displayName,
    sourceType: sourceEntry.sourceType || "oficial",
    sourceCategory: sourceEntry.sourceCategory || sourceEntry.category || null,
    sourceId: sourceEntry.id || null,
    isCriatura: npcModeChoice,
    operationalMode:
      npcModeChoice === true
        ? "creature_mode"
        : npcModeChoice === false
        ? "full_sheet"
        : null,
    updatedAt: nowIso,
    data: clonedData
  };

  st.npcsMesa.push(npcItem);
  OS.renderMesaNpcsList();
  if(!await OS.saveMesaNpcsRemote())return null;
  OS.closeBestiarioModal();
  if (st.activeSidebarTab !== "fichas") {
    OS.switchMesaSidebarTab("fichas");
  }
  return npcItem;
};

OS.removeMesaNpc = async function (mesaNpcId) {
  var st = OS.activeMesaState;
  if (!st || !st.isMestre || !Array.isArray(st.npcsMesa)) return;
  st.npcsMesa = st.npcsMesa.filter(function (item) {
    return item && item.mesaNpcId !== mesaNpcId;
  });
  if (Array.isArray(st.gmPopups) && st.gmPopups.length > 0) {
    var beforeLen = st.gmPopups.length;
    st.gmPopups = st.gmPopups.filter(function (p) {
      return !(
        p &&
        p.targetType === "mesa-npc" &&
        String(p.targetId) === String(mesaNpcId)
      );
    });
    if (st.gmPopups.length !== beforeLen && OS.saveGmPopupsStateLocal) {
      OS.saveGmPopupsStateLocal();
    }
  }
  OS.renderMesaNpcsList();
  if (OS.renderMesaFloatingPopups) {
    OS.renderMesaFloatingPopups();
  }
  return OS.saveMesaNpcsRemote(mesaNpcId);
};

OS.openMesaNpcFullSheet = function (mesaNpcId) {
  var item = OS.getMesaNpcById(mesaNpcId);
  if (!item || !item.data) return;
  OS.openSheetInGmWorkspace(item.data, {
    mode: "mesa-npc",
    mesaNpcId: item.mesaNpcId,
    tipoFicha: item.data.tipo_ficha || null,
    title: "Editando NPC/Monstro da Mesa: " + (item.name || "Criatura")
  });
};

OS.renderMesaNpcsList = function () {
  var listEl = OS.$("mesa-npcs-mesa-list");
  var badgeEl = OS.$("mesa-npcs-count-badge");
  var list = (OS.activeMesaState && OS.activeMesaState.npcsMesa) || [];

  if (badgeEl) {
    badgeEl.textContent = list.length + " na mesa";
  }
  if (!listEl) return;

  listEl.innerHTML = "";
  if (!list.length) {
    listEl.innerHTML =
      '<p class="mesa-compact-empty">Nenhum NPC ou monstro na mesa. Clique em "+" para adicionar.</p>';
    return;
  }

  list.forEach(function (item) {
    var d = (item && item.data) || {};
    var norm = OS.normalizeLegacyNpcDataReadOnly ? OS.normalizeLegacyNpcDataReadOnly(item) : null;
    var opInfo = norm ? norm.operationalInfo : OS.resolveCombatantOperationalInfo(item);
    var modeMeta = getCombatantModeBadgeMeta(opInfo);
    var info6B = norm ? norm.sixBInfo : OS.resolveCreature6BInfo(d);
    var row = document.createElement("article");
    row.className = "mesa-compact-row mesa-npc-row";
    row.dataset.mesaNpcId = item.mesaNpcId;
    row.dataset.operationalMode = opInfo.operationalMode || "unset";

    var npcName = item.name || d.nome || "Criatura";
    var defVal = d.defesa || "0";
    var initVal = d.iniciativa || "0";
    var cfg6b = info6B.cfgText;
    var portraitUrl = d.retrato_url ? String(d.retrato_url).trim() : "";

    var avatarHtml = portraitUrl
      ? '<div class="mesa-compact-avatar"><img src="' +
        escHtml(portraitUrl) +
        '" alt="Token de ' +
        escHtml(npcName) +
        '"></div>'
      : '<div class="mesa-compact-avatar">💀</div>';

    row.innerHTML =
      '<div class="mesa-compact-row-main">' +
      avatarHtml +
      '  <div class="mesa-compact-info">' +
      '    <strong class="mesa-compact-title">' +
      escHtml(npcName) +
      '      <span class="mesa-mode-badge ' + modeMeta.cls + '" title="Modalidade operacional em combate">' + escHtml(modeMeta.label) + '</span>' +
      "    </strong>" +
      '    <span class="mesa-compact-meta">Def ' +
      escHtml(defVal) +
      " • Inic " +
      escHtml(initVal) +
      " • 6B " +
      escHtml(cfg6b) +
      "</span>" +
      "  </div>" +
      "</div>" +
      '<div class="mesa-compact-actions">' +
      '  <button type="button" class="btn btn-secondary btn-small btn-npc-put-in-scene" data-mesa-npc-id="' +
      escHtml(item.mesaNpcId) +
      '">Colocar em Cena</button>' +
      '  <button type="button" class="btn btn-secondary btn-small btn-npc-create-popup" data-mesa-npc-id="' +
      escHtml(item.mesaNpcId) +
      '">Criar Popup</button>' +
      '  <button type="button" class="btn btn-secondary btn-small btn-edit-mesa-npc" data-mesa-npc-id="' +
      escHtml(item.mesaNpcId) +
      '">Editar Ficha</button>' +
      '  <button type="button" class="btn btn-secondary btn-small btn-remove-mesa-npc" data-mesa-npc-id="' +
      escHtml(item.mesaNpcId) +
      '" title="Remover da mesa">×</button>' +
      "</div>";

    var putSceneBtn = row.querySelector(".btn-npc-put-in-scene");
    if (putSceneBtn) {
      putSceneBtn.addEventListener("click", function () {
        OS.addNpcMesaToScene(item.mesaNpcId);
      });
    }
    var createPopupBtn = row.querySelector(".btn-npc-create-popup");
    if (createPopupBtn) {
      createPopupBtn.addEventListener("click", function () {
        OS.openOrFocusCreaturePopup({
          from: "mesa-npc",
          mesaNpcId: item.mesaNpcId
        });
      });
    }
    var editBtn = row.querySelector(".btn-edit-mesa-npc");
    if (editBtn) {
      editBtn.addEventListener("click", function () {
        OS.openMesaNpcFullSheet(item.mesaNpcId);
      });
    }
    var delBtn = row.querySelector(".btn-remove-mesa-npc");
    if (delBtn) {
      delBtn.addEventListener("click", function () {
        OS.removeMesaNpc(item.mesaNpcId);
      });
    }

    listEl.appendChild(row);
  });
};

/* ─── Fichas Flutuantes de Criaturas (Popups) + Hub (#mesa-popups-hub) ─── */

OS.getGmPopupsStorageKey = function (userIdArg, mesaIdArg) {
  var st = OS.activeMesaState;
  var uid = userIdArg || (st && st.currentUserId) || "anon";
  var mid = mesaIdArg || (st && st.mesaId) || "none";
  return GM_POPUPS_LS_PREFIX + String(uid) + "_" + String(mid);
};

OS.clampPopupCoords = function (x, y, isMinimized) {
  var vw = Math.max(360, window.innerWidth || 1280);
  var vh = Math.max(300, window.innerHeight || 720);
  var boxW = isMinimized ? 230 : 340;
  var boxH = isMinimized ? 44 : 80;
  var minX = 8;
  var minY = 52;
  var maxX = Math.max(minX, vw - boxW - 8);
  var maxY = Math.max(minY, vh - boxH - 8);
  var nx = isNaN(Number(x)) ? 48 : Number(x);
  var ny = isNaN(Number(y)) ? 84 : Number(y);
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, nx))),
    y: Math.round(Math.max(minY, Math.min(maxY, ny)))
  };
};

function normalizeGmPopupsZOrder(popups) {
  if (!Array.isArray(popups) || !popups.length) return;
  var sorted = popups.slice().sort(function (a, b) {
    return (Number(a.zIndexOrder) || 0) - (Number(b.zIndexOrder) || 0);
  });
  sorted.forEach(function (p, idx) {
    // Mantém estritamente no intervalo 120..248 (abaixo do Hub em 250 e modais em 1000)
    p.zIndexOrder = Math.min(248, 120 + idx);
  });
}

OS.loadGmPopupsStateLocal = function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) {
    if (st) st.gmPopups = [];
    return [];
  }
  var key = OS.getGmPopupsStorageKey(st.currentUserId, st.mesaId);
  var loaded = [];
  try {
    var raw = localStorage.getItem(key);
    if (raw) {
      var parsed = JSON.parse(raw);
      var arr = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.popups)
        ? parsed.popups
        : [];
      arr.forEach(function (item, idx) {
        if (!item || !item.targetType || !item.targetId) return;
        var clamped = OS.clampPopupCoords(item.x, item.y, !!item.minimized);
        loaded.push({
          popupId: item.popupId || generateUid("gmpop"),
          targetType: item.targetType === "scene" ? "scene" : "mesa-npc",
          targetId: String(item.targetId),
          x: clamped.x,
          y: clamped.y,
          minimized: !!item.minimized,
          inHub: !!item.inHub,
          zIndexOrder: Number(item.zIndexOrder) || 120 + idx
        });
      });
    }
  } catch (e) {
    console.warn("[mesaScreen] Falha ao carregar gmPopups do localStorage:", e);
  }
  normalizeGmPopupsZOrder(loaded);
  st.gmPopups = loaded;
  return loaded;
};

OS.saveGmPopupsStateLocal = function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) return;
  var key = OS.getGmPopupsStorageKey(st.currentUserId, st.mesaId);
  var list = Array.isArray(st.gmPopups) ? st.gmPopups : [];
  normalizeGmPopupsZOrder(list);
  var serialized = list.map(function (p) {
    return {
      popupId: p.popupId,
      targetType: p.targetType,
      targetId: String(p.targetId),
      x: Math.round(Number(p.x) || 48),
      y: Math.round(Number(p.y) || 84),
      minimized: !!p.minimized,
      inHub: !!p.inHub,
      zIndexOrder: Number(p.zIndexOrder) || 120
    };
  });
  try {
    localStorage.setItem(key, JSON.stringify(serialized));
  } catch (e) {
    console.warn("[mesaScreen] Falha ao salvar gmPopups no localStorage:", e);
  }
};

OS.resolveGmPopupTarget = function (popupEntry) {
  if (!popupEntry || !popupEntry.targetType || !popupEntry.targetId) return null;
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || (!st.isMestre && popupEntry.targetType !== "player")) return null;

  if (popupEntry.targetType === "player") {
    var fichaRow = resolvePlayerFichaRow(popupEntry.targetId);
    if (!fichaRow) return null;
    var d = fichaRow.dados && typeof fichaRow.dados === "object" ? fichaRow.dados : {};
    return {
      targetType: "player",
      targetId: String(fichaRow.id),
      entity: fichaRow,
      name: d.nome || fichaRow.nome_personagem || "Jogador",
      subtitle: "Jogador" + (d.classe ? " • " + d.classe : "") + (d.nivel ? " (Nv " + d.nivel + ")" : "")
    };
  }

  if (popupEntry.targetType === "scene") {
    var inst = OS.getSceneCreatureById(popupEntry.targetId);
    if (!inst || !inst.data) return null;
    return {
      targetType: "scene",
      targetId: inst.instanceId,
      entity: inst,
      name: inst.name || inst.data.nome || "Criatura",
      subtitle: inst.data.alcunha || ""
    };
  }

  if (popupEntry.targetType === "mesa-npc") {
    var npcItem = OS.getMesaNpcById(popupEntry.targetId);
    if (!npcItem || !npcItem.data) return null;
    return {
      targetType: "mesa-npc",
      targetId: npcItem.mesaNpcId,
      entity: npcItem,
      name: npcItem.name || npcItem.data.nome || "Criatura",
      subtitle: npcItem.data.alcunha || ""
    };
  }

  return null;
};

OS.bringGmPopupToFront = function (popupId) {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  var target = st.gmPopups.find(function (p) {
    return p && p.popupId === popupId;
  });
  if (!target) return;
  var maxZ = 120;
  st.gmPopups.forEach(function (p) {
    var z = Number(p && p.zIndexOrder) || 120;
    if (z > maxZ) maxZ = z;
  });
  target.zIndexOrder = maxZ + 1;
  normalizeGmPopupsZOrder(st.gmPopups);
  OS.saveGmPopupsStateLocal();

  var layer = OS.$("mesa-floating-popups-layer");
  if (layer) {
    st.gmPopups.forEach(function (p) {
      var domEl = layer.querySelector(
        '.mesa-floating-popup[data-popup-id="' + p.popupId + '"]'
      );
      if (domEl) {
        domEl.style.zIndex = String(p.zIndexOrder || 120);
      }
    });
  }
};

OS.openOrFocusCreaturePopup = function (spec) {
  spec = spec || {};
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return null;
  var isPlayerTarget = (spec.from === "player" || spec.targetType === "player");
  if (!st.isMestre && !isPlayerTarget) return null;
  if (!Array.isArray(st.gmPopups)) st.gmPopups = [];

  var resolvedType = null;
  var resolvedId = null;

  if (spec.from === "player" || spec.targetType === "player") {
    var fId = spec.fichaId || spec.targetId;
    if (!fId || !resolvePlayerFichaRow(fId)) return null;
    resolvedType = "player";
    resolvedId = String(fId);
  } else if (spec.from === "scene" || spec.targetType === "scene") {
    var instId = spec.instanceId || spec.targetId;
    var sceneInst = OS.getSceneCreatureById(instId);
    if (!sceneInst) return null;
    resolvedType = "scene";
    resolvedId = String(sceneInst.instanceId);
  } else if (spec.from === "mesa-npc" || spec.targetType === "mesa-npc") {
    var mId = spec.mesaNpcId || spec.targetId;
    var npcObj = OS.getMesaNpcById(mId);
    if (!npcObj) return null;

    var sceneMatches = (st.sceneCreatures || []).filter(function (c) {
      return c && String(c.sourceId) === String(mId);
    });

    if (sceneMatches.length === 1) {
      resolvedType = "scene";
      resolvedId = String(sceneMatches[0].instanceId);
      // Se já existia um popup "mesa-npc" para este mId, promove-o para a instância em cena
      var preNpcPopup = st.gmPopups.find(function (p) {
        return (
          p &&
          p.targetType === "mesa-npc" &&
          String(p.targetId) === String(mId)
        );
      });
      var alreadyScenePopup = st.gmPopups.find(function (p) {
        return (
          p &&
          p.targetType === "scene" &&
          String(p.targetId) === resolvedId
        );
      });
      if (preNpcPopup && !alreadyScenePopup) {
        preNpcPopup.targetType = "scene";
        preNpcPopup.targetId = resolvedId;
      }
    } else if (sceneMatches.length === 0) {
      resolvedType = "mesa-npc";
      resolvedId = String(npcObj.mesaNpcId);
    } else {
      // Múltiplas instâncias em cena (#1, #2...): foca/abre a primeira instância em cena
      resolvedType = "scene";
      resolvedId = String(sceneMatches[0].instanceId);
    }
  } else {
    return null;
  }

  var existing = st.gmPopups.find(function (p) {
    return (
      p &&
      p.targetType === resolvedType &&
      String(p.targetId) === String(resolvedId)
    );
  });

  if (existing) {
    existing.inHub = false;
    existing.minimized = false;
    var clampedEx = OS.clampPopupCoords(existing.x, existing.y, false);
    existing.x = clampedEx.x;
    existing.y = clampedEx.y;
    OS.bringGmPopupToFront(existing.popupId);
    OS.saveGmPopupsStateLocal();
    OS.renderMesaFloatingPopups();
    return existing;
  }

  var count = st.gmPopups.length;
  var baseLeft = 40 + (count % 5) * 32;
  var baseTop = 78 + (count % 5) * 28;
  var clampedNew = OS.clampPopupCoords(baseLeft, baseTop, false);

  var maxZ = 120;
  st.gmPopups.forEach(function (p) {
    var z = Number(p && p.zIndexOrder) || 120;
    if (z > maxZ) maxZ = z;
  });

  var created = {
    popupId: generateUid("gmpop"),
    targetType: resolvedType,
    targetId: resolvedId,
    x: clampedNew.x,
    y: clampedNew.y,
    minimized: false,
    inHub: false,
    zIndexOrder: Math.min(248, maxZ + 1)
  };

  st.gmPopups.push(created);
  normalizeGmPopupsZOrder(st.gmPopups);
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
  return created;
};

OS.openOrFocusPlayerPopup = function (fichaId) {
  return OS.openOrFocusCreaturePopup({ from: "player", fichaId: fichaId });
};

OS.closeGmPopup = function (popupId) {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  st.gmPopups = st.gmPopups.filter(function (p) {
    return p && p.popupId !== popupId;
  });
  if (!st.gmPopups.length) {
    st.gmPopupsHubExpanded = false;
  }
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.toggleMinimizeGmPopup = function (popupId) {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  var p = st.gmPopups.find(function (item) {
    return item && item.popupId === popupId;
  });
  if (!p) return;
  p.minimized = !p.minimized;
  var clamped = OS.clampPopupCoords(p.x, p.y, p.minimized);
  p.x = clamped.x;
  p.y = clamped.y;
  OS.bringGmPopupToFront(p.popupId);
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.sendGmPopupToHub = function (popupId) {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  var p = st.gmPopups.find(function (item) {
    return item && item.popupId === popupId;
  });
  if (!p) return;
  p.inHub = true;
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.toggleGmPopupFromHub = function (popupId) {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  var p = st.gmPopups.find(function (item) {
    return item && item.popupId === popupId;
  });
  if (!p) return;
  if (p.inHub) {
    p.inHub = false;
    p.minimized = false;
    var clamped = OS.clampPopupCoords(p.x, p.y, false);
    p.x = clamped.x;
    p.y = clamped.y;
    OS.bringGmPopupToFront(p.popupId);
  } else {
    p.inHub = true;
  }
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.collectAllGmPopupsToHub = function () {
  var st = OS.activeMesaState;
  if (!st || !Array.isArray(st.gmPopups)) return;
  st.gmPopups.forEach(function (p) {
    if (p) p.inHub = true;
  });
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.closeAllGmPopups = function () {
  var st = OS.activeMesaState;
  if (!st) return;
  st.gmPopups = [];
  st.gmPopupsHubExpanded = false;
  OS.saveGmPopupsStateLocal();
  OS.renderMesaFloatingPopups();
};

OS.clampAllGmPopupsToViewport = function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || (!st.isMestre && (!st.gmPopups || !st.gmPopups.length)) || !Array.isArray(st.gmPopups) || !st.gmPopups.length) {
    return;
  }
  var changed = false;
  var layer = OS.$("mesa-floating-popups-layer");
  st.gmPopups.forEach(function (p) {
    if (!p) return;
    var clamped = OS.clampPopupCoords(p.x, p.y, p.minimized);
    if (clamped.x !== p.x || clamped.y !== p.y) {
      p.x = clamped.x;
      p.y = clamped.y;
      changed = true;
      if (layer) {
        var el = layer.querySelector(
          '.mesa-floating-popup[data-popup-id="' + p.popupId + '"]'
        );
        if (el) {
          el.style.left = p.x + "px";
          el.style.top = p.y + "px";
        }
      }
    }
  });
  if (changed) {
    OS.saveGmPopupsStateLocal();
  }
};

function bindGmPopupHeaderDrag(popupEl, headerEl, popupState) {
  if (!popupEl || !headerEl || !popupState) return;
  var dragCtx = null;

  headerEl.addEventListener("pointerdown", function (ev) {
    if (ev.button !== undefined && ev.button !== 0) return;
    if (ev.target && ev.target.closest("button")) return;

    OS.bringGmPopupToFront(popupState.popupId);
    ev.preventDefault();

    dragCtx = {
      pointerId: ev.pointerId,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      origX: Number(popupState.x) || 48,
      origY: Number(popupState.y) || 84
    };
    popupEl.classList.add("is-dragging-popup");
    if (headerEl.setPointerCapture) {
      try {
        headerEl.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* ignore */
      }
    }
  });

  headerEl.addEventListener("pointermove", function (ev) {
    if (!dragCtx || ev.pointerId !== dragCtx.pointerId) return;
    ev.preventDefault();
    var dx = ev.clientX - dragCtx.startClientX;
    var dy = ev.clientY - dragCtx.startClientY;
    var clamped = OS.clampPopupCoords(
      dragCtx.origX + dx,
      dragCtx.origY + dy,
      popupState.minimized
    );
    popupState.x = clamped.x;
    popupState.y = clamped.y;
    popupEl.style.left = clamped.x + "px";
    popupEl.style.top = clamped.y + "px";
  });

  function finishDrag(ev) {
    if (!dragCtx || (ev && ev.pointerId !== dragCtx.pointerId)) return;
    if (headerEl.releasePointerCapture && dragCtx.pointerId !== undefined) {
      try {
        headerEl.releasePointerCapture(dragCtx.pointerId);
      } catch (err) {
        /* ignore */
      }
    }
    dragCtx = null;
    popupEl.classList.remove("is-dragging-popup");
    OS.saveGmPopupsStateLocal();
  }

  headerEl.addEventListener("pointerup", finishDrag);
  headerEl.addEventListener("pointercancel", finishDrag);
}

OS.renderMesaFloatingPopups = function () {
  OS.refreshAttackPreparation?.();
  var layer = OS.$("mesa-floating-popups-layer");
  var st = OS.activeMesaState;
  if (!layer) return;

  if (!st || !st.mesaId || (!st.isMestre && (!st.gmPopups || !st.gmPopups.length))) {
    layer.innerHTML = "";
    layer.setAttribute("hidden", "");
    layer.hidden = true;
    OS.renderMesaPopupsHub();
    return;
  }

  if (!Array.isArray(st.gmPopups)) {
    st.gmPopups = [];
  }

  // Filtra popups órfãos cujas criaturas não existem mais
  var validPopups = [];
  var pruned = false;
  st.gmPopups.forEach(function (p) {
    var resolved = OS.resolveGmPopupTarget(p);
    if (resolved) {
      validPopups.push(p);
    } else {
      pruned = true;
    }
  });
  if (pruned) {
    st.gmPopups = validPopups;
    OS.saveGmPopupsStateLocal();
  }

  normalizeGmPopupsZOrder(st.gmPopups);

  var visibleOnScreen = st.gmPopups.filter(function (p) {
    return p && !p.inHub;
  });

  layer.innerHTML = "";
  if (!visibleOnScreen.length) {
    layer.setAttribute("hidden", "");
    layer.hidden = true;
  } else {
    layer.removeAttribute("hidden");
    layer.hidden = false;
  }

  visibleOnScreen.forEach(function (p) {
    var resolved = OS.resolveGmPopupTarget(p);
    if (!resolved) return;

    var clamped = OS.clampPopupCoords(p.x, p.y, p.minimized);
    p.x = clamped.x;
    p.y = clamped.y;

    var popupEl = document.createElement("section");
    popupEl.className =
      "mesa-floating-popup" + (p.minimized ? " is-minimized" : "");
    popupEl.dataset.popupId = p.popupId;
    popupEl.dataset.targetType = p.targetType;
    popupEl.dataset.targetId = p.targetId;
    popupEl.style.left = p.x + "px";
    popupEl.style.top = p.y + "px";
    popupEl.style.zIndex = String(p.zIndexOrder || 120);

    popupEl.addEventListener("pointerdown", function () {
      OS.bringGmPopupToFront(p.popupId);
    });

    var headerEl = document.createElement("header");
    headerEl.className = "mesa-floating-popup-header";
    var badgeLabel =
      p.targetType === "scene" ? "Em Cena" : (p.targetType === "player" ? "Jogador" : "NPC da Mesa");
    headerEl.innerHTML =
      '<div class="mesa-floating-popup-title-wrap">' +
      '  <strong class="mesa-floating-popup-title" title="' +
      escHtml(resolved.name) +
      '">' +
      escHtml(resolved.name) +
      "</strong>" +
      '  <span class="mesa-floating-popup-badge">' +
      escHtml(badgeLabel) +
      "</span>" +
      "</div>" +
      '<div class="mesa-floating-popup-controls">' +
      '  <button type="button" class="btn btn-secondary btn-small popup-ctrl-btn" data-popup-action="minimize" title="' +
      (p.minimized ? "Restaurar popup" : "Minimizar popup") +
      '">' +
      (p.minimized ? "▢" : "—") +
      "</button>" +
      '  <button type="button" class="btn btn-secondary btn-small popup-ctrl-btn" data-popup-action="to-hub" title="Recolher para o Hub">📥</button>' +
      '  <button type="button" class="btn btn-secondary btn-small popup-ctrl-btn popup-close-btn" data-popup-action="close" title="Fechar popup">×</button>' +
      "</div>";

    headerEl.addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-popup-action]");
      if (!btn) return;
      ev.stopPropagation();
      var act = btn.getAttribute("data-popup-action");
      if (act === "minimize") {
        OS.toggleMinimizeGmPopup(p.popupId);
      } else if (act === "to-hub") {
        OS.sendGmPopupToHub(p.popupId);
      } else if (act === "close") {
        OS.closeGmPopup(p.popupId);
      }
    });

    var sceneToken = p.targetType === "scene"
      ? OS.getSceneToken(p.targetId)
      : (p.targetType === "player" ? OS.getPlayerSceneToken(p.targetId) : null);
    OS.appendTokenVisibilityButton(headerEl.querySelector(".mesa-floating-popup-controls"), sceneToken);
    bindGmPopupHeaderDrag(popupEl, headerEl, p);
    popupEl.appendChild(headerEl);

    if (!p.minimized) {
      var contentWrap = document.createElement("div");
      contentWrap.className = "mesa-floating-popup-body";

      var bodyEl;
      if (p.targetType === "player") {
        bodyEl = OS.buildPlayerCombatCardBody(resolved.entity, {
          onUpdateStats: function (changes) {
            OS.updatePlayerSheetStats(p.targetId, changes);
          },
          onRoll6B: function () {
            OS.rollPlayerPopup6B(p.targetId);
          },
          onRollAttack: function (atkSpec) {
            OS.rollPlayerPopupAttack(p.targetId, atkSpec);
          },
          onOpenFullSheet: function () {
            if (st.isMestre) {
              OS.openPlayerSheetReadOnlyForGm(resolved.entity);
            } else if (st.playerFichaId && String(st.playerFichaId) === String(p.targetId)) {
              OS.switchMesaSidebarTab("fichas");
            }
          }
        });
      } else {
        bodyEl = OS.buildCreatureCombatCardBody(resolved.entity, {
          onUpdateStats: function (changes) {
            if (p.targetType === "scene") {
              OS.updateSceneCreatureStats(p.targetId, changes);
            } else {
              OS.updateMesaNpcStats(p.targetId, changes);
            }
          },
          onRoll6B: function () {
            if (p.targetType === "scene") {
              OS.rollSceneCreature6B(p.targetId);
            } else {
              OS.rollMesaNpc6B(p.targetId);
            }
          },
          onRollAttack: function (atkSpec) {
            if (p.targetType === "scene") {
              OS.rollSceneCreatureAttack(p.targetId, atkSpec);
            } else {
              OS.rollMesaNpcAttack(p.targetId, atkSpec);
            }
          },
          onOpenSheet: function () {
            if (p.targetType === "scene") {
              OS.openSceneCreatureFullSheet(p.targetId);
            } else {
              OS.openMesaNpcFullSheet(p.targetId);
            }
          }
        });
      }

      contentWrap.appendChild(bodyEl);
      popupEl.appendChild(contentWrap);
    }

    layer.appendChild(popupEl);
  });

  OS.renderMesaPopupsHub();
};

OS.renderMesaPopupsHub = function () {
  var hubEl = OS.$("mesa-popups-hub");
  var st = OS.activeMesaState;
  if (!hubEl) return;

  if (
    !st ||
    !st.mesaId ||
    (!st.isMestre && (!st.gmPopups || !st.gmPopups.length)) ||
    !Array.isArray(st.gmPopups) ||
    st.gmPopups.length === 0
  ) {
    hubEl.innerHTML = "";
    hubEl.setAttribute("hidden", "");
    hubEl.hidden = true;
    return;
  }

  hubEl.removeAttribute("hidden");
  hubEl.hidden = false;

  var totalCount = st.gmPopups.length;
  var isExpanded = !!st.gmPopupsHubExpanded;

  var itemsHtml = st.gmPopups
    .map(function (p) {
      var resolved = OS.resolveGmPopupTarget(p);
      var title = resolved ? resolved.name : "Criatura";
      var stateText = p.inHub
        ? "No Hub"
        : p.minimized
        ? "Minimizado"
        : "Na Tela";
      var stateClass = p.inHub
        ? "is-in-hub"
        : p.minimized
        ? "is-minimized"
        : "is-open";
      return (
        '<div class="mesa-popups-hub-item ' +
        stateClass +
        '" data-popup-id="' +
        escHtml(p.popupId) +
        '">' +
        '  <button type="button" class="mesa-popups-hub-item-main" data-hub-action="toggle-item" data-popup-id="' +
        escHtml(p.popupId) +
        '" title="Clique para abrir/trazer para frente ou recolher para o Hub">' +
        '    <span class="mesa-popups-hub-item-name">' +
        escHtml(title) +
        "</span>" +
        '    <span class="mesa-popups-hub-item-state">' +
        escHtml(stateText) +
        "</span>" +
        "  </button>" +
        '  <button type="button" class="btn btn-secondary btn-small mesa-popups-hub-item-close" data-hub-action="close-item" data-popup-id="' +
        escHtml(p.popupId) +
        '" title="Fechar este popup">×</button>' +
        "</div>"
      );
    })
    .join("");

  hubEl.innerHTML =
    (isExpanded
      ? '<div class="mesa-popups-hub-panel">' +
        '  <div class="mesa-popups-hub-panel-header">' +
        "    <strong>Popups da Mesa (" +
        totalCount +
        ")</strong>" +
        '    <div class="mesa-popups-hub-bulk-actions">' +
        '      <button type="button" class="btn btn-secondary btn-small" data-hub-action="collect-all">Recolher Todos</button>' +
        '      <button type="button" class="btn btn-secondary btn-small" data-hub-action="close-all">Fechar Todos</button>' +
        "    </div>" +
        "  </div>" +
        '  <div class="mesa-popups-hub-list">' +
        itemsHtml +
        "  </div>" +
        "</div>"
      : "") +
    '<button type="button" class="btn btn-secondary mesa-popups-hub-trigger" data-hub-action="toggle-hub">' +
    "  🗂 Popups (" +
    totalCount +
    ")" +
    "</button>";

  hubEl.onclick = function (ev) {
    var btn = ev.target.closest("[data-hub-action]");
    if (!btn) return;
    ev.stopPropagation();
    var act = btn.getAttribute("data-hub-action");
    var pid = btn.getAttribute("data-popup-id");
    if (act === "toggle-hub") {
      st.gmPopupsHubExpanded = !st.gmPopupsHubExpanded;
      OS.renderMesaPopupsHub();
    } else if (act === "toggle-item" && pid) {
      OS.toggleGmPopupFromHub(pid);
    } else if (act === "close-item" && pid) {
      OS.closeGmPopup(pid);
    } else if (act === "collect-all") {
      OS.collectAllGmPopupsToHub();
    } else if (act === "close-all") {
      OS.closeAllGmPopups();
    }
  };
};

OS.openPlayerSheetReadOnlyForGm = function (fichaRow,refreshOnly=false) {
  if (!fichaRow) return;
  var d =
    fichaRow.dados && typeof fichaRow.dados === "object"
      ? deepClone(fichaRow.dados)
      : {};
  var charName = d.nome || fichaRow.nome_personagem || "Jogador";

  OS.activeMesaState.gmEditingSheet = {
    mode: "player-readonly",
    fichaId: fichaRow.id,
    title: "Visualizando Ficha (Somente Leitura): " + charName
  };

  OS.activeCharacterFilename = null;
  OS.activeCharacterName = null;
  if (OS.setFreeEditMode) OS.setFreeEditMode(false);
  OS.clearForm({ freeEdit: false });

  d.freeEdit = false;
  OS.applyState(d, { readOnlyMode: true });
  if (fichaRow.nome_personagem && !d.nome) {
    var nEl = OS.$("nome");
    if (nEl) nEl.value = fichaRow.nome_personagem;
  }
  OS.initCylinder();
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(true);

  if (!refreshOnly) OS.switchMesaSidebarTab("fichas");

  var gmListsView = OS.$("mesa-gm-lists-view");
  var sheetSlot = OS.$("mesa-sheet-slot");
  var gmSheetBar = OS.$("mesa-gm-sheet-bar");
  var gmPortraitWrap = OS.$("gm-bar-portrait-wrap");
  var ctxLabel = OS.$("mesa-gm-sheet-context-label");
  var btnFechar = OS.$("btn-mesa-fechar-ficha");

  if (gmListsView) {
    gmListsView.setAttribute("hidden", "");
    gmListsView.hidden = true;
  }
  if (gmPortraitWrap) {
    gmPortraitWrap.setAttribute("hidden", "");
    gmPortraitWrap.hidden = true;
  }
  if (sheetSlot) {
    sheetSlot.removeAttribute("hidden");
    sheetSlot.hidden = false;
  }
  if (gmSheetBar) {
    gmSheetBar.removeAttribute("hidden");
    gmSheetBar.hidden = false;
  }
  if (ctxLabel) {
    ctxLabel.textContent = OS.activeMesaState.gmEditingSheet.title;
  }
  if (btnFechar) {
    btnFechar.textContent = "← Voltar às Listas";
  }

  if (!refreshOnly) {
    moveFichaIntoMesaSlot();
    OS.showSheetScreen({ insideMesa: true, readOnlyMode: true });
  }
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(true);
};

/* ─── Reaproveitamento do <article id="ficha"> em Modo FreeEdit pelo Mestre ─── */

OS.openSheetInGmWorkspace = function (stateData, contextMeta) {
  contextMeta = contextMeta || {};
  if (OS.activeMesaState && OS.activeMesaState.mesaId && !OS.activeMesaState.isMestre) {
    return null;
  }
  OS.closeBestiarioModal();
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(false);

  var isInsideMesa = !!(
    OS.activeMesaState &&
    OS.activeMesaState.mesaId &&
    OS.activeMesaState.isMestre
  );
  var freshSuffix =
    "npc_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
  OS.activeMesaState.gmEditingSheet = {
    original:deepClone(contextMeta.original || stateData || {}),
    owner:OS.authSession?.userId,
    mode: contextMeta.mode || "custom", // "custom" | "mesa-npc" | "scene"
    created_at:contextMeta.created_at,
    customId: contextMeta.customId || null,
    mesaNpcId: contextMeta.mesaNpcId || null,
    instanceId: contextMeta.instanceId || null,
    _uploadSuffix: contextMeta.customId ? modelDraftSuffix(contextMeta.created_at) : freshSuffix,
    isNewCustomNpc: !!contextMeta.isNewCustomNpc,
    tipoFicha: contextMeta.tipoFicha !== undefined ? contextMeta.tipoFicha : null,
    title: contextMeta.title || "Modo Edição Livre — Criatura / NPC"
  };

  OS.activeCharacterFilename = null;
  OS.activeCharacterName = null;
  OS.clearForm({ freeEdit: true });
  OS._freeEditUploadSuffix = freshSuffix;
  OS.setFreeEditMode(true);
  OS.activeSheetTipo =
    stateData && Object.keys(stateData).length > 0
      ? stateData.tipo_ficha || contextMeta.tipoFicha || null
      : contextMeta.tipoFicha || "npc";
  OS.isBestiaryCustom = contextMeta.mode === "custom" || !contextMeta.mode;

  if (stateData && Object.keys(stateData).length > 0) {
    var cloned = deepClone(stateData);
    cloned.freeEdit = true;
    OS.sanitizeCreature6BData(cloned);
    OS.applyState(cloned, { readOnlyMode: false });
    OS.setFreeEditMode(true);
  } else {
    OS._loadedHasTipoFicha = !!OS.activeSheetTipo;
    var initMode =
      contextMeta.initialCriaturaMode !== undefined
        ? contextMeta.initialCriaturaMode
        : false;
    if (OS.setCriaturaMode) {
      OS.setCriaturaMode(initMode, true);
    } else {
      OS.isCriatura = initMode;
    }
  }
  if (OS.renderPortraitPreview) {
    OS.renderPortraitPreview(OS.characterPortraitUrl || "");
  }

  if (isInsideMesa) {
    OS.switchMesaSidebarTab("fichas");
    var gmListsView = OS.$("mesa-gm-lists-view");
    var sheetSlot = OS.$("mesa-sheet-slot");
    var gmSheetBar = OS.$("mesa-gm-sheet-bar");
    var gmPortraitWrap = OS.$("gm-bar-portrait-wrap");
    var ctxLabel = OS.$("mesa-gm-sheet-context-label");
    var btnFechar = OS.$("btn-mesa-fechar-ficha");
    if (gmListsView) {
      gmListsView.setAttribute("hidden", "");
      gmListsView.hidden = true;
    }
    if (gmPortraitWrap) {
      gmPortraitWrap.removeAttribute("hidden");
      gmPortraitWrap.hidden = false;
    }
    if (sheetSlot) {
      sheetSlot.removeAttribute("hidden");
      sheetSlot.hidden = false;
    }
    if (gmSheetBar) {
      gmSheetBar.removeAttribute("hidden");
      gmSheetBar.hidden = false;
    }
    if (ctxLabel) {
      ctxLabel.textContent = OS.activeMesaState.gmEditingSheet.title;
    }
    if (btnFechar) {
      btnFechar.textContent = "← Salvar e Voltar às Listas";
    }
    moveFichaIntoMesaSlot();
    OS.showSheetScreen({ insideMesa: true, readOnlyMode: false });
  } else {
    OS.showSheetScreen({ insideMesa: false, readOnlyMode: false });
  }
  OS.activeMesaState.gmEditingSheet.form=deepClone(OS.collectState());
};

/**
 * Abre #ficha em branco com freeEdit=true para criar um NPC/Monstro do zero (Item 1.1 e Item 5).
 * Não chama openInitialSkillsModal, não força nível 1 nem dinheiro $10.
 */
OS.startCreateCustomNpc = function () {
  OS.openSheetInGmWorkspace(
    {},
    {
      mode: "custom",
      customId: null,
      isNewCustomNpc: true,
      initialCriaturaMode: false,
      tipoFicha: "npc",
      title: "Criar Novo NPC / Monstro (Edição Livre)"
    }
  );
};

OS.openSceneCreatureFullSheet = function (instanceId) {
  var inst = OS.getSceneCreatureById(instanceId);
  if (!inst) return;
  OS.openSheetInGmWorkspace(inst.data, {
    mode: "scene",
    instanceId: inst.instanceId,
    tipoFicha: inst.data.tipo_ficha || null,
    title: "Editando Criatura em Cena: " + (inst.name || "Criatura")
  });
};

var gmSheetSaveChain = Promise.resolve();

OS.saveActiveGmEditedSheet = function (stateArg) {
  var editCtx = OS.activeMesaState && OS.activeMesaState.gmEditingSheet;
  if (!editCtx || editCtx.mode === "player-readonly" || OS.isReadOnlySheet) {
    return Promise.resolve(null);
  }
  if (OS.activeMesaState && OS.activeMesaState.mesaId && !OS.activeMesaState.isMestre) {
    return Promise.resolve(null);
  }
  const editingRoom=OS.activeMesaState.mesaId, editingUser=OS.activeMesaState.currentUserId;
  const session=OS.authSession, visit=mesaSessionKey();
  var capturedState = stateArg ? deepClone(stateArg) : OS.collectState();

  gmSheetSaveChain = gmSheetSaveChain
    .catch(function () {})
    .then(async function () {
      if(session!==OS.authSession || visit!==mesaSessionKey() || editCtx.owner!==session?.userId ||
        OS.activeMesaState.mesaId!==editingRoom || OS.activeMesaState.currentUserId!==editingUser ||
        OS.activeMesaState.gmEditingSheet!==editCtx)return null;
      var state = deepClone(capturedState);
      state.freeEdit = true;
      OS.sanitizeCreature6BData(state);
      var editedModeChoice = OS.extractCreatureModeChoice
        ? OS.extractCreatureModeChoice(state)
        : null;

      if (editCtx.mode === "mesa-npc" && editCtx.mesaNpcId) {
        var npcItem = OS.getMesaNpcById(editCtx.mesaNpcId);
        if (npcItem) {
          const delta=changedFields(editCtx.form,state);
          npcItem.data=mergeSheet(editCtx.original,delta,npcItem.data);
          if("isCriatura" in delta || "is-criatura" in delta || "operationalMode" in delta){
            npcItem.isCriatura=editedModeChoice;
            npcItem.operationalMode=editedModeChoice==null ? null : editedModeChoice?"creature_mode":"full_sheet";
          }
          if("nome" in delta)npcItem.name=state.nome;
          npcItem.updatedAt=new Date().toISOString();
          if(!await OS.saveMesaNpcsRemote() || OS.activeMesaState.gmEditingSheet!==editCtx)return null;
          const saved=OS.getMesaNpcById(editCtx.mesaNpcId);
          if(!saved)return null;
          editCtx.original=deepClone(saved.data);
          editCtx.form=deepClone(state);
          OS.renderMesaFloatingPopups?.();
          return saved;
        }
        return null;
      }

      if (editCtx.mode === "scene" && editCtx.instanceId) {
        var inst = OS.getSceneCreatureById(editCtx.instanceId);
        if (inst) {
          var prevSceneRolls =
            inst.data &&
            inst.data.sceneAttackRolls &&
            typeof inst.data.sceneAttackRolls === "object"
              ? deepClone(inst.data.sceneAttackRolls)
              : {};
          const snap=OS.activeMesaState.instance6BStates?.[inst.instanceId];
          inst.data = deepClone(state);
          if (snap?.enabled) OS.syncInstanceDataFromOwn6BState(inst,snap);
          inst.isCriatura = editedModeChoice;
          inst.operationalMode =
            editedModeChoice === true
              ? "creature_mode"
              : editedModeChoice === false
              ? "full_sheet"
              : null;
          if (state.skillRollResults && typeof state.skillRollResults === "object") {
            Object.keys(state.skillRollResults).forEach(function (rk) {
              if (rk.indexOf("natural-") === 0) {
                prevSceneRolls[rk] = state.skillRollResults[rk];
              }
            });
          }
          inst.data.sceneAttackRolls = prevSceneRolls;
          if (state.nome) inst.name = state.nome;
          inst.updatedAt = new Date().toISOString();

          await OS.syncSceneTokenInitiative(inst);

          // Sincroniza nome/imagem no token correspondente em mesa_tokens, se houver
          var stMesa = OS.activeMesaState;
          if (stMesa && stMesa.mesaId && Array.isArray(stMesa.mesaTokens)) {
            var cTok = stMesa.mesaTokens.find(function (t) {
              return (
                t &&
                t.owner_type === "creature" &&
                String(t.owner_ref) === String(inst.instanceId)
              );
            });
            if (cTok) {
              var nextDisp = String(inst.name || state.nome || "Criatura").slice(0, 100);
              var nextImg = state.retrato_url
                ? String(state.retrato_url).trim()
                : null;
              if (cTok.display_name !== nextDisp || (cTok.image_url || null) !== nextImg) {
                cTok.display_name = nextDisp;
                cTok.image_url = nextImg;
                var clientTok = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
                if (clientTok) {
                  await clientTok
                    .from("mesa_tokens")
                    .update({
                      display_name: nextDisp,
                      image_url: nextImg,
                      updated_at: new Date().toISOString()
                    })
                    .eq("id", cTok.id)
                    .eq("mesa_id", stMesa.mesaId);
                }
                OS.renderMesaMapTokens();
              }
            }
          }

          OS.renderMesaSceneCards();
          if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
          OS.scheduleMesaSceneSave();
          return inst;
        }
        return null;
      }

      // mode === "custom"
      state.isBestiaryCustom = true;
      var targetTipo = state.tipo_ficha || editCtx.tipoFicha || null;
      if (targetTipo && !state.tipo_ficha) {
        state.tipo_ficha = targetTipo;
      }
      var savedRow = await OS.saveCustomNpcToSupabase(
        state,
        editCtx.customId,
        targetTipo,editCtx
      );
      if (savedRow && savedRow.id) {
        editCtx.customId = savedRow.id;
      }
      return savedRow;
    }).catch(()=>{
      if(OS.activeMesaState.gmEditingSheet===editCtx)OS.showMesaToast?.("Conflito na gravação. Rascunho mantido.",true);
      return null;
    });

  return observeSave("editor/" + sheetKey(), gmSheetSaveChain, Boolean);
};

function leaveModelConflict(editor) {
  if(!editor || editor.mode!=="custom" || editor!==OS.activeMesaState?.gmEditingSheet ||
     editor.owner!==OS.authSession?.userId || !editor.creationConflict)return false;
  const id=editor.customId || editor.insertId;
  if(!id || !window.confirm("Criação sem confirmação. Guardar o rascunho local e voltar à lista para conferir o modelo?"))return false;
  return archiveConflict(editor.owner,id,{id,created_at:editor.created_at,insertId:editor.insertId,
    state:OS.collectState(),base:editor.original});
}

OS.closeMesaSheetEditor = async function () {
  var editCtx = OS.activeMesaState && OS.activeMesaState.gmEditingSheet;
  if (editCtx && editCtx.mode !== "player-readonly" && !OS.isReadOnlySheet) {
    if (!(await OS.saveActiveGmEditedSheet()) && !leaveModelConflict(editCtx)) {
      OS.showMesaToast?.("Gravação não confirmada. O editor continua aberto.", true);
      return;
    }
  }
  OS.activeMesaState.gmEditingSheet = null;
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(false);
  OS.setFreeEditMode(false);

  var btnFechar = OS.$("btn-mesa-fechar-ficha");
  if (btnFechar) {
    btnFechar.textContent = "← Salvar e Voltar às Listas";
  }

  var fichaEl = OS.$("ficha");
  var toolbarEl = document.querySelector(".toolbar");
  if (fichaEl) fichaEl.style.display = "none";
  if (toolbarEl) toolbarEl.style.display = "none";

  var gmListsView = OS.$("mesa-gm-lists-view");
  var sheetSlot = OS.$("mesa-sheet-slot");
  var gmSheetBar = OS.$("mesa-gm-sheet-bar");
  if (sheetSlot) {
    sheetSlot.setAttribute("hidden", "");
    sheetSlot.hidden = true;
  }
  if (gmSheetBar) {
    gmSheetBar.setAttribute("hidden", "");
    gmSheetBar.hidden = true;
  }
  if (gmListsView) {
    gmListsView.removeAttribute("hidden");
    gmListsView.hidden = false;
  }

  OS.renderMesaNpcsList();
  OS.renderMesaPlayersCards();
};

OS.onStandaloneFreeEditClosed = async function () {
  if (OS.activeMesaState && OS.activeMesaState.gmEditingSheet) {
    if (
      OS.activeMesaState.gmEditingSheet.mode !== "player-readonly" &&
      !OS.isReadOnlySheet
    ) {
      const editor=OS.activeMesaState.gmEditingSheet;
      if(!await OS.saveActiveGmEditedSheet() && !leaveModelConflict(editor))return false;
      if(editor!==OS.activeMesaState.gmEditingSheet)return false;
    }
    OS.activeMesaState.gmEditingSheet = null;
  }
  if (OS.setReadOnlyMode) OS.setReadOnlyMode(false);
};

// Hook chamado automaticamente em OS.saveToStorage()
OS.onSheetSavedHook = async function (state) {
  if (OS.isReadOnlySheet) return true;
  if (OS.activeMesaState && OS.activeMesaState.gmEditingSheet) {
    if (OS.activeMesaState.gmEditingSheet.mode !== "player-readonly") {
      return !!(await OS.saveActiveGmEditedSheet(state));
    }
  } else if (
    OS.activeMesaState &&
    OS.activeMesaState.mesaId &&
    !OS.activeMesaState.isMestre &&
    (OS.activeMesaState.playerFichaId || OS.activeMesaState._pendingPlayerSheetUpsert)
  ) {
    return OS.saveActivePlayerMesaSheet(state);
  } else if (!OS.activeMesaState?.mesaId && state && !state.freeEdit) {
    // O arquivo da Home não tem prova de UUID e revisão de origem.
    // Nome, mesmo único hoje, não identifica uma linha remota.
    if(state.mesa_id || state.mesaId || OS.activeCharacterMesaId || state.versao6B!=null){
      OS.showToast?.("Vínculo sem confirmação. Abra a ficha pela mesa para sincronizar.","error");
      return false;
    }
  }
  return true;
};

/* ─── 5. Modal de Bestiário & Meus NPCs (#bestiario-modal) ───── */

function getActiveBestiarioEntries() {
  var source =
    bestiarioModalState.activeTab === "custom"
      ? OS.bestiaryCatalog.custom || []
      : OS.bestiaryCatalog.official || [];
  var q = normalizeSearch(bestiarioModalState.searchQuery).trim();
  if (!q) return source;
  return source.filter(function (entry) {
    var d = entry.data || {};
    var hay = normalizeSearch(
      [
        entry.name,
        d.nome,
        d.alcunha,
        d.equipamentos,
        d.notas,
        entry.category
      ].join(" ")
    );
    return hay.indexOf(q) !== -1;
  });
}

function getSelectedBestiarioEntry() {
  var list = getActiveBestiarioEntries();
  return (
    list.find(function (e) {
      return e.key === bestiarioModalState.selectedKey;
    }) || null
  );
}

OS.openBestiarioModal = async function (options) {
  options = options || {};
  var modal = OS.$("bestiario-modal");
  if (!modal) return;

  if (options.tab === "custom" || options.tab === "oficial") {
    bestiarioModalState.activeTab = options.tab;
  }
  bestiarioModalState.searchQuery = "";
  bestiarioModalState.selectedKey = null;

  var searchEl = OS.$("bestiario-search");
  if (searchEl) searchEl.value = "";
  var hintEl = OS.$("bestiario-modal-hint");
  if (hintEl) hintEl.textContent = "";

  await Promise.all([OS.loadOfficialBestiary(), OS.loadCustomNpcs()]);

  OS.renderBestiarioModal();
  modal.classList.add("open");
};

OS.closeBestiarioModal = function () {
  var modal = OS.$("bestiario-modal");
  if (modal) modal.classList.remove("open");
};

OS.switchBestiarioTab = async function (tabName) {
  bestiarioModalState.activeTab = tabName === "custom" ? "custom" : "oficial";
  bestiarioModalState.selectedKey = null;
  if (bestiarioModalState.activeTab === "custom") {
    await OS.loadCustomNpcs();
  } else {
    await OS.loadOfficialBestiary();
  }
  OS.renderBestiarioModal();
};

OS.duplicateOfficialToCustomNpcs = async function (entryArg) {
  var entry = entryArg || getSelectedBestiarioEntry();
  if (!entry || !entry.data) return null;

  var clonedData = deepClone(entry.data);
  clonedData.freeEdit = true;
  clonedData.isBestiaryCustom = true;
  clonedData.tipo_ficha = "npc";

  var saved = await OS.saveCustomNpcToSupabase(clonedData, null, "npc");
  if(!saved?.id)return null;
  await OS.loadCustomNpcs();

  bestiarioModalState.activeTab = "custom";
  if (saved && saved.id) {
    bestiarioModalState.selectedKey = "custom:" + saved.id;
  } else if (OS.bestiaryCatalog.custom.length) {
    bestiarioModalState.selectedKey = OS.bestiaryCatalog.custom[0].key;
  }

  OS.renderBestiarioModal();
  var hintEl = OS.$("bestiario-modal-hint");
  if (hintEl) {
    hintEl.textContent =
      '✓ Cópia editável de "' +
      (entry.name || clonedData.nome) +
      '" criada em Meus NPCs & Monstros.';
  }
  return saved;
};

OS.editSelectedBestiarioEntry = async function (entryArg) {
  var entry = entryArg || getSelectedBestiarioEntry();
  if (!entry || !entry.data) return;

  if (entry.sourceType === "oficial") {
    // Entradas oficiais nunca são alteradas diretamente: cria/abre cópia editável em freeEdit
    var dup = await OS.duplicateOfficialToCustomNpcs(entry);
    var customId = dup && dup.id ? dup.id : null;
    if(!customId)return;
    OS.openSheetInGmWorkspace(deepClone(dup.dados), {
      mode: "custom",
      created_at:dup.created_at,
      customId: customId,
      tipoFicha: "npc",
      title: "Editando Cópia de Bestiário: " + (entry.name || "Criatura")
    });
  } else {
    if(!entry.original || entry.owner!==OS.authSession?.userId){
      OS.showToast?.("Releia o modelo na conta de origem antes de editar.","error");return;
    }
    OS.openSheetInGmWorkspace(deepClone(entry.data), {
      original:entry.original,
      mode: "custom",
      created_at:entry.created_at,
      customId: entry.id,
      tipoFicha: entry.data.tipo_ficha || null,
      title: "Editando NPC Customizado: " + (entry.name || "NPC")
    });
  }
};

OS.renderBestiarioModal = function () {
  var tabs = document.querySelectorAll("#bestiario-tabs .catalog-tab-btn");
  tabs.forEach(function (btn) {
    var active =
      btn.getAttribute("data-bestiario-tab") === bestiarioModalState.activeTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  var listEl = OS.$("bestiario-list");
  var detailEl = OS.$("bestiario-detail");
  var btnDuplicar = OS.$("btn-bestiario-duplicar");
  var btnEditar = OS.$("btn-bestiario-editar");
  var btnColocar = OS.$("btn-bestiario-colocar-cena");

  var entries = getActiveBestiarioEntries();
  if (
    !bestiarioModalState.selectedKey &&
    entries.length > 0
  ) {
    bestiarioModalState.selectedKey = entries[0].key;
  }

  if (listEl) {
    listEl.innerHTML = "";
    if (!entries.length) {
      listEl.innerHTML =
        '<p class="catalog-detail-empty">' +
        (bestiarioModalState.activeTab === "custom"
          ? 'Nenhum NPC ou monstro customizado salvo. Clique em "Criar" abaixo.'
          : "Nenhuma criatura encontrada.") +
        "</p>";
    } else {
      entries.forEach(function (entry) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "catalog-item-btn" +
          (entry.key === bestiarioModalState.selectedKey ? " active" : "");
        btn.dataset.entryKey = entry.key;

        var d = entry.data || {};
        var defVal = d.defesa || "0";
        var isOff6B =
          d.hasOwn6B === false ||
          d["has-own-6b"] === false ||
          Boolean(d.own6B && typeof d.own6B === "object" && d.own6B.enabled === false);
        var cfgVal = isOff6B ? "Sem 6B próprio" : (d["config-6b"] || "1d6");

        btn.innerHTML =
          '<span class="catalog-item-name">' +
          escHtml(entry.name || d.nome || "Sem nome") +
          "</span>" +
          '<span class="catalog-item-price">Def ' +
          escHtml(defVal) +
          " • " +
          escHtml(cfgVal) +
          "</span>";

        btn.addEventListener("click", function () {
          bestiarioModalState.selectedKey = entry.key;
          OS.renderBestiarioModal();
        });
        listEl.appendChild(btn);
      });
    }
  }

  var selected = getSelectedBestiarioEntry();
  var canAddToMesa = !!(
    selected &&
    OS.activeMesaState &&
    OS.activeMesaState.mesaId &&
    OS.activeMesaState.isMestre
  );
  if (btnEditar) btnEditar.disabled = !selected;
  if (btnColocar) btnColocar.disabled = !canAddToMesa;
  if (btnDuplicar) {
    if (selected && selected.sourceType === "oficial") {
      btnDuplicar.removeAttribute("hidden");
      btnDuplicar.hidden = false;
      btnDuplicar.disabled = false;
    } else {
      btnDuplicar.setAttribute("hidden", "");
      btnDuplicar.hidden = true;
      btnDuplicar.disabled = true;
    }
  }

  if (!detailEl) return;
  if (!selected) {
    detailEl.innerHTML =
      '<p class="catalog-detail-empty">Selecione uma criatura ou NPC para ver os atributos e ações.</p>';
    return;
  }

  var sd = selected.data || {};
  var trainedSkills = [];
  if (Array.isArray(OS.SKILLS)) {
    OS.SKILLS.forEach(function (sk) {
      var dice = skillDice(sd, "pericia-" + sk.id);
      if (dice.length) {
        trainedSkills.push(sk.name + " (" + dice.join(", ") + ")");
      }
    });
  }
  if (Array.isArray(OS.COMBAT_SKILLS)) {
    OS.COMBAT_SKILLS.forEach(function (sk) {
      var dice = skillDice(sd, "combate-" + sk.id);
      if (dice.length) {
        trainedSkills.push(sk.name + " (" + dice.join(", ") + ")");
      }
    });
  }

  var portraitUrl = sd.retrato_url ? String(sd.retrato_url).trim() : "";
  var portraitSectionHtml = "";
  if (selected.sourceType === "custom") {
    portraitSectionHtml =
      '<div class="bestiario-detail-portrait-box">' +
      '  <div class="bestiario-detail-portrait-frame">' +
      (portraitUrl
        ? '<img class="bestiario-detail-portrait-img" src="' +
          escHtml(portraitUrl) +
          '" alt="Retrato de ' +
          escHtml(selected.name || sd.nome || "NPC") +
          '">'
        : '<span class="bestiario-detail-portrait-empty">Sem imagem</span>') +
      "  </div>" +
      '  <div class="bestiario-detail-portrait-actions">' +
      '    <input type="file" class="bestiario-detail-portrait-input" accept="image/png,image/jpeg,image/webp,image/gif" hidden>' +
      '    <button type="button" class="btn btn-secondary btn-small btn-bestiario-trocar-imagem">Trocar Imagem</button>' +
      '    <span class="bestiario-detail-portrait-feedback" aria-live="polite" hidden></span>' +
      "  </div>" +
      "</div>";
  } else if (portraitUrl) {
    portraitSectionHtml =
      '<div class="bestiario-detail-portrait-box">' +
      '  <div class="bestiario-detail-portrait-frame">' +
      '    <img class="bestiario-detail-portrait-img" src="' +
      escHtml(portraitUrl) +
      '" alt="Retrato de ' +
      escHtml(selected.name || sd.nome || "Criatura") +
      '">' +
      "  </div>" +
      "</div>";
  }

  var opInfo = OS.resolveCombatantOperationalInfo
    ? OS.resolveCombatantOperationalInfo(selected)
    : null;
  var modeMeta = getCombatantModeBadgeMeta(opInfo);

  detailEl.innerHTML =
    portraitSectionHtml +
    '<h4 class="catalog-detail-title">' +
    escHtml(selected.name || sd.nome) +
    "</h4>" +
    (sd.alcunha
      ? '<p class="modal-sub" style="margin-bottom:8px;">' +
        escHtml(sd.alcunha) +
        "</p>"
      : "") +
    '<div class="catalog-attr"><span class="catalog-attr-label">Origem</span> <span class="catalog-attr-val">' +
    (selected.sourceType === "oficial"
      ? "Bestiário Oficial (Somente Leitura)"
      : "Meus NPCs & Monstros (Customizado)") +
    "</span></div>" +
    '<div class="catalog-attr"><span class="catalog-attr-label">Modalidade</span> <span class="catalog-attr-val"><span class="mesa-mode-badge ' +
    modeMeta.cls +
    '">' +
    escHtml((opInfo && opInfo.statusLabel) || modeMeta.label) +
    "</span></span></div>" +
    '<div class="catalog-attr"><span class="catalog-attr-label">Defesa</span> <span class="catalog-attr-val">' +
    escHtml(sd.defesa || "0") +
    "</span></div>" +
    '<div class="catalog-attr"><span class="catalog-attr-label">Iniciativa</span> <span class="catalog-attr-val">' +
    escHtml(sd.iniciativa || "0") +
    "</span></div>" +
    '<div class="catalog-attr"><span class="catalog-attr-label">Dados 6B</span> <span class="catalog-attr-val">' +
    escHtml(
      sd.hasOwn6B === false ||
      sd["has-own-6b"] === false ||
      Boolean(sd.own6B && typeof sd.own6B === "object" && sd.own6B.enabled === false)
        ? "Sem 6B próprio"
        : (sd["config-6b"] || "1d6")
    ) +
    "</span></div>" +
    '<div class="catalog-attr"><span class="catalog-attr-label">REM</span> <span class="catalog-attr-val">' +
    escHtml((sd["rem-atual"] || "0") + " / " + (sd["rem-total"] || "0")) +
    "</span></div>" +
    (trainedSkills.length
      ? '<div class="catalog-attr"><span class="catalog-attr-label">Perícias &amp; Combate</span> <span class="catalog-attr-val">' +
        escHtml(trainedSkills.join(" • ")) +
        "</span></div>"
      : "") +
    (sd.equipamentos
      ? '<div class="catalog-attr"><span class="catalog-attr-label">Ataques / Equipamentos</span> <span class="catalog-attr-val" style="white-space:pre-line;">' +
        escHtml(sd.equipamentos) +
        "</span></div>"
      : "") +
    (sd.notas
      ? '<div class="catalog-attr"><span class="catalog-attr-label">Notas &amp; Habilidades</span> <span class="catalog-attr-val" style="white-space:pre-line;">' +
        escHtml(sd.notas) +
        "</span></div>"
      : "") +
    '<div class="bestiario-detail-actions" style="margin-top:12px; display:flex; flex-wrap:wrap; gap:8px;">' +
    '  <button type="button" class="btn btn-danger btn-small btn-detail-colocar-cena"' +
    (!canAddToMesa ? " disabled" : "") +
    ">Adicionar à Mesa</button>" +
    '  <button type="button" class="btn btn-secondary btn-small btn-detail-editar-ficha">Editar Ficha Completa</button>' +
    (selected.sourceType === "oficial"
      ? '  <button type="button" class="btn btn-secondary btn-small btn-detail-duplicar-npc">Duplicar para Meus NPCs</button>'
      : "") +
    "</div>";

  var dBtnTrocarImg = detailEl.querySelector(".btn-bestiario-trocar-imagem");
  var dInputImg = detailEl.querySelector(".bestiario-detail-portrait-input");
  var dFbImg = detailEl.querySelector(".bestiario-detail-portrait-feedback");
  if (dBtnTrocarImg && dInputImg && selected.sourceType === "custom") {
    dBtnTrocarImg.addEventListener("click", function () {
      dInputImg.click();
    });
    dInputImg.addEventListener("change", async function () {
      var file = dInputImg.files && dInputImg.files[0];
      if (!file) return;
      const session=OS.authSession, visit=mesaSessionKey();
      const original=deepClone(selected.data);
      dBtnTrocarImg.disabled = true;
      try {
        var uploadFn = OS.uploadCharacterPortrait || OS.uploadCharacterPortraitFile;
        var uploadedUrl = uploadFn
          ? await uploadFn(file, {
              customNpcId: selected.id,
              npcName: selected.name || sd.nome || "npc",
              skipSheetApply: true,
              onFeedback: function (msg, isErr) {
                if (!dFbImg) return;
                if (!msg) {
                  dFbImg.textContent = "";
                  dFbImg.hidden = true;
                  dFbImg.setAttribute("hidden", "");
                  return;
                }
                dFbImg.textContent = msg;
                dFbImg.className =
                  "bestiario-detail-portrait-feedback " +
                  (isErr ? "is-error" : "is-success");
                dFbImg.hidden = false;
                dFbImg.removeAttribute("hidden");
              }
            })
          : null;

        if (uploadedUrl) {
          if(session!==OS.authSession || visit!==mesaSessionKey())return;
          const draft={...original,retrato_url:uploadedUrl};
          const saved=await OS.saveCustomNpcToSupabase(draft,selected.id,draft.tipo_ficha || "npc",
            {...selected,form:original});
          if(!saved || session!==OS.authSession || visit!==mesaSessionKey()){
            if(session===OS.authSession && dFbImg)dFbImg.textContent="Retrato sem confirmação no modelo.";
            return;
          }
          if (
            OS.activeMesaState &&
            Array.isArray(OS.activeMesaState.npcsMesa)
          ) {
            var updatedInMesa = false;
            OS.activeMesaState.npcsMesa.forEach(function (mItem) {
              if (
                mItem &&
                mItem.sourceType === "custom" &&
                mItem.sourceId === selected.id &&
                mItem.data
              ) {
                mItem.data.retrato_url = uploadedUrl;
                updatedInMesa = true;
              }
            });
            if (updatedInMesa) {
              OS.renderMesaNpcsList();
              if(!await OS.saveMesaNpcsRemote())return;
            }
          }
          OS.renderBestiarioModal();
        }
      } finally {
        dBtnTrocarImg.disabled = false;
        dInputImg.value = "";
      }
    });
  }

  var dBtnColocar = detailEl.querySelector(".btn-detail-colocar-cena");
  if (dBtnColocar) {
    dBtnColocar.addEventListener("click", function () {
      OS.addBestiarioEntryToMesa(selected);
    });
  }
  var dBtnEditar = detailEl.querySelector(".btn-detail-editar-ficha");
  if (dBtnEditar) {
    dBtnEditar.addEventListener("click", function () {
      OS.editSelectedBestiarioEntry(selected);
    });
  }
  var dBtnDup = detailEl.querySelector(".btn-detail-duplicar-npc");
  if (dBtnDup) {
    dBtnDup.addEventListener("click", function () {
      OS.duplicateOfficialToCustomNpcs(selected);
    });
  }
};

/* ─── 7. Modal de Resumo de Regras (#regras-modal) ────────────── */

function formatRuleKeyLabel(rawKey) {
  return String(rawKey || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, function (c) {
      return c.toUpperCase();
    });
}

function renderJsonNodeToHtml(node, depth) {
  depth = depth || 0;
  if (node === null || node === undefined) return "";
  if (
    typeof node === "string" ||
    typeof node === "number" ||
    typeof node === "boolean"
  ) {
    return '<p class="regras-paragraph">' + escHtml(String(node)) + "</p>";
  }
  if (Array.isArray(node)) {
    if (!node.length) return "";
    var allPrimitives = node.every(function (item) {
      return item === null || typeof item !== "object";
    });
    if (allPrimitives) {
      return (
        '<ul class="regras-list">' +
        node
          .map(function (item) {
            return "<li>" + escHtml(String(item)) + "</li>";
          })
          .join("") +
        "</ul>"
      );
    }
    return node
      .map(function (item) {
        return (
          '<div class="regras-card-item">' +
          renderJsonNodeToHtml(item, depth + 1) +
          "</div>"
        );
      })
      .join("");
  }
  if (typeof node === "object") {
    var html = "";
    Object.keys(node).forEach(function (k) {
      var val = node[k];
      if (val === null || val === undefined || val === "") return;
      var label = formatRuleKeyLabel(k);
      if (typeof val === "object") {
        html +=
          '<div class="regras-subsection">' +
          '<h5 class="regras-subtitle">' +
          escHtml(label) +
          "</h5>" +
          renderJsonNodeToHtml(val, depth + 1) +
          "</div>";
      } else {
        html +=
          '<div class="catalog-attr"><span class="catalog-attr-label">' +
          escHtml(label) +
          '</span> <span class="catalog-attr-val">' +
          escHtml(String(val)) +
          "</span></div>";
      }
    });
    return html;
  }
  return "";
}

OS.openRegrasModal = async function (initialRuleKey) {
  var modal = OS.$("regras-modal");
  if (!modal) return;
  if (OS.loadGameData) {
    await OS.loadGameData();
  }
  if (initialRuleKey) {
    regrasModalState.activeKey = initialRuleKey;
  }
  regrasModalState.selectedSectionKey = null;
  regrasModalState.searchQuery = "";
  var searchEl = OS.$("regras-search");
  if (searchEl) searchEl.value = "";

  OS.renderRegrasModal();
  modal.classList.add("open");
};

OS.closeRegrasModal = function () {
  var modal = OS.$("regras-modal");
  if (modal) modal.classList.remove("open");
};

OS.renderRegrasModal = function () {
  var tabsEl = OS.$("regras-tabs");
  var listEl = OS.$("regras-sections-list");
  var detailEl = OS.$("regras-detail");
  if (!tabsEl || !listEl || !detailEl) return;

  tabsEl.innerHTML = "";
  RULES_TABS_DEF.forEach(function (tabDef) {
    var btn = document.createElement("button");
    btn.type = "button";
    var isActive = tabDef.key === regrasModalState.activeKey;
    btn.className = "catalog-tab-btn" + (isActive ? " active" : "");
    btn.dataset.ruleKey = tabDef.key;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", isActive ? "true" : "false");
    btn.textContent = tabDef.label;
    btn.addEventListener("click", function () {
      regrasModalState.activeKey = tabDef.key;
      regrasModalState.selectedSectionKey = null;
      OS.renderRegrasModal();
    });
    tabsEl.appendChild(btn);
  });

  var ruleObj =
    (OS.getGameData && OS.getGameData(regrasModalState.activeKey)) || {};
  var allSectionKeys = Object.keys(ruleObj);
  var q = normalizeSearch(regrasModalState.searchQuery).trim();

  var filteredSectionKeys = allSectionKeys.filter(function (secKey) {
    if (!q) return true;
    var secText = normalizeSearch(
      formatRuleKeyLabel(secKey) + " " + JSON.stringify(ruleObj[secKey])
    );
    return secText.indexOf(q) !== -1;
  });

  if (
    !regrasModalState.selectedSectionKey ||
    (regrasModalState.selectedSectionKey !== "__all__" &&
      filteredSectionKeys.indexOf(regrasModalState.selectedSectionKey) === -1)
  ) {
    regrasModalState.selectedSectionKey =
      filteredSectionKeys.length > 0 ? "__all__" : null;
  }

  listEl.innerHTML = "";
  if (!filteredSectionKeys.length) {
    listEl.innerHTML =
      '<p class="catalog-detail-empty">Nenhum tópico encontrado para a busca.</p>';
    detailEl.innerHTML =
      '<p class="catalog-detail-empty">Nenhum resultado encontrado para "' +
      escHtml(regrasModalState.searchQuery) +
      '".</p>';
    return;
  }

  // Botão "Ver Tudo" no topo da lista de seções
  var allBtn = document.createElement("button");
  allBtn.type = "button";
  allBtn.className =
    "catalog-item-btn" +
    (regrasModalState.selectedSectionKey === "__all__" ? " active" : "");
  allBtn.dataset.sectionKey = "__all__";
  allBtn.innerHTML =
    '<span class="catalog-item-name">Visão Completa (' +
    filteredSectionKeys.length +
    " tópicos)</span>";
  allBtn.addEventListener("click", function () {
    regrasModalState.selectedSectionKey = "__all__";
    OS.renderRegrasModal();
  });
  listEl.appendChild(allBtn);

  filteredSectionKeys.forEach(function (secKey) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      "catalog-item-btn" +
      (secKey === regrasModalState.selectedSectionKey ? " active" : "");
    btn.dataset.sectionKey = secKey;
    btn.innerHTML =
      '<span class="catalog-item-name">' +
      escHtml(formatRuleKeyLabel(secKey)) +
      "</span>";
    btn.addEventListener("click", function () {
      regrasModalState.selectedSectionKey = secKey;
      OS.renderRegrasModal();
    });
    listEl.appendChild(btn);
  });

  var activeTabMeta =
    RULES_TABS_DEF.find(function (t) {
      return t.key === regrasModalState.activeKey;
    }) || RULES_TABS_DEF[0];

  if (regrasModalState.selectedSectionKey === "__all__" || q) {
    var combinedObj = {};
    filteredSectionKeys.forEach(function (k) {
      combinedObj[k] = ruleObj[k];
    });
    detailEl.innerHTML =
      '<h4 class="catalog-detail-title">' +
      escHtml(activeTabMeta.label) +
      "</h4>" +
      renderJsonNodeToHtml(combinedObj, 0);
  } else {
    var secKey = regrasModalState.selectedSectionKey;
    detailEl.innerHTML =
      '<h4 class="catalog-detail-title">' +
      escHtml(formatRuleKeyLabel(secKey)) +
      "</h4>" +
      renderJsonNodeToHtml(ruleObj[secKey], 0);
  }
};

/* ─── Feed Lateral (#mesa-sidebar-feed / public.eventos_mesa) ─── */

OS.loadMesaFeedEvents = async function (mesaIdArg,strict) {
  var mesaId =
    mesaIdArg || (OS.activeMesaState && OS.activeMesaState.mesaId);
  var feedListEl = OS.$("mesa-feed-list");
  if (!mesaId || !feedListEl) return [];

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) return [];

  const member=mesaSessionKey(), state=OS.activeMesaState, request=state._feedRead=(state._feedRead||0)+1;
  let query=client.from("eventos_mesa").select("*").eq("mesa_id",mesaId);
  if(!state.isMestre)query=query.eq("visivel_para","todos");
  var res = await query.order("created_at", { ascending: true })
    .limit(100);

  var isMestre = !!(OS.activeMesaState && OS.activeMesaState.isMestre);
  if(member!==mesaSessionKey() || state._feedRead!==request)return [];
  if(res.error){if(strict)throw res.error;return [];}
  var rawEvents = (res && Array.isArray(res.data)) ? res.data : [];

  // Respeitar visivel_para ('todos' vs 'mestre' — só renderizado se isMestre=true)
  var visibleEvents = rawEvents.filter(function (ev) {
    if (ev.visivel_para === "mestre" && !isMestre) return false;
    return true;
  });

  OS.activeMesaState.feedEvents = visibleEvents;
  OS.renderMesaFeedEvents(visibleEvents);
  return visibleEvents;
};

function buildMesaFeedItemDom(ev) {
  var item = document.createElement("div");
  var isSecret = ev.visivel_para === "mestre";
  item.className =
    "mesa-feed-item" + (isSecret ? " mesa-feed-item-secret" : "");
  item.dataset.eventId = ev.id;
  item.dataset.visivelPara = ev.visivel_para || "todos";

  var c = ev.conteudo && typeof ev.conteudo === "object" ? ev.conteudo : {};
  var autor = c.autor || "Participante";
  var texto = c.texto || c.resumo || JSON.stringify(c);
  var timeStr = "";
  if (ev.created_at) {
    var d = new Date(ev.created_at);
    if (!isNaN(d.getTime())) {
      timeStr = d.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
      });
    }
  }

  item.innerHTML =
    '<div class="mesa-feed-item-top">' +
    '  <strong class="mesa-feed-author">' +
    escHtml(autor) +
    "</strong>" +
    (isSecret
      ? '<span class="mesa-feed-secret-badge">Somente Mestre</span>'
      : "") +
    '  <span class="mesa-feed-time">' +
    escHtml(timeStr) +
    "</span>" +
    "</div>" +
    '<div class="mesa-feed-item-body">' +
    escHtml(texto) +
    "</div>";

  return item;
}

OS.appendMesaFeedEventIfNew = function (ev) {
  if (!ev || !ev.id) return false;
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return false;
  if (ev.visivel_para === "mestre" && !st.isMestre) return false;

  if (!Array.isArray(st.feedEvents)) {
    st.feedEvents = [];
  }
  var existsInState = st.feedEvents.some(function (x) {
    return x && String(x.id) === String(ev.id);
  });

  var feedListEl = OS.$("mesa-feed-list");
  var existsInDom = !!(
    feedListEl &&
    feedListEl.querySelector(
      '.mesa-feed-item[data-event-id="' + String(ev.id) + '"]'
    )
  );

  if (existsInState && existsInDom) {
    return false;
  }

  if (!existsInState) {
    st.feedEvents.push(ev);
  }

  if (feedListEl && !existsInDom) {
    var emptyPlaceholder = feedListEl.querySelector(".characters-empty");
    if (emptyPlaceholder && emptyPlaceholder.parentNode) {
      emptyPlaceholder.parentNode.removeChild(emptyPlaceholder);
    }
    feedListEl.appendChild(buildMesaFeedItemDom(ev));
    feedListEl.scrollTop = feedListEl.scrollHeight;
  }

  return true;
};

OS.renderMesaFeedEvents = function (events) {
  var feedListEl = OS.$("mesa-feed-list");
  if (!feedListEl) return;

  var list = Array.isArray(events)
    ? events
    : (OS.activeMesaState && OS.activeMesaState.feedEvents) || [];

  if (!list.length) {
    feedListEl.innerHTML =
      '<p class="characters-empty">Nenhum evento registrado ainda nesta mesa.</p>';
    return;
  }

  feedListEl.innerHTML = "";
  list.forEach(function (ev) {
    if (!ev) return;
    feedListEl.appendChild(buildMesaFeedItemDom(ev));
  });

  feedListEl.scrollTop = feedListEl.scrollHeight;
};

OS.sendMesaFeedEvent = async function (texto, visivelPara, tipo) {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId) return null;
  var msg = String(texto || "").trim();
  if (!msg) return null;

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  var uid = await OS.getCurrentUserId();
  if (!client || !uid) return null;

  var vis =
    st.isMestre && visivelPara === "mestre" ? "mestre" : "todos";
  var autor =
    (OS.authSession && (OS.authSession.username || OS.authSession.email)) ||
    (st.isMestre ? "Mestre" : "Jogador");

  var ins = await client
    .from("eventos_mesa")
    .insert({
      mesa_id: st.mesaId,
      usuario_id: uid,
      tipo: tipo || "mensagem",
      visivel_para: vis,
      conteudo: {
        autor: autor,
        papel: st.isMestre ? "mestre" : "jogador",
        texto: msg
      }
    })
    .select("*")
    .single();

  if (ins && ins.data && ins.data.id) {
    OS.appendMesaFeedEventIfNew(ins.data);
  } else {
    await OS.loadMesaFeedEvents(st.mesaId);
  }
  return ins ? ins.data : null;
};

OS.handleGmNovaSessaoMesa = async function () {
  var st = OS.activeMesaState;
  if (!st || !st.mesaId || !st.isMestre) {
    if (typeof OS.showToast === "function") {
      OS.showToast("Apenas o Mestre pode iniciar uma nova sessão.", "error");
    }
    return;
  }

  var confirmed = window.confirm(
    "Deseja iniciar uma Nova Sessão para todos os participantes? Isso irá sortear novas Fichas do Destino e preparar o 6B de todas as fichas vinculadas a esta mesa."
  );
  if (!confirmed) return;

  var client = OS.getSupabaseClient ? OS.getSupabaseClient() : null;
  if (!client) {
    if (typeof OS.showToast === "function") {
      OS.showToast("Erro: Cliente Supabase não disponível.", "error");
    }
    return;
  }

  var btn = OS.$("btn-mesa-nova-sessao");
  if (btn) btn.disabled = true;

  try {
    var res = await client.rpc("iniciar_nova_sessao_mesa", {
      p_mesa_id: st.mesaId
    });

    if (res && res.error) {
      console.error("[mesaScreen] Erro ao iniciar nova sessão:", res.error);
      if (typeof OS.showToast === "function") {
        OS.showToast("Erro ao iniciar Nova Sessão: " + (res.error.message || res.error), "error");
      }
      return;
    }

    if (typeof OS.showToast === "function") {
      OS.showToast("Nova Sessão iniciada com sucesso para todas as fichas da mesa!", "success");
    }

    await OS.loadMesaPlayersSheets();
    if (OS.renderMesaSceneCards) OS.renderMesaSceneCards();
    if (OS.renderMesaFloatingPopups) OS.renderMesaFloatingPopups();
  } catch (err) {
    console.error("[mesaScreen] Falha ao executar RPC iniciar_nova_sessao_mesa:", err);
    if (typeof OS.showToast === "function") {
      OS.showToast("Falha inesperada ao iniciar Nova Sessão.", "error");
    }
  } finally {
    if (btn) btn.disabled = false;
  }
};

/* ─── Bind de Eventos da Tela de Mesa e Modais ───────────────── */

OS.bindMesaScreenEvents = function () {
  OS.bindMesaSidebarResize();
  if (OS.bindMesaMapEvents) OS.bindMesaMapEvents();
  OS.bindMapCameraEvents();
  var btnCriarMesa = OS.$("btn-criar-mesa");
  if (btnCriarMesa && !btnCriarMesa._mesaBound) {
    btnCriarMesa._mesaBound = true;
    btnCriarMesa.addEventListener("click", function () {
      OS.createMesa();
    });
  }

  var btnEntrarMesa = OS.$("btn-entrar-mesa");
  if (btnEntrarMesa && !btnEntrarMesa._mesaBound) {
    btnEntrarMesa._mesaBound = true;
    btnEntrarMesa.addEventListener("click", function () {
      OS.joinMesaByCode();
    });
  }

  var btnMesaVoltar = OS.$("btn-mesa-voltar");
  if (btnMesaVoltar && !btnMesaVoltar._mesaBound) {
    btnMesaVoltar._mesaBound = true;
    btnMesaVoltar.addEventListener("click", function () {
      OS.leaveMesaScreen();
    });
  }

  // Alternância da Lateral Direita: 💬 Chat | 👤 Fichas
  var btnTabChat = OS.$("btn-mesa-tab-chat");
  if (btnTabChat && !btnTabChat._mesaBound) {
    btnTabChat._mesaBound = true;
    btnTabChat.addEventListener("click", function () {
      OS.switchMesaSidebarTab("chat");
    });
  }

  var btnTabFichas = OS.$("btn-mesa-tab-fichas");
  if (btnTabFichas && !btnTabFichas._mesaBound) {
    btnTabFichas._mesaBound = true;
    btnTabFichas.addEventListener("click", function () {
      OS.switchMesaSidebarTab("fichas");
    });
  }

  // Upload de Mapa e Controles +/- da Grade (#mesa-map-stage)
  var mapFileInput = OS.$("mesa-map-file-input");
  var btnMapUpload = OS.$("btn-mesa-map-upload");
  var btnMapEmptyUpload = OS.$("btn-mesa-map-empty-upload");

  if (btnMapUpload && !btnMapUpload._mesaBound) {
    btnMapUpload._mesaBound = true;
    btnMapUpload.addEventListener("click", function () {
      if (mapFileInput) mapFileInput.click();
    });
  }

  if (btnMapEmptyUpload && !btnMapEmptyUpload._mesaBound) {
    btnMapEmptyUpload._mesaBound = true;
    btnMapEmptyUpload.addEventListener("click", function () {
      if (mapFileInput) mapFileInput.click();
    });
  }

  if (mapFileInput && !mapFileInput._mesaBound) {
    mapFileInput._mesaBound = true;
    mapFileInput.addEventListener("change", async function () {
      var file = mapFileInput.files && mapFileInput.files[0];
      if (!file) return;
      try {
        await OS.uploadMesaMapFile(file);
      } finally {
        mapFileInput.value = "";
      }
    });
  }

  var btnGridMinus = OS.$("btn-mesa-grid-minus");
  if (btnGridMinus && !btnGridMinus._mesaBound) {
    btnGridMinus._mesaBound = true;
    btnGridMinus.addEventListener("click", function () {
      OS.adjustMesaGridCols(-1);
    });
  }

  var btnGridPlus = OS.$("btn-mesa-grid-plus");
  if (btnGridPlus && !btnGridPlus._mesaBound) {
    btnGridPlus._mesaBound = true;
    btnGridPlus.addEventListener("click", function () {
      OS.adjustMesaGridCols(1);
    });
  }

  var mapImgEl = OS.$("mesa-map-image");
  if (mapImgEl && !mapImgEl._mesaBound) {
    mapImgEl._mesaBound = true;
    mapImgEl.addEventListener("load", function () {
      OS.syncMesaGridOverlay();
    });
  }

  var mapCanvasEl = OS.$("mesa-map-canvas");
  if (
    mapCanvasEl &&
    !mapCanvasEl._resizeObserved &&
    typeof ResizeObserver === "function"
  ) {
    mapCanvasEl._resizeObserved = true;
    var ro = new ResizeObserver(function () {
      OS.syncMesaGridOverlay();
    });
    ro.observe(mapCanvasEl);
  }

  if (!window._mesaGridResizeBound) {
    window._mesaGridResizeBound = true;
    window.addEventListener("resize", function () {
      if (OS.activeMesaState && OS.activeMesaState.mesaId) {
        OS.syncMesaGridOverlay();
        if (OS.clampAllGmPopupsToViewport) {
          OS.clampAllGmPopupsToViewport();
        }
      }
    });
  }

  // Botão "+" na lista NPCs/Monstros
  var btnMesaAddNpc = OS.$("btn-mesa-add-npc");
  if (btnMesaAddNpc && !btnMesaAddNpc._mesaBound) {
    btnMesaAddNpc._mesaBound = true;
    btnMesaAddNpc.addEventListener("click", function () {
      OS.openBestiarioModal({ tab: "oficial" });
    });
  }

  var btnMesaMagias = OS.$("btn-mesa-magias");
  if (btnMesaMagias && !btnMesaMagias._mesaBound) {
    btnMesaMagias._mesaBound = true;
    btnMesaMagias.addEventListener("click", function () {
      if (OS.openMagiasCatalogModal) {
        OS.openMagiasCatalogModal({ readOnly: true });
      }
    });
  }

  var btnMesaRegras = OS.$("btn-mesa-regras");
  var btnMesaEquip = OS.$("btn-mesa-equipamentos");
  if (btnMesaEquip) btnMesaEquip.addEventListener("click", async function () {
    if (!OS.activeMesaState.isMestre) return;
    await OS.loadMesaPlayersSheets(OS.activeMesaState.mesaId);
    OS.openCatalogModal("gm");
  });
  if (btnMesaRegras && !btnMesaRegras._mesaBound) {
    btnMesaRegras._mesaBound = true;
    btnMesaRegras.addEventListener("click", function () {
      OS.openRegrasModal();
    });
  }

  var btnMesaNovaSessao = OS.$("btn-mesa-nova-sessao");
  if (btnMesaNovaSessao && !btnMesaNovaSessao._mesaBound) {
    btnMesaNovaSessao._mesaBound = true;
    btnMesaNovaSessao.addEventListener("click", function () {
      OS.handleGmNovaSessaoMesa();
    });
  }

  var btnFecharFicha = OS.$("btn-mesa-fechar-ficha");
  if (btnFecharFicha && !btnFecharFicha._mesaBound) {
    btnFecharFicha._mesaBound = true;
    btnFecharFicha.addEventListener("click", function () {
      OS.closeMesaSheetEditor();
    });
  }

  var btnPlayersRefresh = OS.$("btn-mesa-players-refresh");
  if (btnPlayersRefresh && !btnPlayersRefresh._mesaBound) {
    btnPlayersRefresh._mesaBound = true;
    btnPlayersRefresh.addEventListener("click", function () {
      OS.loadMesaPlayersSheets();
      OS.loadMesaTokens();
    });
  }

  var btnTokensRefresh = OS.$("btn-mesa-tokens-refresh");
  if (btnTokensRefresh && !btnTokensRefresh._mesaBound) {
    btnTokensRefresh._mesaBound = true;
    btnTokensRefresh.addEventListener("click", function () {
      OS.refreshMesaStageAndTokens();
    });
  }

  var btnSceneRefresh = OS.$("btn-mesa-scene-refresh");
  if (btnSceneRefresh && !btnSceneRefresh._mesaBound) {
    btnSceneRefresh._mesaBound = true;
    btnSceneRefresh.addEventListener("click", function () {
      OS.refreshMesaStageAndTokens();
    });
  }

  var btnToggleAllScene = OS.$("btn-toggle-all-scene-cards");
  if (btnToggleAllScene && !btnToggleAllScene._mesaBound) {
    btnToggleAllScene._mesaBound = true;
    btnToggleAllScene.addEventListener("click", function () {
      OS.toggleAllSceneCreatureCards();
    });
  }

  var terrorInp = OS.$("mesa-terror-input");
  if (terrorInp && !terrorInp._mesaBound) {
    terrorInp._mesaBound = true;
    terrorInp.addEventListener("change", function () {
      var val = Math.max(0, Math.min(6, parseInt(terrorInp.value, 10) || 0));
      terrorInp.value = String(val);
      OS.sceneTerrorLevel = val;
      var sSlider = OS.$("scene-terror-slider");
      var sInp = OS.$("scene-terror-input");
      if (sSlider) sSlider.value = String(val);
      if (sInp) sInp.value = String(val);
      OS.scheduleMesaSceneSave();
    });
  }

  // Modal Bestiário
  var bestiarioTabs = document.querySelectorAll(
    "#bestiario-tabs .catalog-tab-btn"
  );
  bestiarioTabs.forEach(function (tabBtn) {
    if (tabBtn._mesaBound) return;
    tabBtn._mesaBound = true;
    tabBtn.addEventListener("click", function () {
      OS.switchBestiarioTab(tabBtn.getAttribute("data-bestiario-tab"));
    });
  });

  var bestiarioSearch = OS.$("bestiario-search");
  if (bestiarioSearch && !bestiarioSearch._mesaBound) {
    bestiarioSearch._mesaBound = true;
    bestiarioSearch.addEventListener("input", function () {
      bestiarioModalState.searchQuery = bestiarioSearch.value;
      bestiarioModalState.selectedKey = null;
      OS.renderBestiarioModal();
    });
  }

  var btnBestiarioCriar = OS.$("btn-bestiario-criar");
  if (btnBestiarioCriar && !btnBestiarioCriar._mesaBound) {
    btnBestiarioCriar._mesaBound = true;
    btnBestiarioCriar.addEventListener("click", function () {
      OS.startCreateCustomNpc();
    });
  }

  var btnBestiarioClose = OS.$("bestiario-modal-close");
  if (btnBestiarioClose && !btnBestiarioClose._mesaBound) {
    btnBestiarioClose._mesaBound = true;
    btnBestiarioClose.addEventListener("click", OS.closeBestiarioModal);
  }

  var bestiarioOverlay = OS.$("bestiario-modal");
  if (bestiarioOverlay && !bestiarioOverlay._mesaBound) {
    bestiarioOverlay._mesaBound = true;
    bestiarioOverlay.addEventListener("click", function (e) {
      if (e.target === bestiarioOverlay) OS.closeBestiarioModal();
    });
  }

  var btnBestiarioColocar = OS.$("btn-bestiario-colocar-cena");
  if (btnBestiarioColocar && !btnBestiarioColocar._mesaBound) {
    btnBestiarioColocar._mesaBound = true;
    btnBestiarioColocar.addEventListener("click", function () {
      var sel = getSelectedBestiarioEntry();
      if (!sel) return;
      OS.addBestiarioEntryToMesa(sel);
    });
  }

  var btnBestiarioEditar = OS.$("btn-bestiario-editar");
  if (btnBestiarioEditar && !btnBestiarioEditar._mesaBound) {
    btnBestiarioEditar._mesaBound = true;
    btnBestiarioEditar.addEventListener("click", function () {
      OS.editSelectedBestiarioEntry();
    });
  }

  var btnBestiarioDuplicar = OS.$("btn-bestiario-duplicar");
  if (btnBestiarioDuplicar && !btnBestiarioDuplicar._mesaBound) {
    btnBestiarioDuplicar._mesaBound = true;
    btnBestiarioDuplicar.addEventListener("click", function () {
      OS.duplicateOfficialToCustomNpcs();
    });
  }

  // Modal Regras
  var regrasSearch = OS.$("regras-search");
  if (regrasSearch && !regrasSearch._mesaBound) {
    regrasSearch._mesaBound = true;
    regrasSearch.addEventListener("input", function () {
      regrasModalState.searchQuery = regrasSearch.value;
      OS.renderRegrasModal();
    });
  }

  var btnRegrasClose = OS.$("regras-modal-close");
  if (btnRegrasClose && !btnRegrasClose._mesaBound) {
    btnRegrasClose._mesaBound = true;
    btnRegrasClose.addEventListener("click", OS.closeRegrasModal);
  }

  var regrasOverlay = OS.$("regras-modal");
  if (regrasOverlay && !regrasOverlay._mesaBound) {
    regrasOverlay._mesaBound = true;
    regrasOverlay.addEventListener("click", function (e) {
      if (e.target === regrasOverlay) OS.closeRegrasModal();
    });
  }

  // Feed da Mesa
  var feedForm = OS.$("mesa-feed-form");
  if (feedForm && !feedForm._mesaBound) {
    feedForm._mesaBound = true;
    feedForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var inp = OS.$("mesa-feed-input");
      var visSel = OS.$("mesa-feed-visibilidade");
      if (!inp || !inp.value.trim()) return;
      var txt = inp.value.trim();
      inp.value = "";
      OS.sendMesaFeedEvent(
        txt,
        visSel ? visSel.value : "todos",
        "mensagem"
      );
    });
  }

  var btnFeedRefresh = OS.$("btn-mesa-feed-refresh");
  if (btnFeedRefresh && !btnFeedRefresh._mesaBound) {
    btnFeedRefresh._mesaBound = true;
    btnFeedRefresh.addEventListener("click", function () {
      OS.loadMesaFeedEvents();
    });
  }

  // Reconexão automática em queda/retorno de rede (offline / online)
  if (!window._mesaRealtimeNetworkBound) {
    window._mesaRealtimeNetworkBound = true;
    window.addEventListener("offline", function () {
      if (OS.activeMesaState && OS.activeMesaState.mesaId) {
        OS.activeMesaState._needsResyncOnSubscribe = true;
        OS.setMesaRealtimeStatusUi("reconnecting");
      }
    });
    window.addEventListener("online", function () {
      if (OS.activeMesaState && OS.activeMesaState.mesaId) {
        OS.reconnectMesaRealtimeNow(OS.activeMesaState.mesaId);
      }
    });
  }

  // Flush da cena ao fechar a janela/aba
  if (!window._mesaBeforeUnloadBound) {
    window._mesaBeforeUnloadBound = true;
    window.addEventListener("beforeunload", function () {
      if (
        OS.activeMesaState &&
        OS.activeMesaState.mesaId &&
        OS.activeMesaState.isMestre
      ) {
        OS.persistMesaSceneImmediateLocal();
        OS.flushMesaSceneRemoteSave();
      }
    });
  }
};
