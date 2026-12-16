-- Storage mantém suas políticas. A concessão de uso único é ligada ao SID real.
create table db2.arquivos(op uuid primary key,ator uuid not null,sid uuid not null,ep bigint not null,mesa uuid,
 ficha uuid,mapa uuid,bucket text not null,caminho text not null,metodo text not null,anterior uuid,
 versao text,limite timestamptz not null,feito timestamptz,tx xid8);
create unique index db2_reserva on db2.arquivos(bucket,caminho) where feito is null;
create function db2api.objeto(ctx jsonb,operacao uuid,mapa uuid,extensao text,metodo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; m uuid:=(ctx->>'mesa')::uuid;f uuid:=(ctx->>'ficha')::uuid;b text;k text;slot int;
v storage.objects;
begin
 if metodo is null or metodo not in ('enviar','excluir') or extensao is null or extensao not in ('jpg','jpeg','png','webp','gif')
 then raise exception 'ARQUIVO' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'objeto',jsonb_build_array(mapa,extensao,metodo));
 if r is not null then return r;end if;
 if mapa is not null then
   if ctx->>'papel'<>'xerife' then raise exception 'MAPA' using errcode='42501';end if;
   select (e->>'slot')::int into slot from public.mesas z,jsonb_array_elements(z.mapas) e where z.id=m and e->>'id'=mapa::text;
   if slot is null then raise exception 'MAPA' using errcode='42501';end if;
   b:='mesa-maps';k:=m::text||'/slot_'||slot||'.'||extensao;
 else
   if f is null then raise exception 'RETRATO' using errcode='42501';end if;
   b:='character-portraits';k:=auth.uid()::text||'/'||f::text||'.'||extensao;
 end if;
 select * into v from storage.objects where bucket_id=b and name=k for share nowait;
 if (metodo='excluir')<>(v.id is not null) then raise exception 'OBJETO' using errcode='PT409';end if;
 update db2.arquivos set feito=clock_timestamp() where bucket=b and caminho=k and feito is null and limite<clock_timestamp();
 insert into db2.arquivos(op,ator,sid,ep,mesa,ficha,mapa,bucket,caminho,metodo,anterior,versao,limite)
 values(operacao,auth.uid(),(ctx->>'sessao')::uuid,(ctx->>'epoca')::bigint,m,f,mapa,b,k,metodo,v.id,v.version,
 least(clock_timestamp()+interval '45 seconds',(ctx->>'ate')::timestamptz));
 return db2.concluir(jsonb_build_object('situacao','pendente','bucket',b,'caminho',k));
end$$;
create function db2.validar_objeto() returns trigger language plpgsql security definer set search_path='' as $$
declare b text;k text;a uuid:=auth.uid();s db1.estado; v db2.arquivos;
begin
 if session_user='supabase_admin' then return coalesce(new,old);end if;
 if session_user<>'supabase_storage_admin' or tg_op='UPDATE' then raise exception 'SERVICO' using errcode='42501';end if;
 s:=db1.ler();
 b:=coalesce(new.bucket_id,old.bucket_id);k:=coalesce(new.name,old.name);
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
   where e->>'id'=v.mapa::text and k like (m.id::text||'/slot_'||(e->>'slot')||'.%')) for share nowait;
 else
  perform from public.fichas f where f.id=v.ficha and f.usuario_id=a and f.mesa_id is not distinct from v.mesa for share nowait;
 end if;
 if not found then raise exception 'RECURSO' using errcode='42501';end if;
 return coalesce(new,old);
end$$;
create function db2.confirmar_objeto() returns trigger language plpgsql security definer set search_path='' as $$
declare v db2.arquivos;
begin
 if session_user='supabase_admin' then return null;end if;
 update db2.arquivos set feito=clock_timestamp(),tx=pg_current_xact_id()
 where bucket=coalesce(new.bucket_id,old.bucket_id) and caminho=coalesce(new.name,old.name)
 and feito is null and (ator=auth.uid() or (auth.jwt()->>'role'='service_role' and coalesce(new.owner_id,old.owner_id)=ator::text)) returning * into strict v;
 update db2.recibos set resposta=jsonb_set(resposta,'{resultado,situacao}','"metadados"') where op=v.op;
 return null;
end$$;
create trigger db2_objeto before insert or update or delete on storage.objects for each row execute function db2.validar_objeto();
create trigger db2_confirma after insert or delete on storage.objects for each row execute function db2.confirmar_objeto();
