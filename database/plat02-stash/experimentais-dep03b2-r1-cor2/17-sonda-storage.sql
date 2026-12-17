-- Somente laboratório sintético. Nenhum cliente recebe o segredo de assinatura.
create role cor21_gravar nologin noinherit nobypassrls;
create role cor21_ler nologin noinherit nobypassrls;
create role cor21_sql nologin noinherit nobypassrls;
create role cor21_testemunha nologin noinherit nobypassrls;
grant cor21_gravar,cor21_ler to supabase_storage_admin with inherit false,set true;
grant cor21_sql to authenticator with inherit false,set true;
grant usage on schema storage to cor21_gravar,cor21_ler;
grant select on storage.objects,storage.buckets to cor21_gravar,cor21_ler;
grant insert,delete on storage.objects to cor21_gravar;
grant usage on schema cor2 to cor21_sql,cor21_testemunha,cor_sonda,cor_manutencao,cor21_gravar,cor21_ler;
create table cor2.lab(
 unico boolean primary key check(unico),run uuid unique not null default gen_random_uuid(),
 titular uuid, sid uuid,modelo uuid,mesa uuid, fechado boolean not null default false);
insert into cor2.lab(unico) values(true);
create table cor2.ciclos(
 op uuid primary key,run uuid not null references cor2.lab(run),ep bigint not null,geracao uuid not null,
 destino text not null check(destino in ('mesa-maps','character-portraits','perfil','mesa','modelo','nota')),
 resgate boolean not null default false,seq bigint generated always as identity, chave text unique,autor uuid not null default gen_random_uuid(),
 leitor uuid not null default gen_random_uuid(), inicio timestamptz not null default clock_timestamp(),
 ate timestamptz not null, esperado bytea,tamanho int,obj uuid,versao text,
 etapa text not null default 'inicio',medicao bytea,ausencia bytea,observado timestamptz,publicado timestamptz,
 unique(run,seq));
create unique index ciclo_aberto on cor2.ciclos(destino) where publicado is null;
create table cor2.tentativa(tx xid8 primary key,op uuid unique references cor2.ciclos,cap text not null,sid uuid not null);
create function cor2.novo(r uuid,b text,h bytea,n int) returns cor2.ciclos
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos; s db1.estado:=db1.ler(); o uuid:=gen_random_uuid();g uuid;
begin
 select geracao into strict g from db2.servico for share nowait;
 if s.fase<>'mediado' or not exists(select from cor2.lab where run=r and not fechado for share nowait)
 or not pg_try_advisory_xact_lock(hashtextextended(b,2100))
 or exists(select from cor2.ciclos where destino=b and (publicado is null or
  (ep=s.ep and geracao=g and inicio>clock_timestamp()-interval '12 seconds')))
 then raise exception 'CICLO' using errcode='55000';end if;
 if b in ('mesa-maps','character-portraits') and
 (h is null or octet_length(h)<>32 or n is null or n not between 64 and 1024)
 then raise exception 'AMOSTRA' using errcode='22023';end if;
 insert into cor2.ciclos(op,run,ep,geracao,destino,chave,ate,esperado,tamanho)
 values(o,r,s.ep,g,b,case when b in ('mesa-maps','character-portraits') then
 'cor21/'||r||'/'||o||'.png' end,clock_timestamp()+interval '20 seconds',h,n) returning * into x;
 return x;
end$$;
create function cor2.vivo(x cor2.ciclos) returns boolean language sql security definer set search_path='' as $$
 select x.publicado is null and x.ate>clock_timestamp() and (db1.ler()).fase='mediado'
 and x.ep=(db1.ler()).ep and exists(select from cor2.lab where run=x.run and not fechado for share nowait)
 and exists(select from db2.servico where geracao=x.geracao for share nowait)
$$;
create function cor2.permitir(b text,k text,acao text) returns boolean language sql security definer set search_path='' as $$
 select exists(select from cor2.ciclos x where x.destino=b and x.chave=k and cor2.vivo(x)
 and auth.jwt()->>'run'=x.run::text and auth.jwt()->>'jti'=x.op::text and
 ((auth.jwt()->>'role'='cor21_gravar' and auth.uid()=x.autor and (
   (acao='INSERT' and x.etapa='inicio') or (acao='DELETE' and x.etapa='medido') or
   (acao='SELECT' and x.etapa in ('inicio','enviado','medido'))))
 or (auth.jwt()->>'role'='cor21_ler' and auth.uid()=x.leitor and acao='SELECT' and x.etapa in ('enviado','medido'))))
$$;
-- O bucket de retrato já é público. Os bytes da sonda são sintéticos e inócuos.
create policy cor21_leitura on storage.objects for select to cor21_ler,cor21_gravar
 using(cor2.permitir(bucket_id,name,'SELECT'));
create policy cor21_limite on storage.objects as restrictive for select to cor21_ler,cor21_gravar
 using(cor2.permitir(bucket_id,name,'SELECT'));
create policy cor21_envio on storage.objects for insert to cor21_gravar
 with check(cor2.permitir(bucket_id,name,'INSERT'));
create policy cor21_excluir on storage.objects for delete to cor21_gravar
 using(cor2.permitir(bucket_id,name,'DELETE'));
create table cor2.pendencias(ticket uuid primary key,classe text not null,bloqueada boolean not null,
 instante timestamptz not null default clock_timestamp());
create function cor2.guarda(b text,k text,acao text,dono text,i uuid,v text) returns void
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos;
begin
 select * into x from cor2.ciclos where destino=b and chave=k for update nowait;
 if not found or not cor2.vivo(x) or session_user<>'supabase_storage_admin'
 or dono is distinct from x.autor::text or acao not in ('INSERT','DELETE')
 or (acao='INSERT' and x.etapa<>'inicio')
 or (acao='DELETE' and (x.etapa<>'medido' or (i,v) is distinct from (x.obj,x.versao)))
 or (auth.jwt()->>'role' is distinct from 'service_role' and not cor2.permitir(b,k,acao))
 then raise exception 'CANARIO' using errcode='42501';end if;
end$$;
create function cor2.conferir(o uuid,i uuid,v text,n int,h bytea,t timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos;
begin
 select * into strict x from cor2.ciclos where op=o for update nowait;
 if not cor2.vivo(x) or x.etapa<>'enviado' or t is null or t<x.inicio or t>clock_timestamp()
 or (i,v,n,h) is distinct from (x.obj,x.versao,x.tamanho,x.esperado)
 or not exists(select from storage.objects z where (z.bucket_id,z.name,z.id,z.version)=(x.destino,x.chave,i,v)
 and z.owner_id=x.autor::text and z.metadata->>'mimetype'='image/png' and z.metadata->>'size'=n::text)
 then raise exception 'TESTEMUNHA' using errcode='PT409';end if;
 update cor2.ciclos set etapa='medido',medicao=h,observado=t where op=o;
end$$;
create function cor2.ausente(o uuid,b text,k text,t timestamptz,h bytea) returns void
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos;
begin
 select * into strict x from cor2.ciclos where op=o for update nowait;
 if not cor2.vivo(x) or x.etapa<>'excluido' or (b,k) is distinct from (x.destino,x.chave)
 or t is null or t<=x.observado or t>clock_timestamp() or h is distinct from
 sha256(convert_to(x.run||'/'||o||'/'||b||'/'||k||'/'||x.versao||'/0','UTF8'))
 or exists(select from storage.objects where bucket_id=b and name=k)
 then raise exception 'LIMPEZA' using errcode='PT409';end if;
 update cor2.ciclos set etapa='provado',ausencia=h where op=o;
end$$;
create or replace function db2.validar_objeto() returns trigger language plpgsql security definer set search_path='' as $$
declare b text;k text;a uuid:=auth.uid();s db1.estado; v db2.arquivos;
begin
 if session_user='supabase_admin' then return coalesce(new,old);end if;
 if session_user<>'supabase_storage_admin' or tg_op='UPDATE' then raise exception 'SERVICO' using errcode='42501';end if;
 s:=db1.ler();
 b:=coalesce(new.bucket_id,old.bucket_id);k:=coalesce(new.name,old.name);
 if split_part(k,'/',1)='cor21' then
  perform cor2.guarda(b,k,tg_op,coalesce(new.owner_id,old.owner_id),old.id,old.version);
  return coalesce(new,old);
 end if;
 select * into v from db2.arquivos where bucket=b and caminho=k and feito is null and ep=s.ep
 and ((ator=a and sid=(auth.jwt()->>'session_id')::uuid) or
   (auth.jwt()->>'role'='service_role' and coalesce(new.owner_id,old.owner_id)=ator::text)) and limite>clock_timestamp() for update nowait;
 if not found or s.fase<>'mediado' or (tg_op='DELETE')<>(v.metodo='excluir')
 or (tg_op='DELETE' and (old.id,old.version) is distinct from (v.anterior,v.versao))
 then raise exception 'ARQUIVO' using errcode='42501';end if;
 a:=v.ator;
 perform from auth.sessions z join db1.sessoes l on l.sid=z.id and l.ator=z.user_id
 where z.id=v.sid and z.user_id=a and (z.not_after is null or z.not_after>clock_timestamp())
 and l.ep=s.ep and l.limite>clock_timestamp() and l.revogada is null for share of z,l nowait;
 if not found then raise exception 'SESSAO' using errcode='42501';end if;
 if v.mapa is not null then
  perform from public.mesas m where m.id=v.mesa and m.mestre_id=a and exists(select from jsonb_array_elements(m.mapas) e
   where e->>'id'=v.mapa::text and split_part(k,'/',1)=m.id::text and split_part(k,'/',2)='mapas'
   and split_part(k,'/',3)=v.mapa::text and r1.chave(b,k)=k) for share nowait;
 else
  perform from public.fichas f where f.id=v.ficha and f.usuario_id=a and f.mesa_id is not distinct from v.mesa for share nowait;
 end if;
 if not found then raise exception 'RECURSO' using errcode='42501';end if;
 return coalesce(new,old);
end$$;
create or replace function db2.confirmar_objeto() returns trigger language plpgsql security definer set search_path='' as $$
declare v db2.arquivos;
begin
 if session_user='supabase_admin' then return null;end if;
 if split_part(coalesce(new.name,old.name),'/',1)='cor21' then
  if tg_op='INSERT' then
   if new.id is null or new.version is null then raise exception 'VERSAO';end if;
   update cor2.ciclos set etapa='enviado',obj=new.id,versao=new.version
    where chave=new.name and destino=new.bucket_id and etapa='inicio' and autor::text=new.owner_id;
  else
   update cor2.ciclos set etapa='excluido' where chave=old.name and destino=old.bucket_id
    and etapa='medido' and (obj,versao)=(old.id,old.version);
  end if;
  if not found then raise exception 'SONDA' using errcode='PT409';end if;
  return null;
 end if;
 update db2.arquivos set feito=clock_timestamp(),tx=pg_current_xact_id()
 where bucket=coalesce(new.bucket_id,old.bucket_id) and caminho=coalesce(new.name,old.name)
 and feito is null and (ator=auth.uid() or (auth.jwt()->>'role'='service_role' and coalesce(new.owner_id,old.owner_id)=ator::text)) returning * into strict v;
 update db2.recibos set resposta=jsonb_set(resposta,'{resultado,situacao}','"metadados"') where op=v.op;
 return null;
end$$;
create or replace function r1.guardar_storage() returns trigger language plpgsql security definer set search_path='' as $$
declare b text; k text; v r1.versoes; f db2.arquivos;
begin
 if tg_op='DELETE' then b:=old.bucket_id;k:=old.name;else b:=new.bucket_id;k:=new.name;end if;
 if b not in ('mesa-maps','character-portraits') then return coalesce(new,old);end if;
 if split_part(k,'/',1)='cor21' then
  perform cor2.guarda(b,k,tg_op,coalesce(new.owner_id,old.owner_id),old.id,old.version);
  return coalesce(new,old);
 end if;
 if r1.capacidade('objetos',b)->>'operacao' is distinct from 'comprovada'
 then raise exception 'CAPACIDADE' using errcode='55000';end if;
 perform r1.cerca(b,true);perform r1.fixar(b,k);
 select * into f from db2.arquivos where bucket=b and caminho=k and feito is null for update nowait;
 if not found or exists(select from cor2.pendencias p where p.ticket=f.op and p.bloqueada)
 or f.limite<=clock_timestamp() or f.ep<>(db1.ler()).ep
 then raise exception 'FORA_DA_JANELA' using errcode='42501';end if;
 if not exists(select from r1.bilhetes l where l.op=f.op and l.selo=r1.autoridade_fisica(f))
 then raise exception 'BILHETE_OBSOLETO' using errcode='42501';end if;
 select * into v from r1.versoes where bucket=b and caminho=k and estado<>'removido' for share nowait;
 if found and ((tg_op='INSERT' and (v.op<>f.op or v.estado<>'reservado' or
 not exists(select from r1.controle c join db2.servico s on s.geracao=c.geracao where c.op=v.op)))
 or (tg_op='DELETE' and (v.estado<>'retirada' or (v.objeto,v.versao) is distinct from (old.id,old.version)))
 or exists(select from r1.ausencia where op=v.op))
 then raise exception 'VERSAO' using errcode='PT409';end if;
 if r1.referido(b,k) then raise exception 'PRESERVAR' using errcode='PT409';end if;
 return coalesce(new,old);
end$$;
