const fs=require('fs'),ok=require('assert/strict'),{db,hash}=require('./env.cjs')
const {snap,health,migrate,checkPlan,audit,rows}=require('./stage.cjs'),{cli,save,push,folder}=require('./cli.cjs'),map=require('./map.json')
const {register}=require('./atomic.cjs'),s=require('./stress.cjs')
async function guard(x,i){
 const pre=await snap(x)
 const [up,down,expected]=i===40?["create function com13_integridade.plat02_dep02() returns int language sql as 'select 1'","drop function com13_integridade.plat02_dep02()","PLAT02_BASE_INCOMPATIVEL"]:["alter trigger plat02_saida on public.fichas rename to dep02_saida","alter trigger dep02_saida on public.fichas rename to plat02_saida","GUARDAS_NAO_CONFIRMADAS"]
 await x.query(up)
 const injected=await snap(x),a=await cli(push),failed=await snap(x)
 await x.query(down)
 const post=await snap(x)
 save('guard'+i,{i,start:a.start,ms:a.ms,exit:a.exit,expected,found:a.err.includes(expected),pre:pre.summary,injected:injected.summary,failed:failed.summary,post:post.summary})
 ok(a.exit&&a.err.includes(expected),a.err.slice(-500));ok.deepEqual(failed,injected);ok.deepEqual(pre,post)
}
const cache=async()=>{const r=await fetch('http://127.0.0.1:56383/rpc/plat02_ler_stash',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_mesa:'00000000-0000-4000-8000-000000000014',p_ficha:null})});return [r.status,(await r.json()).code]}
;(async()=>{
 const x=await db(),run=process.argv[2],fault=run==='fault',first=Number(process.argv[3]||40)
 ok(fault||run==='clean')
 try{
 ok.equal((await snap(x)).history.length,first-1)
 if(first===40){
 for(const r of map.slice(39))fs.copyFileSync('hold/'+r.name,folder+'/'+r.name)
 await checkPlan(39,6,run+'all')
 for(const r of map.slice(39))fs.renameSync(folder+'/'+r.name,'hold/'+r.name)
 if(fault)await s.load(x)
 }
 for(let i=first;i<=45;i++){
 const r=map[i-1]
 if(!fs.existsSync(folder+'/'+r.name))fs.renameSync('hold/'+r.name,folder+'/'+r.name)
 await checkPlan(i-1,1,run+i)
 console.log('plan',i)
 if(fault){
 await guard(x,i)
 await register(x,i)
 if(i===40){await s.lock(x);await s.lossBefore(x)}
 }
 const old=await db()
 await old.query('begin isolation level repeatable read read only')
 const n=async c=>Number((await rows(c,'select count(*) n from supabase_migrations.schema_migrations'))[0].n)
 ok.equal(await n(old),i-1)
 const beforeCache=await cache()
 if(fault)await s.timer(true)
 if(fault&&i===42)await s.lossAfter(x,i)
 else await migrate(x,i,run)
 if(fault){await s.timer(false);fs.renameSync('indexes.json','index'+i+'.json')}
 const stale=await n(old);await old.query('rollback');await old.end()
 const afterCache=await cache()
 await x.query("notify pgrst,'reload schema'")
 await new Promise(r=>setTimeout(r,800))
 const reloaded=await cache()
 const state=await snap(x)
 save('break'+run+i,{beforeCache,afterCache,reloaded,stale,current:state.history.length,after:state.summary,resources:s.resources()})
 ok.equal(stale,i-1);ok.equal(state.history.length,i)
 ok(Object.values(state.summary.adh).every(v=>v===0))
 if(i===40)ok.equal(state.summary.catalog,require('./orig40.json').post.catalog)
 if(!fault){
 const ref=require('./breakfault'+i+'.json').after
 ok.equal(state.summary.catalog,ref.catalog);ok.equal(state.summary.history,ref.history)
 }
 }
 await checkPlan(45,0,run+'end');audit(45)
 }finally{await x.end()}
})().catch(e=>{console.error(e.code,e.message.slice(0,520),e.stack.split('\n').filter(l=>l.includes('.cjs')).slice(-5));process.exit(1)})
