-- A. Conservar o canal legado. Privilégios da tabela e sinais atômicos.
set local com22a.fase='A-revisada';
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
