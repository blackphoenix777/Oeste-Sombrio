-- Somente clone efêmero. Fora da cadeia da CLI. Requer quarentena de ingresso já efetiva.
begin;
set local search_path=pg_catalog;
do $$
begin
 if session_user <> 'supabase_admin' or current_setting('server_version_num')::int/10000<>17
    or (select count(*) from supabase_migrations.schema_migrations)<>39
    or exists(select from pg_roles where rolcanlogin and rolname not in ('postgres','supabase_admin'))
    or exists(select from pg_stat_activity where backend_type='client backend' and usename not in ('postgres','supabase_admin'))
 then raise exception 'DB1_ISOLAMENTO'; end if;
end $$;
create schema db1;
revoke all on schema db1 from public,anon,authenticated,service_role;
create table db1.marcos(
 ep bigint primary key check(ep>0), fase text not null check(fase in ('fechado','conciliar','mediado')),
 instante timestamptz not null, operador name not null default session_user, motivo text not null);
create table db1.estado(unico boolean primary key check(unico), ep bigint not null references db1.marcos,
 fase text not null, desde timestamptz not null);
insert into db1.marcos(ep,fase,instante,motivo) values(1,'fechado',clock_timestamp(),'isolamento 39');
insert into db1.estado select true,ep,fase,instante from db1.marcos;
create table db1.sessoes(
 sid uuid primary key, ator uuid not null, ep bigint not null references db1.marcos,
 limite timestamptz not null, revogada timestamptz);
create table db1.versoes(bloco text primary key, criado timestamptz default clock_timestamp(), operador name default session_user);
insert into db1.versoes(bloco) values('01-39');
-- Trava de linha até o fim da transação. NOWAIT evita admitir uma fila atrás do corte.
create function db1.ler() returns db1.estado language plpgsql set search_path='' as $$
declare s db1.estado; m db1.marcos;
begin
 if not pg_try_advisory_xact_lock_shared(173902) then raise exception 'DB1_DRENAGEM' using errcode='55P03'; end if;
 select * into strict s from db1.estado where unico for share nowait;
 select * into strict m from db1.marcos order by ep desc limit 1;
 if (s.ep,s.fase,s.desde) is distinct from (m.ep,m.fase,m.instante)
    or m.ep<>(select count(*) from db1.marcos) or m.instante>clock_timestamp()
 then raise exception 'DB1_ESTADO' using errcode='55000'; end if;
 return s;
exception when no_data_found then raise exception 'DB1_AUSENTE' using errcode='55000';
end $$;
create function db1.transitar(anterior bigint, alvo text, razao text) returns bigint
 language plpgsql set search_path='' as $$
declare s db1.estado; t timestamptz;
begin
 -- O pedido exclusivo aguarda os escritores admitidos. Um segundo operador não entra.
 if not pg_try_advisory_xact_lock(173901) then raise exception 'DB1_OPERADOR' using errcode='55P03'; end if;
 perform pg_advisory_xact_lock(173902);
 perform from db1.estado where unico for update;
 s:=db1.ler();
 if anterior is distinct from s.ep or coalesce(length(trim(razao)),0)=0 or
    not ((s.fase='fechado' and alvo='conciliar') or
         (s.fase='conciliar' and alvo in ('fechado','mediado')) or
         (s.fase='mediado' and alvo='fechado')) or
    not exists(select from db1.versoes where bloco='02-45')
 then raise exception 'DB1_TRANSICAO' using errcode='55000'; end if;
 t:=clock_timestamp();
 insert into db1.marcos(ep,fase,instante,motivo) values(s.ep+1,alvo,t,razao);
 update db1.estado set ep=s.ep+1,fase=alvo,desde=t where unico;
 return s.ep+1;
end $$;
-- A manutenção habilita uma sessão real nova, sem reaproveitar linhagem renovada.
create function db1.habilitar(id uuid) returns void language plpgsql set search_path='' as $$
declare s db1.estado:=db1.ler(); a auth.sessions;
begin
 select * into a from auth.sessions where auth.sessions.id=habilitar.id for share nowait;
 if not found or s.fase<>'mediado' or a.created_at is null or a.created_at<=s.desde
    or a.not_after<=clock_timestamp() then raise exception 'DB1_SESSAO' using errcode='42501'; end if;
 insert into db1.sessoes values(a.id,a.user_id,s.ep,least(a.not_after,clock_timestamp()+interval '15 minutes'),null);
end $$;
revoke all on all tables in schema db1 from public,anon,authenticated,service_role;
revoke all on all functions in schema db1 from public,anon,authenticated,service_role;
commit;
