'use strict'
// Uma instrução. Identificadores de tabelas validados e delimitados pelo chamador.
const ns="('public','auth','storage','com13_integridade','com14','xerife_6b','supabase_migrations')"
const settings="cfg as materialized (select set_config('lock_timeout','2s',true) l,set_config('statement_timeout','22s',true) s,set_config('search_path','pg_catalog',true) p,set_config('TimeZone','UTC',true) z)"
const base=`with ${settings}, n as materialized (select oid,nspname, nspowner,nspacl from pg_namespace, cfg where nspname in ${ns} and l='2s'),
r as materialized (select c.*,nspname||'.'||relname as fullname from pg_class c join n on n.oid=c.relnamespace where relkind in ('r','S','v')),
f as materialized (select p.*,nspname||'.'||proname as fullname from pg_proc p join n on n.oid=p.pronamespace where prokind in ('f','p') and not exists(select from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e'))`
const groups={
 namespaces:'select nspname name,nspowner::regrole::text owner,nspacl from n',
 ext:'select extname name,extnamespace::regnamespace::text ns,extowner::regrole::text owner,extversion vers from pg_extension',
 roles:'select rolname name,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb,rolreplication,rolinherit,rolcanlogin,rolconfig from pg_roles',
 members:'select roleid::regrole::text granted,member::regrole::text member,admin_option,inherit_option,set_option,grantor::regrole::text grantor from pg_auth_members',
 types:"select nspname||'.'||typname name,typowner::regrole::text owner,(select json_agg(enumlabel order by enumsortorder) from pg_enum where enumtypid=t.oid) labels from pg_type t join n on n.oid=t.typnamespace where typtype='e'",
 seq:'select * from pg_sequences where schemaname in '+ns,
 seqstate:'select last_value,is_called from auth.refresh_tokens_id_seq',
 seqowned:"select a.fullname seq,b.fullname tab,attname col from pg_depend d join r a on a.oid=d.objid join r b on b.oid=d.refobjid join pg_attribute on attrelid=b.oid and attnum=d.refobjsubid where a.relkind='S' and d.classid='pg_class'::regclass and d.refclassid=d.classid and d.deptype in ('a','i')",
 relations:"select fullname name,relkind,relowner::regrole::text owner,relrowsecurity rls,relforcerowsecurity force,relreplident repl,reloptions,relacl,case when relkind='v' then pg_get_viewdef(oid) end def from r",
 columns:"select fullname tab,attname name,attnum pos,format_type(atttypid,atttypmod) typ,case when attcollation<>0 and attcollation<>typcollation then attcollation::regcollation::text end coll,attgenerated generated,attidentity ident,attnotnull nn,attacl,pg_get_expr(adbin,adrelid) expr from r join pg_attribute on attrelid=r.oid join pg_type on pg_type.oid=atttypid left join pg_attrdef on adrelid=attrelid and adnum=attnum where attnum>0 and not attisdropped",
 fn:'select fullname name,pg_get_function_identity_arguments(oid) args,pg_get_functiondef(oid) ddl,proowner::regrole::text owner,prokind,proacl,prosecdef,proconfig,encode(sha256(convert_to(prosrc,\'UTF8\')),\'hex\') body from f',
 cons:'select fullname tab,conname name,contype,convalidated,pg_get_constraintdef(c.oid) ddl from r join pg_constraint c on conrelid=r.oid',
 idx:"select fullname tab,i.relname name,pg_get_indexdef(indexrelid) ddl,indisreplident,exists(select from pg_constraint where conindid=indexrelid and contype in ('p','u','x')) attached from pg_index join r on indrelid=r.oid join pg_class i on i.oid=indexrelid",
 trg:"select fullname tab,tgname name,tgenabled enabled,pg_get_triggerdef(t.oid) ddl from r join pg_trigger t on tgrelid=r.oid where not tgisinternal",
 pol:"select schemaname||'.'||tablename tab,policyname name,permissive,cmd,roles,qual,with_check from pg_policies where schemaname in "+ns,
 pub:'select pubname name,pubowner::regrole::text owner,puballtables,pubinsert,pubupdate,pubdelete,pubtruncate,pubviaroot from pg_publication',
 pubtables:'select * from pg_publication_tables',
 acl:`select k,obj,owner,case when grantee=0 then 'PUBLIC' else grantee::regrole::text end grantee,grantor::regrole::text grantor,privilege_type priv,is_grantable opt from (
 select case when relkind='S' then 'SEQUENCE' else 'TABLE' end k,fullname obj,relowner::regrole::text owner,coalesce(relacl,acldefault(case when relkind='S' then 's'::"char" else 'r'::"char" end,relowner)) rights from r
 union all select 'FUNCTION',fullname||'('||oidvectortypes(proargtypes)||')',proowner::regrole::text,coalesce(proacl,acldefault('f',proowner)) from f
 union all select 'SCHEMA',nspname,nspowner::regrole::text,coalesce(nspacl,acldefault('n',nspowner)) from n
 ) a cross join lateral aclexplode(rights)`,
 defaults:'select defaclrole::regrole::text owner,ns.nspname ns,defaclobjtype typ,defaclacl from pg_default_acl left join pg_namespace ns on ns.oid=defaclnamespace',
 event:"select evtname name,evtevent event,evttags tags,evtenabled enabled, e.evtowner::regrole::text owner,nspname||'.'||proname||'()' fn,pg_get_functiondef(p.oid) ddl from pg_event_trigger e join pg_proc p on p.oid=evtfoid join pg_namespace x on x.oid=pronamespace",
 links:"select a.fullname tab,b.fullname target,conname name from pg_constraint c join r a on a.oid=conrelid join r b on b.oid=confrelid",
}
const catalog="jsonb_build_object("+Object.entries(groups).map(([k,s])=>"'"+k+"',coalesce((select jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text collate \"C\") from ("+s+") x),'[]'::jsonb)").join(',')+")"
const meta=`jsonb_build_object('ref','jxxhdqoyblykqiiyptsp','ro',current_setting('transaction_read_only'),'pg',current_setting('server_version'),'tls',(select ssl from pg_stat_ssl where pid=pg_backend_pid()),'primary',not pg_is_in_recovery(),'utc',statement_timestamp(),'admin',current_user='postgres','locks',cfg.l,'wait',cfg.s,'history',(select encode(sha256(convert_to(jsonb_agg(jsonb_build_array(version,name,statements) order by version)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations))`
module.exports={base,catalog,meta,groups}
