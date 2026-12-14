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
  const response = fetch(input, options);
  const method = (options?.method || input?.method || "GET").toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return response;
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

export function atRest() {
  const room = OS.activeMesaState;
  const visible = id => document.getElementById(id)?.getClientRects().length;
  return !!(visible("home-screen") || visible("login-screen")) &&
    !visible("ficha") && !visible("mesa-screen") && !OS._loginInProgress &&
    !room?.mesaId && !room?.gmEditingSheet && !OS.hasPendingMesaNotes?.() &&
    !document.querySelector(".modal-overlay.open, dialog[open]:not(#os-update)");
}

const marker = /^oeste\.(?:(?:6b|ataque|tracker|instancia|cena)\.pendente|intervencao|ferimento|equipamento|conjunto)\./;
export function assertSafe() {
  const room = OS.activeMesaState || {};
  if (failures.has("unknown-transport")) throw Error("Unknown transport");
  if (!atRest() || pending.size || failures.size || OS.saveTimer ||
      room.deliveryTask || room.deliveryError || room._pendingPlayerSheetUpsert ||
      room.sceneSaveTimer || room.sceneWrite || room.sceneVersionConflict || room._isFlushingSceneRemote ||
      room.isDraggingLocal || Object.keys(room.pendingLocalTokenUpdates || {}).length ||
      OS.stash?.busy() || Object.keys(localStorage).some(key => marker.test(key) || key.startsWith("oeste.plat02.pendente.")) ||
      Object.keys(sessionStorage).some(key => key.startsWith("os_pending_aim_consume_"))) {
    throw Error("Unconfirmed save");
  }
}

export async function confirmSaves() {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error("Save timeout")), 30000);
  });
  try {
    while (pending.size) await Promise.race([Promise.all([...pending]), limit]);
    assertSafe();
  } finally {
    clearTimeout(timer);
  }
}
