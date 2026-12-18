import { OS } from "./app.js";

const dialog=document.getElementById("stash-panel");
const host=dialog.querySelector(".stash-body");
const status=dialog.querySelector("[role=status]");
let tab="estoque", origin;
function add(parent,tag,label,cls) {
  const node=document.createElement(tag);
  if(label!=null)node.textContent=String(label);
  if(cls)node.className=cls;
  parent.append(node);
  return node;
}
function button(parent,label,action,disabled=false,primary=false) {
  const b=add(parent,"button",label,"btn btn-small "+(primary?"btn-primary":"btn-secondary"));
  b.type="button";b.disabled=disabled;
  b.addEventListener("click",()=>{if(!b.disabled && b.isConnected)action();});
  return b;
}
function field(parent,label,type="text",value="") {
  const wrap=add(parent,"label",null,"stash-field");
  add(wrap,"span",label);
  const input=add(wrap,"input",null,"field-line");
  input.type=type;input.value=value;
  return input;
}
function card(parent,name,key) {
  const el=add(parent,"article",null,"stash-card");
  el.dataset.key=key;
  add(el,"h4",name);
  return el;
}
function line(parent,value) {return add(parent,"p",value,"stash-meta");}
function info(parent,attrs) {
  const keys=Object.entries(attrs||{}).filter(([,v])=>v!=null && typeof v!=="object" && v!=="");
  if(!keys.length)return;
  const d=add(parent,"details");
  add(d,"summary","Características");
  const list=add(d,"dl");
  for(const [k,v] of keys){add(list,"dt",k.replaceAll("_"," "));add(list,"dd",v);}
}
function controls(parent){return add(parent,"div",null,"stash-actions");}
function confirm(label,action){if(window.confirm(label))return action();}
function quantity(parent,total) {
  const fieldQty=field(parent,"Quantidade","number",1);
  fieldQty.min="1";fieldQty.step="1";fieldQty.max=String(total);fieldQty.required=true;
  return fieldQty;
}
function inventory(c,api,personal) {
  const {state,items,own}=c.data;
  const rows=personal?items:state.estoque||[];
  const list=add(host,"div",null,"stash-grid");
  if(!rows.length)line(list,personal?"Nenhum item pessoal nesta ficha.":"O depósito está vazio.");
  for(const row of rows) {
    const item=row.projection, name=row.nome||row.id, total=personal?item?.qty??1:row.quantidade;
    const box=card(list,name+" × "+total,row.id);
    const ammo=item?.ammoCurrent??row.municao, cap=item?.ammoMax??row.capacidade;
    line(box,[(item?.listId||row.lista||"").replaceAll("_"," "),item?.equipped?"Equipado":"",
      row.retirado?"Retirado":item?.storageLocation,(item?.upgraded||row.melhorado)?"Modificado":"",
      ammo!=null?"Carga "+ammo+" / "+cap:""].filter(Boolean).join(" · "));
    info(box,item?.attrs||row.atributos);
    const actions=controls(box);
    const act=(action,extra={})=>api.personal(c,action,{item:row.id,versao:row.versao,...extra},c.sheet,own.atualizada);
    if(row.retirado) {
      if(state.tradicional)button(actions,"Repor",()=>confirm("Repor "+name+"?",()=>act("repor")),state.combate);
      else line(box,"Reposição no painel de equipamentos.");
      continue;
    }
    if(!c.sheet || (personal && !item))continue;
    const qty=quantity(actions,total);
    const send=(label,fn)=>{if(qty.reportValidity())confirm(label+" "+qty.value+" × "+name+"?",()=>fn(qty.valueAsNumber));};
    button(actions,personal?"Depositar":"Retirar",()=>send(personal?"Depositar":"Retirar",n=>
      api.move(c,personal?"depositar":"retirar",row,n)),!state.acessoEfetivo || !!item?.equipped,true);
    if(personal && state.tradicional){
      if(c.gm && item?.group==="armas" && item.equipped && ammo<cap && !own.recarga){
        const modalidade=OS.getEquippedCategories(item).find(slot=>["arma_curta","arma_longa"].includes(slot));
        if(modalidade)button(actions,"Recarregar",()=>confirm("Recarregar "+name+" pelas regras da ficha? Sem orçamento em combate, não é possível atestar as próprias ações.",()=>
          act("recarregar",{modalidade,contexto:own.contexto})));
      }
      button(actions,"Consumir",()=>send("Consumir",n=>act("consumir",{quantidade:n})),!!item.equipped);
      button(actions,"Retirar da ficha",()=>confirm("Retirar a pilha pessoal inteira? Ela poderá ser reposta.",()=>act("retirar")),state.combate||!!item.equipped);
      const d=add(box,"details");add(d,"summary","Oferecer a outro personagem");
      const dest=field(d,"Identificador da ficha destinatária");
      dest.placeholder="UUID da ficha";dest.required=true;
      button(d,"Oferecer pilha",()=>{
        if(dest.reportValidity())confirm("Oferecer a pilha inteira de "+name+"?",()=>act("oferecer",{destino:dest.value.trim()}));
      },state.combate||!!item.equipped);
    }
  }
  if(personal) {
    line(host,"Identificador da sua ficha · "+c.sheet);
    if(state.tradicional)line(host,"Use o catálogo para comprar ou pedir saque novo e Tempo livre para trabalhar ou fabricar. Confira os pareceres em Solicitações.");
    if(!state.tradicional)line(host,"Use o painel de equipamentos para compras, consumo, ofertas e ofícios da COM-21.");
    else{
      const box=card(host,"Ajuste ou recompensa monetária","ajuste"), form=controls(box);
      const amount=field(form,"Valor (+ ou −)","number");amount.step="0.01";amount.required=true;
      amount.addEventListener("input",()=>{
        const n=amount.valueAsNumber;
        amount.setCustomValidity(Number.isFinite(n) && n!==0 && Number.isSafeInteger(Math.round(n*100)) &&
          String(Math.round(n*100)/100)===String(n)?"":"Informe um valor diferente de zero, com até dois decimais.");
      });
      const reason=field(form,"Motivo");reason.required=true;
      button(form,"Solicitar",()=>{
        if(amount.reportValidity() && amount.valueAsNumber!==0 && reason.reportValidity())
          confirm("Enviar este ajuste para autorização?",()=>api.personal(c,"ajuste",
            {valor:amount.valueAsNumber,motivo:reason.value.trim()},c.sheet,own.atualizada));
      },state.combate||c.gm);
      if(c.gm)line(box,"O Xerife não pode aprovar ajustes próprios.");
    }
  }
}
function decide(box,c,r,api) {
  const form=add(box,"div",null,"stash-actions");
  const reason=field(form,"Justificativa");reason.required=true;
  const craft=r.tipo==="fabricar", adjust=["ajuste","profissao","saque"].includes(r.tipo);
  const results=craft?[["sucesso","Sucesso"],["critico_tempo","Crítico · tempo"],["critico_materiais","Crítico · materiais"],
    ["falha","Falha"],["falha_critica","Falha crítica"]]:[[adjust?"autorizado":"sucesso","Autorizar"]];
  const result=add(form,"select",null,"field-line");result.setAttribute("aria-label","Resultado do parecer");
  for(const [value,label] of results)add(result,"option",label).value=value;
  let total,difficulty,tools,recipe;
  if(r.tipo==="profissao"){
    line(box,"Confira a semana e os modificadores de Profissão antes de autorizar o teste.");
    for(const mod of r.bonus||[])line(box,(mod.nome||"Modificador")+" · "+(mod.dados||mod.fixo));
    if(!r.bonus?.length)line(box,"Sem modificadores aplicáveis.");
  }
  if(!adjust){
    total=field(form,"Total","number");difficulty=field(form,"Dificuldade","number");
    total.required=difficulty.required=true;
  }
  if(craft){
    tools=field(form,"Ferramentas conferidas","checkbox");
    recipe=field(form,"Com receita","checkbox");
  }
  const submit=reject=>{
    if(!reason.reportValidity())return;
    const args={intencao:r.op,resultado:reject?"recusado":result.value,motivo:reason.value.trim()};
    if(!reject && r.tipo==="profissao"){
      if(r.bonus?.length && !window.confirm("Você conferiu a origem e a vigência dos modificadores de "+r.person+" para esta semana?"))return;
      args.bonusConferidos=r.bonus;
    }
    if(!reject && !adjust){
      if(!total.reportValidity() || !difficulty.reportValidity())return;
      Object.assign(args,{total:total.valueAsNumber,dificuldade:difficulty.valueAsNumber});
      if(craft)Object.assign(args,{ferramentas:tools.checked,receita:recipe.checked});
    }
    confirm("Confirmar o parecer sobre "+r.person+"?",()=>api.personal(c,"decidir",args,r.sheet,r.stamp));
  };
  button(form,"Confirmar parecer",()=>submit(false),c.data.state.combate,true);
  button(form,"Recusar",()=>submit(true),c.data.state.combate);
}
function requests(c,api,tracking) {
  const {requests,sent,state}=c.data;
  const list=add(host,"div",null,"stash-grid");
  for(const r of requests){
    if(r.tipo==="recarga"){
      const box=card(list,"Recarga · "+r.nome,r.intencao+"-"+r.pagas), acts=controls(box);
      line(box,r.person+" · "+r.pagas+" de "+r.total+" ações · "+r.rota);
      line(box,"Item "+r.item+" · Pedido "+r.intencao);
      const args={intencao:r.intencao,pagas:r.pagas,contexto:r.contexto};
      if(r.owner===c.user && r.sheet===c.sheet){
        if(r.rota==="orcamento")button(acts,"Continuar",()=>confirm("Gastar as ações disponíveis até completar a recarga?",()=>
          api.personal(c,"continuar_recarga",args,r.sheet,r.stamp)));
        else line(box,"Aguarde a confirmação do Xerife.");
        button(acts,"Abandonar",()=>confirm("Perder o progresso sem devolver ações?",()=>
          api.personal(c,"abandonar",{intencao:r.intencao},r.sheet,r.stamp)));
      }else if(r.rota==="narrativa" && state.xerife && r.titular!==c.user && r.owner===r.titular){
        const amount=field(acts,"Ações cumpridas nesta parcela","number");
        amount.min="1";amount.max=String(r.total-r.pagas);amount.step="1";amount.required=true;
        button(acts,"Atestar ações",()=>{
          if(!amount.reportValidity())return;
          const acoes=amount.valueAsNumber;
          confirm("Atestar "+acoes+" ação(ões) de "+r.person+" para "+r.nome+"?",()=>
            api.personal(c,"atestar_recarga",{...args,acoes},r.sheet,r.stamp));
        });
      }
      continue;
    }
    const box=card(list,r.tipo+" · "+(r.nome||r.args.item||r.person),r.op);
    if(r.foto && r.ficha===r.sheet && r.foto!==r.stamp)line(box,"A ficha mudou desde o pedido. Cancele e reemita após conferir os dados.");
    line(box,r.person+" · Pendente"+(r.solicitante?" · Solicitante "+r.solicitante:""));
    line(box,r.op);
    for(const [k,v] of Object.entries(r.args))line(box,k+" · "+(typeof v==="object"?JSON.stringify(v):String(v)));
    const acts=controls(box);
    if(r.ficha===c.sheet)button(acts,"Cancelar pedido",()=>confirm("Cancelar esta intenção?",()=>
      api.personal(c,"cancelar",{intencao:r.op},r.sheet,r.stamp)));
    if(r.tipo==="oferecer"){
      if(r.sheet===c.sheet && r.ficha!==c.sheet)button(acts,"Aceitar oferta",()=>confirm("Aceitar esta transferência?",()=>
        api.personal(c,"aceitar",{intencao:r.op},r.sheet,r.stamp)),state.combate);
    }else if(state.xerife && r.solicitante!==c.user && r.owner!==c.user)decide(box,c,r,api);
    else if(state.xerife)line(box,"Não é possível autorizar a própria solicitação.");
  }
  for(const r of sent){
    const box=card(list,"Oferta · "+r.nome,r.op);
    button(box,"Cancelar oferta",()=>confirm("Cancelar para poder emitir uma nova oferta?",()=>
      api.personal(c,"cancelar",{intencao:r.op},r.sheet,r.stamp)));
  }
  for(const ref of tracking) {
    const box=card(list,ref.action==="disparar"?"Último disparo · somente recibo":"Acompanhar · "+ref.action,"follow"+ref.op);
    line(box,ref.op);
    button(box,"Consultar desfecho",()=>api.consult(c,ref));
  }
  if(!list.childElementCount)line(list,"Nenhuma solicitação nesta consulta.");
}
function history(c,api) {
  if(!c.history){button(host,"Consultar movimentações",()=>api.history(c,null));return;}
  const list=add(host,"ol",null,"stash-history");
  for(const row of c.history) {
    const e=row.evento;
    const item=add(list,"li");
    add(item,"strong",[e.tipo.replaceAll("_"," "),e.nome||e.item,e.quantidade!=null?"× "+e.quantidade:"",
      e.liberado!=null?(e.liberado?"Liberado":"Bloqueado"):""].filter(Boolean).join(" · "));
    line(item,[new Date(row.instante).toLocaleString("pt-BR"),row.responsavel||"Sistema",
      e.personagem && (c.st.playerSheets?.find(p=>p.id===e.personagem)?.nome_personagem||e.personagem)].filter(Boolean).join(" · "));
  }
  if(!c.history.length)line(host,"Nenhum registro nesta página.");
  const nav=controls(host);
  button(nav,"Mais recentes",()=>api.history(c,null));
  button(nav,"Mais antigos",()=>api.history(c,c.history.at(-1)),c.history.length<20);
}
function clear(reason) {
  host.replaceChildren();status.textContent=reason;
  tab="estoque";
  if(dialog.open && !reason)dialog.close();
  busy(false);
}
function busy(on) {
  dialog.setAttribute("aria-busy",String(on));
  host.inert=on;
  if(on)status.textContent="Confirmando a operação…";
}
function render(c,refs,api,tracking) {
  if(!dialog.open)return;
  const state=c.data?.state;
  const list=[["estoque","Depósito"],["pessoal","Minha ficha"],["pedidos","Solicitações"],["historico","Histórico"]];
  const allowed=key=>key==="estoque" || (state?.protegido && (key==="historico"?state.xerife:key==="pessoal"?c.sheet:true));
  if(!allowed(tab))tab="estoque";
  // Preservar pareceres digitados e foco durante a releitura do mesmo pedido.
  const prev=document.activeElement;
  const drafts=new Map();
  for(const el of host.querySelectorAll("[data-key]")){
    const nodes=[...el.querySelectorAll("input,select,button,summary")];
    drafts.set(el.dataset.key,{focus:nodes.indexOf(prev),values:nodes.map(n=>[n.value,n.checked]),open:el.querySelector("details")?.open});
  }
  host.replaceChildren();
  const label=!navigator.onLine?"Sem conexão":c.busy?"Operação em processamento":!state?
    (c.loading?"Carregando…":"Regime não confirmado · atualize"):!state.habilitado?(state.protegido?"Pausa técnica":"Mesa sem depósito provisionado"):
    state.combate?"Combate · movimentações suspensas":state.liberado?"Depósito liberado":"Depósito bloqueado · consulta permitida";
  status.textContent=[label,c.notice].filter(Boolean).join(" — ");
  status.dataset.live=String(!!state?.acessoEfetivo);
  for(const ref of refs){
    const box=card(host,"Resultado desconhecido · "+ref.action,ref.op);
    line(box,ref.op);
    const group=controls(box);
    button(group,"Consultar",()=>api.reconcile(c,ref));
    if(api.canRetry(ref.op))button(group,"Repetir o mesmo pedido",()=>confirm("Consultar e repetir apenas se desconhecido?",()=>api.reconcile(c,ref,"repetir")));
    button(group,"Encerrar se ausente",()=>confirm("Impedir que um pedido ainda ausente seja aceito depois?",()=>api.reconcile(c,ref,"encerrar")));
  }
  if(!state?.protegido || refs.length)return;
  const nav=controls(host);
  for(const [key,label] of list)if(allowed(key)){
    const b=button(nav,label,()=>{tab=key;render(c,refs,api,tracking);host.querySelector('[aria-pressed="true"]')?.focus();});
    b.setAttribute("aria-pressed",String(tab===key));
    if(b.textContent===prev?.textContent && prev.parentNode?.classList.contains("stash-actions"))b.focus();
  }
  if(tab==="estoque"){
    if(state.xerife && state.habilitado){
      const manage=controls(host);
      button(manage,state.liberado?"Bloquear":"Liberar",()=>confirm("Alterar o acesso ao depósito coletivo?",()=>
        api.access(c,state.liberado?"bloquear":"liberar")),false,true);
      button(manage,"Encerrar sessão narrativa",()=>confirm("Encerrar a sessão narrativa e bloquear o depósito? Isso não encerra o login.",()=>
        api.access(c,"encerrar_sessao_narrativa")));
    }
    if(state.habilitado)inventory(c,api,false);
    else line(host,"O estoque coletivo está indisponível. O inventário pessoal continua protegido.");
  }else if(tab==="pessoal")inventory(c,api,true);
  else if(tab==="pedidos")requests(c,api,tracking);
  else if(tab==="historico" && state.xerife)history(c,api);
  for(const el of host.querySelectorAll("[data-key]")){
    const draft=drafts.get(el.dataset.key);
    if(!draft)continue;
    if(draft.open && el.querySelector("details"))el.querySelector("details").open=true;
    const nodes=[...el.querySelectorAll("input,select,button,summary")];
    nodes.forEach((n,i)=>{
      if(!draft.values[i] || !n.matches("input,select"))return;
      [n.value,n.checked]=draft.values[i];
    });
    nodes[draft.focus]?.focus({preventScroll:true});
  }
}
dialog.querySelector("[data-update]").onclick=()=>OS.stash.refresh(()=>true,true);
dialog.querySelector("[data-dismiss]").onclick=()=>dialog.close();
dialog.addEventListener("close",()=>{clear("");origin?.focus();origin=null;});
export const panel={opened:()=>dialog.open,clear,busy,render,open(){
  if(!dialog.open){origin=document.activeElement;dialog.showModal();}
}};
