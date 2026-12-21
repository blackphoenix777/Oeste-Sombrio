// Fotografia adaptada de DEP-02/stage.cjs. Inclui Auth sintético e permissões da restauração.
const {hash}=require('./base.cjs')
const H=o=>hash(JSON.stringify(o)),all={},rows=async(x,s)=>(await x.query(s)).rows
const ns="('public','com13_integridade','storage','xerife_6b','com14','auth','supabase_migrations')"
const queries={
 fn:`select p.oid::regprocedure::text k,pg_get_functiondef(p.oid),p.proacl,p.proowner::regrole from pg_proc p where pronamespace::regnamespace::text in ${ns} and prokind in ('f','p')`,
 rel:`select oid::regclass::text k,relkind,(select jsonb_agg(jsonb_build_array(g.grantee,g.grantor,g.privilege_type,g.is_grantable) order by g.grantee,g.grantor,g.privilege_type,g.is_grantable) from aclexplode(coalesce(relacl,acldefault(case when relkind='S' then 's'::"char" else 'r'::"char" end,relowner))) g) as grants,relrowsecurity,relforcerowsecurity,relowner::regrole,relreplident from pg_class where relnamespace::regnamespace::text in ${ns}`,
 col:`select attrelid::regclass::text||'.'||attname k,format_type(atttypid,atttypmod),attnotnull,attacl,attidentity,attgenerated,pg_get_expr(adbin,adrelid) from pg_attribute a left join pg_attrdef on attrelid=adrelid and attnum=adnum where attnum>0 and not attisdropped and attrelid in (select oid from pg_class where relnamespace::regnamespace::text in ${ns})`,
 ck:`select conrelid::regclass::text||'.'||conname k,pg_get_constraintdef(oid),convalidated from pg_constraint where connamespace::regnamespace::text in ${ns}`,
 trg:`select tgrelid::regclass::text||'.'||tgname k,tgenabled,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal`,
 idx:`select schemaname||'.'||indexname k,indexdef from pg_indexes where schemaname in ${ns}`,
 rls:`select schemaname||'.'||tablename||'.'||policyname k,* from pg_policies where schemaname in ${ns}`,
 pub:`select pubname||'.'||schemaname||'.'||tablename k,* from pg_publication_tables`,
 acl:`select nspname k,(select jsonb_agg(jsonb_build_array(g.grantee,g.grantor,g.privilege_type,g.is_grantable) order by g.grantee,g.grantor,g.privilege_type,g.is_grantable) from aclexplode(coalesce(nspacl,acldefault('n',nspowner))) g) as grants,nspowner::regrole from pg_namespace where nspname in ${ns}`,
 evt:"select evtname k,evtfoid::regprocedure,evttags,evtenabled from pg_event_trigger"
}
const snap=async x=>{
 await x.query('begin isolation level repeatable read read only;set local search_path=pg_catalog')
 try{
 const cat={},counts={},details={}
 for(const [key,s] of Object.entries(queries)){
 const arr=await rows(x,s+' order by 1')
 counts[key]=arr.length
 for(const {k,...v} of arr){
  cat[key+':'+k]=H(v)
  if(['rel','ck','acl','trg'].includes(key))details[key+':'+k]=v
 }
 }
 const acl=H(await rows(x,`select k,owner,rights from (
 select 'table:'||c.oid::regclass::text k,relowner::regrole::text owner,(select jsonb_agg(jsonb_build_array(g.grantee,g.grantor,g.privilege_type,g.is_grantable) order by g.grantee,g.grantor,g.privilege_type,g.is_grantable) from aclexplode(coalesce(relacl,acldefault(case when relkind='S' then 's'::"char" else 'r'::"char" end,relowner))) g)::text rights from pg_class c where relnamespace::regnamespace::text in ${ns}
 union all select 'function:'||p.oid::regprocedure::text,proowner::regrole::text,proacl::text from pg_proc p where pronamespace::regnamespace::text in ${ns}
 union all select 'schema:'||nspname,nspowner::regrole::text,(select jsonb_agg(jsonb_build_array(g.grantee,g.grantor,g.privilege_type,g.is_grantable) order by g.grantee,g.grantor,g.privilege_type,g.is_grantable) from aclexplode(coalesce(nspacl,acldefault('n',nspowner))) g)::text from pg_namespace where nspname in ${ns}
 union all select 'column:'||attrelid::regclass::text||'.'||attname,null,attacl::text from pg_attribute where attnum>0 and not attisdropped and attacl is not null and attrelid in (select oid from pg_class where relnamespace::regnamespace::text in ${ns})
 ) v order by k`))
 const h=(await rows(x,"select to_regclass('supabase_migrations.schema_migrations') t"))[0].t
 const history=h?(await rows(x,"select version,name,statements from supabase_migrations.schema_migrations order by version")).map(({version,name,statements})=>({version,name,n:statements.length,sha:H(statements)})):[]
 const tables=await rows(x,"select oid::regclass::text k,relname from pg_class where relnamespace::regnamespace::text in ('public','com13_integridade','storage','xerife_6b','com14','auth') and relkind='r' order by 1")
 const data={},adh={}
 for(const {k,relname} of tables){
 const [{n,d}]=await rows(x,"select count(*)::int n,encode(sha256(convert_to(coalesce(string_agg(v,chr(10) order by v),''),'UTF8')),'hex') d from (select to_jsonb(t)::text v from "+k+" t) z")
 data[k]=[n,d];if(['stash_controle','mesas_6b_ativo','mesas_com18'].includes(relname))adh[relname]=n
 }
 return {cat,details,history,data,summary:{acl,catalog:H(cat),counts,history:H(history),n:history.length,data:H(data),adh}}
 }finally{await x.query('rollback')}
}
module.exports={snap,H}
