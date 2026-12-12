import { OS } from "./app.js";
import { validateDamageChoice } from "./rules/vitalityRules.js";

const labels = { acerto: "Acerto", acerto_critico: "Acerto crítico", falha: "Falha", falha_critica: "Falha crítica" };
const statuses = { pendente: "Aguardando o defensor", impedida: "Escolha impedida", confirmada: "Ferimento confirmado", sem_dano: "Sem ferimento" };
Object.assign(statuses,{suspensa:"Suspensa pelo Xerife",cancelada:"Cancelada pelo Xerife",conciliar:"Aguardando conciliação",tratada:"Tratada anteriormente",incompativel:"Registro incompatível"});
const byId = id => document.getElementById(id);
function scope() {
  const m = OS.activeMesaState;
  return m?.mesaId && m.currentUserId ? [m.mesaId, m.currentUserId, m.isMestre ? "gm" : "jogador"].join(".") : "";
}
function initial() {
  return { scope: "", rows: [], cursors:[null], next:null, pendingCount:null, read: 0, busy: false, available: false, enabled: false, choice: null, message: "" };
}
let view = initial();
const live = s => s === view && !!s.scope && scope() === s.scope;
const prefix = s => "oeste.ferimento." + s.scope + ".";
function saved(s) {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix(s)));
}
export function choiceValid(row, choice) {
  const v = row?.vitalidade;
  return row?.recebido === true && row.estado === "pendente" && !!v && !!choice &&
    choice.id === row.resolucao && choice.source === v.origem && choice.version === v.versao && choice.revision === row.revisao &&
    validateDamageChoice(v.total, v.feridas, 1, [choice.index]).ok;
}
function reset() {
  OS.attackReview?.reset();
  view = initial();
  const dialog = byId("mesa-wound-dialog");
  if (dialog?.open) dialog.close();
  paint();
}
function offline() {
  OS.attackReview?.reset();
  view.read++;
  view.rows = []; view.available = false; view.choice = null;
  view.message = view.enabled ? "Conexão interrompida. Reconecte para consultar os ferimentos." : "";
  paint();
}
async function refresh(room) {
  if (!scope() || room !== OS.activeMesaState.mesaId) return;
  if (view.scope !== scope()) { reset(); view.scope = scope(); }
  const s = view, seq = ++s.read;
  try {
    const client=OS.getSupabaseClient(), cursor=s.cursors.at(-1);
    let reply=await client.rpc("listar_consequencias_ataque",{p_mesa:room,p_antes:cursor?.momento||null,p_desempate:cursor?.resolucao||null,p_limite:25});
    if (["PGRST202","42883"].includes(reply.error?.code) && live(s) && seq===s.read) {
      reply=await client.rpc("listar_consequencias_ataque",{p_mesa:room});
    }
    if (!live(s) || seq !== s.read) return;
    if (reply.error) {
      if (["PGRST202","42883"].includes(reply.error.code) && !saved(s).length && !s.enabled) return;
      throw Error();
    }
    if (!s.available && !saved(s).length) s.message = "";
    s.available = true; s.enabled = reply.data.ativo; s.rows = reply.data.itens;
    s.pageSize=s.rows.length;
    s.pendingCount=reply.data.aConfirmar??null;
    s.next=reply.data.mais ? s.rows.at(-1) : null;
    s.com20 = reply.data.com20 === true && s.enabled;
    if (s.com20) {
      s.sheriff=reply.data.xerife===true;
      await OS.attackReview?.sync(room,s.sheriff);
      if(!live(s) || seq!==s.read)return;
      // Reconsultar apenas os resultados ausentes da fila e necessários nesta sessão.
      const wanted = new Set(saved(s).map(key=>JSON.parse(localStorage.getItem(key)).p_resolucao));
      const last = OS.attackResolution?.currentId?.();
      if (last) wanted.add(last);
      for (const id of wanted) {
        if (s.rows.some(r=>r.resolucao===id)) continue;
        const one = await OS.getSupabaseClient().rpc("historico_ataques",{p_mesa:room,p_resolucao:id});
        if (!live(s) || seq!==s.read) return;
        if (one.error) throw Error();
        if (one.data.itens[0]) s.rows.push(one.data.itens[0]);
      }
    } else OS.attackReview?.reset();
    if (s.choice && !choiceValid(s.rows.find(r => r.resolucao === s.choice.id), s.choice)) {
      s.choice = null; s.message = "A vitalidade ou a autorização mudou. Confira a situação atual.";
    }
    for (const key of saved(s)) {
      const cmd = JSON.parse(localStorage.getItem(key));
      const row = s.rows.find(r => r.resolucao === cmd.p_resolucao);
      if (row?.estado === "confirmada") {
        localStorage.removeItem(key);
        s.message = row.confirmacao === cmd.p_confirmacao ? "Confirmação recuperada do servidor." : "Ferimento já confirmado em outra operação.";
      } else if (row && ["cancelada","tratada"].includes(row.estado)) {
        localStorage.removeItem(key); s.message="Pedido reconciliado. A consequência está "+row.estado+".";
      }
    }
  } catch {
    if (!live(s) || seq !== s.read) return;
    s.rows = []; s.choice = null; s.available = false; s.com20=false; OS.attackReview?.reset(); s.message = "Leitura indisponível. Atualize para reconciliar os pedidos.";
  } finally {
    if (live(s) && seq === s.read) { paint(); OS.attackResolution?.paint(); }
  }
}
async function send(row, retryKey) {
  const s = view;
  if (!live(s) || s.busy || !s.available || !s.enabled) return;
  const room = OS.activeMesaState.mesaId;
  s.busy = true;
  let key;
  try {
    let cmd;
    if (retryKey) {
      // Uma releitura pode encontrar o commit após perda da resposta.
      await refresh(room);
      if (!live(s) || !s.available || !s.enabled || !localStorage.getItem(retryKey)) return;
      key = retryKey; cmd = JSON.parse(localStorage.getItem(key));
      if (cmd.p_mesa !== room || key !== prefix(s) + cmd.p_confirmacao) throw Error();
    } else {
      if (saved(s).length || !choiceValid(row, s.choice)) return;
      cmd = { p_mesa: room, p_resolucao: row.resolucao, p_confirmacao: crypto.randomUUID(),
        p_origem: s.choice.source, p_versao: s.choice.version, p_posicao: s.choice.index,
        ...(row.revisao!=null ? {p_revisao:row.revisao} : {}) };
      key = prefix(s) + cmd.p_confirmacao;
      localStorage.setItem(key, JSON.stringify(cmd));
    }
    s.choice = null; s.message = "Aguardando confirmação do servidor."; paint();
    const {data, error} = await OS.getSupabaseClient().rpc("confirmar_consequencia_ataque", cmd);
    if (!live(s)) return;
    if (error) {
      if (retryKey || !["PT409","40001","42501","22023","55000"].includes(error.code) || /ocupado|lock/i.test(error.message)) throw Error();
      localStorage.removeItem(key); s.message = "Confirmação recusada. " + error.message;
    } else {
      if (data?.resolucao !== cmd.p_resolucao || data.confirmacao !== cmd.p_confirmacao) throw Error();
      localStorage.removeItem(key); s.message = "Ferimento confirmado pelo servidor.";
      if (OS.activeMesaState.isMestre) OS.refreshInstanceOwn6B?.();
      else OS.refreshIndividual6BProtocol?.(room, true);
    }
  } catch {
    if (live(s)) s.message = "Confirmação incerta. Consulte o servidor antes de escolher outra posição.";
  } finally {
    if (live(s)) { await refresh(room); if (live(s)) { s.busy = false; paint(); } }
  }
}
function button(parent, label, click, disabled = false, style = "btn btn-secondary btn-small") {
  const el = document.createElement("button");
  el.type = "button"; el.className = style; el.textContent = label; el.disabled = disabled;
  el.onclick = click; parent.append(el); return el;
}
function line(parent, value) {
  const el = document.createElement("p"); el.textContent = value; parent.append(el);
}
function paint() {
  const box = byId("mesa-attack-consequences"), dialog = byId("mesa-wound-dialog"), list = byId("mesa-wound-list");
  if (!box || !dialog || !list) return;
  box.replaceChildren(); list.replaceChildren();
  const s = view;
  box.hidden = !live(s) || !(s.com20 || s.rows.length || s.message || saved(s).length);
  if (box.hidden) { if (dialog.open) dialog.close(); return; }
  const pending = s.rows.filter(r => r.recebido && ["pendente","impedida"].includes(r.estado));
  const count=s.available ? (s.pendingCount??pending.length) : 0;
  const title = count ? "Ferimentos a confirmar (" + count + ")" : "Consequências dos ataques";
  button(box, title, () => { if (!dialog.open) dialog.showModal(); paint(); refresh(OS.activeMesaState.mesaId); });
  if (s.com20) button(box, s.sheriff ? "Painel do Xerife" : "Histórico dos ataques", () => OS.attackReview.open());
  byId("mesa-wound-close").onclick = () => dialog.close();
  dialog.onclose = () => { s.choice = null; };
  if (!dialog.open) return;
  if (s.message) line(list, s.message);
  button(list, "Atualizar", () => refresh(OS.activeMesaState.mesaId), s.busy);
  function navigate(forward) {
    if (forward) s.cursors.push(s.next); else s.cursors.pop();
    s.choice=null; s.rows=[]; s.next=null; s.available=false;
    paint(); refresh(OS.activeMesaState.mesaId);
  }
  if (s.cursors.length>1) button(list,"Página anterior",()=>navigate(false),s.busy);
  if (s.available && s.next) button(list,"Próxima página",()=>navigate(true),s.busy);
  const keys = saved(s);
  for (const key of keys) button(list, "Reconciliar pedido " + key.slice(-8), () => send(null,key), s.busy || !s.available || !s.enabled);
  // As releituras individuais após a página servem ao recibo e à resolução em exibição.
  for (const r of s.rows.slice(0,s.pageSize)) {
    const item = document.createElement("section"); list.append(item);
    line(item, (r.recebido ? "Ataque recebido" : "Ataque realizado") + " · " + labels[r.classificacao] + " · " + statuses[r.estado]);
    line(item, r.resolucao + " · " + new Date(r.momento).toLocaleString("pt-BR"));
    if (r.atacante) line(item, "Atacante · " + r.atacante);
    if (r.motivo) line(item, r.motivo);
    if (r.aviso) line(item, r.aviso);
    if (r.revisao>0) line(item, "Revisão da consequência · "+r.revisao);
    if (r.criticoPendente) line(item, "Consequência específica do crítico pendente de decisão.");
    const v = r.vitalidade;
    if (v?.defensor) line(item, "Defensor · " + v.defensor);
    if (v?.motivo) line(item, v.motivo);
    if (!v || r.estado !== "pendente") continue;
    line(item, "Escolha uma posição intacta para receber um ponto de dano.");
    for (let index = 0; index < v.total; index++) {
      const wounded = v.feridas.includes(index);
      const chosen = s.choice?.id === r.resolucao && s.choice.index === index;
      const el = button(item, "#" + (index + 1) + (wounded ? " ferida" : chosen ? " selecionada" : " intacta"), () => {
        s.choice = { id: r.resolucao, index, version: v.versao, source: v.origem, revision:r.revisao }; paint();
      }, wounded || s.busy || !!keys.length, "scene-chamber-pill" + (wounded ? " is-damaged" : ""));
      el.setAttribute("aria-pressed", String(chosen));
    }
    button(item, "Confirmar ferimento", () => send(r), s.busy || !!keys.length || !choiceValid(r,s.choice));
  }
}
OS.attackConsequences = { refresh, reset, offline, find: id => live(view) && view.rows.find(r => r.resolucao === id) };
