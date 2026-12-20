'use strict'
const fs=require('fs'),path=require('path'),cp=require('child_process'),ok=require('assert/strict')
const hash=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const id=process.argv[2]
ok(/^os3c2-[0-9a-f]{16}$/.test(id))
const root=path.join(process.env.LOCALAPPDATA,'Temp',id)
ok(!fs.lstatSync(root).isSymbolicLink())
ok.equal(fs.readFileSync(path.join(root,'owner'),'utf8'),id)
const dep=path.join(root,'target/debug/deps')
const one=(dir,re)=>{
 const found=fs.readdirSync(dir).filter(x=>re.test(x))
 ok.equal(found.length,1)
 return path.join(dir,found[0])
}
const exe=one(dep,/^app_lib-[a-f0-9]+\.exe$/)
const env={TEMP:root,TMP:root,HOME:root,APPDATA:root,LOCALAPPDATA:root,USERPROFILE:root,
 SystemRoot:process.env.SystemRoot,PATH:process.env.SystemRoot+'\\System32',NO_PROXY:'*'}
const read=p=>fs.readFileSync(p)
const git=p=>cp.execFileSync('git',['cat-file','blob',p])
const config=JSON.parse(read('src-tauri/tauri.conf.json')).plugins.updater
ok.equal(config.requireSignedVersion,true)
const original=JSON.parse(git('v1.4.10:src-tauri/tauri.conf.json')).plugins.updater
ok(config.pubkey===original.pubkey)
ok.deepEqual(config.endpoints,original.endpoints)
const product=JSON.parse(read('tests/plat02/final-03c-1/evidence.json')).product
for(const p of ['Cargo.lock','src/update_http.rs'])ok.equal(hash(read('src-tauri/'+p)),product['src-tauri/'+p])
ok(read(path.join(root,'src/qa.rs')).equals(read(path.join(__dirname,'qa.rs'))))
ok(read(path.join(root,'src/lib.rs')).toString().replace(/\r?\n#\[cfg\(test\)\] mod qa;\r?\n$/,'')===read('src-tauri/src/update_http.rs').toString())
function run(test,data){
 const r=cp.spawnSync(exe,['--exact',test,'--nocapture','--test-threads=1'],{
  env,cwd:root,encoding:'utf8',timeout:65000,windowsHide:true,input:JSON.stringify(data??{})+'\n'})
 const line=/RESULT=([^\r\n]+)/.exec(r.stdout||'')
 if(r.status!==0||!r.stdout.includes('1 passed; 0 failed')){
  if(test==='qa::verify'&&line)console.error(line[1])
  throw Error('QA check failed: '+test+' status '+r.status+' '+(r.error?.code||''))
 }
 return data?JSON.parse(line[1]):true
}
function record(file,value){
 fs.writeFileSync(path.join(root,file),JSON.stringify(value,null,2)+'\n',{flag:'wx'})
 console.log(JSON.stringify(value))
}
if(require.main===module){
 const regression=run('tests::historical_route_and_denials')
 const sample=JSON.parse(read(path.join(one(root,/^sign-\w+$/),'cases.json')))
 ok(sample.pubkey!==config.pubkey&&sample.version==='1.4.11')
 const rows=run('qa::verify',sample)
 const dir='database/com22a-privacidade-privilegios/'
 const meta=git('09894ec0f46c8fa2499981a2d393897ae71f6936:'+dir+'12-latest-publicado.json')
 ok.equal(hash(meta),'eb2dd17992af881e34da5633467ca1c6842e695e98420c37617542b85271ffc1')
 const historicalPath=path.join(process.env.USERPROFILE,'.codex/worktrees/release-1410/Oeste-Sombrio',
  dir,'artefatos-1410/nsis-exclusivo/Dark.West.Character.Sheet_1.4.10_x64-setup.exe')
 const signature=JSON.parse(meta).platforms['windows-x86_64-nsis'].signature
 ok.equal(hash(signature),'f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82')
 ok.equal(hash(read(historicalPath)),'167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469')
 const history=run('qa::verify',{pubkey:config.pubkey,historicalPath,signature})
 record('signature-check.json',{at:new Date().toISOString(),plugin:'2.14.1',regression,rows,history})
}
module.exports={run,record,config,hash}
