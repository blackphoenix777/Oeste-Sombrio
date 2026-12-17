-- Identidade no laboratório. Uma origem externa nunca serve de autorização.
create function r1.chave(b text,valor text) returns text
language plpgsql immutable set search_path='' as $$
declare k text; prefixo text;
begin
 if valor is null or valor='' then return null;end if;
 if b not in ('mesa-maps','character-portraits') or b is null then return null;end if;
 k:=split_part(valor,'?',1);
 if k ~ '^http://127[.]0[.]0[.]1:56385/' then
  prefixo:='^http://127[.]0[.]0[.]1:56385/(storage/v1/)?object/(public|authenticated)/'||b||'/';
  if k !~ prefixo then return null;end if;
  k:=regexp_replace(k,prefixo,'');
 end if;
 if k !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-z0-9_-]+[.](png|gif|webp|jpg|jpeg)$'
 or (b='mesa-maps' and split_part(k,'/',2) !~ '^(slot_[1-4]|mapa)[.]') then return null;end if;
 return k;
end$$;
create table r1.controle(
 op uuid primary key references r1.versoes,geracao uuid not null, autoridade text not null,
 revisao text not null, slot integer, anterior text, anterior_id uuid, anterior_versao text,
 retirada uuid unique, metadado_saiu boolean not null default false,
 encerrado timestamptz, check((anterior is null)=(anterior_id is null) and
 (anterior is null)=(anterior_versao is null)));
create table r1.medidas(
 op uuid primary key references r1.controle, objeto uuid not null, versao text not null,
 tamanho bigint not null, digest text not null, anterior_digest text, medido timestamptz not null);
create table r1.ausencia(
 op uuid primary key references r1.controle, acao uuid not null, drenado timestamptz not null,
 prova bytea not null check(octet_length(prova)=32), confirmado timestamptz,prova_fisica bytea);
-- Histórico sem versão gerenciada nunca é coletável por inferência.
create table r1.historico(bucket text,caminho text,objeto uuid,versao text,primary key(bucket,caminho));

create function r1.fixar(b text,k text) returns void language plpgsql set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed'
 or not pg_try_advisory_xact_lock(hashtextextended(b||'/'||k,2019))
 then raise exception 'CONCORRENCIA' using errcode='55P03';end if;
end$$;
-- Campos de arquivos nos documentos persistidos, incluindo NPCs e cena aninhados.
create function r1.links(doc jsonb) returns table(b text,k text,bruto text)
language sql immutable set search_path='' as $$
 select a.b,r1.chave(a.b,p.v),p.v
 from jsonb_path_query(doc,'strict $.** ? (@.type() == "object")') z(o)
 cross join lateral jsonb_each_text(z.o) p(n,v)
 cross join lateral (values (case
   when p.n in ('retrato_url','portrait_url') then 'character-portraits'
   when p.n in ('mapa_url','storage_path') or (p.n='url' and z.o ? 'slot') then 'mesa-maps'
   when p.v ~ '/character-portraits/' then 'character-portraits'
   when p.v ~ '/mesa-maps/' then 'mesa-maps' end)) a(b)
 where a.b is not null and nullif(p.v,'') is not null and jsonb_typeof(z.o->p.n)='string'
$$;
create function r1.referido(bal text,ch text) returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select from public.fichas f cross join lateral r1.links(to_jsonb(f)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from public.mesas m cross join lateral r1.links(to_jsonb(m)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from r1.historico h where h.bucket=bal and h.caminho=ch)
 or exists(select from r1.controle c join r1.versoes v using(op)
           where v.bucket=bal and c.anterior=ch and v.estado in ('reservado','verificado'))
$$;
-- Não permitir que uma referência apareça entre a inspeção e a remoção física.
-- Trava lógica de bucket compartilhada para escritores. Exclusiva para retirada.
create function r1.cerca(b text,exclusiva boolean) returns void language plpgsql set search_path='' as $$
begin
 if current_setting('transaction_isolation')<>'read committed' or not
 (case when exclusiva then pg_try_advisory_xact_lock(hashtextextended(b,2020))
 else pg_try_advisory_xact_lock_shared(hashtextextended(b,2020)) end)
 then raise exception 'REFERENCIAS' using errcode='55P03';end if;
end$$;
create function r1.guardar_links() returns trigger language plpgsql security definer set search_path='' as $$
declare x record; ant jsonb:='{}';
begin
 if tg_op='UPDATE' then ant:=to_jsonb(old);end if;
 for x in select * from r1.links(to_jsonb(new)) except all select * from r1.links(ant) loop
   perform r1.cerca(x.b,false);
   if x.k is null then
     if exists(select from r1.versoes where bucket=x.b and estado in ('retirada','removido'))
     then raise exception 'AMBIGUA' using errcode='PT409';end if;
   else
     perform r1.fixar(x.b,x.k);
     if exists(select from r1.versoes where bucket=x.b and caminho=x.k)
     and not exists(select from r1.versoes where bucket=x.b and caminho=x.k and estado='ativo')
     then raise exception 'VERSAO_INATIVA' using errcode='PT409';end if;
     if exists(select from db2.arquivos where bucket=x.b and caminho=x.k and metodo='excluir' and feito is null)
     then raise exception 'EM_RETIRADA' using errcode='PT409';end if;
   end if;
 end loop;
 return new;
end$$;
create trigger cor_links after insert or update on public.fichas for each row execute function r1.guardar_links();
create trigger cor_links after insert or update on public.mesas for each row execute function r1.guardar_links();

create function r1.origem(c jsonb,mid uuid) returns table(
 bucket text,anterior text,slot int,anterior_id uuid,anterior_versao text)
language plpgsql security definer set search_path='' as $$
declare z record; u text; f uuid:=(c->>'ficha')::uuid; m uuid:=(c->>'mesa')::uuid;
begin
 select * into strict z from r1.alvo(c,mid);
 bucket:=z.bucket;slot:=z.slot;
 if mid is not null then
 select e->>'url' into strict u from public.mesas t,jsonb_array_elements(t.mapas) e
 where t.id=m and t.mestre_id=auth.uid() and e->>'id'=mid::text;
 end if;
 anterior:=r1.chave(bucket,coalesce(z.anterior,nullif(u,'')));
 if (z.anterior is not null or nullif(u,'') is not null) and
 (anterior is null or (nullif(u,'') is not null and r1.chave(bucket,u) is distinct from anterior)
 or split_part(anterior,'/',1)<>(case when mid is null then auth.uid()::text else m::text end)
 or (mid is not null and split_part(split_part(anterior,'/',2),'.',1) not in ('mapa','slot_'||slot)))
 then raise exception 'REFERENCIA_AMBIGUA' using errcode='PT409';end if;
 if anterior is not null then
 perform r1.fixar(bucket,anterior);
 select a.id,a.version into anterior_id,anterior_versao from storage.objects a
 where a.bucket_id=z.bucket and a.name=anterior and a.owner_id=auth.uid()::text for share nowait;
 if anterior_id is null or anterior_versao is null then raise exception 'ANTERIOR_INCERTO' using errcode='PT409';end if;
 end if;
 return next;
end$$;

-- Único ponto de medição do verificador. A leitura física acontece antes da transação.
create function r1.medir(o uuid,obj uuid,ver text,n bigint,h text,ao uuid,av text,ah text,instante timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare v r1.versoes;c r1.controle;z record; s db1.estado:=db1.ler();
begin
 select * into strict v from r1.versoes where op=o for update nowait;
 select * into strict c from r1.controle where op=o for share nowait;
 if v.estado='retirada' and not exists(select from db2.arquivos f where f.op=c.retirada
 and f.feito is null and f.limite<instante for share nowait) then raise exception 'EM_CURSO' using errcode='PT409';end if;
 if v.estado not in ('reservado','verificado','ativo','superado','retirada') or s.fase<>'mediado'
 or instante is null or instante>clock_timestamp() or instante<clock_timestamp()-interval '20 seconds'
 or not exists(select from db2.servico where geracao=c.geracao for share nowait)
 then raise exception 'MEDICAO' using errcode='55000';end if;
 select * into z from r1.meta(o);
 if not found or (obj,ver,n,h) is distinct from (z.id,z.version,z.tamanho,v.digest)
 or n is distinct from v.tamanho or ver is null
 or (v.objeto is not null and (v.objeto,v.versao) is distinct from (obj,ver))
 or z.mime is distinct from ('image/'||case when v.caminho like '%.jpg' then 'jpeg' else split_part(v.caminho,'.',2) end)
 then raise exception 'INTEGRIDADE' using errcode='PT409';end if;
 if v.estado in ('reservado','verificado') and c.anterior is not null then
 if (ao,av) is distinct from (c.anterior_id,c.anterior_versao) or ah is null or ah !~ '^[a-f0-9]{64}$'
 or not exists(select from storage.objects where id=ao and version=av and bucket_id=v.bucket and name=c.anterior for share nowait)
 or exists(select from r1.versoes where objeto=ao and versao=av and digest<>ah)
 then raise exception 'ANTERIOR' using errcode='PT409';end if;
 end if;
 insert into r1.medidas values(o,obj,ver,n,h,ah,instante)
 on conflict(op) do update set medido=excluded.medido,anterior_digest=excluded.anterior_digest
 where r1.medidas.medido<=excluded.medido and (r1.medidas.anterior_digest is null or
 excluded.anterior_digest=r1.medidas.anterior_digest or v.estado in ('ativo','superado','retirada'));
 if not found then raise exception 'LEITURA' using errcode='PT409';end if;
 if v.estado='reservado' then update r1.versoes set estado='verificado',objeto=obj,versao=ver where op=o;end if;
end$$;
