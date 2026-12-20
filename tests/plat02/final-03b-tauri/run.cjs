'use strict'
const ok=require('node:assert/strict'),{randomUUID:U,createHmac}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {validate}=require('./native.cjs')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const origin=validate(process.argv[3]).info.site
module.exports=async ctx=>{
 const {test,report,phase,guard,user,jwt,ports,sheet,npcs,npc,med,one,audit,room,q,sleep}=ctx
 const base='http://127.0.0.1:'+ports[1]
 const sign=who=>{
   const p=enc({typ:'JWT',alg:'HS256'})+'.'+enc({role:'authenticated',sub:user[who],session_id:U(),exp:Math.floor(Date.now()/1000)+1800})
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



 const id=process.argv[3],{p,info}=validate(id)
 report.build=info
 const out=path.join(p.root,'checkpoint.json')
 const attempts=report.attempts=[]
 const shared={tokens:{p:sign('p'),b:sign('b')},infra:{call,rpc,readMode,endpoint},id}
 const checkpoint=()=>fs.writeFileSync(out,JSON.stringify(report))
 const groups=['T4','T5','T6','T23','T1','T7']
 const subset=process.argv[6]?.split(',')||groups
 ok(subset.every(x=>groups.includes(x))&&(!subset.includes('T6')||subset.includes('T5')))
 report.groups=groups.filter(x=>subset.includes(x))
 const horizon=Date.now()+1500000
 for(let i=0;i<report.groups.length;){
  await guard();ok(Date.now()<horizon)
  const name=report.groups[i]
  if(name==='T6'&&!shared.draft){test(name,false,{dependency:'T5'});i++;continue}
  phase(name)
  for(const f of ['./suite.cjs','./native.cjs','./server.cjs'])delete require.cache[require.resolve(f)]
  const rec={name,utc:new Date().toISOString(),source:ctx.hash(fs.readFileSync(path.join(__dirname,'suite.cjs')))}
  rec.executor=Object.fromEntries(['run.cjs','lab.cjs','monitor.cjs','cases.cjs','window.ps1','native.cjs','server.cjs','probe.mjs'].map(f=>[f,ctx.hash(fs.readFileSync(path.join(__dirname,f)))]))
  attempts.push(rec)
  checkpoint()
  let error
  try{
   await require('./suite.cjs')(ctx,shared,rec)
   ok(!rec.transportErrors.length&&rec.portFree&&rec.boots.every(x=>x.exit===0)&&!rec.browserErrors.length)
   rec.pass=true
  }catch(e){
   error=e
   rec.failure={type:e.name,site:e.stack?.match(/[\w-]+\.cjs:\d+:\d+/g)?.slice(0,5),
    code:/^[A-Z0-9_]{4,25}$/.test(e.code)?e.code:undefined}
  }
  checkpoint()
  ctx.writeReport({run:report.run,part:attempts.length,rec},attempts.length)
  if(!error){test(name,true);i++;continue}
  await guard()
  if(rec.boots?.some(x=>x.exit!==0)||rec.portFree===false||rec.transportErrors?.length)throw error
  // Recuperação limitada só por ação explícita do operador. A nova tentativa recebe outra mesa.
  let command='next'
  if(process.argv[4]==='--review'){
   const resume=path.join(p.root,report.run+'-review-'+attempts.length)
   for(let n=0;n<180&&Date.now()<horizon;n++){
    if(!ctx.alive())throw error
    if(fs.existsSync(resume)){command=fs.readFileSync(resume,'utf8').trim();break}
    await sleep(1000)
   }
  }
  if(command==='retry'&&attempts.filter(a=>a.name===name).length<4)continue
  test(name,false);i++
 }
}
