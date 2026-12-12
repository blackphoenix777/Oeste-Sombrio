// Exercita o painel por seus controles com DOM e transporte em memória.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {randomUUID}=require("node:crypto");
class Node {
  children=[];open=false;value="";textContent="";
  append(el){this.children.push(el);}
  replaceChildren(){this.children=[];}
  close(){this.open=false;this.onclose?.();}
  showModal(){this.open=true;}
}
const nodes=new Map(),document={createElement:()=>new Node(),getElementById(id){if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id);}};
const storage={};
for(const [k,fn] of Object.entries({setItem:(k,v)=>storage[k]=v,getItem:k=>storage[k],removeItem:k=>delete storage[k]}))Object.defineProperty(storage,k,{value:fn});
const room=randomUUID(),target=randomUUID(),user=randomUUID(),row={resolucao:target,revisao:0,vigente:"pendente",estado:"pendente",rodada:1,classificacao:"acerto_critico"};
const legacyKey="oeste.intervencao."+room+"."+randomUUID()+".true."+randomUUID();
storage.setItem(legacyKey,JSON.stringify({args:{p_motivo:"Texto privado legado"}}));
let sent=[],lost=true,rev=0,gm=true;
const OS={activeMesaState:{mesaId:room,currentUserId:user,isMestre:true},attackConsequences:{refresh(){}},getSupabaseClient:()=>({async rpc(name,args){
  if(name==="reacoes_pagas_ataque") return {data:[]};
  if(name==="historico_ataques")return {data:{itens:[{...row,revisao:rev}],mais:false}};
  if(name==="ler_resolucao_ataque")return {data:{resultado:{classificacao:"acerto_critico",total:22,pericia:{faces:[6,3]}}}};
  if(name==="historico_intervencoes"){assert.ok(gm);return {data:[]};}
  if(name==="reconciliar_pedido_painel"){
    assert.ok(gm);assert.deepEqual(structuredClone(args),{p_mesa:room,p_op:sent[0].p_op});return {data:{operacao:args.p_op,confirmado:true}};
  }
  assert.equal(name,"intervir_ataque");assert.ok(gm);sent.push(structuredClone(args));
  assert.ok(Object.values(storage).every(value=>value==="1"));
  if(lost){lost=false;rev++;throw Error("resposta perdida");}
  return {data:{operacao:args.p_op}};
}})};
const sandbox=vm.createContext({OS,document,localStorage:storage,crypto:{randomUUID}});
const src=fs.readFileSync(path.join(__dirname,"../dist/js/attackReview.js"),"utf8").replace(/^import .*;\r?$/gm,"");
vm.runInContext(src,sandbox);
const api=OS.attackReview, list=document.getElementById("mesa-review-list");
function find(root,pred){if(pred(root))return root;for(const ch of root.children){const v=find(ch,pred);if(v)return v;}}
const byText=(root,label)=>find(root,x=>x.textContent===label);
const input=label=>find(list,x=>x.textContent.startsWith(label)).children[0];
const flush=()=>new Promise(r=>setImmediate(r));
async function test(){
  assert.equal(storage.getItem(legacyKey),"1");
  await api.sync(room,gm);api.open();await flush();await byText(list,"Consultar ataque").onclick();
  input("Intervenção").value="cancelar";input("Justificativa privada").value="    ";
  const form=find(list,x=>!!x.onsubmit);form.onsubmit({preventDefault(){}});await flush();assert.equal(sent.length,0);
  input("Justificativa privada").value="Ocorrência reservada";input("Aviso aos participantes").value="Aplicação cancelada";
  form.onsubmit({preventDefault(){}});await flush();assert.equal(sent.length,1);
  assert.ok(!JSON.stringify(storage).includes("Ocorrência reservada"));
  api.reset();gm=false;OS.activeMesaState.currentUserId=randomUUID();OS.activeMesaState.isMestre=false;
  await api.sync(room,false);api.open();await flush();assert.equal(byText(list,"Reconciliar pedido"),undefined);
  assert.ok(Object.values(storage).every(value=>value==="1"));
  gm=true;OS.activeMesaState.currentUserId=user;OS.activeMesaState.isMestre=true;
  api.reset();await api.sync(room,gm);api.open();await flush();await byText(list,"Reconciliar pedido").onclick();await flush();
  assert.equal(sent.length,1);assert.deepEqual(Object.keys(storage),[legacyKey]);
  gm=false;OS.activeMesaState.isMestre=false;await api.sync(room,gm);api.open();await flush();
  await byText(list,"Consultar ataque").onclick();
  assert.equal(find(list,x=>!!x.onsubmit),undefined);assert.equal(byText(list,"Ocorrência reservada"),undefined);
}
test().catch(e=>{console.error(e);process.exitCode=1;});
