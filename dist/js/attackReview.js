import { OS } from "./app.js";

const el = id => document.getElementById(id);
const active = () => OS.activeMesaState;
const scope = () => active()?.mesaId && [active().mesaId,active().currentUserId,!!active().isMestre].join(".");
async function rpc(name,args) {
  try { return await OS.getSupabaseClient().rpc(name,args); }
  catch { return {error:{code:"TRANSPORT",message:"Conexão indisponível."}}; }
}
const states = {pendente:"Pendente",confirmada:"Confirmada",cancelada:"Cancelada",impedida:"Impedida",suspensa:"Suspensa",
  conciliar:"A conciliar",tratada:"Tratada anteriormente",sem_dano:"Sem dano",incompativel:"Incompatível",
  acerto_critico:"Acerto crítico",falha_critica:"Falha crítica",intervencao:"Com intervenção"};
const actions = {anotar:"Registrar anotação",cancelar:"Cancelar ferimento pendente",suspender:"Suspender aplicação",
  corrigir:"Revalidar um ponto convencional",reconhecer_pendente:"Reconhecer pendência documentada",reconhecer_tratada:"Reconhecer tratamento anterior"};
function initial() { return {scope:null,seq:0,page:0,cursors:[null],intents:[],busy:false,seqIntents:0,filter:{}}; }
let view=initial();
const live = s => view===s && s.scope && s.scope===scope();
const prefix = s => "oeste.intervencao."+s.scope+".";
const pending = s => Object.keys(localStorage).filter(k=>k.startsWith(prefix(s))).sort();
// As versões de laboratório gravavam os argumentos inteiros. A chave já
// identifica a operação, inclusive quando o antigo usuário está desconectado.
if (typeof localStorage!=="undefined") {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("oeste.intervencao.") && localStorage.getItem(key)!=="1") localStorage.setItem(key,"1");
  }
}
function reset() {
  view=initial();
  const dialog=el("mesa-attack-review");
  if (dialog?.open) dialog.close();
  el("mesa-review-list")?.replaceChildren(); el("mesa-review-filters")?.replaceChildren();
  if (el("mesa-review-message")) el("mesa-review-message").textContent="";
}
function element(parent,tag,value) {
  const node=document.createElement(tag);
  if (value!=null) node.textContent=value;
  parent.append(node); return node;
}
function btn(parent,label,fn) {
  const b=element(parent,"button",label); b.type="button"; b.className="btn btn-secondary btn-small"; b.onclick=fn; return b;
}
function field(parent,label,tag="input") {
  const wrap=element(parent,"label",label+" "); wrap.className="field-label"; return element(wrap,tag);
}
function option(select,val,label) { const o=element(select,"option",label); o.value=val; }
function message(s,str) {
  if (!live(s)) return;
  el("mesa-review-message").textContent=str;
  if (!el("mesa-attack-review").open) OS.showToast?.(str);
}
async function sync(room,sheriff) {
  if (!scope() || active().mesaId!==room) return;
  if (view.scope!==scope() || view.sheriff!==sheriff) {reset(); view.scope=scope(); view.sheriff=sheriff; OS.renderMesaCombat?.();}
  const s=view, seq=++s.seqIntents;
  try {
    const res=await rpc("reacoes_pagas_ataque",{p_mesa:room});
    if (!live(s) || seq!==s.seqIntents) return;
    const next=res.error ? [] : res.data;
    if (JSON.stringify(next)!==JSON.stringify(s.intents)) { s.intents=next; OS.renderMesaCombat?.(); OS.refreshAttackPreparation?.(); }
    if (el("mesa-attack-review").open) {
      if (!s.editing && !s.busy) await page(s);
      else if (s.editing) {
        const one=await rpc("historico_ataques",{p_mesa:room,p_resolucao:s.editing.id});
        if (live(s) && seq===s.seqIntents && s.editing && (one.error || one.data.itens[0]?.revisao!==s.editing.rev)) {
          s.editing=null; await page(s); message(s,"A revisão mudou. Reabra o ataque antes de intervir.");
        }
      }
    }
  } catch { if (live(s) && seq===s.seqIntents) {s.intents=[]; OS.refreshAttackPreparation?.();} }
}
function controlesEquipamento(form,s,selectedInstance) {
  const room=active().mesaId;
  const box=element(form,"details");
  element(box,"summary",s.sheriff?"Criaturas, equipamentos e automação":"Equipamentos e automação");
  const pane=element(box,"div");
  const sheet=s.sheriff ? field(pane,"Ficha da mesa","select") : null;
  for(const f of sheet ? active().playerSheets||[] : []) option(sheet,f.id,f.nome_personagem||f.id);
  const creature=s.sheriff ? field(pane,"Criatura do mapa","select") : null;
  if(creature) {
    option(creature,"","Selecionar instância");
    for(const t of active().mesaTokens||[]) if(t.owner_type==="creature" && t.mapa_id===active().activeMapId)
      option(creature,t.owner_ref,(t.display_name||"Criatura")+" · "+t.owner_ref.slice(-6));
    if(selectedInstance)creature.value=selectedInstance;
    creature.onchange=()=>refresh();
  }
  const list=element(pane,"div");
  const key="oeste.equipamento."+s.scope;
  async function submit(name,args) {
    if(!live(s)||s.busy)return;
    s.busy=true;
    try {
      const old=localStorage.getItem(key);
      if(old) {
        const read=await rpc("reconciliar_equipamento",{p_mesa:room,p_op:old});
        if(!live(s))return;
        if(read.error || read.data?.op!==old || !["confirmado","encerrado"].includes(read.data?.situacao)){message(s,"Pedido sem confirmação. Concilie o registro antes de outra operação.");return;}
        if(!s.sheriff && read.data.situacao==="confirmado" && !await OS.refreshOwnInventoryReceipt()){message(s,"Recibo confirmado. A releitura da ficha está pendente.");return;}
        if(!live(s) || localStorage.getItem(key)!==old)return;
        localStorage.removeItem(key);message(s,read.data.situacao==="encerrado"?"UUID encerrado para este autor.":"Operação anterior confirmada.");return;
      }
      if(!name){message(s,"Nenhum identificador local. Consulte o histórico autorizado.");return;}
      if(OS.stash?.pending()){message(s,"Concilie a operação do depósito antes de prosseguir.");return;}
      const op=crypto.randomUUID();
      localStorage.setItem(key,op);
      const result=await rpc(name,{p_mesa:room,p_op:op,...args});
      if(!live(s))return;
      if(result.error){
        // Uma recusa pode ocorrer depois de mudar a autoridade. Conserve o UUID para conciliação.
        message(s,result.error.message);return;
      }
      if(result.data?.op===op){
        if(!s.sheriff && ["operar_oficio_mesa","operar_equipamento"].includes(name) && !await OS.refreshOwnInventoryReceipt()){
          message(s,"Operação confirmada. Concilie a releitura da ficha.");return;
        }
        if(!live(s))return;
        localStorage.removeItem(key);message(s,"Operação confirmada"+(result.data.situacao?" · "+result.data.situacao:"")+".");
      }
    } catch {
      if(live(s))message(s,"Comunicação interrompida. Consulte o pedido antes de repetir.");
    } finally {s.busy=false;if(live(s))await refresh();}
  }
  function relicFields(row){
    const relic=field(row,"Relíquia do Xerife","select");
    option(relic,"","Selecione uma relíquia");
    option(relic,"brasa1","Primeiro Revólver de Brasa");
    option(relic,"brasa2","Segundo Revólver de Brasa");
    option(relic,"maculada","Baioneta Maculada");
    const delay=field(row,"Recuperação da Baioneta em segundos");
    delay.type="number";delay.min="1";delay.step="1";
    return {relic,delay};
  }
  let refreshSeq=0;
  async function refresh(){
    const seq=++refreshSeq;
    const ficha=sheet?.value||active().playerFichaId;
    const map=active().activeMapId, instance=creature?.value;
    const data=ficha && await rpc("painel_equipamento",{p_mesa:room,p_ficha:ficha});
    const mode=s.sheriff && await rpc("estado_automacao",{p_mesa:room});
    if(seq!==refreshSeq||!live(s)||!box.isConnected||ficha!==(sheet?.value||active().playerFichaId))return;
    const profile=instance && await rpc("painel_habilidades_criatura",{p_mesa:room,p_instancia:instance});
    if(seq!==refreshSeq || !live(s) || !box.isConnected || map!==active().activeMapId || instance!==creature?.value)return;
    list.replaceChildren();
    if(localStorage.getItem(key)){btn(list,"Conciliar ou encerrar pedido anterior",()=>submit());return;}
    if(mode?.data && mode.data.estado!=="sem_adesao") {
      element(list,"p","Automação "+mode.data.estado);
      for(const q of mode.data.recargas||[]){
        btn(list,"Abandonar recarga "+q.arma+" ("+q.pagas+"/"+q.total+")",async()=>{
          const result=await rpc("abandonar_recarga",{p_mesa:room,p_recarga:q.op});
          if(live(s)){message(s,result.error?.message||"Recarga encerrada.");await refresh();}
        });
      }
      for(const [from,to,label] of [["ativa","drenando","Preparar suspensão"],["drenando","suspensa","Confirmar suspensão"],["drenando","ativa","Retomar automação"],["suspensa","ativa","Reativar"]]){
        if(mode.data.estado===from)btn(list,label,()=>submit("alterar_automacao",{p_destino:to,p_versao:mode.data.versao}));
      }
    }
    if(instance) {
      if(profile?.data && !profile.error) habilidades(list,profile.data,instance,map);
      else element(list,"p","Habilidades indisponíveis para leitura.");
    }
    if(s.sheriff){
      for(const ent of active().sceneCreatures||[]){
        const t=active().mesaTokens?.find(t=>t.owner_type==="creature" && t.owner_ref===ent.instanceId && t.mapa_id===active().activeMapId);
        if(!t)continue;
        for(const i of ent.data?.inventoryItems||[]){
          if(i.group!=="armas" || !(i.ammoMax>0))continue;
          const row=element(list,"details");element(row,"summary",(t.display_name||ent.instanceId)+" · "+i.name);
          const motivo=field(row,"Justificativa de procedência");
          const slot=field(row,"Modalidade","select");option(slot,"arma_longa","Arma longa");option(slot,"arma_curta","Arma curta");
          const command=(acao,detalhes)=>submit("operar_recarga_instancia",{p_instancia:ent.instanceId,p_mapa:t.mapa_id,p_token:t.id,p_arma:i.id,
            p_modalidade:slot.value,p_versao:active().sceneBaseVersion,p_acao:acao,p_detalhes:detalhes});
          btn(row,"Reconhecer arma da instância",()=>command("reconhecer_instancia",{estado:i,motivo:motivo.value}));
          const {relic,delay}=relicFields(row);
          const holder=field(row,"Portador","select");option(holder,"","Conceder ao portador atual");
          for(const token of active().mesaTokens||[])if(token.owner_type==="creature"&&token.mapa_id===t.mapa_id&&token.owner_ref!==ent.instanceId)
            option(holder,token.owner_ref,token.display_name||token.owner_ref);
          if(data?.data?.titularFicha)option(holder,"ficha","Ficha selecionada · "+(sheet.selectedOptions[0]?.textContent||ficha));
          btn(row,"Confirmar concessão ou transferência",()=>{
            if(!relic.value)return;
            const bayonet=relic.value==="maculada";
            const seconds=bayonet?Number(delay.value):null;
            if(bayonet&&(!Number.isSafeInteger(seconds)||seconds<1)){message(s,"Informe o intervalo em segundos inteiros positivos.");return;}
            if(holder.value==="ficha")return submit("entregar_reliquia_ficha",{p_instancia:ent.instanceId,p_mapa:t.mapa_id,p_arma:i.id,p_versao:active().sceneBaseVersion,p_ficha:ficha,p_titular:data.data.titularFicha,p_atualizada:data.data.atualizada,p_modelo:bayonet?"silas_baioneta_maculada":"morgan_revolveres_brasa",p_exemplar:relic.value==="brasa2"?2:1,p_segundos:seconds});
            return submit("operar_reliquia",{p_instancia:ent.instanceId,p_mapa:t.mapa_id,p_arma:i.id,p_versao:active().sceneBaseVersion,
              p_modelo:bayonet?"silas_baioneta_maculada":"morgan_revolveres_brasa",p_exemplar:relic.value==="brasa2"?2:1,p_segundos:seconds,p_destino:holder.value||null});
          });
          btn(row,"Recarregar arma da instância",()=>{const b=active().combateAtivo,turn=b?.ordem?.[b.turno_atual_idx];
            command("recarregar_instancia",b?.ativo?{combate:b.id,versaoCombate:b.versao,versaoAcao:(turn?.action_state||turn?.actionState)?.version}:{});});
        }
      }
    }
    if(!data?.data)return;
    const view=data.data;
    if(view.economiaAtiva===false && OS.stash?.mode()==="traditional"){
      btn(list,"Abrir depósito e inventário pessoal",()=>OS.stash.open());
      return;
    }
    if(view.economiaAtiva){
      const economia=element(list,"details");element(economia,"summary","Dinheiro e tempo livre");
      element(economia,"p","Saldo confirmado: $"+view.saldo+" · Dia narrativo "+view.dia);
      const executar=(acao,args)=>submit("operar_oficio_mesa",{p_ficha:ficha,p_acao:acao,p_revisao:view.revisaoDinheiro,p_args:args});
      const motivo=s.sheriff && field(economia,"Justificativa");
      if(s.sheriff){
        const valor=field(economia,"Valor em dólares");valor.type="number";valor.step="0.01";
        for(const [acao,label] of [["premio","Conceder recompensa"],["encontrado","Registrar dinheiro encontrado"],["ajuste","Ajustar saldo"]])
          btn(economia,label,()=>executar(acao,{valor:Number(valor.value),motivo:motivo.value}));
        const dias=field(economia,"Dias narrativos decorridos");dias.type="number";dias.min=0.5;dias.step="any";
        btn(economia,"Registrar passagem do tempo na mesa",()=>executar("avancar_tempo",{dias:Number(dias.value),dia:view.dia,motivo:motivo.value}));
        const pericia=field(economia,"Perícia","select");for(const nome of ["profissao","alquimia","engenharia"])option(pericia,nome,nome);
        for(const skill of ["acrobacia","atletismo","blefe","alquimia","conducao","natureza","con-regional","diplomacia","engenharia","furtividade","intimidacao","medicina","misticismo","montaria","percepcao","prestidigitacao","sobrevivencia"])
          option(pericia,"renda/"+skill,"Trabalho com "+skill+" · metade do teste");
        const lista=field(economia,"Lista do catálogo"),modelo=field(economia,"Modelo ou variante"),ferramentas=field(economia,"Oficina, laboratório ou kit confirmado"),
          idFerramenta=field(economia,"ID do kit, se pertencer à ficha"),dif=field(economia,"Dificuldade com Terror e modificadores, antes da receita"),
          bonus=field(economia,"Bônus de perícia confirmado"),receita=field(economia,"Receita conhecida");receita.type="checkbox";
        const objeto=field(economia,"Objeto excepcional para itens_criados (JSON com nome, _grupo, preco e atributos)");
        btn(economia,"Registrar parâmetros do ofício",()=>{let extra={};
          if(lista.value==="itens_criados"){try{extra.objeto=JSON.parse(objeto.value);}catch{message(s,"Objeto excepcional inválido.");return;}}
          return executar("parametrizar",{pericia:pericia.value.split("/").pop(),motivo:motivo.value,bonus:Number(bonus.value),
          ...(pericia.value.startsWith("renda/")?{atividade:"renda"}:pericia.value==="profissao"?{}:{lista:lista.value,modelo:modelo.value,ferramentas:ferramentas.value,idFerramenta:idFerramenta.value,
            dificuldade:dif.value.trim()===""?null:Number(dif.value),receita:receita.checked,...extra})});});
      }
      for(const r of view.oficios){
        const linha=element(economia,"div");element(linha,"span",[r.acao,r.pericia,r.modelo,r.quantidade,r.conclusao!=null?"dia "+r.conclusao:null,r.aval].filter(x=>x!=null).join(" · "));
        if(r.acao==="parametrizar" && s.sheriff)btn(linha,"Revogar parâmetros",()=>executar("revogar_regra",{regra:r.op,motivo:motivo.value}));
        if(r.acao==="parametrizar" && !s.sheriff)btn(linha,"Iniciar",()=>executar(r.pericia==="profissao" || r.atividade==="renda"?"trabalhar":"fabricar",{regra:r.op}));
        if(r.acao==="abertura_pendente" && s.sheriff)btn(linha,"Reconhecer saldo inicial de $"+r.abertura,()=>executar("confirmar_abertura",{processo:r.op,motivo:motivo.value}));
        if(r.acao==="pedir_saque" && s.sheriff)btn(linha,"Autorizar esta entrega",()=>executar("autorizar_saque",{processo:r.op,motivo:motivo.value}));
        if(["trabalhar","fabricar"].includes(r.acao)){
          if(!s.sheriff && !r.aval && view.dia>=r.conclusao)btn(linha,"Concluir e resolver teste",()=>executar("concluir",{processo:r.op}));
          if(!s.sheriff && r.aval==="falha_comum")btn(linha,"Pagar complemento e concluir",()=>executar("complementar",{processo:r.op}));
          if(s.sheriff && r.aval==="critico_pendente")for(const escolha of ["tempo","materiais"])btn(linha,"Reduzir "+escolha,()=>executar("critico",{processo:r.op,motivo:motivo.value,escolha}));
          btn(linha,"Encerrar atividade",()=>executar(s.sheriff?"cancelar":"desistir",{processo:r.op,motivo:motivo?.value}));
        }
      }
    }
    const act=(acao,arma,versao,detalhes,origem=ficha)=>submit("operar_equipamento",{p_acao:acao,p_ficha:origem,p_arma:arma,p_versao:versao,p_detalhes:detalhes});
    if(view.recarga){
      const q=view.recarga;element(list,"p","Recarga "+q.pagas+"/"+q.total+" ações");
      btn(list,"Abandonar recarga",async()=>{const r=await rpc("abandonar_recarga",{p_mesa:room,p_recarga:q.op});if(live(s)){message(s,r.error?.message||"Recarga encerrada.");await refresh();}});
    }
    for(const r of view.retirados||[])btn(list,"Repor "+r.nome,()=>act("repor",r.id,r.versao,{}));
    const history=element(list,"details");element(history,"summary","Histórico de equipamentos");
    for(const h of view.historico||[])element(history,"p",[h.acao,h.situacao,h.valor!=null?'Movimento $'+h.valor:null,h.saldo!=null?'Saldo $'+h.saldo:null,h.teste!=null?'Teste '+h.teste:null,h.op,h.versao,new Date(h.instante).toLocaleString("pt-BR")].filter(x=>x!=null).join(" · "));
    if(!view.historico?.length)element(history,"p","Sem registro pertinente nesta consulta. O resultado anterior permanece desconhecido.");
    for(const o of view.ofertas)btn(list,"Aceitar "+o.nome,()=>act("aceitar",o.arma,o.versao,{solicitacao:o.solicitacao},o.ficha));
    for(const {item,versao} of view.itens) {
      const row=element(list,"details");element(row,"summary",item.name||item.id);
      if(s.sheriff && versao!=null && item.group==="armas" && item.ammoMax>0){
        const {relic,delay}=relicFields(row);
        btn(row,"Conceder relíquia à ficha",()=>{
          if(!relic.value)return;
          const bayonet=relic.value==="maculada",seconds=bayonet?Number(delay.value):null;
          if(bayonet && (!Number.isSafeInteger(seconds)||seconds<1)){message(s,"Informe o intervalo em segundos inteiros positivos.");return;}
          return submit("entregar_reliquia_ficha",{p_instancia:null,p_mapa:null,p_arma:item.id,p_versao:versao,p_ficha:ficha,
            p_titular:view.titularFicha,p_atualizada:view.atualizada,p_modelo:bayonet?"silas_baioneta_maculada":"morgan_revolveres_brasa",
            p_exemplar:relic.value==="brasa2"?2:1,p_segundos:seconds});
        });
      }
      if(versao!=null){
        btn(row,"Retirar do inventário",()=>act("retirar",item.id,versao,{}));
        const qty=field(row,"Unidades a consumir");qty.type="number";qty.min=1;qty.max=item.qty||1;qty.value=1;
        btn(row,"Consumir unidades",()=>act("consumir_pilha",item.id,versao,{quantidade:Number(qty.value)}));
      }
      if(s.sheriff){
        const motivo=field(row,"Justificativa");
        if(versao==null){
          const instalado=field(row,"Carregador Automático instalado e conferido");instalado.type="checkbox";
          btn(row,"Reconhecer procedência",()=>act("reconhecer",item.id,view.versaoFicha,{estado:item,motivo:motivo.value,carregadorAutomatico:instalado.checked}));
        }
        else if(item.ammoMax>0){const cap=field(row,"Nova capacidade");cap.type="number";cap.min=item.ammoMax+1;
          btn(row,"Autorizar aumento excepcional",()=>act("melhoria_excepcional",item.id,versao,{capacidade:Number(cap.value),motivo:motivo.value}));}
        if(versao!=null){
          const dest=field(row,"Ficha destinatária (UUID)");
          btn(row,"Oferecer equipamento existente",()=>act("oferecer_xerife",item.id,versao,{destino:dest.value.trim()}));
        }
      }else if(versao!=null){const dest=field(row,"Ficha de destino (UUID)");
        btn(row,"Oferecer equipamento",()=>act("oferecer",item.id,versao,{destino:dest.value.trim()}));}
    }
  }
  function habilidades(parent,v,instance,map) {
    const part=element(parent,"section");
    const use=pedido=>{
      if(!live(s) || active().activeMapId!==map || creature.value!==instance)return;
      return submit("operar_habilidade_criatura",{p_instancia:instance,p_pedido:{...pedido,versaoCena:v.versaoCena}});
    };
    element(part,"strong",(v.nome||instance)+" · "+(v.saldo==null?"fora do turno disponível":v.saldo+" ações disponíveis"));
    const source=active().sceneCreatures?.find(x=>x.instanceId===instance)?.data;
    if(source?.equipamentos)element(part,"pre",source.equipamentos);
    if(source?.notas)element(part,"p",source.notas);
    if(v.ultimoUso)element(part,"p","Último uso confirmado · "+v.ultimoUso.habilidade+" · "+v.ultimoUso.custo+" ação(ões) · "+v.ultimoUso.op);
    for(const h of v.habilidades){
      const row=element(part,"div");
      const verb=h.nome+" · "+h.custo+" ação(ões)";
      if(!h.disponivel || v.mapa!==map){element(row,"p",verb+" · indisponível");continue;}
      const object=["objeto","carvao"].includes(h.alvo);
      const input=field(row,object?(h.alvo==="carvao"?"Carvão Eterno disponível":"Objeto ao qual o Verme está preso"):
        (h.alvo==="area"?"Alvos no cone confirmados pelo Xerife":"Alvo cuja sombra foi confirmada"),object?"input":"select");
      if(!object){
        input.multiple=h.alvo==="area";
        for(const t of active().mesaTokens||[])if(t.mapa_id===map && t.owner_ref!==instance && ["creature","player"].includes(t.owner_type))
          option(input,t.id,t.display_name||t.id);
      }
      const action=btn(row,"Confirmar uso de "+verb,()=>use({acao:"usar_habilidade",habilidade:h.habilidade,
        mapa:v.mapa,combate:v.combate,rodada:v.rodada,turno:v.turno,versaoAcao:v.versaoAcao,versaoCombate:v.versaoCombate,
        alvo:object?{tipo:h.alvo,descricao:input.value.trim()}:{tipo:h.alvo,tokens:Array.from(input.selectedOptions,o=>o.value)}}));
      const enable=()=>{action.disabled=object?!input.value.trim():input.selectedOptions.length===0;};
      input.oninput=enable;enable();
    }
    for(const target of v.resistencias){
      const row=element(part,"div");
      element(row,"span","Acrobacia · "+target.nome+" · uso "+target.uso);
      for(const [result,label] of [["resistiu","Resistiu"],["nao_resistiu","Não resistiu"]])
        btn(row,label,()=>use({acao:"registrar_resistencia",uso:target.uso,token:target.token,resultado:result}));
    }
    for(const i of v.intervalos){
      const row=element(part,"div");
      element(row,"span",i.habilidade+" · "+i.intervalo+" · "+i.quantidade+" "+i.unidade+" · início "+i.inicio);
      const motivo=field(row,"Passagem de tempo observada");
      btn(row,"Confirmar fim de "+i.intervalo,()=>use({acao:"encerrar_intervalo",uso:i.uso,intervalo:i.intervalo,motivo:motivo.value}));
    }
  }
  let reading=false, again=false;
  OS.refreshMesaEconomia=async()=>{
    if(!box.open || !box.isConnected || !live(s))return;
    if(list.contains(document.activeElement) && document.activeElement.matches("input,textarea,select"))return;
    if(reading){again=true;return;}
    reading=true;try{do{again=false;await refresh();}while(again && live(s) && box.isConnected);}finally{reading=false;}
  };
  box.ontoggle=()=>{if(box.open)OS.refreshMesaEconomia();};
  if(sheet)sheet.onchange=refresh;
  if(selectedInstance)box.open=true;
}

function open(selectedInstance) {
  const s=view; if (!live(s)) return;
  const dialog=el("mesa-attack-review"); if (!dialog.open) dialog.showModal();
  el("mesa-review-title").textContent=s.sheriff?"Painel do Xerife":"Histórico dos ataques";
  el("mesa-review-close").onclick=()=>dialog.close();
  dialog.onclose=()=>{s.editing=null; s.seq++;};
  const form=el("mesa-review-filters"); form.replaceChildren();
  controlesEquipamento(form,s,typeof selectedInstance==="string" && s.sheriff ? selectedInstance : null);
  const token=s.sheriff && field(form,"Combatente (UUID do token)");
  const combat=field(form,"Combate (UUID)"), round=field(form,"Rodada"); round.type="number";round.min=1;
  const status=field(form,"Situação","select"); option(status,"","Todas");
  for (const [k,v] of Object.entries(states)) if (k!=="intervencao" || s.sheriff) option(status,k,v);
  element(form,"button","Filtrar").type="submit";
  s.cursors=[null]; s.page=0; s.filter={};s.editing=null;
  form.onsubmit=e=>{
    e.preventDefault();s.filter={p_combatente:token?.value||null,p_combate:combat.value||null,
      p_rodada:round.value?Number(round.value):null,p_situacao:status.value||null};
    s.page=0;s.cursors=[null];s.editing=null;page(s);
  };
  el("mesa-review-message").textContent="";page(s);
}
async function send(s,name,args) {
  if (!live(s)||s.busy||!s.sheriff) return;
  s.busy=true;
  try {
    let record=pending(s)[0];
    if (record) {
      if (name) {message(s,"Reconcilie o pedido anterior no painel.");return;}
      const op=record.slice(prefix(s).length);
      const res=await rpc("reconciliar_pedido_painel",{p_mesa:active().mesaId,p_op:op});
      if (!live(s)) return;
      if (res.error || res.data?.operacao!==op || typeof res.data.confirmado!=="boolean") throw Error();
      localStorage.removeItem(record);
      message(s,res.data.confirmado?"Operação recuperada do servidor.":"O servidor encerrou o pedido sem aplicá-lo.");
      OS.loadMesaCombat?.();
      return;
    }
    if (!args || !["intervir_ataque","aprovar_reacao_ataque"].includes(name) || args.p_mesa!==active().mesaId) return;
    record=prefix(s)+(args.p_op||args.p_intencao);
    localStorage.setItem(record,"1");
    const res=await rpc(name,args);
    if (!live(s)) return;
    if (res.error) {
      if (!["PT409","42501","55000","22023","22P02"].includes(res.error.code)||/ocupado|concorrente/i.test(res.error.message)) throw Error();
      localStorage.removeItem(record);message(s,"Pedido recusado. "+res.error.message);
    } else {
      if (name==="intervir_ataque" ? res.data?.operacao!==args.p_op : res.data?.result?.opId!==args.p_intencao) throw Error();
      localStorage.removeItem(record);message(s,"Operação confirmada pelo servidor.");OS.loadMesaCombat?.();
    }
  } catch {message(s,"Resposta incerta. Reconcilie o mesmo pedido no painel.");}
  finally {
    if (live(s)) {s.busy=false;s.editing=null;OS.attackConsequences.refresh(active().mesaId); if(el("mesa-attack-review").open) page(s);}
  }
}
function approvalControls(parent,combat,req) {
  const s=view;
  if (!live(s)||!s.sheriff) return;
  const actor=combat.ordem.find(x=>x.token_id===req.combatantId);
  if(!actor) return;
  const target=field(parent,"Alvo da reação de ataque","select");option(target,"","Escolher alvo");
  for(const t of combat.ordem) if(t.owner_type!==actor.owner_type) option(target,t.token_id,(t.display_name||t.nome||"Token")+" · "+t.token_id.slice(-8));
  btn(parent,"Aprovar como ataque",()=>{
    if (!target.value) {message(s,"Escolha o alvo da reação.");return;}
    send(s,"aprovar_reacao_ataque",{p_mesa:active().mesaId,p_combate:combat.id,p_mapa:combat.mapa_id,p_rodada:combat.round,
      p_token:actor.token_id,p_alvo:target.value,p_solicitacao:req.requestId,p_intencao:crypto.randomUUID(),
      p_vcombate:combat.versao,p_vacao:(actor.action_state||actor.actionState)?.version});
  });
  return true;
}
async function details(s,row,parent) {
  if(!live(s))return;
  const seq=++s.seq; s.editing={id:row.resolucao,rev:row.revisao};
  const res=await rpc("ler_resolucao_ataque",{p_mesa:active().mesaId,p_op:row.resolucao});
  if(!live(s)||seq!==s.seq)return;
  parent.replaceChildren();
  if(res.error || !res.data?.resultado){message(s,"Não foi possível ler a resolução.");return;}
  const original=res.data.resultado;
  element(parent,"h3","Resultado mecânico · "+original.classificacao);
  for(const [k,label] of [["total","Total"],["defesa","Defesa original"],["margem","Margem"]]) if(original[k]!=null)element(parent,"p",label+" · "+original[k]);
  for(const [k,label] of [["pericia","Perícia"],["dadoArma","Arma"],["esforco","Esforço"],["mira","Mira"],["modificadores","Modificadores"],["custos","Custos originais"]])
    if(original[k]!=null) element(parent,"p",label+" · "+JSON.stringify(original[k]));
  if(!s.sheriff)return;
  element(parent,"h3","Decisões do Xerife");
  const events=element(parent,"div");
  async function history(before) {
    const rep=await rpc("historico_intervencoes",{p_mesa:active().mesaId,p_resolucao:row.resolucao,p_antes:before});
    if(!live(s)||seq!==s.seq)return;
    if(rep.error){message(s,"Histórico de intervenções indisponível.");return;}
    if(!before && !rep.data.length) element(events,"p","Nenhuma intervenção registrada.");
    for(const e of rep.data) element(events,"p",new Date(e.momento).toLocaleString("pt-BR")+" · "+actions[e.tipo]+" · "+
      e.anterior+" → "+e.vigente+" · revisão "+e.revisao+" · Xerife "+e.xerife+" · "+e.motivo+(e.aviso?" · Aos participantes: "+e.aviso:""));
    if(rep.data.length===25) {const more=btn(events,"Intervenções anteriores",()=>{more.remove();history(rep.data.at(-1).revisao);});}
  }
  history(null);
  const form=element(parent,"form");const kind=field(form,"Intervenção","select");option(kind,"","Escolher");
  const allowed=["anotar"];
  if(["pendente","suspensa","conciliar"].includes(row.vigente))allowed.push("cancelar");
  if(row.vigente==="pendente")allowed.push("suspender");
  if(["pendente","suspensa"].includes(row.vigente))allowed.push("corrigir");
  if(row.vigente==="conciliar")allowed.push("reconhecer_pendente","reconhecer_tratada");
  for(const k of allowed)option(kind,k,actions[k]);
  const reason=field(form,"Justificativa privada (inclua a evidência na conciliação)","textarea"); reason.required=true;reason.maxLength=2000;
  const notice=field(form,"Aviso aos participantes autorizados (opcional)","textarea");notice.maxLength=500;
  kind.required=true;element(form,"button","Registrar decisão").type="submit";
  form.onsubmit=e=>{e.preventDefault(); if(reason.value.trim()&&kind.value)send(s,"intervir_ataque",{
    p_mesa:active().mesaId,p_resolucao:row.resolucao,p_op:crypto.randomUUID(),p_revisao:row.revisao,p_tipo:kind.value,
    p_motivo:reason.value.trim(),p_aviso:notice.value.trim()||null});};
}
async function page(s) {
  if(!live(s))return; const seq=++s.seq, cursor=s.cursors[s.page], parent=el("mesa-review-list");
  const res=await rpc("historico_ataques",{p_mesa:active().mesaId,...s.filter,p_antes:cursor?.momento||null,p_desempate:cursor?.resolucao||null});
  if(!live(s)||seq!==s.seq)return;parent.replaceChildren();
  if(pending(s).length && s.sheriff)btn(parent,"Reconciliar pedido",()=>send(s));
  const history=element(parent,"div");
  const options=s.sheriff ? [["painel","pedidos do painel",null],["cena","gravações de cena",null]] :
    [["ficha","operações da ficha",active().playerFichaId]];
  for (const [resource,label,id] of options) {
    if (resource==="ficha" && !id) continue;
    async function show(after=null) {
      const reply=await rpc("consultar_registros_operacao",{p_mesa:active().mesaId,p_recurso:resource,p_entidade:id,p_apos:after});
      if (!live(s) || s.seq!==seq) return;
      history.replaceChildren();
      if (reply.error || !Array.isArray(reply.data)) {element(history,"p","Consulta indisponível.");return;}
      element(history,"p","Registros para conferência. Sem UUID, o pedido permanece sem associação.");
      if (!reply.data.length) element(history,"p","Nenhum registro visível. A operação pode estar fora do histórico disponível.");
      for (const row of reply.data) element(history,"p",row.tipo+" · "+row.op+
        (row.versao==null ? "" : (resource==="painel" && row.tipo==="aprovação paga" ? " · rodada " : " · versão/revisão ")+row.versao));
      if (reply.data.length===25) btn(history,"Próximos registros",()=>show(reply.data.at(-1).op));
    }
    btn(parent,"Consultar "+label,()=>show());
  }
  if(res.error){message(s,"Consulta recusada. Confira os filtros e a autorização.");return;}
  if(!res.data.itens.length)element(parent,"p","Nenhum ataque encontrado.");
  for(const row of res.data.itens) {
    const section=element(parent,"section");
    element(section,"p",(states[row.classificacao]||row.classificacao)+" · "+(states[row.estado]||row.estado)+" · rodada "+row.rodada+" · revisão "+row.revisao);
    element(section,"p",new Date(row.momento).toLocaleString("pt-BR")+" · "+row.resolucao);
    if(row.atacanteId)element(section,"p","Atacante "+row.atacanteId+" · alvo "+row.alvoId+" · combate "+row.combate);
    if(row.aviso)element(section,"p",row.aviso);
    if(row.vigente==="cancelada" && s.sheriff)element(section,"p","Compensação de custos pendente de política. Consulte os recursos registrados no ataque.");
    if(["acerto_critico","falha_critica"].includes(row.classificacao))element(section,"p","Efeito específico do crítico pendente de definição.");
    const body=element(section,"div");btn(section,"Consultar ataque",()=>details(s,row,body));
  }
  if(s.page)btn(parent,"Anterior",()=>{s.page--;s.editing=null;page(s);});
  if(res.data.mais)btn(parent,"Próxima",()=>{s.cursors[++s.page]=res.data.itens.at(-1);s.editing=null;page(s);});
}
OS.attackReview={open,reset,sync,approvalControls,intents:()=>live(view)?view.intents:[]};
