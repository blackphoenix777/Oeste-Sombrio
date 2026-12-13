-- COM-22A | proposta para PostgreSQL 17. FORA de supabase/migrations.
-- Não executar em lote. Separar diagnóstico, A, F e B. Usar conexão exclusiva,
-- ON_ERROR_STOP e uma autorização externa por fase (ver 03 e 04).
-- Os marcadores de sessão evitam execução acidental. Não concedem privilégios.
-- D. Diagnóstico para o laboratório futuro. Repetir após cada fase.
begin read only;
set local search_path = pg_catalog;
select r.rolname,r.rolsuper,r.rolbypassrls,r.rolinherit,r.rolcreaterole,
       v.privilegio,has_table_privilege(r.oid,'public.fichas',v.privilegio) efetivo
from pg_roles r cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE',
 'REFERENCES','TRIGGER','MAINTAIN']) v(privilegio)
where r.rolname in ('anon','authenticated','service_role','postgres','authenticator',
 'supabase_auth_admin','supabase_admin','supabase_realtime_admin')
order by 1,6;
select a.rolname origem,b.rolname destino,pg_has_role(a.oid,b.oid,'USAGE') herdado,
 pg_has_role(a.oid,b.oid,'SET') pode_assumir
from pg_roles a join pg_roles b on pg_has_role(a.oid,b.oid,'MEMBER')
where a.rolname in ('anon','authenticated','service_role') and a.oid<>b.oid;
select c.oid::regclass,pg_get_userbyid(c.relowner),c.relrowsecurity,c.relforcerowsecurity,
 c.relreplident,x.* from pg_class c
cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) x
where c.oid in ('public.fichas'::regclass,'public.mesa_combate_sinais'::regclass);
select a.attname,x.* from pg_attribute a cross join lateral aclexplode(a.attacl) x
where a.attrelid='public.fichas'::regclass and not a.attisdropped;
select pg_get_userbyid(defaclrole),defaclnamespace::regnamespace,defaclobjtype,defaclacl
from pg_default_acl where defaclnamespace in (0,'public'::regnamespace,'com13_integridade'::regnamespace);
select * from pg_policies where schemaname='public'
 and tablename in ('fichas','mesas','membros_mesa','mesa_combate_sinais');
select conrelid::regclass,conname,pg_get_constraintdef(oid) from pg_constraint
where 'public.fichas'::regclass in (conrelid,confrelid);
select tgrelid::regclass,tgenabled,pg_get_triggerdef(oid) from pg_trigger
where not tgisinternal and (tgrelid in ('public.fichas'::regclass,'public.mesas'::regclass,
 'public.membros_mesa'::regclass,'public.mesa_combate_sinais'::regclass)
 or tgfoid='public.handle_new_user()'::regprocedure);
select p.oid::regprocedure,pg_get_userbyid(proowner),prosecdef,proconfig,proacl,
 has_function_privilege('anon',p.oid,'EXECUTE') anon,
 has_function_privilege('authenticated',p.oid,'EXECUTE') autenticado,
 encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') sha_definicao
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('public','xerife_6b','com13_integridade','com14') and prokind in ('f','p');
select p.oid::regprocedure,pg_describe_object(d.classid,d.objid,d.objsubid)
from pg_proc p join pg_depend d on d.refclassid='pg_proc'::regclass and d.refobjid=p.oid
where p.pronamespace='public'::regnamespace and p.proname in
 ('is_mestre_da_mesa','iniciar_nova_sessao_mesa','handle_new_user','rls_auto_enable',
  'entrar_mesa_por_codigo','entrar_na_mesa_por_codigo');
select pubname,puballtables,pubinsert,pubupdate,pubdelete,pubtruncate,pubviaroot
from pg_publication;
select * from pg_publication_tables where pubname='supabase_realtime'
 or (schemaname='public' and tablename='fichas');

-- Extensão de D. Sem conteúdo de fichas, sessões, credenciais ou SQL do histórico.
select current_database(), current_user, current_setting('server_version_num'), current_setting('transaction_read_only');
select n.nspname,pg_get_userbyid(n.nspowner),n.nspacl,
 has_schema_privilege('anon',n.oid,'CREATE') as anon_create,
 has_schema_privilege('authenticated',n.oid,'CREATE') as authenticated_create
from pg_namespace n where n.nspname in ('public','com13_integridade','xerife_6b','com14','private');
select c.oid::regclass, c.relkind,c.relacl,pg_get_userbyid(c.relowner),c.relrowsecurity,c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('com13_integridade','xerife_6b','com14','private');
select d.deptype,pg_describe_object(d.classid,d.objid,d.objsubid),
 pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid)
from pg_depend d where d.refclassid='pg_class'::regclass and d.refobjid in
 ('public.fichas'::regclass,'public.mesa_combate_sinais'::regclass);
select evtname,evtevent,evtenabled,evtfoid::regprocedure from pg_event_trigger;
select pubname,schemaname,tablename,attnames,rowfilter from pg_publication_tables
 where schemaname='public' order by 1,3;
-- Se o histórico estiver inacessível, interromper D. Comparar com o mapa do relatório 07.
select version from supabase_migrations.schema_migrations order by version;
commit;
