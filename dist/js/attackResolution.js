import { OS } from "./app.js";

export function resolutionRequest(p, sight = false) {
  if (!p?.valid || !p.attacker || !p.target || !p.mode ) return null;
  const player=p.attacker.type==="player" && p.target.type==="creature" && p.pool==="ficha";
  const sheriff=p.attacker.type==="creature" && p.target.type==="player" && ["aberto","instancia"].includes(p.pool);
  const fixed=sheriff && p.mode.kind==="fixo";
  if ((!player && !sheriff) || (sheriff && !Number.isSafeInteger(p.versions.scene)) ||
      (!p.opportunityId && !p.intentId && p.turn!==p.attacker.tokenId) || (p.opportunityId && p.mode.slot!=="corpo_a_corpo") || (!fixed && !["desarmado","arma"].includes(p.mode.kind)) ||
      (!p.indices.length && p.pool!=="aberto") ||
      (p.mode.kind!=="desarmado" && !/^([1-9][0-9]?)?d(4|6|8|10|12)(\+([1-9][0-9]?)?d(4|6|8|10|12))*([+-][0-9]{1,3})?$/i.test(String(p.mode.weaponDie).replace(/\s+/g,"").replace(/\(min1\)$/i,""))) ||
      (!fixed && p.mode.slot!=="corpo_a_corpo" && ((!p.mode.inexhaustible && !(p.mode.ammo>0)) || !["short_firearm","long_firearm","bow_or_crossbow"].includes(p.mode.weaponKind))) ||
      (p.aim.status==="active" && !p.aim.compatible)) return null;
  return {mapa:p.mapId, combate:p.combatId, rodada:p.round, atacante:p.attacker.tokenId, alvo:p.target.tokenId,
    ficha:player ? p.attacker.entityId : p.target.entityId, instancia:player ? p.target.entityId : p.attacker.entityId,
    ...(sheriff ? {fonte:p.pool,versaoCena:p.versions.scene} : {}), ...(p.opportunityId ? {oportunidade:p.opportunityId} : {}),
    ...(p.reservationId ? {reserva:p.reservationId} : {}), ...(p.intentId ? {intencao:p.intentId} : {}), arma:p.mode.weaponId, modalidade:p.mode.slot,
    indices:[...p.indices], versao6B:p.versions.pool ?? 0, versaoCombate:p.versions.combat,
    versaoAcao:p.versions.action, posicoes:[p.attacker.x,p.attacker.y,p.target.x,p.target.y], linhaDeVisao:sight};
}

const scope = () => {
  const s = OS.activeMesaState;
  return s?.mesaId && s.currentUserId ? [s.mesaId,s.currentUserId,s.isMestre ? "gm" : "player"].join(".") : "";
};
const prefix = s => "oeste.ataque.pendente."+s+".";
const pending = s => Object.keys(localStorage).filter(k=>k.startsWith(prefix(s))).sort();
const state = {scope:"",active:false,busy:false,result:null,message:"",read:0};
const live = s => !!s && state.scope === s && scope() === s;
const classification = {acerto:"Acerto",falha:"Falha",acerto_critico:"Acerto crítico",falha_critica:"Falha crítica"};

function paint() {
  const box = document.getElementById("mesa-attack-resolution");
  if (!box) return;
  box.replaceChildren();
  box.hidden = !live(state.scope) || !(state.active || state.message || state.result);
  if (box.hidden) return;
  function line(text) {
    const div=document.createElement("div");
    div.textContent=text;
    box.append(div);
  }
  if (state.message) line(state.message);
  const r=state.result;
  if (r) {
    line((r.perspectiva==="defensor" ? "Ataque recebido" : "Ataque confirmado")+" · "+(classification[r.classificacao] || r.classificacao)+(r.total!=null ? " · Total "+r.total : ""));
    line("Operação "+r.operacao+" · Rodada "+r.rodada+" · "+new Date(r.confirmadoEm).toLocaleString("pt-BR"));
    for (const [k,label] of [["pericia","Perícia"],["dadoArma","Arma"],["esforco","Esforço"],["mira","Mira"]]) {
      if (r[k]) line(label+" ("+(r[k].expressao || "d"+r[k].lados)+") · "+r[k].faces.join(" + ")+(r[k].ajuste ? " · ajuste "+r[k].ajuste : ""));
      if (k==="pericia" && r[k]?.candidatos?.length>1) line("Dados de perícia · "+r[k].candidatos.map(d=>"d"+d.lados+" ("+d.faces.join(" + ")+")").join(" · "));
    }
    if (r.mira?.elevacao) line("Posição elevada · +"+r.mira.elevacao);
    if (r.valores?.length) line("6B · "+r.valores.join(" + "));
    for (const b of r.modificadores || []) line(b.nome+" · "+b.valor);
    if (r.defesa != null) line("Defesa "+r.defesa+" · Margem "+r.margem);
    const consequence = OS.attackConsequences?.find(r.operacao);
    if (consequence?.estado === "confirmada") line("Ferimento confirmado pelo defensor.");
    else if (["cancelada","tratada","conciliar","suspensa","incompativel"].includes(consequence?.estado)) line("Consequência · " + consequence.estado);
    else if (consequence?.estado === "impedida") line("Confirmação impedida. Consulte a situação na mesa.");
    else if (r.consequencia === "pendente") line("Aguardando a confirmação do ferimento pelo defensor.");
    if (r.classificacao === "acerto_critico") line("Consequência específica do crítico pendente de decisão.");
  }
  if (pending(state.scope).length) {
    const button=document.createElement("button");
    button.type="button"; button.className="btn btn-secondary btn-small";
    button.textContent="Reconciliar ataque"; button.disabled=state.busy;
    button.addEventListener("click",()=>send(null));
    box.append(button);
  }
}

function record(r) {
  if (!state.result || r.confirmadoEm >= state.result.confirmadoEm) {
    const changed = state.result?.operacao !== r.operacao;
    state.result=r;
    if (changed) OS.attackConsequences?.refresh(OS.activeMesaState.mesaId);
  }
}

function reset() {
  OS.attackConsequences?.reset();
  Object.assign(state,{scope:"",active:false,busy:false,result:null,message:"",read:state.read+1});
  paint();
}

async function refresh(room) {
  const s=scope();
  if (!s || OS.activeMesaState.mesaId !== room) return;
  if (state.scope !== s) { reset(); state.scope=s; }
  const sequence=++state.read;
  await OS.attackConsequences?.refresh(room);
  if(!live(s) || sequence!==state.read)return;
  const client=OS.getSupabaseClient();
  try {
    const reply=await client.rpc("ler_resolucao_ataque",{p_mesa:room});
    if (!live(s) || sequence!==state.read) return;
    if (reply.error) {
      state.active=false;
      state.result=null;
      if (pending(s).length) state.message="Operação em reconciliação. A leitura do servidor está indisponível.";
      return;
    }
    const change=state.active!==reply.data.ativo;
    state.active=reply.data.ativo;
    if (reply.data.resultado) record(reply.data.resultado);
    else if (!state.busy) state.result=null;
    if (!state.busy) {
      for (const key of pending(s)) {
        const op=key.slice(prefix(s).length);
        const read=await client.rpc("ler_resolucao_ataque",{p_mesa:room,p_op:op});
        if (!live(s) || sequence!==state.read || state.busy) return;
        if (!read.error && read.data?.resultado?.operacao===op) {
          localStorage.removeItem(key); record(read.data.resultado); state.message="Resultado recuperado.";
        } else state.message="Operação em reconciliação. Confira o pedido pendente.";
      }
    }
    if (change) OS.renderMesaCombat?.();
  } catch {
    if (live(s) && sequence===state.read) state.active=false;
  } finally {if (live(s)) paint();}
}

async function send(p) {
  const s=scope();
  if (!live(s) || state.busy || (p && !state.active)) return false;
  const room=OS.activeMesaState.mesaId;
  state.busy=true; state.message="Aguardando confirmação do servidor."; paint();
  try {
    const client=OS.getSupabaseClient();
    const keys=pending(s);
    let key=keys[0], cmd;
    if (key) {
      if (p) {state.message="Reconcilie o ataque pendente antes de preparar outro.";return false;}
      cmd=JSON.parse(localStorage.getItem(key));
      if (cmd.p_mesa!==room || key!==prefix(s)+cmd.p_op) throw Error("Pedido pendente inconsistente.");
      const read=await client.rpc("ler_resolucao_ataque",{p_mesa:room,p_op:cmd.p_op});
      if (!live(s)) return false;
      if (read.error) throw Error();
      if (read.data?.resultado?.operacao===cmd.p_op) {
        record(read.data.resultado); localStorage.removeItem(key); state.message="Resultado recuperado."; return true;
      }
    } else {
      if (!p || p.mesaId!==room) return false;
      const useAim=p.aim.status==="active";
      const request=resolutionRequest(p,useAim);
      if (!request) {state.message="Modalidade ainda não suportada.";return false;}
      if (useAim && !window.confirm("O atirador tem linha de visão para este alvo?")) {
        state.message="Resolução cancelada."; return false;
      }
      cmd={p_mesa:room,p_op:crypto.randomUUID(),p_pedido:request};
      key=prefix(s)+cmd.p_op;
      localStorage.setItem(key,JSON.stringify(cmd));
    }
    const {data,error}=await client.rpc("resolver_ataque",cmd);
    if (!live(s)) return false;
    if (error) {
      // Uma resposta de conflito ao reenvio pode anteceder o commit do pedido original.
      if (!p ||
          !["PT409","22023","42501","55000","40001","55P03","PGRST202","42883"].includes(error.code)) throw Error();
      localStorage.removeItem(key);
      const reason=/muniç|aç[ãõ]|posiç|dispon.ve/i.test(error.message) ? "Recurso indisponível" :
        error.code==="PT409" ? "Conflito de versão" : "Ataque recusado";
      state.message=reason+" · "+error.message; return false;
    }
    if (data?.operacao!==cmd.p_op) throw Error();
    const committed=await client.rpc("ler_resolucao_ataque",{p_mesa:room,p_op:cmd.p_op});
    if (!live(s) || committed.error || committed.data?.resultado?.operacao!==cmd.p_op) throw Error();
    localStorage.removeItem(key); record(committed.data.resultado);
    state.message=data.recuperado || !p ? "Resultado recuperado." : "Resolução confirmada pelo servidor.";
    return true;
  } catch {
    if (live(s)) state.message="Confirmação indisponível. Reconcilie o pedido antes de outro ataque.";
    return false;
  } finally {
    if (live(s)) {
      state.busy=false; paint();
      if (OS.activeMesaState.isMestre) {
        OS.refreshInstanceOwn6B?.();
      } else OS.refreshIndividual6BProtocol?.(room,true);
      OS.loadMesaCombat?.();
    }
  }
}

OS.attackResolution={enabled:()=>live(state.scope) && state.active, supports:p=>!!resolutionRequest(p),submit:send,refresh,reset,paint,currentId:()=>live(state.scope) && state.result?.operacao};

