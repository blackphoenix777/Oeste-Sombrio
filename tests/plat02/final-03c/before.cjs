'use strict'
// Comparação isolada de decisões do JS. Sem rede, pacote ou escrita real.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),cp=require('node:child_process')
const load=(rev,name)=>rev==='work'?fs.readFileSync('dist/js/'+name+'.js','utf8'):cp.execFileSync('git',['show',rev+':dist/js/'+name+'.js'],{encoding:'utf8'})
async function sample(rev){
 const OS={activeMesaState:{},SUPABASE_URL:'http://127.0.0.1:1'}
 const flags={rev,late:0,requests:0}
 const c=vm.createContext({OS,setTimeout,clearTimeout,URL,Response,WritableStream,window:{},navigator:{userAgent:'Windows'},
  location:{href:OS.SUPABASE_URL},localStorage:{},sessionStorage:{},document:{getElementById:id=>id==='login-screen'?{getClientRects:()=>[1]}:null,querySelector:()=>null},
  requestAnimationFrame:fn=>setImmediate(fn),cancelAnimationFrame:clearImmediate,
  fetch:async()=>{flags.requests++;return new Response(null,{status:204})}})
 const inject=f=>vm.runInContext(load(rev,f).replace(/^import [^;]+;$/gm,'').replace(/^export /gm,''),c)
 inject('updateSafety')
 const reason=()=>{try{c.assertSafe();return 'open'}catch(e){return e.code||e.message}}
 flags.clean=reason()
 c.localStorage['oeste.plat02.pendente.A.mesa.op']='opaque'
 flags.logout=reason()
 OS.authSession={userId:'B'}
 flags.other=reason()
 // Próximo cenário usa armazenamento independente.
 c.localStorage={}
 if(rev!=='v1.4.10'){
  c.updaterBridge=()=>({guard:async()=>{},receipt:async()=>{},version:async()=>'base',check:async()=>({
   currentVersion:'base',version:'next',close:async()=>{},download:async emit=>{
    emit({event:'Started'});emit({event:'Progress',data:{chunkLength:2}});emit({event:'Finished'})
   },install:async()=>{
    flags.late++
    await c.observeFetch(OS.SUPABASE_URL+'/rest/v1/fichas',{method:'PATCH'}).catch(()=>{})
   }
  })})
  c.createUpdateDialog=()=>({render:p=>p==='available',close(){},progress(){}})
  inject('updater')
  await OS.checkForUpdates()
  assert.equal(flags.late,1)
 }
 return flags
}
;(async()=>{
 const current=await sample('work'),old=await sample('v1.4.10'),base=await sample('b15139a2d1afcc1abcf6e6a622cd4f08f8cb14ce')
 console.log(JSON.stringify({old,base,current}))
 assert.equal(old.logout,'open')
 assert.equal(base.requests,1)
 assert.equal(current.requests,process.argv[2]==='--before'?1:0)
 assert.equal(current.logout,'STASH_PENDING')
 assert.equal(current.other,'STASH_PROFILE')
})().catch(e=>{console.error(e.name,e.message);process.exitCode=1})
