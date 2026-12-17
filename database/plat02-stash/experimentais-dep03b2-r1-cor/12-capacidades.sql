-- 12..15: uma transação curta, no clone novo, após 11 e antes da admissão.
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $$begin
 if session_user<>'supabase_admin' or current_database()<>'postgres'
 or current_setting('application_name')<>'plat02db1-74d9a1'
 or (select count(*) from supabase_migrations.schema_migrations)<>45
 or (db1.ler()).fase<>'fechado' or exists(table db1.passagem) or exists(table db2.execucao)
 or exists(table r1.versoes) or exists(select from db2.arquivos where feito is null)
 or r1.estado() is distinct from 'comprovada' then raise exception 'COR_BASE';end if;
end$$;

create role cor_sonda nologin noinherit nobypassrls;
create role cor_manutencao nologin noinherit nobypassrls;
-- Só a sonda interna publica evidência externa. Nenhum default de prontidão.
create table r1.sinais(
 geracao uuid not null,ep bigint not null,bucket text not null check(bucket in ('mesa-maps','character-portraits','perfil','mesa','modelo','nota')),
 fonte text not null check(fonte in ('storage','verificador','sql')),
 estado text not null check(estado in ('comprovada','indisponivel','ausente','contraditoria')),
 seq bigint not null check(seq>0), observado timestamptz not null, ate timestamptz not null,
 prova bytea not null check(octet_length(prova)=32), primary key(geracao,ep,bucket,fonte),
 check((fonte='sql')=(bucket not in ('mesa-maps','character-portraits'))),
 check(ate>observado and ate<=observado+interval '30 seconds'));
create function r1.publicar_sinal(g uuid,e bigint,b text,f text,s text,n bigint,t timestamptz,h bytea)
returns void language plpgsql security definer set search_path='' as $$
declare z db1.estado:=db1.ler();
begin
 if z.fase<>'mediado' or e is distinct from z.ep or t>clock_timestamp() or t<clock_timestamp()-interval '20 seconds'
 or not exists(select from db2.servico where geracao=g for share nowait)
 then raise exception 'SINAL' using errcode='55000';end if;
 insert into r1.sinais values(g,e,b,f,s,n,t,t+interval '30 seconds',h)
 on conflict(geracao,ep,bucket,fonte) do update set
 estado=excluded.estado,seq=excluded.seq,observado=excluded.observado,ate=excluded.ate,prova=excluded.prova
 where r1.sinais.seq<excluded.seq and r1.sinais.observado<=excluded.observado;
 if not found then raise exception 'ORDEM' using errcode='PT409';end if;
end$$;

create table r1.dependencias(
 capacidade text not null, rotina regprocedure not null, selo bytea not null,
 primary key(capacidade,rotina));
create function r1.selo(p oid) returns bytea language sql stable set search_path='' as $$
 select sha256(convert_to(jsonb_build_array(prosrc,proowner,prosecdef,proconfig,proacl,prorettype)::text,'UTF8'))
 from pg_proc where oid=p
$$;
create function r1.catalogo(k text) returns text language sql security definer set search_path='' as $$
 select case when not exists(select from db1.versoes where bloco='05-COR')
 or not exists(select from r1.dependencias where capacidade=k) then 'desconhecida'
 when exists(select from r1.dependencias d left join pg_proc p on p.oid=d.rotina
 where d.capacidade=k and (d.selo is distinct from r1.selo(p.oid) or
 (p.pronamespace='db2api'::regnamespace and (not has_function_privilege('authenticated',p.oid,'EXECUTE')
 or has_function_privilege('anon',p.oid,'EXECUTE'))))) then 'contraditoria'
 else 'instalado' end
$$;
create function r1.capacidade(k text,b text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cat text:=r1.catalogo(k);s db1.estado:=db1.ler();g uuid;
 x r1.sinais; total int:=0; vals text[]:='{}'; validade timestamptz; estado text;
begin
 select geracao into strict g from db2.servico for share nowait;
 if cat<>'instalado' then estado:=cat;
 else
 for x in select * from r1.sinais where (geracao,ep,bucket)=(g,s.ep,case when k='objetos' then b else k end) order by fonte for share nowait loop
   total:=total+1;
   vals:=array_append(vals,case when x.ate<=clock_timestamp() then 'expirada' else x.estado end);
   validade:=least(validade,x.ate);
 end loop;
 estado:=case when 'contraditoria'=any(vals) then 'contraditoria'
 when 'ausente'=any(vals) then 'ausente'
 when 'indisponivel'=any(vals) or s.fase<>'mediado' then 'indisponivel'
 when 'expirada'=any(vals) then 'expirada'
 when total<>(case when k='objetos' then 2 else 1 end) then 'desconhecida' else 'comprovada' end;
 end if;
 return jsonb_build_object('catalogo',cat,'operacao',estado,'bucket',b,'validade',validade);
end$$;

create or replace function db2api.r1_descobrir(mesa uuid,ficha uuid,visita uuid,protocolo int)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare d jsonb; c jsonb:='{}'; k text; b text; v text; lic boolean;
begin
 d:=db2api.fotografia(mesa,ficha,visita,protocolo);
 b:=case when ficha is not null then 'character-portraits' when mesa is not null then 'mesa-maps' end;
 v:=r1.rev_perfil();
 if v is null then raise exception 'PERFIL' using errcode='42501';end if;
 foreach k in array array['perfil','modelo','mesa','nota','objetos'] loop
 c:=c||jsonb_build_object(k,r1.capacidade(k,case when k='objetos' then b end));
 end loop;
 lic:=r1.licenca(d);
 d:=d||jsonb_build_object('r1',jsonb_build_object('contrato',2,'estado',r1.catalogo('descoberta'),
 'perfil',v,'licenca',lic,'capacidades',c||jsonb_build_object('r2','indisponivel','r3','indisponivel')));
 return d||jsonb_build_object('assinatura',r1.assinar(d));
end$$;
create function r1.licenca(d jsonb) returns boolean language sql security definer set search_path='' as $$
 select exists(select from db1.sessoes l join db2.servico v on v.geracao=(d->>'geracao')::uuid
 where l.ator=auth.uid() and l.sid=(auth.jwt()->>'session_id')::uuid and l.ep=(d->>'epoca')::bigint
 and l.revogada is null and l.limite>clock_timestamp() and d->>'fase'='mediado'
 and (d->>'ate')::timestamptz>clock_timestamp() for share of l,v nowait)
$$;
create function r1.vigente(d jsonb) returns void language plpgsql security definer set search_path='' as $$
declare atual jsonb;s db1.estado:=db1.ler();
begin
 if s.fase<>'mediado' or (d->>'epoca')::bigint is distinct from s.ep or (d->>'ate')::timestamptz<=clock_timestamp()
 then raise exception 'RELEIA' using errcode='55000';end if;
 atual:=db2.contexto((d->>'mesa')::uuid,(d->>'ficha')::uuid,false);
 if atual->>'geracao' is distinct from d->>'geracao' then raise exception 'GERACAO' using errcode='55000';end if;
 if atual->>'autoridade' is distinct from d->>'autoridade' or atual->>'papel' is distinct from d->>'papel'
 then raise exception 'AUTORIDADE' using errcode='42501';end if;
end$$;
create or replace function r1.abrir(c jsonb,o uuid,acao text,args jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare k text; b text; a jsonb; v jsonb; r jsonb;
begin
 if c is null or c->>'assinatura' is null or c->>'assinatura' is distinct from r1.assinar(c-'assinatura')
 or c#>>'{r1,contrato}' is distinct from '2' or c->>'visita' is null or c->>'leitura' is null
 or c->>'ator' is distinct from auth.uid()::text or c->>'sessao' is distinct from auth.jwt()->>'session_id'
 then raise exception 'CONTEXTO' using errcode='42501';end if;
 k:=case acao when 'r1_perfil' then 'perfil' when 'r1_modelo' then 'modelo'
 when 'r1_mesa' then 'mesa' when 'r1_nota' then 'nota'
 when 'r1_vincular_mapa' then 'objetos' when 'r1_vincular_foto' then 'objetos'
 when 'r1_retirar_mapa' then 'objetos' when 'r1_retirar_foto' then 'objetos'
 when 'r1_preparar' then 'objetos' when 'r1_retomar' then 'objetos' end;
 if k is null or r1.catalogo('descoberta')<>'instalado' or c#>>'{r1,estado}' is distinct from 'instalado'
 then raise exception 'CATALOGO' using errcode='55000';end if;
 perform r1.vigente(c);
 if c#>>'{r1,licenca}' is distinct from 'true' or not r1.licenca(c)
 then raise exception 'LICENCA' using errcode='42501';end if;
 a:=c#>array['r1','capacidades',k];
 if k='objetos' then b:=case when c->>'ficha' is null then 'mesa-maps' else 'character-portraits' end;end if;
 v:=r1.capacidade(k,b);
 if a->>'operacao' is distinct from 'comprovada' or v->>'operacao' is distinct from 'comprovada'
 or a->>'bucket' is distinct from b or coalesce((a->>'validade')::timestamptz,'-infinity')<=clock_timestamp()
 then raise exception 'CAPACIDADE' using errcode='55000';end if;
 r:=db2.iniciar(c-array['r1','assinatura'],o,acao,args);
 if (v->>'validade')::timestamptz<=clock_timestamp() then raise exception 'SINAL_VENCIDO' using errcode='55000';end if;
 return r;
end$$;
