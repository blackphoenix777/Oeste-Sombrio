'use strict'
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process')
const ok = require('node:assert/strict'), crypto = require('node:crypto')
const { preflight, stage, validate } = require('../../../scripts/release.cjs')
const lab = path.dirname(process.cwd()), id = path.basename(lab)
ok(/^os4a-[0-9a-f]{12}$/.test(id) && !fs.lstatSync(lab).isSymbolicLink())
ok.equal(fs.readFileSync(path.join(lab, 'owner'), 'utf8'), id)
ok.equal(process.env.HOME, path.join(lab, 'home'))
ok.equal(process.env.CARGO_NET_OFFLINE, 'true')
ok(!process.env.GITHUB_ACTIONS && !process.env.GH_TOKEN && !process.env.TAURI_SIGNING_PRIVATE_KEY)
const dir = fs.mkdtempSync(path.join(lab, 'cases-'))
const read = f => fs.readFileSync(f, 'utf8')
const write = (f,s) => fs.writeFileSync(f, s)
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const log = read(path.join(lab, 'build.log'))
const tag = 'v1.4.11', plan = preflight(tag), target = 'windows-x86_64-nsis'
const marker = /^Validated v1\.4\.11 (.+)$/gm
const matches = [...log.matchAll(marker)]
ok.equal(matches.length, 1)
ok(log.includes('NSIS empty before build') && log.includes('Update::verify OK 1.4.11'))
const root = matches[0][1].trim()
ok.equal(path.dirname(root), process.env.HOME)
const orig = path.join(root, 'assets'), receipt = JSON.parse(read(path.join(root, 'receipt.json')))
const release = path.join(process.env.CARGO_TARGET_DIR, 'release')
const verifier = path.join(release, 'verify-release.exe'), raw = path.join(release, 'bundle/nsis')
const opts = { encoding: 'utf8', windowsHide: true, timeout: 100000 }
const manifest = JSON.parse(read(path.join(orig, 'latest.json')))
const files = [plan.name, plan.name + '.sig', 'latest.json']
const inventory = () => files.map(name => {
  const f = path.join(orig, name)
  return { name, size: fs.statSync(f).size, sha256: hash(f) }
})
const artifacts = inventory()
ok.deepEqual(artifacts.map(f => f.sha256), receipt.hashes)
for (const [i,suffix] of ['', '.sig'].entries()) ok.equal(hash(path.join(raw, plan.raw + suffix)), receipt.hashes[i])
ok.equal(manifest.platforms[target].signature, read(path.join(orig, files[1])))
const signature = Buffer.from(manifest.platforms[target].signature, 'base64').toString()
ok.match(signature, /^trusted comment: .*\tversion:1\.4\.11(\t|\r?$)/m)
const results = []
function result(test, layer, reason, intents = 0) {
  results.push({test, layer, reason, intents})
  console.log(test, layer, reason, intents)
}
// Only a validated return from the real -SkipPublish process can record this intent.
const intent = path.join(lab, 'intent.json')
if (!fs.existsSync(intent)) fs.writeFileSync(intent, JSON.stringify(receipt.hashes), { flag: 'wx' })
ok.deepEqual(JSON.parse(read(intent)),receipt.hashes)
result('01','script','Update::verify OK 1.4.11',1)

function script(test, fault, reason, planned = tag) {
  const env = { ...process.env, FAULT: fault, FIXTURE: raw, VERIFIER: verifier,
    CARGO_TARGET_DIR: path.join(dir, fault), TAURI_SIGNING_PRIVATE_KEY: 'unused-stub',
    NODE_OPTIONS: '--require=./tests/plat02/final-04a/fault.cjs' }
  const r = cp.spawnSync('pwsh.exe', ['-NoProfile', '-NonInteractive', '-File', 'scripts/build-release.ps1',
    '-SkipPublish', '-TagName', planned], { ...opts, env })
  const text = (r.stdout + '\n' + r.stderr).replace(/\x1b\[[0-9;]*m/g, '')
  ok(r.status > 0 && !text.includes('Validated ') && text.includes(reason), test + ' status ' + r.status + '\n' + text.slice(0,750))
  if (['cli','tag'].includes(fault)) ok(!text.includes('BUILD_REACHED'))
  if (fault === 'replace') ok(text.includes('Update::verify OK'))
  result(test, fault === 'tag' ? 'script' : 'script + injected process', reason)
}
script('02','cli','CLI version')
script('03','missing','asset set')
ok(fs.existsSync(path.join(raw, plan.raw + '.sig')))
script('07-tag','tag','throw \'tag\'','v1.4.12')
script('08','replace','asset changed 2')
script('09-build','build','build failed (41)')
script('09-verifier','verifier','Update::verify failed (42)')

function fixture(test) {
  const copy = path.join(dir, test)
  fs.cpSync(orig, copy, {recursive:true})
  return {copy, exe:path.join(copy,files[0]), sig:path.join(copy,files[1]), latest:path.join(copy,files[2])}
}
function plugin(test, reason, mutate, check = verifier) {
  const data = fixture(test), m = structuredClone(manifest)
  mutate(data, m.platforms[target], m)
  write(data.latest, JSON.stringify(m))
  const r = cp.spawnSync(check, [], {...opts, cwd:data.copy})
  ok.equal(r.status, 1, test + ' ' + r.stderr?.slice(0,240))
  ok.equal(r.stderr.trim(), reason)
  result(test, 'Update::verify', reason)
}
plugin('04-encoding','Base64', ({sig}, e) => write(sig, e.signature = '!'))
plugin('05','SignedVersionMismatch', (_,e,m) => { m.version = '1.4.12' })
plugin('06-byte','Minisign', ({exe}) => {
  const bytes = fs.readFileSync(exe)
  bytes[4000] ^= 1
  write(exe, bytes)
})
plugin('06-truncate','Minisign', ({exe}) => fs.truncateSync(exe, 512))

// Upstream public vector. Separate verifier and 4-byte control, never a release trust source.
const registry = path.join(process.env.CARGO_HOME, 'registry/src')
const crate = path.join(registry, fs.readdirSync(registry).find(n => n.startsWith('index.crates.io-')), 'tauri-plugin-updater-2.14.1')
const rust = read(path.join(crate, 'src/updater.rs'))
function vector(name) {
  const line = rust.split('\n').find(s => s.includes('const UNVERSIONED_' + name + ':'))
  return Buffer.from(JSON.parse(line.slice(line.indexOf('"'),line.lastIndexOf('"')+1))).toString('base64')
}
const control = path.join(dir, 'control')
fs.cpSync(path.join(root, 'verifier'), control, {recursive:true})
const cfg = path.join(control,'tauri.conf.json'), toml = path.join(control, 'Cargo.toml')
const c = JSON.parse(read(cfg))
c.plugins.updater.pubkey = vector('PUBLIC_KEY')
write(cfg,JSON.stringify(c))
write(toml,read(toml).replace('name = "verify-release"', 'name = "verify-control"'))
const build = cp.spawnSync('cargo', ['build','--release','--offline','--locked','-j','2','--bin','verify-control'], {...opts,cwd:control,timeout:240000})
ok.equal(build.status,0,build.stderr?.slice(-900))
function controlData({exe,sig},e) {
  write(exe, 'test')
  write(sig, e.signature = vector('SIGNATURE'))
}
plugin('04-key','Minisign',controlData)
plugin('04-unversioned','MissingSignedVersion',controlData,path.join(release,'verify-control.exe'))

function gate(test, reason, change) {
  const data = fixture(test), m = structuredClone(manifest)
  change(m.platforms[target],m,data)
  write(data.latest,JSON.stringify(m,null,2)+'\n')
  ok.throws(() => validate(plan,data.copy,manifest,verifier), e => e.message.includes(reason))
  result(test,'validate',reason)
}
gate('04-absent','embedded signature',e => {delete e.signature})
gate('04-key-in-json','manifest identity',(_,m) => {m.pubkey = 'ignored'})
gate('05-metadata','manifest version',(_,m) => {m.version = '1.4.12'})
gate('07-extra','platform',(e,m) => {m.platforms.windows = e})
gate('07-target','platform',(e,m) => {m.platforms = {'windows-x86_64':e}})
gate('07-repo','asset URL',e => {e.url = e.url.replace('Oeste-Sombrio','other')})
gate('07-url','asset URL',e => {e.url += '?redirect=1'})
gate('07-name','asset URL',e => {e.url = e.url.replace('_x64','_arm64')})
gate('07-url-tag','asset URL',e => {e.url = e.url.replace('v1.4.11','v1.4.12')})
gate('07-file','asset set',(_,m,{exe}) => fs.renameSync(exe,exe+'.other'))
const extra = path.join(dir,'extra')
fs.cpSync(raw,extra,{recursive:true})
write(path.join(extra,'second-setup.exe'),'')
ok.throws(() => stage(plan,extra,path.join(dir,'unused'),''),/asset set/)
result('03-ambiguous','stage','asset set')
ok.deepEqual(inventory(),artifacts)
ok.equal(results.reduce((n,r) => n+r.intents,0),1)
write(path.join(dir,'results.json'),JSON.stringify({tag,platform:target,url:plan.url,artifacts,results},null,2)+'\n')
console.log('PASS', results.length, dir)
