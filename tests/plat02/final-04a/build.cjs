'use strict'
// Run only inside a fresh, private checkout copy with isolated environment.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process')
const ok = require('node:assert/strict'), crypto = require('node:crypto')
const lab = path.dirname(process.cwd()), id = path.basename(lab)
ok(/^os4a-[0-9a-f]{12}$/.test(id) && !fs.lstatSync(lab).isSymbolicLink())
ok.equal(fs.readFileSync(path.join(lab, 'owner'), 'utf8'), id)
ok.equal(process.env.HOME, path.join(lab, 'home'))
ok.equal(process.env.CARGO_HOME, path.join(lab, 'cargo'))
ok.equal(process.env.CARGO_NET_OFFLINE, 'true')
ok(!process.env.GITHUB_ACTIONS && !process.env.GH_TOKEN && !process.env.TAURI_SIGNING_PRIVATE_KEY)
const read = f => fs.readFileSync(f, 'utf8')
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const version = '1.4.11', tag = 'v' + version, conf = 'src-tauri/tauri.conf.json'
const cli = 'node_modules/@tauri-apps/cli/tauri.js'
const key = path.join(lab, 'ephemeral-' + crypto.randomUUID())
const pass = crypto.randomBytes(32).toString('hex')
const files = ['package.json', 'package-lock.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock', conf]
const original = files.map(read)
const before = JSON.parse(original[4])
ok.equal(before.version, '1.4.10')
ok.equal(hash('node_modules/@tauri-apps/cli-win32-x64-msvc/cli.win32-x64-msvc.node'),
  '1362ea4e49f3468e2991ecb08b3b2f27491cbeb6f3eec5fa83e5c1589d8c62d7')
const opts = { windowsHide: true, encoding: 'utf8' }
try {
  const r = cp.spawnSync(process.execPath, [cli, 'signer', 'generate', '--ci', '-w', key, '-p', pass], opts)
  ok.equal(r.status, 0, 'key generation')
  const pub = read(key + '.pub').trim()
  ok(pub && pub !== before.plugins.updater.pubkey)
  for (const [i, file] of files.entries()) {
    const re = /"1\.4\.10"/g
    let content = original[i]
    if (i === 3) content = content.replace(/(name = "app"\r?\nversion = )"1\.4\.10"/, '$1"' + version + '"')
    else {
      ok.equal(content.match(re).length, i === 1 ? 2 : 1)
      content = content.replace(re, '"' + version + '"')
    }
    if (file === conf) content = content.replace(before.plugins.updater.pubkey, pub)
      .replace('com.stefano.darkwest', 'local.qa.experimental.os4a')
      .replace('"Character Sheet"', '"EXPERIMENTAL QA FINAL-04A"')
    ok.notEqual(content, original[i])
    fs.writeFileSync(file, content)
  }
  const pins = Object.fromEntries(files.map(f => [f, hash(f)]))
  const args = ['-NoProfile', '-NonInteractive', '-File', 'scripts/build-release.ps1',
    '-SkipPublish', '-TagName', tag, '-ReleaseNotes', 'EXPERIMENTAL QA FINAL-04A. Nao distribuir.']
  const child = cp.spawnSync('pwsh.exe', args, { ...opts, stdio: 'inherit', env: { ...process.env,
    TAURI_SIGNING_PRIVATE_KEY: key, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: pass } })
  ok.equal(child.status, 0, 'build-release.ps1')
  for (const file of files) ok.equal(hash(file), pins[file], file)
} finally {
  for (const file of [key, key + '.pub']) if (fs.existsSync(file)) fs.unlinkSync(file)
}
