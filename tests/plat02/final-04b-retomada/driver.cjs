'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process')
const ok=require('node:assert/strict'),crypto=require('node:crypto'),https=require('node:https')
const {Worker,parentPort,workerData}=require('node:worker_threads'),sleep=require('node:timers/promises').setTimeout
if(parentPort){
 const p=cp.spawn(workerData.file,workerData.args,{cwd:workerData.cwd,env:workerData.env,windowsHide:true,stdio:'ignore'})
 p.on('spawn',()=>parentPort.postMessage({pid:p.pid}))
 p.on('error',e=>parentPort.postMessage({error:e.code}))
 p.on('exit',exit=>parentPort.postMessage({pid:p.pid,exit}))
 return
}
const lab=__dirname,id=path.basename(lab),qa='OesteQA'+id.slice(5),bundle='local.qa.'+id
const L=(...a)=>path.join(lab,...a),text=f=>fs.readFileSync(f,'utf8'),json=f=>JSON.parse(text(f))
const sha=data=>crypto.createHash('sha256').update(data).digest('hex'),hash=f=>sha(fs.readFileSync(f))
const real=f=>fs.realpathSync.native(f),same=(a,b)=>path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase()
const local=process.env.LOCALAPPDATA,roam=process.env.APPDATA,dir=path.join(local,qa),exe=path.join(dir,qa+'.exe')
const roots=[path.join(local,bundle),path.join(roam,bundle)],run=L('run')
ok(/^os4b-[a-f0-9]{12}$/.test(id)&&text(L('owner'))===id&&same(real(lab),path.join(local,'Temp',id)))
const [A,B]=json(L('packs.json')),port=Number(text(L('port')))
const env={}
for(const k of ['SystemRoot','WINDIR','COMSPEC','ProgramFiles','ProgramFiles(x86)','ProgramW6432','SystemDrive','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','PUBLIC','ProgramData','APPDATA','LOCALAPPDATA','USERPROFILE','USERNAME','USERDOMAIN','PATHEXT','OS','PSModulePath'])if(process.env[k])env[k]=process.env[k]
Object.assign(env,{PATH:process.env.SystemRoot+'\\System32;'+process.env.SystemRoot,TEMP:run,TMP:run,NO_PROXY:'*'})
if(!fs.existsSync(run))fs.mkdirSync(run)
ok(same(real(run),run))
const now=()=>Math.round(performance.now()),start=now(),utc=()=>new Date().toISOString()
const log=(event,info={})=>{
 const row={utc:utc(),ms:now()-start,event,...info}
 fs.appendFileSync(L('timeline.ndjson'),JSON.stringify(row)+'\n')
 if(!['gate','sample','ui','served'].includes(event))console.log(event,JSON.stringify(info).slice(0,310))
}
const sample=setInterval(()=>log('sample',{free:Math.floor(os.freemem()/1048576)}),300)
const pwsh=process.argv[2],mode=process.argv[3]
const ps=(stage,pid=0)=>cp.spawn(pwsh,['-NoProfile','-NonInteractive','-File',L('gate.ps1'),stage,String(pid)],{windowsHide:true,env})
async function gate(stage,pid=0){
 const p=ps(stage,pid)
 let out='',err=''
 p.stdout.on('data',b=>out+=b)
 p.stderr.on('data',b=>err+=b)
 const code=await new Promise(resolve=>p.on('close',resolve))
 if(code){fs.writeFileSync(L('gate.err'),err);throw Error('gate '+stage)}
 if(stage==='close'){log('closed',{pid,code:out.trim()});return}
 const data=JSON.parse(out)
 log('gate',data)
 if(stage==='free')fs.writeFileSync(L('before.json'),out,{flag:'wx'})
 if(fs.existsSync(L('before.json'))){
  const personal=i=>[i.official,Object.values(i.views).map(v=>v.official)]
  ok.deepEqual(personal(data.inv),personal(json(L('before.json')).inv))
 }
 return data
}
function launch(file,args,tag){
 const start=now(),p=new Worker(__filename,{workerData:{file,args,env,cwd:run}})
 const task={tag}
 task.finish=new Promise((resolve,reject)=>{
  p.on('message',d=>{
   log('process',{tag,...d,elapsed:now()-start})
   Object.assign(task,d)
   if(d.error)reject(Error('launch'))
   if('exit' in d)resolve(d.exit)
  })
 })
 return task
}
function checked(pack,i=0){
 const f=pack.files[i],file=L(pack.v,'assets',f.name)
 ok(same(real(file),file)&&hash(file)===f.sha256)
 return file
}
let phase='start',server,watch
const packets=[],ui=[]
async function serve(){
 const paths=['/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json','/blackphoenix777/Oeste-Sombrio/releases/download/v'+B.v+'/'+B.files[0].name]
 const buffers=[2,0].map(i=>fs.readFileSync(checked(B,i)))
 server=https.createServer({key:text(L('tls.key')),cert:text(L('tls.pem')),minVersion:'TLSv1.2'},async(req,res)=>{
  const i=paths.indexOf(req.url)
  if(i<0||req.method!=='GET'||req.headers.host!=='127.0.0.1:'+port||req.socket.remoteAddress!=='127.0.0.1'||(i===1&&!['positive','quota','pending','other','author-pending'].includes(phase))){res.writeHead(403).end();log('denied');return}
  const data=buffers[i],record={phase,kind:i?'package':'manifest',size:data.length,hash:sha(data)}
  res.on('finish',()=>{log('served',record);if(i)packets.push(record)})
  res.writeHead(200,{'Content-Length':data.length,'Content-Type':i?'application/octet-stream':'application/json','Cache-Control':'no-store'})
  if(i)for(let j=0;j<data.length;j+=65536){res.write(data.subarray(j,j+65536));await sleep(12)}
  else res.write(data)
  res.end()
 })
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)})
 log('https',{port,root:hash(L('root.der'))})
}
async function wait(fn,limit=60000,why='timeout',delay=200){
 const end=now()+limit
 for(;;){const r=await fn();if(r)return r;if(now()>end)throw Error(why);await sleep(delay)}
}
let client,ownTask
async function attach(pack,automatic=false){
 const target=path.join(roots[0],'EBWebView','DevToolsActivePort')
 const target2=path.join(roots[0],'DevToolsActivePort')
 const info=await wait(async()=>{
  for(const f of [target,target2]){
   if(!fs.existsSync(f))continue
   ok(same(real(f),f))
   const n=Number(text(f).split('\n')[0])
   if(!Number.isInteger(n)||n<1024)continue
   const origin='http://127.0.0.1:'+n
   try{
    const list=await (await fetch(origin+'/json/list',{redirect:'error',signal:AbortSignal.timeout(1500)})).json()
    const t=list.find(t=>t.type==='page'&&/^https?:\/\/tauri\.localhost\/(index\.html)?$/.test(t.url))
    if(t)return {n,t}
   }catch{}
  }
 },180000,'WebView port',400)
 const snapshot=await gate(pack.v)
 ok(snapshot.apps.length===1&&snapshot.browser&&snapshot.wv.length)
 const owner=snapshot.apps[0]
 const lines=cp.execFileSync(path.join(env.SystemRoot,'System32/netstat.exe'),['-ano','-p','tcp'],{windowsHide:true,env,encoding:'utf8'}).split('\n').map(l=>l.trim().split(/\s+/))
 const listen=lines.filter(r=>r[1]?.endsWith(':'+info.n)&&r.at(-1)===String(snapshot.browser))
 ok(listen.length&&listen.every(r=>r[1]==='127.0.0.1:'+info.n||r[1]==='[::1]:'+info.n),'debug listener')
 const external=lines.filter(r=>[owner.pid,...snapshot.wv].includes(Number(r.at(-1)))&&!/^(127\.|0\.0\.0\.0:0|\[::1\]|\[::\]:0)/.test(r[2]))
 log('runtime',{pid:owner.pid,automatic,port:info.n,external:external.length})
 ok.equal(external.length,0)
 const u=new URL(info.t.webSocketDebuggerUrl)
 ok(u.protocol==='ws:'&&u.hostname==='127.0.0.1'&&+u.port===info.n&&/^\/devtools\/page\/[a-f0-9]+$/i.test(u.pathname))
 const ws=new WebSocket(u),calls=new Map()
 let seq=0
 await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=()=>rej(Error('CDP'))})
 ws.onmessage=e=>{
  const msg=JSON.parse(e.data)
  if(msg.method==='Runtime.bindingCalled'&&msg.params.name==='qaRecord'){
   const record={phase,...JSON.parse(msg.params.payload)}
   ui.push(record)
   log('ui',record)
  }
  if(msg.id&&calls.has(msg.id)){calls.get(msg.id)(msg);calls.delete(msg.id)}
 }
 const request=(method,params)=>new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>reject(Error('CDP wait')),30000)
  calls.set(id,r=>{clearTimeout(timer);if(r.error)reject(Error('CDP request'));else resolve(r.result)})
  ws.send(JSON.stringify({id,method,params}))
 })
 const evaluate=async expression=>{
  const r=await request('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if(r.exceptionDetails){fs.writeFileSync(L('probe.err'),r.exceptionDetails.exception?.description||r.exceptionDetails.text);throw Error('probe '+expression.slice(0,36))}
  return r.result.value
 }
 client={ws,evaluate,owner,pack}
 await request('Runtime.enable',{})
 await request('Runtime.addBinding',{name:'qaRecord'})
 await wait(()=>evaluate('!!window.OesteSombrio?.startUpdater'),40000,'init')
 const state=await evaluate('('+text(L('probe.js'))+')()')
 ok(same(state.local,roots[0])&&same(state.roaming,roots[1])&&state.identifier===bundle&&state.version===pack.v&&state.tauri)
 delete state.local;delete state.roaming
 log('screen',state)
 if(automatic)ok(owner.marker&&state.status.status==='A nova versão está aberta.'&&state.status.version==='v'+B.v)
 if(state.status.status)await dismiss()
 const eligible=await call('classify()')
 log('classifier',{eligible,version:pack.v})
 ok.equal(eligible,pack===A?B.v:'current')
 return owner
}
const call=s=>client.evaluate('window.qa.'+s)
async function dismiss(){
 await call('dismiss()')
 await wait(async()=>!(await call('status()')).status,8000,'dismiss')
}
async function close(){
 const {owner,ws}=client
 ws.close()
 await gate('close',owner.pid)
 client=null
 await wait(async()=>{const r=await gate('observe');return !r.apps.length&&!r.wv.length},80000,'shutdown',1000)
}
async function boot(pack){
 const s=await gate(pack.v)
 ok(!s.apps.length&&!s.wv.length&&!fs.existsSync(path.join(roots[0],'update-expected.txt')))
 const task=ownTask=launch(exe,[],phase)
 const owner=await attach(pack)
 ok.equal(owner.pid,task.pid)
}

function inventory(root){
 const out=[]
 function tree(dir){
  ok(same(real(dir),dir)&&!fs.lstatSync(dir).isSymbolicLink())
  for(const n of fs.readdirSync(dir).sort()){
   const f=path.join(dir,n),s=fs.lstatSync(f)
   if(s.isDirectory())tree(f)
   else{
    ok(s.isFile()&&s.nlink===1&&same(real(f),f),'unexpected data link')
    out.push({pathHash:sha(path.relative(root,f)),size:s.size,hash:hash(f)})
   }
  }
 }
 tree(root)
 return out
}
const copy=i=>L('backup'+i),park=i=>roots[i]+'.original'
function backup(){
 const all=roots.map(inventory)
 log('backup',{counts:all.map(a=>a.length),aggregates:all.map(a=>sha(JSON.stringify(a)))})
 for(const [i,r] of roots.entries()){
  ok(!fs.existsSync(copy(i))&&!fs.existsSync(park(i)))
  fs.cpSync(r,copy(i),{recursive:true,force:false,errorOnExist:true})
  ok.deepEqual(inventory(copy(i)),all[i])
 }
 fs.writeFileSync(L('backup.json'),JSON.stringify(all),{flag:'wx'})
 for(const [i,r] of roots.entries()){
  ok(same(real(r),r)&&same(path.dirname(r),i?roam:local)&&path.basename(r)===bundle&&!fs.existsSync(park(i)))
  fs.renameSync(r,park(i))
  ok(!fs.existsSync(r))
  fs.cpSync(copy(i),r,{recursive:true,force:false,errorOnExist:true})
  ok.deepEqual(inventory(r),all[i])
 }
 checkBackup()
 log('restored-bytes')
}
function checkBackup(){
 const all=json(L('backup.json'))
 for(let i=0;i<2;i++)for(const f of [park(i),copy(i)])ok.deepEqual(inventory(f),all[i])
}
function characters(){
 const d=path.join(roots[1],'characters')
 const names=['QA_Local.json','mesa_d4444444-4444-4444-8444-444444444444.json']
 const [a,b]=names.map(n=>json(path.join(d,n)))
 ok(a.data.nome==='QA Local'&&b.meta.usuario_id.startsWith('a1111111-')&&b.data.nome==='QA Proprietária')
 return {notes:a.data.notas,hashes:names.map(n=>hash(path.join(d,n)))}
}
async function profile(seed=false,edited=false){
 const ui=await call(seed?'seed()':'profile()'),disk=characters()
 log('profile',{phase,ui,disk})
 ok(ui.field&&ui.visible>0&&ui.name==='QA Local'&&ui.notes===disk.notes&&disk.notes===(edited?'edição posterior':'trilha azul'))
 if(!fs.existsSync(L('base.json')))fs.writeFileSync(L('base.json'),JSON.stringify({ui,disk}),{flag:'wx'})
 const base=json(L('base.json'))
 ok.equal(ui.draft,base.ui.draft)
 ok.equal(ui.width,base.ui.width)
 ok.equal(disk.hashes[1],base.disk.hashes[1])
 if(!edited&&['reopen','restored'].includes(phase))ok.deepEqual(disk,base.disk)
 if(['move','reconciled','continuity','readback'].includes(phase)){
  const old=json(path.join(copy(1),'characters','QA_Local.json')).data
  const current=json(path.join(roots[1],'characters','QA_Local.json')).data
  for(let i=0;i<6;i++){
   old['chamber-'+i]||='0'
   old.originalChambers[i]||='0'
  }
  if(edited)old.notas='edição posterior'
  ok.deepEqual(current,old)
  if(phase==='reconciled')fs.writeFileSync(L('reference.json'),JSON.stringify(disk))
  if(phase==='continuity')ok.deepEqual(disk,json(L('reference.json')))
  log('logical-match',{phase,edited})
 }
 return ui
}
async function offer(){
 const state=await call('status()')
 if(!state.status)await call('menu()')
 const dialog=await wait(async()=>{let s=await call('status()');return s.status&&!s.status.startsWith('Verificando')?s:null},40000,'offer')
 log('offer',{phase,...dialog})
 ok.equal(dialog.status,'Atualização disponível')
 ok.equal(dialog.version,'v1.4.11 → v1.4.12')
}
async function negative(name,code,part){
 phase=name
 ok.equal(await call('block()'),code)
 await offer()
 await call('accept()')
 const result=await wait(async()=>{const s=await call('status()');return s.status==='Não foi possível concluir a atualização.'?s:null},80000,'negative')
 log('blocked',{phase,code,detail:result.detail})
 ok(result.detail.includes(part)&&!fs.existsSync(path.join(roots[0],'update-expected.txt')))
 ok(!ui.some(x=>x.handoff)&&packets.some(x=>x.phase===phase))
 await dismiss()
}
async function watchStart(){
 watch=ps('watch')
 let s='',ready=false
 watch.stderr.on('data',b=>fs.appendFileSync(L('watch.err'),b))
 watch.stdout.on('data',b=>{
  s+=b
  while(s.includes('\n')){
   const i=s.indexOf('\n'),line=s.slice(0,i).trim()
   s=s.slice(i+1)
   if(line==='ready')ready=true
   else if(line)log('watch',JSON.parse(line))
  }
 })
 await wait(()=>ready,30000,'watch')
}
async function positive(){
 checkBackup()
 const current=await gate(A.v)
 ok(current.apps.length===1&&current.apps[0].pid===client.owner.pid)
 ok.equal(current.uninstaller,json(L('installed.json')).uninstaller)
 ok.equal(await call('block()'),'safe')
 ok.deepEqual(await call('pending()'),[])
 ok(!fs.existsSync(path.join(roots[0],'update-expected.txt')))
 const baseline=characters()
 await watchStart()
 phase='positive'
 await offer()
 checked(B)
 ok.equal(watch.exitCode,null)
 ok(!fs.existsSync(L('watch.stop')))
 fs.writeFileSync(L('accepted'),'B',{flag:'wx'})
 await call('accept()')
 const prior=client
 let receipt=false
 const marker=path.join(roots[0],'update-expected.txt')
 await wait(async()=>{
  if(!receipt&&fs.existsSync(marker)){
   const raw=text(marker)
   if(raw.startsWith('1.4.12\n--oeste-update='+prior.owner.pid+'-')){receipt=true;log('receipt-A',{matches:true})}
  }
  return prior.ws.readyState===3
 },180000,'handoff',30)
 log('disconnect',{receipt})
 client=null
 await wait(()=>fs.existsSync(exe)&&hash(exe)===B.exe,200000,'installed-B',600)
 phase='automatic'
 const b=await attach(B,true)
 ok.notEqual(b.pid,prior.owner.pid)
 ok(!fs.existsSync(marker))
 ok.deepEqual(baseline,characters())
 log('reopened',{pid:b.pid,receipt,previous:prior.owner.pid})
 fs.writeFileSync(L('watch.stop'),'stop')
 ok.equal(packets.filter(x=>x.phase==='positive').length,1)
 ok(ui.some(x=>x.phase==='positive'&&x.handoff&&x.denied))
 ok(ui.some(x=>x.phase==='positive'&&x.progress===B.files[0].size))
}
async function main(){
 log('supervisor',{pid:process.pid,mode})
 for(const p of [A,B])for(const i of [0,1,2])checked(p,i)
 if(mode==='install'){
  await gate('free')
  ok(!fs.existsSync(L('installed.json'))&&!fs.existsSync(dir))
  const task=launch(checked(A),['/S','/NS'],'NSIS-A')
  ok.equal(await task.finish,0)
  const installed=await gate(A.v)
  ok(!installed.apps.length)
  fs.writeFileSync(L('installed.json'),JSON.stringify(installed),{flag:'wx'})
  return
 }
 if(mode==='inspect'){await gate('observe');return}
 if(mode==='visible'){
  ok(fs.existsSync(L('accepted'))&&text(L('timeline.ndjson')).includes('"event":"finished"'))
  checkBackup()
  await serve()
  phase='visible'
  const before=characters()
  await boot(B)
  const result=await client.evaluate('('+text(L('visible.js'))+')()')
  log('visible',result)
  await close()
  ok.deepEqual(characters(),before)
  checkBackup()
  ok(result.visible&&result.author&&result.name&&result.notes&&result.width===parseInt(json(L('base.json')).ui.width))
  return
 }
 ok(['seed','reopen','restored','move','other','author','continuity'].includes(mode))
 ok(!fs.existsSync(L('accepted'))||mode==='continuity')
 await serve()
 if(mode==='seed'){
  phase='seed'
  await boot(A)
  await profile(true)
  await close()
 }
 if(['seed','reopen'].includes(mode)){
  phase='reopen'
  await boot(A)
  await profile()
  await close()
  backup()
 }
 if(['seed','reopen','restored'].includes(mode)){
  phase='restored'
  await boot(A)
  await profile()
  checkBackup()
  log('recovery-ok')
  ok.equal(await call('unsaved()'),'LOCAL_SAVE')
  await negative('quota','LOCAL_SAVE','rascunho local')
  await call('save(false)')
  ok.equal(await call('block()'),'safe')
  await close()
 }
 if(['seed','reopen','restored','move'].includes(mode)){
  checkBackup()
  phase='move'
  ok(!fs.existsSync(L('op')))
  await boot(A)
  await profile()
  const move=await call('stash("move")')
  log('move',move)
  ok.equal(move.moves,1)
  fs.writeFileSync(L('op'),move.op,{flag:'wx'})
  await negative('pending','STASH_PENDING','sem desfecho')
  await close()
 }
 if(['seed','reopen','restored','move','other'].includes(mode)){
  phase='other'
  await boot(A)
  const op=text(L('op'))
  ok.deepEqual(await call('pending()'),[op])
  const other=await call('stash("other")')
  log('other',other)
  ok(!other.moves&&!other.receipts&&other.pending[0]===op)
  await negative('other','STASH_PROFILE','perfil atual')
  await close()
 }
 if(['seed','reopen','restored','move','other','author'].includes(mode)){
  phase='author'
  await boot(A)
  const op=text(L('op'))
  ok.deepEqual(await call('pending()'),[op])
  await negative('author-pending','STASH_PENDING','sem desfecho')
  for(const kind of ['bad','author']){
   const x=await call('stash("'+kind+'","'+op+'")')
   log(kind,x)
   ok.equal(x.receipts,1)
   ok.deepEqual(x.pending,kind==='bad'?[op]:[])
  }
  await close()
 }
 if(mode!=='continuity'){
  phase='reconciled'
  await boot(A)
  await profile()
  await positive()
 }else{phase='manual-continuity';await boot(B)}
 phase='continuity'
 await profile()
 const isolation=await call('different()')
 log('accounts',isolation)
 ok(isolation.denied&&!isolation.otherDraft)
 await call('save(true)')
 await close()
 phase='readback'
 await boot(B)
 await profile(false,true)
 ok.deepEqual(await call('pending()'),[])
 await close()
 checkBackup()
 log('finished')
}
main().catch(async e=>{
 log('incident',{phase,reason:e.message.split('\n')[0].slice(0,90),line:e.stack.match(/driver.cjs:\d+/)?.[0]})
 fs.writeFileSync(L('driver.err'),e.stack)
 if(ownTask?.pid&&!('exit' in ownTask)&&!fs.existsSync(L('accepted'))){
  try{await gate('close',ownTask.pid)}catch{log('pending-close',{pid:ownTask.pid})}
 }
 process.exitCode=1
}).finally(()=>{
 if(watch)fs.writeFileSync(L('watch.stop'),'stop')
 server?.close()
 client?.ws.close()
 clearInterval(sample)
})
