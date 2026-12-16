const fs=require('fs'),{db,tag,hash}=require('./env.cjs'),ok=require('node:assert/strict')
ok.equal(tag,'plat02db1-74d9a1')
const phase=process.argv[2]
ok(['39','45','final'].includes(phase))
;(async()=>{
const x=await db('supabase_admin')
try{
await x.query("begin isolation level repeatable read read only;set local search_path=pg_catalog")
const q=async s=>(await x.query(s)).rows
const ns="('public','com13_integridade','xerife_6b','com14','storage','auth','realtime','db1','db1api')"
const actors="('anon','authenticated','service_role','authenticator','supabase_auth_admin','supabase_storage_admin','postgres','supabase_admin','db1_exec')"
const d={}
d.roles=await q("select rolname,rolcanlogin,rolsuper,rolbypassrls,array(select b.rolname from pg_roles b where pg_has_role(r.oid,b.oid,'SET') order by 1) reachable from pg_roles r order by 1")
d.schemas=await q("select nspname,nspacl::text,array(select rolname from pg_roles where rolname in "+actors+" and has_schema_privilege(oid,n.oid,'USAGE') order by 1) uso from pg_namespace n where nspname in "+ns)
d.fn=await q(`select p.oid::regprocedure::text id,p.proname n,p.proowner::regrole::text dono,prosecdef def,provolatile vol,
 coalesce(proacl,acldefault('f',proowner))::text acl,prosrc body,
 array(select rolname from pg_roles where rolname in ${actors} and has_function_privilege(oid,p.oid,'execute') and has_schema_privilege(oid,p.pronamespace,'USAGE') order by 1) efetivo
 from pg_proc p where pronamespace::regnamespace::text in ${ns} and prokind in ('f','p') order by 1`)
d.rel=await q(`select c.oid::regclass::text id,relkind,relrowsecurity rls,relforcerowsecurity force,relowner::regrole::text dono,
 coalesce(relacl,acldefault('r',relowner))::text acl,pg_relation_is_updatable(c.oid,true) mask,
 array(select a.attname||'='||a.attacl::text from pg_attribute a where a.attrelid=c.oid and a.attacl is not null) cols,
 array(select r.rolname||'='||string_agg(k,',' order by k) from pg_roles r cross join unnest(array['INSERT','UPDATE','DELETE','TRUNCATE','SELECT']) k
 where rolname in ${actors} and has_schema_privilege(r.oid,c.relnamespace,'usage') and
 (has_table_privilege(r.oid,c.oid,k) or case when k in ('INSERT','UPDATE','SELECT') then has_any_column_privilege(r.oid,c.oid,k) else false end)
 group by r.rolname order by 1) efetivo
 from pg_class c where relnamespace::regnamespace::text in ${ns} and relkind in ('r','p','v','m','f') order by 1`)
d.tr=await q("select tgrelid::regclass::text rel,tgname n,tgfoid::regprocedure::text f,pg_get_triggerdef(oid) body,tgenabled from pg_trigger where not tgisinternal order by 1,2")
d.rls=await q("select schemaname||'.'||tablename rel,policyname n,cmd,roles::text,qual,with_check from pg_policies order by 1,2")
d.fk=await q("select confrelid::regclass::text rel,conname n,conrelid::regclass::text ref,pg_get_constraintdef(oid) body from pg_constraint where contype='f' and connamespace::regnamespace::text in "+ns+" order by 1,2")
d.pub=await q("select pubname,schemaname,tablename,attnames::text,rowfilter from pg_publication_tables order by 1,2,3")
d.evt=await q('select evtname n,evtfoid::regprocedure::text f,evtenabled from pg_event_trigger')
d.defaults=await q("select defaclrole::regrole::text r,defaclnamespace::regnamespace::text n,defaclobjtype k,defaclacl::text acl from pg_default_acl")
d.sequences=await q("select oid::regclass::text id,coalesce(relacl,acldefault('S',relowner))::text acl from pg_class where relkind='S' and relnamespace::regnamespace::text in "+ns)
d.units=await q('select version from supabase_migrations.schema_migrations order by 1')
ok.equal(d.units.length,phase==='39'?39:45)
ok.equal(d.pub.filter(t=>t.pubname==='supabase_realtime').length,9)
ok(!d.pub.some(t=>t.tablename==='fichas'))
fs.writeFileSync('raw'+phase+'.json',JSON.stringify(d))
console.log(phase,hash(JSON.stringify(d)),Object.fromEntries(Object.entries(d).map(([k,r])=>[k,r.length])))
}finally{await x.end()}
})().catch(e=>{console.log(e.code,e.message.slice(0,120));process.exitCode=1})
