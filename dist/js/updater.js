import { OS } from "./app.js";
import { updaterBridge } from "./updatePlugin.js";
import { createUpdateDialog } from "./updateDialog.js";
import { atRest, confirmSaves, assertSafe, beginHandoff, handingOff, updateBlockMessage } from "./updateSafety.js";

// Keep the version, window guard and receipt protocol. The plugin's generic
// updater commands are not exposed to the WebView.
function channelBridge(tauri) {
  const local = updaterBridge(tauri);
  if (!tauri || !local) return local; // updaterBridge returns null outside Tauri.
  const { invoke, Channel } = tauri.core;
  return {
    version: local.version, guard: local.guard, receipt: local.receipt,
    async check() {
      const offer = await invoke("channel_check");
      if (!offer) return null;
      const { rid } = offer;
      return {
        ...offer,
        download(callback) {
          const onEvent = new Channel();
          onEvent.onmessage = callback;
          return invoke("channel_download", { rid, onEvent });
        },
        install() {
          if (!handingOff()) throw Error("Missing handoff");
          return invoke("channel_install", { rid });
        },
        close: () => invoke("plugin:resources|close", { rid })
      };
    }
  };
}

const bridge = /Windows/i.test(navigator.userAgent) && channelBridge(window.__TAURI__);
const transitions = {
  idle: ["checking", "awaitingRestart"],
  checking: ["current", "available", "failed"],
  available: ["downloading", "failed"],
  downloading: ["verifying", "failed"],
  verifying: ["saving", "failed"],
  saving: ["ready", "failed"],
  ready: ["installing", "failed"],
  installing: ["awaitingRestart", "failed"],
  awaitingRestart: ["reopened", "failed"]
};

// One machine per attempt. A retry always starts with fresh native resources.
function machine(dialog) {
  let phase = "idle";
  return {
    get phase() { return phase; },
    move(next, ...args) {
      if (!transitions[phase]?.includes(next)) throw Error("Invalid updater transition");
      phase = next;
      return dialog.render(next, ...args);
    },
    silentCheck() {
      if (phase !== "idle") throw Error("Already checking");
      phase = "checking";
    }
  };
}

const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

async function download(update, dialog, state) {
  let open = true, started = false, finished = false, invalid = false;
  let received = 0, total, signal, timer, frame;
  const end = new Promise(resolve => { signal = resolve; });
  function event({ event, data }) {
    if (!open || finished || invalid) return;
    if (event === "Started" && !started) {
      started = true;
      total = data?.contentLength || undefined;
      if (total && (!Number.isSafeInteger(total) || total < 0)) invalid = true;
      else dialog.progress(0, total);
    } else if (event === "Progress" && started) {
      const n = data?.chunkLength;
      if (!Number.isSafeInteger(n) || n < 0 || !Number.isSafeInteger(received + n) ||
          (total && received + n > total)) { invalid = true; return; }
      received += n;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = null;
        if (open && !finished) dialog.progress(received, total);
      });
    } else if (event === "Finished" && started) {
      finished = true;
      dialog.progress(received, total);
      state.move("verifying", update);
      signal();
    } else invalid = true;
  }
  try {
    // Native verification can reject *after* the final transfer event.
    await update.download(event, { timeout: 600000 });
    if (!finished && !invalid) {
      // IPC completion and the last Channel message can be delivered out of order.
      await Promise.race([end, new Promise(resolve => { timer = setTimeout(resolve, 5000); })]);
    }
    if (invalid || !finished || !received || (total && total !== received)) throw Error("Incomplete");
    await paint();
  } finally {
    open = false;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  }
}

function failure(phase, error) {
  if (error === "Installation not confirmed")
    return "Instalação NSIS por usuário não confirmada. Confira a origem, a pasta e a versão com o responsável antes de atualizar.";
  if (error === "Incompatible package")
    return "Pacote incompatível com a versão ou com o canal NSIS. Confira a publicação oficial.";
  if (error === "Outside update channel")
    return "Não foi possível confirmar o canal oficial. Confira a conexão e a publicação antes de tentar novamente.";
  const reason=updateBlockMessage(error);
  if(reason)return reason;
  if(error?.message==="Invalid version")return "Versão incompatível com a instalação atual. Confira a versão no menu.";
  if(phase==="ready" && error?.message==="Receipt failed")
    return "Não foi possível registrar a reabertura. Confira a instalação anterior e o armazenamento do perfil.";
  if (error?.message === "Unknown transport")
    return "Uma operação remota ficou sem resposta conclusiva. Confira a sincronização dos dados antes de fechar o aplicativo. A atualização está bloqueada nesta sessão.";
  if (/signed for version|signature does not specify the version/i.test(String(error)))
    return "A assinatura não confirma a versão anunciada. Pacote recusado. Confira a publicação oficial.";
  if (/signature|minisign|pubkey|base64|invalid (padding|last symbol|symbol|byte)|invalid input length/i.test(String(error)))
    return "Assinatura inválida ou ilegível. O pacote foi recusado. Confira a publicação oficial.";
  if (phase === "saving" || phase === "ready")
    return "Há dados ou operações sem confirmação. Confira o armazenamento, salve a ficha ou reconcilie a mesa e tente de novo pelo menu.";
  if (phase === "installing")
    return "Não foi possível iniciar a instalação. Confira o espaço em disco e os avisos do Windows antes de tentar novamente.";
  if (phase === "available")
    return "Não foi possível proteger a atualização. Termine as operações abertas e tente novamente pelo menu.";
  if (/timeout|timed out/i.test(String(error))) return "Tempo de conexão esgotado. Verifique sua rede.";
  if (phase === "checking") return "Não foi possível consultar a versão disponível. Verifique sua conexão.";
  return "Download interrompido ou pacote incompleto. Verifique a conexão e tente novamente.";
}

async function attempt(dialog, silent) {
  const state = machine(dialog);
  let update, guarded = false, recorded = false;
  try {
    if (silent) state.silentCheck();
    else state.move("checking");
    update = await bridge.check();
    if (!update) {
      if (!silent) await state.move("current");
      return false;
    }
    if (!update.version || update.currentVersion !== await bridge.version()) throw Error("Invalid version");
    if (!atRest()) {
      if (!silent) assertSafe();
      return false;
    }
    if (!await state.move("available", update)) return false;
    if (!atRest()) assertSafe();
    guarded = true;
    await bridge.guard(true);
    state.move("downloading", update);
    await paint();
    await download(update, dialog, state);
    state.move("saving", update);
    await paint();
    await confirmSaves();
    state.move("ready", update);
    try { await bridge.receipt(update.version); }
    catch { throw Error("Receipt failed"); }
    recorded = true;
    await paint();
    const release = beginHandoff();
    try {
      state.move("installing", update);
      await update.install({ restartAfterInstall: true });
    } finally {
      release();
    }
    // Windows normally exits inside install(). A return is not proof of success.
    state.move("awaitingRestart", update);
    await bridge.guard(false);
    guarded = false;
    await state.move("failed", update, "O instalador retornou sem confirmar a reabertura. Aguarde o término e confira a versão antes de atualizar novamente.");
    return false;
  } catch (error) {
    if (guarded) {
      await bridge.guard(false, state.phase === "installing").catch(() => {});
      guarded = false;
    }
    if (recorded) await bridge.receipt().catch(() => {});
    if (silent && state.phase === "checking") return false;
    const retry = error?.message !== "Unknown transport" &&
      !["saving", "ready", "available", "awaitingRestart"].includes(state.phase);
    return await state.move("failed", update, failure(state.phase, error), retry);
  } finally {
    if (guarded) await bridge.guard(false).catch(() => {});
    if (update) await update.close().catch(() => {});
  }
}

let running, scheduled;
function exclusive(action) {
  if (running) return running;
  running = Promise.resolve().then(action).catch(() => {
    window.alert("Não foi possível confirmar a atualização. Confira a versão no menu antes de tentar de novo.");
  }).finally(() => { running = null; });
  return running;
}

OS.checkForUpdates = function ({ silent = false } = {}) {
  clearTimeout(scheduled);
  return exclusive(async () => {
    if (silent && (!bridge || !atRest())) return;
    const dialog = createUpdateDialog();
    try {
      if (!bridge || !atRest()) {
        let reason="Atualizações disponíveis no aplicativo para Windows.";
        if(bridge){
          try { assertSafe(); }
          catch(error){reason=failure("saving",error);}
        }
        await dialog.render("failed", null, reason);
        return;
      }
      while (await attempt(dialog, silent)) silent = false;
    } finally {
      dialog.close();
    }
  });
};

OS.startUpdater = function () {
  if (!bridge) return;
  return exclusive(async () => {
    await bridge.guard(false);
    const version = await bridge.version();
    const expected = await bridge.receipt();
    if (expected === null) {
      scheduled = setTimeout(() => OS.checkForUpdates({ silent: true }), 3000);
      return;
    }
    const dialog = createUpdateDialog();
    const state = machine(dialog);
    try {
      state.move("awaitingRestart", { version: expected });
      if (version === expected) await state.move("reopened", { version });
      else await state.move("failed", { version },
        "A versão aberta difere da esperada. A instalação pode ter sido cancelada ou interrompida. Aguarde seu término, confira a versão e só então tente novamente pelo menu.");
    } finally {
      dialog.close();
    }
  });
};
