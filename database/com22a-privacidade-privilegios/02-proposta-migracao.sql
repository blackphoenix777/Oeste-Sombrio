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
commit;

-- A. Conservar o canal legado. Privilégios da tabela e sinais atômicos.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $guard$
begin
 if current_setting('com22a.fase',true) is distinct from 'A-revisada'
    or current_user<>'postgres' or current_setting('server_version_num')::int/10000<>17
 then raise exception 'A exige revisão de D, funções, RLS, dependências e aprovação específica'; end if;
 if not exists (select from pg_class where oid='public.fichas'::regclass and relrowsecurity
   and relkind='r' and relowner='postgres'::regrole)
 or (select count(*) from pg_policy where polrelid='public.fichas'::regclass)<>4
 or not exists(select from pg_trigger where tgrelid='public.fichas'::regclass
   and tgfoid='com13_integridade.proteger_ficha()'::regprocedure and tgenabled in ('O','A'))
 or exists(select from pg_attribute where attrelid='public.fichas'::regclass and attacl is not null)
 or exists(select from pg_roles where rolname in ('anon','authenticated') and
   (rolsuper or rolbypassrls or rolcreaterole or has_schema_privilege(oid,'com13_integridade','USAGE')
    or has_schema_privilege(oid,'public','CREATE')))
 or not exists(select from pg_class where oid='public.mesa_combate_sinais'::regclass and relrowsecurity)
 or not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public'
   and tablename='mesa_combate_sinais' and rowfilter is null and cardinality(attnames)=2
   and 'mesa_id'=any(attnames) and 'revisao'=any(attnames))
 then raise exception 'Catálogo ou isolamento divergente. Revisar antes de prosseguir'; end if;
end $guard$;

revoke all privileges on table public.fichas from public,anon,authenticated restrict;
grant select,insert,update,delete on table public.fichas to authenticated;

-- COM-13 já rejeita troca de id/titular. Validar o titular de um NOVO vínculo,
-- inclusive no INSERT, sem impedir o SET NULL da exclusão da mesa.
create function com13_integridade.com22a_identidade() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
 if tg_op='UPDATE' then
   if new.mesa_id is not distinct from old.mesa_id then return null; end if;
 end if;
 if new.mesa_id is not null then
   -- A ficha já pode estar bloqueada. Nunca esperar em ordem inversa a mesa → ficha.
   perform 1 from public.mesas where id=new.mesa_id and mestre_id=new.usuario_id for share nowait;
   if not found then
     perform 1 from public.membros_mesa where mesa_id=new.mesa_id and usuario_id=new.usuario_id for share nowait;
     if not found then raise exception 'Vínculo não autorizado' using errcode='42501'; end if;
   end if;
 end if;
 return null;
end $fn$;
revoke all on function com13_integridade.com22a_identidade() from public,anon,authenticated,service_role;
create trigger com22a_identidade after insert or update on public.fichas
 for each row execute function com13_integridade.com22a_identidade();

-- Uma marca privada por sala, sob o lock da própria revisão. O xid8 identifica
-- a transação principal mesmo depois de RELEASE SAVEPOINT. Não expor o XID.
create table com13_integridade.com22a_ultima_revisao (
 mesa_id uuid primary key references public.mesa_combate_sinais(mesa_id) on delete cascade,
 transacao xid8 not null
);
alter table com13_integridade.com22a_ultima_revisao enable row level security;
revoke all on com13_integridade.com22a_ultima_revisao from public,anon,authenticated,service_role;
create function com13_integridade.com22a_agrupar() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
 insert into com13_integridade.com22a_ultima_revisao as u(mesa_id,transacao)
 values(new.mesa_id,pg_catalog.pg_current_xact_id())
 on conflict(mesa_id) do update set transacao=excluded.transacao
 where u.transacao<>excluded.transacao;
 if not found then return null; end if;
 return new;
end $fn$;
revoke all on function com13_integridade.com22a_agrupar() from public,anon,authenticated,service_role;
-- INSERT só registra depois de efetivado, incluindo quando há ON CONFLICT.
-- Os produtores existentes incrementam uma unidade e não usam RETURNING.
create trigger com22a_primeira_revisao after insert on public.mesa_combate_sinais
 for each row execute function com13_integridade.com22a_agrupar();
create trigger com22a_agrupar_revisao before update of revisao on public.mesa_combate_sinais
 for each row when (new.mesa_id=old.mesa_id and new.revisao=old.revisao+1)
 execute function com13_integridade.com22a_agrupar();

-- Adiar até as demais operações terem emitido seus próprios sinais. Nunca incluir
-- id da ficha, autor, tipo de ação, dados ou conteúdo de OLD/NEW na publicação.
create function com13_integridade.com22a_sinal() returns trigger
language plpgsql security definer set search_path='' as $fn$
declare anterior uuid; destino uuid; sala uuid;
begin
 if tg_table_name='mesas' then
   anterior:=old.id; destino:=new.id;
 else
   if tg_op<>'INSERT' then anterior:=old.mesa_id; end if;
   if tg_op<>'DELETE' then destino:=new.mesa_id; end if;
 end if;
 -- Ficha avulsa com vínculo legado reconhecido pela COM-16. Não deduzir
 -- vínculo pelo JSON da ficha nem por token ambíguo ou de terceiro.
 if tg_table_name='fichas' then
   if tg_op<>'INSERT' and anterior is null then
     select t.mesa_id into anterior from public.mesa_tokens t
       where t.owner_type='player' and t.owner_ref=old.id and t.owner_user_id=old.usuario_id
       and com13_integridade.vinculo_6b(old::public.fichas,t.mesa_id,old.usuario_id) limit 1;
   end if;
   if tg_op<>'DELETE' and destino is null then
     select t.mesa_id into destino from public.mesa_tokens t
       where t.owner_type='player' and t.owner_ref=new.id and t.owner_user_id=new.usuario_id
       and com13_integridade.vinculo_6b(new::public.fichas,t.mesa_id,new.usuario_id) limit 1;
   end if;
 end if;
 -- Ignorar mesa já excluída e NULL. Ordem estável para mudanças A ↔ B.
 for sala in select m.id from public.mesas m where m.id in (anterior,destino)
             order by m.id for key share nowait
 loop
   if exists(select from com13_integridade.com22a_ultima_revisao u where u.mesa_id=sala
             and u.transacao=pg_catalog.pg_current_xact_id()) then continue; end if;
   perform from public.mesa_combate_sinais where mesa_id=sala for no key update nowait;
   insert into public.mesa_combate_sinais as s (mesa_id) values(sala)
     on conflict(mesa_id) do update set revisao=s.revisao+1;
 end loop;
 return null;
end $fn$;
revoke all on function com13_integridade.com22a_sinal() from public,anon,authenticated,service_role;
create constraint trigger com22a_ficha_vinculo after insert or delete on public.fichas
 deferrable initially deferred for each row execute function com13_integridade.com22a_sinal();
create constraint trigger com22a_ficha_edicao after update on public.fichas
 deferrable initially deferred for each row when (old.* is distinct from new.*)
 execute function com13_integridade.com22a_sinal();
create constraint trigger com22a_membro after insert or delete on public.membros_mesa
 deferrable initially deferred for each row execute function com13_integridade.com22a_sinal();
create constraint trigger com22a_membro_edicao after update on public.membros_mesa
 deferrable initially deferred for each row when
 ((old.mesa_id,old.usuario_id,old.cargo) is distinct from (new.mesa_id,new.usuario_id,new.cargo))
 execute function com13_integridade.com22a_sinal();
create constraint trigger com22a_xerife after update of mestre_id on public.mesas
 deferrable initially deferred for each row when (old.mestre_id is distinct from new.mestre_id)
 execute function com13_integridade.com22a_sinal();

do $check$
declare r record; priv text;
begin
 for r in select a.rolname origem,b.oid papel,b.rolsuper,b.rolbypassrls from pg_roles a join pg_roles b
   on (a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')) where a.rolname in ('anon','authenticated')
 loop
   foreach priv in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']
   loop
     if r.rolsuper or r.rolbypassrls or
        ((r.origem='anon' or priv not in ('SELECT','INSERT','UPDATE','DELETE'))
          and has_table_privilege(r.papel,'public.fichas',priv))
        or has_table_privilege(r.papel,'public.fichas',priv||' WITH GRANT OPTION')
     then raise exception 'Privilégio residual ou herdado % %',r.origem,priv; end if;
   end loop;
   if has_function_privilege(r.papel,'com13_integridade.com22a_identidade()','EXECUTE')
      or has_function_privilege(r.papel,'com13_integridade.com22a_agrupar()','EXECUTE')
      or has_table_privilege(r.papel,'com13_integridade.com22a_ultima_revisao',
         'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
      or has_function_privilege(r.papel,'com13_integridade.com22a_sinal()','EXECUTE')
   then raise exception 'Execução inesperada de gatilho privado'; end if;
 end loop;
end $check$;
commit;

-- F. Independente de B. Somente depois de revisar as definições originais,
-- inclusive SQL dinâmico, privilégios de criação e dependências externas (03).
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $guard$
declare f record;
begin
 if current_setting('com22a.fase',true) is distinct from 'F-corpos-e-consumidores-revisados'
    or current_user<>'postgres' then raise exception 'F exige revisão específica'; end if;
 for f in select * from (values
 ('public.handle_new_user()', '8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b'),
 ('public.rls_auto_enable()', 'b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4'),
 ('public.is_mestre_da_mesa(uuid)', '5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f'),
 ('public.iniciar_nova_sessao_mesa(uuid)', '434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf'),
 ('public.entrar_mesa_por_codigo(text)', '5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d'),
 ('public.entrar_na_mesa_por_codigo(text)', '91045d0729bfd3e2406778ba75cf7bf9ee23b7fc046d00362993a5d1ec1ac37b')
 ) as contratos(assinatura,digest)
 loop
   if not exists(select from pg_proc p where p.oid=f.assinatura::regprocedure
      and p.prosecdef and p.proowner='postgres'::regrole
      and encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=f.digest
      and not exists(select from pg_proc q where q.pronamespace=p.pronamespace
          and q.proname=p.proname and q.oid<>p.oid))
   then raise exception 'Contrato divergente ou sobrecarga inesperada em %',f.assinatura; end if;
 end loop;
 if not exists(select from pg_trigger where tgrelid='auth.users'::regclass
   and tgfoid='public.handle_new_user()'::regprocedure and tgenabled in ('O','A') and (tgtype & 4)=4)
 or exists(select from pg_trigger where tgfoid='public.handle_new_user()'::regprocedure
   and tgrelid<>'auth.users'::regclass)
 or exists(select from pg_roles where rolname in ('anon','authenticated','authenticator','service_role')
   and has_schema_privilege(oid,'public','CREATE'))
 or exists(select from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname='public' and a.privilege_type='CREATE' and a.grantee not in
   ('pg_database_owner'::regrole,'postgres'::regrole))
 then raise exception 'Cadastro ou confiança do esquema divergente'; end if;
end $guard$;

-- Manter OID, assinatura, corpo, proprietário e vínculo dos gatilhos. Usar public
-- somente se a revisão confirmou referências legadas e namespace confiável.
alter function public.handle_new_user() set search_path=pg_catalog,public,pg_temp;
alter function public.iniciar_nova_sessao_mesa(uuid) set search_path=pg_catalog,public,pg_temp;
revoke execute on function public.handle_new_user(),public.rls_auto_enable(),
 public.entrar_mesa_por_codigo(text) from public,anon,authenticated restrict;
revoke execute on function public.is_mestre_da_mesa(uuid),
 public.iniciar_nova_sessao_mesa(uuid) from public,anon restrict;
-- Conservar os grants autenticados existentes. A função com "na" é outro contrato.
do $check$
declare f regprocedure; permitido boolean;
begin
 foreach f in array array['public.handle_new_user()'::regprocedure,'public.rls_auto_enable()'::regprocedure,
  'public.entrar_mesa_por_codigo(text)'::regprocedure,'public.is_mestre_da_mesa(uuid)'::regprocedure,
  'public.iniciar_nova_sessao_mesa(uuid)'::regprocedure,'public.entrar_na_mesa_por_codigo(text)'::regprocedure]
 loop
   permitido:=f in ('public.is_mestre_da_mesa(uuid)'::regprocedure,
     'public.iniciar_nova_sessao_mesa(uuid)'::regprocedure,'public.entrar_na_mesa_por_codigo(text)'::regprocedure);
   if has_function_privilege('authenticated',f,'EXECUTE')<>permitido
      or exists(select from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
        where a.rolname in ('anon','authenticated') and (a.rolname='anon' or not permitido)
          and has_function_privilege(b.oid,f,'EXECUTE'))
   then raise exception 'ACL efetiva incompatível em %',f; end if;
 end loop;
end $check$;
commit;

-- B. Corte independente. Só com plano de clientes aprovado, A ativa e S19
-- ensaiado. Nenhum fallback repõe a publicação de fichas.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $cut$
declare antes jsonb; depois jsonb; flags jsonb;
begin
 if current_setting('com22a.fase',true) is distinct from 'B-corte-aprovado'
    or current_user<>'postgres' then raise exception 'Corte não autorizado'; end if;
 if (select count(*) from pg_trigger where tgfoid='com13_integridade.com22a_sinal()'::regprocedure
   and tgenabled in ('O','A') and tgdeferrable and tginitdeferred and
   (tgrelid,tgname) in (('public.fichas'::regclass,'com22a_ficha_vinculo'),
    ('public.fichas'::regclass,'com22a_ficha_edicao'),('public.mesas'::regclass,'com22a_xerife'),
    ('public.membros_mesa'::regclass,'com22a_membro'),
    ('public.membros_mesa'::regclass,'com22a_membro_edicao')))<>5
 or (select count(*) from pg_trigger where tgrelid='public.mesa_combate_sinais'::regclass
   and tgfoid='com13_integridade.com22a_agrupar()'::regprocedure and tgenabled in ('O','A'))<>2
 or exists(select from pg_publication_tables where schemaname='com13_integridade' and tablename='com22a_ultima_revisao')
 or not exists(select from pg_publication_rel pr join pg_publication p on p.oid=pr.prpubid
   where p.pubname='supabase_realtime' and not p.puballtables and p.pubinsert and p.pubupdate
   and pr.prrelid='public.fichas'::regclass)
 or exists(select from pg_publication_namespace pn join pg_publication p on pn.pnpubid=p.oid
   where p.pubname='supabase_realtime' and pn.pnnspid='public'::regnamespace)
 or exists(select from pg_publication_tables where pubname<>'supabase_realtime'
   and schemaname='public' and tablename='fichas')
 or (select count(*) from pg_publication_tables where pubname='supabase_realtime'
   and schemaname='public' and tablename in ('mesa_mapa_sinais','mesa_combate_sinais')
   and rowfilter is null)<>2
 then raise exception 'Publicação ou sinalização divergente'; end if;
 select to_jsonb(p) into flags from pg_publication p where pubname='supabase_realtime';
 select jsonb_agg(to_jsonb(t) order by schemaname,tablename) into antes
 from pg_publication_tables t where pubname='supabase_realtime'
 and (schemaname,tablename)<>('public','fichas');

 alter publication supabase_realtime drop table public.fichas;

 select jsonb_agg(to_jsonb(t) order by schemaname,tablename) into depois
 from pg_publication_tables t where pubname='supabase_realtime';
 if antes is distinct from depois or flags is distinct from
    (select to_jsonb(p) from pg_publication p where pubname='supabase_realtime')
    or exists(select from pg_publication_tables where schemaname='public' and tablename='fichas')
 then raise exception 'Falha de isolamento do corte'; end if;
end $cut$;
commit;
