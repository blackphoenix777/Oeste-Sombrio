import { handingOff } from "./updateSafety.js";
import { OS } from "./app.js";
import { rpc, version, movement, access, personal, receipt, stale, unknown, revoked, offline, message } from "./stashRpc.js";
import { panel } from "./stashPanel.js";

// A visita e o ator fazem parte da identidade. Nunca compartilhar modelos de
// leitura entre fichas, mesmo quando o objeto activeMesaState é reutilizado.
let active, epoch=0;
const prefix="oeste.plat02.pendente.";
const terms=new Map();
const fields=new Map();
function guardInputs(mode) {
  for(const [input,previous] of fields)input.readOnly=previous;
  fields.clear();
  for(const id of mode==="traditional"?["dinheiro","downtime-days","downtime-weeks"]:mode==="com18"?["dinheiro"]:[]){
    const input=document.getElementById(id);
    if(input){fields.set(input,input.readOnly);input.readOnly=true;}
  }
}
function gmSheet(st,user){
  const rows=(st.playerSheets || []).filter(r=>r.usuario_id===user && r.dados?.tipo_ficha==="jogador");
  return rows.length===1 ? rows[0].id : null;
}
const current=c=>!!c && c===active && c.epoch===epoch && c.visit===OS.mesaSessionKey?.() &&
  c.session===OS.authSession && c.room===c.st.mesaId && c.user===c.st.currentUserId &&
  OS.activeMesaState===c.st && c.user===OS.authSession?.userId && OS.isAuthenticated?.() &&
  c.owner===(c.st.playerFichaId || null) && c.gm===!!c.st.isMestre &&
  (!c.gm || c.sheet===gmSheet(c.st,c.user));
function reset(reason="") {
  ++epoch;
  active=null;
  terms.clear();
  guardInputs();
  panel.clear(reason);
}
function context() {
  if(current(active))return active;
  reset();
  const st=OS.activeMesaState, visit=OS.mesaSessionKey?.();
  if(!OS.isAuthenticated?.() || !visit || !st?.mesaId || !st.currentUserId || st.currentUserId!==OS.authSession?.userId)
    throw Error(revoked);
  const user=st.currentUserId, room=st.mesaId, owner=st.playerFichaId||null;
  const c={st,visit,user,room,owner,epoch,session:OS.authSession,gm:!!st.isMestre,
    sheet:st.isMestre?gmSheet(st,user):owner,mode:"unknown",notice:"",
    key:prefix+user+"."+room+".", known:"oeste.plat02.protegido."+user+"."+room,
    check(){if(!current(c))throw Error("O contexto da operação mudou.");}};
  active=c;
  return c;
}
function refs(c) {
  return Object.keys(localStorage).filter(k=>k.startsWith(c.key)).map(k=>{
    const r=JSON.parse(localStorage.getItem(k));
    if(!r?.op || c.key+r.op!==k || !["pessoal","movimentar","acesso"].includes(r.name))
      throw Error("Referência local inválida. Preserve o registro para conciliação.");
    return r;
  });
}
function tracking(c) {
  const key="oeste.plat02.solicitacoes."+c.user+"."+c.room;
  return {key,list:JSON.parse(localStorage.getItem(key)||"[]")};
}
function track(c,ref,result) {
  const {key,list}=tracking(c);
  if(ref.action==="disparar" && result.ataque===ref.op){
    // A consulta do último disparo nunca executa a rolagem local.
    const others=list.filter(r=>r.action!=="disparar" || r.sheet!==ref.sheet);
    localStorage.setItem(key,JSON.stringify([...others,ref]));
    return;
  }
  if(result.situacao==="pendente" && !list.some(r=>r.op===ref.op))
    localStorage.setItem(key,JSON.stringify([...list,ref]));
  if(result.situacao==="resolvido")
    localStorage.setItem(key,JSON.stringify(list.filter(r=>r.op!==ref.op)));
}
function show(c) {
  if(current(c))panel.render(c,refs(c),actions,tracking(c).list.filter(r=>r.sheet===c.sheet));
}
function fail(c,error) {
  if(!current(c))return;
  c.data=null;
  c.history=null;
  c.notice=message(error);
  if(error.code==="42501" || error.message===revoked) {
    reset(revoked);
    OS.showMesaToast?.(revoked,true);
  }else {
    show(c);
    OS.showMesaToast?.(c.notice,true);
  }
}
function confirmMode(c,mode) {
  if(mode==="unprotected" && localStorage.getItem(c.known))throw Error("Proteção anterior detectada. Confirme o regime da mesa.");
  if(mode==="traditional" || mode==="com18")localStorage.setItem(c.known,"1");
  const firstTraditional=mode==="traditional" && c.mode!==mode;
  c.mode=mode;
  if(firstTraditional && !c.gm)OS.renderInventory?.();
  if(!c.gm)guardInputs(mode);
}
function invalidateMode(c) {
  if(!current(c))return;
  c.mode="unknown";
  c.data=null;
  if(!c.gm)guardInputs("traditional");
}
async function discover(c,valid=()=>true) {
  c.check();
  if(c.discovery)return c.discovery;
  c.discovery=readMode(c,valid).catch(e=>{
    invalidateMode(c);
    throw e;
  }).finally(()=>{c.discovery=null;});
  return c.discovery;
}
async function readMode(c,valid) {
  const sheet=c.sheet;
  const state=await rpc(c,"ler_stash",{p_ficha:sheet});
  c.check();
  if(!navigator.onLine)throw Error(offline);
  if(sheet!==c.sheet || state.xerife!==c.gm)throw Error(revoked);
  // B-integracao retorna exatamente três formas. Uma leitura de mesas nunca
  // atesta ausência de provisão, inclusive quando faltam ambas as RPCs.
  const keys=["habilitado","protegido","xerife"];
  const invalid=()=>{throw Error("Regime não confirmado. Atualize o depósito.");};
  if(typeof state.habilitado!=="boolean" || typeof state.protegido!=="boolean")invalid();
  if(state.protegido){
    keys.push("tradicional","combate");
    if(typeof state.tradicional!=="boolean" || typeof state.combate!=="boolean")invalid();
  }
  if(state.habilitado){
    keys.push("liberado","acessoEfetivo","versaoAcesso","revisaoEstoque","estoque","pessoais","fichaAtualizada");
    if(!state.protegido || typeof state.liberado!=="boolean" ||
       state.acessoEfetivo!==(state.liberado && !state.combate) || !Array.isArray(state.estoque) ||
       (sheet ? !Array.isArray(state.pessoais) || typeof state.fichaAtualizada!=="string" || !state.fichaAtualizada
              : state.pessoais!==null || state.fichaAtualizada!==null))invalid();
    if(!["number","string"].includes(typeof state.versaoAcesso) ||
       !["number","string"].includes(typeof state.revisaoEstoque))invalid();
    version(state.versaoAcesso);
    if(state.revisaoEstoque!==0 && state.revisaoEstoque!=="0")version(state.revisaoEstoque);
  }
  if(Object.keys(state).some(key=>!keys.includes(key)))invalid();
  if(!valid())throw Error(stale);
  confirmMode(c,!state.protegido?"unprotected":state.tradicional?"traditional":"com18");
  return state;
}
async function inventory(c,id) {
  const inv=await rpc(c,"inventario",{p_ficha:id});
  if(!inv.protegido || inv.tradicional!==(c.mode==="traditional") || !inv.atualizada)throw Error(stale);
  return inv;
}
async function sheetRow(c,id) {
  const r=await OS.getSupabaseClient().from("fichas").select("id,usuario_id,mesa_id,dados,nome_personagem,updated_at")
    .eq("mesa_id",c.room).eq("id",id).eq("usuario_id",c.user).maybeSingle();
  c.check();
  if(r.error)throw r.error;
  if(!r.data)throw Error(revoked);
  return r.data;
}
function sameTime(a,b) {
  // PostgREST usa espaço ou T e +00 ou +00:00. Nenhuma conversão por Date.
  const stamp=x=>String(x).replace(" ","T").replace(/(?:Z|\+00(?::?00)?)$/,"").replace(/(\.\d+?)0+$/,"$1");
  return !!a && !!b && stamp(a)===stamp(b);
}
async function load(c,apply,valid=()=>true) {
  c.check();
  const state=await discover(c,valid);
  const data={state,requests:[],items:[],sent:[]};
  if(!state.protegido)return data;
  if(c.sheet) {
    const own=await inventory(c,c.sheet);
    const seq=c.st._inventoryRead;
    const row=await sheetRow(c,c.sheet);
    if(!sameTime(row.updated_at,own.atualizada) ||
       (state.habilitado && !sameTime(state.fichaAtualizada,own.atualizada)))throw Error(stale);
    data.own=own;
    data.items=own.itens.map(item=>({...item,projection:row.dados.inventoryItems?.find(i=>i.id===item.id)}));
    if(apply && !c.gm) {
      if(!valid() || seq!==c.st._inventoryRead || !OS.applyStashSnapshot?.(row))
        throw Error("Operação registrada. Salve o rascunho e atualize a ficha para conciliar.");
    }
    collect(data,row,own);
  }
  if(panel.opened() && c.gm) {
    for(const row of c.st.playerSheets||[]) {
      if(row.id===c.sheet || row.dados?.tipo_ficha!=="jogador")continue;
      collect(data,row,await inventory(c,row.id));
    }
    if(c.history) c.history=await history(c,c.cursor);
  }
  return data;
}
function collect(data,row,inv) {
  const meta={owner:row.usuario_id,person:row.nome_personagem||row.id,sheet:row.id,stamp:inv.atualizada};
  if(inv.recarga)data.requests.push({...meta,...inv.recarga,tipo:"recarga",contexto:inv.contexto});
  for(const request of inv.pendentes)data.requests.push({...meta,...request});
  for(const sent of inv.ofertasEmitidas||[])data.sent.push({...meta,...sent});
}
async function history(c,cursor) {
  return rpc(c,"historico",{p_limite:20,p_antes:cursor?.instante??null,p_antes_op:cursor?.op??null});
}
function refresh(valid=()=>true,force=false) {
  let c;
  try {c=context();}catch{return;}
  if(!valid())return;
  if(c.busy){c.dirty=true;return;}
  if(!navigator.onLine && !force)return;
  if(c.loading){c.dirty=true;return c.loading;}
  c.loading=(async()=>{
    try {
      const pending=refs(c)[0];
      if(pending)await discover(c,valid);
      const result=pending && await receipt(c,pending);
      const data=await load(c,!!c.needsRead || !!(pending && result?.situacao!=="desconhecido"),valid);
      c.check();
      if(!valid()){invalidateMode(c);return;}
      c.data=data;
      if(result?.op===pending?.op && pending && ["confirmado","pendente","resolvido","cancelado","encerrado"].includes(result.situacao)){
        track(c,pending,result);forget(c,pending);c.notice=success(result);c.error=false;
      }
      c.needsRead=false;
      if(c.error){c.notice="";c.error=false;}
    }catch(e){if(current(c)){invalidateMode(c);if(valid()){c.error=true;fail(c,e);}}}
    finally{
      c.loading=null;
      if(current(c)){
        show(c);
        if(c.dirty){c.dirty=false;void refresh(()=>true,true);}
      }
    }
  })();
  if(!c.data)show(c);
  return c.loading;
}
function mode() {
  const st=OS.activeMesaState;
  if(!st?.mesaId)return OS.activeCharacterMesaId?"unknown":"outside";
  if(st.isMestre)return "outside";
  return navigator.onLine && current(active) && !(active.discovery && active.mode==="unprotected")
    ? active.mode : "unknown";
}
async function requireMode() {
  if(mode()==="outside")return "outside";
  const c=context();
  if(!navigator.onLine){invalidateMode(c);throw Error(offline);}
  if(c.busy)throw Error("Aguarde a operação atual.");
  if(c.loading)await c.loading;
  c.check();
  if(c.busy || c.needsRead || refs(c).length)throw Error("Concilie a operação anterior no depósito.");
  await discover(c);
  c.check();
  if(mode()==="unknown")throw Error(stale);
  return c.mode;
}
function success(r) {
  const detail=r.desfecho||r;
  const labels={confirmado:"Confirmado",pendente:"Pedido pendente",resolvido:"Pedido resolvido",cancelado:"Cancelado",encerrado:"Encerrado"};
  const extras=[detail.situacao==="cancelado"?"Cancelado":detail.resultado,detail.custo!=null?"Custo $"+detail.custo:null,
    detail.dias!=null?detail.dias+" dia(s)":null,detail.quantidade!=null?"Quantidade "+detail.quantidade:null,
    detail.semana!=null?"Semana "+detail.semana:null, detail.rendimento!=null?"Rendimento $"+detail.rendimento:null,
    detail.recarga?"Recarga "+(detail.total?detail.pagas+"/"+detail.total+" · ":"")+
      (detail.emCurso?"continue em Solicitações":detail.estadoRecarga||"concluída"):null,
    detail.ataque?"Disparo "+detail.ataque:null,detail.mira?"Mira +"+detail.mira.totalBonus:null,
    detail.saldoCarga!=null?"Carga no envio "+detail.saldoCarga:null,
    detail.saldo!=null?"Saldo $"+detail.saldo:null];
  return [labels[r.situacao],...extras].filter(Boolean).join(" · ");
}
function forget(c,ref) {
  localStorage.removeItem(c.key+ref.op);
  terms.delete(ref.op);
}
async function run(c,fn) {
  if(!current(c)||c.busy)return null;
  if(c.loading){
    c.notice="Aguarde a releitura e confirme com os dados atualizados.";
    show(c);return null;
  }
  c.busy=true;
  c.notice="";
  c.error=false;
  panel.busy(true);
  try {
    c.check();
    if(!navigator.onLine)throw Error(offline);
    return await fn();
  } catch(e) {
    fail(c,e);
    if(current(c) && (e.code==="PT409" || e.code==="55P03" || e.message===stale))c.dirty=true;
    return null;
  } finally {
    c.busy=false;
    if(current(c)) {
      panel.busy(false);
      show(c);
      if(c.dirty){c.dirty=false;void refresh(()=>true,true);}
    }
  }
}
async function finish(c,ref,result) {
  if(result?.op!==ref.op || !["confirmado","pendente","cancelado","encerrado","resolvido"].includes(result.situacao))
    throw Error(unknown);
  c.needsRead=true;
  c.data=await load(c,true);
  c.check();
  c.needsRead=false;
  track(c,ref,result);
  if(ref && localStorage.getItem(c.key+ref.op))forget(c,ref);
  c.notice=success(result);
  c.error=false;
  OS.showMesaToast?.(c.notice,false);
  return result;
}
async function send(c,command,ref) {
  if (handingOff()) throw Error("Aguarde o término da atualização.");
  c.check();
  if(!ref) {
    if(refs(c).length)throw Error(unknown);
    ref={op:crypto.randomUUID(),name:command.name,sheet:command.args.p_ficha||null,action:command.args.p_acao||command.args.p_direcao};
    // Sem dados da ficha ou termos privados persistidos. Em nova execução
    // apenas consulta/encerramento. Não é uma fila de escrita offline.
    localStorage.setItem(c.key+ref.op,JSON.stringify(ref));
    terms.set(ref.op,structuredClone(command));
  }
  let result;
  try {result=await rpc(c,command.name,{...command.args,p_op:ref.op});}
  catch(e) {
    if(!current(c))return null;
    if(!e.rejected)throw Error(unknown);
    // Um retry recusado não prova que a primeira tentativa foi rejeitada.
    if(!ref.retry)forget(c,ref);
    if(e.code==="PT409")c.needsRead=true;
    throw e;
  }
  return finish(c,ref,result);
}
async function ready(c,delivery=false) {
  if(!c.gm && !await OS.prepareStashWrite?.(delivery))throw Error("Confirme o salvamento da ficha antes de movimentar.");
  c.check();
  if(c.needsRead)throw Error("Atualize os dados antes de continuar.");
  if(Object.keys(localStorage).some(k=>k.startsWith("oeste.6b.pendente."+c.room+"."+c.user+".")))
    throw Error("Concilie o pedido pendente do 6B.");
  if(Object.keys(localStorage).some(k=>k.startsWith("oeste.equipamento."+c.room+"."+c.user+".")))
    throw Error("Concilie o pedido anterior no painel de equipamentos.");
  const state=await discover(c);
  if(!state.protegido)throw Error("O depósito não está provisionado.");
  return state;
}
function personalAction(action,args,opts={}) {
  const c=opts.context||context();
  return run(c,async()=>{
    const state=await ready(c,action==="receber");
    const sheet=opts.sheet||c.sheet;
    if(!sheet)throw Error("É necessária uma ficha vinculada.");
    const inv=await inventory(c,sheet);
    if(opts.stamp && !sameTime(inv.atualizada,opts.stamp))throw Error(stale);
    if(args.item) {
      const row=inv.itens.find(r=>r.id===args.item);
      if(!row || (args.versao!=null && version(row.versao)!==version(args.versao)))throw Error(stale);
      args={...args,versao:version(row.versao)};
    }
    if(["decidir","atestar_recarga"].includes(action) && !state.xerife)throw Error(revoked);
    if(["recarregar","disparar","continuar_recarga","atestar_recarga"].includes(action)){
      if(!inv.tradicional || !inv.contexto)throw Error(stale);
      const seen=c.st.combateAtivo;
      if(!!seen?.ativo!==!!inv.contexto.combate ||
         (seen?.ativo && (String(seen.id)!==inv.contexto.combate || String(seen.versao)!==inv.contexto.versao)))
        throw Error("Releia o combate antes de continuar.");
      if(args.contexto && JSON.stringify(inv.contexto)!==JSON.stringify(args.contexto))throw Error(stale);
      args={...args,contexto:inv.contexto};
    }
    if(action==="profissao"){
      if(!inv.tradicional || !inv.semana || state.xerife)throw Error("A atividade exige parecer de outro usuário.");
      if(!window.confirm("Solicitar a semana "+inv.semana+" de Profissão? O Xerife confirma o trabalho e o servidor calcula o pagamento."))return null;
      args={semana:version(inv.semana)};
    }
    return send(c,personal(sheet,action,inv.atualizada,args));
  });
}
function reconcile(c,ref,method="consultar") {
  return run(c,async()=>{
    await discover(c);
    const first=await receipt(c,ref);
    if(first.situacao!=="desconhecido")return finish(c,ref,first);
    if(method==="encerrar")return finish(c,ref,await receipt(c,ref,true));
    if(method==="repetir" && terms.has(ref.op)){
      await ready(c);
      return send(c,terms.get(ref.op),{...ref,retry:true});
    }
    c.notice=unknown;
    return null;
  });
}
const actions={
  refresh:()=>refresh(()=>true,true),
  access:(c,action)=>run(c,async()=>{
    const before=c.data.state;
    const state=await ready(c);
    if(!state.xerife || state.versaoAcesso!==before.versaoAcesso)throw Error(stale);
    return send(c,access(action,before));
  }),
  move:(c,direction,item,quantity)=>run(c,async()=>{
    const before=c.data.state;
    const state=await ready(c);
    if(!state.acessoEfetivo || state.versaoAcesso!==before.versaoAcesso ||
       !sameTime(state.fichaAtualizada,before.fichaAtualizada))throw Error(stale);
    return send(c,movement(c,before,direction,item,quantity));
  }),
  personal:(c,action,args,sheet,stamp)=>personalAction(action,args,{context:c,sheet,stamp}),
  history:(c,cursor)=>run(c,async()=>{
    if(!(await discover(c)).xerife)throw Error(revoked);
    c.history=await history(c,cursor);
    c.cursor=cursor;
  }),
  reconcile,
  canRetry:op=>terms.has(op),
  consult:(c,r)=>reconcile(c,{name:"pessoal",op:r.op,sheet:r.sheet})
};
function open() {
  try{
    const c=context();
    if(c.busy)return;
    c.data=null;
    c.history=null;
    panel.open();
    show(c);
    actions.refresh();
  }catch(e){OS.showMesaToast?.(message(e),true);}
}
function suspend() {
  reset(offline);
}
OS.stash={
  reset,refresh,mode,requireMode,open,personal:personalAction,
  busy:()=>!!active?.busy,
  pending:()=>!!active?.busy || !!(current(active) && (active.needsRead || refs(active).length)),
  guarded:()=>["traditional","com18"].includes(mode()),
  protectedField:key=>["inventoryItems","inventario","equipamentos","receivedDeliveryIds","firstPurchaseDiscountUsed",
    "dinheiro","revisaoDinheiro"].includes(key) || mode()==="traditional" && ["downtimeDays","downtime-days"].includes(key),
  item(action,item,extra={}) {
    const c=context();
    const record=c.data?.items.find(row=>row.id===item.id);
    const projection=record?.projection;
    const version=record?.versao;
    if(projection && (Number(projection.qty??1)!==Number(item.qty??1) ||
      !!projection.equipped!==!!item.equipped || (projection.storageLocation||"solto")!==(item.storageLocation||"solto") ||
      projection.ammoCurrent!=null && projection.ammoCurrent!==item.ammoCurrent)){
      OS.showMesaToast?.(stale,true);open();return Promise.resolve(null);
    }
    if(!version || !projection){OS.showMesaToast?.("Atualize o inventário do depósito antes de continuar.",true);open();return Promise.resolve(null);}
    return personalAction(action,{item:item.id,versao:version,...extra},{context:c,stamp:c.data.own.atualizada});
  }
};
// Fora da visita, somente uma prova mínima do próprio autor encerra a incerteza.
// Não reabrir a mesa, solicitar termos, cancelar nem repetir a operação.
async function reconcileAfterRevocation(event){
  const button=event.currentTarget, session=OS.authSession, user=session?.userId;
  const valid=()=>session===OS.authSession && OS.isAuthenticated?.() && !OS.activeMesaState?.mesaId;
  if(!user || !valid() || button.disabled)return;
  const start=prefix+user+".";
  button.disabled=true;
  try{
    const keys=Object.keys(localStorage).filter(key=>key.startsWith(start));
    if(!keys.length)return OS.showToast?.("Nenhum envio incerto do depósito nesta conta.");
    if(!navigator.onLine)throw Error(offline);
    for(const key of keys){
      if(!valid())return;
      const raw=localStorage.getItem(key), ref=JSON.parse(raw);
      const [room,op]=key.slice(start.length).split(".");
      if(!room || !op || op!==ref?.op || key!==start+room+"."+op)throw Error(unknown);
      const {data,error}=await OS.getSupabaseClient().rpc("plat02_estado_autor",{p_mesa:room,p_op:op});
      if(!valid())return;
      if(error || data?.op!==op || !["confirmado","pendente","resolvido","cancelado","encerrado"].includes(data.situacao))
        throw Error("Sem comprovante de perda de acesso e registro. Consulte a mesa se disponível. A referência foi preservada.");
      const status=data.situacao==="pendente"?"recebido, aguardava parecer no envio":data.situacao;
      if(!window.confirm("Envio "+op+" · "+status+". Arquivar somente o comprovante de envio?"))continue;
      if(!valid() || localStorage.getItem(key)!==raw)return;
      localStorage.setItem("oeste.plat02.arquivo."+user+"."+op,JSON.stringify({op,situacao:data.situacao}));
      localStorage.removeItem(key);
      terms.delete(op);
    }
  }catch{if(valid())OS.showToast?.("Sem confirmação do envio. A referência foi preservada para conciliação.","error");}
  finally{button.disabled=false;}
}
document.getElementById("btn-stash-reconcile")?.addEventListener("click",reconcileAfterRevocation);
for (const id of ["btn-stash", "btn-stash-fichas"]) {
  document.getElementById(id)?.addEventListener("click", open);
}
window.addEventListener("offline",suspend);
window.addEventListener("online",async()=>{
  reset();
  const visit=OS.mesaSessionKey?.(), generation=epoch;
  if(visit && await OS.verifyAuthSession() && generation===epoch && visit===OS.mesaSessionKey?.())void refresh(()=>true,true);
});
