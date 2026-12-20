// Derivado de FINAL-02/check.cjs. Fixtures com criação, caso 34 atualizado
// para impedir reenvio cego e três controles de identidade adicionais.
// Node puro. A VM recebe somente dependências sintéticas, sem cliente, rede ou Tauri.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const tests = [];
const test = (title, fn) => tests.push([title, fn]);
const deferred = () => Promise.withResolvers();
const id = "12345678-1234-4234-8234-123456789abc";
const person = {nome:"Ana", nota:"a", dinheiro:20, inventoryItems:[{id:"i",qty:2}],
  "pericia-furtividade-d12":true,"pericia-furtividade-d12-2":true,"pericia-furtividade-ret01":id,
  originalChambers:["1","2","3","4","5","6"], versao6B:4};
const row = () => ({id,created_at:"2026-01-01T00:00:00.123001Z",usuario_id:"u",mesa_id:"m",dados:structuredClone(person),updated_at:"2026-01-01T00:00:00.123456Z"});
const free = {habilitado:false,protegido:false,xerife:false};
const paused = {...free,protegido:true,tradicional:true,combate:false};
const live = {...paused,habilitado:true,liberado:true,acessoEfetivo:true,versaoAcesso:1,
  revisaoEstoque:0,estoque:[],pessoais:[],fichaAtualizada:row().updated_at};
const ok = data => ({status:200,data});
const missing = name => ({status:404,error:{code:"PGRST202",message:"public."+name}});
function storage() {
  return Object.create({setItem(k,v){this[k]=String(v)},getItem(k){return this[k]??null},removeItem(k){delete this[k]}});
}
function fixture(){
  const events={}, api={}, dom=new Set(["login-screen"]), status=[];
  const OS={authSession:{userId:"u"},isAuthenticated:()=>!!OS.authSession,mesaSessionKey:()=>"visit",
    getSupabaseClient:()=>api,readAccessibleMesa:()=>ok({id:"m",mestre_id:"g"}),
    setStatus:(...args)=>status.push(args)};
  const panel={opened:()=>false,clear(){},busy(){},render(c,refs,actions){Object.assign(panel,{c,refs,actions})}};
  const ctx=vm.createContext({OS,api,panel,status,dom,events,structuredClone,clearTimeout,setTimeout,
    window:{addEventListener:(k,f)=>events[k]=f, confirm:()=>true},navigator:{onLine:true,userAgent:"Windows"},
    crypto:{randomUUID:()=>id},localStorage:storage(),sessionStorage:storage(),
    document:{getElementById:k=>dom.has(k)?{getClientRects:()=>[1]}:k==="btn-stash-reconcile"?{addEventListener:(_,f)=>events.reconcile=f}:null,
      querySelector:()=>null,querySelectorAll:()=>[]},
    requestAnimationFrame:fn=>{fn();return 1},cancelAnimationFrame(){},
    fetch:()=>{throw Error("Rede proibida")}});
  // Importações são injetadas por nome na VM, com escopo privado por arquivo.
  ctx.load=name=>{
    const src=fs.readFileSync(path.join(__dirname,"../../../dist/js",name+".js"),"utf8");
    const exports=[...src.matchAll(/^export (?:async )?(?:function|const|class) (\w+)/gm)].map(x=>x[1]);
    if(name==="catalogModal")exports.push("state","addToInventory");
    const body=src.replace(/^import [^;]+;$/gm,"").replace(/^export /gm,"");
    Object.assign(ctx,vm.runInContext("(()=>{\n"+body+"\nreturn {"+exports+"}})()",ctx,{filename:name+".js"}));
  };
  ctx.load("rules/skill-progression");
  if(fs.existsSync(path.join(__dirname,"../../../dist/js/sheetRevision.js")))ctx.load("sheetRevision");
  for(const name of ["updateSafety","stashRpc","stash"])ctx.load(name);
  ctx.room=()=>OS.activeMesaState={mesaId:"m",currentUserId:"u",playerFichaId:id,isMestre:false,
    _playerOrigin:ctx.sheetOrigin(row()),_ownPlayerSheetDados:structuredClone(person),playerSheets:[row()]};
  ctx.mesa=()=>{
    ctx.load("mesaScreen");
    OS.loadMesaTokens=async()=>{};
    OS.renderMesaCombat=OS.renderMesaSceneCards=OS.renderMesaFloatingPopups=OS.renderMesaNpcsList=()=>{};
    OS.showMesaToast=OS.showToast=()=>{};
    return ctx.room();
  };
  api.rpc=async()=>ok(free);
  ctx.room();
  return ctx;
}
function table(ctx, initial){
  const db={row:structuredClone(initial),writes:[],reads:0};
  ctx.api.from=name=>{
    const filters={},headers={};
    let patch;
    const execute=async()=>{
      if(name==="usuarios")return ok({});
      if(!patch)db.reads++;
      if(patch){db.writes.push({patch,filters,headers}); await db.before?.()}
      if(!db.row || Object.entries(filters).some(([k,v])=>db.row[k]!==v))return ok(null);
      if(patch) Object.assign(db.row,structuredClone(patch));
      return ok(structuredClone(patch && db.reply ? db.reply(db.row) : db.row));
    };
    return {select(){return this},eq(k,v){filters[k]=v;return this},is(k,v){return this.eq(k,v)},
      setHeader(k,v){headers[k]=v;return this},update(v){patch=v;return this},upsert:async()=>ok({}),
      single:execute,maybeSingle:execute,limit:async()=>ok([structuredClone(db.row)]),
      then:(a,b)=>execute().then(a,b)};
  };
  return db;
}
test("duas RPC ausentes + acesso comum nunca liberam",async()=>{
  const {OS,api}=fixture();
  api.rpc=async name=>missing(name);
  await OS.stash.requireMode().catch(()=>{});
  assert.equal(OS.stash.mode(),"unknown");
});
test("offline e reconexão invalidam regime livre",async()=>{
  const c=fixture(), s=c.OS.stash;
  assert.equal(await s.requireMode(),"unprotected");
  c.navigator.onLine=false;c.events.offline();
  assert.equal(s.mode(),"unknown");await assert.rejects(s.requireMode());
  c.navigator.onLine=true; c.OS.verifyAuthSession=async()=>true;
  c.api.rpc=inventoryApi(c,paused);await c.events.online();await s.refresh();
  assert.equal(s.mode(),"traditional");
});
test("erros, contradições e recuperação positiva",async()=>{
  for(const result of [ok({...free,tradicional:true}),ok({...free,xerife:undefined}),ok({...paused,combate:null}),
    ok({...live,acessoEfetivo:false}),ok({...live,versaoAcesso:0}),ok({...free,habilitado:true}),
    {status:403,error:{code:"42501"}},{status:0,error:{}}]){
    const {OS,api}=fixture();
    api.rpc=async()=>result;
    await assert.rejects(OS.stash.requireMode());
    assert.equal(OS.stash.mode(),"unknown");
    api.rpc=async()=>ok(free); assert.equal(await OS.stash.requireMode(),"unprotected");
    api.rpc=async()=>ok(live); assert.equal(await OS.stash.requireMode(),"traditional");
    api.rpc=async()=>ok({...paused,tradicional:false}); assert.equal(await OS.stash.requireMode(),"com18");
    api.rpc=async()=>ok(free); await assert.rejects(OS.stash.requireMode());
    assert.equal(OS.stash.mode(),"unknown");
  }
});
test("resposta de outra sessão ou ficha não libera",async()=>{
  for(const change of [o=>o.authSession={userId:"u"},o=>o.authSession={userId:"v"},o=>o.activeMesaState.playerFichaId="other",
    o=>o.activeMesaState.mesaId="other",o=>o.stash.reset()]){
    const {OS,api}=fixture(), gate=deferred();
    api.rpc=()=>gate.promise;
    const read=OS.stash.requireMode();
    change(OS); gate.resolve(ok(free)); await assert.rejects(read);
    assert.equal(OS.stash.mode(),"unknown");
  }
});
test("Home com homônimos não resolve por nome e avulsa continua local",async()=>{
  const c=fixture();c.mesa();c.OS.activeMesaState={};
  const db=table(c,{...row(),mesa_id:null});
  c.OS.activeCharacterFilename="local.json";
  await c.OS.onSheetSavedHook({nome:"Ana",nota:"b"});
  assert.equal(db.writes.length,0);
  assert.equal(await c.OS.stash.requireMode(),"outside");
  c.OS.authSession=null;
  assert.equal(await c.OS.onSheetSavedHook({nome:"Ana"}),true);
});
test("atributos não sobrescrevem aquisição ou disparam save duplo",async()=>{
  const c=fixture(),st=c.mesa(), r=row();
  r.dados.inventoryItems.push({id:"novo"});r.dados.dinheiro=9;
  const db=table(c,r);
  c.distributeEffective6B=()=>({});c.OS.getCreature6BDisplayInfo=()=>({count:6});
  let duplicate=false;
  c.OS.saveCharacter=()=>{duplicate=true};
  const saved=await c.OS.updatePlayerSheetStats(id,{defesa:7});
  assert.ok(saved);assert.equal(duplicate,false);
  assert.equal(db.writes.length,1);
  assert.deepEqual(db.row.dados,{...r.dados,defesa:"7"});
  assert.equal(db.writes[0].filters.updated_at,r.updated_at);
  assert.equal(st.playerSheets[0].dados.defesa,"7");
});
test("confirmação com conteúdo errado falha sem promover rascunho",async()=>{
  const c=fixture(),st=c.mesa(),db=table(c,row());
  db.reply=()=>row();
  assert.equal(await c.OS.saveActivePlayerMesaSheet({nota:"nova"}),false);
  assert.deepEqual(st._ownPlayerSheetDados,person);
});
test("barreira indica categoria, mantém referência após logout",async()=>{
  const c=fixture();c.OS.activeMesaState={};c.OS.authSession=null;
  const key="oeste.plat02.pendente.u.m."+id;
  c.localStorage[key]=JSON.stringify({op:id});
  assert.throws(c.assertSafe,e=>e.code==="STASH_PENDING" && !e.message.includes(id));
  assert.ok(c.localStorage[key]);
});
function inventoryApi(c, mode=live){
  table(c,row());
  c.OS.prepareStashWrite=async()=>true;c.OS.applyStashSnapshot=()=>true;
  return async name=>{
    if(name==="plat02_ler_stash")return ok(mode);
    if(name==="plat02_inventario")return ok({protegido:true,tradicional:mode.tradicional,atualizada:row().updated_at,itens:[],pendentes:[]});
    throw Error("RPC inesperada");
  };
}
test("A. remoção atual do último item com revisão exata, inclusive nula",async()=>{
  for(const stamp of [row().updated_at,null]){
    const c=fixture();c.mesa();
    const db=table(c,{...row(),updated_at:stamp});
    assert.equal(await c.OS.saveActivePlayerMesaSheet({inventoryItems:[]}),true);
    assert.deepEqual(db.row.dados,{...person,inventoryItems:[]});
    assert.equal(db.writes[0].filters.updated_at,stamp);
    assert.equal(db.writes[0].headers["x-plat02-revision"],id+"/"+(stamp??"null"));
  }
});
test("B/C. nome ou nota não apaga compra nem recria item gasto",async()=>{
  for(const [old,items] of [[[],person.inventoryItems],[person.inventoryItems,[]]]){
    const c=fixture(), st=c.mesa();
    st._ownPlayerSheetDados.inventoryItems=old;
    const form={...structuredClone(st._ownPlayerSheetDados),usedChambers:[],equipamentos:""};
    c.OS.rememberPlayerForm(form);
    const r=row();r.dados.inventoryItems=items;r.dados.dinheiro=7;r.dados.extra=null;
    const db=table(c,r);
    c.api.rpc=async name=>missing(name);
    assert.equal(await c.OS.saveActivePlayerMesaSheet({...form,nome:"Bea",nota:"n"}),true);
    assert.deepEqual(db.row.dados,{...r.dados,nome:"Bea",nota:"n"});
    assert.equal(db.row.nome_personagem,"Bea");
  }
});
test("corrida de quantidade, mesma nota e CAS sem linha",async()=>{
  for(const kind of ["item","nota","corrida"]){
    const c=fixture(),st=c.mesa(),db=table(c,row());
    if(kind==="item")db.row.dados.inventoryItems[0].qty++;
    if(kind==="nota")db.row.dados.nota="outra";
    if(kind==="corrida")db.before=()=>{db.row.updated_at="2026-01-01T00:00:00.123457Z"};
    assert.equal(await c.OS.saveActivePlayerMesaSheet(kind==="item"?{inventoryItems:[]}:{nota:"local"}),false);
    assert.deepEqual(st._ownPlayerSheetDados,person);
    assert.equal(db.writes.length,kind==="corrida"?1:0);
  }
});
test("sem prova de regime não grava inventário, pausa conserva custódia",async()=>{
  for(const result of [null,paused]){
    const c=fixture();c.mesa();
    const db=table(c,row());c.api.rpc=async n=>result?ok(result):missing(n);
    const saved=await c.OS.saveActivePlayerMesaSheet({nota:"n",inventoryItems:[],dinheiro:0});
    assert.equal(saved,!!result);
    assert.deepEqual(db.row.dados,result?{...person,nota:"n"}:person);
    assert.equal(db.writes.length,result?1:0);
  }
});
test("duas edições enfileiradas preservam inventário remoto",async()=>{
  const c=fixture();c.mesa();
  c.OS.rememberPlayerForm(person);
  const db=table(c,row()), gate=deferred();
  db.row.dados.inventoryItems=[];db.before=()=>gate.promise;
  const a=c.OS.saveActivePlayerMesaSheet({...person,nota:"1"});
  const b=c.OS.saveActivePlayerMesaSheet({...person,nota:"2"});
  gate.resolve();assert.ok(await a);assert.ok(await b);
  assert.deepEqual(db.row.dados,{...person,inventoryItems:[],nota:"2"});
});
test("resposta tardia de escrita não altera outra visita",async()=>{
  const c=fixture();c.mesa();
  const db=table(c,row()), gate=deferred(), sent=deferred();
  db.before=()=>{sent.resolve();return gate.promise};
  const request=c.OS.saveActivePlayerMesaSheet({nota:"local"});
  await sent.promise;
  const next=c.room();next.playerFichaId="outra";
  gate.resolve();assert.equal(await request,false);
  assert.deepEqual(next._ownPlayerSheetDados,person);
});
test("D. perda de resposta, recibo e repetição explícita do mesmo UUID",async()=>{
  for(const retry of [false,true]){
    const c=fixture(), base=inventoryApi(c), receipts=new Map(), calls=[];
    let effect=0;
    c.api.rpc=async (name,args)=>{
      if(name==="plat02_recibo")return ok(retry?{situacao:"desconhecido",op:args.p_op}:receipts.get(args.p_op));
      if(name!=="plat02_movimentar")return base(name);
      calls.push(structuredClone(args));
      if(!receipts.has(args.p_op)){
        effect+=args.p_quantidade;
        receipts.set(args.p_op,{situacao:"confirmado",op:args.p_op});
        return {status:0,error:{}};
      }
      return ok(receipts.get(args.p_op));
    };
    await c.OS.stash.refresh();
    const p=c.panel;
    await p.actions.move(p.c,"depositar",{id:"item",versao:3},2);
    assert.equal(p.refs.length,1);
    await p.actions.reconcile(p.c,p.refs[0],retry?"repetir":"consultar");
    assert.equal(calls.length,retry?2:1);
    assert.equal(calls[0].p_op,id);assert.equal(calls[0].p_item,"item");
    if(retry)assert.deepEqual(calls[0],calls[1]);
    assert.equal(effect,2);assert.equal(p.refs.length,0);
  }
});
test("modelo preserva campos remotos e recusa revisão divergente",async()=>{
  for(const conflict of [false,true]){
    const c=fixture();c.mesa();c.OS.activeMesaState={};
    c.OS.loadCustomNpcs=async()=>{};c.OS.sanitizeCreature6BData=()=>({});
    const db=table(c,{...row(),classe:"npc",mesa_id:null});
    db.row.dados.inventoryItems=[];
    if(conflict)db.row.dados.nota="outro";
    const source={id,created_at:row().created_at,owner:"u",form:person,original:person};
    const result=await c.OS.saveCustomNpcToSupabase({...person,nota:"local"},id,"npc",source);
    assert.equal(!!result,!conflict);assert.equal(db.writes.length,conflict?0:1);
    assert.deepEqual(db.row.dados,{...person,inventoryItems:[],nota:conflict?"outro":"local"});
    if(result)assert.equal(db.writes[0].filters.updated_at,row().updated_at);
  }
});
test("NPCs por identidade, irmão concorrente, exclusão explícita e recusa",async()=>{
  for(const kind of ["nota","remover","corrida","omitido","duplicado"]){
    const c=fixture(),st=c.mesa();
    const npc=key=>({mesaNpcId:key,data:structuredClone(person)});
    const base=[npc("a"),npc("b")];
    const db=table(c,{id:"m",mestre_id:"u",npcs_mesa:[...base,npc("c")]});
    db.row.npcs_mesa[1].data.nota="irmão";
    Object.assign(st,{isMestre:true,mesa:structuredClone(db.row),_npcBase:base,npcsMesa:structuredClone(base)});
    const before=structuredClone(db.row);
    if(kind==="remover" || kind==="omitido")st.npcsMesa.shift();
    else st.npcsMesa[0].data.nota="editado";
    if(kind==="duplicado")st.npcsMesa.push(npc("a"));
    c.api.rpc=async(name,args)=>{
      assert.equal(name,"plat02_gravar_npcs_se_iguais");
      assert.deepEqual(args.p_antes,before.npcs_mesa);
      if(kind==="corrida")return {error:{code:"PT409"}};
      db.row.npcs_mesa=structuredClone(args.p_depois);
      return ok(db.row);
    };
    const success=await c.OS.saveMesaNpcsRemote(kind==="remover"?"a":undefined);
    assert.equal(success,["nota","remover"].includes(kind));
    if(kind==="nota")before.npcs_mesa[0].data.nota="editado";
    if(kind==="remover")before.npcs_mesa.shift();
    assert.deepEqual(db.row,before);
    if(!success)assert.ok(st._npcConflict);
  }
});
test("remoção explícita é distinta de omissão, nulo e vazio",()=>{
  const c=fixture(),a={texto:"old",opt:null,items:[1],keep:true};
  const result=c.mergeSheet(a,{texto:null,items:[]},a,["opt"]);
  assert.deepEqual(structuredClone(result),{texto:null,items:[],keep:true});
  assert.throws(()=>c.mergeSheet(a,{}, {...a,opt:"x"},["opt"]));
});
test("rascunho vinculado separado, sem promoção ou sucesso antes da confirmação",async()=>{
  for(const success of [true,false]){
    const c=fixture();c.mesa();c.load("storage");
    const gate=deferred(), files=[];
    Object.assign(c.OS,{collectState:()=>({...person,nota:"novo"}),activeCharacterFilename:"Ana.json",
      STORAGE_KEY:"avulsa",toCharacterFilename:s=>s,wrapCharacterPayload:data=>({data,meta:{}}),
      saveCharacterFile:async(name,p)=>files.push([name,p]),onSheetSavedHook:()=>gate.promise});
    c.localStorage.avulsa="anterior";
    assert.ok(c.OS.saveToStorage());assert.equal(files.length,0);assert.equal(c.status.at(-1)[1],false);
    gate.resolve(success);assert.equal(await c.OS._lastSheetSavePromise,success);
    assert.equal(c.localStorage.avulsa,"anterior");
    assert.equal(files.length,Number(success));assert.equal(c.status.at(-1)[1],success);
    assert.equal(Object.keys(c.localStorage).some(k=>k.startsWith("oeste.rascunho.")),!success);
    if(success)assert.equal(files[0][0],"mesa_"+id);
  }
});
test("criação vinculada confere UUID, vínculo, dados e arquivo",async()=>{
  for(const kind of ["ok","vinculo","incompleta","mudou","insert","uuid"]){
    const c=fixture(), st=c.mesa(),o=c.OS,files=[];
    c.load("storage");c.load("homeScreen");
    st._ownPlayerSheetDados=null;
    const db=table(c,{...row(),dados:{nota:"existente",dinheiro:9}});
    const original=structuredClone(db.row.dados);
    if(kind==="mudou")db.row.dados.inventoryItems=[{id:"novo"}];
    if(kind==="incompleta")db.reply=r=>({...r,dados:{}});
    if(kind==="vinculo")db.reply=r=>({...r,usuario_id:"v"});
    const insert=kind==="insert" || kind==="uuid";
    if(insert){
      st.playerFichaId=null;
      c.api.from=()=>({insert(payload){db.inserted=payload;return this},select(){return this},
        single:async()=>ok({...db.inserted,created_at:row().created_at,id:kind==="uuid"?"outra":db.inserted.id})});
    }
    let submit;
    c.window.prompt=()=>"Ana";
    const nop=()=>{};
    Object.assign(o,{toCharacterFilename:s=>s,clearForm:nop,$:nop,resetCylinderState:nop,
      updateStatsFields:nop,updateReloadButtonState:nop,openInitialSkillsModal:fn=>submit=fn,
      collectState:()=>({nome:"Ana",nivel:1,dinheiro:10,inventoryItems:[]}),
      saveCharacterFile:async(f,p)=>files.push(p),wrapCharacterPayload:data=>({meta:{},data}),
      initCylinder:nop,showSheetScreen:nop,refreshXerife6B:async()=>{}});
    await o.createNewCharacter({mesaId:"m",userId:"u",existingFichaId:st.playerFichaId,originalCreatedAt:row().created_at,originalUpdatedAt:row().updated_at,originalDados:original});
    await submit();
    if(insert)assert.equal(db.inserted.id,id);
    assert.equal(files.length,kind==="ok" || kind==="insert"?1:0);
    if(kind==="insert"){
      assert.equal(files[0].meta.ficha_id,id);assert.equal(st.playerFichaId,id);
    }else if(kind==="ok"){
      assert.equal(files[0].data.dinheiro,9);assert.equal(files[0].data.nota,"existente");
      assert.equal(files[0].meta.ficha_id,id);
    }else{
      assert.equal(st._ownPlayerSheetDados,null);
      assert.ok(Object.keys(c.localStorage).some(k=>k.startsWith("oeste.rascunho.")));
    }
  }
});
test("logout, troca de conta e consulta sem prova preservam marcador",async()=>{
  const c=fixture(),o=c.OS, key="oeste.plat02.pendente.u.m."+id;
  c.localStorage[key]=JSON.stringify({op:id,name:"movimentar",sheet:id});
  o.activeMesaState={};o.stash.reset();o.authSession={userId:"v"};
  let calls=0;
  c.api.rpc=async()=>{calls++;return {error:{}}};
  const run=()=>c.events.reconcile({currentTarget:{disabled:false}});
  await run();assert.equal(calls,0);assert.throws(c.assertSafe);
  o.authSession={userId:"u"};await run();assert.equal(calls,1);assert.ok(c.localStorage[key]);
  c.api.rpc=async name=>name==="plat02_estado_autor"?ok({op:id,situacao:"confirmado"}):null;
  await run();assert.ok(!c.localStorage[key]);
  assert.equal(JSON.parse(c.localStorage["oeste.plat02.arquivo.u."+id]).op,id);
  c.assertSafe();
});
test("barreira separa gravação, ausência de confirmação, perfil, cena e operação",async()=>{
  const c=fixture(),o=c.OS;o.activeMesaState={};
  const gate=deferred(), expect=code=>assert.throws(c.assertSafe,e=>e.code===code && !e.message.includes("privado"));
  const p=c.observeSave("privado",gate.promise);expect("WRITING");gate.resolve(false);await p;
  expect("SAVE_UNCONFIRMED");
  await c.observeSave("privado",true);c.assertSafe();
  o.activeMesaState.sceneVersionConflict=true;expect("SCENE_CONFLICT");o.activeMesaState={};
  c.sessionStorage.os_pending_aim_consume_privado="a";expect("OP_PENDING");
  c.sessionStorage=storage();c.dom.add("ficha");expect("PROFILE_BUSY");c.dom.delete("ficha");c.assertSafe();
});
test("duas barreiras e recibo nativo simulados, sem instalação real",async()=>{
  for(const kind of ["antes","depois","recibo","livre"]){
    const c=fixture(), messages=[], actions=[];
    c.OS.activeMesaState={};
    if(kind==="antes")c.localStorage["oeste.plat02.pendente.privado"]="x";
    const update={version:"teste",currentVersion:"base",close:async()=>{},
      download:async emit=>{emit({event:"Started"});emit({event:"Progress",data:{chunkLength:1}});emit({event:"Finished"})},
      install:async()=>actions.push("simulado")};
    c.updaterBridge=()=>({check:async()=>update,version:async()=>"base",guard:async value=>actions.push(value),
      receipt:async v=>{if(!v)return;actions.push("recibo");
        if(kind==="recibo")throw Error("segredo-privado");
        if(kind==="depois")c.OS.activeMesaState.deliveryTask=true;}});
    c.createUpdateDialog=()=>({progress(){},close(){},render(phase,u,msg){if(msg)messages.push(msg);return phase==="available"}});
    c.load("updater");await c.OS.checkForUpdates();
    assert.equal(actions.includes("simulado"),kind==="livre");assert.equal(actions.includes("recibo"),kind!=="antes");
    assert.equal(actions.at(-1),false);assert.doesNotMatch(messages.join(" "),/privado/);
    assert.match(messages.join(" "),{antes:/depósito/,depois:/entrega/,recibo:/registrar a reabertura/,livre:/instalador retornou/}[kind]);
  }
});

function withItems(c){
  Object.assign(c,{roundVolume:Number,formatVolume:String,isAnimalItem:()=>false,isHorseItem:()=>false,
    getMountSlotType:()=>null,doesItemCountAsLooseLoad:()=>true,isEnhancedScopeItem:()=>false,
    normalizeItemKey:String,normalizeStorageLocation:()=>"solto"});
  c.load("inventoryUI");
  c.OS.renderInventory=c.OS.scheduleSave=c.OS.showStorageFeedback=()=>{};
}
test("inventário real bloqueia equipamento e remoção até confirmar e aceita avulsa",async()=>{
  const c=fixture(),o=c.OS;
  withItems(c);
  o.inventoryItems=[{id:"a",name:"Colete",group:"vestuario",qty:1,equipped:false}];
  assert.equal(o.toggleEquipItem("a").ok,false);assert.equal(o.removeInventoryItem("a").ok,false);
  assert.equal(o.inventoryItems[0].equipped,false);
  assert.equal((await o.installScopeOnWeapon("a","b")).ok,false);
  await o.stash.requireMode();
  assert.equal(o.toggleEquipItem("a").ok,true);
  assert.equal(o.removeInventoryItem("a").ok,true);assert.equal(o.inventoryItems.length,0);
  o.activeMesaState={};o.authSession=null;
  assert.ok(o.addInventoryItem({nome:"Pão"},1,"comida","lista",null,"solto"));
});
test("catálogo só debita compra em regime confirmado",async()=>{
  for(const confirmed of [false,true]){
    const c=fixture(),o=c.OS;
    withItems(c);c.load("catalogModal");
    let money=20, saves=0;
    Object.assign(c.state,{activeItem:{nome:"Colete",preco:4},activeGroup:"vestuario",activeListId:"roupas"});
    Object.assign(o,{firstPurchaseDiscountUsed:true,parseItemPrice:Number,getCharacterMoney:()=>money,
      setCharacterMoney:n=>money=n,saveToStorage(){saves++;o._lastSheetSavePromise=Promise.resolve(true);return true}});
    c.api.rpc=async n=>!confirmed?missing(n):ok(n==="plat02_ler_stash"?free:{ativo:false});
    await c.addToInventory();
    assert.equal(money,confirmed?16:20);assert.equal(o.inventoryItems.length,Number(confirmed));assert.equal(saves,Number(confirmed));
  }
});
test("entrega só acusa recebimento após salvar item e ID",async()=>{
  for(const kind of ["sem-regime","recusa","ok"]){
    const c=fixture(),o=c.OS;withItems(c);c.load("mesaDeliveries");
    const calls=[];
    o.showMesaToast=()=>{};
    c.api.from=()=>({select(){return this},eq(){return this},order:async()=>ok([{id:"e",quantidade:2,item_data:{nome:"Pão",group:"comida",listId:"l"}}])});
    c.api.rpc=async n=>{
      if(n==="plat02_ler_stash")return kind==="sem-regime"?missing(n):ok(free);
      calls.push(n);return ok({});
    };
    o.saveActivePlayerMesaSheet=async()=>{
      assert.equal(o.inventoryItems[0].id,"e");assert.equal(o.inventoryItems[0].qty,2);
      assert.equal(o.receivedDeliveryIds[0],"e");calls.push("save");return kind==="ok";
    };
    await o.processMesaDeliveries();
    assert.deepEqual(calls,kind==="ok"?["save","confirmar_entrega_item"]:kind==="recusa"?["save"]:[]);
    assert.equal(o.inventoryItems.length,kind==="sem-regime"?0:1);
  }
});
test("releitura individual preserva intenção local e recusa conflito no mesmo campo",async()=>{
  for(const conflict of [false,true]){
    const c=fixture(),st=c.mesa(),o=c.OS;
    c.load("individual6B");o.rememberPlayerForm(person);
    let form={...structuredClone(person),nota:"rascunho"};
    Object.assign(o,{collectState:()=>structuredClone(form),applyState:x=>form=structuredClone(x),toCharacterFilename:String});
    const r=row();r.dados.inventoryItems=[];if(conflict)r.dados.nota="outra";
    assert.equal(o.applyOwnMesaSnapshot(r),!conflict);assert.equal(form.nota,"rascunho");
    if(conflict)assert.deepEqual(st._ownPlayerSheetDados,person);
    else{
      assert.deepEqual(form.inventoryItems,[]);
      const db=table(c,r);
      assert.equal(await o.saveActivePlayerMesaSheet(form),true);
      assert.deepEqual(db.row.dados,{...r.dados,nota:"rascunho"});
    }
  }
});
test("arquivo avulso homônimo e timer de editor anterior não são sobrescritos",async()=>{
  const c=fixture(),o=c.OS;c.load("characterManager");c.load("storage");
  const f=o.toCharacterFilename("mesa_"+id);
  const prior=o.wrapCharacterPayload(person,"Ana");
  await o.saveCharacterFile(f,prior);
  await assert.rejects(o.persistConfirmedSheet(o.activeMesaState,id,{...person,nota:"outra"}));
  assert.deepEqual(structuredClone(await o.loadCharacterFile(f)),structuredClone(prior));
  let timer, saves=0;
  c.setTimeout=fn=>{timer=fn;return 1};o.saveToStorage=()=>saves++;
  o.scheduleSave();o.activeMesaState.gmEditingSheet={mode:"custom"};timer();assert.equal(saves,0);
});
test("logout real do módulo, gravação tardia, perfil incompatível e confirmação",async()=>{
  const c=fixture(),o=c.OS;
  c.load("authUI");
  const gate=deferred(), events=[];
  Object.assign(o,{authSession:{userId:"u"},activeCharacterFilename:"a",activeMesaState:{},$:()=>null,
    saveToStorage(){o._lastSheetSavePromise=c.observeSave("a",gate.promise);return true},
    clearAuthSession(){o.authSession=null},showLoginScreen(){}});
  c.api.auth={signOut:async()=>events.push("logout")};
  const logout=o.logoutLocalSession();
  assert.throws(c.assertSafe,e=>e.code==="WRITING");assert.equal(events.length,0);
  gate.resolve(true);await logout;assert.deepEqual(events,["logout"]);c.assertSafe();
  c.localStorage["oeste.plat02.pendente.u.m."+id]="x";o.authSession={userId:"v"};
  assert.throws(c.assertSafe,e=>e.code==="STASH_PROFILE" && !e.message.includes(id));
});

test("sinal invalidado não confirma proteção ou libera edição",async()=>{
  const c=fixture(), gate=deferred();
  c.api.rpc=()=>gate.promise;
  let valid=true;
  const read=c.OS.stash.refresh(()=>valid);
  valid=false;gate.resolve(ok(free));await read;
  assert.equal(c.OS.stash.mode(),"unknown");
  c.api.rpc=async()=>ok(free);assert.equal(await c.OS.stash.requireMode(),"unprotected");
});
test("leitura atrasada ou ambígua não troca ficha e respeita edição em curso",async()=>{
  for(const kind of ["sessão","edição","ambígua","válida"]){
    const c=fixture(),st=c.mesa(),gate=deferred(),o=c.OS;
    let applied=0;
    o.applyOwnMesaSnapshot=()=>{applied++;return true};
    c.api.from=()=>({select(){return this},eq(){return this},order(){return this},limit:n=>{assert.equal(n,2);return gate.promise}});
    const read=o.loadPlayerSheetForMesa("m","u");
    if(kind==="sessão")o.authSession={userId:"u"};
    if(kind==="edição")o.saveTimer=1;
    gate.resolve(ok(kind==="ambígua"?[row(),{...row(),id:"outro"}]:[row()]));
    await read;assert.equal(applied,kind==="válida"?1:0);
    assert.equal(st.playerFichaId,id);
  }
});
test("mesma conta com nova sessão invalida a leitura em trânsito",async()=>{
  const c=fixture(),o=c.OS,gate=deferred();
  let callback;
  c.load("authSession");
  c.api.auth={onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{}}}}};
  o.showLoginScreen=()=>{};o.verifyAuthSession=async()=>false;o.isAuthenticated=()=>true;
  c.setTimeout=()=>1;
  await o.startAuthSession();c.api.rpc=()=>gate.promise;
  const read=o.stash.requireMode();callback("SIGNED_IN",{user:{id:"u"}});
  gate.resolve(ok(free));await assert.rejects(read);
  assert.equal(o.stash.mode(),"unknown");
});
test("comando 6B segue protocolo e painel recusa linha de outro titular",async()=>{
  const c=fixture(),st=c.mesa(),o=c.OS,db=table(c,row());
  st.playerSheets[0].usuario_id="outro";
  c.distributeEffective6B=()=>({});o.getCreature6BDisplayInfo=()=>({count:6});
  assert.equal(await o.updatePlayerSheetStats(id,{defesa:9}),null);
  assert.equal(db.writes.length,0);assert.deepEqual(st._ownPlayerSheetDados,person);
  st.playerSheets[0]=row();o.individual6BConnected=()=>false;
  assert.equal(await o.updatePlayerSheetStats(id,{toggleChamber:1}),null);
  assert.equal(db.writes.length,0);
  o.individual6BConnected=()=>true;
  o.commandIndividual6B=(tipo,indices,details,combat,version)=>({tipo,indices,version});
  assert.deepEqual(structuredClone(o.updatePlayerSheetStats(id,{toggleChamber:1})),{tipo:"CONSUMO",indices:[1],version:4});
  assert.equal(db.writes.length,0);
});

test("modelo sem confirmação não repete INSERT com o mesmo UUID",async()=>{
  const c=fixture(),o=c.OS;c.mesa();
  const source={mode:"custom",owner:"u"},ids=[];
  o.activeMesaState={gmEditingSheet:source};
  o.sanitizeCreature6BData=()=>({});o.loadCustomNpcs=async()=>{};
  let reads=0;
  c.api.from=()=>({upsert:async()=>ok({}),insert(payload){this.value=payload;ids.push(payload.id);return this},
    eq(){return this},is(){return this},select(){return this},async maybeSingle(){reads++;return ok(null)},
    async single(){return ok({...this.value,created_at:row().created_at,id:"diferente"})}});
  for(let i=0;i<2;i++)assert.equal(await o.saveCustomNpcToSupabase(person,null,"npc",source),null);
  assert.deepEqual(ids,[id]);assert.equal(reads,1);assert.equal(source.insertId,id);
});
test("microssegundos, UTC equivalente, origem ausente e identidade apenas como filtro",async()=>{
  const c=fixture(),st=c.mesa(),db=table(c,row());
  assert.ok(c.sameStamp(row().created_at,"2025-12-31 21:00:00.123001-03"));
  assert.ok(c.sameStamp("2026-01-01T00:00:00.1Z","2026-01-01T00:00:00.100000+0000"));
  assert.ok(!c.sameStamp(row().created_at,"2026-01-01T00:00:00.123002Z"));
  assert.ok(!c.sameStamp(null,null));
  assert.throws(()=>c.writeSheet(c.api,row(),person,{created_at:row().created_at}));
  await assert.rejects(c.latestSheet(c.api,{...row(),created_at:undefined}));
  st._playerOrigin=null;
  assert.equal(await c.OS.saveActivePlayerMesaSheet({nome:"antiga"}),false);
  assert.equal(db.writes.length,0);
});
test("mesma revisão e UUID, criação diferente no intervalo",async()=>{
  const c=fixture();c.mesa();
  const db=table(c,row());
  db.before=()=>{db.row.created_at="2026-01-01T00:00:00.123002Z"};
  assert.equal(await c.OS.saveActivePlayerMesaSheet({nome:"A"}),false);
  assert.equal(db.writes[0].filters.created_at,row().created_at);
  assert.ok(!("created_at" in db.writes[0].patch));assert.deepEqual(db.row.dados,person);
});
test("outra visita ao mesmo UUID não recebe a resposta anterior",async()=>{
  const c=fixture();c.mesa();
  const db=table(c,row()),sent=deferred(),finish=deferred();
  db.before=()=>{sent.resolve();return finish.promise};
  const old=c.OS.saveActivePlayerMesaSheet({nota:"A"});
  await sent.promise;
  const next=c.room();next._ownPlayerSheetDados.nome="B";
  finish.resolve();
  assert.equal(await old,false);assert.equal(next._ownPlayerSheetDados.nome,"B");
});
module.exports={fixture,table}
if(require.main===module)
(async()=>{
  for(const [name,run] of tests){
    try{await run();console.log("OK",name)}
    catch(e){process.exitCode=1;console.error("FALHA",name,e.message.slice(0,170),e.stack.split("\n").find(x=>x.includes("    at ")))}
  }
  if(!process.exitCode)console.log(tests.length+" verificações aprovadas");
})();
