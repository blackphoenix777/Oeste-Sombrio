'use strict'
// Comparação isolada de decisões do JS. Sem rede, pacote ou escrita real.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),cp=require('node:child_process')
const load=(rev,name)=>rev==='work'?fs.readFileSync('dist/js/'+name+'.js','utf8'):cp.execFileSync('git',['show',rev+':dist/js/'+name+'.js'],{encoding:'utf8'})
async function sample(rev='work'){
 const OS={activeMesaState:{},SUPABASE_URL:'http://127.0.0.1:1'}
 const flags={rev,late:0,requests:0}
 const c=vm.createContext({OS,setTimeout,clearTimeout,URL,Response,WritableStream,window:{},navigator:{userAgent:'Windows'},
  location:{href:OS.SUPABASE_URL},localStorage:{},sessionStorage:{},document:{getElementById:id=>id==='login-screen'?{getClientRects:()=>[1]}:null,querySelector:()=>null},
  requestAnimationFrame:fn=>setImmediate(fn),cancelAnimationFrame:clearImmediate,
  fetch:async()=>{flags.requests++;return new Response(null,{status:204})}})
 const inject=f=>vm.runInContext(load(rev,f).replace(/^import [^;]+;$/gm,'').replace(/^export /gm,''),c)
 inject('updateSafety')
 let late,attempts=0,handoffs=0
 const output=[]
 c.createUpdateDialog=()=>({render:phase=>{
   output.push(phase)
   return phase==='available'||(phase==='failed'&&attempts===1)
 },close(){},progress:n=>output.push(n)})
 let blocked=false
 inject('updatePlugin')
 c.window.__TAURI__={app:{getVersion:async()=>'base'},core:{Channel:class{},invoke:async(cmd,args)=>{
  if(cmd==='channel_check')return {currentVersion:'base',version:'next',rid:attempts+1}
  if(cmd==='channel_install'){
   handoffs++
   assert(c.handingOff())
   await assert.rejects(c.observeFetch(OS.SUPABASE_URL+'/rest/v1/fichas',{method:'PATCH'}),e=>e.code==='UPDATE_HANDOFF')
   blocked=true;return
  }
  if(['update_receipt','update_window_guard','plugin:resources|close'].includes(cmd))return
  assert.equal(cmd,'channel_download')
  const emit=args.onEvent.onmessage
  attempts++
   emit({event:'Started',data:{contentLength:2}})
   if(attempts===1){late=emit;throw Error('cut')}
   const before=output.slice()
   late({event:'Progress',data:{chunkLength:200}})
   late({event:'Finished'})
   assert.deepEqual(before,output)
   emit({event:'Progress',data:{chunkLength:2}})
   emit({event:'Finished'})
 }}}
 inject('updater')
 await OS.checkForUpdates()
 assert.equal(handoffs,1)
 assert(blocked)
 assert.equal(flags.requests,0)
 await assert.rejects(vm.runInContext('bridge.check().then(x=>x.install())',c),/Missing handoff/)
 assert.equal(handoffs,1)
 assert.equal(attempts,2)
 assert.equal(output.filter(n=>n==='verifying').length,1)
 assert.equal(output.filter(n=>n===2).length,1)
 assert.equal(c.handingOff(),false)
 console.log(output)
}
sample().catch(e=>{console.error(e.message);process.exitCode=1})
