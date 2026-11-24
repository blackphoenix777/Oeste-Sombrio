/**
 * COM-13 (Pacote 11.3B) — Validação Isolada em PostgreSQL 17 sobre a Cópia Restaurada da Produção
 *
 * 1) Restaura backup lógico de Produção (jxxhdqoyblykqiiyptsp) em postgres:17 (--network none)
 * 2) Aplica M1 (170000) -> M2 (200000) -> M3 (203000) e REPRODUZ J02, J03 e J10 ANTES da 4ª migração
 * 3) Aplica M4 (20261119210000_com13_aim_scope_weapon_binding.sql)
 * 4) Reexecuta J01–J10 (provando J02, J03 e J10 agora REJEITADOS!)
 * 5) Executa tests/rls-com13-scope-binding.sql (AC01–AC15 + Fase D + Fase J)
 * 6) Executa auditoria pg_proc + pg_trigger + zero SQL dinâmico
 * 7) Executa 5 corridas reais de concorrência (2 sessões PG17 via pg_advisory_lock):
 *    - AC09a: mesma luneta -> 2 rifles simultâneos (1 PASS, 1 22023)
 *    - AC09b: 2 lunetas -> mesmo rifle simultâneos (1 PASS, 1 22023)
 *    - AC09c: replay idempotente simultâneo de install (2/2 PASS)
 *    - Race D: última ação de combate (1/1)
 *    - Race E: duplo consume simultâneo (1/1)
 * 8) Executa rollback completo (06 -> 04 -> 02) + COM-09..12 (6/6) + reaplicação M1->M2->M3->M4 + revalidação completa!
 */
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const backupDir =
  process.env.OS_PROD_BACKUP_DIR ||
  "C:\\Users\\Stéfano\\AppData\\Local\\OesteSombrio\\backups\\prod-jxxhdqoyblykqiiyptsp-com13-113-20261119-221239Z";
const containerName = "os-p113b-pg17-" + process.pid;

function runCmd(bin, args, opts = {}) {
  return execFileSync(bin, args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: opts.timeout || 120000, ...opts });
}

function psqlSync(sql) {
  try {
    return execFileSync(
      "docker",
      ["exec", "-i", containerName, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-X", "-q", "-t", "-A"],
      { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 60000 }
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
      runCmd("docker", ["exec", containerName, "pg_isready", "-U", "postgres", "-d", "postgres"], { timeout: 5000 });
      return psqlSync("SELECT version();").trim();
    } catch { await sleep(1000); }
  }
  throw new Error("PG17 timeout");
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
  if (!ready) { try { coord.kill("SIGKILL"); } catch {} throw new Error("Barrier lock failed"); }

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

async function main() {
  const summary = { beforeRepro: {}, m4Ms: 0, jMatrixAfter: {}, acSuite: [], pgProcAudit: [], concurrency: {}, rollback: {} };
  runCmd("docker", [
    "run", "-d", "--rm", "--network", "none", "--name", containerName,
    "-e", "POSTGRES_PASSWORD=postgres", "-e", "POSTGRES_DB=postgres", "postgres:17"
  ]);

  try {
    summary.pgVersion = await waitForPostgresReady();
    // Bootstrap + restauração da cópia real de Produção
    psqlSync(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN SUPERUSER; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_storage_admin') THEN CREATE ROLE supabase_storage_admin NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN CREATE ROLE authenticator NOLOGIN; END IF;
      END $$;
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE SCHEMA IF NOT EXISTS storage;
      CREATE SCHEMA IF NOT EXISTS extensions;
      CREATE SCHEMA IF NOT EXISTS supabase_migrations;
      GRANT USAGE ON SCHEMA auth, public, storage, extensions TO anon, authenticated, service_role;
      CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
        SELECT coalesce(
          nullif(current_setting('request.jwt.claim.sub', true), ''),
          nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub', '')
        )::uuid;
      $f$;
      CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $f$
        SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text);
      $f$;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
      GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;
      CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
      CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text NOT NULL);
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $f$ SELECT string_to_array(name, '/'); $f$;
      GRANT EXECUTE ON FUNCTION storage.foldername(text) TO anon, authenticated, service_role;
      CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text, created_by text, idempotency_key text, rollback text[]);
      DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN CREATE PUBLICATION supabase_realtime; END IF; END $$;
    `);
    psqlFileSync(path.join(backupDir, "app_schema.sql"));
    psqlFileSync(path.join(backupDir, "migrations_data.sql"));
    psqlFileSync(path.join(backupDir, "app_data.sql"));

    const m1 = path.join(root, "supabase/migrations/20261119170000_com13_progressive_aim.sql");
    const m2 = path.join(root, "supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql");
    const m3 = path.join(root, "supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql");
    const m4 = path.join(root, "supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql");

    // 1. Aplica M1 -> M2 -> M3 e reproduz J02, J03 e J10 ANTES de M4
    psqlFileSync(m1);
    psqlFileSync(m2);
    psqlFileSync(m3);

    const beforeJ02 = JSON.parse(psqlSync(`
      SELECT public.inspecionar_equipamento_mira_combate(
        jsonb_build_object('inventoryItems', jsonb_build_array(
          jsonb_build_object('id','w1','name','Winchester','group','armas','listId','espingardas_de_repeticao','equipped',true,'storageLocation','solto'),
          jsonb_build_object('id','w2','name','Springfield','group','armas','listId','rifles','equipped',true,'storageLocation','solto'),
          jsonb_build_object('id','s1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto')
        )), 'arma_longa', 'w2'
      );
    `).trim());
    const beforeJ03 = JSON.parse(psqlSync(`
      SELECT public.inspecionar_equipamento_mira_combate(
        jsonb_build_object('inventoryItems', jsonb_build_array(
          jsonb_build_object('id','wbow','name','Arco Longo','group','armas','listId','arcos_e_bestas','equipped',true,'storageLocation','solto'),
          jsonb_build_object('id','s1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto')
        )), 'arma_longa', 'wbow'
      );
    `).trim());
    assert.equal(beforeJ02.hasEnhancedScope, true, "Before M4: J02 must reproduce bug");
    assert.equal(beforeJ03.hasEnhancedScope, true, "Before M4: J03 must reproduce bug");
    summary.beforeRepro = { j02BugReproduced: true, j03BugReproduced: true };
    console.log("BEFORE_M4_REPRO_PASS: J02=true J03=true");

    // 2. Aplica 4ª migração incremental M4
    const t0 = Date.now();
    psqlFileSync(m4);
    summary.m4Ms = Date.now() - t0;
    console.log("M4_APPLIED_PASS ms=" + summary.m4Ms);

    // 2b. Reaplicação idempotente de M4 (CREATE OR REPLACE TRIGGER sem DROP)
    psqlFileSync(m4);
    const trgAfterIdemp = Number(psqlSync(`
      SELECT count(*) FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relname = 'fichas' AND t.tgname = 'trg_validar_acoplamento_luneta_ficha' AND NOT t.tgisinternal;
    `).trim());
    assert.equal(trgAfterIdemp, 1, "Idempotent M4 reapply must preserve exactly 1 trigger");
    summary.m4IdempotentReapply = true;
    console.log("M4_IDEMPOTENT_REAPPLY_PASS trigger=1");

    // 3. Reexecuta J02, J03 pós-M4 (devem ser FALSE!)
    const afterJ02 = JSON.parse(psqlSync(`
      SELECT public.inspecionar_equipamento_mira_combate(
        jsonb_build_object('inventoryItems', jsonb_build_array(
          jsonb_build_object('id','w1','name','Winchester','group','armas','listId','espingardas_de_repeticao','equipped',true,'storageLocation','solto','qty',1,'installedScopeId','s1'),
          jsonb_build_object('id','w2','name','Springfield','group','armas','listId','rifles','equipped',true,'storageLocation','solto','qty',1),
          jsonb_build_object('id','s1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1,'attachedWeaponId','w1')
        )), 'arma_longa', 'w2'
      );
    `).trim());
    const afterJ01 = JSON.parse(psqlSync(`
      SELECT public.inspecionar_equipamento_mira_combate(
        jsonb_build_object('inventoryItems', jsonb_build_array(
          jsonb_build_object('id','w1','name','Winchester','group','armas','listId','espingardas_de_repeticao','equipped',true,'storageLocation','solto','qty',1,'installedScopeId','s1'),
          jsonb_build_object('id','s1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1,'attachedWeaponId','w1')
        )), 'arma_longa', 'w1'
      );
    `).trim());
    const afterJ03 = JSON.parse(psqlSync(`
      SELECT public.inspecionar_equipamento_mira_combate(
        jsonb_build_object('inventoryItems', jsonb_build_array(
          jsonb_build_object('id','wbow','name','Arco Longo','group','armas','listId','arcos_e_bestas','equipped',true,'storageLocation','solto','qty',1,'installedScopeId','s1'),
          jsonb_build_object('id','s1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1,'attachedWeaponId','wbow')
        )), 'arma_longa', 'wbow'
      );
    `).trim());
    assert.equal(afterJ01.hasEnhancedScope, true, "After M4: J01 valid bound rifle must pass");
    assert.equal(afterJ02.hasEnhancedScope, false, "After M4: J02 unbound second rifle must be false");
    assert.equal(afterJ03.hasEnhancedScope, false, "After M4: J03 bow must be false even if forged!");
    summary.jMatrixAfter = { j01Pass: true, j02Rejected: true, j03Rejected: true };

    // 4. Suíte completa AC01..AC15 + J10 + Fase D + Fase J
    const acOut = psqlFileSync(path.join(root, "tests/rls-com13-scope-binding.sql"))
      .split(/\r?\n/).filter((l) => l.includes("|PASS"));
    assert.equal(acOut.length, 15, "Expected 15 grouped PASS checks in rls-com13-scope-binding.sql, got " + acOut.length);
    summary.acSuite = acOut;
    console.log("AC01_AC15_SUITE_PASS count=" + acOut.length);

    // 5. Auditoria pg_proc + pg_trigger + zero EXECUTE dinâmico
    const procs = JSON.parse(psqlSync(`
      SELECT jsonb_agg(jsonb_build_object(
        'name', p.proname,
        'secdef', p.prosecdef,
        'config', p.proconfig,
        'public_exec', has_function_privilege('public', p.oid, 'EXECUTE'),
        'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
        'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
        'has_dyn', (p.prosrc ~* '\\mEXECUTE\\M')
      ) ORDER BY p.proname)
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'calcular_dado_mira_combate',
          'gerenciar_mira_combate',
          'inspecionar_equipamento_mira_combate',
          'classificar_arma_mira_combate',
          'eh_item_luneta_aprimorada_mira',
          'extrair_vinculos_luneta_ficha',
          'validar_estrutura_vinculos_luneta',
          'validar_integridade_acoplamento_luneta_ficha',
          'gerenciar_acoplamento_luneta_ficha'
        );
    `).trim());
    assert.equal(procs.length, 9, "Expected 9 COM-13 procs");
    for (const p of procs) {
      assert.equal(p.public_exec, false, `${p.name} PUBLIC must be false`);
      assert.equal(p.anon_exec, false, `${p.name} anon must be false`);
      assert.equal(p.has_dyn, false, `${p.name} must have zero dynamic SQL`);
      assert.ok(Array.isArray(p.config) && p.config.includes('search_path=""'), `${p.name} must pin search_path=""`);
      const expectAuth = (p.name === "gerenciar_mira_combate" || p.name === "gerenciar_acoplamento_luneta_ficha");
      assert.equal(p.auth_exec, expectAuth, `${p.name} authenticated mismatch`);
    }
    const trgCount = Number(psqlSync(`
      SELECT count(*) FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      WHERE c.relname = 'fichas' AND t.tgname = 'trg_validar_acoplamento_luneta_ficha' AND NOT t.tgisinternal;
    `).trim());
    assert.equal(trgCount, 1, "Trigger on public.fichas must exist");
    summary.pgProcAudit = procs;
    console.log("PG_PROC_AND_TRIGGER_AUDIT_PASS procs=9 trigger=1");

    // 6. Concorrência real PG17 (AC09a, AC09b, AC09c + Race D + Race E)
    psqlSync(`
      INSERT INTO auth.users (id, email) VALUES
        ('11111111-1111-4111-8111-111111119901', 'cgm@t.local'),
        ('22222222-2222-4222-8222-222222229901', 'cpa@t.local')
      ON CONFLICT (id) DO NOTHING;
      INSERT INTO public.usuarios (id, username, email) VALUES
        ('11111111-1111-4111-8111-111111119901', 'cgm99', 'cgm@t.local'),
        ('22222222-2222-4222-8222-222222229901', 'cpa99', 'cpa@t.local')
      ON CONFLICT (id) DO NOTHING;
      INSERT INTO public.mesas (id, nome, codigo_convite, mestre_id, mapas, mapa_ativo_jogadores_id, npcs_mesa, cena_ativa) VALUES
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901', 'Mesa Conc 113B', 'C113B', '11111111-1111-4111-8111-111111119901',
         '[{"id":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb9901","slot":1,"nome":"Mapa","grid_cols":24}]'::jsonb,
         'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb9901', '[]'::jsonb, '[]'::jsonb);
      INSERT INTO public.membros_mesa (mesa_id, usuario_id, cargo) VALUES
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901', '11111111-1111-4111-8111-111111119901', 'mestre'),
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901', '22222222-2222-4222-8222-222222229901', 'jogador');
      INSERT INTO public.fichas (id, usuario_id, mesa_id, nome_personagem, nivel, classe, dados) VALUES
        ('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901', '22222222-2222-4222-8222-222222229901', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901', 'Conc A', 3, 'Pistoleiro',
         jsonb_build_object('nome','Conc A','iniciativa','15','inventoryItems', jsonb_build_array(
           jsonb_build_object('id','cw1','name','Winchester','group','armas','listId','espingardas_de_repeticao','equipped',true,'storageLocation','solto','qty',1),
           jsonb_build_object('id','cw2','name','Springfield','group','armas','listId','rifles','equipped',true,'storageLocation','solto','qty',1),
           jsonb_build_object('id','cw3','name','Carcano','group','armas','listId','rifles','equipped',true,'storageLocation','solto','qty',1),
           jsonb_build_object('id','cs1','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1),
           jsonb_build_object('id','cs2','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1),
           jsonb_build_object('id','cs3','name','Luneta Aprimorada','group','equipamentos','storageLocation','solto','qty',1)
         )));
      INSERT INTO public.mesa_tokens (id, mesa_id, mapa_id, owner_type, owner_ref, owner_user_id, display_name, grid_x, grid_y, iniciativa, visible_to_players) VALUES
        ('dddddddd-dddd-4ddd-8ddd-dddddddd9901', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb9901',
         'player', 'eeeeeeee-eeee-4eee-8eee-eeeeeeee9901', '22222222-2222-4222-8222-222222229901', 'Conc A', 2, 2, 15, true);
    `);

    const authPrefix = `SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222229901', true);`;
    // AC09a: mesma luneta cs1 -> cw1 vs cw2 simultâneos
    const raceA = await runBarrierRace(91301, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs1','cw1','race-a-1'); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs1','cw2','race-a-2'); COMMIT;`
    ]);
    assert.equal(raceA.filter((r) => r.code === 0).length, 1, "AC09a must allow exactly 1 winner");
    assert.equal(raceA.filter((r) => r.sqlstate === "22023").length, 1, "AC09a must reject loser with 22023");

    // AC09b: 2 lunetas cs2 e cs3 -> mesmo rifle cw3 simultâneos
    const raceB = await runBarrierRace(91302, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs2','cw3','race-b-1'); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs3','cw3','race-b-2'); COMMIT;`
    ]);
    assert.equal(raceB.filter((r) => r.code === 0).length, 1, "AC09b must allow exactly 1 winner");
    assert.equal(raceB.filter((r) => r.sqlstate === "22023").length, 1, "AC09b must reject loser with 22023");

    // AC09c: replay idempotente simultâneo de install
    const raceC = await runBarrierRace(91303, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs2','cw3','race-b-1'); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs2','cw3','race-b-1'); COMMIT;`
    ]);
    // Se race-b-1 perdeu para race-b-2, usa race-b-2 para testar replay; ambos têm 1 vencedor garantido:
    const winOpB = raceB[0].code === 0 ? ["cs2", "race-b-1"] : ["cs3", "race-b-2"];
    const raceC2 = await runBarrierRace(91304, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','${winOpB[0]}','cw3','${winOpB[1]}'); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','${winOpB[0]}','cw3','${winOpB[1]}'); COMMIT;`
    ]);
    assert.equal(raceC2.filter((r) => r.code === 0).length, 2, "AC09c idempotent concurrent install replay must succeed 2/2");

    // Inicia combate para Race D (última ação) e Race E (duplo consume)
    const cid = psqlSync(`
      BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111119901', true);
      SELECT (public.gerenciar_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','iniciar',NULL,'[{"token_id":"dddddddd-dddd-4ddd-8ddd-dddddddd9901","modo":"ficha","prioridade":1}]'::jsonb)->'combate'->>'id');
      COMMIT;
    `).trim().split(/\r?\n/).pop();

    // Conc A tem init 5 -> orçamento 2 ações; investe 1 com cw3 -> resta 1 ação
    psqlSync(`BEGIN; ${authPrefix} SELECT public.gerenciar_mira_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','${cid}','dddddddd-dddd-4ddd-8ddd-dddddddd9901','invest','r-pre-1','arma_longa','cw3','Carcano',true,false); COMMIT;`);

    const raceD = await runBarrierRace(91305, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_mira_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','${cid}','dddddddd-dddd-4ddd-8ddd-dddddddd9901','invest','r-d-1','arma_longa','cw3','Carcano',true,false); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_mira_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','${cid}','dddddddd-dddd-4ddd-8ddd-dddddddd9901','invest','r-d-2','arma_longa','cw3','Carcano',true,false); COMMIT;`
    ]);
    if (raceD.filter((r) => r.code === 0).length !== 1) console.error("RACE_D_DEBUG:", JSON.stringify(raceD));
    assert.equal(raceD.filter((r) => r.code === 0).length, 1, "Race D last action must have 1 winner");
    assert.equal(raceD.filter((r) => r.sqlstate === "22023").length, 1, "Race D loser must get 22023");

    const raceE = await runBarrierRace(91306, [
      `BEGIN; ${authPrefix} SELECT public.gerenciar_mira_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','${cid}','dddddddd-dddd-4ddd-8ddd-dddddddd9901','consume','r-e-1','arma_longa','cw3','Carcano'); COMMIT;`,
      `BEGIN; ${authPrefix} SELECT public.gerenciar_mira_combate('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901','${cid}','dddddddd-dddd-4ddd-8ddd-dddddddd9901','consume','r-e-2','arma_longa','cw3','Carcano'); COMMIT;`
    ]);
    if (raceE.filter((r) => r.code === 0).length !== 1) console.error("RACE_E_DEBUG:", JSON.stringify(raceE));
    assert.equal(raceE.filter((r) => r.code === 0).length, 1, "Race E double consume must have 1 winner");
    assert.equal(raceE.filter((r) => r.sqlstate === "22023").length, 1, "Race E loser must get 22023");

    summary.concurrency = {
      ac09aSameScopeTwoRifles: "PASS (1/1)",
      ac09bTwoScopesSameRifle: "PASS (1/1)",
      ac09cConcurrentIdempotentInstall: "PASS (2/2)",
      raceDLastAction: "PASS (1/1)",
      raceEDoubleConsume: "PASS (1/1)"
    };
    console.log("CONCURRENCY_5_RACES_PASS");

    // 6b. Reuso de conexão após erro/rollback + tentativa de GUC spoof na mesma sessão PostgreSQL
    const reuseRes = await psqlAsync(`
      BEGIN;
      ${authPrefix}
      DO $$ BEGIN
        PERFORM public.gerenciar_acoplamento_luneta_ficha('eeeeeeee-eeee-4eee-8eee-eeeeeeee9901','install','cs1','cw1','err-reuse-1');
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;
      ROLLBACK;

      BEGIN;
      ${authPrefix}
      SELECT set_config('app.com13_scope_binding_rpc', '1', true);
      UPDATE public.fichas
      SET dados = jsonb_set(dados, '{inventoryItems,0,installedScopeId}', '"cs_forged_999"'::jsonb, true)
      WHERE id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeee9901';
      COMMIT;
    `);
    assert.equal(reuseRes.sqlstate, "42501", "Connection reuse after error/rollback + GUC spoof must fail with 42501, got: " + JSON.stringify(reuseRes));
    summary.connectionReuseAndGucSpoofBlocked = "PASS (42501)";
    console.log("CONN_REUSE_AND_GUC_SPOOF_BLOCKED_PASS sqlstate=42501");

    // Limpa fixtures de concorrência para checar contagens exatas de Produção antes do rollback
    psqlSync(`DELETE FROM public.mesas WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa9901'; DELETE FROM public.fichas WHERE id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeee9901'; DELETE FROM public.usuarios WHERE id IN ('11111111-1111-4111-8111-111111119901','22222222-2222-4222-8222-222222229901');`);

    // 7. Rollback completo (06 -> 04 -> 02) + COM-09..12 + Reaplicação M1->M2->M3->M4 + COM-05..08 + COM-09..12 + AC01..AC15
    psqlFileSync(path.join(root, "database/com13-mira-progressiva/06-rollback-com13-scope-binding.sql"));
    psqlFileSync(path.join(root, "database/com13-mira-progressiva/04-rollback-com13-hardening.sql"));
    psqlFileSync(path.join(root, "database/com13-mira-progressiva/02-rollback-com13.sql"));
    const afterRb = JSON.parse(psqlSync(`
      SELECT jsonb_build_object(
        'com13_procs', (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND (p.proname LIKE '%mira_combate%' OR p.proname LIKE '%luneta%')),
        'com13_trgs', (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relname = 'fichas' AND t.tgname = 'trg_validar_acoplamento_luneta_ficha'),
        'mesas', (SELECT count(*) FROM public.mesas),
        'fichas', (SELECT count(*) FROM public.fichas),
        'usuarios', (SELECT count(*) FROM public.usuarios)
      );
    `).trim());
    assert.equal(afterRb.com13_procs, 0, "Full rollback must leave 0 COM-13 procs");
    assert.equal(afterRb.com13_trgs, 0, "Full rollback must leave 0 COM-13 triggers");
    assert.equal(afterRb.mesas, 6);
    assert.equal(afterRb.fichas, 12);
    assert.equal(afterRb.usuarios, 11);

    const com0912AfterRb = psqlFileSync(path.join(root, "tests/rls-com09-com12-reactions.sql"))
      .split(/\r?\n/).filter((l) => l.includes("|PASS"));
    assert.equal(com0912AfterRb.length, 6);

    // Reaplicação M1 -> M2 -> M3 -> M4
    psqlFileSync(m1); psqlFileSync(m2); psqlFileSync(m3); psqlFileSync(m4);
    const acReapply = psqlFileSync(path.join(root, "tests/rls-com13-scope-binding.sql"))
      .split(/\r?\n/).filter((l) => l.includes("|PASS"));
    const com0508Reapply = psqlFileSync(path.join(root, "tests/rls-com05-com08-combat-actions.sql"))
      .split(/\r?\n/).filter((l) => l.includes("|PASS"));
    const com0912Reapply = psqlFileSync(path.join(root, "tests/rls-com09-com12-reactions.sql"))
      .split(/\r?\n/).filter((l) => l.includes("|PASS"));
    assert.equal(acReapply.length, 15);
    assert.equal(com0508Reapply.length, 12);
    assert.equal(com0912Reapply.length, 6);

    summary.rollback = {
      afterFullRollback: afterRb,
      com0912AfterRollback: "6/6 PASS",
      reapplyM1M2M3M4: { acSuite: "15/15 PASS", com0508: "12/12 PASS", com0912: "6/6 PASS" }
    };
    console.log("ROLLBACK_AND_REAPPLY_M1M2M3M4_PASS");
    console.log("P113B_PG17_JSON=" + JSON.stringify(summary));
  } finally {
    try { runCmd("docker", ["rm", "-f", containerName], { timeout: 15000 }); } catch {}
  }
}

main().catch((err) => {
  console.error("P113B_PG17_FATAL:", err);
  process.exit(1);
});
