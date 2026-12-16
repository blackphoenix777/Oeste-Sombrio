-- Somente no clone sintético após o ciclo DB1. Instalação em transação única.
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $$begin
 if session_user<>'supabase_admin' or current_database()<>'postgres'
 or current_setting('server_version_num')::int/10000<>17 or current_setting('application_name')<>'plat02db1-74d9a1'
 or (select count(*) from supabase_migrations.schema_migrations)<>45
 or (db1.ler()).fase<>'fechado' or exists(table db1.passagem)
 or not exists(select from db1.versoes where bloco='02-45')
 then raise exception 'DB2_BASE'; end if;
end$$;
create schema db2;
create schema db2api;
revoke all on schema db2,db2api from public,anon,authenticated,service_role;
create table db2.servico(id boolean primary key check(id),geracao uuid not null default gen_random_uuid(),chave uuid not null default gen_random_uuid());
insert into db2.servico(id) values(true);
create table db2.recibos(
 op uuid primary key, ator uuid not null, sala uuid, ficha uuid, comando text not null,
 termos jsonb not null, resposta jsonb not null, cargo text not null, instante timestamptz not null default clock_timestamp());
create table db2.bordas(comando text not null, alvo regclass not null, eventos text[] not null, primary key(comando,alvo));
create table db2.execucao(tx xid8 primary key, ator uuid not null, op uuid unique not null, sala uuid, ficha uuid,
 comando text not null, termos jsonb not null, cargo text not null);
create table db2.auditoria(tx xid8,op uuid,ator uuid,comando text,alvo regclass,evento text,instante timestamptz default clock_timestamp());
create function db2.carimbo(d jsonb) returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(d::text,'UTF8')),'hex')
$$;
-- Sem leitura de documentos de terceiros, nem de conteúdo de combate.
create function db2.contexto(sala uuid, ficha uuid, gravar boolean) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare s db1.estado:=db1.ler(); a uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 m public.mesas; f public.fichas; c com13_integridade.stash_controle; dezoito com13_integridade.mesas_com18;
 papel text:='pessoal'; vinculo text; seis boolean:=false; ativo boolean:=false; gera uuid; rev text;
begin
 perform db1.admitir('leitura',null);
 select geracao into strict gera from db2.servico;
 if not exists(select from db1.versoes where bloco='03-DB2') then raise exception 'INCOMPLETO' using errcode='55000';end if;
 if sala is not null then
   if gravar then perform from public.mesas where id=sala for update nowait;end if;
   select * into m from public.mesas where id=sala for share nowait;
   select mm.xmin::text into vinculo from public.membros_mesa mm where mm.mesa_id=sala and mm.usuario_id=a for share nowait;
   if m.id is null or (m.mestre_id<>a and vinculo is null) then raise exception 'ESCOPO' using errcode='42501';end if;
   papel:=case when m.mestre_id=a then 'xerife' else 'participante' end;
   select * into c from com13_integridade.stash_controle sc where sc.mesa=sala for share nowait;
   select * into dezoito from com13_integridade.mesas_com18 ch where ch.mesa=sala for share nowait;
   perform from com13_integridade.mesas_6b_ativo b where b.mesa_id=sala for share nowait;
   seis:=found;
   ativo:=com13_integridade.plat02_combate(m.combate_ativo);
   if (not seis and dezoito.mesa is not null) or (not c.habilitado and c.liberado) then
     raise exception 'REGIME_INCOMPATIVEL' using errcode='55000';end if;
 end if;
 if ficha is not null then
   if gravar then perform from public.fichas where id=ficha and usuario_id=a for update nowait; end if;
   select * into f from public.fichas where id=ficha and usuario_id=a and mesa_id is not distinct from sala for share nowait;
   if not found then raise exception 'ESCOPO' using errcode='42501';end if;
 end if;
 rev:=db2.carimbo(jsonb_build_array(vinculo,a,papel,sala,ficha,gera,m.mestre_id));
 return jsonb_build_object('servico','PLAT02-DB2-LAB','revisao',2,'geracao',gera,'epoca',s.ep::text,
  'fase',s.fase,'catalogo','completo','protocolos',array[2],'ret',1,'ator',a,'sessao',sid,'mesa',sala,'ficha',ficha,
  'papel',papel,'autoridade',rev,'titular',f.id is not null,'revisaoFicha',db2.carimbo(to_jsonb(f)),
  'atualizada',f.updated_at::text,'provisao',c.mesa is not null,'custodia',case when c.mesa is null then 'sem_controle' else 'pessoal_protegido' end,
  'coletivo',case when c.mesa is null then 'ausente' when not c.habilitado then 'pausa' when not c.liberado then 'bloqueado'
      when ativo then 'suspenso' else 'liberado' end,'acesso',c.versao_acesso::text,'estoque',c.revisao_estoque::text,
  'individual6b',seis,'com18',dezoito.mesa is not null,'automacao',dezoito.automacao,'revAutomacao',dezoito.revisao::text,
  'combate',ativo,'revMesa',(select z.xmin::text from public.mesas z where z.id=sala),
  'capacidades',jsonb_build_object('consultar',true,'terminal',s.fase='conciliar','mediacao',s.fase='mediado'));
end$$;
create function db2api.fotografia(mesa uuid,ficha uuid,visita uuid,protocolo int)
 returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare d jsonb; limite timestamptz; chave uuid;
begin
 if visita is null or protocolo is distinct from 2 then raise exception 'PROTOCOLO' using errcode='22023';end if;
 d:=db2.contexto(mesa,ficha,false);
 select least(clock_timestamp()+interval '90 seconds',a.not_after,to_timestamp((auth.jwt()->>'exp')::double precision))
 into strict limite from auth.sessions a where a.id=(d->>'sessao')::uuid;
 select v.chave into strict chave from db2.servico v;
 d:=d||jsonb_build_object('visita',visita,'leitura',gen_random_uuid(),'ate',limite);
 return d||jsonb_build_object('prova',db2.carimbo(jsonb_build_array(chave,d)));
end$$;
create function db2.iniciar(ctx jsonb,operacao uuid,acao text,args jsonb) returns jsonb
 language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare atual jsonb; chave uuid; t db2.recibos; a uuid:=auth.uid(); m uuid; f uuid;
begin
 if operacao is null or jsonb_typeof(ctx) is distinct from 'object' or args is null then raise exception 'INCOMPLETO' using errcode='22023';end if;
 select v.chave into strict chave from db2.servico v;
 if ctx->>'prova' is distinct from db2.carimbo(jsonb_build_array(chave,ctx-'prova')) or
    ctx->>'ator' is distinct from a::text or ctx->>'sessao' is distinct from auth.jwt()->>'session_id'
 then raise exception 'CONTEXTO' using errcode='42501';end if;
 if (ctx->>'ate')::timestamptz<=clock_timestamp() or ctx->>'fase'<>'mediado' then raise exception 'RELEIA' using errcode='55000';end if;
 perform db1.admitir('deposito',(ctx->>'epoca')::bigint);
 if not pg_try_advisory_xact_lock(hashtextextended(operacao::text,18)) then raise exception 'EM_CURSO' using errcode='55P03';end if;
 m:=(ctx->>'mesa')::uuid; f:=(ctx->>'ficha')::uuid;
 atual:=db2.contexto(m,f,true);
 select * into t from db2.recibos where op=operacao;
 if found then
   if (a,m,f,acao,args,atual->>'papel') is distinct from (t.ator,t.sala,t.ficha,t.comando,t.termos,t.cargo)
   then raise exception 'TERMOS' using errcode='PT409';end if;
   perform db1.sair();
   return t.resposta;
 end if;
 if atual is distinct from ctx-array['leitura','ate','prova','visita'] then raise exception 'CAS' using errcode='PT409';end if;
 insert into db2.execucao values(pg_current_xact_id(),a,operacao,m,f,acao,args,atual->>'papel');
 return null;
end$$;
create function db2.concluir(d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare e db2.execucao; r jsonb;
begin
 -- Drenar as notificações diferidas antes de fechar a passagem.
 set constraints public.com22a_ficha_vinculo,public.com22a_ficha_edicao,public.com22a_membro,public.com22a_membro_edicao,public.com22a_xerife immediate;
 set constraints public.com22a_ficha_vinculo,public.com22a_ficha_edicao,public.com22a_membro,public.com22a_membro_edicao,public.com22a_xerife deferred;
 delete from db2.execucao where tx=pg_current_xact_id() and ator=auth.uid() returning * into strict e;
 r:=jsonb_build_object('op',e.op,'resultado',d);
 insert into db2.recibos(op,ator,sala,ficha,comando,termos,resposta,cargo) values(e.op,e.ator,e.sala,e.ficha,e.comando,e.termos,r,e.cargo);
 perform db1.sair();return r;
end$$;
