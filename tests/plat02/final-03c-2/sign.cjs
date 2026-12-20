'use strict'
// Windows x64. Pins checked over HTTPS at registry.npmjs.org/@tauri-apps%2f<name>/2.12.4.
// Re-extract only verified official tarballs. Do not load npx code or npm settings.
const fs=require('fs'), path=require('path'), cp=require('child_process'), crypto=require('crypto'), ok=require('assert/strict')
const id=process.argv[2]
ok(/^os3c2-[0-9a-f]{16}$/.test(id)&&process.platform==='win32'&&process.arch==='x64')
const root=path.join(process.env.LOCALAPPDATA,'Temp',id)
ok.equal(fs.readFileSync(path.join(root,'owner'),'utf8'),id)
ok(!fs.lstatSync(root).isSymbolicLink())
const cliVersion='2.12.4', version='1.4.11' // QA release specification, never read from a network response
const work=fs.mkdtempSync(path.join(root,'sign-'))
const pins={cli:'JI9bHfudSRJikGOrjbXEm6RjzzvmKuLc+JixB1NE8hNzQkNlCCIC3pTES3uypkR9lxHrsbxzcnSwhI2IxBQphw==',
 'cli-win32-x64-msvc':'DJhDeCqjLDNMWYFy7ZS8cfeAHX2RK0RbQMLiA3bMVVkXRDJ4NBYiHriGqsUhsr9iG41aTb+dJGkFPmPw1gWwVw=='}
const digest=(bytes,alg='sha256')=>crypto.createHash(alg).update(bytes).digest('hex')
const env={CI:'true',TEMP:work,TMP:work,APPDATA:work,LOCALAPPDATA:work,USERPROFILE:work,HOME:work,SystemRoot:process.env.SystemRoot,PATH:process.env.SystemRoot+'\\System32'}
const opts={env,cwd:work,windowsHide:true,timeout:25000,encoding:'utf8'}
const base=path.join(work,'node_modules','@tauri-apps')
const report={cliVersion,pins,version}
for(const [name,sri] of Object.entries(pins)){
 const h=Buffer.from(sri,'base64').toString('hex')
 const blob=path.join(process.env.LOCALAPPDATA,'npm-cache/_cacache/content-v2/sha512',h.slice(0,2),h.slice(2,4),h.slice(4))
 const bytes=fs.readFileSync(blob)
 ok.equal(digest(bytes,'sha512'),h)
 const archive=path.join(work,name+'.tgz'),dest=path.join(base,name)
 fs.writeFileSync(archive,bytes,{flag:'wx'})
 fs.mkdirSync(dest,{recursive:true})
 const tar=path.join(env.SystemRoot,'System32/tar.exe')
 const list=cp.execFileSync(tar,['-tzf',archive],opts).trim().split(/\r?\n/)
 ok(list.every(n=>n.startsWith('package/')&&!n.includes('..')&&!/[:\\]/.test(n)))
 cp.execFileSync(tar,['-xzf',archive,'--strip-components','1','-C',dest],opts)
 const meta=JSON.parse(fs.readFileSync(path.join(dest,'package.json')))
 ok(meta.name==='@tauri-apps/'+name&&meta.version===cliVersion)
}
const cli=path.join(base,'cli/tauri.js')
report.native=digest(fs.readFileSync(path.join(base,'cli-win32-x64-msvc/cli.win32-x64-msvc.node')))
const invoke=(args,extra={})=>{
 const out=cp.spawnSync(process.execPath,[cli,...args],{...opts,env:{...env,...extra}})
 if(out.status!==0)throw Error('CLI failed at '+args.slice(0,2).join(' ')+' status '+out.status)
 return out.stdout
}
report.invoked=invoke(['--version']).trim()
ok.equal(report.invoked,'tauri-cli '+cliVersion)
report.flag=invoke(['signer','sign','--help']).includes('--app-version')
ok(report.flag)
const key=path.join(work,'ephemeral'),password=crypto.randomBytes(32).toString('hex')
invoke(['signer','generate','--ci','-w',key,'-p',password])
const signed=path.join(work,'sample.txt'),bytes=Buffer.alloc(131072,65)
const make=withVersion=>{
 fs.writeFileSync(signed,bytes)
 invoke(['signer','sign','-f',key,...(withVersion?['--app-version',version]:[]),signed],{TAURI_SIGNING_PRIVATE_KEY_PASSWORD:password})
 const signature=fs.readFileSync(signed+'.sig','utf8').trim()
 fs.unlinkSync(signed+'.sig')
 const comment=Buffer.from(signature,'base64').toString().split('\n').find(s=>s.startsWith('trusted comment: '))
 ok(comment)
 const field=comment.trimEnd().split('\t').filter(s=>s.startsWith('version:'))
 ok.deepEqual(field,withVersion?['version:'+version]:[])
 return signature
}
const good=make(true),missing=make(false)
report.inert=digest(bytes)
report.versionField=version
report.omittedVersionField=false
fs.writeFileSync(path.join(work,'cases.json'),JSON.stringify({version,good,missing,pubkey:fs.readFileSync(key+'.pub','utf8').trim()}),{flag:'wx'})
fs.unlinkSync(key)
fs.writeFileSync(path.join(root,'sign.json'),JSON.stringify(report),{flag:'wx'})
console.log(JSON.stringify(report))
