/**
 * COM-13 — Validação Real em PostgreSQL 17 Descartável (Docker, --network none)
 *
 * Cobre:
 *  1) Bootstrap completo (schema base + COM-05..08 + XER-01..06 + PT409 + COM-09..12 + COM-13)
 *  2) Regressões SQL reais: rls-com05-com08 + rls-com09-com12 + nova suíte rls-com13-progressive-aim.sql
 *  3) Auditoria pg_proc: SECURITY DEFINER, search_path='', ACLs (anon=false, public=false)
 *  4) Corrida real de concorrência com 2 conexões PostgreSQL simultâneas (barreira advisory lock)
 *     disputando a ÚLTIMA ação disponível -> exatamente 1 sucesso, 1 rejeição, saldo nunca negativo
 *  5) Rollback controlado (02-rollback-com13.sql) + reaplicação limpa
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const IMAGE = process.env.PG17_IMAGE || "postgres:17";
const containerName = "os-com13-pg17-" + process.pid;

function docker(args, opts = {}) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: opts.timeout || 120000,
    ...opts
  });
}

function psqlSync(sql, opts = {}) {
  try {
    return execFileSync(
      "docker",
      ["exec", "-i", containerName, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A"],
      { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: opts.timeout || 60000 }
    );
  } catch (err) {
    const details = (err.stderr ? err.stderr.toString("utf8") : "") || (err.stdout ? err.stdout.toString("utf8") : "");
    throw new Error(`psqlSync failed: ${details.trim() || err.message}`);
  }
}

function psqlFileSync(filePath) {
  return psqlSync(fs.readFileSync(filePath, "utf8"));
}

function psqlAsync(sql) {
  return new Promise((resolve) => {
    const child = spawn(
      "docker",
      ["exec", "-i", containerName, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-X", "-q", "-t", "-A"],
      { stdio: ["pipe", "pipe", "pipe"] }
    );
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch {}
      resolve({ code: -1, stdout, stderr: stderr + "\nTIMEOUT", sqlstate: null });
    }, 30000);
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.on("close", (code) => {
      clearTimeout(timer);
      const m = stderr.match(/ERROR:\s+([0-9A-Z]{5}):/);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim(), sqlstate: m ? m[1] : null });
    });
    child.stdin.write(sql);
    child.stdin.end();
  });
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForPostgresReady() {
  for (let i = 0; i < 40; i++) {
    try {
      docker(["exec", containerName, "pg_isready", "-U", "postgres", "-d", "postgres"], { timeout: 5000 });
      return psqlSync("SELECT version();").trim();
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("PG17 container timeout");
}

async function runBarrierRace(lockKey, workerSqlList) {
  const coord = spawn(
    "docker",
    ["exec", "-i", containerName, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-t", "-A"],
    { stdio: ["pipe", "pipe", "pipe"] }
  );
  let ready = false;
  coord.stdout.on("data", (d) => { if (d.toString("utf8").includes("LOCK_ACQUIRED")) ready = true; });
  coord.stdin.write(`SELECT pg_advisory_lock(${lockKey}), 'LOCK_ACQUIRED';\n`);
  for (let i = 0; i < 40 && !ready; i++) await sleep(100);
  if (!ready) { try { coord.kill("SIGKILL"); } catch {} throw new Error("Coordinator barrier lock failed"); }

  const promises = workerSqlList.map((wSql) =>
    psqlAsync(`SELECT pg_advisory_lock_shared(${lockKey}); SELECT pg_advisory_unlock_shared(${lockKey}); ${wSql}`)
  );
  for (let i = 0; i < 50; i++) {
    const waiting = Number(psqlSync(`SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND objid = ${lockKey} AND NOT granted;`).trim());
    if (waiting >= workerSqlList.length) break;
    await sleep(80);
  }
  coord.stdin.write(`SELECT pg_advisory_unlock(${lockKey});\n\\q\n`);
  coord.stdin.end();
  return Promise.all(promises);
}

function buildSupabaseCompatBootstrap() {
  return `
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS storage;
    GRANT USAGE ON SCHEMA auth, public, storage TO anon, authenticated, service_role;
    CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub', '')
      )::uuid;
    $f$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
    CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text NOT NULL);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $f$ SELECT string_to_array(name, '/'); $f$;
    GRANT EXECUTE ON FUNCTION storage.foldername(text) TO anon, authenticated, service_role;
    DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN CREATE PUBLICATION supabase_realtime; END IF; END $$;
  `;
}

async function main() {
  console.log(`Starting disposable PostgreSQL 17 container (${IMAGE})...`);
  docker(["run", "-d", "--rm", "--network", "none", "--name", containerName, "-e", "POSTGRES_PASSWORD=postgres", "-e", "POSTGRES_DB=postgres", IMAGE]);

  try {
    const pgVersion = await waitForPostgresReady();
    console.log("PG_VERSION:", pgVersion);

    psqlSync(buildSupabaseCompatBootstrap());
    psqlFileSync(path.join(root, "database/homologacao-com05-com08/00-schema-base-homologacao.sql"));
    psqlSync(`
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.fichas, public.mesa_tokens, public.eventos_mesa, public.membros_mesa, public.usuarios TO authenticated;
      GRANT SELECT, UPDATE ON public.mesas TO authenticated;
      GRANT SELECT ON public.mesa_combate_sinais, public.mesa_mapa_sinais, public.mesa_token_status, public.itens_entregues_pendentes TO authenticated;
    `);
    psqlFileSync(path.join(root, "supabase/migrations/20261116210603_com05_com08_combat_state_and_actions.sql"));
    psqlFileSync(path.join(root, "supabase/migrations/20261117151310_xerife_6b_foundation.sql"));
    psqlFileSync(path.join(root, "supabase/migrations/20261118101800_xerife_6b_instance_combat.sql"));
    psqlFileSync(path.join(root, "supabase/migrations/20261118153000_xerife_6b_instance_conflict_pt409.sql"));
    psqlFileSync(path.join(root, "supabase/migrations/20261119120000_com09_com12_reactions_and_opportunities.sql"));
    psqlFileSync(path.join(root, "supabase/migrations/20261119170000_com13_progressive_aim.sql"));

    // 1. Suítes RLS (COM-05..08, COM-09..12, COM-13)
    const r0508 = psqlFileSync(path.join(root, "tests/rls-com05-com08-combat-actions.sql")).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(r0508.length === 12 && r0508.every((l) => l.endsWith("|PASS")), "rls-com05-com08 failed");
    const r0912 = psqlFileSync(path.join(root, "tests/rls-com09-com12-reactions.sql")).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(r0912.length >= 6 && r0912.every((l) => l.endsWith("|PASS")), "rls-com09-com12 failed");
    const r13 = psqlFileSync(path.join(root, "tests/rls-com13-progressive-aim.sql")).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(r13.length === 14 && r13.every((l) => l.endsWith("|PASS")), "rls-com13 failed: " + r13.join("\n"));
    console.log(`RLS_SUITES: COM-05..08=${r0508.length} PASS | COM-09..12=${r0912.length} PASS | COM-13=${r13.length} PASS`);

    // 2. Auditoria pg_proc
    const procAudit = JSON.parse(
      psqlSync(`
        SELECT jsonb_build_object(
          'gerenciar_mira_combate', (
            SELECT jsonb_build_object(
              'prosecdef', p.prosecdef,
              'proconfig', p.proconfig,
              'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
              'public_exec', has_function_privilege('public', p.oid, 'EXECUTE'),
              'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE')
            ) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'gerenciar_mira_combate'
          ),
          'calcular_dado_mira_combate', (
            SELECT jsonb_build_object(
              'prosecdef', p.prosecdef,
              'proconfig', p.proconfig,
              'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
              'public_exec', has_function_privilege('public', p.oid, 'EXECUTE'),
              'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE')
            ) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'public' AND p.proname = 'calcular_dado_mira_combate'
          )
        );
      `).trim()
    );
    assert.equal(procAudit.gerenciar_mira_combate.prosecdef, true);
    assert.ok(
      Array.isArray(procAudit.gerenciar_mira_combate.proconfig) &&
        procAudit.gerenciar_mira_combate.proconfig.some((c) => c === 'search_path=""' || c === "search_path="),
      "gerenciar_mira_combate search_path must be empty"
    );
    assert.equal(procAudit.gerenciar_mira_combate.anon_exec, false);
    assert.equal(procAudit.gerenciar_mira_combate.public_exec, false);
    assert.equal(procAudit.gerenciar_mira_combate.auth_exec, true);
    assert.equal(procAudit.calcular_dado_mira_combate.prosecdef, false);
    assert.ok(
      Array.isArray(procAudit.calcular_dado_mira_combate.proconfig) &&
        procAudit.calcular_dado_mira_combate.proconfig.some((c) => c === 'search_path=""' || c === "search_path="),
      "calcular_dado_mira_combate search_path must be empty"
    );
    assert.equal(procAudit.calcular_dado_mira_combate.anon_exec, false);
    assert.equal(procAudit.calcular_dado_mira_combate.public_exec, false);
    assert.equal(procAudit.calcular_dado_mira_combate.auth_exec, false);
    console.log("PG_PROC_AUDIT: PASS", JSON.stringify(procAudit));

    // 3. Corrida real de concorrência (2 conexões disputando a ÚLTIMA ação disponível)
    const gm = "11111111-1111-4111-8111-111111111901";
    const pa = "22222222-2222-4222-8222-222222222901";
    const mesa = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa901";
    const map1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb901";
    const fichaA = "eeeeeeee-eeee-4eee-8eee-eeeeeeeee901";
    const tokA = "dddddddd-dddd-4ddd-8ddd-ddddddddd901";

    const setupRaw = psqlSync(`
      BEGIN;
      INSERT INTO auth.users (id, email) VALUES ('${gm}', 'gm9@t.local'), ('${pa}', 'pa9@t.local') ON CONFLICT DO NOTHING;
      INSERT INTO public.usuarios (id, username, email) VALUES ('${gm}', 'gm9_com13', 'gm9@t.local'), ('${pa}', 'pa9_com13', 'pa9@t.local') ON CONFLICT DO NOTHING;
      INSERT INTO public.mesas (id, nome, codigo_convite, mestre_id, mapas, mapa_ativo_jogadores_id, npcs_mesa, cena_ativa)
      VALUES ('${mesa}', 'Race Mesa', 'RACE13', '${gm}', jsonb_build_array(jsonb_build_object('id', '${map1}', 'slot', 1, 'nome', 'M1', 'grid_cols', 24)), '${map1}', '[]'::jsonb, '[]'::jsonb);
      INSERT INTO public.membros_mesa (mesa_id, usuario_id, cargo) VALUES ('${mesa}', '${gm}', 'mestre'), ('${mesa}', '${pa}', 'jogador');
      INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados)
      VALUES ('${fichaA}', '${pa}', '${mesa}', 'PA', 1, 'Pistoleiro', '{"nome":"PA","iniciativa":"0"}'::jsonb);
      INSERT INTO public.mesa_tokens (id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id, display_name, grid_x, grid_y, iniciativa, visible_to_players)
      VALUES ('${tokA}', '${mesa}', '${map1}', 'player', '${fichaA}', '${pa}', 'PA', 1, 1, 0, true);
      SET LOCAL ROLE authenticated;
      SELECT set_config('request.jwt.claim.sub', '${gm}', true);
      SELECT public.gerenciar_combate('${mesa}', 'iniciar', NULL, jsonb_build_array(jsonb_build_object('token_id', '${tokA}', 'modo', 'ficha', 'prioridade', 1)))->>'combate';
      COMMIT;
    `);
    const lines = setupRaw.trim().split(/\r?\n/).filter(Boolean);
    const combatStart = JSON.parse(lines[lines.length - 1]);
    const cid = combatStart.id;

    // Jogador PA tem iniciativa 0 -> exatamente 1 ação disponível!
    // Duas conexões simultâneas disputam a ÚLTIMA ação (uma com op-race-1, outra com op-race-2, sem expected_version para testar lock FOR UPDATE + verificação de saldo real).
    const race1 = await runBarrierRace(13001, [
      `BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${pa}', true); SELECT public.gerenciar_mira_combate('${mesa}', '${cid}', '${tokA}', 'invest', 'op-race-1', 'arma_curta'); COMMIT;`,
      `BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${pa}', true); SELECT public.gerenciar_mira_combate('${mesa}', '${cid}', '${tokA}', 'invest', 'op-race-2', 'arma_curta'); COMMIT;`
    ]);
    const race1Ok = race1.filter((r) => r.code === 0);
    const race1Fail = race1.filter((r) => r.code !== 0);
    assert.equal(race1Ok.length, 1, `Expected 1 winner in last-action race, got ${race1Ok.length}: ${JSON.stringify(race1)}`);
    assert.equal(race1Fail.length, 1);
    assert.equal(race1Fail[0].sqlstate, "22023");

    const postRaceAs = JSON.parse(
      psqlSync(`SELECT combate_ativo->'ordem'->0->'action_state' FROM public.mesas WHERE id = '${mesa}';`).trim()
    );
    assert.equal(postRaceAs.spentActions, 1);
    assert.equal(postRaceAs.initialBudget - postRaceAs.spentActions, 0);
    assert.equal(postRaceAs.aimState.actionsInvested, 1);
    assert.equal(postRaceAs.aimState.aimDie, "d4");
    console.log("CONCURRENCY_RACE_LAST_ACTION: PASS (1 winner, 1 rejected 22023, avail=0, aim=d4)");

    // Corrida 2: duas conexões simultâneas enviando o MESMO opId (replay concorrente -> ambas retornam OK sem cobrança dupla!)
    const race2 = await runBarrierRace(13002, [
      `BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${pa}', true); SELECT public.gerenciar_mira_combate('${mesa}', '${cid}', '${tokA}', 'consume', 'op-consume-dup', 'arma_curta'); COMMIT;`,
      `BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${pa}', true); SELECT public.gerenciar_mira_combate('${mesa}', '${cid}', '${tokA}', 'consume', 'op-consume-dup', 'arma_curta'); COMMIT;`
    ]);
    assert.equal(race2.filter((r) => r.code === 0).length, 2, `Concurrent identical opId should both succeed via idempotency: ${JSON.stringify(race2)}`);
    const postRace2As = JSON.parse(
      psqlSync(`SELECT combate_ativo->'ordem'->0->'action_state' FROM public.mesas WHERE id = '${mesa}';`).trim()
    );
    assert.equal(postRace2As.aimState.status, "consumed");
    assert.equal(postRace2As.spentActions, 1);
    console.log("CONCURRENCY_RACE_IDEMPOTENT_REPLAY: PASS (2/2 OK, single state transition)");

    // 4. Rollback controlado e reaplicação limpa
    psqlFileSync(path.join(root, "database/com13-mira-progressiva/02-rollback-com13.sql"));
    const afterRb = Number(
      psqlSync(`SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname='public' AND p.proname IN ('gerenciar_mira_combate','calcular_dado_mira_combate');`).trim()
    );
    assert.equal(afterRb, 0, "Rollback must remove both COM-13 functions");
    // Re-run COM-09..12 RLS after rollback to prove zero collateral impact
    const r0912AfterRb = psqlFileSync(path.join(root, "tests/rls-com09-com12-reactions.sql")).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(r0912AfterRb.every((l) => l.endsWith("|PASS")), "COM-09..12 broken after COM-13 rollback");
    // Reapply COM-13 cleanly and re-run COM-13 RLS
    psqlFileSync(path.join(root, "supabase/migrations/20261119170000_com13_progressive_aim.sql"));
    const r13Reapply = psqlFileSync(path.join(root, "tests/rls-com13-progressive-aim.sql")).trim().split(/\r?\n/).filter(Boolean);
    assert.ok(r13Reapply.length === 14 && r13Reapply.every((l) => l.endsWith("|PASS")), "Reapply failed");
    console.log("ROLLBACK_AND_REAPPLY: PASS (0 collateral impact, 14/14 PASS after reapply)");
    console.log("COM13_PG17_ALL_PASS=true");
  } finally {
    try { docker(["rm", "-f", containerName], { timeout: 15000 }); } catch {}
  }
}

module.exports = { buildSupabaseCompatBootstrap };
if (require.main === module) main().catch((err) => {
  console.error("COM13_PG17_FATAL:", err.stack || err.message);
  process.exit(1);
});
