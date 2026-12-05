/**
 * PACOTE 11.1 — Homologação Controlada Live da COM-13 (Fases D, E, F, G, H)
 * Exclusivo para Homologação: https://igyupxczhczidfgtjiws.supabase.co
 *
 * Executa contra Supabase Auth, PostgREST HTTP e WebSocket Realtime reais com 5 sessões independentes:
 *  - Fase D: Segurança real (anon, sem JWT, outsider, outra mesa, GM de outra mesa, token alheio,
 *            helper interno, escrita direta em mesas.combate_ativo, preservação de estado)
 *  - Fase E: Progressão padrão 1d4→1d12 (+ 6ª rejeitada), Luneta Aprimorada 1d6→1d12 (+ 5ª rejeitada),
 *            Posição Elevada (+2), bloqueio em corpo_a_corpo e fora de fase
 *  - Fase F: Auditoria específica de Luneta / Luneta Aprimorada e teste de adulteração direta de
 *            p_has_scope=true via PostgREST por jogador SEM Luneta Aprimorada
 *  - Fase G: G1..G10 (investimento, replay idempotente, corrida HTTP simultânea pela última ação,
 *            corrida HTTP simultânea de consumo duplo, falha de rede/replay, reconexão, PT409, ledger)
 *  - Fase H: Realtime WebSocket entre GM1, PlayerA, PlayerB, GM2 e Outsider + prova de privacidade
 *  - Limpeza autenticada da mesa/fichas/tokens temporários (mesas criadas por GM1 e GM2 + fichas dos QAs)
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
const createdIds = { mesas: [], fichas: [], tokens: [] };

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
  const headers = {
    apikey: cfg.publishableKey,
    "Content-Type": "application/json"
  };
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

async function waitForEvent(arr, pred, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const found = arr.find(pred);
    if (found) return found;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

async function main() {
  const sGm1 = await signInRole("gm1");
  const sPa = await signInRole("playera");
  const sPb = await signInRole("playerb");
  const sGm2 = await signInRole("gm2");
  const sOut = await signInRole("outsider");
  record("SETUP_AUTH", true, "5 sessões autenticadas em Homologação");

  let mesa1Id = null;
  let mesa2Id = null;
  const map1Id = crypto.randomUUID();
  const map2Id = crypto.randomUUID();
  let fichaAId = null;
  let fichaBId = null;
  let tokAId = null;
  let tokBId = null;
  let tokHidId = null;
  const rtEvents = { gm1: [], pa: [], pb: [], gm2: [], out: [] };
  const channels = [];

  try {
    // 1. Criar Mesa 1 (GM1) e Mesa 2 (GM2)
    const code1 = "C13" + crypto.randomBytes(2).toString("hex").toUpperCase();
    const code2 = "M23" + crypto.randomBytes(2).toString("hex").toUpperCase();

    const m1Res = await sGm1.client.from("mesas").insert({
      nome: "QA COM13 Mesa 1",
      mestre_id: sGm1.user.id,
      codigo_convite: code1,
      mapas: [{ id: map1Id, slot: 1, nome: "Saloon 13", grid_cols: 24 }],
      mapa_ativo_jogadores_id: map1Id,
      npcs_mesa: [],
      cena_ativa: [{
        instanceId: crypto.randomUUID(),
        sourceType: "custom",
        sourceCategory: "NPC",
        operationalMode: "creature_mode",
        data: { nome: "Emboscador Oculto", operationalMode: "creature_mode", isCriatura: true }
      }]
    }).select("id, cena_ativa").single();
    if (m1Res.error) throw new Error("Criar mesa1: " + m1Res.error.message);
    mesa1Id = m1Res.data.id;
    createdIds.mesas.push(mesa1Id);
    const hidInstId = m1Res.data.cena_ativa[0].instanceId;

    const m2Res = await sGm2.client.from("mesas").insert({
      nome: "QA COM13 Mesa 2",
      mestre_id: sGm2.user.id,
      codigo_convite: code2,
      mapas: [{ id: map2Id, slot: 1, nome: "Mina 13", grid_cols: 24 }],
      mapa_ativo_jogadores_id: map2Id,
      npcs_mesa: [],
      cena_ativa: []
    }).select("id").single();
    if (m2Res.error) throw new Error("Criar mesa2: " + m2Res.error.message);
    mesa2Id = m2Res.data.id;
    createdIds.mesas.push(mesa2Id);

    // Entrar em Mesa 1 (PlayerA e PlayerB via RPC oficial)
    const joinA = await sPa.client.rpc("entrar_na_mesa_por_codigo", { p_codigo: code1 });
    if (joinA.error) throw new Error("Join A: " + joinA.error.message);
    const joinB = await sPb.client.rpc("entrar_na_mesa_por_codigo", { p_codigo: code1 });
    if (joinB.error) throw new Error("Join B: " + joinB.error.message);

    // Criar Ficha A (SEM luneta, iniciativa 25 -> 6 ações) e Ficha B (COM Luneta Aprimorada, iniciativa 15 -> 4 ações)
    const fARes = await sPa.client.from("fichas").insert({
      usuario_id: sPa.user.id, mesa_id: mesa1Id, nome_personagem: "Atirador A QA13", nivel: 3, classe: "Pistoleiro",
      dados: {
        nome: "Atirador A QA13", iniciativa: "25", defesa: "12",
        "chamber-0": "5", "chamber-1": "4", "chamber-2": "4", "chamber-3": "4", "chamber-4": "4", "chamber-5": "4",
        inventoryItems: [
          { id: "w-rev-a", name: "Revólver", group: "armas", equipped: true, slotCategory: "arma_curta", attrs: { dano: "d6" } },
          { id: "w-rif-a", name: "Rifle Simples", group: "armas", equipped: true, slotCategory: "arma_longa", attrs: { dano: "d8" } }
        ]
      }
    }).select("id").single();
    if (fARes.error) throw new Error("Ficha A: " + fARes.error.message);
    fichaAId = fARes.data.id;
    createdIds.fichas.push(fichaAId);

    const fBRes = await sPb.client.from("fichas").insert({
      usuario_id: sPb.user.id, mesa_id: mesa1Id, nome_personagem: "Franco B QA13", nivel: 3, classe: "Caçador",
      dados: {
        nome: "Franco B QA13", iniciativa: "15", defesa: "10",
        "chamber-0": "5", "chamber-1": "5", "chamber-2": "5", "chamber-3": "3", "chamber-4": "3", "chamber-5": "4",
        inventoryItems: [
          { id: "eq-scope-b", name: "Luneta Aprimorada", group: "equipamentos", equipped: true },
          { id: "w-rif-b", name: "Winchester", group: "armas", equipped: true, slotCategory: "arma_longa", attrs: { dano: "d8" } }
        ]
      }
    }).select("id").single();
    if (fBRes.error) throw new Error("Ficha B: " + fBRes.error.message);
    fichaBId = fBRes.data.id;
    createdIds.fichas.push(fichaBId);

    // Inserir tokens em Mesa 1 (GM1)
    const tokIns = await sGm1.client.from("mesa_tokens").insert([
      { mesa_id: mesa1Id, mapa_id: map1Id, owner_type: "player", owner_ref: fichaAId, owner_user_id: sPa.user.id, display_name: "Atirador A", grid_x: 2, grid_y: 2, iniciativa: 25, visible_to_players: true },
      { mesa_id: mesa1Id, mapa_id: map1Id, owner_type: "player", owner_ref: fichaBId, owner_user_id: sPb.user.id, display_name: "Franco B", grid_x: 5, grid_y: 2, iniciativa: 15, visible_to_players: true },
      { mesa_id: mesa1Id, mapa_id: map1Id, owner_type: "creature", owner_ref: hidInstId, owner_user_id: null, display_name: "Emboscador Oculto", grid_x: 8, grid_y: 2, iniciativa: 10, visible_to_players: false }
    ]).select("id, owner_ref");
    if (tokIns.error) throw new Error("Tokens: " + tokIns.error.message);
    for (const t of tokIns.data) {
      createdIds.tokens.push(t.id);
      if (t.owner_ref === fichaAId) tokAId = t.id;
      else if (t.owner_ref === fichaBId) tokBId = t.id;
      else tokHidId = t.id;
    }

    // Inscrever Realtime (Fase H) em mesa_combate_sinais para todos os 5 clientes
    for (const [name, sess] of [["gm1", sGm1], ["pa", sPa], ["pb", sPb], ["gm2", sGm2], ["out", sOut]]) {
      await sess.client.realtime.setAuth(sess.token);
      const ch = sess.client
        .channel(`qa13-${name}-${mesa1Id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "mesa_combate_sinais", filter: `mesa_id=eq.${mesa1Id}` }, (payload) => {
          rtEvents[name].push(payload);
        });
      await new Promise((resolve, reject) => {
        const tm = setTimeout(() => reject(new Error(`Realtime subscribe timeout ${name}`)), 10000);
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") { clearTimeout(tm); resolve(); }
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { clearTimeout(tm); reject(new Error(`RT ${name}: ${status}`)); }
        });
      });
      channels.push({ sess, ch });
    }
    record("H0_REALTIME_SUBSCRIBED", true, "5 sessões inscritas em mesa_combate_sinais");

    // Iniciar combate (GM1)
    const startRes = await sGm1.client.rpc("gerenciar_combate", {
      p_mesa_id: mesa1Id,
      p_acao: "iniciar",
      p_participantes: [
        { token_id: tokAId, modo: "ficha", prioridade: 1 },
        { token_id: tokBId, modo: "ficha", prioridade: 2 },
        { token_id: tokHidId, modo: "ficha", prioridade: 3 }
      ]
    });
    if (startRes.error) throw new Error("Iniciar combate: " + startRes.error.message);
    const combatId = startRes.data.combate.id;
    record("SETUP_COMBAT", true, `combate=${combatId} round=1`);

    // ═══ FASE D — TESTES NEGATIVOS DE SEGURANÇA (LIVE HTTP / POSTGREST) ═══
    const dAnon = await rawRpc(null, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-anon", p_weapon_category: "arma_curta"
    });
    record("D1_ANON_DENIED", dAnon.status === 401 && dAnon.json?.code === "42501", `HTTP ${dAnon.status} code=${dAnon.json?.code}`);

    const dHelper = await rawRpc(sPa.token, "calcular_dado_mira_combate", { p_acoes: 1, p_weapon_category: "arma_curta", p_has_scope: false });
    record("D2_INTERNAL_HELPER_REVOKED", (dHelper.status === 401 || dHelper.status === 403) && dHelper.json?.code === "42501", `HTTP ${dHelper.status} code=${dHelper.json?.code}`);

    const dOut = await rawRpc(sOut.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-out", p_weapon_category: "arma_curta"
    });
    record("D3_OUTSIDER_DENIED", dOut.status === 403 || dOut.json?.code === "42501", `HTTP ${dOut.status} code=${dOut.json?.code}`);

    const dGm2 = await rawRpc(sGm2.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-gm2", p_weapon_category: "arma_curta"
    });
    record("D4_OTHER_MESA_GM_DENIED", dGm2.status === 403 || dGm2.json?.code === "42501", `HTTP ${dGm2.status} code=${dGm2.json?.code}`);

    const dCrossPlayer = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-pb-pa", p_weapon_category: "arma_curta"
    });
    record("D5_CROSS_PLAYER_DENIED", dCrossPlayer.status === 403 || dCrossPlayer.json?.code === "42501", `HTTP ${dCrossPlayer.status} code=${dCrossPlayer.json?.code}`);

    const dDirectWrite = await sPa.client.from("mesas").update({ combate_ativo: null }).eq("id", mesa1Id).select("id");
    record("D6_DIRECT_MESA_UPDATE_BLOCKED", !dDirectWrite.data || dDirectWrite.data.length === 0, `rows=${dDirectWrite.data?.length || 0} err=${dDirectWrite.error?.code || "none"}`);

    const dPreTurn = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "invest", p_op_id: "d-preturn", p_weapon_category: "arma_longa"
    });
    record("D7_PRETURN_REJECTED", dPreTurn.status === 400 && dPreTurn.json?.code === "22023", `HTTP ${dPreTurn.status} code=${dPreTurn.json?.code}`);

    const dMelee = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-melee", p_weapon_category: "corpo_a_corpo"
    });
    record("D8_MELEE_REJECTED", dMelee.status === 400 && dMelee.json?.code === "22023", `HTTP ${dMelee.status} code=${dMelee.json?.code}`);

    const dHiddenTarget = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "d-hid", p_weapon_category: "arma_curta", p_target_token_id: tokHidId
    });
    record("D9_HIDDEN_TARGET_DENIED", dHiddenTarget.json?.code === "42501", `HTTP ${dHiddenTarget.status} code=${dHiddenTarget.json?.code}`);

    // Verificar preservação integral do estado após todas as negativas
    const pubAfterD = await sPa.client.rpc("obter_combate_publico", { p_mesa_id: mesa1Id });
    const itemAAfterD = pubAfterD.data.combate.ordem.find((c) => c.token_id === tokAId);
    record("D10_STATE_PRESERVED_AFTER_DENIALS", itemAAfterD.action_state.spentActions === 0 && !itemAAfterD.action_state.aimState, `spent=${itemAAfterD.action_state.spentActions}`);

    // ═══ FASE E + F1 — PROGRESSÃO PADRÃO + REJEIÇÃO DE FALSIFICAÇÕES (F1) ═══
    // F1-1: Arma curta com p_has_scope=true DEVE ser rejeitada (22023)
    const f1ShortScope = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
      p_op_id: "f1-short-scope", p_weapon_category: "arma_curta", p_has_scope: true, p_elevated_position: false
    });
    record("F1_1_SHORT_GUN_SCOPE_REJECTED", f1ShortScope.status === 400 && f1ShortScope.json?.code === "22023", `HTTP ${f1ShortScope.status} code=${f1ShortScope.json?.code}`);

    // F1-2: Jogador A (sem Luneta Aprimorada) tenta forjar p_has_scope=true com arma_longa -> REJEITADO (22023)!
    const f1ForgedScope = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
      p_op_id: "f1-forged-scope", p_weapon_category: "arma_longa", p_has_scope: true, p_elevated_position: false
    });
    record("F1_2_FORGED_SCOPE_REJECTED_BY_SERVER", f1ForgedScope.status === 400 && f1ForgedScope.json?.code === "22023", `HTTP ${f1ForgedScope.status} code=${f1ForgedScope.json?.code}`, true);

    // F1-3: Jogador A solicita p_elevated_position=true sem autorização do Xerife -> REJEITADO (42501)!
    const f1UnauthElev = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
      p_op_id: "f1-unauth-elev", p_weapon_category: "arma_longa", p_has_scope: false, p_elevated_position: true
    });
    record("F1_3_UNAUTHORIZED_ELEVATION_DENIED_42501", f1UnauthElev.status === 403 && f1UnauthElev.json?.code === "42501", `HTTP ${f1UnauthElev.status} code=${f1UnauthElev.json?.code}`, true);

    // F1-4: Jogador A tenta chamar authorize_elevation -> REJEITADO (42501)!
    const f1PlayerAuth = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "authorize_elevation", p_op_id: "f1-pa-auth"
    });
    record("F1_4_PLAYER_AUTHORIZE_ELEVATION_DENIED", f1PlayerAuth.status === 403 && f1PlayerAuth.json?.code === "42501", `HTTP ${f1PlayerAuth.status} code=${f1PlayerAuth.json?.code}`, true);

    // F1-5: Xerife de OUTRA mesa (GM2) tenta autorizar elevação na Mesa 1 -> REJEITADO (42501)!
    const f1Gm2Auth = await rawRpc(sGm2.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "authorize_elevation", p_op_id: "f1-gm2-auth"
    });
    record("F1_5_OTHER_MESA_GM_AUTHORIZE_DENIED", f1Gm2Auth.status === 403 && f1Gm2Auth.json?.code === "42501", `HTTP ${f1Gm2Auth.status} code=${f1Gm2Auth.json?.code}`, true);

    // Progressão padrão válida 1d4→1d6→1d8→1d10→1d12 para Jogador A (arma_curta)
    const stdDice = ["d4", "d6", "d8", "d10", "d12"];
    for (let i = 0; i < 5; i++) {
      const r = await rawRpc(sPa.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
        p_op_id: `e-std-${i + 1}`, p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a", p_has_scope: false, p_elevated_position: false
      });
      const ok = r.status === 200 && r.json?.result?.aimDie === stdDice[i] && r.json?.result?.availableActions === (6 - (i + 1)) && r.json?.result?.hasScope === false && r.json?.result?.elevationBonus === 0;
      record(`E${i + 1}_STD_${stdDice[i].toUpperCase()}`, ok, `die=${r.json?.result?.aimDie} avail=${r.json?.result?.availableActions}`);
    }
    const e6 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "e-std-6", p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a"
    });
    record("E6_SIXTH_ACTION_REJECTED", e6.status === 400 && e6.json?.code === "22023", `HTTP ${e6.status} code=${e6.json?.code}`);

    // G2 — Replay idempotente
    const g2 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
      p_op_id: "e-std-5", p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a", p_has_scope: false, p_elevated_position: false
    });
    record("G2_IDEMPOTENT_REPLAY", g2.status === 200 && g2.json?.result?.idempotentReplay === true && g2.json?.result?.availableActions === 1, `replay=${g2.json?.result?.idempotentReplay} avail=${g2.json?.result?.availableActions}`);

    // H1 — Privacidade: PlayerB via obter_combate_publico NÃO recebe action_state/aimState de PlayerA
    const pubBCheck = await sPb.client.rpc("obter_combate_publico", { p_mesa_id: mesa1Id });
    const itemAForB = pubBCheck.data.combate.ordem.find((c) => c.token_id === tokAId);
    record("H1_PRIVACY_NO_LEAK_TO_PLAYER_B", itemAForB && !("action_state" in itemAForB), `has_action_state=${"action_state" in (itemAForB || {})}`);

    // G4 — Consumo simultâneo (2 conexões HTTP paralelas disputam o mesmo consume da mira ativa 1d12!)
    const [g4a, g4b] = await Promise.all([
      rawRpc(sPa.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "g4-consume-1", p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a"
      }),
      rawRpc(sPa.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "consume", p_op_id: "g4-consume-2", p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a"
      })
    ]);
    const g4Wins = [g4a, g4b].filter((x) => x.status === 200 && x.json?.result?.ok === true && x.json?.result?.confirmed === true && x.json?.result?.consumeStatus === "confirmed");
    const g4Fails = [g4a, g4b].filter((x) => x.status !== 200);
    record("G4_CONCURRENT_DOUBLE_CONSUME", g4Wins.length === 1 && g4Fails.length === 1, `wins=${g4Wins.length} fails=${g4Fails.length} failCode=${g4Fails[0]?.json?.code}`);

    // G5 — Replay do consume vencedor após perda de resposta simulada
    const winnerOpId = g4a.status === 200 ? "g4-consume-1" : "g4-consume-2";
    const g5 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "consume", p_op_id: winnerOpId, p_weapon_category: "arma_curta", p_weapon_id: "w-rev-a"
    });
    record("G5_POST_CONSUME_NETWORK_DROP_REPLAY", g5.status === 200 && g5.json?.result?.idempotentReplay === true && g5.json?.result?.consumeStatus === "idempotent_replay" && g5.json?.result?.consumedAimDie === "d12", `replay=${g5.json?.result?.idempotentReplay} status=${g5.json?.result?.consumeStatus} die=${g5.json?.result?.consumedAimDie}`);

    // G3 — Corrida pela última ação restante de Jogador A (avail: 1 -> 0) com Rifle Simples SEM luneta
    const [g3a, g3b] = await Promise.all([
      rawRpc(sPa.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
        p_op_id: "g3-last-race-1", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-a", p_has_scope: false, p_elevated_position: false
      }),
      rawRpc(sPa.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest",
        p_op_id: "g3-last-race-2", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-a", p_has_scope: false, p_elevated_position: false
      })
    ]);
    const g3Wins = [g3a, g3b].filter((x) => x.status === 200 && x.json?.result?.ok === true);
    const g3Fails = [g3a, g3b].filter((x) => x.status !== 200);
    record("G3_CONCURRENT_LAST_ACTION_RACE", g3Wins.length === 1 && g3Fails.length === 1 && g3Wins[0].json?.result?.availableActions === 0 && g3Wins[0].json?.result?.aimDie === "d4", `wins=${g3Wins.length} fails=${g3Fails.length} die=${g3Wins[0]?.json?.result?.aimDie} avail=${g3Wins[0]?.json?.result?.availableActions}`);

    // G9 — Conflito PT409 com versão obsoleta
    const g9 = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "clear",
      p_op_id: "g9-stale", p_expected_combat_version: 1
    });
    record("G9_PT409_VERSION_CONFLICT", g9.json?.code === "PT409", `HTTP ${g9.status} code=${g9.json?.code}`);

    // Avançar turno para Player B (que POSSUI Luneta Aprimorada + Winchester na ficha!)
    const curState = await sGm1.client.rpc("obter_combate_publico", { p_mesa_id: mesa1Id });
    const nextRes = await sGm1.client.rpc("gerenciar_combate", {
      p_mesa_id: mesa1Id, p_acao: "proximo", p_versao: curState.data.combate.versao, p_combate_id: combatId
    });
    if (nextRes.error) throw new Error("Proximo turno: " + nextRes.error.message);

    // Confirmar post_turn bloqueado para Player A
    const ePost = await rawRpc(sPa.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokAId, p_operacao: "invest", p_op_id: "e-postturn", p_weapon_category: "arma_curta"
    });
    record("E_POST_TURN_BLOCKED", ePost.status === 400 && ePost.json?.code === "22023", `HTTP ${ePost.status} code=${ePost.json?.code}`);

    // Xerife legítimo (GM1) autoriza Posição Elevada para Player B nesta rodada!
    const gmAuthElev = await rawRpc(sGm1.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "authorize_elevation",
      p_op_id: "gm1-auth-elev-b", p_reason: "Torre do Saloon"
    });
    record("F1_6_GM_LEGIT_AUTHORIZE_ELEVATION_PASS", gmAuthElev.status === 200 && gmAuthElev.json?.result?.elevatedPositionAuthorized === true, `HTTP ${gmAuthElev.status}`);

    // Fase E/F: Player B investe 2 ações com Luneta Aprimorada + Arma Longa + Elevado autorizado (1d6+2 → 1d8+2)
    for (let s = 0; s < 2; s++) {
      const expDie = s === 0 ? "d6" : "d8";
      const r = await rawRpc(sPb.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "invest",
        p_op_id: `e-scope-${s + 1}`, p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b", p_has_scope: true, p_elevated_position: true
      });
      const ok = r.status === 200 && r.json?.result?.aimDie === expDie && r.json?.result?.elevationBonus === 2 && r.json?.result?.maxActions === 4;
      record(`E_SCOPED_${s + 1}_${expDie.toUpperCase()}`, ok, `die=${r.json?.result?.aimDie} elev=+${r.json?.result?.elevationBonus} avail=${r.json?.result?.availableActions}`);
    }

    // ═══ FASE F2 — REVALIDAÇÃO APÓS REMOVER / SUBSTITUIR LUNETA APRIMORADA POR LUNETA SIMPLES ═══
    await sPb.client.from("fichas").update({
      dados: {
        nome: "Franco B QA13", iniciativa: "15", defesa: "10",
        "chamber-0": "5", "chamber-1": "5", "chamber-2": "5", "chamber-3": "3", "chamber-4": "3", "chamber-5": "4",
        inventoryItems: [
          { id: "eq-scope-b", name: "Luneta", group: "equipamentos", equipped: true },
          { id: "w-rif-b", name: "Winchester", group: "armas", equipped: true, slotCategory: "arma_longa", attrs: { dano: "d8" } }
        ]
      }
    }).eq("id", fichaBId);

    const f2InvestBlocked = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "invest",
      p_op_id: "f2-inv-after-swap", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b", p_has_scope: true, p_elevated_position: true
    });
    record("F2_1_REMOVED_SCOPE_BLOCKS_INVEST", f2InvestBlocked.status === 400 && f2InvestBlocked.json?.code === "22023", `HTTP ${f2InvestBlocked.status} code=${f2InvestBlocked.json?.code}`, true);

    const f2ConsumeBlocked = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "consume",
      p_op_id: "f2-con-after-swap", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b"
    });
    record("F2_2_REMOVED_SCOPE_BLOCKS_CONSUME", f2ConsumeBlocked.status === 400 && f2ConsumeBlocked.json?.code === "22023", `HTTP ${f2ConsumeBlocked.status} code=${f2ConsumeBlocked.json?.code}`, true);

    // Restaura Luneta Aprimorada para completar 1d10 → 1d12 (ações 3 e 4) e testar 5ª ação + mismatch arma_curta!
    await sPb.client.from("fichas").update({
      dados: {
        nome: "Franco B QA13", iniciativa: "15", defesa: "10",
        "chamber-0": "5", "chamber-1": "5", "chamber-2": "5", "chamber-3": "3", "chamber-4": "3", "chamber-5": "4",
        inventoryItems: [
          { id: "eq-scope-b", name: "Luneta Aprimorada", group: "equipamentos", equipped: true },
          { id: "w-rif-b", name: "Winchester", group: "armas", equipped: true, slotCategory: "arma_longa", attrs: { dano: "d8" } }
        ]
      }
    }).eq("id", fichaBId);

    for (let s = 2; s < 4; s++) {
      const expDie = s === 2 ? "d10" : "d12";
      const r = await rawRpc(sPb.token, "gerenciar_mira_combate", {
        p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "invest",
        p_op_id: `e-scope-${s + 1}`, p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b", p_has_scope: true, p_elevated_position: true
      });
      const ok = r.status === 200 && r.json?.result?.aimDie === expDie && r.json?.result?.elevationBonus === 2 && r.json?.result?.maxActions === 4;
      record(`E_SCOPED_${s + 1}_${expDie.toUpperCase()}`, ok, `die=${r.json?.result?.aimDie} elev=+${r.json?.result?.elevationBonus} avail=${r.json?.result?.availableActions}`);
    }

    // 5ª ação rejeitada (tanto pelo teto 4/4 quanto por saldo=0)
    const eScope5 = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "invest",
      p_op_id: "e-scope-5", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b", p_has_scope: true, p_elevated_position: true
    });
    record("E_SCOPED_5TH_REJECTED", eScope5.status === 400 && eScope5.json?.code === "22023", `HTTP ${eScope5.status} code=${eScope5.json?.code}`);

    // Consumo por arma_curta rejeitado quando mira tem luneta/elevado de arma longa
    const eMismatch = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "consume", p_op_id: "e-mismatch", p_weapon_category: "arma_curta"
    });
    record("E_LONG_GUN_MISMATCH_REJECTED", eMismatch.status === 400 && eMismatch.json?.code === "22023", `HTTP ${eMismatch.status} code=${eMismatch.json?.code}`);

    // F2-3: Xerife revoga posição elevada -> consume rejeitado (42501); reautoriza -> consume confirmado!
    await rawRpc(sGm1.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "revoke_elevation", p_op_id: "gm1-revoke-elev-b"
    });
    const f2RevokedConsume = await rawRpc(sPb.token, "gerenciar_mira_combate", {
      p_mesa_id: mesa1Id, p_combate_id: combatId, p_token_id: tokBId, p_operacao: "consume", p_op_id: "f2-revoked-elev-con", p_weapon_category: "arma_longa", p_weapon_id: "w-rif-b"
    });
    record("F2_3_REVOKED_ELEVATION_BLOCKS_CONSUME", f2RevokedConsume.status === 403 && f2RevokedConsume.json?.code === "42501", `HTTP ${f2RevokedConsume.status} code=${f2RevokedConsume.json?.code}`, true);

    // G8/G10: Reidratação e integridade do ledger
    const rehydB = await sPb.client.rpc("obter_combate_publico", { p_mesa_id: mesa1Id });
    const itemBNow = rehydB.data.combate.ordem.find((c) => c.token_id === tokBId);
    const ledSum = itemBNow.action_state.ledger.filter((l) => l.status === "committed").reduce((acc, l) => acc + l.cost, 0);
    record("G8_G10_REHYDRATION_AND_LEDGER", itemBNow.action_state.aimState.aimDie === "d12" && itemBNow.action_state.spentActions === 4 && ledSum === 4, `die=${itemBNow.action_state.aimState.aimDie} spent=${itemBNow.action_state.spentActions} ledgerSum=${ledSum}`);

    // Fase H: Verificar entrega Realtime para GM1, PA, PB e ZERO eventos para GM2 e Outsider + ausência de action_state no payload de sinal
    await new Promise((r) => setTimeout(r, 1200));
    record("H2_REALTIME_RECEIVED_MEMBERS", rtEvents.gm1.length > 0 && rtEvents.pa.length > 0 && rtEvents.pb.length > 0, `gm1=${rtEvents.gm1.length} pa=${rtEvents.pa.length} pb=${rtEvents.pb.length}`);
    record("H3_REALTIME_ZERO_LEAK_OUTSIDERS", rtEvents.gm2.length === 0 && rtEvents.out.length === 0, `gm2=${rtEvents.gm2.length} out=${rtEvents.out.length}`);
    const signalPayloadStr = JSON.stringify(rtEvents.pb);
    record("H4_REALTIME_SIGNAL_NO_ACTION_STATE_LEAK", !signalPayloadStr.includes("action_state") && !signalPayloadStr.includes("aimState"), `checkedEvents=${rtEvents.pb.length}`);

    // Encerrar combate
    const endState = await sGm1.client.rpc("obter_combate_publico", { p_mesa_id: mesa1Id });
    await sGm1.client.rpc("gerenciar_combate", { p_mesa_id: mesa1Id, p_acao: "encerrar", p_versao: endState.data.combate.versao, p_combate_id: combatId });
  } finally {
    for (const { sess, ch } of channels) {
      try { await sess.client.removeChannel(ch); } catch {}
    }
    // Limpeza autenticada dos objetos criados nas mesas temporárias
    if (mesa1Id) {
      try { await sGm1.client.from("mesa_tokens").delete().eq("mesa_id", mesa1Id); } catch {}
      try { await sPa.client.from("fichas").delete().eq("id", fichaAId); } catch {}
      try { await sPb.client.from("fichas").delete().eq("id", fichaBId); } catch {}
      try { await sGm1.client.from("mesas").delete().eq("id", mesa1Id); } catch {}
    }
    if (mesa2Id) {
      try { await sGm2.client.from("mesas").delete().eq("id", mesa2Id); } catch {}
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log("LIVE_COM13_SUMMARY=" + JSON.stringify({ passed, failed, defectsCount: defects.length, defects, createdIds }));
  process.exit(0);
}

main().catch((err) => {
  console.error("LIVE_COM13_FATAL:", err.stack || err.message);
  process.exit(1);
});
