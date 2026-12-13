const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

async function main() {
  // Isolate the game's ES modules and sheet namespace without starting the application.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "darkwest-com15-"));
  try {
    const js = path.join(__dirname, "../dist/js");
    fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
    const rulesDir = path.join(__dirname, "../dist/js/rules");
    fs.mkdirSync(path.join(dir, "rules"));
    for (const name of fs.readdirSync(rulesDir)) {
      fs.copyFileSync(path.join(rulesDir, name), path.join(dir, "rules", name));
    }
    for (const file of ["app.js", "updateSafety.js", "meleeEffort.js", "inventoryUI.js", "modal.js", "dice.js", "mesaScreen.js"]) {
      fs.copyFileSync(path.join(js, file), path.join(dir, file));
    }
    const load = file => import(pathToFileURL(path.join(dir, file)).href);
    const rules = await load("rules/index.js");
    const adapter = await load("meleeEffort.js");
    const { OS } = await load("app.js");
    await load("inventoryUI.js");
    await load("modal.js");
    await load("dice.js");
    await load("mesaScreen.js");

    const expectedDice = [null, null, "d4", "d6", "d8", "d10", "d12"];
    const combatRules = JSON.parse(fs.readFileSync(path.join(js, "../data/regras/regras_combate.json"), "utf8"));
    const table = combatRules.estrutura_do_turno.regras_de_esforco_ataques_corpo_a_corpo.tabela_progressao_por_valores_6b_gastos;
    assert.deepEqual(table.map(row => [row.valores_6b_gastos, row.esforco, row.dado_adicional_ataque]),
      expectedDice.slice(1).map((die, i) => [i + 1, i, die]));
    for (let n = 0; n <= 15; n++) {
      const values = Array(n).fill(2);
      const preview = rules.calculateMeleeEffort(values);
      assert.equal(preview.die, expectedDice[Math.min(n, 6)]);
      assert.equal(preview.effort, Math.max(n - 1, 0));
      assert.equal(preview.stage, Math.min(preview.effort, 5));
      let rolls = 0;
      const result = rules.rollMeleeEffort(values, die => {
        rolls++;
        return Number(die.slice(1));
      });
      assert.equal(result.explodes, false);
      assert.equal(result.total, preview.die ? Number(preview.die.slice(1)) : 0);
      assert.equal(rolls, n > 1 ? 1 : 0);
    }
    for (const bad of [null, {}, [0], [-1], [1.5], ["3"], [NaN], [Infinity], Array(1)]) {
      assert.equal(rules.calculateMeleeEffort(bad).valid, false);
    }
    const pool = { source: "instancia", results: [4, 6, 0, 10, 12, 4, 8], unavailable: [1, 3] };
    for (const indices of [[0, 0], [1], [2], [3], [-1], [7], ["1"], [0.1]]) {
      assert.equal(rules.previewMeleeSelection(pool, indices).valid, false);
    }
    for (const source of ["instancia", "aberto", "ficha"]) {
      const selection = rules.previewMeleeSelection({ ...pool, source }, [0, 4, 6]);
      assert.deepEqual(selection.values, [4, 12, 8]);
      assert.equal(selection.bonus, 24);
      assert.equal(selection.effortPreview, null);
    }
    assert.ok(rules.supportsMeleeEffort({ kind: "player" }, "corpo_a_corpo"));
    for (const kind of ["npc_human", "npc_veteran", "bestiary_monster", "miniboss", "boss"]) {
      for (const effectiveMode of ["full_sheet", "creature_mode"]) {
        assert.equal(rules.supportsMeleeEffort({ kind, effectiveMode, hasOwn6B: true }, "corpo_a_corpo"), false);
      }
    }
    for (const slot of ["arma_curta", "arma_longa", "arco"]) {
      assert.equal(rules.supportsMeleeEffort({ kind: "player" }, slot), false);
    }

    const values = [2, 5, 0, 0, 0, 0];
    const chamberModal = { classList: { add() {}, remove() {} } };
    const hint = {};
    global.document = { getElementById: () => null };
    Object.assign(OS, {
      $: id => id === "chamber-modal" ? chamberModal : id === "chamber-modal-hint" ? hint : null,
      activeMesaState: { ...OS.activeMesaState, mesaId: "mesa", playerFichaId: "ficha", currentUserId: "jogador" },
      freeEdit: false, usedChambers: [], damagedChambers: [], chamberValueAt: i => values[i],
      rollCombatSkillForWeapon: () => ({ total: 3, dice: [], results: [] }),
      renderInventory() {}, scheduleSave() {}, generateDiceResult: die => Number(die.slice(1)),
      consumeCylinderChambers(indices) {
        assert.ok(indices.every(i => !OS.usedChambers.includes(i)));
        OS.usedChambers = rules.getUpdatedUsedChambers(OS.usedChambers, indices);
      }
    });
    const open = () => OS.openWeaponChamberSelectionModal(OS.unarmedPseudoWeapon, "corpo_a_corpo", "Luta", [], "0");
    const action = rules.getContextualActionSpec("atacar");
    assert.equal(action.cost, rules.CANONICAL_ACTION_COSTS.atacar);
    open();
    assert.equal(await OS.applyCylinderBonuses(), false);
    OS.toggleChamberSelection(0);
    assert.match(hint.textContent, /Bônus do 6B: \+2.*Valores de esforço: 0.*Sem dado adicional/);
    OS.closeChamberModal();
    assert.deepEqual(OS.usedChambers, []);
    assert.equal(await OS.applyCylinderBonuses(), false);
    open();
    OS.toggleChamberSelection(0);
    OS.toggleChamberSelection(1);
    assert.match(hint.textContent, /2, 5.*Bônus do 6B: \+7.*Valores de esforço: 1.*1d4 sem explosão/);
    values[0] = 1;
    assert.equal(await OS.applyCylinderBonuses(), false);
    assert.deepEqual(OS.usedChambers, []);
    const roll = await OS.applyCylinderBonuses();
    assert.equal(roll.chamberBonus, 6);
    assert.equal(roll.total, 3 + 1 + 5 + 4);
    assert.equal(roll.effortRoll.die, "d4");
    assert.equal(roll.damageRoll, 0);
    assert.equal(roll.aimBonus, 0);
    assert.deepEqual(OS.usedChambers, [0, 1]);
    assert.equal(await OS.applyCylinderBonuses(), false);
    assert.equal(OS.executeConfirmedWeaponRoll("__unarmed__", "corpo_a_corpo", [0]), null);
    OS.isReadOnlySheet = true;
    assert.equal(adapter.sheetMeleeSelection([]).valid, false);
    OS.isReadOnlySheet = false;

    // A mesma arma pode ser usada em modalidades diferentes. O slot do ataque decide.
    const knife = { id: "faca", name: "Faca de caça", group: "armas", equipped: true,
      attrs: { alcance: "corpo a corpo", dano: "d4" }, ammoCurrent: 3, ammoMax: 3 };
    OS.inventoryItems = [knife];
    OS.rollWeaponDamageString = () => ({ label: "1d4", total: 2 });
    OS.usedChambers = [];
    const standard = OS.executeConfirmedWeaponRoll("faca", "corpo_a_corpo", [1]);
    assert.equal(standard.effortRoll.die, null);
    assert.equal(standard.total, 3 + 2 + 5);
    OS.usedChambers = [];
    const melee = OS.executeConfirmedWeaponRoll("faca", "corpo_a_corpo", [0, 1]);
    assert.equal(melee.effortRoll.die, "d4");
    assert.equal(melee.damageRoll, 2);
    assert.equal(melee.total, 3 + 2 + 6 + 4);
    OS.usedChambers = [];
    const rangedSlot = OS.getEquippedCategories(knife).find(slot => slot !== "corpo_a_corpo");
    assert.ok(rangedSlot);
    const ranged = OS.executeConfirmedWeaponRoll("faca", rangedSlot, [0, 1]);
    assert.equal(ranged.effortRoll, null);
    assert.equal(ranged.total, 3 + 2 + 6);

    OS.activeMesaState.isMestre = true;
    OS.activeMesaState.gmEditingSheet = { mode: "mesa-npc", mesaNpcId: "npc" };
    OS.freeEdit = true;
    OS.activeSheetTipo = "npc";
    OS.isCriatura = false;
    OS.isXerife6BAvailable = () => true;
    let version = 4, debits = 0;
    OS.getXerife6BSnapshot = type => {
      assert.equal(type, "aberto");
      return { dados: [4, 8], versao: version, resultados: [2, 5], usados: debits ? [0, 1] : [] };
    };
    OS.consumeXerife6B = async (type, indices, expectedVersion) => {
      assert.equal(type, "aberto");
      assert.deepEqual(indices, [0, 1]);
      assert.equal(expectedVersion, version);
      version++;
      debits++;
      return true;
    };
    open();
    assert.equal((await OS.applyCylinderBonuses()).effortRoll, null);
    assert.equal(debits, 0);
    open();
    OS.toggleChamberSelection(0);
    OS.toggleChamberSelection(1);
    version++;
    assert.equal(await OS.applyCylinderBonuses(), false);
    assert.equal(debits, 0);
    assert.doesNotMatch(hint.textContent, /esforço/i);
    const npcRoll = await OS.applyCylinderBonuses();
    assert.equal(npcRoll.effortRoll, null);
    assert.equal(npcRoll.chamberBonus, 7);
    assert.equal(npcRoll.total, 10);
    assert.equal(debits, 1);
    assert.deepEqual(OS.usedChambers, [0, 1]);
    const snapshot = { enabled: true, mesaId: "mesa", instanceId: "npc", versao: 7,
      dados: [6, 6], resultados: [3, 4], usados: [] };
    const before = adapter.snapshotPreview(snapshot, [0], "instancia", "npc");
    const updated = adapter.snapshotPreview({ ...snapshot, versao: 8 }, [0], "instancia", "npc");
    assert.equal(adapter.sameMeleeSelection(before, updated), false);
    const foreign = adapter.snapshotPreview({ ...snapshot, mesaId: "outra" }, [0], "instancia", "npc");
    assert.equal(foreign.valid, false);
    OS.consumeInstanceOwn6B = async (id, indices, options) => {
      assert.equal(id, "npc");
      assert.deepEqual(indices, [0]);
      assert.deepEqual(options, { expectedVersion: 7, requireRemote: true });
      return { ok: true, consumedIndices: [0], consumedValues: [3] };
    };
    assert.equal(await adapter.consumeInstanceSelection(before), true);
    OS.activeMesaState.gmEditingSheet = { mode: "scene", instanceId: "npc" };
    const boss = { instanceId: "npc", data: { tipo_ficha: "npc", isCriatura: false, isVeterano: true,
      freeEdit: true, hasOwn6B: true, own6B: { enabled: true, counts: { d6: 2 } } } };
    OS.activeMesaState.sceneCreatures = [boss];
    OS.activeMesaState.instance6BStates = { npc: snapshot };
    OS.hasOwn6B = OS._own6BExplicit = true;
    let ownDebits = 0;
    OS.consumeInstanceOwn6B = async (id, indices, options) => {
      assert.equal(id, "npc");
      assert.deepEqual(indices, [0, 1]);
      assert.equal(options.expectedVersion, 7);
      ownDebits++;
      return { ok: true, consumedIndices: indices, consumedValues: [3, 4] };
    };
    open();
    OS.toggleChamberSelection(0);
    OS.toggleChamberSelection(1);
    assert.doesNotMatch(hint.textContent, /esforço/i);
    const bossRoll = await OS.applyCylinderBonuses();
    assert.equal(bossRoll.effortRoll, null);
    assert.equal(bossRoll.total, 3 + 7);
    assert.equal(ownDebits, 1);
    assert.equal(debits, 1);

    // O Xerife também pode abrir o pop-up de um personagem jogador.
    const row = { id: "ficha", mesa_id: "mesa", dados: { tipo_ficha: "jogador", freeEdit: false,
      "chamber-0": "2", "chamber-1": "5", config6B: { d6: 6 }, usedChambers: [], damagedChambers: [] } };
    OS.activeMesaState.playerSheets = [row];
    OS.activeMesaState.legacy6BRoom = OS.activeMesaState.mesaId; // Pop-up histórico em mesa sem adesão.
    OS.getSceneCreatureAttacks = () => [{ name: "Faca", key: "faca", slotCategory: "corpo_a_corpo",
      damageExpr: "d4", skillDie: "d6" }];
    OS.rollSelectedDiceDetailed = () => ({ results: [3], details: [] });
    OS.updatePlayerSheetStats = () => {};
    OS.sendMesaFeedEvent = undefined;
    assert.equal(OS.rollPlayerPopupAttack(row.id, "faca", [0, 0]), null);
    assert.deepEqual(row.dados.usedChambers, []);
    const popup = OS.rollPlayerPopupAttack(row.id, "faca", [0, 1]);
    assert.equal(popup.effortRoll.die, "d4");
    assert.equal(popup.total, 3 + 2 + 7 + 4);
    assert.equal(popup.damageRoll, 2);
    assert.deepEqual(row.dados.damagedChambers, []);
    assert.equal(OS.rollPlayerPopupAttack(row.id, "faca", [0, 1]), null);
    row.classe = "npc";
    row.dados.tipo_ficha = "npc";
    row.dados.isCriatura = false;
    row.dados.hasOwn6B = true;
    row.dados.usedChambers = [];
    OS.activeMesaState.isMestre = false;
    const controlledNpc = OS.rollPlayerPopupAttack(row.id, "faca", [0, 1]);
    assert.equal(controlledNpc.effortRoll, null);
    assert.equal(controlledNpc.total, 3 + 2 + 7);
    assert.deepEqual(row.dados.usedChambers, [0, 1]);

    OS.activeMesaState.isMestre = true;
    OS.consumeInstanceOwn6B = async () => ({ ok: true, idempotentReplay: true });
    assert.equal(await adapter.consumeInstanceSelection(before), false);
    OS.consumeInstanceOwn6B = async () => ({ ok: false, reason: "SESSION_CHANGED" });
    assert.equal(await adapter.consumeInstanceSelection(before), false);
    OS.activeMesaState.isMestre = false;
    OS.consumeInstanceOwn6B = () => assert.fail("Consumo sem permissão");
    assert.equal(await adapter.consumeInstanceSelection(before), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
