import { OS } from "./app.js";
import { sameJson } from "./sheetRevision.js";

const active = new Set();
const pendingPrefix = "oeste.6b.pendente.";
const error = message => { OS.showToast?.(message, "error"); return null; };

// A falha de leitura mantém as operações conectadas sob validação do servidor.
OS.refreshIndividual6BProtocol = async function (room, refreshSheet = false) {
  const st = OS.activeMesaState;
  const user = st?.currentUserId;
  if (!room || st?.mesaId !== room || !user) return;
  const request = Symbol();
  st.protocol6BRequest = request;
  st.legacy6BRoom = null;
  st.confirmed6BRoom = null;
  try {
    const response = await OS.getSupabaseClient().rpc("protocolo_6b_ativo", {p_mesa: room});
    if (response.error || st !== OS.activeMesaState || st.mesaId !== room ||
        st.currentUserId !== user || st.protocol6BRequest !== request) return;
    if (response.data === false) {
      st.legacy6BRoom = room;
      return;
    }
    if (response.data === true) st.confirmed6BRoom = room;
    const c = refreshSheet && context();
    if (response.data !== true || !c || active.has(scope(c))) return;
    const latest = await OS.getSupabaseClient().rpc("ler_6b_individual", {p_mesa: room, p_ficha: c.sheet});
    if (!latest.error && current(c) && st.protocol6BRequest === request && !active.has(scope(c)) &&
        latest.data?.ativo && latest.data.ficha === c.sheet &&
        Number(latest.data.versao) > Number(st._ownPlayerSheetDados?.versao6B || 0)) {
      display(c, latest.data.dados);
    }
  } catch { /* Falha de transporte. A mutação continua exigindo RPC. */ }
};

OS.individual6BConnected = function () {
  const st = OS.activeMesaState;
  return !!(st?.mesaId && st.legacy6BRoom !== st.mesaId && !st.gmEditingSheet && !st.isMestre || (!st?.mesaId && OS.activeCharacterMesaId));
};

function context() {
  const st = OS.activeMesaState;
  if (!st?.mesaId || !st.currentUserId || !st.playerFichaId || st.isMestre || st.gmEditingSheet || OS.isReadOnlySheet) return null;
  return {room:st.mesaId, user:st.currentUserId, sheet:st.playerFichaId, visit:OS.mesaSessionKey?.(), st};
}
const scope = c => pendingPrefix+[c.room,c.user,c.sheet].join(".")+".";
const current = c => { const now=context(); return now && now.st===c.st && now.visit===c.visit && scope(now)===scope(c); };

function display(c, data, signalOnly=false) {
  if (!current(c) || !data || Number(data.versao6B || 0)<Number(c.st._ownPlayerSheetDados?.versao6B || 0)) return false;
  const snapshot=c.st._ownPlayerSheetDados || {};
  const previous=OS.sheetSaveBaseline ? OS.sheetSaveBaseline(snapshot) : snapshot;
  if (Number(data.revisaoDinheiro||0)<Number(previous.revisaoDinheiro||0)) return false;
  const form=OS.collectState?.() || {};
  const merged={...data};
  const opened=c.st._playerForm;
  const fields=opened?.visit===c.visit && opened.id===c.sheet ? opened.fields : previous;
  const retained=[];
  // Não transformar a hidratação em edição ou apagar um conflito na releitura.
  for (const [key,value] of Object.entries(form)) {
    if (OS.stash?.guarded() && OS.stash.protectedField(key)) continue;
    if (OS.attackResolution?.enabled() && ["dinheiro","revisaoDinheiro","firstPurchaseDiscountUsed"].includes(key)) continue;
    if (key.startsWith("chamber-") || key.startsWith("fadiga-") || ["versao6B","originalChambers","usedChambers","consumedChambers","damagedChambers","markedChambers","fatigueZeroedChambers","fatigueAbsorbed6B","defenseIndices6B","iniciativa","defesa","hasPerformedInitialReload","activeConditions"].includes(key)) continue;
    if(sameJson(value,fields[key]) || sameJson(value,data[key]))continue;
    if(!sameJson(previous[key],data[key])){
      OS.showMesaToast?.("O mesmo campo mudou. Confira o rascunho antes de sincronizar.",true);
      return false;
    }
    retained.push(key);
    merged[key]=value;
  }
  c.st._ownPlayerSheetDados=structuredClone(data);
  if (c.st._ownPlayerFichaRow?.id===c.sheet) c.st._ownPlayerFichaRow.dados=structuredClone(data);
  const row=c.st.playerSheets?.find(r=>r.id===c.sheet);
  if (row) row.dados=structuredClone(data);
  OS.applyState?.(merged,{readOnlyMode:false});
  if(OS.rememberPlayerForm){
    const next=OS.collectState();
    for(const key of retained)next[key]=fields[key];
    OS.rememberPlayerForm(next);
  }
  if (!signalOnly && c.st.combateAtivo?.ativo && previous.iniciativa!==data.iniciativa) OS.recordNextRoundInitiative?.(c.sheet,data.iniciativa);
  OS.refreshAttackPreparation?.();
  if (previous.versao6B !== data.versao6B) OS.attackConsequences?.refresh(c.room);
  OS.renderMesaFloatingPopups?.();
  return true;
}

// A releitura do canal não inicia comandos nem registra iniciativa no servidor.
OS.applyOwnMesaSnapshot = function (row) {
  const c=context();
  if (!c || active.has(scope(c)) || row.id!==c.sheet || row.usuario_id!==c.user ||
      row.mesa_id!==c.room || !row.dados) return false;
  const data={...row.dados,mesa_id:c.room,freeEdit:false};
  const snapshot=c.st._ownPlayerSheetDados || {};
  const previous=OS.sheetSaveBaseline ? OS.sheetSaveBaseline(snapshot) : snapshot;
  if (JSON.stringify(previous)===JSON.stringify(data)) return true;
  if (!display(c,data,true)) return false;
  const name=data.nome || row.nome_personagem || "Personagem";
  OS.activeCharacterName=name;
  OS.activeCharacterFilename=OS.toCharacterFilename("mesa_"+c.sheet);
  return true;
};

function knownFailure(e) {
  return ["42501","PT409","22023","55000","55P03","40001","PGRST202","42883","23514"].includes(e?.code);
}

// Releitura do inventário após recibo de aquisição ou transferência, inclusive sem mudança de versão do cilindro.
OS.refreshOwnInventoryReceipt = async function (signalOnly=false) {
  const c=context();
  if (!c) return false;
  const request=c.st._inventoryRead=(c.st._inventoryRead||0)+1;
  const latest=await OS.getSupabaseClient().rpc("ler_6b_individual",{p_mesa:c.room,p_ficha:c.sheet});
  return !latest.error && request===c.st._inventoryRead && current(c) && latest.data?.ficha===c.sheet && display(c,latest.data.dados,signalOnly===true);
};

function dispatchIndividual(client,cmd) {
  if (cmd.p_tipo!=="RECARGA") return client.rpc("operar_6b_individual",cmd);
  return client.rpc("recarregar_arma_ficha",{p_mesa:cmd.p_mesa,p_ficha:cmd.p_ficha,p_versao:cmd.p_versao,p_op:cmd.p_op,
    p_arma:cmd.p_args.arma,p_modalidade:cmd.p_args.modalidade,p_combate:cmd.p_combate??null,p_token:cmd.p_token??null,
    p_rodada:cmd.p_rodada??null,p_versao_acao:cmd.p_versao_acao??null,p_versao_combate:cmd.p_args.versaoCombate??null});
}

OS.reloadSheetCartridge = async function(weapon,slot) {
  const c=context(); if (!c) return error("Abra sua ficha na mesa.");
  let regime;
  try { regime=await OS.stash.requireMode(); }
  catch(e){ return error(e.message); }
  if(!current(c))return null;
  if(regime==="traditional"){
    const item=OS.inventoryItems.find(i=>i.id===weapon);
    if(!item?.equipped)return error("Confira a arma equipada.");
    if(c.st.combateAtivo?.ativo && !window.confirm("Iniciar recarga de "+item.name+"? As ações disponíveis serão gastas ou o Xerife deverá atestar as ações cumpridas."))return null;
    const result=await OS.stash.item("recarregar",item,{modalidade:slot});
    if(!current(c))return null;
    if(result && c.st.combateAtivo?.ativo)OS.loadMesaCombat?.();
    if(result?.emCurso)OS.showMesaToast?.("Abra Solicitações no depósito para acompanhar, continuar ou abandonar a recarga.");
    return result;
  }
  const b=c.st.combateAtivo, args={arma:weapon,modalidade:slot};
  const combat={};
  if (b?.ativo) {
    const turn=b.ordem?.[b.turno_atual_idx];
    if (turn?.owner_ref!==c.sheet) return error("Aguarde o turno do combatente.");
    Object.assign(combat,{p_token:turn.token_id,p_combate:b.id,p_rodada:b.round,p_versao_acao:(turn.actionState||turn.action_state)?.version});
    args.versaoCombate=b.versao;
  }
  const result=await OS.commandIndividual6B("RECARGA",[],args,combat);
  if (result && current(c)) OS.loadMesaCombat?.();
  return result;
};

async function reconcile(c,client,key) {
  const cmd=JSON.parse(localStorage.getItem(key));
  if (!cmd || cmd.p_mesa!==c.room || cmd.p_ficha!==c.sheet || key!==scope(c)+cmd.p_op) throw Error("Pedido pendente incompatível.");
  const read=await client.rpc("ler_6b_individual",{p_mesa:c.room,p_ficha:c.sheet,p_op:cmd.p_op});
  if (read.error || !current(c)) throw Error(read.error?.message || "A sessão mudou.");
  if (!read.data?.recibo) {
    // A leitura pode anteceder o commit de uma solicitação ainda em trânsito.
    // A reemissão preserva o UUID, as versões e todos os parâmetros.
    const retry=await dispatchIndividual(client,cmd);
    if (retry.error && !knownFailure(retry.error)) throw Error(retry.error.message);
    if (retry.error && ["55P03","40001"].includes(retry.error.code)) throw Error("Operação concorrente. Reconcilie novamente.");
    const latest=await client.rpc("ler_6b_individual",{p_mesa:c.room,p_ficha:c.sheet,p_op:cmd.p_op});
    if (latest.error || !current(c)) throw Error("Não foi possível reconciliar o 6B.");
    if (latest.data?.recibo?.opId !== cmd.p_op) {
      if (!retry.error || !Number.isSafeInteger(latest.data?.versao) || latest.data.versao <= cmd.p_versao)
        throw Error("Pedido sem recibo. Mantenha o identificador e reconcilie novamente.");
      // A versão avançou sem este recibo. Uma entrega tardia do pedido original será recusada.
      display(c,latest.data.dados);
      localStorage.removeItem(key);
      throw Error("O servidor confirmou outra versão do 6B. Este pedido não foi aplicado.");
    }
    display(c,latest.data.dados);
  } else {
    if (read.data.recibo.opId!==cmd.p_op || read.data.recibo.mesa!==c.room || read.data.recibo.ficha!==c.sheet)
      throw Error("Identidade do recibo divergente.");
    display(c,read.data.dados);
  }
  localStorage.removeItem(key);
}

OS.reconcileIndividual6B = async function () {
  const c=context(), client=OS.getSupabaseClient?.();
  if (!c || !client || active.has(scope(c))) return;
  active.add(scope(c));
  try {
    for (const key of Object.keys(localStorage).filter(k=>k.startsWith(scope(c)))) await reconcile(c,client,key);
  } catch (e) {error(e.message || "Reconciliação pendente.");}
  finally {active.delete(scope(c));}
};

OS.commandIndividual6B = async function (tipo, indices=[], args={}, combat={}, expected) {
  const c=context(), client=OS.getSupabaseClient?.();
  if (!c || !client) return error("Abra a ficha na mesa e restabeleça a conexão para alterar o 6B.");
  if(OS.stash?.pending())return error("Concilie a operação do depósito.");
  const prefix=scope(c);
  if (active.has(prefix)) return error("Uma operação do 6B está em andamento.");
  active.add(prefix);
  try {
    const keys=Object.keys(localStorage).filter(k=>k.startsWith(prefix));
    if (keys.length) {
      for (const key of keys) await reconcile(c,client,key);
      return error("Pedido anterior reconciliado. Confira o estado antes de escolher uma nova ação.");
    }
    const version=expected ?? Number(c.st._ownPlayerSheetDados?.versao6B || 0);
    const cmd={p_mesa:c.room,p_ficha:c.sheet,p_versao:version,p_op:crypto.randomUUID(),p_tipo:tipo,p_indices:indices.slice(),p_args:args,...combat};
    const key=prefix+cmd.p_op;
    localStorage.setItem(key,JSON.stringify(cmd));
    const res=await dispatchIndividual(client,cmd);
    if (res.error) {
      if (knownFailure(res.error)) localStorage.removeItem(key);
      if (res.error.code==="PT409" && current(c)) {
        const latest=await client.rpc("ler_6b_individual",{p_mesa:c.room,p_ficha:c.sheet});
        if (!latest.error) display(c,latest.data.dados);
      }
      return error(res.error.message || "O servidor recusou a operação.");
    }
    if (!current(c) || res.data?.opId!==cmd.p_op || res.data?.ficha!==c.sheet || res.data?.mesa!==c.room) return error("Resposta pendente de reconciliação.");
    const latest=await client.rpc("ler_6b_individual",{p_mesa:c.room,p_ficha:c.sheet,p_op:cmd.p_op});
    if (latest.error || latest.data?.recibo?.opId!==cmd.p_op || !current(c)) return error("Recibo pendente de reconciliação.");
    const priorWounds=c.st._ownPlayerSheetDados?.damagedChambers || [];
    const newWounds=(res.data.alteracoes.damagedChambers || []).filter(i=>!priorWounds.includes(i)).length;
    const applied=display(c,latest.data.dados);
    localStorage.removeItem(key);
    if (!applied || res.data.replay || latest.data.versao!==res.data.versao) return error("O estado mudou. O recibo foi reconciliado.");
    if (newWounds) OS.onCharacterDamageSuffered?.(newWounds);
    return res.data;
  } catch (e) {
    return error(e.message || "Operação incerta. Reconcilie o pedido ao reconectar.");
  } finally { active.delete(prefix); }
};

// Somente o comando explícito de ataque usa este contrato. COM-17 nunca o invoca.
OS.consumeForIndividualAttack = function (indices,version,weaponId,slot) {
  const c=context(); if (!c) return Promise.resolve(error("Atacante sem ficha vinculada."));
  const b=c.st.combateAtivo;
  if (!b?.ativo) return OS.commandIndividual6B("CONSUMO",indices,
    ["arma_curta","arma_longa"].includes(slot) ? {arma:weaponId,modalidade:slot} : {}, {}, version);
  const item=b.ordem?.[b.turno_atual_idx], action=item?.actionState || item?.action_state;
  if (!item || item.owner_type!=="player" || item.owner_ref!==c.sheet || !Number.isInteger(action?.version) || !Number.isInteger(b.versao))
    return Promise.resolve(error("Turno ou versão da ação incompatível."));
  return OS.commandIndividual6B("ATAQUE",indices,{versaoCombate:b.versao,arma:weaponId,modalidade:slot},{p_combate:b.id,p_token:item.token_id,p_rodada:b.round,p_versao_acao:action.version},version);
};
