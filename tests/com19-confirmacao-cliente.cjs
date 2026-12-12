// Transporte e DOM em memória. O teste aciona os botões usados na mesa.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { randomUUID } = require("node:crypto");
class Element {
  children = []; open = false;
  append(el) { this.children.push(el); }
  replaceChildren() { this.children = []; }
  setAttribute(k,v) { this[k] = v; }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
}
const nodes = new Map();
const document = { createElement: () => new Element(), getElementById(id) {
  if (!nodes.has(id)) nodes.set(id,new Element());
  return nodes.get(id);
}};
const localStorage = {};
for (const [name, fn] of Object.entries({ getItem:k=>localStorage[k], setItem:(k,v)=>localStorage[k]=v, removeItem:k=>delete localStorage[k] }))
  Object.defineProperty(localStorage,name,{value:fn});
const [room,user,one,two] = Array.from({length:4},()=>randomUUID());
const OS = { activeMesaState:{mesaId:room,currentUserId:user,isMestre:false} };
const script = vm.createContext({OS,document,crypto:{randomUUID},localStorage});
for (const file of ["rules/vitalityRules.js","attackConsequence.js"]) {
  const src = fs.readFileSync(path.join(__dirname,"../dist/js",file),"utf8");
  vm.runInContext(src.replace(/^import .*;\r?$/gm,"").replace(/^export /gm,""),script);
}
const pending = id => ({resolucao:id,recebido:true,classificacao:"acerto",estado:"pendente",momento:"2026-12-06T00:00:00Z",
  vitalidade:{total:6,origem:"ficha",versao:2,feridas:[2]}});
let rows = [pending(one),pending(two)], calls = [], fail = "before", delay;
OS.getSupabaseClient = () => ({ async rpc(name,cmd) {
  if (name==="listar_consequencias_ataque") {
    const snapshot = structuredClone(rows);
    if (delay) { const wait = delay; delay = null; await wait; }
    return {data:{ativo:true,itens:snapshot}};
  }
  assert.equal(name,"confirmar_consequencia_ataque"); assert.equal(Object.keys(localStorage).length,1);
  calls.push(structuredClone(cmd));
  if (fail==="before") throw Error("sem envio");
  rows = rows.map(r => r.resolucao!==cmd.p_resolucao ? r : { ...r,estado:"confirmada",confirmacao:cmd.p_confirmacao,vitalidade:null });
  if (fail==="after") throw Error("resposta perdida");
  return {data:{confirmacao:cmd.p_confirmacao,resolucao:cmd.p_resolucao}};
}});
const dialog = document.getElementById("mesa-wound-dialog"), list = document.getElementById("mesa-wound-list");
function find(parent,label) {
  for (const e of parent.children) {
    if (e.textContent?.startsWith(label)) return e;
    const child=find(e,label); if (child) return child;
  }
}
async function test() {
  const api = OS.attackConsequences;
  await api.refresh(room);
  const open = () => find(document.getElementById("mesa-attack-consequences"),"Ferimentos").onclick();
  open(); await api.refresh(room);
  assert.equal(find(list,"#3 ferida").disabled,true);
  find(list,"#1 intacta").onclick(); dialog.close(); open(); await api.refresh(room);
  assert.equal(find(list,"Confirmar ferimento").disabled,true); assert.equal(calls.length,0);
  find(list,"#1 intacta").onclick();
  rows[0].vitalidade.versao++; await api.refresh(room);
  assert.equal(find(list,"Confirmar ferimento").disabled,true);
  find(list,"#1 intacta").onclick(); await find(list,"Confirmar ferimento").onclick();
  assert.equal(calls.length,1); assert.equal(Object.keys(localStorage).length,1);
  api.offline(); assert.equal(api.find(one),undefined);
  api.reset(); await api.refresh(room); open(); await api.refresh(room);
  fail="after"; await find(list,"Reconciliar pedido").onclick();
  assert.deepEqual(calls[0],calls[1]); assert.equal(Object.keys(localStorage).length,0);
  assert.equal(api.find(one).estado,"confirmada"); assert.equal(api.find(two).estado,"pendente");
  let release; delay=new Promise(resolve=>release=resolve);
  const old = api.refresh(room);
  rows = []; await api.refresh(room); release(); await old;
  assert.equal(api.find(two),undefined);
  const next=pending(randomUUID()), first=pending(one);
  const pages=[];
  OS.getSupabaseClient=()=>({async rpc(name,args){
    if(name==="historico_ataques")return {data:{itens:[]}};
    assert.equal(name,"listar_consequencias_ataque");pages.push(args.p_desempate);
    return {data:{ativo:true,com20:true,aConfirmar:26,mais:!args.p_desempate,itens:[args.p_desempate?next:first]}};
  }});
  await api.refresh(room);
  assert.ok(find(document.getElementById("mesa-attack-consequences"),"Ferimentos a confirmar (26)"));
  if (!dialog.open) {open();await api.refresh(room);}
  find(list,"Próxima página").onclick();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pages.at(-1),one);assert.equal(api.find(next.resolucao).estado,"pendente");
  find(list,"Página anterior").onclick();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(pages.at(-1),null);assert.equal(api.find(one).estado,"pendente");
  OS.activeMesaState.mesaId="outra"; assert.equal(api.find(one),false);
}
test().catch(e => { console.error(e); process.exitCode=1; });
