create table cor2.fechos(ticket uuid references db2.arquivos,limite timestamptz,op uuid not null,
 criado timestamptz default clock_timestamp(),prova bytea,primary key(ticket,limite));
create table cor2.retomadas(comando uuid primary key,ticket uuid,intencao uuid,ator uuid,
 sid_antigo uuid,sid_atual uuid,ate_antigo timestamptz,ate_atual timestamptz,instante timestamptz);
create function cor2.isolar(o uuid,a uuid) returns timestamptz language plpgsql security definer set search_path='' as $$
declare v r1.versoes;f db2.arquivos;
begin
 if (db1.ler()).fase<>'mediado' then raise exception 'FASE' using errcode='55000';end if;
 select * into strict v from r1.versoes where op=o for update nowait;
 select * into strict f from db2.arquivos where op=a for update nowait;
 if (v.ator,v.bucket,v.caminho) is distinct from (f.ator,f.bucket,f.caminho)
 or not ((v.estado='reservado' and f.op=o and f.feito is null)
 or (v.estado='retirada' and exists(select from r1.controle where op=o and retirada=a)))
 then raise exception 'IDENTIDADE' using errcode='PT409';end if;
 if f.feito is null and f.limite>=clock_timestamp() then
  update db2.arquivos set limite=clock_timestamp() where op=a returning * into f;
 end if;
 insert into cor2.fechos(ticket,limite,op) values(a,f.limite,o) on conflict do nothing;
 return f.limite;
end$$;
create function cor2.classificar(a uuid,m text) returns void language plpgsql security definer set search_path='' as $$
begin
 perform from db2.arquivos where op=a for update nowait;
 if not found or m is null or m not in
 ('bytes_sem_meta','meta_sem_bytes','divergencia','inconclusivo') then raise exception 'RESIDUO';end if;
 insert into cor2.pendencias(ticket,classe,bloqueada) values(a,m,true)
 on conflict(ticket) do update set classe=excluded.classe,instante=clock_timestamp();
end$$;
create function cor2.drenado(o uuid,a uuid,t timestamptz,h bytea) returns void language plpgsql security definer set search_path='' as $$
begin
 if t is null or not exists(select from cor2.fechos x join db2.arquivos f on f.op=x.ticket and f.limite=x.limite
 where x.ticket=a and x.op=o and x.criado<t and (f.feito is not null or f.limite<t) for update of x,f nowait)
 then raise exception 'CERCA' using errcode='PT409';end if;
 perform r1.drenar(o,a,t,h);
 update cor2.fechos x set prova=h from db2.arquivos f where x.ticket=f.op and f.op=a and x.limite=f.limite;
end$$;
create or replace function r1.renovar_retirada(d jsonb,o uuid,t uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes; antigo db2.arquivos; v2 db2.arquivos;
begin
 select * into strict v from r1.versoes where op=o and ator=auth.uid() for update nowait;
 perform r1.origem(d,v.mapa);
 perform r1.cerca(v.bucket,true);perform r1.fixar(v.bucket,v.caminho);
 if v.estado<>'retirada' or not exists(select from r1.controle where op=o and retirada=t and not metadado_saiu)
 or not exists(select from r1.controle c join db2.servico s on s.geracao=c.geracao where c.op=o for share of c,s nowait)
 or r1.referido(v.bucket,v.caminho) then raise exception 'RETIRADA' using errcode='PT409';end if;
 select * into strict antigo from db2.arquivos where op=t for update nowait;
 if not exists(select from r1.controle c where c.op=o and c.autoridade=d->>'autoridade')
 or not exists(select from cor2.fechos a where a.ticket=t and a.limite=antigo.limite and a.prova is not null)
 or exists(select from cor2.pendencias where ticket=t and bloqueada)
 then raise exception 'NOVA_AUTORIZACAO' using errcode='42501';end if;
 perform r1.exigir_medida(v);
 update db2.arquivos set sid=(d->>'sessao')::uuid,limite=least((d->>'ate')::timestamptz,clock_timestamp()+interval '45 seconds')
 where op=t and ator=v.ator and ep=(d->>'epoca')::bigint and metodo='excluir'
 and feito is null and exists(select from r1.pausas p join r1.medidas m using(op)
 where p.op=o and p.retirada=t and p.limite=db2.arquivos.limite and p.drenado<m.medido
 and p.drenado>clock_timestamp()-interval '30 seconds' for share of p,m nowait) and limite<=clock_timestamp() and anterior=v.objeto and versao=v.versao;
 if not found then raise exception 'RETOMADA' using errcode='PT409';end if;
 select * into strict v2 from db2.arquivos where op=t;
 update r1.bilhetes set selo=r1.autoridade_fisica(v2) where op=t;
 if not found then raise exception 'SEM_BILHETE';end if;
 insert into cor2.retomadas select e.op,t,o,v.ator,antigo.sid,v2.sid,antigo.limite,v2.limite,clock_timestamp()
 from db2.execucao e where e.tx=pg_current_xact_id() and e.comando='r1_retomar' and e.ator=v.ator;
 if not found then raise exception 'EXECUCAO';end if;
end$$;
-- Uma pendência material impede associação e descarte até nova prova e deliberação.
create function cor2.incerto() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from cor2.pendencias p join r1.controle c on p.ticket in (c.op,c.retirada)
 where c.op=new.op and p.bloqueada) then raise exception 'INCERTO' using errcode='55000';end if;
 return new;
end$$;
create trigger cor2_incerto before update of estado on r1.versoes for each row execute function cor2.incerto();

-- Reabrir somente a conferência e o DELETE de um canário já identificado. Nunca novo INSERT.
create function cor2.reconciliar(r uuid,o uuid) returns cor2.ciclos
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos;
begin
 select * into strict x from cor2.ciclos where op=o and run=r for update nowait;
 if x.ate>=clock_timestamp() or x.etapa not in ('enviado','medido','excluido')
 or x.chave is null or x.publicado is not null or x.ep<>(db1.ler()).ep
 or not exists(select from db2.servico where geracao=x.geracao) or (db1.ler()).fase<>'mediado'
 then raise exception 'NAO_RETOMAVEL' using errcode='PT409';end if;
 update cor2.ciclos set ate=clock_timestamp()+interval '20 seconds',resgate=true where op=o returning * into x;
 return x;
end$$;
create function cor2.encerrar_resgate(r uuid,o uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update cor2.ciclos x set etapa='reconciliado',publicado=clock_timestamp()
 where x.run=r and x.op=o and x.resgate and x.etapa='provado' and x.ausencia is not null
 and not exists(select from storage.objects z where z.bucket_id=x.destino and z.name=x.chave);
 if not found then raise exception 'PENDENTE' using errcode='PT409';end if;
end$$;
revoke all on all tables in schema cor2 from public,anon,authenticated,service_role,cor21_sql,cor21_ler,cor21_gravar,cor21_testemunha,cor_sonda,cor_manutencao;
revoke all on all sequences in schema cor2 from public,anon,authenticated,service_role;
revoke all on all functions in schema cor2 from public,anon,authenticated,service_role,cor21_sql,cor21_ler,cor21_gravar,cor21_testemunha,cor_sonda,cor_manutencao;
do $$begin
 if (select proowner from pg_proc where oid='public.pode_ler_arquivo_mapa(text)'::regprocedure)
    not in ('postgres'::regrole,'supabase_admin'::regrole)
 then raise exception 'DONO_LEITOR';end if;
end$$;
grant usage on schema cor2 to postgres;
grant execute on function cor2.legivel(text) to postgres;
grant execute on function cor2.permitir(text,text,text) to cor21_gravar,cor21_ler;
grant execute on function cor2.novo(uuid,text,bytea,int),cor2.publicar(uuid,uuid),cor2.invalidar(uuid,text,text,text,bytea) to cor_sonda;
grant execute on function cor2.ensaio(uuid) to cor21_sql;
grant execute on function cor2.conferir(uuid,uuid,text,int,bytea,timestamptz),cor2.ausente(uuid,text,text,timestamptz,bytea) to cor21_testemunha;
revoke execute on function r1.drenar(uuid,uuid,timestamptz,bytea) from cor_manutencao;
grant execute on function cor2.isolar(uuid,uuid),cor2.drenado(uuid,uuid,timestamptz,bytea),
 cor2.classificar(uuid,text),cor2.reconciliar(uuid,uuid),cor2.encerrar_resgate(uuid,uuid) to cor_manutencao;
-- Recalcular somente no ato de instalação. Os corpos históricos permanecem nos blobs.
update r1.assinaturas a set corpo=sha256(convert_to(p.prosrc,'UTF8')) from pg_proc p where p.oid=a.id;
update r1.dependencias set selo=r1.selo(rotina);
insert into r1.dependencias
 select k,p.oid,r1.selo(p.oid) from pg_proc p cross join unnest(array['perfil','modelo','mesa','nota','objetos']) q(k)
 where (p.pronamespace='cor2'::regnamespace and
 (k='objetos' or p.proname in ('novo','ensaio','publicar','vivo','digest','invalidar')))
 or (k='objetos' and p.pronamespace='public'::regnamespace and p.proname in
 ('validar_mapas_mesa','gerenciar_mapas','pode_ler_arquivo_mapa','cor2_bilhete'));
insert into db1.versoes(bloco) values('06-COR2');
do $$begin
 if r1.estado()<>'instalado' or exists(select from pg_publication_tables where pubname='supabase_realtime'
 and (schemaname='cor2' or (schemaname='public' and tablename='fichas')))
 or exists(select from pg_proc p where p.pronamespace='cor2'::regnamespace and
 (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute')))
 or exists(select from pg_roles where rolname like 'cor21_%' and (rolcanlogin or rolsuper or rolbypassrls))
 then raise exception 'COR2_ACL';end if;
end$$;
