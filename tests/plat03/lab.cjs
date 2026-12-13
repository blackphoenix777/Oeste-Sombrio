// Future Windows lab only. No builds, signing, installs or external requests.
// Usage: node lab.cjs config VERSION   |   node lab.cjs serve VERSION MODE
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const { createHash } = require("node:crypto");
const { setTimeout: wait } = require("node:timers/promises");
const [command, version, mode] = process.argv.slice(2);
const dir = process.env.PLAT03_LAB;
const host = "127.0.0.1", port = 18493;
const origin = "https://" + host + ":" + port;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
if (!dir || !path.isAbsolute(dir) || !["1.4.9", "1.4.10", "1.4.11"].includes(version)) {
  throw Error("Use PLAT03_LAB absoluto e uma versão da matriz de laboratório.");
}
const file = name => path.join(dir, name);
const read = name => fs.readFileSync(file(name));
const pubkey = read("lab.key.pub").toString().trim();
const decoded = Buffer.from(pubkey, "base64");
if (sha(decoded) === "72957651e029dc074a1009bfa3fcb78097201ba7fd17130548e2ce987b4c8c44" ||
    !decoded.toString().startsWith("untrusted comment:") ||
    Buffer.from(decoded.toString().split(/\r?\n/)[1] || "", "base64").length !== 42) {
  throw Error("É obrigatória uma chave pública Tauri exclusiva do laboratório.");
}
if (command === "config") {
  const config = {
    version, identifier: "com.stefano.plat03lab",
    productName: "Oeste PLAT03 Lab", mainBinaryName: "OestePLAT03Lab",
    plugins: { updater: { endpoints: [origin + "/latest.json"], pubkey, windows: { installMode: "passive" } } }
  };
  fs.writeFileSync(file(version + ".json"), JSON.stringify(config, null, 2), { flag: "wx" });
} else if (command === "serve" && ["normal", "slow", "unknown", "cut", "invalid", "timeout", "none"].includes(mode)) {
  serve();
} else throw Error("Comando ou modo inválido.");

function serve() {
  const packages = new Map();
  function entry(ext) {
    const name = version + "." + ext;
    const data = read(name);
    const rawSignature = read(name + ".sig");
    const signature = rawSignature.toString().trim();
    const header = Buffer.from(signature, "base64").toString().split(/\r?\n/);
    const sig = Buffer.from(header[1] || "", "base64");
    const key = Buffer.from(decoded.toString().split(/\r?\n/)[1], "base64");
    if (!data.length || sig.length !== 74 || !sig.subarray(2, 10).equals(key.subarray(2, 10))) {
      throw Error("Pacote vazio ou assinatura sem o identificador da chave de teste.");
    }
    console.log(name, data.length, sha(data), sha(rawSignature));
    // Deliberately damage a copy in memory. Preserve the real package and .sig.
    if (mode === "invalid") data[Math.floor(data.length / 2)] ^= 1;
    packages.set("/" + name, data);
    return { url: origin + "/" + name, signature };
  }
  const platforms = {};
  if (mode !== "none") {
    platforms["windows-x86_64"] = platforms["windows-x86_64-nsis"] = entry("exe");
    platforms["windows-x86_64-msi"] = entry("msi");
  }
  const manifest = JSON.stringify({ version, notes: "Ensaio isolado PLAT-03", pub_date: new Date().toISOString(), platforms });
  console.log(origin, mode, mode === "none" ? "204" : sha(manifest));
  https.createServer({ cert: read("loopback.crt"), key: read("loopback.key") }, (req, res) => {
    if (req.headers.host !== host + ":" + port || req.method !== "GET") return res.writeHead(403).end();
    res.setHeader("Cache-Control", "no-store");
    if (req.url === "/latest.json") {
      console.log(new Date().toISOString(), "manifest", mode);
      if (mode === "none") return res.writeHead(204).end();
      return res.writeHead(200, { "Content-Type": "application/json" }).end(manifest);
    }
    const bytes = packages.get(req.url);
    if (!bytes) return res.writeHead(404).end();
    console.log(new Date().toISOString(), req.url, mode);
    res.setHeader("Content-Type", "application/octet-stream");
    if (mode !== "unknown") res.setHeader("Content-Length", bytes.length);
    res.flushHeaders();
    stream(bytes, res).catch(() => res.destroy());
  }).listen(port, host);
}

async function stream(bytes, res) {
  const chunk = Math.max(1, Math.ceil(bytes.length / 100));
  for (let pos = 0; pos < bytes.length && !res.destroyed; pos += chunk) {
    if (pos >= bytes.length / 2 && mode === "cut") return res.destroy();
    res.write(bytes.subarray(pos, pos + chunk));
    if (mode === "timeout") {
      res.setTimeout(0);
      await wait(620000);
      return res.destroy();
    }
    await wait(mode === "slow" ? 600 : 30);
  }
  if (!res.destroyed) res.end();
}
