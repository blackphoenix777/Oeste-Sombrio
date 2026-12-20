'use strict'
const ok=require('assert/strict'),fs=require('fs'),path=require('path'),cp=require('child_process')
const {validate,launch}=require('./native.cjs'),{hash}=require('./build.cjs')
const {measure}=require('../final-03b-tauri/monitor.cjs'),sleep=require('timers/promises').setTimeout
const id=process.argv[2],{p,info}=validate(id),result={info,cases:[],memory:[]}
const audit=path.join(p.rust,'qa.txt'),refuse=path.join(p.rust,'refuse'),receipt=path.join(p.rust,'update-expected.txt')
const lines=()=>fs.existsSync(audit)?fs.readFileSync(audit,'utf8').trim().split(/\r?\n/):[]
let ui,app,stop=false,halt='',bad=0
async function monitor(){
 while(!stop){
  try{
   const m=await measure()
   result.memory.push(m.slice(0,4))
   bad=m[1]<768||m[2]>95?bad+1:0
   if(bad>=3)halt='memory'
  }catch{halt='monitor'}
  if(!stop)await sleep(2500)
 }
}
function check(){if(halt)throw Error(halt)}
const probe=(op,v)=>ui.probe(op,null,v)
async function until(test){
 for(let i=0;i<115;i++){
  const a=await probe('status')
  if(test(a))return a
  await sleep(100)
 }
 throw Error('dialog timeout')
}
async function click(which,twice=false){
 const b=await ui.probe('locate','#os-update [data-'+which+']')
 ok(b?.hit&&!b.disabled,which)
 ok(await app.control('click',b.x,b.y))
 if(twice)ok(await app.control('click',b.x,b.y))
}
async function dismiss(){await click('dismiss');await until(s=>!s);await sleep(130)}
async function open(mode,retry=false){
 check()
 ui.mode=mode
 const r={mode,offset:lines().length,n:result.hits.length}
 result.cases.push(r);console.log(mode)
 if(retry)await click('accept')
 else ok(await probe('check'))
 const a=await until(s=>s?.ready)
 r.offer=a.status;r.initial=a.detail
 return r
}
const offered=r=>ok.equal(r.offer,'Atualização disponível')
function done(r,expected=[]){
 r.network=result.hits.slice(r.n).map(t=>t[1])
 r.audit=lines().slice(r.offset)
 ok.deepEqual(r.audit,expected,r.mode)
}
const positive=['called','verified','inert']
async function transfer(mode,retry=false){
 const r=await open(mode,retry);offered(r)
 if(mode==='refusal')fs.writeFileSync(refuse,'',{flag:'wx'})
 await click('accept',mode==='slow')
 if(['slow','unknown','late'].includes(mode)){
  const a=await until(s=>s?.status.startsWith('Baixando')&&s.count)
  r.progress=[a.count]
  if(mode==='slow'){
   ok(+a.value>0&&a.max===131072&&a.count.endsWith('%'))
   r.closeRequested=await app.control('tryclose')
   ok(r.closeRequested)
   await sleep(350)
   const b=await probe('status')
   ok(+b.value>+a.value);r.progress.push(b.count)
  }
  if(mode==='unknown')ok(a.value===null&&!a.count.includes('%')&&!a.count.includes(' de '))
  if(mode==='late')ok.equal((await probe('wait')).reason,'WRITING')
 }
 if(mode==='late'){
  await until(s=>s?.status.startsWith('Confirmando'))
  ok.equal((await probe('draft',false)).reason,'WRITING')
  ok.equal((await probe('finish')).reason,'LOCAL_SAVE')
 }
 const a=await until(s=>s?.ready&&s.status.startsWith('Não foi'))
 r.detail=a.detail;r.retry=a.accept
 if(['legacy','mismatch','changed','invalid'].includes(mode))ok(/assinatura/i.test(r.detail),mode)
 if(mode==='late')ok.equal((await probe('draft',true)).reason,'clean')
 if(mode==='refusal'){fs.unlinkSync(refuse);ok(!fs.existsSync(receipt))}
 done(r,mode==='refusal'?positive.slice(0,2):['slow','unknown','chain'].includes(mode)?positive:[])
 ok.deepEqual(r.network,mode==='chain'?['manifest','tag','edgeManifest','asset','edgeAsset']:['manifest','asset'])
 if(mode==='cut'){ok.equal(a.accept,'Tentar novamente');return}
 await dismiss()
 if(r.audit.includes('inert')){
  ok(fs.readFileSync(receipt,'utf8').startsWith('1.4.11\n--oeste-update='))
  // The inert sink returned without exiting. Preserve the observation, reset only the QA receipt.
  fs.unlinkSync(receipt)
 }
}
async function start(reopen=false){
 check();ui.mode='equal';app=await launch(id,result,ui,reopen)
 delete app.log.runtime.tree
}
async function close(){if(app){const a=app;app=null;await a.stop()}}
async function main(){
 ok(!fs.existsSync(audit)&&!fs.existsSync(receipt))
 ui=await require('./server.cjs')({report:result},info,{})
 await start()
 await sleep(480)
 if(info.cli){
  await transfer('cli')
  ok(result.cases[0].detail.includes('versão anunciada'))
  result.cliComplete=true;return
 }
 ok(result.oldIPCBlocked=await probe('acl'))
 const marker=path.join(p.root,'unknown-layout')
 fs.writeFileSync(marker,'',{flag:'wx'})
 const layout=await open('layout')
 layout.detail=(await probe('status')).detail
 ok(layout.detail.includes('NSIS por usuário não confirmada'))
 await dismiss();done(layout);ok.equal(layout.network.length,0);fs.unlinkSync(marker)
 const r=await open('cancel');offered(r);await dismiss();done(r)
 ok.deepEqual(r.network,['manifest'])
 for(const m of ['equal','older','otherArch','wrongFile','generic','dynamic','msi','missing','foreign','loop','manifestRedirect','firstHop','hop','excess']){
  const r=await open(m)
  ok.notEqual(r.offer,'Atualização disponível')
  await dismiss();done(r)
  ok.deepEqual(r.network,m==='excess'?['manifest','tag','edgeManifest']:m==='hop'?['manifest','tag']:['manifest'])
 }
 for(const m of ['chain','short','changed','legacy','invalid','mismatch','cut','unknown','refusal','late','assetRedirect'])await transfer(m,m==='unknown')
 const account=result.account={}
 const auth=async n=>ok(await probe('auth',n))
 ok.equal((account.clean=await probe('safe')).reason,'clean')
 await auth(1);ok(await probe('logout'));ok.equal((account.logout=await probe('safe')).reason,'clean')
 await auth(1);ok.equal((await probe('seed')).reason,'STASH_PENDING')
 ok(await probe('logout'));ok((account.pending=await probe('safe')).preserved)
 await auth(2);account.other=await probe('reconcile','confirmado')
 ok(account.other.calls===0&&account.other.reason==='STASH_PROFILE'&&account.other.preserved)
 const blocked=await open('otherBlocked')
 offered(blocked)
 await click('accept')
 blocked.detail=(await until(s=>s?.ready&&s.status.startsWith('Não foi'))).detail
 ok(blocked.detail.includes('Volte à conta de origem')&&!blocked.detail.includes('a0000000'))
 await dismiss();done(blocked);ok.deepEqual(blocked.network,['manifest','asset'])
 ok((await probe('safe')).preserved)
 ok(await probe('logout'))
 await close();await start()
 ok((account.restart=await probe('safe')).preserved)
 await auth(1)
 for(const answer of ['offline','desconhecido','confirmado']){
  const x=account[answer]=await probe('reconcile',answer)
  if(answer==='confirmado')ok(!x.preserved&&x.archived===answer&&x.reason==='clean'&&x.calls===3)
  else ok(x.preserved&&x.reason==='STASH_PENDING')
 }
 await transfer('slow')
 const duplicate=cp.spawn(p.exe,[],{cwd:p.root,windowsHide:true,stdio:"ignore",env:{SystemRoot:process.env.SystemRoot,
  LOCALAPPDATA:p.local,APPDATA:p.local,TEMP:p.local,USERPROFILE:p.local,WEBVIEW2_USER_DATA_FOLDER:p.profile,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:require('./build.cjs').flags,NO_PROXY:'*'}})
 for(let n=0;n<70&&duplicate.exitCode===null;n++)await sleep(100)
 ok.equal(duplicate.exitCode,0);ok.equal((await probe('safe')).reason,'clean')
 result.secondExit=duplicate.exitCode
 await close()
 // Exercise the two distinct QA paths (Rust directory override and Windows boot check).
 for(const d of [p.rust,path.join(p.local,info.identifier)])
  fs.writeFileSync(path.join(d,'update-expected.txt'),'1.4.10\n--oeste-update=synthetic',{flag:'wx'})
 await start(true)
 const a=await until(s=>s?.ready);result.reopened=a.status;ok.equal(a.status,'A nova versão está aberta.')
 await dismiss();ok(!fs.existsSync(receipt))
 await sleep(3300);ok.equal(await probe('status'),null)
 for(const name of ['updater','updateSafety','stash','storage','updateDialog','updatePlugin'])
  ok.equal(result.served['/js/'+name+'.js'],hash(fs.readFileSync('dist/js/'+name+'.js')))
 ok.deepEqual(result.forbiddenConnections,[])
 ok.equal(result.transportErrors.length,0)
 ok(!halt)
 result.finished=true
}
;(async()=>{
 result.memory.push((await measure()).slice(0,4))
 const watch=monitor()
 try{await main()}
 catch(e){console.error(e.name,e.message.slice(0,100),e.stack.match(/run.cjs:\d+/g),result.cases.at(-1),result.account);process.exitCode=1}
 finally{
  if(app)await until(s=>!s||s.ready).catch(()=>{})
  try{await close()}finally{
   await ui?.close();stop=true;await watch
   console.log('exit',result.boots?.map(b=>b.exit),result.ports,halt,result.transportErrors?.length)
   const out=JSON.stringify(result,null,2)
   ok(!/PRIVATE KEY|Bearer |[A-Z]:\\\\Users|@example|password/i.test(out))
   fs.writeFileSync(path.join(p.root,'run-'+Date.now()+'.json'),out+'\n',{flag:'wx'})
  }
 }
})().catch(e=>{console.error(e.name,e.stack.match(/cjs:\d+/g));process.exitCode=1})
