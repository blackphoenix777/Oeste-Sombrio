-- Fronteira mínima. Aplicar como mantenedor somente no clone isolado de 45.
begin;
set local search_path=pg_catalog;
do $$begin
 if session_user<>'supabase_admin' or (select count(*) from supabase_migrations.schema_migrations)<>45
 or (db1.ler()).fase<>'fechado' then raise exception 'DB1_BASE'; end if;
end $$;
create role db1_exec nologin noinherit;
create schema db1api;
revoke all on schema db1api from public,anon,authenticated,service_role;
grant usage on schema db1api to authenticated,db1_exec;
grant usage on schema public,db1 to db1_exec;
-- O cliente não recebe acesso à autorização de transação. Ela existe somente dentro da fachada.
create table db1.passagem(tx xid8 primary key, ator uuid not null, finalidade text not null);
create function db1.guarda() returns trigger language plpgsql security definer set search_path='' as $$
declare via text;
begin
 if session_user='supabase_admin' then return null; end if;
 if session_user='authenticator' then
   select finalidade into via from db1.passagem where tx=pg_current_xact_id_if_assigned() and ator=auth.uid();
   if via='deposito' and tg_table_schema in ('public','com13_integridade') or
      via='terminal' and tg_table_schema='com13_integridade' and tg_table_name='movimentos_equipamento' and tg_op='INSERT'
   then return null; end if;
 end if;
 raise exception 'DB1_ENTRADA_FECHADA' using errcode='42501';
end $$;
do $$declare t record;
begin
 for t in select oid::regclass as nome from pg_class where relkind in ('r','p')
 and relnamespace::regnamespace::text in ('public','com13_integridade','com14','xerife_6b','storage') order by 1 loop
 execute format('create trigger db1_barreira before insert or update or delete or truncate on %s for each statement execute function db1.guarda()',t.nome);
 end loop;
end $$;
-- Login/refresh de conta existente não cria usuário.
create trigger db1_cadastro before insert on auth.users for each statement execute function db1.guarda();
create function db1.admitir(uso text, epoca bigint) returns void language plpgsql security definer set search_path='' as $$
declare s db1.estado:=db1.ler(); sid_atual uuid:=(auth.jwt()->>'session_id')::uuid; u uuid:=auth.uid();
begin
 if session_user<>'authenticator' or u is null or (auth.jwt()->>'role') is distinct from 'authenticated'
    or (auth.jwt()->>'is_anonymous') is distinct from 'false' or uso is null or uso not in ('leitura','deposito','terminal')
 then raise exception 'DB1_IDENTIDADE' using errcode='42501'; end if;
 perform from auth.sessions a where a.id=sid_atual and a.user_id=u and
   (a.not_after is null or a.not_after>clock_timestamp()) for share nowait;
 if not found then raise exception 'DB1_SESSAO' using errcode='42501'; end if;
 if uso='leitura' then return; end if;
 if s.ep is distinct from epoca or s.fase is distinct from
   (case when uso='terminal' then 'conciliar' else 'mediado' end)
 then raise exception 'DB1_FASE' using errcode='55000'; end if;
 if uso='deposito' then
   perform from db1.sessoes a where a.sid=sid_atual and a.ator=u and a.ep=s.ep
    and a.revogada is null and a.limite>clock_timestamp() for share nowait;
   if not found then raise exception 'DB1_SESSAO' using errcode='42501'; end if;
 end if;
 insert into db1.passagem values(pg_current_xact_id(),u,uso);
end $$;
create function db1.sair() returns void language sql security definer set search_path='' as $$
 delete from db1.passagem where tx=pg_current_xact_id_if_assigned()
$$;
-- Rotas sem opção de escrita. Não aceitar ação arbitrária ou contexto injetado.
create function db1api.consultar(mesa uuid, op uuid, ficha uuid default null) returns jsonb
 language plpgsql security definer set search_path='' as $$
begin
 perform db1.admitir('leitura',null);
 if ficha is null then return public.plat02_recibo(mesa,op,false); end if;
 return public.plat02_pessoal(mesa,op,ficha,'consultar',null,'{}');
end $$;
create function db1api.minimo(mesa uuid, op uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform db1.admitir('leitura',null);
 return public.plat02_estado_autor(mesa,op);
end $$;
create function db1api.encerrar(mesa uuid, op uuid, epoca bigint, confirmar boolean, ficha uuid default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if confirmar is distinct from true then raise exception 'DB1_CONFIRMACAO' using errcode='22023'; end if;
 perform db1.admitir('terminal',epoca);
 -- Os contratos originais travam mesa e autoridade e reconferem ausência, inclusive colisão.
 if ficha is null then r:=public.plat02_recibo(mesa,op,true);
 else r:=public.plat02_pessoal(mesa,op,ficha,'encerrar',null,'{}'); end if;
 perform db1.sair();
 return r;
end $$;
-- Um único produtor existente como testemunha de admissão. Sem novas regras econômicas.
create function db1api.depositar(mesa uuid, op uuid, ficha uuid, item text, quantidade integer,
 versao bigint, acesso bigint, foto timestamptz, epoca bigint, protocolo int)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if protocolo is distinct from 1 then raise exception 'DB1_PROTOCOLO' using errcode='22023'; end if;
 perform db1.admitir('deposito',epoca);
 r:=public.plat02_movimentar(mesa,op,'depositar',ficha,item,quantidade,versao,acesso,foto,null,null);
 perform db1.sair();
 return r;
end $$;
revoke all on all tables in schema db1 from public,anon,authenticated,service_role,db1_exec;
revoke all on all functions in schema db1 from public,anon,authenticated,service_role,db1_exec;
grant execute on function db1.admitir(text,bigint),db1.sair(),public.plat02_recibo(uuid,uuid,boolean),
 public.plat02_estado_autor(uuid,uuid),public.plat02_pessoal(uuid,uuid,uuid,text,timestamptz,jsonb),
 public.plat02_movimentar(uuid,uuid,text,uuid,text,integer,bigint,bigint,timestamptz,text,bigint) to db1_exec;
do $$declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='db1api'::regnamespace loop
 execute format('alter function %s owner to db1_exec',f);
 end loop;
end $$;
revoke all on all functions in schema db1api from public,anon,authenticated,service_role;
grant execute on all functions in schema db1api to authenticated;
alter role authenticator set pgrst.db_schemas='db1api';
alter role authenticator reset pgrst.db_pre_request;
insert into db1.versoes(bloco) values('02-45');
commit;
