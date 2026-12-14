// Carrega o módulo do painel a cada abertura. Apenas o armazenamento e o
// servidor simulado sobrevivem à troca de janela.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");
const code = fs.readFileSync(path.join(__dirname,"../dist/js/mesaXerife6B.js"),"utf8").replace(/^import .*;\r?\n/,"");
const room = randomUUID(), sheriff = randomUUID(), player = randomUUID();
const durable = Object.create(null);
const storage = Object.defineProperties(durable,{
  setItem:{value(k,v){this[k]=String(v);}}, getItem:{value(k){return this[k]??null;}},
  removeItem:{value(k){delete this[k];}}
});
const receipts = new Map(), requests = [];
let writes=0, loseRead=true;
function node(tag) {
  return {tag,dataset:{},children:[],append(...kids){this.children.push(...kids);},
    replaceChildren(...kids){this.children=kids;},setAttribute(){},addEventListener(){},remove(){}};
}
function button(root,pattern) {
  if (root.tag==="button" && pattern.test(root.textContent)) return root;
  for (const n of root.children) {const b=button(n,pattern); if(b)return b;}
}
const original={dados:[6],resultados:[],usados:[],versao:0};
const committed={...original,resultados:[5],versao:1};
async function open(user,isMestre,roomId=room) {
  const host=node("div");
  const OS={activeMesaState:{mesaId:roomId,currentUserId:user,isMestre},
    getSupabaseClient:()=>({rpc:async(name,args)=>{
      requests.push({name,args,user});
      if (name==="presenca_6b_xerife") return {};
      if(name==="ler_6b_xerife")return {data:args.p_tipo==="secreto" && writes ? committed : original};
      if(name==="rolar_6b_xerife") {
        assert.equal(user,sheriff);assert.ok(Object.keys(storage).some(k=>k.endsWith(args.p_op)));
        receipts.set(args.p_op,committed); writes++; throw Error("Resposta perdida após commit");
      }
      if(name==="reconciliar_6b_xerife") {
        assert.ok(receipts.has(args.p_op));
        if(loseRead){loseRead=false;throw Error("Segunda perda");}
        return {data:{operacao:args.p_op,confirmado:true,resultado:receipts.get(args.p_op)}};
      }
      if(name==="historico_6b_xerife")return {data:[...receipts.keys()].map(op=>({op,acao:"rolar",versao:1}))};
      throw Error(name);
    }})};
  vm.runInNewContext(code,{OS,localStorage:storage,document:{createElement:node,getElementById:()=>host},
    crypto:{randomUUID},setInterval(){},clearInterval(){}});
  await OS.initXerife6B();
  return {OS,host};
}
async function verificarReinscricao() {
  const mesa=fs.readFileSync(path.join(__dirname,"../dist/js/mesaScreen.js"),"utf8");
  const trecho=(inicio,fim)=>{const a=mesa.indexOf(inicio),b=mesa.indexOf(fim,a+1);assert.ok(a>=0 && b>a);return mesa.slice(a,b);};
  const timers=new Map(), channels=[], status=[];let next=0, reads=0, resolveRead, master=sheriff;
  const later=(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;};
  const client={removeChannel:async()=>{},from(name){
    assert.equal(name,"fichas");
    return {select(){return this;},eq(){return this;},order(){return this;},limit(){return this;},
      async maybeSingle(){return {data:null,error:null};}};
  },async rpc(name,args){
    assert.equal(name,"ler_municao_sobrenatural");
    assert.equal(args.p_mesa,room);
    return {data:[],error:null};
  },channel(topic){
    const handlers=[];const ch={topic,handlers,on(type,filter,cb){handlers.push({type,filter,cb});return ch;},
      subscribe(cb){ch.status=cb;return ch;}};
    channels.push(ch);return ch;
  }};
  const OS={activeMesaState:{mesaId:room,currentUserId:player,isMestre:false},getSupabaseClient:()=>client,
    setMesaRealtimeStatusUi:v=>status.push(v),loadMesaFeedEvents:async()=>{},
    $:()=>null,showHomeScreen:()=>{},
    readAccessibleMesa:async()=>{reads++;if(resolveRead===null)await new Promise(r=>{resolveRead=r;});return {data:{mestre_id:master}};}};
  const flush=()=>new Promise(setImmediate);
  vm.runInNewContext(trecho("var mesaRealtimeGeneration","// Compatibilidade")+trecho("OS.teardownMesaRealtimeChannel =","OS.handleRealtimeTokenChange ="),
    {OS,setTimeout:later,clearTimeout:id=>timers.delete(id),setInterval:later,clearInterval:id=>timers.delete(id),console});
  OS.subscribeMesaRealtimeChannel(room);await flush();
  channels[0].status("CHANNEL_ERROR");channels[0].status("CLOSED");
  const retries=[...timers.values()].filter(t=>t.ms===800);assert.equal(retries.length,1);
  await flush();const probes=reads;
  retries[0].fn();await flush();assert.equal(channels.length,2);
  channels[0].status("SUBSCRIBED");assert.equal(reads,probes);
  const current=channels[1];current.status("SUBSCRIBED");await flush();assert.notEqual(status.at(-1),"live");
  current.handlers.find(h=>h.type==="system").cb({extension:"postgres_changes",status:"ok"});await flush();
  assert.equal(status.at(-1),"live");
  assert.ok(current.handlers.filter(h=>h.type==="postgres_changes").every(h=>["mesa_mapa_sinais","mesa_combate_sinais"].includes(h.filter.table)));
  const signal=current.handlers.find(h=>h.filter.table==="mesa_combate_sinais").cb;
  resolveRead=null;const before=reads;signal();signal();signal();await flush();assert.equal(reads,before+1);
  resolveRead();await flush();assert.equal(reads,before+2);
  resolveRead=null;signal();await flush();const old=status.length;
  OS.activeMesaState.currentUserId=randomUUID();OS.activeMesaState.mesaId=randomUUID();resolveRead();await flush();
  current.status("TIMED_OUT");assert.equal(status.length,old);
  await OS.teardownMesaRealtimeChannel();
  Object.assign(OS.activeMesaState,{mesaId:room,currentUserId:sheriff,isMestre:true,
    sceneCreatures:[{instanceId:"privada"}],feedEvents:[{texto:"privado"}]});
  master=player;
  const demoted=OS.subscribeMesaRealtimeChannel(room);await flush();
  demoted.status("SUBSCRIBED");await flush();
  assert.equal(OS.activeMesaState.mesaId,null);assert.equal(OS.activeMesaChannel,null);
  assert.equal(OS.activeMesaState.sceneCreatures.length,0);assert.equal(OS.activeMesaState.feedEvents.length,0);
  const after=reads;demoted.handlers.find(h=>h.filter.table==="mesa_combate_sinais").cb();await flush();
  assert.equal(reads,after);
}
(async()=>{
  await verificarReinscricao();
  const source=fs.readFileSync(path.join(__dirname,"../dist/js/rules/volumeRules.js"),"utf8");
  const {transferItemStack}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
  const weapon={id:"entrega-a",name:"Escopeta",qty:1,group:"armas",storageLocation:"solto",equipped:true,
    upgraded:true,originalAttrs:{tambor:2},attrs:{tambor:3},ammoCurrent:1,ammoMax:3};
  const copy={...weapon,id:"entrega-b",storageLocation:"mochila",equipped:false,ammoCurrent:3};
  const items=[weapon,copy];
  const moved=transferItemStack(items,weapon.id,"mochila",1,()=>assert.fail("Movimento criou identidade"),true);
  assert.equal(moved.ok,true);
  assert.deepEqual(items,[{...copy,id:"entrega-a",ammoCurrent:1},copy]);
  const stack=[{...weapon,qty:2}];
  assert.equal(transferItemStack(stack,weapon.id,"solto",1,null,true).ok,false);
  assert.equal(stack[0].qty,2);
  let app=await open(sheriff,true);
  assert.equal(await app.OS.rollXerife6B("secreto"),false);
  const [key]=Object.keys(storage);assert.equal(storage[key],"1");
  const op=requests.find(r=>r.name==="rolar_6b_xerife").args.p_op;
  assert.ok(key.endsWith(op));
  app=await open(player,false);
  assert.equal(button(app.host,/Reconciliar|Consultar operações/),undefined);
  assert.ok(requests.filter(r=>r.user===player).every(r=>r.args.p_tipo!=="secreto"));
  app=await open(sheriff,true,randomUUID());
  assert.equal(button(app.host,/Reconciliar pedido/),undefined);
  app=await open(sheriff,true);
  await button(app.host,/Reconciliar pedido/).onclick();
  assert.equal(storage[key],"1");assert.equal(writes,1);
  app=await open(sheriff,true);
  await button(app.host,/Reconciliar pedido/).onclick();
  assert.equal(storage.getItem(key),null);
  assert.deepEqual(requests.filter(r=>r.name==="reconciliar_6b_xerife").map(r=>r.args.p_op),[op,op]);
  // Sem marcador, duas entradas no histórico não selecionam uma operação.
  receipts.set(randomUUID(),committed);
  app=await open(sheriff,true);
  const secretPanel=app.host.children[0].children[1];
  await button(secretPanel,/Consultar operações/).onclick();
  assert.equal(Object.keys(storage).length,0);assert.equal(writes,1);
  assert.equal(requests.at(-1).name,"historico_6b_xerife");
  console.log("Recuperação por UUID, segunda perda, histórico e isolamento verificados.");
})().catch(err=>{console.error(err);process.exitCode=1;});
