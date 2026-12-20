import { OS } from "./app.js";

// Keep only opaque, in-memory destination keys and completion results.
// A previous completion must never clear a newer failure.
const pending = new Set();
const failures = new Set();
const latest = new Map();
export function observeSave(key, request, confirmed = result => result === true) {
  const operation = Promise.resolve(request);
  const token = {};
  latest.set(key, token);
  const finish = ok => {
    // If a newer write already completed, its result may have just been
    // overwritten. Require another confirmed save to remove that ambiguity.
    if (!ok || !latest.has(key)) failures.add(key);
    if (latest.get(key) === token) {
      if (ok) failures.delete(key);
      latest.delete(key);
    }
    pending.delete(observer);
  };
  const observer = operation.then(value => finish(confirmed(value)), () => finish(false));
  pending.add(observer);
  return operation;
}

export function sheetKey() {
  const room = OS.activeMesaState;
  const edit = room?.gmEditingSheet;
  if (edit?.customId) return "custom/" + edit.customId;
  return room?.mesaId
    ? ["room", room.mesaId, room.currentUserId, edit?.mesaNpcId || edit?.instanceId || room.playerFichaId].join("/")
    : "local/" + (OS.activeCharacterFilename || "");
}

export function cacheResult(key, ok) {
  if (ok) failures.delete("cache/" + key);
  else failures.add("cache/" + key);
}

// Only explicitly reviewed STABLE RPCs on this Supabase origin are reads.
// Some other functions named ler_* can reconcile state and must stay guarded.
const readOnlyRpc = new Set([
  "listar_mesas_acessiveis", "obter_mapa_publico", "obter_cena_publica",
  "consultar_registros_operacao", "ler_6b_individual", "ler_municao_sobrenatural",
  "listar_consequencias_ataque", "plat02_ler_stash", "plat02_inventario", "plat02_historico", "plat02_estado_autor"
]);

// Block handoff during other Supabase mutations, uploads and session renewals.
// HTTP completion alone never confirms a sheet save. Its own promise does.
export function observeFetch(input, options) {
  const method = (options?.method || input?.method || "GET").toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return fetch(input, options);
  if (handoff) return Promise.reject(blocked("UPDATE_HANDOFF", "Aguarde o término da atualização."));
  const response = fetch(input, options);
  const url = new URL(input?.url || input, location.href);
  const rpc = /^\/rest\/v1\/rpc\/([a-z_0-9]+)$/.exec(url.pathname);
  if (method === "POST" && rpc && readOnlyRpc.has(rpc[1]) &&
      url.origin === new URL(OS.SUPABASE_URL).origin) return response;
  const auth = url.pathname.startsWith("/auth/");
  const done = () => pending.delete(observer);
  const observer = response.then(async result => {
    if (auth) return;
    // A fetch resolves at headers. Hold the barrier until the response body
    // is complete, without consuming the client's own stream.
    if (result.status >= 500) {
      // PostgREST may map a NOWAIT rollback to HTTP 500. Only the explicit
      // database error on this project's REST endpoint proves rejection.
      if (url.origin === new URL(OS.SUPABASE_URL).origin && url.pathname.startsWith("/rest/v1/")) {
        const rejection = await result.clone().json();
        if (rejection?.code === "55P03" || rejection?.code === "PT409") return;
      }
      throw Error("Indeterminate write");
    }
    if (result.body) await result.clone().body.pipeTo(new WritableStream());
  }).then(done, () => {
    // A generic transport failure has no business key. Never infer its outcome
    // from some other request succeeding, and never replay a mutation here.
    // PLAT-02 mantém a barreira pelo UUID local até conciliar o próprio recibo.
    const tracked = rpc && url.origin === new URL(OS.SUPABASE_URL).origin &&
      ["plat02_movimentar","plat02_acesso","plat02_pessoal","plat02_recibo"].includes(rpc[1]);
    if (!auth && !tracked) failures.add("unknown-transport");
    done();
  });
  pending.add(observer);
  return response;
}

class UpdateBlock extends Error {}
function blocked(code, message) {
  return Object.assign(new UpdateBlock(message), {code});
}

function activity() {
  const room = OS.activeMesaState;
  const visible = id => document.getElementById(id)?.getClientRects().length;
  if (OS._loginInProgress) return blocked("AUTH_BUSY","Aguarde a conclusão do login.");
  if (OS.hasPendingMesaNotes?.()) return blocked("NOTES","Confirme as notas da mesa.");
  if (room?.mesaId || room?.gmEditingSheet || visible("ficha") || visible("mesa-screen") ||
      !(visible("home-screen") || visible("login-screen")))
    return blocked("PROFILE_BUSY","Conclua a edição e volte ao menu ou à tela de login.");
  if (document.querySelector(".modal-overlay.open, dialog[open]:not(#os-update)"))
    return blocked("MODAL","Feche a janela de edição para continuar.");
}
export function atRest() {
  return !activity();
}
export function updateBlockMessage(error) {
  return error instanceof UpdateBlock ? error.message : undefined;
}

const marker = /^oeste\.(?:(?:6b|ataque|tracker|instancia|cena)\.pendente|intervencao|ferimento|equipamento|conjunto)\./;
export function assertSafe() {
  const room = OS.activeMesaState || {};
  if (failures.has("unknown-transport")) throw Error("Unknown transport");
  const busy=activity();
  if(busy)throw busy;
  if(pending.size || OS.saveTimer || room._pendingPlayerSheetUpsert || OS.stash?.busy())
    throw blocked("WRITING","Há gravação ou envio em curso. Aguarde a conclusão.");
  if(room.deliveryTask || room.deliveryError)
    throw blocked("DELIVERY","Há uma entrega em curso ou sem confirmação. Confira a mesa.");
  if(room.sceneVersionConflict)throw blocked("SCENE_CONFLICT","Resolva o conflito da cena na mesa.");
  if(room.sceneSaveTimer || room.sceneWrite || room._isFlushingSceneRemote ||
     room.isDraggingLocal || Object.keys(room.pendingLocalTokenUpdates || {}).length)
    throw blocked("SCENE_BUSY","Conclua a gravação da cena e das posições.");
  let local, session;
  try {
    local=Object.keys(localStorage);
    session=Object.keys(sessionStorage);
  } catch {
    throw blocked("PROFILE_STORAGE","Não foi possível conferir o armazenamento deste perfil.");
  }
  const stash=local.filter(key=>key.startsWith("oeste.plat02.pendente."));
  if(stash.length){
    const user=OS.authSession?.userId;
    if(user && !stash.some(key=>key.startsWith("oeste.plat02.pendente."+user+".")))
      throw blocked("STASH_PROFILE","O perfil atual não pode conciliar o envio do depósito. Volte à conta de origem.");
    throw blocked("STASH_PENDING","Envio do depósito sem desfecho neste perfil. Consulte o recibo na conta de origem.");
  }
  if(local.some(key=>marker.test(key)) || session.some(key=>key.startsWith("os_pending_aim_consume_")))
    throw blocked("OP_PENDING","Operação de mesa sem desfecho neste perfil. Concilie na conta de origem.");
  if(failures.size){
    if([...failures].some(k=>k.startsWith("cache/") || k.startsWith("payload/")))
      throw blocked("LOCAL_SAVE","Arquivo ou rascunho local sem confirmação. Confira o armazenamento e salve novamente.");
    throw blocked("SAVE_UNCONFIRMED","Gravação sem confirmação. Revise e salve novamente na conta de origem.");
  }
}

export async function confirmSaves() {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(blocked("SAVE_TIMEOUT","A gravação ainda não terminou. Aguarde e confira a sincronização.")), 30000);
  });
  try {
    while (pending.size) await Promise.race([Promise.all([...pending]), limit]);
    assertSafe();
  } finally {
    clearTimeout(timer);
  }
}

let handoff = false;
export function handingOff() { return handoff; }

// Acquire synchronously in the same turn as the last check. A rejected
// handoff must not keep the next save (or the next attempt) locked.
export function beginHandoff() {
  if (handoff) throw blocked("UPDATE_HANDOFF", "Já existe uma instalação em andamento.");
  assertSafe();
  handoff = true;
  return () => { handoff = false; };
}
