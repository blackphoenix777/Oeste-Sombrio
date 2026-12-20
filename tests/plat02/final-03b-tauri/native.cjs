'use strict'
const ok=require('assert/strict'),fs=require('fs'),path=require('path'),cp=require('child_process')
const readline=require('node:readline')
const {clock}=require('./monitor.cjs')
const {paths,flags,hash}=require('./build.cjs')
const sleep=require('timers/promises').setTimeout
function validate(id){
 const p=paths(id)
 ok(!fs.lstatSync(p.root).isSymbolicLink())
 ok.equal(fs.readFileSync(path.join(p.root,'owner'),'utf8'),id)
 const info=JSON.parse(fs.readFileSync(p.meta))
 ok(info.id===id&&info.identifier==='com.oeste.qa.'+id)
 const raw=fs.readFileSync(path.join(p.src,'tauri.conf.json'))
 const cfg=JSON.parse(raw),w=cfg.app.windows[0]
 ok.equal(hash(raw),info.config)
 ok.equal(hash(fs.readFileSync(p.exe)),info.sha256)
 ok.equal(cfg.identifier,info.identifier)
 ok(cfg.app.windows.length===1&&/^http:\/\/127\.0\.0\.1:\d+$/.test(info.site))
 ok(cfg.build.devUrl===info.site&&w.url===info.site+'/'&&w.additionalBrowserArgs===flags)
 ok(!cfg.plugins.updater.endpoints.length&&!cfg.bundle.active&&!cfg.bundle.createUpdaterArtifacts)
 ok.equal(cfg.app.appDirectoriesOverride,p.rust)
 for(const name of ['Cargo.lock','Cargo.toml','build.rs','src/main.rs','src/lib.rs','capabilities/default.json'])
  ok(fs.readFileSync(path.join(p.src,name)).equals(fs.readFileSync('src-tauri/'+name)))
 for(const d of [p.local,p.profile,p.rust])if(fs.existsSync(d))ok(!fs.lstatSync(d).isSymbolicLink())
 ok(!fs.existsSync(path.join(p.local,info.identifier,'update-expected.txt')))
 return {info,p}
}

// O retorno de CreateProcess pode demorar mais que o limite ocioso da ponte SQL.
// A espera pela criação do processo não deve bloquear o loop de rede e as amostras.
const {Worker,workerData,parentPort}=require('node:worker_threads')
if(parentPort&&workerData?.type==='boot'){
 const {id,env}=workerData,{p}=validate(id)
 const child=cp.spawn(p.exe,[],{env,cwd:p.root,windowsHide:true,stdio:'ignore'})
 child.once('spawn',()=>parentPort.postMessage({pid:child.pid}))
 child.once('error',()=>parentPort.postMessage({failed:true}))
 child.once('exit',exitCode=>parentPort.postMessage({exitCode}))
}
async function createApp(id,env,log){
 const app={exitCode:null}
 const start=performance.now()
 await new Promise((resolve,reject)=>{
  const w=new Worker(__filename,{workerData:{id,env,type:'boot'}})
  w.on('message',x=>{
   if(x.failed){log.failed=true;reject(Error('app'));return}
   Object.assign(app,x)
   if(x.pid){log.spawnMs=Math.round(performance.now()-start);resolve()}
  })
  w.on('error',e=>{log.workerFault=true;reject(e)})
  w.once('exit',()=>{if(!app.pid)reject(Error('spawn'))})
 })
 return app
}

async function launch(id,report,ui){
 const {info,p}=validate(id)
 const log={start:clock()};(report.boots??=[]).push(log)
 ui.reset()
 const env={}
 for(const k of ['SystemRoot','WINDIR','COMSPEC','ProgramFiles','ProgramFiles(x86)','ProgramW6432','SystemDrive','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','PUBLIC','ProgramData'])
  if(process.env[k])env[k]=process.env[k]
 Object.assign(env,{PATH:process.env.SystemRoot+'\\System32;'+process.env.SystemRoot,
  TMP:p.local,TEMP:p.local,LOCALAPPDATA:p.local,APPDATA:p.local,USERPROFILE:p.local,WEBVIEW2_USER_DATA_FOLDER:p.profile,
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:flags})

 const app=await createApp(id,env,log)
 log.created=clock();log.pid=app.pid
 let input,lines
 const childEnv={...process.env,OS_QA_PID:String(app.pid),OS_QA_EXE:p.exe,OS_QA_REAL:fs.realpathSync.native(p.exe),
  OS_QA_LONG:path.join(fs.realpathSync.native(p.root),'wv'),OS_QA_PROFILE:p.profile}
 async function next(){
  let timer
  try{
   const row=await Promise.race([lines.next(),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('input-time')),15000)})])
   ok(!row.done)
   return JSON.parse(row.value)
  }finally{clearTimeout(timer)}
 }
 const control=async(action,x,y=-1)=>{
  input.stdin.write(JSON.stringify({action,x,y})+'\n')
  return next()
 }
 const stop=async()=>{
  if(app.exitCode===null&&!log.failed){
   const normal=input&&input.exitCode===null&&await control('close').catch(()=>false)
   if(!normal)cp.spawnSync('pwsh.exe',['-NoProfile','-Command','$a=Get-Process -Id $env:OS_QA_PID;if($a.Path -in @($env:OS_QA_EXE,$env:OS_QA_REAL)){[void]$a.CloseMainWindow()}'],{env:childEnv,windowsHide:true,timeout:10000})
  }
  input?.stdin.end()
  for(let i=0;i<75&&app.exitCode===null&&!log.failed;i++)await sleep(200)
  log.stopped=clock();log.exit=app.exitCode
  ok.equal(log.exit,0)
  ui.reset()
 }
 try{
  for(let i=0;i<130&&!ui.ready;i++){await sleep(200);ok(!log.failed&&app.exitCode===null)}
  ok(ui.ready);log.ready=clock()
  input=cp.spawn('pwsh.exe',['-NoProfile','-NonInteractive','-File',path.join(__dirname,'window.ps1')],{env:childEnv,windowsHide:true})
  input.stderr.on('data',data=>{console.error('window',data.toString().match(/(?:identity|handle|runtime|target|Cannot|ParserError|denied|negado)/)?.[0]||'error')})
  lines=readline.createInterface({input:input.stdout})[Symbol.asyncIterator]()
  input.stdin.on('error',()=>{})
  log.runtime=await next()
  const a=await ui.probe('runtime')
  ok.equal(a.origin,info.site);ok.equal(a.appId,info.identifier)
  ok.equal(fs.realpathSync.native(a.data),fs.realpathSync.native(p.rust));ok.equal(fs.realpathSync.native(a.local),fs.realpathSync.native(p.rust))
  ok(fs.existsSync(path.join(p.local,info.identifier,'instance.lock')))
  delete a.data;delete a.local
  Object.assign(log,a,{rustIsolated:true})

  return {control,stop,log,narrow:async()=>{
   ok(await control('size'))
   await sleep(480);log.small=await ui.probe('dimensions')
  }}
 }catch(e){await stop();throw e}
}
module.exports={launch,validate}
if(require.main===module&&!parentPort)(async()=>{
 const id=process.argv[2],{info}=validate(id),report={}
 const ui=await require('./server.cjs')({user:{},report,alive:()=>false},info,{})
 let native
 try{
  native=await launch(id,report,ui)
  await native.narrow()
  const t=await ui.probe('locate','#login-username')
  console.log(t,await native.control('click',t.x,t.y))
  await sleep(300)
  console.log('focused',(await ui.probe('info')).focus,ui.events)
  for(const key of [27,13]){
   const q=ui.probe('test-confirm')
   await sleep(600)
   console.log('dialog',JSON.stringify(await native.control('tree')))
   console.log('sent',await native.control('dialog',key))
   console.log('result',await q)
  }
 }finally{
  try{await native?.stop()}finally{await ui.close();console.log(JSON.stringify(report.boots),Object.keys(report.served).length,report.transportErrors)}
 }
})().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1})
