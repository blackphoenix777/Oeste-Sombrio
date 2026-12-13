const labels = {
  checking: "Verificando atualizações…",
  current: "Você já está na versão mais recente.",
  available: "Atualização disponível",
  downloading: "Preparando download…",
  verifying: "Verificando a integridade e a assinatura…",
  saving: "Confirmando o salvamento dos seus dados…",
  ready: "Preparando instalação…",
  installing: "Iniciando o instalador…",
  awaitingRestart: "Aguardando reabertura…",
  reopened: "A nova versão está aberta.",
  failed: "Não foi possível concluir a atualização."
};
const number = new Intl.NumberFormat("pt-BR");
const bytes = n => number.format(n) + " bytes";

export function createUpdateDialog() {
  const dialog = document.createElement("dialog");
  dialog.id = "os-update";
  dialog.className = "modal-box";
  dialog.setAttribute("aria-labelledby", "update-title");
  dialog.setAttribute("aria-describedby", "update-status update-detail");
  dialog.innerHTML = `
    <h2 id="update-title">Oeste Sombrio</h2>
    <div class="update-version"></div>
    <p id="update-status" role="status" tabindex="-1"></p>
    <div class="update-transfer">
      <progress aria-label="Download da atualização"></progress>
      <div class="update-count"><span></span><strong></strong></div>
    </div>
    <p id="update-detail"></p>
    <div class="update-notes" tabindex="0"></div>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" data-dismiss>Fechar</button>
      <button type="button" class="btn btn-danger" data-accept>Atualizar</button>
    </div>`;
  document.body.appendChild(dialog);
  const get = selector => dialog.querySelector(selector);
  const dismiss = get("[data-dismiss]");
  const accept = get("[data-accept]");
  const status = get("#update-status");
  const bar = get("progress");
  const transfer = get(".update-transfer");
  const notes = get(".update-notes");
  let answer;
  function choose(value) {
    if (!answer) return;
    const resolve = answer;
    answer = null;
    dismiss.disabled = accept.disabled = true;
    resolve(value);
  }
  dialog.addEventListener("cancel", event => { event.preventDefault(); choose(false); });
  // Keep game shortcuts from acting on the inert document.
  dialog.addEventListener("keydown", event => {
    event.stopPropagation();
    if (event.key === "F5" || (event.ctrlKey && event.key.toLowerCase() === "r")) event.preventDefault();
  });
  dismiss.onclick = () => choose(false);
  accept.onclick = () => choose(true);
  return {
    render(phase, info, detail = "", retry = false) {
      const offer = phase === "available";
      const interactive = offer || ["current", "failed", "reopened"].includes(phase);
      const active = ["downloading", "verifying", "saving", "ready", "installing", "awaitingRestart"].includes(phase);
      const version = info?.version;
      get(".update-version").textContent = version
        ? (info.currentVersion ? "v" + info.currentVersion + " → " : "") + "v" + version : "";
      status.textContent = labels[phase];
      get("#update-detail").textContent = detail || (active || offer
        ? "O programa ficará aberto durante o download. Após a verificação e o salvamento, ele será fechado e reaberto automaticamente pelo instalador. Se não reabrir, aguarde o instalador terminar e pelo menos 90 segundos antes de usar o atalho habitual."
        : "");
      notes.textContent = offer ? (info.body || "") : "";
      notes.hidden = !notes.textContent;
      transfer.hidden = !active || phase === "awaitingRestart";
      if (phase === "downloading") {
        bar.removeAttribute("value");
        get(".update-count span").textContent = bytes(0);
        get(".update-count strong").textContent = "";
      }
      dismiss.hidden = !interactive;
      dismiss.disabled = !interactive;
      dismiss.textContent = offer ? "Agora não" : "Fechar";
      accept.hidden = !offer && !retry;
      accept.disabled = accept.hidden;
      accept.textContent = retry ? "Tentar novamente" : "Baixar e instalar";
      if (!dialog.open) dialog.showModal();
      (interactive ? dismiss : status).focus({ preventScroll: true });
      if (interactive) return new Promise(resolve => { answer = resolve; });
    },
    progress(received, total) {
      if (status.textContent === labels.downloading) status.textContent = "Baixando atualização…";
      get(".update-count span").textContent = bytes(received) + (total ? " de " + bytes(total) : " recebidos");
      if (total) {
        bar.max = total;
        bar.value = received;
        get(".update-count strong").textContent = Math.floor(100 * received / total) + "%";
      }
    },
    close() {
      choose(false);
      dialog.close();
      dialog.remove();
    }
  };
}
