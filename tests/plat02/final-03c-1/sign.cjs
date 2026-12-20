'use strict'
// Isolated CLI probe. Only version-presence and sizes leave the QA directory.
const cp=require('child_process'),fs=require('fs'),path=require('path'),ok=require('assert/strict')
const {paths}=require('../final-03c/build.cjs')
const id=process.argv[2],{root}=paths(id)
ok.equal(fs.readFileSync(path.join(root,'owner'),'utf8'),id)
const dir=path.join(root,'sign')
fs.mkdirSync(dir)
const cli=require.resolve('@tauri-apps/cli/tauri.js')
const env={CI:'true',TEMP:dir,TMP:dir,APPDATA:dir,LOCALAPPDATA:dir,USERPROFILE:dir,SystemRoot:process.env.SystemRoot,PATH:process.env.SystemRoot+'\\System32'}
const run=(...args)=>{
 const r=cp.spawnSync(process.execPath,[cli,...args],{cwd:dir,env,encoding:'utf8',windowsHide:true,timeout:20000})
 if(r.status!==0)throw Error('CLI '+args[0]+' status '+r.status)
 return r.stdout
}
ok.match(run('--version'),/2\.11\.2\b/)
const file='Dark West Character Sheet_1.4.10_x64-setup.exe'
const key=path.join(dir,'ephemeral')
const secret=require('crypto').randomBytes(24).toString('hex')
run('signer','generate','--ci','-w',key,'-p',secret)
fs.writeFileSync(path.join(dir,file),Buffer.alloc(131072,65))
run('signer','sign','-f',key,'-p',secret,file)
const sig=fs.readFileSync(path.join(dir,file+'.sig'),'utf8').trim()
const comment=Buffer.from(sig,'base64').toString().split('\n').find(l=>l.startsWith('trusted comment: '))
ok(comment)
console.log({cli:'2.11.2',versionField:/\tversion:/.test(comment),size:sig.length,fileField:comment.includes(file)})
