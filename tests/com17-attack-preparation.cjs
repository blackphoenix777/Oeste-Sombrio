const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const {pathToFileURL} = require("node:url");

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"oeste-com17-"));
  try {
    const js = path.join(__dirname,"../dist/js");
    fs.writeFileSync(path.join(dir,"package.json"),'{"type":"module"}');
    const rulesDir = path.join(__dirname, "../dist/js/rules");
    fs.mkdirSync(path.join(dir, "rules"));
    for (const name of fs.readdirSync(rulesDir)) {
      fs.copyFileSync(path.join(rulesDir, name), path.join(dir, "rules", name));
    }
    for (const file of ["app","meleeEffort","attackPreparation","attackPreparationUI"])
      fs.copyFileSync(path.join(js,file+".js"),path.join(dir,file+".js"));
    const load = file=>import(pathToFileURL(path.join(dir,file+".js")).href);
    const {OS} = await load("app");
    const {attackContext,prepareAttack} = await load("attackPreparation");
    const {createAttackPreparation} = await load("attackPreparationUI");
    const rules = await load("rules/index");
    const projected = rules.projectFatigueTransition([8,7,6,5,3,2],3,0,[]);
    assert.deepEqual(rules.distributeEffective6B(projected.values,[0,1,2]),{defense:18,initiative:10});
    const raw = [8,6,4,3,2,1];
    const initial = rules.projectFatigueTransition(raw,10,0,[]);
    assert.deepEqual(initial.values,[0,4,4,3,2,1]);
    assert.deepEqual(initial.wounds,[0]);
    for (const restored of [initial,JSON.parse(JSON.stringify(initial))]) {
      const replay = rules.projectFatigueTransition(raw,10,0,restored.damaged,restored.absorbed);
      assert.deepEqual(replay.wounds,[]);
      assert.deepEqual(replay.values,initial.values);
      assert.deepEqual(rules.projectFatigueTransition(raw,0,0,replay.damaged,replay.absorbed).damaged,[0]);
    }
    assert.deepEqual(rules.projectFatigueTransition(raw,0,10,[]).wounds,[]);
    assert.deepEqual(rules.projectFatigueTransition(raw,10,0,[0],0).wounds,[1,2]);
    const token = (id,type,ref,x)=>({id,owner_type:type,owner_ref:ref,mesa_id:"mesa",mapa_id:"mapa",
      display_name:id,grid_x:x,grid_y:1,visible_to_players:true});
    const p=token("p","player","f",1), a=token("clone-a","creature","inst-a",2), b=token("clone-b","creature","inst-b",3);
    p.is_own=true;
    const combat={ativo:true,id:"c",mapa_id:"mapa",turno_atual_idx:0,round:1,versao:1,ordem:[p,a,b].map(t=>({
      token_id:t.id,owner_type:t.owner_type,owner_ref:t.owner_ref,actionState:{round:1,budgetDefined:true,
        initialBudget:3,spentActions:0,reservedActions:0,version:1,ledger:[]}}))};
    const weapon={id:"w",name:"Arma da fixture",group:"armas",equipped:true,ammoMax:3,ammoCurrent:2,
      attrs:{dano:"d6",alcance:"12m/8q"},listId:"espingardas_de_repeticao"};
    const sheet={tipo_ficha:"jogador",inventoryItems:[weapon],usedChambers:[],damagedChambers:[],
      activeConditions:[],"chamber-0":"6","chamber-1":"2"};
    const st={mesaId:"mesa",activeMapId:"mapa",currentUserId:"u",playerFichaId:"f",isMestre:false,
      realtimeStatus:"live",combateAtivo:combat,mesaTokens:[p,a,b],playerSheets:[{id:"f",usuario_id:"u",dados:sheet}]};
    Object.assign(OS,{resolveCombatantOperationalInfo:(d,opts)=>({kind:opts.isPlayer?"player":"npc_human",effectiveMode:"full_sheet"}),
      getEquippedCategories:()=>["corpo_a_corpo","arma_longa"],entityHasOwn6B:()=>true,
      parseEquipmentAttackLines:()=>[{name:"Garra",naturalKey:"garra",damageExpr:"d8",naturalSkillDie:"d6"}]});
    const context = ()=>attackContext(st,combat.ordem[0],()=>sheet,[],[],false);
    const ctx=context();
    assert.deepEqual(ctx.targets.map(t=>t.entityId),["inst-a","inst-b"]);
    const choice={targetId:"clone-a",option:ctx.options[0].key,indices:[0,1],opportunityId:""};
    const before=JSON.stringify(st);
    const normal=prepareAttack(ctx,choice);
    assert.ok(normal.valid,normal.reasons.join(" "));
    assert.equal(normal.effort.die,"d4");
    assert.equal(normal.bonus,8);
    assert.equal(prepareAttack(ctx,{...choice,option:ctx.options[1].key}).mode.kind,"arma");
    const ranged=ctx.options.find(o=>o.slot==="arma_longa");
    const aim={...ctx.aim,status:"active",die:"d6",actions:2,category:"arma_longa",weaponId:"w"};
    const aimed=prepareAttack({...ctx,aim},{...choice,option:ranged.key});
    assert.ok(aimed.valid, aimed.reasons.join(" "));
    assert.equal(aimed.aim.die,"d6");
    assert.equal(aimed.effort,null);
    assert.equal(prepareAttack({...ctx,aim:{...aim,status:"interrupted"}},{...choice,option:ranged.key}).aim.die,null);
    assert.equal(JSON.stringify(st),before);
    const fail=()=>{throw Error("leitura de ficha sem autorização")};
    assert.equal(attackContext({...st,currentUserId:"intruso"},combat.ordem[0],fail,[],[],false),null);
    assert.equal(attackContext(st,combat.ordem[1],fail,[],[],false),null);
    const npc={tipo_ficha:"npc","corpo-a-corpo-arma":"Garra",notas:"Habilidade — Sombras: efeito"};
    const gm={...st,isMestre:true,currentUserId:"gm",instance6BStates:{"inst-a":{instanceId:"inst-a",mesaId:"mesa",enabled:true,resultados:[4,4],usados:[]}}};
    const npcCtx=attackContext(gm,combat.ordem[1],()=>npc,[],[],false);
    const fixed=npcCtx.options.find(o=>o.kind==="fixo");
    assert.ok(fixed && npcCtx.options.some(o=>o.kind==="especial"));
    assert.equal(prepareAttack(npcCtx,{option:fixed.key,targetId:"p",indices:[0,1]}).effort,null);
    assert.equal(attackContext(gm,combat.ordem[0],fail,[],[],false),null);
    a.visible_to_players=false; assert.ok(!context().targets.some(t=>t.tokenId===a.id)); a.visible_to_players=true;
    a.mesa_id="outra"; assert.ok(!context().targets.some(t=>t.tokenId===a.id)); a.mesa_id="mesa";
    a.grid_x=null; assert.equal(prepareAttack(context(),choice).valid,false); a.grid_x=2;
    weapon.ammoCurrent=0; assert.equal(prepareAttack(context(),{...choice,option:ranged.key}).valid,false); weapon.ammoCurrent=2;
    combat.ordem[0].actionState.initialBudget=0; assert.equal(prepareAttack(context(),choice).valid,false); combat.ordem[0].actionState.initialBudget=3;
    const post={...ctx,canAttack:false,reason:"Fora do turno",opportunities:[{opportunityId:"o",targetId:a.id,cost:1}]};
    assert.equal(prepareAttack(post,choice).valid,false);
    assert.ok(prepareAttack(post,{...choice,opportunityId:"o"}).valid);
    // Mesmos handlers da barra. DOM mínimo sem aplicativo, canal ou persistência.
    class Element {
      constructor(){this.children=[];this.handlers={};this.isConnected=true;}
      append(...nodes){this.children.push(...nodes)}
      add(node){this.append(node)}
      replaceChildren(){this.children=[]}
      addEventListener(name,fn){this.handlers[name]=fn}
    }
    global.document={createElement:()=>new Element(),createTextNode:s=>s};
    global.Option=class {constructor(text,value){Object.assign(this,{text,value})}};
    const root=new Element(), ui=createAttackPreparation(context);
    const begin=()=>{
      ui.mount(root);
      root.children.find(e=>e.textContent==="Preparar ataque").handlers.click();
    };
    begin();
    assert.ok(ui.preview());
    root.children.find(e=>e.textContent==="Cancelar preparação").handlers.click();
    assert.equal(ui.preview(),null);
    assert.equal(JSON.stringify(st),before);
    for (const [invalidate,restore] of [
      [()=>combat.turno_atual_idx=1,()=>combat.turno_atual_idx=0],
      [()=>sheet.usedChambers=[0],()=>sheet.usedChambers=[]],
      [()=>st.mesaTokens.pop(),()=>st.mesaTokens.push(b)],
      [()=>st.realtimeStatus="reconnecting",()=>st.realtimeStatus="live"],
      [()=>st.activeMapId="outra",()=>st.activeMapId="mapa"],
      [()=>combat.ativo=false,()=>combat.ativo=true]
    ]) {begin();invalidate();assert.equal(ui.preview(),null);restore();assert.equal(ui.preview(),null);}
    assert.equal(JSON.stringify(st),before);
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1});
