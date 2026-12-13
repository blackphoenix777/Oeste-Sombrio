// Tauri 2.14.1. In a static frontend the official global binding is optional.
// The IPC path mirrors its Update resource contract, including both RIDs.
export function updaterBridge(tauri) {
  if (!tauri?.core?.invoke) return null;
  const { invoke, Channel } = tauri.core;
  return {
    version: () => tauri.app.getVersion(),
    receipt: (target = null) => invoke("update_receipt", { target }),
    guard: (active, recover = false) => invoke("update_window_guard", { active, recover }),
    async check() {
      const options = { timeout: 30000 };
      if (tauri.updater?.check) return tauri.updater.check(options);
      const meta = await invoke("plugin:updater|check", options);
      if (!meta) return null;
      let bytesRid;
      const close = rid => invoke("plugin:resources|close", { rid });
      return {
        ...meta,
        async download(callback, { timeout }) {
          const onEvent = new Channel();
          onEvent.onmessage = callback;
          bytesRid = await invoke("plugin:updater|download", { rid: meta.rid, onEvent, timeout });
        },
        async install({ restartAfterInstall }) {
          if (!Number.isInteger(bytesRid)) throw Error("Missing verified bytes");
          await invoke("plugin:updater|install", { updateRid: meta.rid, bytesRid, restartAfterInstall });
          bytesRid = undefined;
        },
        async close() {
          try {
            if (bytesRid != null) await close(bytesRid);
          } finally {
            await close(meta.rid);
          }
        }
      };
    }
  };
}
