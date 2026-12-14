const {db,file,cand,hash,verify}=require('./env.cjs'),fs=require('fs'),ok=require('assert/strict')
;(async()=>{
verify('db')
const x=await db(),q=async s=>(await x.query(s)).rows,log=[]
const snap=async()=>hash(JSON.stringify(await q("select p.oid,prosrc,proacl,proconfig,prosecdef from pg_proc p where pronamespace in ('public'::regnamespace,'com13_integridade'::regnamespace) order by p.oid"))+JSON.stringify(await q("select tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger order by oid"))+JSON.stringify(await q("select indexname,indexdef from pg_indexes order by schemaname,indexname")))
try{
 for(const name of process.argv.slice(2)){
 if(!['A2-inventario-pessoal','B-integracao','B2-continuidade-funcional','C-correcoes-integradas'].includes(name))throw Error('candidate')
 let s=file(cand.replace('A-stash-coletivo',name)),before=await snap()
 console.log(name,hash(s))
 try{await x.query(s.replace(/commit;\s*$/i,()=>"do $$begin raise exception 'fim controlado';end$$;commit;"));throw Error('missing abort')}catch(e){await q('rollback');ok.equal(await snap(),before);if(e.message!=='fim controlado')throw e}
 await x.query(s)
 log.push({name,sha:hash(s),before,after:await snap(),rollback:true})
 console.log(name,'rollback+commit OK')
 }
 await q("select com13_integridade.plat02_precondicoes()")
 let a=await q("select proname,prosecdef,proconfig,has_function_privilege('authenticated',oid,'execute') as auth,has_function_privilege('anon',oid,'execute') as anon from pg_proc where proname like 'plat02%' order by proname")
 ok(a.every(f=>!f.anon && (!f.proname.startsWith('plat02b_')||!f.auth)))
 const b=await q("select (select count(*) from com13_integridade.stash_controle) as stash,(select count(*) from pg_publication_tables where pubname='supabase_realtime') pubs,(select count(*) from pg_policies where tablename='fichas') rls,(select count(*) from pg_trigger where tgname like 'com22a%') trig")
 console.log(b,a.length)
 await q("notify pgrst,'reload schema'")
 fs.writeFileSync('struct'+process.argv[2]+'.json',JSON.stringify({log,a,b}))
}catch(e){await q('rollback');console.log(e.code,e.message,e.position,e.where?.slice(0,470),e.internalQuery?.slice(0,350));process.exitCode=1}finally{await x.end()}
})()
