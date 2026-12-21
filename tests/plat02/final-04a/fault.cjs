'use strict'
// Child process fault injection in an isolated -SkipPublish run. No signer or real build.
delete process.env.NODE_OPTIONS
const cp = require('node:child_process'), fs = require('node:fs'), path = require('node:path')
const ok = require('node:assert/strict')
ok.equal(path.basename(process.argv[1]), 'release.cjs')
const fault = process.env.FAULT, original = cp.spawnSync, write = fs.writeFileSync
const source = process.env.FIXTURE, target = process.env.CARGO_TARGET_DIR
const nsis = path.join(target, 'release/bundle/nsis')
ok(!fs.existsSync(target))
cp.spawnSync = (exe, args, opts) => {
  if (args[1] === '--version' && fault === 'cli') return { status: 0, stdout: 'tauri-cli 2.11.2' }
  if (args[1] === '--version' || exe === 'rustc') return original(exe, args, opts)
  if (args[1] === 'build') {
    console.log('BUILD_REACHED')
    return { status: fault === 'build' ? 41 : 0 }
  }
  if (args[1] === 'bundle') {
    for (const name of fs.readdirSync(source)) {
      if (fault === 'missing' && name.endsWith('.sig')) continue
      fs.copyFileSync(path.join(source, name), path.join(nsis, name))
    }
    return { status: 0 }
  }
  if (exe === 'cargo') return { status: 0 }
  if (path.basename(exe) === 'verify-release.exe') {
    if (fault === 'verifier') return { status: 42 }
    return original(process.env.VERIFIER, args, opts)
  }
  throw Error('unexpected command')
}
fs.writeFileSync = (file, data, options) => {
  write(file, data, options)
  if (fault === 'replace' && path.basename(file) === 'receipt.json')
    fs.appendFileSync(path.join(path.dirname(file), 'assets/latest.json'), ' ')
}
