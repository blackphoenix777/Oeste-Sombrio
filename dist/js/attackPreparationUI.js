import { prepareAttack } from "./attackPreparation.js";

export function createAttackPreparation(readContext, getResolution = () => null) {
  let draft = null, signature = "", message = "", container = null;
  function cancel(reason = "") {
    draft = null;
    signature = "";
    message = reason;
  }
  function fresh() {
    const ctx = readContext();
    if (draft && JSON.stringify(ctx) !== signature) {
      const prev = JSON.parse(signature);
      const reason = !ctx ? "O combate, a conexão ou a autorização mudou." :
        prev.combatId !== ctx.combatId || prev.turn !== ctx.turn || prev.round !== ctx.round ? "O turno ou a rodada mudou." :
        prev.actor.tokenId !== ctx.actor.tokenId ? "O atacante mudou." :
        JSON.stringify(prev.targets) !== JSON.stringify(ctx.targets) ? "Os alvos disponíveis ou suas posições mudaram." :
        "A arma, a mira, as ações ou os recursos do atacante mudaram.";
      cancel(reason + " Refaça a seleção.");
    }
    return ctx;
  }
  function preview() {
    const ctx = fresh();
    return draft ? prepareAttack(ctx, draft) : null;
  }
  function draw() {
    const ctx = fresh();
    const box = container;
    if (!box || !box.isConnected) return;
    box.replaceChildren();
    function line(value) {
      const el = document.createElement("div");
      el.textContent = value;
      box.append(el);
    }
    function act(label, callback, disabled = false) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "btn btn-secondary btn-small";
      el.textContent = label;
      el.disabled = disabled;
      el.addEventListener("click", callback);
      box.append(el);
    }
    function select(label, field, choices) {
      const wrapper = document.createElement("label");
      wrapper.textContent = label + " ";
      const el = document.createElement("select");
      el.className = "mesa-action-select";
      for (const [value,text] of choices) el.add(new Option(text,value));
      el.value = draft[field] || "";
      el.addEventListener("change", () => {
        if (fresh() && draft) {
          draft[field] = el.value;
          if (field === "option") draft.indices = [];
        }
        draw();
      });
      wrapper.append(el);
      box.append(wrapper);
    }
    if (message) line(message);
    if (!ctx) return;
    if (!draft) {
      const allowed = ctx.canAttack || ctx.opportunities.length > 0;
      act("Preparar ataque", () => {
        const actual = fresh();
        if (!actual || (!actual.canAttack && !actual.opportunities.length)) return draw();
        draft = {option:"",targetId:"",indices:[],opportunityId:""};
        signature = JSON.stringify(actual);
        message = "";
        draw();
      }, !allowed);
      if (!allowed && ctx.reason) line(ctx.reason);
      return;
    }
    line("Atacante · " + ctx.actor.name);
    select("Ataque", "option", [["","Escolher modalidade"], ...ctx.options.map(w=>[w.key,w.label + (w.skill ? " · "+w.skill : w.kind === "especial" ? " · especial" : " · modalidade pendente")])]);
    select("Alvo", "targetId", [["","Escolher no combate"], ...ctx.targets.map(t=>[t.tokenId,t.name+" · "+t.tokenId.slice(-6)])]);
    if (ctx.opportunities.length) select("Ação","opportunityId",[["","Ataque normal"],
      ...ctx.opportunities.map(o=>[o.opportunityId,o.reservationId ? "Usar reserva de ataque" : (o.intentId ? "Reação já paga · " : "Oportunidade · ")+(ctx.targets.find(t=>t.tokenId===o.targetId)?.name || "Alvo indisponível")])]);
    if (ctx.pool) {
      line("6B · " + ctx.pool.source);
      ctx.pool.results.forEach((v,i)=>{
        const label=document.createElement("label"), input=document.createElement("input");
        input.type="checkbox"; input.checked=draft.indices.includes(i);
        input.disabled=ctx.pool.unavailable.includes(i) || !(v>0);
        input.addEventListener("change",()=>{
          if (fresh() && draft) draft.indices = input.checked ? [...draft.indices,i] : draft.indices.filter(n=>n!==i);
          draw();
        });
        label.append(input,document.createTextNode(" #"+(i+1)+" · "+v+" "));
        box.append(label);
      });
    }
    const p=prepareAttack(ctx,draft);
    line("Custo "+p.cost+" · Ações disponíveis "+(p.available ?? "—")+" · Bônus 6B "+(p.bonus ?? "—"));
    if (p.mode) {
      line("Perícia "+(p.mode.skillDie || "—")+" · Dado da arma "+(p.mode.weaponDie || "—")+
        (p.mode.usesAmmo ? " · Munição "+(p.mode.inexhaustible ? "inesgotável" : p.mode.ammo ?? "desconhecida") : "")+
        (p.meters != null ? " · Distância "+p.meters+" m" : ""));
    }
    for (const modifier of p.mode?.modifiers || []) line(modifier.name+" · "+modifier.value);
    if (p.effort) line("Esforço "+p.effort.effort+(p.effort.die ? " · 1"+p.effort.die+" sem explosão" : " · sem dado adicional"));
    if (p.aim.status==="active" || p.aim.interruption) line(p.aim.interruption ? "Mira interrompida · "+p.aim.interruption :
      "Mira · "+p.aim.actions+" ação(ões) · "+(p.aim.compatible ? "1"+p.aim.die+(p.aim.elevation ? " +"+p.aim.elevation : "") : "incompatível")+(p.aim.scope ? " · luneta acoplada" : ""));
    line(p.valid ? "Ataque preparado" : p.reasons.join(" "));
    const resolution = getResolution();
    if (resolution?.enabled() && p.valid) {
      if (resolution.supports(p)) {
        act("Resolver ataque", async () => {
          const submitted = draft;
          const current = preview();
          if (current?.valid && await resolution.submit(current) && draft === submitted) cancel();
          draw();
        });
      } else line("Modalidade ainda não suportada para resolução automática.");
    }
    act("Cancelar preparação",()=>{cancel();draw();});
  }
  function prepareOpportunity(id) {
    const ctx = fresh();
    const opportunity = ctx?.opportunities.find(item => item.opportunityId === id);
    if (!opportunity || !ctx.targets.some(target => target.tokenId === opportunity.targetId)) {
      cancel("A oportunidade mudou. Releia o combate.");
      draw();
      return;
    }
    draft = {option:"", targetId:opportunity.targetId, indices:[], opportunityId:id};
    signature = JSON.stringify(ctx);
    message = "";
    draw();
  }
  function selectAttack(instance,key,name) {
    const ctx=readContext();
    if(!ctx || ctx.actor.entityId!==instance)return false;
    const choice=ctx.options.find(x=>x.weaponId===key || (name && x.label===name));
    draft={option:choice?.key||"",targetId:"",indices:[],opportunityId:""};
    signature=JSON.stringify(ctx);message="";draw();
    container?.scrollIntoView?.({block:"nearest"});
    return true;
  }
  return {preview, cancel, prepareOpportunity, selectAttack, refresh() {
    if (!draft) return;
    fresh();
    if (!draft) draw();
  }, mount(el) {container=el;draw();}};
}
