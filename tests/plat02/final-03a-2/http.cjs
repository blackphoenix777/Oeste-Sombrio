const ok=require('node:assert/strict'),{randomUUID:U,createHmac}=require('node:crypto')
const vm=require('node:vm'),fs=require('node:fs')
const read=p=>fs.readFileSync('dist/js/'+p+'.js','utf8')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const origin='http://tauri.localhost'
function client(send,token){
 const v=vm.createContext({WebSocket:class{constructor(){throw Error('WebSocket proibido')}},Headers,Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,fetch:send,AbortController,
  AbortSignal,FormData,Blob,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,crypto:globalThis.crypto})
 vm.runInContext(read('vendor/supabase'),v,{timeout:3000})
 const api=v.supabase.createClient('http://127.0.0.1:1','synthetic',{accessToken:async()=>token,global:{fetch:send},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 return api
}
function localURL(url){
 const u=new URL(url)
 ok.equal(u.origin,'http://127.0.0.1:1')
 ok(u.pathname.startsWith('/rest/v1/'))
 return u.pathname.slice(8)+u.search
}
module.exports=async ctx=>{
 const {test,report,phase,guard,user,jwt,ports,sheet,npcs,npc,med,one,audit,room,q,sleep}=ctx
 const base='http://127.0.0.1:'+ports[1]
 const sign=who=>{
   const p=enc({typ:'JWT',alg:'HS256'})+'.'+enc({role:'authenticated',sub:user[who],session_id:U(),exp:Math.floor(Date.now()/1000)+240})
   return p+'.'+createHmac('sha256',jwt).update(p).digest('base64url')
 }
 const timings=report.http=[]
 async function send(path,init){
   const u=new URL(base+path)
   ok.equal(u.origin,base)
   const start=Date.now()
   const res=await fetch(u,{...init,redirect:'error',signal:AbortSignal.timeout(6500)})
   timings.push([init.method,res.status,Date.now()-start])
   return res
 }
 phase('api-ready')
 for(let i=0;i<10;i++){
   await sleep(800);await guard()
   try{
    const res=await send('/fichas?limit=0',{method:'GET',headers:{Authorization:'Bearer '+sign('p')}})
    await res.arrayBuffer()
    if(res.ok){report.server=res.headers.get('server');break}
    if(i===9)throw Error()
   }catch(e){if(i===9||e.name==='TimeoutError')throw e}
 }
 const call=async(path,who,body,method='POST',headers={},ignore=false)=>{
   await guard()
   const res=await send(path,{method,headers:{Origin:origin,...who?{Authorization:'Bearer '+sign(who)}:{},'Content-Type':'application/json',Prefer:'return=representation',...headers},body:JSON.stringify(body)})
   if(ignore){await res.arrayBuffer();return}
   const t=await res.text(),value=t?JSON.parse(t):null
   return {status:res.status,value,code:value?.code,rows:Array.isArray(value)?value.length:null}
 }
 const endpoint=id=>'/fichas?id=eq.'+id
 const rev=row=>row.id+'/'+(row.updated_at??'null')
 const patch=(row,dados,h=rev(row),who='p')=>call(endpoint(row.id),who,{dados},'PATCH',h===false?{}:{'x-plat02-revision':h})
 const compact=x=>[x.status,x.code||x.rows]
 const denied=x=>x.status===401||x.status===403||x.code==='PT409'||x.status===200&&x.rows===0
 const rpc=(name,body,who='p',ignore=false)=>call('/rpc/plat02_'+name,who,body,'POST',{},ignore)
 report.routes=await q(`select proname,proargnames,prosecdef,has_function_privilege('authenticated',oid,'execute') as app from pg_proc where pronamespace='public'::regnamespace and proname like 'plat02_%' order by 1`)
 const readMode=async(t,who='p')=>{
   const read=()=>rpc('ler_stash',{p_mesa:t.m,p_ficha:t[who]},who)
   let res=await read()
   if(res.code==='PGRST202'&&!report.reload){
     report.reload=true
     await q("notify pgrst, 'reload schema'")
     await sleep(1200)
     res=await read()
   }
   if(res.status!==200||typeof res.value?.protegido!=='boolean'){
     report.discoveryFailure=compact(res)
     throw Error('discovery')
   }
   return res.value
 }
 for(const route of ['plat02_movimentar','plat02_ler_stash','plat02_acesso','plat02_gravar_npcs_se_iguais'])
   ok(report.routes.some(r=>r.proname===route&&r.app))
 function sdk(intercept){
   const token=sign('p')
   return client(async(url,init)=>{
     await guard()
     const path=localURL(url)
     return intercept(path,init,()=>send(path,init))
   },token)
 }
 const api={call,compact,denied,patch,endpoint,rpc,readMode,sdk}
 await require('./cliente.cjs')(ctx,api)
 const f=require('../final-03a-1/foco.cjs')
 await f.custody(ctx,api)
 await f.npcs(ctx,api,true)
 await f.combat(ctx,api)
}
