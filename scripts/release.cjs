'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const assert = require('node:assert/strict')

const repo = 'blackphoenix777/Oeste-Sombrio'
const base = 'https://github.com/' + repo + '/releases/'
const platform = 'windows-x86_64-nsis'
const cli = path.resolve('node_modules/@tauri-apps/cli/tauri.js')
const native = 'cli-win32-x64-msvc'
const read = file => fs.readFileSync(file, 'utf8')
const json = file => JSON.parse(read(file))
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const write = (file, data) => fs.writeFileSync(file, data, { flag: 'wx' })
const config = 'src-tauri/tauri.conf.json'
const inputs = [config, 'package.json', 'package-lock.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock']

function run(label, exe, args, options = {}) {
  const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, stdio: 'inherit', ...options })
  if (result.status !== 0) throw Error(label + ' failed (' + (result.error?.code || result.status) + ')')
  return result.stdout?.trim()
}

function preflight(tag) {
  assert(process.platform === 'win32' && process.arch === 'x64', 'Windows x64 required')
  assert(!process.env.TAURI_CONFIG && !process.env.CARGO_BUILD_TARGET && !process.env.NODE_OPTIONS, 'override')
  assert(!fs.readdirSync('src-tauri').some(n => /^(tauri\.windows\.|Tauri\.toml|tauri\.conf\.json5)/i.test(n)), 'overlay')
  const c = json(config), v = c.version, lock = json('package-lock.json')
  assert.equal(typeof v, 'string')
  assert(/^(0|[1-9]\d*)(\.(0|[1-9]\d*)){2}$/.test(v), 'version')
  assert.equal(tag, 'v' + v, 'tag')
  assert.equal(c.productName, 'Dark West Character Sheet')
  assert.equal(c.mainBinaryName, 'DarkWest')
  assert(c.bundle.active === true && c.bundle.createUpdaterArtifacts === true, 'automatic signing')
  assert(!c.build.beforeBuildCommand && !c.build.beforeBundleCommand && !c.build.runner && !c.bundle.windows?.signCommand, 'hook')
  const u = c.plugins.updater
  assert(u.requireSignedVersion === true && u.pubkey?.trim(), 'trust')
  assert.deepEqual(u.endpoints, [base + 'latest/download/latest.json'])
  for (const pkg of [json('package.json'), lock, lock.packages['']]) assert.equal(pkg.version, v, 'npm version')
  for (const pkg of [json('package.json'), lock.packages['']]) assert.equal(pkg.dependencies['@tauri-apps/cli'], '2.12.4')
  for (const name of ['cli', native]) {
    const dir = 'node_modules/@tauri-apps/' + name
    const pkg = json(dir + '/package.json'), entry = lock.packages[dir]
    assert.equal(pkg.name, '@tauri-apps/' + name)
    assert.equal(pkg.version, '2.12.4')
    assert.equal(entry.version, '2.12.4')
    assert.equal(entry.resolved, 'https://registry.npmjs.org/@tauri-apps/' + name + '/-/' + name + '-2.12.4.tgz')
  }
  const binding = path.resolve('node_modules/@tauri-apps', native, 'cli.win32-x64-msvc.node')
  assert.equal(hash(binding), '1362ea4e49f3468e2991ecb08b3b2f27491cbeb6f3eec5fa83e5c1589d8c62d7')
  process.env.NAPI_RS_NATIVE_LIBRARY_PATH = binding
  delete process.env.NAPI_RS_FORCE_WASI
  const actual = run('CLI', process.execPath, [cli, '--version'], { stdio: 'pipe' })
  assert.equal(actual, 'tauri-cli 2.12.4', 'CLI version')
  assert.equal(hash(cli), 'd06dd9b4585c22d61af175b5a02fd7c8553ca1ac0bba2c76f25fa6e85054b8ac')
  console.log(actual)
  const toml = read(inputs[3]), cargo = read(inputs[4]).replaceAll('\r\n', '\n')
  assert.equal(/^\[package\]\s+name = "app"\s+version = "([^"]+)"/.exec(toml)?.[1], v, 'Cargo version')
  assert(cargo.includes('[[package]]\nname = "app"\nversion = "' + v + '"\n'), 'Cargo.lock version')
  const plugins = cargo.split('[[package]]\n').filter(s => s.startsWith('name = "tauri-plugin-updater"\n'))
  assert(plugins.length === 1 && plugins[0].startsWith('name = "tauri-plugin-updater"\nversion = "2.14.1"\n') &&
    plugins[0].includes('checksum = "d957abbcb3f9f6c76d22a3a0f012f30880640d0bccb5634d2b12a9937e4c872b"'), 'updater pin')
  assert.match(run('rustc', 'rustc', ['-vV'], { stdio: 'pipe' }), /^host: x86_64-pc-windows-msvc\r?$/m)
  const raw = c.productName + '_' + v + '_x64-setup.exe'
  const name = raw.replaceAll(' ', '.')
  return { version: v, tag, raw, name, url: base + 'download/' + tag + '/' + name }
}

function compileVerifier(root) {
  // Reuse the locked project graph and the mock runtime from FINAL-03C.2.
  const dir = path.join(root, 'verifier')
  fs.mkdirSync(dir)
  const toml = read(inputs[3]).replace('"staticlib", "cdylib", "rlib"', '"rlib"')
    .replace('tauri = { version = "2.11.2", features = [] }', 'tauri = { version = "2.11.2", features = ["test"] }')
  write(path.join(dir, 'Cargo.toml'), toml + '\n[[bin]]\nname = "verify-release"\npath = "verify-release.rs"\n')
  fs.mkdirSync(path.join(dir, 'src'))
  write(path.join(dir, 'src/lib.rs'), '')
  for (const file of [config, inputs[4], 'scripts/verify-release.rs', 'src-tauri/src/update_http.rs'])
    fs.copyFileSync(file, path.join(dir, path.basename(file)))
  write(path.join(dir, 'build.rs'), [
    'fn main() {',
    'println!("cargo:rustc-link-arg=/MANIFEST:EMBED");',
    'println!("cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type=\'win32\' name=\'Microsoft.Windows.Common-Controls\' version=\'6.0.0.0\' processorArchitecture=\'*\' publicKeyToken=\'6595b64144ccf1df\' language=\'*\'");',
    '}'
  ].join('\n'))
  run('verifier build', 'cargo', ['build', '--release', '--offline', '--locked', '-j', '2', '--bin', 'verify-release'], { cwd: dir })
  return path.join(process.env.CARGO_TARGET_DIR, 'release/verify-release.exe')
}

function exact(dir, names) {
  assert.deepEqual(fs.readdirSync(dir).sort(), [...names].sort(), 'asset set')
  for (const name of names) assert(fs.lstatSync(path.join(dir, name)).isFile(), 'regular file required')
}

function stage(plan, nsis, out, notes) {
  exact(nsis, [plan.raw, plan.raw + '.sig'])
  fs.mkdirSync(out)
  for (const suffix of ['', '.sig']) {
    const source = path.join(nsis, plan.raw + suffix), dest = path.join(out, plan.name + suffix)
    fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL)
    assert.equal(hash(source), hash(dest), 'renamed bytes')
  }
  const signature = read(path.join(out, plan.name + '.sig'))
  assert(signature.trim(), 'empty signature')
  const manifest = { version: plan.version, notes, pub_date: new Date().toISOString(),
    platforms: { [platform]: { signature, url: plan.url } } }
  write(path.join(out, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n')
  return manifest
}

function validate(plan, out, manifest, verifier) {
  const files = [plan.name, plan.name + '.sig', 'latest.json']
  exact(out, files)
  const hashes = () => files.map(f => hash(path.join(out, f)))
  const before = hashes()
  const text = read(path.join(out, files[2])), m = JSON.parse(text)
  assert.equal(m.version, plan.version, 'manifest version')
  assert.deepEqual(Object.keys(m.platforms), [platform], 'platform')
  const entry = m.platforms[platform]
  assert.equal(entry.url, plan.url, 'asset URL')
  assert.equal(entry.signature, read(path.join(out, files[1])), 'embedded signature')
  assert.equal(text, JSON.stringify(manifest, null, 2) + '\n', 'manifest identity')
  const result = run('Update::verify', verifier, [], { cwd: out, stdio: ['ignore', 'pipe', 'inherit'] })
  assert.equal(result, 'Update::verify OK ' + plan.version, 'verifier response')
  console.log(result)
  assert.deepEqual(hashes(), before, 'changed during verification')
  return before
}

function build(root, tag, notes) {
  const signing = {}
  for (const key of ['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD']) {
    signing[key] = process.env[key] || ''
    delete process.env[key]
  }
  assert(signing.TAURI_SIGNING_PRIVATE_KEY, 'signing key required')
  Object.assign(process.env, { CARGO_NET_OFFLINE: 'true', CARGO_BUILD_JOBS: '2',
    CARGO_TARGET_DIR: path.resolve(process.env.CARGO_TARGET_DIR || path.join(root, 'target')) })
  const original = inputs.map(hash), plan = preflight(tag)
  const release = path.join(process.env.CARGO_TARGET_DIR, 'release')
  const nsis = path.join(release, 'bundle/nsis'), out = path.join(root, 'assets')
  // Never consume an existing bundle directory, including after a failed build.
  fs.mkdirSync(release, { recursive: true })
  fs.mkdirSync(path.join(release, 'bundle'))
  fs.mkdirSync(nsis)
  exact(nsis, [])
  console.log('NSIS empty before build')
  run('build', process.execPath, [cli, 'build', '--ci', '--no-bundle', '--', '--offline', '--locked', '-j', '2'])
  assert.deepEqual(inputs.map(hash), original, 'build inputs')
  exact(nsis, [])
  // Only the automatic bundler gets signing material. No manual signing path.
  run('bundle', process.execPath, [cli, 'bundle', '--ci', '--bundles', 'nsis'], { env: { ...process.env, ...signing } })
  assert.deepEqual(inputs.map(hash), original, 'bundle inputs')
  const manifest = stage(plan, nsis, out, notes)
  const verifier = compileVerifier(root)
  const hashes = validate(plan, out, manifest, verifier)
  assert.deepEqual(inputs.map(hash), original, 'verification inputs')
  const receipt = JSON.stringify({ tag, hashes, config: hash(config), binary: path.join(release, 'DarkWest.exe') })
  write(path.join(root, 'receipt.json'), receipt)
  console.log('RECEIPT=' + createHash('sha256').update(receipt).digest('hex'))
}

if (require.main === module) build(...process.argv.slice(2))
module.exports = { preflight, stage, validate }
