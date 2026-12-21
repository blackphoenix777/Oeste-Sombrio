'use strict'
// Offline preflight. No packaging, signing, network, registry writes or game launch.
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process')
const crypto = require('node:crypto')
const lab = path.resolve(process.argv[2]), id = path.basename(lab)
assert(/^os4b-[a-f0-9]{12}$/.test(id) && !fs.lstatSync(lab).isSymbolicLink())
const read = file => fs.readFileSync(file,'utf8')
assert.equal(read(path.join(lab,'owner')),id)
const qa = 'OesteQA'+id.slice(5)
const utc = new Date().toISOString(), start = performance.now()
const hash = (data,algorithm='sha256') => crypto.createHash(algorithm).update(data).digest('hex')
const base = '623f0241b0eaafd89dca3c59b935a1ba15bbe2f1'
const prior = 'tests/plat02/final-04a/evidence.json'
const git = (...args) => cp.execFileSync('git',args)
const pin = 'e2cf0dfa80e4c70c95638b05c991330d30cad54f8e04c7424518e98e62f00074'
assert.equal(hash(git('show',base+':'+prior)),pin)
assert.equal(hash(fs.readFileSync(prior)),pin)
const ref = JSON.parse(read(prior))
const list = git('ls-tree','-r','-z',base,'--','dist','src-tauri','package.json','package-lock.json',
  '.github/workflows/release.yml','scripts/build-release.ps1','scripts/verify-release.rs','scripts/release.cjs')
const inputs = {}
for(const record of list.toString().split('\0').filter(Boolean)){
  const [meta,file] = record.split('\t'), b = fs.readFileSync(file)
  const blob = bytes => hash(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]),'sha1')
  const oid = meta.split(' ')[2]
  if(blob(b)!==oid)assert.equal(blob(Buffer.from(b.toString().replaceAll('\r\n','\n'))),oid,file)
  inputs[file]=hash(b)
}
assert.equal(Object.keys(inputs).length,196)
const dir=fs.mkdtempSync(path.join(lab,'origin-'))
const modules=path.join(lab,'clean/node_modules/@tauri-apps')
const native=fs.readFileSync(path.join(modules,'cli-win32-x64-msvc/cli.win32-x64-msvc.node'))
assert.equal(hash(native),ref.cli.nativeSHA256)
for(const name of ['cli','cli-win32-x64-msvc']){
  assert.equal(JSON.parse(read(path.join(modules,name,'package.json'))).version,'2.12.4')
}
const rust=path.join(process.env.USERPROFILE,'.rustup/toolchains/stable-x86_64-pc-windows-msvc/bin')
const env={SystemRoot:process.env.SystemRoot,windir:process.env.SystemRoot,USERPROFILE:dir,TEMP:dir,
  TMP:dir,HOME:dir,LOCALAPPDATA:dir,APPDATA:dir,PATH:rust+';'+process.env.SystemRoot+'\\System32',
  CARGO_NET_OFFLINE:'true',CARGO_BUILD_JOBS:'2'}
for(const key of ['ProgramFiles','ProgramFiles(x86)','ProgramW6432','ProgramData','SystemDrive','ComSpec'])
  env[key]=process.env[key]
const opts={cwd:dir,env,encoding:'utf8',windowsHide:true}
const cli=cp.execFileSync(process.execPath,[path.join(modules,'cli/tauri.js'),'--version'],opts).trim()
assert.equal(cli,'tauri-cli 2.12.4')
const strings=native.toString('latin1')
for(const entry of ['nsis-3.13.zipDB14F8AF2EA346B786C6AE19343F61AAF5E09B8E',
  'NSIS.exe'+ref.tools.nsisExeSHA1.toUpperCase(),ref.tools.nsisTauriUtilsSHA1.toUpperCase(),
  'RequestExecutionLevel user','Call RestorePreviousInstallLocation','wix_loop:',
  'RestartManager_RegisterFile','RmForceShutdown','RunAsUser','/UPDATE','/ARGS','/NS',
  'DeleteAppDataCheckboxState','WriteUninstaller','MainBinaryName','CreateOrUpdateDesktopShortcut',
  'CreateOrUpdateStartMenuShortcut','IsShortcutTarget'])assert(strings.includes(entry),entry)
const tool=path.join(process.env.LOCALAPPDATA,'tauri/NSIS')
const digest=f=>hash(fs.readFileSync(f),'sha1')
const nsis=digest(path.join(tool,'NSIS.exe'))
const utils=digest(path.join(tool,'Plugins/x86-unicode/additional/nsis_tauri_utils.dll'))
const plugin=path.join(process.env.USERPROFILE,'.cargo/registry/cache/index.crates.io-1949cf8c6b5b557f/tauri-plugin-updater-2.14.1.crate')
const crate=hash(fs.readFileSync(plugin))
assert.equal(crate,'d957abbcb3f9f6c76d22a3a0f012f30880640d0bccb5634d2b12a9937e4c872b')
const cfg=JSON.parse(read('src-tauri/tauri.conf.json'))
assert.equal(cfg.plugins.updater.requireSignedVersion,true)
assert(!cfg.build.beforeBuildCommand && !cfg.build.beforeBundleCommand && !cfg.bundle.fileAssociations &&
       !cfg.bundle.windows?.nsis?.installerHooks && !cfg.bundle.externalBin && !cfg.bundle.resources)
const raw=read('src-tauri/src/update_origin.rs').replaceAll('\r\n','\n')
const prefix=raw.slice(0,raw.indexOf('#[cfg(all(windows,'))
const tests=raw.slice(raw.indexOf('#[cfg(test)]'))
assert(prefix.includes('fn classify(') && tests.includes('fn synthetic_views()'))
const fixture=(prefix+tests).replaceAll(cfg.productName,qa).replaceAll('DarkWest.exe',qa+'.exe').replaceAll('stefano',qa)
const extra = [
  '#[test] fn isolate_qa() {',
  'let dir = r"C:\\QA";',
  'let exe = format!(r"{dir}\\'+qa+'.exe");',
  'let entry = Entry{name:NAME.into(),publisher:NAME.into(),version:"1.4.11".into(),',
  'dir:dir.into(),product_dir:dir.into(),icon:exe.clone(),uninstall:format!(r"{dir}\\uninstall.exe"),msi:false};',
  'let views=[Some(entry.clone()),None,None,None];',
  'assert!(classify("1.4.11",&exe,true,true,&views));',
  'assert!(!classify("1.4.12",&exe,true,true,&views));',
  'assert!(!classify("1.4.11",r"C:\\QA\\DarkWest.exe",true,true,&views));',
  'for e in [Entry{name:"Dark West Character Sheet".into(),..entry.clone()},',
  'Entry{publisher:"stefano".into(),..entry.clone()},',
  'Entry{icon:r"C:\\QA\\DarkWest.exe".into(),..entry.clone()},',
  'Entry{uninstall:r"C:\\Other\\uninstall.exe".into(),..entry.clone()}] {',
  'assert!(!classify("1.4.11",&exe,true,true,&[Some(e),None,None,None]));',
  '}', '}'
].join('\n')
const classifier=[]
for(const [name,text,count] of [['baseline',prefix+tests,1],['planned',fixture+extra,2]]){
  const src=path.join(dir,name+'.rs'), test=path.join(dir,name+'.exe')
  fs.writeFileSync(src,text,{flag:'wx'})
  cp.execFileSync(path.join(rust,'rustc.exe'),['--edition','2021','--test',src,'-o',test],opts)
  const res=cp.execFileSync(test,['--test-threads=1'],opts)
  assert(res.includes(count+' passed; 0 failed'))
  classifier.push({name,source:hash(text),passed:count})
}
console.log(JSON.stringify({id,base,utc,ms:Math.round(performance.now()-start),pid:process.pid,prior:pin,
  inputs:Object.keys(inputs).length,inputsSHA256:hash(JSON.stringify(inputs)),cli,native:hash(native),
  pluginSHA256:crate,nsisSHA1:nsis,expectedNSIS:ref.tools.nsisExeSHA1,nsisMatches:nsis===ref.tools.nsisExeSHA1,
  utilsSHA1:utils,utilsMatch:utils===ref.tools.nsisTauriUtilsSHA1,classifier,
  planned:{product:qa,publisher:qa,executable:qa+'.exe',bundle:'local.qa.'+id,
    versions:['1.4.11','1.4.12']}},null,2))
