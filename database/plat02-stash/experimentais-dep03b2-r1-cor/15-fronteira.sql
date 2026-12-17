-- A saída do metadado não é prova de remoção física.
create or replace function r1.baixa() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update r1.controle c set metadado_saiu=true from r1.versoes v where c.op=v.op
 and (v.bucket,v.caminho,v.objeto,v.versao)=(old.bucket_id,old.name,old.id,old.version)
 and v.estado='retirada';
 if not found and exists(select from r1.versoes where estado<>'removido' and bucket=old.bucket_id and caminho=old.name)
 then raise exception 'OBJETO_PROTEGIDO' using errcode='PT409';end if;
 return null;
end$$;
-- Emite apenas o selo de drenagem de uma intenção exata. Não remove bytes.
create function r1.drenar(o uuid,a uuid,t timestamptz,prova bytea)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes;c r1.controle;f db2.arquivos;
begin
 select * into strict v from r1.versoes where op=o for update nowait;
 select * into strict c from r1.controle where op=o for update nowait;
 select * into strict f from db2.arquivos where op=a for update nowait;
 if not exists(select from db2.servico where geracao=c.geracao for share nowait)
 then raise exception 'GERACAO' using errcode='55000';end if;
 if (db1.ler()).fase<>'mediado' or (v.bucket,v.caminho,v.ator) is distinct from (f.bucket,f.caminho,f.ator)
 or t is null or t>clock_timestamp() or t<clock_timestamp()-interval '20 seconds'
 then raise exception 'PRAZO' using errcode='PT409';end if;
 if v.estado='retirada' and c.retirada=a and not c.metadado_saiu and f.metodo='excluir'
 and f.feito is null and f.limite<t and (f.anterior,f.versao)=(v.objeto,v.versao) then
  perform r1.cerca(v.bucket,true);perform r1.fixar(v.bucket,v.caminho);
  if r1.referido(v.bucket,v.caminho) or not exists(select from r1.meta(o) z where (z.id,z.version)=(v.objeto,v.versao))
  then raise exception 'INCERTO' using errcode='PT409';end if;
  insert into r1.pausas as p values(o,a,f.limite,t,prova)
  on conflict(op) do update set limite=excluded.limite,drenado=t,prova=excluded.prova
  where p.retirada=a and p.drenado<t;
  if not found then raise exception 'ORDEM' using errcode='PT409';end if;
  return;
 end if;
 if not coalesce(((v.estado='reservado' and a=o and f.metodo='enviar' and f.feito is null and f.limite<t)
 or (v.estado='retirada' and c.retirada=a and c.metadado_saiu and f.metodo='excluir' and f.feito<=t)),false)
 then raise exception 'DRENAGEM' using errcode='PT409';end if;
 perform r1.cerca(v.bucket,true);perform r1.fixar(v.bucket,v.caminho);
 if r1.referido(v.bucket,v.caminho) or exists(select from storage.objects where bucket_id=v.bucket and name=v.caminho)
 then raise exception 'RESIDUO' using errcode='PT409';end if;
 insert into r1.ausencia as x values(o,a,t,prova,null,null)
 on conflict(op) do update set drenado=excluded.drenado,prova=excluded.prova
 where x.acao=excluded.acao and x.confirmado is null and x.drenado<excluded.drenado;
 if not found then raise exception 'ORDEM' using errcode='PT409';end if;
end$$;
create function r1.atestar_ausencia(o uuid,a uuid,b text,k text,t timestamptz,h bytea)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes; x r1.ausencia; s db1.estado:=db1.ler();
begin
 select * into strict v from r1.versoes where op=o for update nowait;
 select * into strict x from r1.ausencia where op=o and acao=a for update nowait;
 if (b,k) is distinct from (v.bucket,v.caminho) or h is null or octet_length(h)<>32
 then raise exception 'IDENTIDADE' using errcode='PT409';end if;
 if x.confirmado is not null then return;end if;
 if not exists(select from r1.controle c join db2.servico g on g.geracao=c.geracao where c.op=o for share of g nowait)
 or s.fase<>'mediado' or t is null or t<=x.drenado or t>clock_timestamp()
 or x.drenado<clock_timestamp()-interval '30 seconds' or h=x.prova
 or v.estado not in ('reservado','retirada')
 or r1.capacidade('objetos',b)->>'operacao' is distinct from 'comprovada'
 then raise exception 'INCERTO' using errcode='55000';end if;
 perform r1.cerca(b,true);perform r1.fixar(b,k);
 if r1.referido(b,k) or exists(select from storage.objects where bucket_id=b and name=k)
 then raise exception 'RESIDUO' using errcode='PT409';end if;
 if v.estado='reservado' then
 update db2.arquivos set feito=clock_timestamp() where op=a and feito is null and limite<x.drenado and metodo='enviar';
 if not found then raise exception 'CHEGADA' using errcode='PT409';end if;
 end if;
 update r1.ausencia set confirmado=t, prova_fisica=h where op=o;
 update r1.versoes set estado='removido' where op=o;
 update r1.controle set encerrado=clock_timestamp() where op=o;
 update db2.recibos set resposta=jsonb_set(resposta,'{resultado,situacao}',
 case when v.estado='reservado' then '"expirado"'::jsonb else '"removido"'::jsonb end)
 where op=a and ator=v.ator;
 if not found then raise exception 'RECIBO' using errcode='PT409';end if;
end$$;
-- Fixar também o intervalo entre a emissão e o consumo físico, inclusive para A50.
create table r1.bilhetes(op uuid primary key references db2.arquivos, selo text not null);
create function r1.autoridade_fisica(f db2.arquivos) returns text language plpgsql security definer set search_path='' as $$
declare g uuid; mestre uuid; membro text; rev text; pessoal text;
begin
 select geracao into strict g from db2.servico for share nowait;
 if f.mesa is not null then
  select m.mestre_id,m.xmin::text into mestre,rev from public.mesas m where m.id=f.mesa for share nowait;
  select x.xmin::text into membro from public.membros_mesa x
   where x.mesa_id=f.mesa and x.usuario_id=f.ator for share nowait;
  if mestre is null or (mestre<>f.ator and (membro is null or f.mapa is not null))
  then raise exception 'VINCULO' using errcode='42501';end if;
 end if;
 if f.ficha is not null then
  select x.xmin::text into pessoal from public.fichas x where x.id=f.ficha and x.usuario_id=f.ator
   and x.mesa_id is not distinct from f.mesa for share nowait;
  if not found then raise exception 'FICHA' using errcode='42501';end if;
 end if;
 return db2.carimbo(jsonb_build_array(g,f.ep,f.sid,f.ator,mestre,membro,rev,pessoal,f.mesa,f.mapa,f.ficha,
 f.metodo,f.bucket,f.caminho,f.anterior,f.versao));
end$$;
create function r1.selar_bilhete() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into r1.bilhetes values(new.op,r1.autoridade_fisica(new));
 return new;
end$$;
create trigger cor_bilhete after insert on db2.arquivos for each row execute function r1.selar_bilhete();
-- A operação de 18 não pode recolher arquivos ativos, protegidos ou em trânsito.
-- As políticas de Storage e a validação de sessão de 06 continuam obrigatórias.
create function r1.guardar_storage() returns trigger language plpgsql security definer set search_path='' as $$
declare b text; k text; v r1.versoes; f db2.arquivos;
begin
 if tg_op='DELETE' then b:=old.bucket_id;k:=old.name;else b:=new.bucket_id;k:=new.name;end if;
 if b not in ('mesa-maps','character-portraits') then return coalesce(new,old);end if;
 if r1.capacidade('objetos',b)->>'operacao' is distinct from 'comprovada'
 then raise exception 'CAPACIDADE' using errcode='55000';end if;
 perform r1.cerca(b,true);perform r1.fixar(b,k);
 select * into f from db2.arquivos where bucket=b and caminho=k and feito is null for update nowait;
 if not found or f.limite<=clock_timestamp() or f.ep<>(db1.ler()).ep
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
create trigger r1_controlar before insert or delete on storage.objects for each row execute function r1.guardar_storage();
create function r1.entrada_arquivo() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if r1.capacidade('objetos',new.bucket)->>'operacao' is distinct from 'comprovada'
 then raise exception 'SEM_PROVA' using errcode='55000';end if;
 perform r1.fixar(new.bucket,new.caminho);
 if new.metodo='excluir' and not exists(select from r1.controle c join r1.versoes v using(op)
 where c.retirada=new.op and v.estado='retirada' and v.objeto=new.anterior)
 and not exists(select from db2.arquivos a join db2.recibos t using(op) join storage.objects m
 on m.bucket_id=a.bucket and m.name=a.caminho and m.id=new.anterior and m.version=new.versao and m.xmin::text=a.tx::text
 where t.comando='objeto' and a.metodo='enviar' and a.feito is not null
 and (a.ator,a.mesa,a.ficha,a.mapa,a.bucket,a.caminho) is not distinct from
 (new.ator,new.mesa,new.ficha,new.mapa,new.bucket,new.caminho))
 then raise exception 'SEM_ORIGEM' using errcode='PT409';end if;
 if r1.referido(new.bucket,new.caminho)
 then raise exception 'REFERENCIADO' using errcode='PT409';end if;
 return new;
end$$;
create trigger r1_entrada before insert on db2.arquivos for each row execute function r1.entrada_arquivo();

-- Fechamento atômico antes de qualquer COMMIT.
revoke all on all tables in schema r1 from public,anon,authenticated,service_role,db1_exec,cor_sonda,cor_manutencao,r1_verificador;
revoke all on all functions in schema r1 from public,anon,authenticated,service_role,db1_exec,cor_sonda,cor_manutencao,r1_verificador;
revoke execute on function r1.conferir(uuid,uuid,text,text,bigint) from r1_verificador;
grant usage on schema r1 to cor_sonda,cor_manutencao;
grant execute on function r1.publicar_sinal(uuid,bigint,text,text,text,bigint,timestamptz,bytea) to cor_sonda;
grant execute on function r1.drenar(uuid,uuid,timestamptz,bytea) to cor_manutencao;
grant execute on function r1.medir(uuid,uuid,text,bigint,text,uuid,text,text,timestamptz),
 r1.atestar_ausencia(uuid,uuid,text,text,timestamptz,bytea) to r1_verificador;
grant select,insert,update(retirada) on r1.controle to r1_editor;
grant insert on r1.historico to r1_editor;
grant execute on function r1.vigente(jsonb),r1.licenca(jsonb),r1.catalogo(text),r1.capacidade(text,text),
 r1.origem(jsonb,uuid),r1.exigir_medida(r1.versoes),r1.fixar(text,text),r1.cerca(text,boolean),
 r1.referido(text,text),r1.renovar_retirada(jsonb,uuid,uuid) to r1_editor;
alter function db2api.r1_retomar(jsonb,uuid,uuid,uuid) owner to r1_editor;
revoke all on function db2api.r1_retomar(jsonb,uuid,uuid,uuid) from public,anon,service_role;
grant execute on function db2api.r1_retomar(jsonb,uuid,uuid,uuid) to authenticated;
-- Interface interna de 08. Não confundir integridade global com operabilidade.
create or replace function r1.estado() returns text language sql security definer set search_path='' as $$
 select case when exists(select from unnest(array['descoberta','perfil','mesa','nota','modelo','objetos']) q(k)
 where r1.catalogo(k)<>'instalado') then 'contraditoria' else 'instalado' end
$$;
update r1.assinaturas a set corpo=sha256(convert_to(p.prosrc,'UTF8')) from pg_proc p where p.oid=a.id;
-- Mantém o conjunto original de oito de 08. A nona assinatura entra no catálogo por capacidade.
insert into r1.dependencias
 select k,p.oid,r1.selo(p.oid) from pg_proc p cross join
 unnest(array['descoberta','perfil','mesa','nota','modelo','objetos']) q(k)
 where (p.pronamespace='db2api'::regnamespace and
 (p.proname='r1_'||k or p.proname in ('r1_descobrir','fotografia') or
 (k='objetos' and p.proname in ('r1_preparar','r1_vincular','r1_retirar','r1_retomar'))))
 or (p.pronamespace='db2'::regnamespace and p.proname in ('iniciar','concluir','contexto'))
 or (p.pronamespace='r1'::regnamespace and
 (p.proname in ('assinar','abrir','vigente','licenca','capacidade','catalogo','rev_perfil')
 or (k='objetos' and p.proname not in ('conferir','estado'))))
 or (k='objetos' and p.pronamespace='db2'::regnamespace and p.proname in ('validar_objeto','confirmar_objeto'));
insert into db1.versoes(bloco) values('05-COR');
do $$begin
 if exists(select from unnest(array['descoberta','perfil','mesa','nota','modelo','objetos']) q(k)
 where r1.catalogo(k)<>'instalado')
 or exists(select from pg_auth_members where roleid in ('cor_sonda'::regrole,'cor_manutencao'::regrole,'r1_verificador'::regrole))
 then raise exception 'COR_INTEGRIDADE';end if;
end$$;
