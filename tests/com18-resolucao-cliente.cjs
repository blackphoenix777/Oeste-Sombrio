const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {randomUUID}=require("node:crypto");

// Mesma interface RPC e mesmo armazenamento local da aplicação, com transporte em memória.
const storage={};
Object.defineProperties(storage,{
  getItem:{value:k=>storage[k] ?? null},setItem:{value:(k,v)=>{storage[k]=String(v);}},
  removeItem:{value:k=>{delete storage[k];}}
});
const room=randomUUID();
const OS={activeMesaState:{mesaId:room,currentUserId:randomUUID(),isMestre:false}};
const requests=[], records=new Map();
let lose=true, received=false, readPending=false;
const client={async rpc(name,cmd) {
  requests.push([name,structuredClone(cmd)]);
  if (name==="ler_resolucao_ataque") {
    return {data:{ativo:true,resultado:records.get(cmd.p_op) || null}};
  }
  assert.equal(name,"resolver_ataque");
  assert.equal(received,false,"um comando novo exige reconciliação");
  received=true;
  assert.equal(Object.keys(storage).length,1,"pedido salvo antes do despacho");
  if (!readPending) records.set(cmd.p_op,{operacao:cmd.p_op,confirmadoEm:"2026-12-06T00:00:00Z"});
  if (lose) throw Error("transporte interrompido");
  return {data:{operacao:cmd.p_op,recuperado:false}};
}};
OS.getSupabaseClient=()=>client;
const sandbox={OS,crypto:{randomUUID},document:{getElementById:()=>null},window:{confirm:()=>false},localStorage:storage};
const source=fs.readFileSync(path.join(__dirname,"../dist/js/attackResolution.js"),"utf8");
vm.runInNewContext(source.replace(/^import .*;\r?\n/m,"").replace(/^export /gm,""),sandbox);
const p={valid:true,turn:"a",attacker:{type:"player",entityId:"f",tokenId:"a",x:2,y:2},target:{type:"creature",entityId:"i",tokenId:"b",x:3,y:2},
  mode:{kind:"desarmado",weaponId:"__unarmed__",slot:"corpo_a_corpo"},indices:[1],aim:{status:"idle"},pool:"ficha",
  mesaId:room,mapId:"mapa",combatId:"combate",round:1,versions:{pool:0,combat:1,action:1}};
async function test() {
  const api=OS.attackResolution;
  await api.refresh(room);
  for (const change of [{opportunityId:"opp",mode:{...p.mode,slot:"arma_longa"}},{turn:"b"},{pool:"instancia"},{pool:"aberto"},{valid:false},
    {attacker:{...p.attacker,type:"creature"}},{target:{...p.target,type:"player"}},{indices:[]}]) {
    assert.equal(api.supports({...p,...change}),false);
  }
  const npc={...p,versions:{...p.versions,scene:1},turn:"b",attacker:p.target,target:p.attacker,pool:"aberto",indices:[],
    mode:{kind:"fixo",slot:"corpo_a_corpo",weaponId:"natural-0",weaponDie:"2d4 + 2"}};
  for (const pool of ["aberto","instancia"]) {
    const cmd=sandbox.resolutionRequest({...npc,pool,indices:pool==="aberto"?[]:[6]});
    assert.equal(cmd.fonte,pool); assert.equal(cmd.ficha,"f"); assert.equal(cmd.instancia,"i");
    assert.equal(cmd.atacante,"b"); assert.equal(cmd.alvo,"a");
  }
  assert.equal(api.supports({...npc,pool:"secreto"}),false);
  assert.equal(api.supports({...npc,pool:"instancia"}),false);
  assert.equal(api.supports({...npc,mode:{...npc.mode,weaponDie:"2d4 + efeito em área"}}),false);
  assert.equal(sandbox.resolutionRequest({...npc,turn:"a",opportunityId:"autorizada"}).oportunidade,"autorizada");
  assert.equal(sandbox.resolutionRequest({...npc,reservationId:"reserva"}).reserva,"reserva");
  const before=JSON.stringify(p), reads=requests.length;
  assert.equal(api.supports(p),true);
  assert.equal(JSON.stringify(p),before); assert.equal(requests.length,reads);
  const sight={...p,aim:{status:"active",compatible:true},mode:{kind:"arma",weaponKind:"short_firearm",slot:"arma_curta",weaponId:"pistola",weaponDie:"d6",ammo:2}};
  assert.equal(await api.submit(sight),false); assert.equal(requests.length,reads);
  assert.equal(await api.submit(p),false); assert.equal(Object.keys(storage).length,1);
  assert.equal(await api.submit(p),false);
  await api.refresh(room); assert.equal(Object.keys(storage).length,0);
  assert.equal(requests.filter(r=>r[0]==="resolver_ataque").length,1);
  // Perda antes de chegar ao banco. A releitura vazia só permite retransmitir o UUID original.
  received=false; readPending=true;
  assert.equal(await api.submit(p),false);
  const saved=JSON.parse(storage[Object.keys(storage)[0]]);
  assert.deepEqual(Object.keys(saved.p_pedido).sort(),["alvo","arma","atacante","combate","ficha","indices","instancia","linhaDeVisao","mapa",
    "modalidade","posicoes","rodada","versao6B","versaoAcao","versaoCombate"].sort());
  readPending=false; received=false; lose=false;
  assert.equal(await api.submit(null),true);
  const command=requests.filter(r=>r[0]==="resolver_ataque").at(-1);
  assert.deepEqual(command[1],saved); assert.equal(Object.keys(storage).length,0);
  assert.equal(JSON.stringify(p),before);
  const lines=[];
  sandbox.document={getElementById:()=>({replaceChildren(){lines.length=0;},append(el){lines.push(el.textContent);}}),
    createElement:()=>({textContent:""})};
  records.set(undefined,{perspectiva:"defensor",operacao:randomUUID(),confirmadoEm:"2026-12-07T00:00:00Z",
    rodada:2,classificacao:"acerto",consequencia:"pendente"});
  await api.refresh(room);
  assert.ok(lines.some(s=>s==="Ataque recebido · Acerto"));
  assert.ok(lines.some(s=>s.includes("Aguardando a confirmação do ferimento pelo defensor")));
  assert.ok(!lines.some(s=>/6B|Perícia|Defesa|Total|undefined/.test(s)));
  OS.activeMesaState.mesaId="outra"; assert.equal(api.enabled(),false);
}
test().catch(e=>{console.error(e);process.exitCode=1;});

