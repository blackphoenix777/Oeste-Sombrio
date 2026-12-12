/**
 * COM-13 — Mira Progressiva:
 *  1) Testes unitários puros do Rules Engine (dist/js/rules/aimRules.js)
 *  2) Auditoria estática da migração SQL local (20261119170000_com13_progressive_aim.sql)
 *  3) Testes de interface e integração em Chrome headless (#mesa-tracker-action-bar,
 *     Turn Tracker, Action Controller COM-08/COM-13, Luneta, rolagem à distância,
 *     idempotência, PT409, reconexão e isolamento entre jogadores).
 */
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "darkwest-com13-aim-"));
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

async function runPureRulesAndSqlAudit() {
  const pureDir = path.join(temp, "pure-rules");
  fs.mkdirSync(pureDir, { recursive: true });
  fs.writeFileSync(path.join(pureDir, "package.json"), JSON.stringify({ type: "module" }));
  const rulesSrcDir = path.join(root, "dist/js/rules");
  for (const file of fs.readdirSync(rulesSrcDir)) {
    if (file.endsWith(".js")) {
      fs.copyFileSync(path.join(rulesSrcDir, file), path.join(pureDir, file));
    }
  }
  const aim = await import(pathToFileURL(path.join(pureDir, "aimRules.js")).href);

  // 1. Todas as 5 progressões padrão (1→d4, 2→d6, 3→d8, 4→d10, 5→d12)
  const expectedStd = [
    [1, "d4", 4, false, 1, "d6"],
    [2, "d6", 6, false, 1, "d8"],
    [3, "d8", 8, false, 1, "d10"],
    [4, "d10", 10, false, 1, "d12"],
    [5, "d12", 12, true, 0, null]
  ];
  for (const [acts, die, sides, atMax, nextCost, nextDie] of expectedStd) {
    const p = aim.computeAimProgression(acts, { weaponCategory: "arma_curta", hasScope: false });
    assert.equal(p.valid, true, `Standard ${acts} should be valid`);
    assert.equal(p.aimDie, die, `Standard ${acts} expected ${die}`);
    assert.equal(p.dieSides, sides);
    assert.equal(p.atMax, atMax);
    assert.equal(p.nextActionCost, nextCost);
    assert.equal(p.nextAimDie, nextDie);
    assert.equal(p.maxActions, 5);
    assert.equal(p.elevationBonus, 0);
  }

  // 2. Zero ações, custo inválido, negativo, booleano, > limite
  const p0 = aim.computeAimProgression(0, { weaponCategory: "arma_curta" });
  assert.equal(p0.valid, true);
  assert.equal(p0.aimDie, null);
  assert.equal(p0.nextAimDie, "d4");
  assert.equal(p0.nextActionCost, 1);

  assert.equal(aim.computeAimProgression(-1, { weaponCategory: "arma_curta" }).valid, false);
  assert.equal(aim.computeAimProgression(1.5, { weaponCategory: "arma_curta" }).valid, false);
  assert.equal(aim.computeAimProgression(NaN, { weaponCategory: "arma_curta" }).valid, false);
  assert.equal(aim.computeAimProgression(true, { weaponCategory: "arma_curta" }).valid, false);
  const pOver = aim.computeAimProgression(6, { weaponCategory: "arma_curta" });
  assert.equal(pOver.valid, false);
  assert.equal(pOver.errorCode, "AIM_MAX_EXCEEDED");

  // 3. Corpo a corpo rejeitado
  const pMelee = aim.computeAimProgression(1, { weaponCategory: "corpo_a_corpo" });
  assert.equal(pMelee.valid, false);
  assert.equal(pMelee.errorCode, "AIM_REQUIRES_RANGED_WEAPON");
  assert.equal(aim.isRangedWeaponEligibleForAim("corpo_a_corpo"), false);
  assert.equal(aim.isRangedWeaponEligibleForAim("desarmado"), false);
  assert.equal(aim.isRangedWeaponEligibleForAim("arma_curta"), true);
  assert.equal(aim.isRangedWeaponEligibleForAim("arma_longa"), true);

  // 4. Luneta acoplada em Arma Longa: inicia em 1d6, máx. 4 ações (1d12); 5ª bloqueada
  const expectedScoped = [
    [1, "d6", false, "d8"],
    [2, "d8", false, "d10"],
    [3, "d10", false, "d12"],
    [4, "d12", true, null]
  ];
  for (const [acts, die, atMax, nextDie] of expectedScoped) {
    const p = aim.computeAimProgression(acts, { weaponCategory: "arma_longa", hasScope: true, elevatedPosition: true });
    assert.equal(p.valid, true);
    assert.equal(p.aimDie, die);
    assert.equal(p.atMax, atMax);
    assert.equal(p.nextAimDie, nextDie);
    assert.equal(p.maxActions, 4);
    assert.equal(p.hasScopeEffective, true);
    assert.equal(p.elevationBonus, 2);
  }
  const pScope5 = aim.computeAimProgression(5, { weaponCategory: "arma_longa", hasScope: true });
  assert.equal(pScope5.valid, false);
  assert.equal(pScope5.errorCode, "AIM_MAX_EXCEEDED");

  // 5. Luneta e posição elevada NÃO afetam Arma Curta
  const pShortScope = aim.computeAimProgression(1, { weaponCategory: "arma_curta", hasScope: true, elevatedPosition: true });
  assert.equal(pShortScope.valid, true);
  assert.equal(pShortScope.aimDie, "d4");
  assert.equal(pShortScope.hasScopeEffective, false);
  assert.equal(pShortScope.elevationBonus, 0);
  assert.equal(pShortScope.maxActions, 5);

  // 6. Classificação de armas (Fase D) e detecção estrita de vínculo 1:1 (Pacote 11.3B — fail-closed)
  assert.equal(aim.classifyWeaponForAim({ name: "Winchester", group: "armas", listId: "espingardas_de_repeticao", attrs: { alcance: "60m/40q" } }).isLongFirearm, true);
  assert.equal(aim.classifyWeaponForAim({ name: "Springfield", group: "armas", listId: "rifles", attrs: { alcance: "90m/80q" } }).isLongFirearm, true);
  assert.equal(aim.classifyWeaponForAim({ name: "Arco Longo", group: "armas", listId: "arcos_e_bestas", attrs: { alcance: "60m/40q" } }).isLongFirearm, false);
  assert.equal(aim.classifyWeaponForAim({ name: "Arco Longo", group: "armas", listId: "arcos_e_bestas", attrs: { alcance: "60m/40q" } }).aimCategory, "arma_longa");
  assert.equal(aim.classifyWeaponForAim({ name: "Arco Longo", group: "armas", listId: "rifles" }).isLongFirearm, false);
  assert.equal(aim.classifyWeaponForAim({ name: "Revólver Colt", group: "armas", listId: "rifles" }).isLongFirearm, false);
  assert.equal(aim.classifyWeaponForAim({ name: "Engenhoca X", group: "armas", listId: "desconhecida" }).aimCategory, "desconhecida");

  // AC14: Luneta Aprimorada desacoplada NUNCA concede hasAttachedScope=true
  const detUnbound = aim.detectScopeEquipmentForLongGun({
    inventoryItems: [
      { id: "w1", name: "Winchester", group: "armas", listId: "espingardas_de_repeticao", equipped: true, qty: 1 },
      { id: "s1", name: "Luneta Aprimorada", group: "equipamentos", qty: 1 }
    ]
  }, { weaponId: "w1" });
  assert.equal(detUnbound.hasAttachedScope, false);
  assert.equal(detUnbound.hasUnboundEnhancedScope, true);

  // J01/J02/J03: Vínculo 1:1 válido concede apenas à arma vinculada (w1), nunca a w2 nem a arco
  const boundSheet = {
    inventoryItems: [
      { id: "w1", name: "Winchester", group: "armas", listId: "espingardas_de_repeticao", equipped: true, qty: 1, installedScopeId: "s1" },
      { id: "w2", name: "Springfield", group: "armas", listId: "rifles", equipped: true, qty: 1 },
      { id: "wbow", name: "Arco Longo", group: "armas", listId: "arcos_e_bestas", equipped: true, qty: 1 },
      { id: "s1", name: "Luneta Aprimorada", group: "equipamentos", qty: 1, attachedWeaponId: "w1" }
    ]
  };
  assert.equal(aim.detectScopeEquipmentForLongGun(boundSheet, { weaponId: "w1" }).hasAttachedScope, true);
  assert.equal(aim.detectScopeEquipmentForLongGun(boundSheet, { weaponId: "w2" }).hasAttachedScope, false);
  assert.equal(aim.detectScopeEquipmentForLongGun(boundSheet, { weaponId: "wbow" }).hasAttachedScope, false);

  const detBasic = aim.detectScopeEquipmentForLongGun({
    inventoryItems: [{ id: "2", name: "Luneta" }]
  });
  assert.equal(detBasic.hasAttachedScope, false);
  assert.equal(detBasic.hasBasicScopeOnly, true);

  const detPeri = aim.detectScopeEquipmentForLongGun({
    inventoryItems: [{ id: "3", name: "Periscópio" }]
  });
  assert.equal(detPeri.hasAttachedScope, false);
  assert.equal(detPeri.hasBasicScopeOnly, false);

  // 7. Rolagem do dado de mira: NUNCA explode mesmo no valor máximo + soma posição elevada
  const activeLongAim = aim.normalizeCombatantAimState({
    status: "active",
    actionsInvested: 4,
    weaponCategory: "arma_longa",
    hasScope: true,
    elevatedPosition: true
  });
  assert.equal(activeLongAim.aimDie, "d12");
  const rollMax = aim.rollAimBonusDie(activeLongAim, () => 0.9999);
  assert.equal(rollMax.applied, true);
  assert.equal(rollMax.rolledValue, 12);
  assert.equal(rollMax.elevationBonus, 2);
  assert.equal(rollMax.totalBonus, 14);
  assert.equal(rollMax.exploded, false, "Dado de mira nunca explode");

  // 8. Aplicação a ataque pertinente vs rejeição em melee ou categoria incompatível
  const atkOk = aim.applyAimBonusToRangedAttack(
    { baseTotal: 15, weaponCategory: "arma_longa" },
    activeLongAim,
    { rng: () => 0.5 }
  );
  assert.equal(atkOk.applied, true);
  assert.equal(atkOk.aimRoll.rolledValue, 7); // floor(0.5*12)+1 = 7
  assert.equal(atkOk.finalTotal, 15 + 7 + 2);
  assert.equal(atkOk.consumedAimState.status, "consumed");

  const atkMelee = aim.applyAimBonusToRangedAttack(
    { baseTotal: 15, weaponCategory: "corpo_a_corpo" },
    activeLongAim
  );
  assert.equal(atkMelee.applied, false);
  assert.equal(atkMelee.errorCode, "AIM_REQUIRES_RANGED_ATTACK");
  assert.equal(atkMelee.finalTotal, 15);

  const atkMismatch = aim.applyAimBonusToRangedAttack(
    { baseTotal: 15, weaponCategory: "arma_curta" },
    activeLongAim
  );
  assert.equal(atkMismatch.applied, false);
  assert.equal(atkMismatch.errorCode, "AIM_LONG_GUN_BONUS_REQUIRES_LONG_GUN");

  // 9. Auditoria estática da migração SQL local COM-13
  const sqlMig = read("supabase/migrations/20261119170000_com13_progressive_aim.sql");
  assert.ok(sqlMig.includes("SECURITY DEFINER SET search_path = ''"));
  assert.ok(sqlMig.includes("FOR UPDATE"));
  assert.ok(sqlMig.includes("ERRCODE = 'PT409'"));
  assert.ok(sqlMig.includes("REVOKE ALL ON FUNCTION public.gerenciar_mira_combate"));
  assert.ok(sqlMig.includes("GRANT EXECUTE ON FUNCTION public.gerenciar_mira_combate"));
  assert.ok(sqlMig.includes("REVOKE ALL ON FUNCTION public.calcular_dado_mira_combate"));
  assert.ok(!/\bEXECUTE\s+'/i.test(sqlMig), "SQL dinâmico proibido");

  return "PASS pure COM-13 rules (5 standard + 4 scoped + bounds + scope detect + no-explode roll + SQL audit)";
}

const browserTest = async function () {
  const results = [];
  const check = (ok, label) => {
    if (!ok) throw Error("Falha em: " + label);
    results.push(label);
    document.getElementById("result").textContent = "RUNNING: " + label;
  };
  const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

  try {
    try { localStorage.clear(); } catch {}
    const modules = [
      "config", "state", "ui", "dice", "modal", "cylinder", "skills", "combat",
      "storage", "equipment", "equipCatalog", "gameData", "catalogModal",
      "inventoryUI", "magiasUI", "characterManager", "homeScreen", "authUI",
      "mesaScreen", "mesaMaps", "turnTracker", "mesaTokenStatus",
      "mesaDeliveries", "mesaNotes"
    ];
    for (const name of modules) {
      await import("/js/" + name + ".js");
    }

    const OS = window.OS;
    OS.saveStatusEl = OS.$("save-status");
    OS.scheduleSave = () => {};
    OS.scheduleMesaSceneSave = () => {};
    OS.renderSkills();
    OS.renderCombat();
    if (OS.bindModalEvents) OS.bindModalEvents();
    OS.bindCylinderEvents();
    if (OS.bindTurnTrackerEvents) OS.bindTurnTrackerEvents();
    OS.initCylinder();

    const gmId = "11111111-1111-4111-8111-111111111111";
    const playerAId = "22222222-2222-4222-8222-222222222222";
    const playerBId = "33333333-3333-4333-8333-333333333333";
    const mesaId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const map1Id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const combateId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const tokAId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
    const tokBId = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2";
    const fichaAId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1";
    const fichaBId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2";

    let currentActorId = playerAId;
    let currentIsMestre = false;
    let serverRev = 1;

    function makeActionState(tokenId, ownerRef, initVal, budget, turnEnded) {
      return {
        mesaId, combateId, mapaId: map1Id, round: 1,
        combatantId: tokenId, instanceId: ownerRef,
        kind: "player", operationalMode: "full_sheet",
        currentInitiative: initVal, budgetDefined: true, pendingReason: null,
        initialBudget: budget, spentActions: 0, reservedActions: 0,
        turnEnded: !!turnEnded, version: 1, persistedOnServer: true,
        ledger: [], auditLog: [], opResults: {}, aimState: null
      };
    }

    const serverState = {
      id: combateId,
      ativo: true,
      mapa_id: map1Id,
      round: 1,
      turno_atual_idx: 0,
      versao: 1,
      oportunidades_reacao: [],
      solicitacoes_reacao: [],
      ordem: [
        {
          token_id: tokAId, owner_type: "player", owner_ref: fichaAId,
          name: "Atirador A", iniciativa: 25, current_initiative: 25,
          next_round_initiative: null, iniciativa_fonte: "ficha",
          visible_to_players: true, entrou_no_meio: false,
          action_state: makeActionState(tokAId, fichaAId, 25, 6, false)
        },
        {
          token_id: tokBId, owner_type: "player", owner_ref: fichaBId,
          name: "Franco-Atirador B", iniciativa: 15, current_initiative: 15,
          next_round_initiative: null, iniciativa_fonte: "ficha",
          visible_to_players: true, entrou_no_meio: false,
          action_state: makeActionState(tokBId, fichaBId, 15, 4, false)
        }
      ]
    };

    const tokens = [
      { id: tokAId, mesa_id: mesaId, mapa_id: map1Id, owner_type: "player", owner_ref: fichaAId, owner_user_id: playerAId, display_name: "Atirador A", iniciativa: 25, visible_to_players: true, grid_x: 2, grid_y: 2 },
      { id: tokBId, mesa_id: mesaId, mapa_id: map1Id, owner_type: "player", owner_ref: fichaBId, owner_user_id: playerBId, display_name: "Franco-Atirador B", iniciativa: 15, visible_to_players: true, grid_x: 5, grid_y: 2 }
    ];

    const playerSheets = [
      {
        id: fichaAId, usuario_id: playerAId, nome_personagem: "Atirador A",
        dados: {
          nome: "Atirador A", iniciativa: "25", defesa: "12",
          "chamber-0": "5", "chamber-1": "4", "chamber-2": "4", "chamber-3": "4", "chamber-4": "4", "chamber-5": "4",
          "combate-arma-curta-d8": true, "combate-arma-longa-d6": true,
          usedChambers: [], damagedChambers: [], inventoryItems: []
        }
      },
      {
        id: fichaBId, usuario_id: playerBId, nome_personagem: "Franco-Atirador B",
        dados: {
          nome: "Franco-Atirador B", iniciativa: "15", defesa: "10",
          "chamber-0": "5", "chamber-1": "5", "chamber-2": "5", "chamber-3": "3", "chamber-4": "3", "chamber-5": "4",
          "combate-arma-longa-d10": true,
          usedChambers: [], damagedChambers: [],
          inventoryItems: [
            { id: "inv-scope-1", name: "Luneta Aprimorada", group: "equipamentos", storageLocation: "solto", qty: 1, attachedWeaponId: "inv-rifle-1", scopeBindingVersion: 1 },
            { id: "inv-rifle-1", name: "Winchester", group: "armas", listId: "espingardas_de_repeticao", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "60m/40q" }, slotCategory: "arma_longa", installedScopeId: "inv-scope-1", installedScopeName: "Luneta Aprimorada" },
            { id: "inv-rifle-2", name: "Springfield", group: "armas", listId: "rifles", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "90m/80q" }, slotCategory: "arma_longa" },
            { id: "inv-bow-1", name: "Arco Longo", group: "armas", listId: "arcos_e_bestas", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "60m/40q" }, slotCategory: "arma_longa" }
          ]
        }
      }
    ];

    function projectPublicCombatForActor() {
      const copy = clone(serverState);
      if (currentIsMestre) return { combate: copy, revisao: serverRev };
      copy.ordem = copy.ordem.map((it) => {
        const tok = tokens.find((t) => t.id === it.token_id);
        if (tok && tok.owner_user_id === currentActorId) return it;
        const clean = clone(it);
        delete clean.action_state;
        delete clean.next_round_initiative;
        return clean;
      });
      return { combate: copy, revisao: serverRev };
    }

    const mockClient = {
      auth: { getUser: async () => ({ data: { user: { id: currentActorId } } }) },
      from: () => ({
        update: () => ({ eq: async () => ({ data: null, error: null }) }),
        insert: async () => ({ data: null, error: null })
      }),
      rpc: async (fnName, params) => {
        if (fnName === "obter_combate_publico") {
          return { data: projectPublicCombatForActor(), error: null };
        }
        if (fnName === "gerenciar_combate_cliente" && params.p_versao !== serverState.versao) {
          return { error: { code: "40001", message: "Combate atualizado em outra sessão." } };
        }
        if (fnName === "interromper_mira_xerife") {
          const entry = serverState.ordem.find(row => row.token_id === params.p_token);
          const aim = entry.action_state.aimState;
          if (!currentIsMestre || params.p_mesa !== mesaId || params.p_combate !== combateId
              || params.p_geracao !== aim.generation || params.p_arma !== aim.weaponId
              || params.p_versao !== serverState.versao || !params.p_operacao) {
            throw new Error("Identidade da interrupção incompatível");
          }
          aim.status = "interrupted";
          aim.interruptionReason = params.p_motivo;
          aim.actionsInvested = 0;
          aim.aimDie = null;
          serverState.versao++;
          serverRev++;
          return { data: projectPublicCombatForActor() };
        }
        if (fnName === "gerenciar_mira_combate") {
          const idx = serverState.ordem.findIndex((c) => c.token_id === params.p_token_id);
          if (idx < 0) return { data: null, error: { code: "22023", message: "Combatente fora do combate" } };
          const item = serverState.ordem[idx];
          const tok = tokens.find((t) => t.id === item.token_id);
          if (!currentIsMestre && (!tok || tok.owner_user_id !== currentActorId)) {
            return { data: null, error: { code: "42501", message: "Jogador só pode controlar a mira do próprio personagem" } };
          }
          const as = item.action_state;
          if (as.opResults[params.p_op_id]) {
            const prev = clone(as.opResults[params.p_op_id]);
            prev.idempotentReplay = true;
            return { data: Object.assign({ result: prev }, projectPublicCombatForActor()), error: null };
          }
          if (params.p_expected_combat_version != null && Number(params.p_expected_combat_version) !== Number(serverState.versao)) {
            return { data: null, error: { code: "PT409", message: "Conflito de versão do combate" } };
          }
          if (params.p_expected_action_version != null && Number(params.p_expected_action_version) !== Number(as.version)) {
            return { data: null, error: { code: "PT409", message: "Conflito de versão do estado de ações" } };
          }

          const op = params.p_operacao;
          const phase = OS.deriveCombatantTurnPhase(serverState, item, { itemIndex: idx });
          const spent = as.ledger.filter((l) => l.status === "committed").reduce((s, l) => s + l.cost, 0);
          const reserved = as.ledger.filter((l) => l.status === "reserved").reduce((s, l) => s + l.cost, 0);
          const avail = Math.max(0, as.initialBudget - spent - reserved);

          let out = null;
          if (op === "invest") {
            if (phase !== "active_turn") {
              return { data: null, error: { code: "22023", message: "Mirar exige turno ativo" } };
            }
            const cat = params.p_weapon_category;
            if (cat !== "arma_curta" && cat !== "arma_longa") {
              return { data: null, error: { code: "22023", message: "Arma inválida para mira" } };
            }
            const hasScope = params.p_has_scope === true && cat === "arma_longa";
            const elev = params.p_elevated_position === true && cat === "arma_longa";
            const prevActs = as.aimState && as.aimState.status === "active" ? as.aimState.actionsInvested : 0;
            const maxActs = hasScope ? 4 : 5;
            if (prevActs + 1 > maxActs) {
              return { data: null, error: { code: "22023", message: "Limite máximo de mira atingido (1d12)" } };
            }
            if (avail < 1) {
              return { data: null, error: { code: "22023", message: "Saldo de ações insuficiente" } };
            }
            const prog = OS.computeAimProgression(prevActs + 1, { weaponCategory: cat, hasScope, elevatedPosition: elev });
            as.ledger.push({
              opId: params.p_op_id, reservationId: "aim_" + params.p_op_id,
              actionType: "mirar", cost: 1, isReaction: false, status: "committed", resultRevealed: true
            });
            as.spentActions = spent + 1;
            as.version += 1;
            as.aimState = {
              combatantId: item.token_id, mesaId, combateId, round: serverState.round,
              turnPhase: phase, status: "active", actionsInvested: prog.actionsInvested,
              maxActions: prog.maxActions, aimDie: prog.aimDie, dieSides: prog.dieSides,
              hasScope, elevatedPosition: elev, elevationBonus: prog.elevationBonus,
              atMax: prog.atMax, nextActionCost: prog.nextActionCost, nextAimDie: prog.nextAimDie,
              weaponId: params.p_weapon_id || null, weaponName: params.p_weapon_name || null,
              weaponCategory: cat, lastOpId: params.p_op_id, persistAcrossTurns: false,
              interruptionReason: null, interruptedAt: null
            };
            serverState.versao += 1;
            serverRev += 1;
            out = {
              ok: true, idempotentReplay: false, operation: "aim_invest", opId: params.p_op_id,
              cost: 1, actionsInvested: prog.actionsInvested, aimDie: prog.aimDie,
              availableActions: avail - 1, version: as.version, combatVersion: serverState.versao,
              aimState: clone(as.aimState)
            };
          } else if (op === "consume") {
            if (!as.aimState || as.aimState.status !== "active") {
              return { data: null, error: { code: "22023", message: "Sem mira ativa" } };
            }
            const prevDie = as.aimState.aimDie;
            const prevActs = as.aimState.actionsInvested;
            as.aimState = Object.assign({}, as.aimState, {
              status: "consumed", aimDie: null, dieSides: 0, elevationBonus: 0,
              consumedByOpId: params.p_op_id, consumedRollMeta: params.p_roll_meta || null
            });
            as.version += 1;
            serverState.versao += 1;
            serverRev += 1;
            out = {
              ok: true, idempotentReplay: false, operation: "aim_consume", opId: params.p_op_id,
              consumedAimDie: prevDie, consumedActionsInvested: prevActs,
              availableActions: avail, version: as.version, combatVersion: serverState.versao,
              aimState: clone(as.aimState)
            };
          } else if (op === "clear") {
            if (!as.aimState || as.aimState.status !== "active") {
              return { data: null, error: { code: "22023", message: "Sem mira ativa" } };
            }
            const prevActs = as.aimState.actionsInvested;
            as.aimState = Object.assign({}, as.aimState, {
              status: "cleared", actionsInvested: 0, clearedFromActions: prevActs,
              aimDie: null, dieSides: 0, elevationBonus: 0
            });
            as.version += 1;
            serverState.versao += 1;
            serverRev += 1;
            out = {
              ok: true, idempotentReplay: false, operation: "aim_clear", opId: params.p_op_id,
              clearedFromActions: prevActs, refundedActions: 0,
              availableActions: avail, version: as.version, combatVersion: serverState.versao,
              aimState: clone(as.aimState)
            };
          }
          as.opResults[params.p_op_id] = clone(out);
          return { data: Object.assign({ result: out }, projectPublicCombatForActor()), error: null };
        }
        return { data: null, error: { code: "42883", message: "RPC não simulada: " + fnName } };
      }
    };

    OS.getSupabaseClient = () => mockClient;
    OS.authSession = { userId: playerAId };
    OS.activeMesaState.mesaId = mesaId;
    OS.activeMesaState.legacy6BRoom = mesaId; // Mesa de regressão com o protocolo inativo.
    OS.activeMesaState.activeMapId = map1Id;
    OS.activeMesaState.currentUserId = playerAId;
    OS.activeMesaState.isMestre = false;
    OS.activeMesaState.playerFichaId = fichaAId;
    OS.activeMesaState.mesaTokens = clone(tokens);
    OS.activeMesaState.playerSheets = clone(playerSheets);
    OS.activeMesaState.sceneCreatures = [];

    await OS.loadMesaCombat();
    await tick(30);

    // T1: Barra contextual contém bloco de mira progressiva sem segunda barra nem input numérico
    const bar = document.getElementById("mesa-tracker-action-bar");
    const aimBox = document.getElementById("mesa-action-bar-aim-box");
    check(bar && !bar.hidden && !!aimBox, "T1: Bloco COM-13 renderizado dentro de #mesa-tracker-action-bar");
    check(bar.querySelectorAll('input[type="number"]').length === 0, "T2: Zero inputs numéricos editáveis na barra contextual");
    check(bar.querySelector('[data-stat="available"]').textContent === "6", "T3: Saldo inicial de Atirador A = 6");

    // T4..T8: Progressão completa 1d4 -> 1d6 -> 1d8 -> 1d10 -> 1d12 clicando na barra
    const expectedSteps = ["1d4 (1/5)", "1d6 (2/5)", "1d8 (3/5)", "1d10 (4/5)", "1d12 (5/5)"];
    for (let i = 0; i < expectedSteps.length; i++) {
      const btn = document.getElementById("btn-action-bar-aim-invest");
      check(btn && !btn.disabled, `T4.${i + 1}: Botão Mirar habilitado para nível ${i + 1}`);
      btn.click();
      await tick(30);
      const dieTxt = document.querySelector('[data-aim-stat="die"]').textContent;
      check(dieTxt === expectedSteps[i], `T5.${i + 1}: Progressão visual ${expectedSteps[i]} exibida`);
      const availNow = document.querySelector('[data-stat="available"]').textContent;
      check(availNow === String(6 - (i + 1)), `T6.${i + 1}: Saldo único COM-08 debitado para ${6 - (i + 1)}`);
    }

    // T7: Limite máximo 1d12 bloqueia 6ª ação mesmo com 1 ação sobrando!
    const btnMax = document.getElementById("btn-action-bar-aim-invest");
    check(btnMax.disabled && btnMax.textContent.includes("1d12"), "T7: Limite 1d12 (5/5) bloqueia 6ª ação mesmo com saldo restante=1");
    check(serverState.ordem[0].iniciativa === 25, "T8: Iniciativa preservada inalterada após 5 ações de mira");

    // T9: Replay idempotente com mesmo opId não cobra ação nem gera erro
    const replayOp = serverState.ordem[0].action_state.aimState.lastOpId;
    const replayRes = await OS.combatActionController.investAim({
      combatantId: tokAId, opId: replayOp, weaponCategory: "arma_curta", round: 1
    });
    check(replayRes.ok && replayRes.idempotentReplay === true, "T9: Replay idempotente preservado sem dupla cobrança");
    check(OS.combatActionController.getAvailableActions(tokAId) === 1, "T10: Saldo mantido em 1 após replay");

    // T11: Aplicar mira ativa em rolagem de ataque à distância (popup) + consumo server-first confirmado (G6/G7)
    // Dispara 2 chamadas concorrentes rápidas (G7) -> apenas 1 pode consumir e receber bônus!
    const [atkRes, atkResDup] = await Promise.all([
      Promise.resolve(OS.rollPlayerPopupAttack(fichaAId, {
        key: "rev-1", name: "Revólver", slotCategory: "arma_curta", skillDie: "d8", damageExpr: "d6", selectedChambers: [0]
      })),
      Promise.resolve(OS.rollPlayerPopupAttack(fichaAId, {
        key: "rev-1", name: "Revólver", slotCategory: "arma_curta", skillDie: "d8", damageExpr: "d6", selectedChambers: [0]
      }))
    ]);
    await tick(40);
    check(atkRes && atkRes.rollText && atkRes.rollText.includes("Mira 1d12("), "T11: Ataque à distância soma 1d12 da mira ativa somente após confirmação do servidor");
    check(atkResDup && atkResDup.aborted === true && atkResDup.aimBlocked === true && atkResDup.aimBonus === 0, "T11b (G7): Segundo disparo simultâneo é bloqueado sem duplicar bônus de mira");
    check(document.getElementById("roll-modal-details").textContent.includes("Mira (1d12("), "T12: Modal de rolagem exibe linha detalhada da Mira");
    const aimAfterAtk = OS.combatActionController.getAimState(tokAId);
    check(aimAfterAtk && aimAfterAtk.status === "consumed", "T13: Mira marcada como consumed no servidor após disparo");

    // T14: Investir última ação (1 -> 0) e verificar bloqueio por saldo insuficiente
    document.getElementById("btn-action-bar-aim-invest").click();
    await tick(30);
    check(OS.combatActionController.getAvailableActions(tokAId) === 0, "T14: Última ação consumida (saldo = 0)");
    const btnNoBal = document.getElementById("btn-action-bar-aim-invest");
    check(btnNoBal.disabled && document.getElementById("mesa-action-bar-aim-note").textContent.includes("Saldo de ações insuficiente"), "T15: Botão bloqueado com motivo claro quando saldo = 0");

    // T16: Encerrar mira manualmente não devolve ação já gasta
    document.getElementById("btn-action-bar-aim-clear").click();
    await tick(30);
    check(OS.combatActionController.getAimState(tokAId).status === "cleared" && OS.combatActionController.getAvailableActions(tokAId) === 0, "T16: Encerrar Mira limpa estado sem estornar ações já gastas");

    // T17: Conflito PT409 recarrega estado sem retry automático
    const staleRes = await OS.combatActionController.investAim({
      combatantId: tokAId, opId: "stale-aim-1", weaponCategory: "arma_curta", round: 1, expectedCombatVersion: 1
    });
    check(!staleRes.ok && staleRes.conflict === true && staleRes.sqlstate === "PT409", "T17: Conflito de versão retorna PT409 e recarrega estado");

    // T18: Jogador A não consegue alterar mira de Jogador B (42501)
    const unauthRes = await OS.combatActionController.investAim({
      combatantId: tokBId, opId: "unauth-aim", weaponCategory: "arma_longa", round: 1
    });
    check(!unauthRes.ok && unauthRes.sqlstate === "42501", "T18: Jogador A bloqueado de alterar mira de Jogador B (42501)");

    // T19: Troca de turno para Jogador B (possui Luneta Aprimorada no inventário!)
    serverState.ordem[0].action_state.turnEnded = true;
    serverState.turno_atual_idx = 1;
    serverState.versao += 1;
    serverRev += 1;

    // Verificar também que Jogador A em post_turn fica bloqueado de Mirar
    await OS.loadMesaCombat();
    await tick(30);
    check(document.getElementById("btn-action-bar-aim-invest").disabled && document.getElementById("mesa-action-bar-aim-note").textContent.includes("Turno encerrado"), "T19: Mirar bloqueado em post_turn para Jogador A");

    // Trocar sessão para Jogador B (I8A: playerSheets=[] para simular jogador real; ficha própria em _ownPlayerSheetDados!)
    const ownFichaBDados = (OS.activeMesaState.playerSheets || []).find((r) => r.id === fichaBId)?.dados || null;
    currentActorId = playerBId;
    OS.authSession = { userId: playerBId };
    OS.activeMesaState.currentUserId = playerBId;
    OS.activeMesaState.playerFichaId = fichaBId;
    OS.activeMesaState.playerSheets = [];
    OS.activeMesaState._ownPlayerSheetDados = ownFichaBDados;
    OS.resetMesaCombat();
    OS.activeMesaState.mesaId = mesaId;
    OS.activeMesaState.legacy6BRoom = mesaId; // Mesa de regressão com o protocolo inativo.
    await OS.loadMesaCombat();
    await tick(30);

    const weaponSelB = document.getElementById("mesa-aim-weapon-select");
    check(!!weaponSelB && weaponSelB.value === "inv-rifle-1", "T20 (I8A/11.3B): Arma vinculada à Luneta (Winchester) auto-selecionada para Jogador B mesmo com playerSheets=[]");
    check(!document.getElementById("mesa-aim-has-scope"), "T21a (11.3B): Checkbox manual forjável #mesa-aim-has-scope foi removido da barra contextual");
    const scopeStatusB = document.getElementById("mesa-aim-scope-status");
    check(!!scopeStatusB && scopeStatusB.dataset.scopeActive === "true", "T21 (I8A/11.3B): Indicador autoritativo confirma Luneta Aprimorada instalada em Winchester");

    // J02/J03 na UI: trocar para Arco Longo (inv-bow-1) ou 2º rifle (inv-rifle-2) NÃO transfere a luneta!
    weaponSelB.value = "inv-bow-1";
    weaponSelB.dispatchEvent(new Event("change", { bubbles: true }));
    await tick(20);
    check(document.getElementById("mesa-aim-scope-status").dataset.scopeActive === "false", "T21d (J03): Arco Longo não herda Luneta Aprimorada na UI");

    document.getElementById("mesa-aim-weapon-select").value = "inv-rifle-2";
    document.getElementById("mesa-aim-weapon-select").dispatchEvent(new Event("change", { bubbles: true }));
    await tick(20);
    check(document.getElementById("mesa-aim-scope-status").dataset.scopeActive === "false", "T21e (J02): Segunda arma longa (Springfield) não herda Luneta instalada em Winchester");

    // Retorna para Winchester vinculada
    document.getElementById("mesa-aim-weapon-select").value = "inv-rifle-1";
    document.getElementById("mesa-aim-weapon-select").dispatchEvent(new Event("change", { bubbles: true }));
    await tick(20);
    check(document.getElementById("mesa-aim-scope-status").dataset.scopeActive === "true", "T21f (AC05): Retornar para Winchester restaura status de luneta instalada");
    check(document.getElementById("mesa-aim-elevated").disabled === true, "T21b (F1): Checkbox Posição Elevada bloqueado para jogador antes da autorização do Xerife");

    // Xerife autoriza posição elevada para Jogador B na Rodada 1
    serverState.ordem[1].action_state.aimAuthorization = { elevatedPosition: true, round: 1, authorizedBy: gmId };
    serverState.versao += 1;
    serverRev += 1;
    await OS.loadMesaCombat();
    await tick(20);

    // Agora Posição Elevada está autorizada e habilitada -> progredir 4 ações (1d6 -> 1d8 -> 1d10 -> 1d12)
    const elevChk = document.getElementById("mesa-aim-elevated");
    check(elevChk.disabled === false, "T21c (F1): Checkbox Posição Elevada habilitado após autorização explícita do Xerife");
    elevChk.checked = true;
    elevChk.dispatchEvent(new Event("change", { bubbles: true }));
    await tick(20);

    const scopedLabels = ["1d6 +2 (1/4)", "1d8 +2 (2/4)", "1d10 +2 (3/4)", "1d12 +2 (4/4)"];
    for (let s = 0; s < scopedLabels.length; s++) {
      document.getElementById("btn-action-bar-aim-invest").click();
      await tick(30);
      const badge = document.querySelector('[data-aim-stat="die"]').textContent;
      check(badge === scopedLabels[s], `T22.${s + 1}: Arma Longa + Luneta + Elevado exibe ${scopedLabels[s]}`);
    }
    check(document.getElementById("btn-action-bar-aim-invest").disabled, "T23: Arma Longa com Luneta bloqueia 5ª ação ao atingir 1d12 em 4 ações");
    check(OS.combatActionController.hasActiveAimForCombatant(fichaBId, "arma_longa", "inv-rifle-1") === true, "T23b (J10): Mira ativa reconhecida apenas para a arma vinculada (Winchester)");
    check(OS.combatActionController.hasActiveAimForCombatant(fichaBId, "arma_longa", "inv-bow-1") === false, "T23c (J10): Mira ativa de Winchester não aplica bônus em ataque com Arco Longo");
    const crossConsume = await OS.combatActionController.consumeAndApplyActiveAimForRangedAttack({
      combatantRef: fichaBId, weaponCategory: "arma_longa", weaponId: "inv-bow-1", weaponName: "Arco Longo"
    });
    check(crossConsume && crossConsume.blocked === true && crossConsume.status === "weapon_mismatch" && crossConsume.totalBonus === 0, "T23d (AC12): Consumo cruzado bloqueado no controlador sem bônus");

    // A união visual preserva as duas instâncias nas operações e no salvamento.
    const visualInventory = ownFichaBDados.inventoryItems.map((item) => {
      if (item.id === "inv-scope-1") return { ...item, attrs: { volume: 0.5, peso: "0,4 kg" } };
      if (item.id === "inv-rifle-1") return { ...item, attrs: { ...item.attrs, volume: 2 } };
      return item;
    });
    visualInventory.push({ id: "inv-scope-loose", name: "Luneta Aprimorada", group: "equipamentos", qty: 1 });
    OS.applyInventoryState({ ...ownFichaBDados, inventoryItems: visualInventory });
    await tick(20);
    const scopeRow = document.querySelector('#inv-item-list .inv-item-row[data-inv-id="inv-scope-1"]');
    const rifleRow = document.querySelector('#inv-item-list .inv-item-row[data-inv-id="inv-rifle-1"]');
    check(rifleRow?.querySelector(".inv-item-name-btn")?.textContent === "Winchester — Luneta Aprimorada"
      && !!rifleRow.querySelector(".inv-scope-bound-badge"), "T23e: Arma e luneta têm um nome visual e indicador");
    check(!scopeRow && !!document.querySelector('#inv-item-list [data-inv-id="inv-scope-loose"] .inv-scope-unbound-badge')
      && !rifleRow.querySelector(".inv-item-del-btn, .btn-store-mochila"), "T23f: Apenas a luneta instalada perde a linha independente e o conjunto perde as ações de descarte e transferência");
    check(rifleRow.querySelector(".inv-vol-badge")?.dataset.totalVolume === "2.5"
      && OS.getContainerItems("solto").some((item) => item.id === "inv-scope-1"), "T23g: O volume visual soma os componentes sem retirar a luneta da carga real");
    const savedInventory = OS.collectInventoryState();
    const savedScope = savedInventory.find((item) => item.id === "inv-scope-1");
    const savedRifle = savedInventory.find((item) => item.id === "inv-rifle-1");
    check(savedScope?.attachedWeaponId === savedRifle?.id && savedRifle?.installedScopeId === savedScope.id
      && savedScope.qty === 1 && savedRifle.qty === 1 && savedScope.attrs.peso === "0,4 kg",
    "T23h: Salvamento conserva IDs, vínculos, quantidades e peso individual");
    OS.setReadOnlyMode(true);
    const detailsButton = document.querySelector('#ficha-equip-arma-longa [data-inv-id="inv-rifle-1"] .ficha-weapon-details-btn');
    check(detailsButton && !detailsButton.disabled && !rifleRow.querySelector(".inv-item-name-btn").disabled
      && OS.rollEquippedWeapon("inv-rifle-1", "arma_longa") === null,
      "T23i: Somente leitura preserva a consulta e bloqueia a ação de ataque");
    detailsButton.click();
    check(document.getElementById("inv-detail-title").textContent === "Winchester — Luneta Aprimorada"
      && document.getElementById("inv-scope-binding-status").textContent.includes("0,4 kg")
      && document.getElementById("inv-detail-equip").style.display === "none",
    "T23i.1: Os detalhes mostram o componente e não oferecem equipar em somente leitura");
    document.getElementById("inv-detail-close").click();
    OS.setReadOnlyMode(false);
    check(["inv-rifle-1", "inv-scope-1"].every((id) => !OS.moveInventoryItem(id, "mochila").ok
      && !OS.removeInventoryItem(id).ok), "T23j: Mover e descartar o conjunto ou a luneta continuam bloqueados");
    OS.confirmClear();
    document.getElementById("modal-confirm").click();
    check(OS.inventoryItems.some((item) => item.id === "inv-rifle-1")
      && OS.inventoryItems.some((item) => item.id === "inv-scope-1"),
    "T23j.1: Limpar ficha inteira não remove os componentes vinculados");

    const storedInventory = visualInventory.map((item) =>
      item.installedScopeId || item.attachedWeaponId ? { ...item, equipped: false, storageLocation: "mochila" } : item
    );
    OS.applyInventoryState({ ...ownFichaBDados, inventoryItems: storedInventory });
    OS.renderTransferModal();
    check(OS.volumeOcupado("mochila") === 2.5 && ["mochila-item-list", "transfer-mochila-list"].every((listId) => {
      const list = document.getElementById(listId);
      const weaponRow = list.querySelector('[data-inv-id="inv-rifle-1"]');
      return weaponRow?.querySelector(".inv-item-name-btn")?.textContent === "Winchester — Luneta Aprimorada"
        && !weaponRow.querySelector(".inv-row-action-btn") && !list.querySelector('[data-inv-id="inv-scope-1"]');
    }), "T23k: Mochila e diálogo de transferência mostram o par na arma e conservam a carga");
    OS.applyInventoryState(ownFichaBDados);

    // T24: Reidratação após refresh preserva mira ativa 1d12 +2 (4/4) do servidor
    OS.resetMesaCombat();
    OS.activeMesaState.mesaId = mesaId;
    OS.activeMesaState.legacy6BRoom = mesaId; // Mesa de regressão com o protocolo inativo.
    await OS.loadMesaCombat();
    await tick(30);
    check(document.querySelector('[data-aim-stat="die"]').textContent === "1d12 +2 (4/4)", "T24: Reconexão/refresh reidrata estado autoritativo da mira do servidor");

    // T25: Privacidade — Jogador B não vê action_state/aimState de Jogador A
    const itemAForB = OS.activeMesaState.combateAtivo.ordem.find((c) => c.token_id === tokAId);
    check(itemAForB && !itemAForB.action_state, "T25: Privacidade preservada — Jogador B não recebe action_state/aimState de Jogador A");

    const b = serverState.ordem.find(row => row.token_id === tokBId);
    const shotId = b.action_state.aimState.weaponId || "inv-rifle-1";
    OS.inventoryItems = [{ id: shotId, name: "Winchester", group: "armas", equipped: true,
      storageLocation: "solto", slotCategory: "arma_longa", installedScopeId: "inv-scope-1",
      qty: 1, ammoCurrent: 4, ammoMax: 5 }];
    check(OS.inventoryItems.some(x => x.id === shotId && x.equipped), "Arma de teste equipada " + shotId);
    check(!OS.isReadOnlySheet && OS.combatActionController.hasActiveAimForCombatant(fichaBId, "arma_longa", shotId),
      "Ficha editável com mira de " + shotId + " (somente leitura=" + !!OS.isReadOnlySheet + ")");
    const beforeShot = JSON.stringify({ inventory: OS.inventoryItems, actions: b.action_state });
    const originalConfirm = window.confirm;
    let checkedSight = false;
    window.confirm = message => { checkedSight = message.includes("linha de visão"); return false; };
    try {
      const shot = await OS.executeConfirmedWeaponRoll(shotId, "arma_longa", [0]);
      check(checkedSight && shot === null && beforeShot === JSON.stringify({ inventory: OS.inventoryItems, actions: b.action_state }),
        "COM-14: disparo sem linha de visão preserva mira, munição e ações");
    } finally { window.confirm = originalConfirm; }
    b.action_state.aimState.generation = crypto.randomUUID();
    b.action_state.aimState.persistAcrossTurns = true;
    currentIsMestre = true;
    currentActorId = gmId;
    OS.activeMesaState.isMestre = true;
    OS.activeMesaState.currentUserId = gmId;
    OS.authSession = { userId: gmId };
    serverState.versao++; serverRev++;
    await OS.loadMesaCombat();
    OS.syncContextualActionBarSelection(tokBId);
    const interruptButton = () => [...bar.querySelectorAll("button")].find(x => x.textContent === "Interromper mira");
    check(!!interruptButton(), "COM-14: ação disponível ao Xerife para a mira ativa");
    const confirmBefore = window.confirm;
    window.confirm = () => false;
    interruptButton().click();
    check(b.action_state.aimState.status === "active", "COM-14: cancelamento preserva a mira");
    window.confirm = () => true;
    interruptButton().click();
    await tick(50);
    window.confirm = confirmBefore;
    check(!interruptButton() && bar.textContent.includes("Mira interrompida: ataque sofrido."), "COM-14: razão confirmada na barra");
    const ok = await OS.runMesaCombatAction("proximo", { p_versao: serverState.versao - 1 });
    check(!ok && document.getElementById("mesa-tracker-feedback").textContent.includes("40001"), "COM-14: conflito 40001 visível após a releitura");
    document.getElementById("result").textContent = "PASS: " + results.length + " verificações | " + results.join(" | ");
  } catch (e) {
    document.getElementById("result").textContent = "FAIL: " + (e.stack || e.message);
  }
};

async function runBrowserSuite() {
  const desktop = process.argv.includes("--tauri");
  const receiptPath = "/result-" + require("node:crypto").randomUUID();
  let receive;
  const receipt = new Promise(resolve => { receive = resolve; });
  const testHtml = read("dist/index.html")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(
      "</body>",
      '<pre id="result" style="position:fixed;inset:0 auto auto 0;background:#17120f;color:#8f8;z-index:99999;max-width:100%;white-space:pre-wrap;font:11px monospace">Executando...</pre>' +
        '<script type="module">(' +
        browserTest.toString() +
        ")()" + (desktop ? ".then(()=>fetch(" + JSON.stringify(receiptPath) + ",{method:'POST',body:JSON.stringify({native:!!window.__TAURI_INTERNALS__,result:document.getElementById('result').textContent})}))" : "") + ";</script></body>"
    );

  const server = http.createServer((req, res) => {
    res.setHeader("Content-Security-Policy", "connect-src 'self'");
    const cleanUrl = decodeURIComponent((req.url || "/").split("?")[0]);
    if (desktop && req.method === "POST" && cleanUrl === receiptPath) {
      let data = "";
      req.on("data", chunk => { if (data.length < 24000) data += chunk; });
      req.on("end", () => { res.end(); receive(JSON.parse(data)); });
      return;
    }
    if (cleanUrl === "/" || cleanUrl === "/test" || cleanUrl === "/test.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(testHtml);
      return;
    }
    const filePath = path.resolve(root, "dist", "." + cleanUrl);
    if (!filePath.startsWith(path.join(root, "dist") + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const mime = ext === ".js" ? "text/javascript; charset=utf-8"
        : ext === ".css" ? "text/css; charset=utf-8"
        : ext === ".json" ? "application/json; charset=utf-8"
        : ext === ".png" ? "image/png"
        : "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime });
      res.end(fs.readFileSync(filePath));
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    if (desktop) {
      const cp = require("node:child_process");
      const url = "http://127.0.0.1:" + port;
      const config = { identifier: "com.oestesombrio.qa.com14", build: { devUrl: url },
        app: { windows: [{ label: "main", title: "COM-14 QA", url: url + "/test" }] },
        plugins: { updater: { endpoints: [] } } };
      cp.execFileSync("cargo", ["build", "--offline", "--locked", "--manifest-path", path.join(root,"src-tauri/Cargo.toml")],
        { env: { ...process.env, TAURI_CONFIG: JSON.stringify(config) }, timeout: 480000, stdio: "inherit" });
      const target = process.env.CARGO_TARGET_DIR || path.join(root,"src-tauri/target");
      const child = cp.spawn(path.join(target,"debug/app.exe"), [], { windowsHide: true,
        env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: path.join(temp,"webview"), LOCALAPPDATA: temp, APPDATA: temp } });
      let timer;
      try {
        const limit = new Promise((_,reject) => { timer = setTimeout(() => reject(Error("Timeout do shell Tauri")),90000); });
        const r = await Promise.race([receipt,limit]);
        assert.ok(r.native && r.result.startsWith("PASS:"),r.result);
        console.log("Tauri/WebView2", r.result);
      } finally { clearTimeout(timer); child.kill(); }
      return;
    }
    const screenshot = path.join(temp, "com13-aim.png");
    const result = await require("./browser-harness.cjs")(
      `http://127.0.0.1:${port}/test`,
      temp,
      screenshot
    );
    console.log(result || "FAIL: resultado ausente");
    console.log("Screenshot:", screenshot);
    if (!result || !result.startsWith("PASS:")) process.exitCode = 1;
  } finally {
    server.close();
  }
}

(async () => {
  console.log(await runPureRulesAndSqlAudit());
  await runBrowserSuite();
})().catch((err) => {
  console.error("FAIL:", err.stack || err.message);
  process.exitCode = 1;
});
