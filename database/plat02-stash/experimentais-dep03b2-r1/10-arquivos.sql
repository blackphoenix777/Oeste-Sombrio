-- A reserva de 18 continua mediando a operação física. Não há UPDATE de objeto.
create table r1.versoes(
 op uuid primary key,ator uuid not null,sid uuid not null,ep bigint not null,mesa uuid,ficha uuid,mapa uuid,
 bucket text not null,caminho text not null,digest text not null,tamanho bigint not null,referencia text,
 objeto uuid,versao text,estado text not null check(estado in ('reservado','verificado','ativo','superado','retirada','removido')),
 check((mapa is null)<>(ficha is null)));
create unique index r1_chave on r1.versoes(bucket,caminho) where estado<>'removido';
create unique index r1_uma_intencao on r1.versoes(bucket,coalesce(ficha,mapa)) where estado in ('reservado','verificado');
create unique index r1_um_ativo on r1.versoes(bucket,coalesce(ficha,mapa)) where estado='ativo';
grant select,insert,update(estado,objeto,versao) on r1.versoes to r1_editor;
grant insert on db2.arquivos to r1_editor;
-- Acesso interno de leitura restrito a um registro já reservado.
create function r1.meta(o uuid) returns table(id uuid,version text,owner_id text,tamanho bigint,mime text)
language sql security definer set search_path='' as $$
 select a.id,a.version,a.owner_id,(a.metadata->>'size')::bigint,a.metadata->>'mimetype'
 from r1.versoes v join storage.objects a on (a.bucket_id,a.name)=(v.bucket,v.caminho)
 where v.op=o and v.estado<>'removido' and v.ator::text=a.owner_id for share of a nowait
$$;
create function r1.conferir(intencao uuid,objeto uuid,versao text,digest text,tamanho bigint)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes; z record;
begin
 select * into strict v from r1.versoes where op=intencao for update nowait;
 select * into strict z from r1.meta(intencao);
 if v.estado not in ('reservado','verificado') or (v.digest,v.tamanho,z.id,z.version,z.tamanho)
 is distinct from (digest,tamanho,objeto,versao,tamanho)
 or z.mime is distinct from ('image/'||case when v.caminho like '%.jpg' then 'jpeg' else split_part(v.caminho,'.',2) end)
 then raise exception 'INTEGRIDADE' using errcode='PT409';end if;
 update r1.versoes set objeto=z.id,versao=z.version,estado='verificado' where op=intencao;
end$$;
-- O objeto vinculado só é liberado após desligamento ou substituição comprovada.
create function r1.reserva() returns trigger language plpgsql security definer set search_path='' as $$
declare v r1.versoes;
begin
 select * into v from r1.versoes where bucket=new.bucket and caminho=new.caminho and estado<>'removido' for share nowait;
 if found and not exists(select from db2.execucao e where e.tx=pg_current_xact_id() and e.ator=v.ator and e.op=new.op
 and new.ator=v.ator and ((v.op=new.op and e.comando='r1_preparar' and new.metodo='enviar')
 or (v.estado='retirada' and e.comando in ('r1_retirar_mapa','r1_retirar_foto') and new.metodo='excluir' and new.anterior=v.objeto)))
 then raise exception 'RESERVADO' using errcode='42501';end if;
 return new;
end$$;
create trigger r1_reserva before insert on db2.arquivos for each row execute function r1.reserva();
create function r1.baixa() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update r1.versoes set estado='removido' where objeto=old.id and versao=old.version and estado='retirada' and bucket=old.bucket_id and caminho=old.name;
 if not found and exists(select from r1.versoes where estado<>'removido' and bucket=old.bucket_id and caminho=old.name)
 then raise exception 'OBJETO_PROTEGIDO' using errcode='42501';end if;
 return null;
end$$;
create trigger r1_baixa after delete on storage.objects for each row execute function r1.baixa();
create function r1.alvo(c jsonb,mapa uuid) returns table(bucket text,anterior text,slot int)
language plpgsql set search_path='' as $$
declare f uuid:=(c->>'ficha')::uuid; m uuid:=(c->>'mesa')::uuid;u text;
begin
 if mapa is null then
  if f is null then raise exception 'FICHA' using errcode='42501';end if;
  select z.retrato_url,z.dados->>'retrato_url' into u,anterior from public.fichas z where z.id=f and z.usuario_id=auth.uid() and z.mesa_id is not distinct from m;
  if not found or nullif(u,'') is distinct from nullif(anterior,'') then raise exception 'RETRATO' using errcode='PT409';end if;
  bucket:='character-portraits';
 else
  if f is not null or c->>'papel' is distinct from 'xerife' then raise exception 'MAPA' using errcode='42501';end if;
  select e->>'storage_path',(e->>'slot')::int into anterior,slot from public.mesas z cross join lateral jsonb_array_elements(z.mapas) e where z.id=m and z.mestre_id=auth.uid() and e->>'id'=mapa::text;
  if not found then raise exception 'MAPA' using errcode='42501';end if;
  bucket:='mesa-maps';
 end if;
 anterior:=nullif(anterior,'');return next;
end$$;
create function db2api.r1_preparar(ctx jsonb,operacao uuid,mapa uuid,extensao text,digest text,tamanho bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; z record; k text; m uuid:=(ctx->>'mesa')::uuid;f uuid:=(ctx->>'ficha')::uuid;
begin
 if extensao is null or extensao not in ('png','gif','webp','jpg','jpeg') or digest is null or digest !~ '^[0-9a-f]{64}$' or tamanho is null or tamanho<=0
 then raise exception 'OBJETO' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_preparar',jsonb_build_array(mapa,extensao,digest,tamanho));
 if r is not null then return r;end if;
 select * into strict z from r1.alvo(ctx,mapa);
 k:=case when mapa is null then auth.uid()::text||'/'||operacao::text else m::text||'/slot_'||z.slot end||'.'||extensao;
 if exists(select from r1.versoes v where v.bucket=z.bucket and coalesce(v.mapa,v.ficha)=coalesce(r1_preparar.mapa,f) and v.estado in ('reservado','verificado'))
 or (z.anterior is not null and not exists(select from r1.versoes v where v.ator=auth.uid() and v.estado='ativo' and
 (v.mesa,v.mapa,v.ficha) is not distinct from (m,r1_preparar.mapa,f) and position(v.caminho in z.anterior)>0))
 or r1.ocupado(z.bucket,k) then raise exception 'OCUPADO' using errcode='PT409';end if;
 insert into r1.versoes(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,digest,tamanho,referencia,estado)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,m,f,mapa,z.bucket,k,digest,tamanho,z.anterior,'reservado');
 insert into db2.arquivos(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,metodo,limite)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,m,f,mapa,z.bucket,k,'enviar',least((ctx->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds'));
 return db2.concluir(jsonb_build_object('situacao','pendente','bucket',z.bucket,'caminho',k));
end$$;
create function r1.ocupado(b text,k text) returns boolean language sql security definer set search_path='' as $$
 select exists(select from storage.objects where bucket_id=b and name=k) or exists(select from db2.arquivos where bucket=b and caminho=k and feito is null)
$$;
create function r1.apontar(v r1.versoes,ligar boolean) returns void language plpgsql set search_path='' as $$
declare k text:=case when ligar then v.caminho end; url text;
begin
 if v.mapa is null then
 url:='http://127.0.0.1:56385/object/public/character-portraits/'||k;
 update public.fichas set retrato_url=url,dados=case when ligar then dados||jsonb_build_object('retrato_url',url) else dados-'retrato_url' end,updated_at=clock_timestamp()
 where id=v.ficha and usuario_id=v.ator and mesa_id is not distinct from v.mesa;
 else
 update public.mesas set mapas=(select jsonb_agg(case when e->>'id'=v.mapa::text then e||jsonb_build_object('storage_path',k,'url',case when ligar then k||'?v='||v.op end)
 else e end order by i) from jsonb_array_elements(mapas) with ordinality t(e,i)),updated_at=clock_timestamp()
 where id=v.mesa and mestre_id=v.ator;
 end if;
 if not found then raise exception 'AUTORIDADE' using errcode='42501';end if;
end$$;
create function db2api.r1_vincular(ctx jsonb,operacao uuid,intencao uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v r1.versoes;z record;a record;r jsonb;
begin
 select * into v from r1.versoes where op=intencao and ator=auth.uid();
 if not found or (v.sid,v.ep,v.mesa,v.ficha) is distinct from ((ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,(ctx->>'mesa')::uuid,(ctx->>'ficha')::uuid)
 then raise exception 'VINCULO' using errcode='42501';end if;
 r:=r1.abrir(ctx,operacao,case when v.mapa is null then 'r1_vincular_foto' else 'r1_vincular_mapa' end,to_jsonb(intencao));
 if r is not null then return r;end if;
 select * into strict v from r1.versoes where op=intencao for update nowait;
 select * into strict z from r1.alvo(ctx,v.mapa);
 if v.estado<>'verificado' or v.referencia is distinct from z.anterior then raise exception 'VERSAO' using errcode='PT409';end if;
 select * into a from r1.meta(intencao);
 if not found or (a.id,a.version,a.tamanho) is distinct from (v.objeto,v.versao,v.tamanho) then raise exception 'METADADOS' using errcode='PT409';end if;
 update r1.versoes x set estado='superado' where (x.mapa,x.ficha,x.mesa) is not distinct from (v.mapa,v.ficha,v.mesa) and x.estado='ativo' and x.ator=v.ator;
 if found<>(z.anterior is not null) then raise exception 'ANTERIOR' using errcode='PT409';end if;
 update r1.versoes set estado='ativo' where op=intencao;
 perform r1.apontar(v,true);
 return db2.concluir(jsonb_build_object('situacao','confirmado','digest',v.digest,'tamanho',v.tamanho::text));
end$$;
create function db2api.r1_retirar(ctx jsonb,operacao uuid,intencao uuid,modo text,confirmar boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v r1.versoes;r jsonb;z record;a record;ligado boolean;
begin
 if confirmar is distinct from true or modo is null or modo not in ('excluir','coletar','abandonar') then raise exception 'INTENCAO' using errcode='22023';end if;
 select * into v from r1.versoes where op=intencao and ator=auth.uid();
 if not found or (v.mesa,v.ficha) is distinct from ((ctx->>'mesa')::uuid,(ctx->>'ficha')::uuid) then raise exception 'AUTORIDADE' using errcode='42501';end if;
 r:=r1.abrir(ctx,operacao,case when v.mapa is null then 'r1_retirar_foto' else 'r1_retirar_mapa' end,jsonb_build_array(intencao,modo));
 if r is not null then return r;end if;
 select * into strict v from r1.versoes where op=intencao for update nowait;
 select * into strict z from r1.alvo(ctx,v.mapa);
 ligado:=coalesce(position(v.caminho in z.anterior)>0,false);
 if (modo='excluir')<>ligado or v.estado<>(case modo when 'excluir' then 'ativo' when 'coletar' then 'superado' else 'verificado' end)
 then raise exception 'REFERENCIA' using errcode='PT409';end if;
 select * into a from r1.meta(intencao);
 if not found or (a.id,a.version,a.tamanho) is distinct from (v.objeto,v.versao,v.tamanho) then raise exception 'METADADOS' using errcode='PT409';end if;
 update r1.versoes set estado='retirada' where op=intencao;
 if ligado then perform r1.apontar(v,false);end if;
 insert into db2.arquivos(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,metodo,limite,anterior,versao)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,v.mesa,v.ficha,v.mapa,v.bucket,v.caminho,'excluir',least((ctx->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds'),a.id,a.version);
 return db2.concluir(jsonb_build_object('situacao','pendente','bucket',v.bucket,'caminho',v.caminho));
end$$;
