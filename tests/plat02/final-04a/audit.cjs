'use strict'
// From the worktree. Compares tracked inputs with the isolated source and Git blobs.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process')
const ok = require('node:assert/strict'), crypto = require('node:crypto')
const source = process.argv[2]
const hash = b => crypto.createHash('sha256').update(b).digest('hex')
const git = (...args) => cp.execFileSync('git', args)
const list = git('ls-tree','-r','-z','HEAD','--','dist','src-tauri','package.json','package-lock.json',
  '.github/workflows/release.yml','scripts/build-release.ps1','scripts/verify-release.rs','scripts/release.cjs')
const all = {}, changed = {}, eol = []
for (const record of list.toString().split('\0').filter(Boolean)) {
  const [meta,file] = record.split('\t')
  const disk = fs.readFileSync(file), qa = fs.readFileSync(path.join(source,file))
  const blob = data => crypto.createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex')
  const oid = meta.split(' ')[2]
  if (blob(disk) !== oid) {
    ok.equal(blob(Buffer.from(disk.toString().replaceAll('\r\n','\n'))),oid,file)
    eol.push(file)
  }
  all[file] = hash(disk)
  if (!disk.equals(qa)) {
    let expected = disk.toString()
    if (file === 'src-tauri/Cargo.lock')
      expected = expected.replace(/(name = "app"\r?\nversion = )"1\.4\.10"/,'$1"1.4.11"')
    else expected = expected.replaceAll('"1.4.10"','"1.4.11"')
    if (file === 'src-tauri/tauri.conf.json') {
      const key = b => JSON.parse(b).plugins.updater.pubkey
      ok.notEqual(key(disk),key(qa))
      expected = expected.replace(key(disk), key(qa)).replace('com.stefano.darkwest','local.qa.experimental.os4a')
        .replace('"Character Sheet"', '"EXPERIMENTAL QA FINAL-04A"')
    }
    ok(qa.equals(Buffer.from(expected)),file)
    changed[file] = {worktree:hash(disk), lab:hash(qa)}
  }
}
ok.deepEqual(Object.keys(changed).sort(),['package-lock.json','package.json','src-tauri/Cargo.lock','src-tauri/Cargo.toml','src-tauri/tauri.conf.json'])
const lock = JSON.parse(fs.readFileSync('package-lock.json')).packages
const prev = JSON.parse(git('show','9735722:package-lock.json')).packages
ok.deepEqual(Object.keys(lock),Object.keys(prev))
for (const [name,entry] of Object.entries(lock)) {
  if (name.startsWith('node_modules/@tauri-apps/cli')) {
    ok.equal(entry.version,'2.12.4')
    ok.equal(entry.resolved,'https://registry.npmjs.org/' + name.slice(13) + '/-/' + name.split('/').at(-1) + '-2.12.4.tgz')
    ok.deepEqual({...entry,integrity:null},JSON.parse(JSON.stringify({...prev[name],integrity:null}).replaceAll('2.11.2','2.12.4')))
  } else if (name) ok.deepEqual(entry,prev[name])
}
const pins = JSON.parse(fs.readFileSync('tests/plat02/final-03c-2/evidence.json')).cli
for(const [name,pin] of Object.entries(pins.pins)) {
  const dir = 'node_modules/@tauri-apps/'+name
  ok.equal(lock[dir].integrity,'sha512-'+pin)
  ok.equal(JSON.parse(fs.readFileSync(path.join(source,dir,'package.json'))).version,'2.12.4')
}
ok.equal(hash(fs.readFileSync(path.join(source,'node_modules/@tauri-apps/cli-win32-x64-msvc/cli.win32-x64-msvc.node'))),pins.native)
console.log(JSON.stringify({commit:git('rev-parse','HEAD').toString().trim(),count:Object.keys(all).length,
  crlf:eol.length, sha256OfInputs:hash(JSON.stringify(all)),changed},null,2))
