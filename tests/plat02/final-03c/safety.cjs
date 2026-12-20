// Synthetic transport and real updateSafety module. No native updater calls.
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "plat03-safety-"));
const server = http.createServer((request, response) => request.url.endsWith("/locked")
  ? response.writeHead(500).end('{"code":"55P03"}')
  : response.writeHead(503).end("{}"));
async function run() {
  fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
  for (const name of ["app.js", "updateSafety.js"])
    fs.copyFileSync(path.join(__dirname, "../../../dist/js", name), path.join(dir, name));
  const load = file => import(pathToFileURL(path.join(dir, file)).href);
  const { OS } = await load("app.js");
  const { observeSave, assertSafe, confirmSaves, observeFetch, cacheResult } = await load("updateSafety.js");
  global.document = { getElementById: id => id === "home-screen" ? { getClientRects: () => [1] } : null, querySelector: () => null };
  global.sessionStorage = {};
  global.localStorage = {};
  global.location = { href: "http://127.0.0.1:" + server.address().port };
  OS.SUPABASE_URL = location.href;
  const blocked = code => assert.throws(assertSafe, e => code === 'transport' ? e.message === 'Unknown transport' : e.code === code);
  let first, second;
  observeSave("sheet", new Promise(resolve => { first = resolve; }));
  observeSave("sheet", new Promise(resolve => { second = resolve; }));
  blocked('WRITING');
  second(true);
  await Promise.resolve();
  blocked('WRITING');
  first(true);
  await assert.rejects(confirmSaves());
  await observeSave("sheet", Promise.resolve(true));
  await confirmSaves();
  for (const value of [false, null, undefined, { error: true }]) {
    await observeSave("sheet", value);
    blocked('SAVE_UNCONFIRMED');
    await observeSave("sheet", true);
  }
  cacheResult("a", false);
  cacheResult("b", true);
  blocked('LOCAL_SAVE');
  cacheResult("a", true);
  localStorage["oeste.cena.pendente.a"] = "1";
  blocked('OP_PENDING');
  delete localStorage["oeste.cena.pendente.a"];
  OS.activeMesaState = { _pendingPlayerSheetUpsert: Promise.resolve() };
  blocked('WRITING');
  OS.activeMesaState = { deliveryTask: Promise.resolve() };
  blocked('DELIVERY');
  OS.activeMesaState = { deliveryError: "receipt" };
  blocked('DELIVERY');
  OS.activeMesaState = { sceneVersionConflict: true };
  blocked('SCENE_CONFLICT');
  OS.activeMesaState = {};
  console.log("PASS pending, reverse order, retry, negative results, cache, marker, conflict");
  const request = (rpc, method = "POST") => observeFetch(location.href + "/rest/v1/rpc/" + rpc, { method });
  await request("fichas", "GET");
  await request("listar_mesas_acessiveis");
  await confirmSaves();
  console.log("PASS GET and stable POST RPC do not poison session");
  await request("locked");
  await confirmSaves();
  console.log("PASS explicit NOWAIT rejection distinguished from transport");
  await request("registrar_operacao");
  await assert.rejects(confirmSaves(), /Unknown/);
  await observeSave("unrelated", true);
  blocked('transport');
  console.log("PASS unknown write remains blocked");
}
server.listen(0, "127.0.0.1", () => run().catch(error => {
  console.error(error.message); process.exitCode = 1;
}).finally(() => {
  server.close();
  for (const file of ["app.js", "updateSafety.js", "package.json"]) if(fs.existsSync(path.join(dir,file)))fs.unlinkSync(path.join(dir, file));
  fs.rmdirSync(dir);
}));
