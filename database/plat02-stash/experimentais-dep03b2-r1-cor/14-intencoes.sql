-- Não alterar a chave legada do mapa sem nova deliberação. Não fazer upsert.
create or replace function db2api.r1_preparar(ctx jsonb,operacao uuid,mapa uuid,extensao text,digest text,tamanho bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; z record; k text; m uuid:=(ctx->>'mesa')::uuid; f uuid:=(ctx->>'ficha')::uuid;
begin
 if extensao is null or extensao not in ('png','gif','webp','jpg','jpeg') or digest is null
 or digest !~ '^[0-9a-f]{64}$' or tamanho is null or tamanho<=0 then raise exception 'OBJETO' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_preparar',jsonb_build_array(mapa,extensao,digest,tamanho));
 if r is not null then return r;end if;
 select * into strict z from r1.origem(ctx,mapa);
 k:=case when mapa is null then auth.uid()::text||'/'||gen_random_uuid()::text
         else m::text||'/slot_'||z.slot end||'.'||extensao;
 perform r1.fixar(z.bucket,k);
 if k=z.anterior then raise exception 'MESMO_SLOT_SEM_CHAVE_COMPATIVEL' using errcode='PT409';end if;
 if exists(select from r1.versoes v where v.bucket=z.bucket and coalesce(v.mapa,v.ficha)=coalesce(r1_preparar.mapa,f)
 and v.estado in ('reservado','verificado','retirada'))
 or r1.ocupado(z.bucket,k) or r1.referido(z.bucket,k)
 then raise exception 'OCUPADO' using errcode='PT409';end if;
 insert into r1.versoes(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,digest,tamanho,referencia,estado)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,m,f,mapa,z.bucket,k,digest,tamanho,z.anterior,'reservado');
 insert into r1.controle(op,geracao,autoridade,revisao,slot,anterior,anterior_id,anterior_versao)
 values(operacao,(ctx->>'geracao')::uuid,ctx->>'autoridade',coalesce(ctx->>'revMesa','-')||'/'||coalesce(ctx->>'revisaoFicha','-'),
 z.slot,z.anterior,z.anterior_id,z.anterior_versao);
 insert into db2.arquivos(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,metodo,limite)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,m,f,mapa,z.bucket,k,'enviar',
 least((ctx->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds'));
 return db2.concluir(jsonb_build_object('situacao','pendente','bucket',z.bucket,'caminho',k));
end$$;

create function r1.exigir_medida(v r1.versoes) returns void language plpgsql security definer set search_path='' as $$
declare z record;
begin
 select * into z from r1.meta(v.op);
 if not found or (z.id,z.version,z.tamanho) is distinct from (v.objeto,v.versao,v.tamanho)
 or not exists(select from r1.medidas m where (m.op,m.objeto,m.versao,m.digest,m.tamanho)=
 (v.op,v.objeto,v.versao,v.digest,v.tamanho) and m.medido>clock_timestamp()-interval '20 seconds' for share nowait)
 then raise exception 'MEDICAO_OBSOLETA' using errcode='PT409';end if;
end$$;
create or replace function db2api.r1_vincular(ctx jsonb,operacao uuid,intencao uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v r1.versoes; c r1.controle; z record; r jsonb;
begin
 select * into v from r1.versoes where op=intencao and ator=auth.uid();
 if not found or (v.sid,v.ep,v.mesa,v.ficha) is distinct from
 ((ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,(ctx->>'mesa')::uuid,(ctx->>'ficha')::uuid)
 then raise exception 'VINCULO' using errcode='42501';end if;
 r:=r1.abrir(ctx,operacao,case when v.mapa is null then 'r1_vincular_foto' else 'r1_vincular_mapa' end,to_jsonb(intencao));
 if r is not null then return r;end if;
 select * into strict v from r1.versoes where op=intencao for update nowait;
 select * into strict c from r1.controle where op=intencao for share nowait;
 select * into strict z from r1.origem(ctx,v.mapa);
 if v.estado<>'verificado' or (c.geracao,c.autoridade,c.revisao,c.slot,c.anterior,c.anterior_id,c.anterior_versao)
 is distinct from ((ctx->>'geracao')::uuid,ctx->>'autoridade',coalesce(ctx->>'revMesa','-')||'/'||coalesce(ctx->>'revisaoFicha','-'),
 z.slot,z.anterior,z.anterior_id,z.anterior_versao) then raise exception 'CAS_ORIGEM' using errcode='PT409';end if;
 perform r1.fixar(v.bucket,v.caminho);
 perform r1.exigir_medida(v);
 update r1.versoes x set estado='superado' where (x.mapa,x.ficha,x.mesa) is not distinct from (v.mapa,v.ficha,v.mesa)
 and x.estado='ativo' and x.ator=v.ator and (x.caminho,x.objeto,x.versao)=(c.anterior,c.anterior_id,c.anterior_versao);
 if not found and c.anterior is not null then
  -- Legado somente preservado, não há adoção de propriedade nem autorização de coleta.
  insert into r1.historico values(v.bucket,c.anterior,c.anterior_id,c.anterior_versao) on conflict do nothing;
 end if;
 update r1.versoes set estado='ativo' where op=intencao;
 perform r1.apontar(v,true);
 return db2.concluir(jsonb_build_object('situacao','confirmado','digest',v.digest,'tamanho',v.tamanho::text));
end$$;

create or replace function db2api.r1_retirar(ctx jsonb,operacao uuid,intencao uuid,modo text,confirmar boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v r1.versoes;r jsonb;z record;ligado boolean;
begin
 if confirmar is distinct from true or modo is null or modo not in ('excluir','coletar','abandonar')
 then raise exception 'INTENCAO' using errcode='22023';end if;
 select * into v from r1.versoes where op=intencao and ator=auth.uid();
 if not found or (v.mesa,v.ficha) is distinct from ((ctx->>'mesa')::uuid,(ctx->>'ficha')::uuid)
 then raise exception 'AUTORIDADE' using errcode='42501';end if;
 r:=r1.abrir(ctx,operacao,case when v.mapa is null then 'r1_retirar_foto' else 'r1_retirar_mapa' end,jsonb_build_array(intencao,modo));
 if r is not null then return r;end if;
 select * into strict v from r1.versoes where op=intencao for update nowait;
 select * into strict z from r1.origem(ctx,v.mapa);
 perform r1.cerca(v.bucket,true);
 perform r1.fixar(v.bucket,v.caminho);
 ligado:=(z.bucket,z.anterior) is not distinct from (v.bucket,v.caminho);
 if (modo='excluir')<>ligado or v.estado<>(case modo when 'excluir' then 'ativo' when 'coletar' then 'superado' else 'verificado' end)
 then raise exception 'REFERENCIA' using errcode='PT409';end if;
 perform r1.exigir_medida(v);
 update r1.versoes set estado='retirada' where op=intencao;
 update r1.controle set retirada=operacao where op=intencao;
 if ligado then perform r1.apontar(v,false);end if;
 if r1.referido(v.bucket,v.caminho) then raise exception 'REFERENCIADO' using errcode='PT409';end if;
 insert into db2.arquivos(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,metodo,limite,anterior,versao)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,v.mesa,v.ficha,v.mapa,v.bucket,v.caminho,
 'excluir',least((ctx->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds'),v.objeto,v.versao);
 return db2.concluir(jsonb_build_object('situacao','pendente','bucket',v.bucket,'caminho',v.caminho));
end$$;

create table r1.pausas(
 op uuid primary key references r1.controle,retirada uuid not null,limite timestamptz not null,
 drenado timestamptz not null,prova bytea not null check(octet_length(prova)=32));
-- Reconceder prazo apenas à mesma retirada, ainda íntegra, do mesmo SID.
-- O UUID de comando é distinto. O UUID físico e o recibo inicial são preservados.
create function db2api.r1_retomar(ctx jsonb,operacao uuid,intencao uuid,retirada uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v r1.versoes;r jsonb;
begin
 select * into v from r1.versoes where op=intencao and ator=auth.uid();
 if not found or (v.mesa,v.ficha) is distinct from ((ctx->>'mesa')::uuid,(ctx->>'ficha')::uuid)
 then raise exception 'ESCOPO' using errcode='42501';end if;
 r:=r1.abrir(ctx,operacao,'r1_retomar',jsonb_build_array(intencao,retirada));
 if r is not null then return r;end if;
 perform r1.renovar_retirada(ctx,intencao,retirada);
 return db2.concluir(jsonb_build_object('situacao','pendente','original',retirada));
end$$;
create function r1.renovar_retirada(d jsonb,o uuid,t uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes;
begin
 select * into strict v from r1.versoes where op=o and ator=auth.uid() for update nowait;
 perform r1.origem(d,v.mapa);
 perform r1.cerca(v.bucket,true);perform r1.fixar(v.bucket,v.caminho);
 if v.estado<>'retirada' or not exists(select from r1.controle where op=o and retirada=t and not metadado_saiu)
 or not exists(select from r1.controle c join db2.servico s on s.geracao=c.geracao where c.op=o for share of c,s nowait)
 or r1.referido(v.bucket,v.caminho) then raise exception 'RETIRADA' using errcode='PT409';end if;
 perform r1.exigir_medida(v);
 update db2.arquivos set limite=least((d->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds')
 where op=t and ator=v.ator and sid=(d->>'sessao')::uuid and ep=(d->>'epoca')::bigint and metodo='excluir'
 and feito is null and exists(select from r1.pausas p join r1.medidas m using(op)
 where p.op=o and p.retirada=t and p.limite=db2.arquivos.limite and p.drenado<m.medido
 and p.drenado>clock_timestamp()-interval '30 seconds' for share of p,m nowait) and limite<=clock_timestamp() and anterior=v.objeto and versao=v.versao;
 if not found then raise exception 'RETOMADA' using errcode='PT409';end if;
end$$;
