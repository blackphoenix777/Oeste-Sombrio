const {hash,dir}=require('./pg.cjs'),fs=require('fs'),ok=require('node:assert/strict')
async function snapshot(x){
 const q=async s=>(await x.query(s)).rows
 const pub=await q("select * from pg_publication_tables order by pubname,schemaname,tablename")
 const fn=await q(`select proname,proconfig,proowner,proacl,pg_get_functiondef(oid) def from pg_proc where
 (pronamespace='public'::regnamespace and proname in ('handle_new_user','is_mestre_da_mesa','iniciar_nova_sessao_mesa','rls_auto_enable','entrar_na_mesa_por_codigo','entrar_mesa_por_codigo'))
 or proname like 'com22a_%' order by proname`)
 const acl=await q(`select proname,a.grantee::regrole::text grantee from pg_proc p cross join lateral aclexplode(p.proacl) a
 where p.pronamespace='public'::regnamespace and proname in ('handle_new_user','is_mestre_da_mesa','iniciar_nova_sessao_mesa','rls_auto_enable','entrar_na_mesa_por_codigo','entrar_mesa_por_codigo') order by 1,2`)
 const policies=await q("select * from pg_policies where schemaname='public' and tablename='fichas' order by policyname")
 const table=await q("select relacl,relrowsecurity,relreplident from pg_class where oid='public.fichas'::regclass")
 const triggers=await q("select pg_get_triggerdef(oid),tgenabled from pg_trigger where tgname like 'com22a_%' order by tgname")
 const inherited=await q("select proname,proacl from pg_proc where proname in ('operar_equipamento','plat02_disponivel') order by proname")
 return {sha:hash(JSON.stringify([pub,fn,acl,policies,table,triggers,inherited])),published:pub.filter(p=>p.pubname==='supabase_realtime').map(p=>p.tablename),functions:fn.length,acl,policies:policies.length,triggers:triggers.length}
}
async function check(x,db){
 const q=async s=>(await x.query(s)).rows
 const roles=await q(`select a.rolname role,b.rolname reach,pg_has_role(a.oid,b.oid,'USAGE') inherited,
 has_schema_privilege(b.oid,'com13_integridade','usage') private_schema,
 (select count(*)::int from pg_proc where left(proname,7)='plat02_' and pronamespace='public'::regnamespace and has_function_privilege(b.oid,oid,'execute')) api,
 (select count(*)::int from pg_proc where left(proname,6)='plat02' and pronamespace='com13_integridade'::regnamespace and has_function_privilege(b.oid,oid,'execute')) internal
 from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated','service_role') order by 1,2`)
 for(const r of roles){ok(!r.private_schema&&!r.internal);ok.equal(r.api,r.role==='authenticated'?7:0)}
 const denials=[]
 for(const role of ['anon','authenticated'])for(const sql of ['update com13_integridade.equipamentos set em_stash=false where false','delete from com13_integridade.movimentos_equipamento where false','update com13_integridade.stash_controle set habilitado=false where false','set local role postgres','set local role service_role']){
 await q('begin');await q('set local session authorization '+role)
 try{await q(sql);throw Error('unexpected '+sql)}catch(e){ok.equal(e.code,'42501',sql);denials.push([role,sql,e.code])}finally{await q('rollback')}
 }
 const advisor={enabled:!!process.env.A2_CLI}
 if(advisor.enabled){
 const pwd=fs.readFileSync(dir+'/secret','utf8')
 const a=require('child_process').spawnSync(process.env.A2_CLI,['db','advisors','--remote=postgresql://postgres:'+encodeURIComponent(pwd)+'@127.0.0.1:56492/'+db+'?sslmode=disable','--type','security','-o','json'],{cwd:__dirname,encoding:'utf8',timeout:45000,windowsHide:true,env:{...process.env,SUPABASE_TELEMETRY_DISABLED:'true'}})
 advisor.status=a.status
 advisor.summary=(a.stdout+' '+a.stderr).replaceAll(pwd,'***').replaceAll(encodeURIComponent(pwd),'***').replace(/[A-Za-z0-9_-]{34,}/g,'[omitido]').slice(0,430)
 }
 return {roles,denials,advisor}
}
module.exports={snapshot,check}
