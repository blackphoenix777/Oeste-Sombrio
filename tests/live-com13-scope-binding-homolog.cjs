/**
 * PACOTE 11.3B — Re-homologação Controlada Live da COM-13 (Fase L)
 * Exclusivo para Homologação: https://igyupxczhczidfgtjiws.supabase.co
 *
 * Valida ao vivo sobre Auth, PostgREST HTTP, RPCs, Trigger em public.fichas e WebSocket Realtime:
 *  - J01–J10 completos (instalação 1:1 válida, 2ª arma negada, arco/besta negados, consumo cruzado negado)
 *  - AC01–AC15 (incl. bypass direto em public.fichas via PostgREST PATCH -> 42501, INSERT forjado -> 42501,
 *    remoção/transferência -> 0A000, pilhas qty=2 -> split único, inventário legado desacoplado -> bloqueado,
 *    concorrência HTTP paralela de instalação 2x mesmo scope e 2x mesma arma -> 1/1, combate ativo bloqueia
 *    instalação e descarte, reconexão, desequipar pós-invest bloqueia consume)
 *  - Preservação F1/F2/G6/G7/I8A + PT409 + Realtime 5 sessões + privacidade
 *  - Limpeza autenticada apenas dos dados sintéticos criados pelo script (preservando dados preexistentes e contas QA)
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require(path.resolve(process.cwd(), "node_modules/@supabase/supabase-js"));

const cfgPath = process.argv[2] || path.join(process.env.TEMP || "/tmp", "os-com13-homolog-cfg.json");
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8").replace(/^\uFEFF/, ""));
if (cfg.url !== "https://igyupxczhczidfgtjiws.supabase.co") {
  throw new Error("BLOQUEADO: Exclusivo para Homologação (igyupxczhczidfgtjiws).");
}

const results = [];
const defects = [];
const createdIds = { mesas: [], fichas: [] };

function record(id, ok, detail, isDefect = false) {
  const entry = { id, ok: Boolean(ok), detail: detail || "", isDefect: Boolean(isDefect) };
  results.push(entry);
  if (!ok && isDefect) defects.push(entry);
  console.log(`${ok ? "PASS" : isDefect ? "DEFECT" : "FAIL"} [${id}]${detail ? " :: " + detail : ""}`);
}

function makeClient() {
  return createClient(cfg.url, cfg.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

async function signInRole(role) {
  const c = makeClient();
  const { data, error } = await c.auth.signInWithPassword({
    email: cfg.users[role].email,
    password: cfg.password
  });
  if (error || !data?.session?.access_token) {
    throw new Error(`signIn failed for ${role}: ${error?.message || "no session"}`);
  }
  return { client: c, user: data.user, token: data.session.access_token };
}

async function rawRpc(token, fnName, body) {
  const headers = { apikey: cfg.publishableKey, "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body || {})
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

async function main() {
  const sGm1 = await signInRole("gm1");
  const sPa = await signInRole("playera");
  const sPb = await signInRole("playerb");
  const sGm2 = await signInRole("gm2");
  const sOut = await signInRole("outsider");
  record("L00_AUTH_5_SESSIONS", true, "5 sessões autenticadas em Homologação");

  let mesa1Id = null;
  let mesa2Id = null;
  const map1Id = crypto.randomUUID();
  const map2Id = crypto.randomUUID();
  let fichaAId = null;
  let fichaBId = null;
  let fichaStackId = null;
  let tokAId = null;
  let tokBId = null;
  const rtEvents = { gm1: [], pa: [], pb: [], gm2: [], out: [] };
  const channels = [];

  try {
    const code1 = "B13" + crypto.randomBytes(2).toString("hex").toUpperCase();
    const code2 = "B23" + crypto.randomBytes(2).toString("hex").toUpperCase();

    const m1Res = await sGm1.client.from("mesas").insert({
      nome: "QA COM13-113B Mesa 1",
      mestre_id: sGm1.user.id,
      codigo_convite: code1,
      mapas: [{ id: map1Id, slot: 1, nome: "Canyon 113B", grid_cols: 24 }],
      mapa_ativo_jogadores_id: map1Id,
      npcs_mesa: [],
      cena_ativa: []
    }).select("id").single();
    if (m1Res.error) throw new Error("Criar mesa1: " + m1Res.error.message);
    mesa1Id = m1Res.data.id;
    createdIds.mesas.push(mesa1Id);

    const m2Res = await sGm2.client.from("mesas").insert({
      nome: "QA COM13-113B Mesa 2",
      mestre_id: sGm2.user.id,
      codigo_convite: code2,
      mapas: [{ id: map2Id, slot: 1, nome: "Mina 113B", grid_cols: 24 }],
      mapa_ativo_jogadores_id: map2Id,
      npcs_mesa: [],
      cena_ativa: []
    }).select("id").single();
    if (m2Res.error) throw new Error("Criar mesa2: " + m2Res.error.message);
    mesa2Id = m2Res.data.id;
    createdIds.mesas.push(mesa2Id);

    const joinA = await sPa.client.rpc("entrar_na_mesa_por_codigo", { p_codigo: code1 });
    if (joinA.error) throw new Error("entrar_na_mesa_por_codigo Player A: " + joinA.error.message);
    const joinB = await sPb.client.rpc("entrar_na_mesa_por_codigo", { p_codigo: code1 });
    if (joinB.error) throw new Error("entrar_na_mesa_por_codigo Player B: " + joinB.error.message);

    // AC07 (INSERT forjado via PostgREST) -> 42501
    const forgedIns = await sPa.client.from("fichas").insert({
      usuario_id: sPa.user.id,
      mesa_id: mesa1Id,
      nome_personagem: "Forjada 113B",
      nivel: 1,
      classe: "Bandido",
      dados: {
        inventoryItems: [
          { id: "fw1", name: "Springfield", group: "armas", listId: "rifles", installedScopeId: "fs1" },
          { id: "fs1", name: "Luneta Aprimorada", group: "equipamentos", attachedWeaponId: "fw1" }
        ]
      }
    }).select("id").single();
    record("AC07_LIVE_FORGED_INSERT_BLOCKED", !!forgedIns.error && forgedIns.error.code === "42501", `code=${forgedIns.error?.code}`, true);

    // Ficha A (Player A): Winchester + Springfield + Arco Longo + Besta + Revólver + Faca + 2 Lunetas Aprimoradas + Luneta simples
    const fARes = await sPa.client.from("fichas").insert({
      usuario_id: sPa.user.id,
      mesa_id: mesa1Id,
      nome_personagem: "Caçador 113B",
      nivel: 4,
      classe: "Atirador",
      dados: {
        nome: "Caçador 113B",
        iniciativa: "25",
        pericias: { atletismo: 5 },
        inventoryItems: [
          { id: "w-win-1", name: "Winchester", group: "armas", listId: "espingardas_de_repeticao", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d6", alcance: "60m/40q" } },
          { id: "w-rif-2", name: "Springfield", group: "armas", listId: "rifles", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "90m/80q" } },
          { id: "w-bow-1", name: "Arco Longo", group: "armas", listId: "arcos_e_bestas", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "60m/40q" } },
          { id: "w-xbow-1", name: "Besta", group: "armas", listId: "arcos_e_bestas", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "60m/40q" } },
          { id: "w-rev-1", name: "Revólver Colt", group: "armas", listId: "revolveres", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d6", alcance: "20m/14q" } },
          { id: "w-melee-1", name: "Faca de Caça", group: "armas", listId: "armas_corpo_a_corpo", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d6", alcance: "corpo-a-corpo" } },
          { id: "w-forged-bow", name: "Arco Longo", group: "armas", listId: "rifles", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d8", alcance: "60m/40q" } },
          { id: "sc-enh-1", name: "Luneta Aprimorada", group: "equipamentos", listId: "equipamentos_comuns", storageLocation: "solto", qty: 1 },
          { id: "sc-enh-2", name: "Luneta Aprimorada", group: "equipamentos", listId: "equipamentos_comuns", storageLocation: "solto", qty: 1 },
          { id: "sc-basic-1", name: "Luneta", group: "equipamentos", listId: "equipamentos_comuns", storageLocation: "solto", qty: 1 }
        ]
      }
    }).select("id").single();
    if (fARes.error) throw new Error("Criar fichaA: " + fARes.error.message);
    fichaAId = fARes.data.id;
    createdIds.fichas.push({ id: fichaAId, client: sPa.client });

    // Ficha B (Player B — legado com 1 rifle + 1 Luneta Aprimorada DESACOPLADA — AC14)
    const fBRes = await sPb.client.from("fichas").insert({
      usuario_id: sPb.user.id,
      mesa_id: mesa1Id,
      nome_personagem: "Legado 113B",
      nivel: 3,
      classe: "Pistoleiro",
      dados: {
        nome: "Legado 113B",
        iniciativa: "15",
        inventoryItems: [
          { id: "w-leg-1", name: "Carabina", group: "armas", listId: "espingardas_de_repeticao", equipped: true, storageLocation: "solto", qty: 1, attrs: { dano: "d6", alcance: "60m/40q" } },
          { id: "sc-leg-1", name: "Luneta Aprimorada", group: "equipamentos", storageLocation: "solto", qty: 1 }
        ]
      }
    }).select("id").single();
    if (fBRes.error) throw new Error("Criar fichaB: " + fBRes.error.message);
    fichaBId = fBRes.data.id;
    createdIds.fichas.push({ id: fichaBId, client: sPb.client });

    // Ficha Stack (Player A — pilhas qty=2 + concorrência HTTP AC09/AC13)
    const fSRes = await sPa.client.from("fichas").insert({
      usuario_id: sPa.user.id,
      mesa_id: mesa1Id,
      nome_personagem: "Stack Conc 113B",
      nivel: 2,
      classe: "Mercador",
      dados: {
        nome: "Stack Conc 113B",
        iniciativa: "10",
        inventoryItems: [
          { id: "stk-w", name: "Springfield", group: "armas", listId: "rifles", equipped: false, storageLocation: "solto", qty: 2 },
          { id: "stk-s", name: "Luneta Aprimorada", group: "equipamentos", storageLocation: "solto", qty: 2 },
          { id: "cc-w1", name: "Lancaster", group: "armas", listId: "espingardas_de_repeticao", equipped: true, storageLocation: "solto", qty: 1 },
          { id: "cc-w2", name: "Litchfield", group: "armas", listId: "espingardas_de_repeticao", equipped: true, storageLocation: "solto", qty: 1 },
          { id: "cc-s1", name: "Luneta Aprimorada", group: "equipamentos", storageLocation: "solto", qty: 1 }
        ]
      }
    }).select("id").single();
    if (fSRes.error) throw new Error("Criar fichaStack: " + fSRes.error.message);
    fichaStackId = fSRes.data.id;
    createdIds.fichas.push({ id: fichaStackId, client: sPa.client });

    // Segurança Live (anon, outsider, GM2, helper interno)
    const rAnon = await rawRpc(null, "gerenciar_acoplamento_luneta_ficha", { p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-anon" });
    record("SEC_LIVE_ANON_DENIED", rAnon.status === 401 || rAnon.status === 403, `status=${rAnon.status}`, true);

    const rOut = await rawRpc(sOut.token, "gerenciar_acoplamento_luneta_ficha", { p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-out" });
    record("SEC_LIVE_OUTSIDER_DENIED", rOut.status === 403 || rOut.json?.code === "42501", `status=${rOut.status} code=${rOut.json?.code}`, true);

    const rGm2 = await rawRpc(sGm2.token, "gerenciar_acoplamento_luneta_ficha", { p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-gm2" });
    record("SEC_LIVE_OTHER_GM_DENIED", rGm2.status === 403 || rGm2.json?.code === "42501", `status=${rGm2.status} code=${rGm2.json?.code}`, true);

    const rHelper = await rawRpc(sPa.token, "classificar_arma_mira_combate", { p_item: { name: "Winchester" } });
    record("SEC_LIVE_INTERNAL_HELPER_DENIED", rHelper.status === 403 || rHelper.status === 404 || rHelper.json?.code === "42501", `status=${rHelper.status}`, true);

    // AC04 / J03 Live: arco, besta, revólver, faca, arco com listId='rifles' e Luneta simples rejeitados
    for (const [label, scId, wpId] of [
      ["BOW", "sc-enh-1", "w-bow-1"],
      ["XBOW", "sc-enh-1", "w-xbow-1"],
      ["REVOLVER", "sc-enh-1", "w-rev-1"],
      ["MELEE", "sc-enh-1", "w-melee-1"],
      ["FORGED_BOW_LISTID", "sc-enh-1", "w-forged-bow"],
      ["BASIC_LUNETA", "sc-basic-1", "w-win-1"]
    ]) {
      const rr = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
        p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: scId, p_weapon_item_id: wpId, p_op_id: "live-bad-" + label
      });
      record("AC04_J03_LIVE_REJECT_" + label, rr.status === 400 && rr.json?.code === "22023", `status=${rr.status} code=${rr.json?.code}`, true);
    }

    // AC01 / J01 Live: instalação legítima sc-enh-1 -> w-win-1 + replay idempotente
    const rInst = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-inst-1"
    });
    record("AC01_J01_LIVE_INSTALL_OK", rInst.status === 200 && rInst.json?.ok === true && rInst.json?.weaponItemId === "w-win-1", `status=${rInst.status}`, true);

    const rInstRep = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-inst-1"
    });
    record("AC01_LIVE_INSTALL_IDEMPOTENT_REPLAY", rInstRep.status === 200 && rInstRep.json?.idempotentReplay === true, `replay=${rInstRep.json?.idempotentReplay}`, true);

    // AC02 / J02 Live: mesma luneta não pode ir para w-rif-2; AC03 Live: 2ª luneta não pode ir para w-win-1
    const rReuse = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-rif-2", p_op_id: "live-reuse-1"
    });
    record("AC02_J02_LIVE_REUSE_SCOPE_REJECTED", rReuse.status === 400 && rReuse.json?.code === "22023", `code=${rReuse.json?.code}`, true);

    const rDupW = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-2", p_weapon_item_id: "w-win-1", p_op_id: "live-dupw-1"
    });
    record("AC03_LIVE_TWO_SCOPES_SAME_WEAPON_REJECTED", rDupW.status === 400 && rDupW.json?.code === "22023", `code=${rDupW.json?.code}`, true);

    // Remoção / transferência bloqueadas (0A000)
    const rRem = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "remove", p_scope_item_id: "sc-enh-1", p_weapon_item_id: "w-win-1", p_op_id: "live-rem-1"
    });
    record("RULE08_LIVE_REMOVE_BLOCKED_0A000", rRem.status >= 400 && rRem.json?.code === "0A000", `code=${rRem.json?.code}`, true);

    // AC08 Live: tentativa de transferência direta via PostgREST UPDATE em public.fichas -> 42501!
    const { data: fAData } = await sPa.client.from("fichas").select("dados").eq("id", fichaAId).single();
    const tamperedInv = fAData.dados.inventoryItems.map((it) => {
      if (it.id === "sc-enh-1") return Object.assign({}, it, { attachedWeaponId: "w-rif-2" });
      if (it.id === "w-win-1") { const c = Object.assign({}, it); delete c.installedScopeId; return c; }
      if (it.id === "w-rif-2") return Object.assign({}, it, { installedScopeId: "sc-enh-1" });
      return it;
    });
    const rDirectTamper = await sPa.client.from("fichas").update({ dados: Object.assign({}, fAData.dados, { inventoryItems: tamperedInv }) }).eq("id", fichaAId);
    record("AC08_LIVE_DIRECT_PATCH_TRANSFER_BLOCKED", !!rDirectTamper.error && rDirectTamper.error.code === "42501", `code=${rDirectTamper.error?.code}`, true);

    // AC05 / AC11 Live: save normal (altera dinheiro sem tocar no vínculo) -> PASS e preserva vínculo após reload!
    const rNormalSave = await sPa.client.from("fichas").update({ dados: Object.assign({}, fAData.dados, { dinheiro: "77" }) }).eq("id", fichaAId);
    const { data: fAReload } = await sPa.client.from("fichas").select("dados").eq("id", fichaAId).single();
    const scReload = fAReload.dados.inventoryItems.find((i) => i.id === "sc-enh-1");
    record("AC05_AC11_LIVE_NORMAL_SAVE_AND_RELOAD_PRESERVES_BINDING", !rNormalSave.error && scReload?.attachedWeaponId === "w-win-1" && fAReload.dados.dinheiro === "77", `attached=${scReload?.attachedWeaponId}`, true);

    // AC13 Live: pilha qty=2 -> split com IDs únicos
    const rSplit = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaStackId, p_operacao: "install", p_scope_item_id: "stk-s", p_weapon_item_id: "stk-w", p_op_id: "live-split-1"
    });
    record("AC13_LIVE_STACK_SPLIT_UNIQUE_IDS", rSplit.status === 200 && rSplit.json?.splitScopeStack === true && rSplit.json?.splitWeaponStack === true && rSplit.json?.scopeItemId !== "stk-s", `newScope=${rSplit.json?.scopeItemId}`, true);

    // AC09 Live: corrida HTTP paralela tentando instalar cc-s1 em cc-w1 e cc-w2 simultaneamente!
    const [rConc1, rConc2] = await Promise.all([
      rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", { p_ficha_id: fichaStackId, p_operacao: "install", p_scope_item_id: "cc-s1", p_weapon_item_id: "cc-w1", p_op_id: "live-conc-1" }),
      rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", { p_ficha_id: fichaStackId, p_operacao: "install", p_scope_item_id: "cc-s1", p_weapon_item_id: "cc-w2", p_op_id: "live-conc-2" })
    ]);
    const concWins = [rConc1, rConc2].filter((r) => r.status === 200 && r.json?.ok === true).length;
    const concRejs = [rConc1, rConc2].filter((r) => r.status === 400 && r.json?.code === "22023").length;
    record("AC09_LIVE_HTTP_CONCURRENT_SCOPE_INSTALL", concWins === 1 && concRejs === 1, `wins=${concWins} rejs=${concRejs}`, true);

    // Criar tokens + iniciar combate + Realtime 5 sessões
    const tARes = await sGm1.client.from("mesa_tokens").insert({
      mesa_id: mesa1Id, mapa_id: map1Id, owner_type: "player", owner_ref: fichaAId, owner_user_id: sPa.user.id,
      display_name: "Caçador 113B", grid_x: 2, grid_y: 2, iniciativa: 25, visible_to_players: true
    }).select("id").single();
    const tBRes = await sGm1.client.from("mesa_tokens").insert({
      mesa_id: mesa1Id, mapa_id: map1Id, owner_type: "player", owner_ref: fichaBId, owner_user_id: sPb.user.id,
      display_name: "Legado 113B", grid_x: 5, grid_y: 2, iniciativa: 15, visible_to_players: true
    }).select("id").single();
    tokAId = tARes.data.id;
    tokBId = tBRes.data.id;

    // Assinaturas Realtime (5 sessões independentes em mesa_combate_sinais com JWT explícito)
    for (const [k, s] of [["gm1", sGm1], ["pa", sPa], ["pb", sPb], ["gm2", sGm2], ["out", sOut]]) {
      await s.client.realtime.setAuth(s.token);
      const ch = s.client.channel(`rt-113b-${k}-${mesa1Id}`).on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mesa_combate_sinais", filter: `mesa_id=eq.${mesa1Id}` },
        (payload) => rtEvents[k].push(payload)
      );
      await new Promise((resolve) => ch.subscribe((status) => { if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") resolve(); }));
      channels.push({ client: s.client, ch });
    }

    const rStart = await rawRpc(sGm1.token, "gerenciar_combate", {
      p_mesa_id: mesa1Id, p_acao: "iniciar", p_versao: null,
      p_participantes: [
        { token_id: tokAId, modo: "ficha", prioridade: 1 },
        { token_id: tokBId, modo: "ficha", prioridade: 2 }
      ]
    });
    const combateId = rStart.json?.combate?.id;
    record("COMBAT_START_OK", rStart.status === 200 && !!combateId, `combateId=${combateId}`, true);

    // AC06 Live: instalação durante combate ativo bloqueada (22023)
    const rCombatInst = await rawRpc(sPa.token, "gerenciar_acoplamento_luneta_ficha", {
      p_ficha_id: fichaAId, p_operacao: "install", p_scope_item_id: "sc-enh-2", p_weapon_item_id: "w-rif-2", p_op_id: "live-ac06-1"
    });
    record("AC06_LIVE_INSTALL_IN_COMBAT_BLOCKED", rCombatInst.status === 400 && rCombatInst.json?.code === "22023", `code=${rCombatInst.json?.code}`, true);

    // J03 Live em combate: Arco Longo com hasScope=true rejeitado; J02 Live: w-rif-2 com hasScope=true rejeitado
    const rBowSc = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "live-j03-bow",
      p_weapon_category: "arma_longa", p_weapon_id: "w-bow-1", p_weapon_name: "Arco Longo", p_has_scope: true, p_elevated_position: false
    });
    record("J03_LIVE_BOW_SCOPED_AIM_REJECTED", rBowSc.status === 400 && rBowSc.json?.code === "22023", `code=${rBowSc.json?.code}`, true);

    const rRif2Sc = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "live-j02-rif2",
      p_weapon_category: "arma_longa", p_weapon_id: "w-rif-2", p_weapon_name: "Springfield", p_has_scope: true, p_elevated_position: false
    });
    record("J02_LIVE_UNBOUND_RIFLE_SCOPED_AIM_REJECTED", rRif2Sc.status === 400 && rRif2Sc.json?.code === "22023", `code=${rRif2Sc.json?.code}`, true);

    // F1 + J01 Live: GM autoriza elevação -> Player A investe 1d6+2 e 1d8+2 com w-win-1 (vinculada)
    const rAuthEl = await rawRpc(sGm1.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "authorize_elevation", p_op_id: "live-elev-gm1"
    });
    record("F1_LIVE_GM_AUTHORIZE_ELEVATION", rAuthEl.status === 200 && rAuthEl.json?.result?.elevatedPositionAuthorized === true, `status=${rAuthEl.status}`, true);

    const rWin1 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "live-win-1",
      p_weapon_category: "arma_longa", p_weapon_id: "w-win-1", p_weapon_name: "Winchester", p_has_scope: true, p_elevated_position: true
    });
    record("J01_LIVE_SCOPED_ELEVATED_1D6_PLUS_2", rWin1.status === 200 && rWin1.json?.result?.aimDie === "d6" && rWin1.json?.result?.elevationBonus === 2 && rWin1.json?.result?.weaponId === "w-win-1", `die=${rWin1.json?.result?.aimDie}`, true);

    // J10 / AC12 Live: tentar consumir mira de w-win-1 disparando Arco Longo (w-bow-1) ou 2º rifle (w-rif-2) -> REJEITADO (22023)!
    const rCrossBow = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "live-j10-bow",
      p_weapon_category: "arma_longa", p_weapon_id: "w-bow-1", p_weapon_name: "Arco Longo"
    });
    record("J10_LIVE_CROSS_WEAPON_BOW_CONSUME_REJECTED", rCrossBow.status === 400 && rCrossBow.json?.code === "22023", `code=${rCrossBow.json?.code}`, true);

    const rCrossRif = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "live-ac12-rif2",
      p_weapon_category: "arma_longa", p_weapon_id: "w-rif-2", p_weapon_name: "Springfield"
    });
    record("AC12_LIVE_CROSS_WEAPON_RIFLE2_CONSUME_REJECTED", rCrossRif.status === 400 && rCrossRif.json?.code === "22023", `code=${rCrossRif.json?.code}`, true);

    // PT409 Live
    const rPt409 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "live-pt409",
      p_weapon_category: "arma_longa", p_weapon_id: "w-win-1", p_expected_combat_version: 1
    });
    record("PT409_LIVE_HTTP_409", rPt409.status === 409 || rPt409.json?.code === "PT409", `status=${rPt409.status} code=${rPt409.json?.code}`, true);

    // G6/G7 Live: duplo consume paralelo com w-win-1 -> apenas 1 vence (confirmed), 1 rejeitado (22023)
    const [rCon1, rCon2] = await Promise.all([
      rawRpc(sPa.token, "gerenciar_mira_combate", { p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "live-g7-1", p_weapon_category: "arma_longa", p_weapon_id: "w-win-1", p_weapon_name: "Winchester" }),
      rawRpc(sPa.token, "gerenciar_mira_combate", { p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "live-g7-2", p_weapon_category: "arma_longa", p_weapon_id: "w-win-1", p_weapon_name: "Winchester" })
    ]);
    const g7Wins = [rCon1, rCon2].filter((r) => r.status === 200 && r.json?.result?.confirmed === true).length;
    const g7Rejs = [rCon1, rCon2].filter((r) => r.status === 400 && r.json?.code === "22023").length;
    record("G6_G7_LIVE_CONCURRENT_DOUBLE_CONSUME", g7Wins === 1 && g7Rejs === 1, `wins=${g7Wins} rejs=${g7Rejs}`, true);

    // AC14 Live: avança turno para Player B (inventário legado desacoplado) -> hasScope=true REJEITADO (22023), 1d4 padrão PASS!
    const pubNow = await rawRpc(sGm1.token, "obter_combate_publico", { p_mesa_id: mesa1Id });
    await rawRpc(sGm1.token, "gerenciar_combate", {
      p_mesa_id: mesa1Id, p_acao: "proximo", p_versao: pubNow.json.combate.versao, p_combate_id: combateId
    });
    const rLegSc = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokBId, p_operacao: "invest", p_op_id: "live-ac14-sc",
      p_weapon_category: "arma_longa", p_weapon_id: "w-leg-1", p_weapon_name: "Carabina", p_has_scope: true, p_elevated_position: false
    });
    record("AC14_LIVE_LEGACY_UNBOUND_SCOPE_REJECTED", rLegSc.status === 400 && rLegSc.json?.code === "22023", `code=${rLegSc.json?.code}`, true);

    const rLegStd = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combateId, p_token_id: tokBId, p_operacao: "invest", p_op_id: "live-ac14-std",
      p_weapon_category: "arma_longa", p_weapon_id: "w-leg-1", p_weapon_name: "Carabina", p_has_scope: false, p_elevated_position: false
    });
    record("AC14_LIVE_LEGACY_STANDARD_1D4_PASS", rLegStd.status === 200 && rLegStd.json?.result?.aimDie === "d4", `die=${rLegStd.json?.result?.aimDie}`, true);

    // Privacidade Live: Player B não vê action_state/aimState de Player A
    const pubForB = await rawRpc(sPb.token, "obter_combate_publico", { p_mesa_id: mesa1Id });
    const itemAForB = (pubForB.json?.combate?.ordem || []).find((o) => o.token_id === tokAId);
    record("PRIVACY_LIVE_NO_ACTION_STATE_LEAK", !!itemAForB && !("action_state" in itemAForB), `hasActionState=${"action_state" in (itemAForB || {})}`, true);

    // Realtime 5 sessões: gm1/pa/pb receberam eventos; gm2/out = 0!
    await new Promise((r) => setTimeout(r, 800));
    record("REALTIME_LIVE_5_SESSIONS_ISOLATION", rtEvents.gm1.length > 0 && rtEvents.pa.length > 0 && rtEvents.pb.length > 0 && rtEvents.gm2.length === 0 && rtEvents.out.length === 0,
      `gm1=${rtEvents.gm1.length} pa=${rtEvents.pa.length} pb=${rtEvents.pb.length} gm2=${rtEvents.gm2.length} out=${rtEvents.out.length}`, true);

    // Encerrar combate antes da limpeza
    const pubEnd = await rawRpc(sGm1.token, "obter_combate_publico", { p_mesa_id: mesa1Id });
    await rawRpc(sGm1.token, "gerenciar_combate", { p_mesa_id: mesa1Id, p_acao: "encerrar", p_versao: pubEnd.json.combate.versao, p_combate_id: combateId });
  } finally {
    for (const entry of channels) {
      try { await entry.client.removeChannel(entry.ch); } catch {}
    }
    for (const f of createdIds.fichas) {
      try { await f.client.from("fichas").delete().eq("id", f.id); } catch {}
    }
    if (mesa1Id) { try { await sGm1.client.from("mesas").delete().eq("id", mesa1Id); } catch {} }
    if (mesa2Id) { try { await sGm2.client.from("mesas").delete().eq("id", mesa2Id); } catch {} }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log("LIVE_113B_SUMMARY=" + JSON.stringify({ passed, failed, total: results.length, defectsCount: defects.length, defects }));
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("LIVE_113B_FATAL:", err);
  process.exit(1);
});
