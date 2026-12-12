const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oeste-com16-"));
  try {
    fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
    const rulesDir = path.join(__dirname, "../dist/js/rules");
    fs.mkdirSync(path.join(dir, "rules"));
    for (const name of fs.readdirSync(rulesDir)) {
      fs.copyFileSync(path.join(rulesDir, name), path.join(dir, "rules", name));
    }
    for (const name of ["app","individual6B"]) fs.copyFileSync(path.join(__dirname,"../dist/js",name+".js"),path.join(dir,name+".js"));
    const rules = await import(pathToFileURL(path.join(dir, "rules/index.js")).href);
    const fixed = {kind:"bestiary_monster", isOfficialMonster:true, operationalMode:"creature_mode", fixedActions:3};
    assert.equal(rules.resolveCombatantInitiativeMode(fixed), "cascata");
    for (const init of [0, 10, 18]) assert.equal(rules.computeTurnActionBudget({...fixed,currentInitiative:init}).initialBudget,3);
    // Integração do cliente após commit seguido de perda da resposta.

    const {OS}=await import(pathToFileURL(path.join(dir,"app.js")).href);
    await import(pathToFileURL(path.join(dir,"individual6B.js")).href);
    class Journal {getItem(k){return this[k] ?? null} setItem(k,v){this[k]=v} removeItem(k){delete this[k]}}
    global.localStorage=new Journal();
    const session=OS.activeMesaState={mesaId:"s",currentUserId:"u",playerFichaId:"f",_ownPlayerSheetDados:{}};
    OS.getSupabaseClient=()=>({rpc:async()=>({data:false})});
    await OS.refreshIndividual6BProtocol("s");
    assert.equal(OS.individual6BConnected(),false);
    OS.getSupabaseClient=()=>({rpc:async()=>({error:{code:"42501"}})});
    await OS.refreshIndividual6BProtocol("s");
    assert.equal(OS.individual6BConnected(),true);
    let remoteVersion=0, lost=true, calls=0;
    const receipts=new Map();
    OS.getSupabaseClient=()=>({rpc:async(name,p)=>{
      if (name==="ler_6b_individual") return {data:{versao:remoteVersion,dados:{versao6B:remoteVersion},recibo:receipts.get(p.p_op)}};
      calls++;
      assert.equal(p.p_versao,remoteVersion);
      const r={opId:p.p_op,ficha:"f",mesa:"s",versao:++remoteVersion,alteracoes:{},valores:[3]};
      receipts.set(p.p_op,r);
      if (lost) {lost=false; throw Error("Resposta perdida após commit");}
      return {data:r};
    }});
    assert.equal(await OS.commandIndividual6B("CONSUMO",[2]),null);
    assert.equal(Object.keys(localStorage).length,1);
    await OS.reconcileIndividual6B();
    assert.equal(Object.keys(localStorage).length,0);
    assert.equal(calls,1);
    assert.equal(session._ownPlayerSheetDados.versao6B,1);
    const fatigue = rules.applyFatigueTo6BRoll;
    const raw = Object.freeze([4, 8, 8, 0, 12]);
    assert.deepEqual(fatigue(raw, 2, [4]), { values: [4, 6, 8, 0, 0], zeroedIndices: [] });
    assert.deepEqual(fatigue(raw, 10, [4]), { values: [4, 0, 6, 0, 0], zeroedIndices: [1] });
    assert.deepEqual(fatigue(raw, 35, [4]).zeroedIndices, [1, 2, 0]);
    assert.deepEqual(fatigue(raw, 0, [4]).values, [4, 8, 8, 0, 0]);
    assert.deepEqual(rules.applyFatigueCascadeToInstanceRoll(raw, [4], 10).values, fatigue(raw, 10, [4]).values);
    const sheet = { usedChambers: [0, 2], consumedChambers: [0], fatigueZeroedChambers: [2], damagedChambers: [] };
    for (const i of [0, 2]) {
      const wound = rules.changeSheetWound(sheet, 3, "APPLY_DAMAGE", i);
      assert.deepEqual(wound.damagedChambers, [i]);
      assert.deepEqual(wound.consumedChambers, [0]);
      assert.equal(rules.changeSheetWound(wound, 3, "APPLY_DAMAGE", i), null);
      const healed = rules.changeSheetWound({ ...sheet, ...wound }, 3, "HEAL_DAMAGE", i);
      assert.deepEqual(healed.usedChambers, [0, 2]);
      assert.deepEqual(healed.damagedChambers, []);
    }
    for (const bad of [[1, 1], [0], [-1, 1], [1, 3], ["1", 2]]) {
      assert.equal(rules.validateDamageChoice(3, [0], 2, bad).ok, false);
    }
    assert.deepEqual(rules.validateDamageChoice(3, [0, 2], 2, [1]).indices, [1]);
    assert.equal(rules.validateDamageChoice(3, [0, 1, 2], 1, []).ok, false);
    const template = { enabled: true, schemaVersion: 1, totalDice: 3, diceSides: [4, 8, 12] };
    const create = id => rules.createOwn6BInstanceStateContract(template, { instanceId: id, mesaId: "mesa" });
    let boss = create("boss");
    const other = create("clone");
    const project = (state, cmd) => rules.validateAndProjectOwn6BInstanceCommand(state, cmd);
    const apply = cmd => {
      const result = project(boss, { expectedVersion: boss.versao, ...cmd });
      assert.ok(result.ok, result.reason);
      boss = result.state;
    };
    apply({ type: "ROLL_INITIAL", rolls: [4, 8, 12] });
    const initial = boss;
    apply({ type: "SET_FATIGUE", fatigue: 14 });
    assert.deepEqual(boss.resultados, [4, 6, 0]);
    assert.deepEqual(boss.consumidos, []);
    assert.equal(project(boss, { type: "CONSUME", indices: [0], expectedVersion: initial.versao }).ok, false);
    apply({ type: "SET_FATIGUE", fatigue: 0 });
    assert.deepEqual(boss.resultados, [4, 8, 0]);
    assert.deepEqual(boss.bloqueados, [2]);
    apply({ type: "HEAL_DAMAGE", healedIndices: [2] });
    apply({ type: "SET_FATIGUE", fatigue: 0 });
    apply({ type: "CONSUME", indices: [0, 2] });
    const preDamage = boss;
    const wound = { type: "APPLY_DAMAGE", damagePoints: 1, chosenIndices: [1], opId: "ferida" };
    const damageRequest={...wound,expectedVersion:boss.versao};
    apply(damageRequest);
    assert.equal(project(boss, damageRequest).idempotentReplay, true);
    assert.equal(project(boss,{...damageRequest,chosenIndices:[0]}).ok,false);
    assert.deepEqual(boss.bloqueados, [1]);
    assert.equal(boss.esgotado, true);
    assert.equal(project(boss, { type: "RENEW", rolls: [3, 1, 8], expectedVersion: preDamage.versao }).ok, false);
    apply({ type: "RENEW", rolls: [3, 1, 8] });
    assert.deepEqual(boss.resultados, [3, 0, 7]);
    assert.deepEqual(boss.bloqueados, [1]);
    assert.deepEqual(boss.consumidos, []);
    apply({ type: "HEAL_DAMAGE", healedIndices: [1] });
    assert.deepEqual(boss.bloqueados, []);
    assert.deepEqual(other, create("clone"));
    assert.deepEqual(template.diceSides, [4, 8, 12]);
    assert.equal(rules.supportsMeleeEffort({ kind: "boss" }, "corpo_a_corpo"), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
