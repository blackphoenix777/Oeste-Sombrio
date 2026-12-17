create function cor2.digest(x cor2.ciclos,f text) returns bytea language sql stable set search_path='' set timezone='UTC' as $$
 select sha256(convert_to(jsonb_build_array(x.run,x.op,x.geracao,x.ep,x.destino,f,x.seq,x.chave,x.obj,
 x.versao,x.medicao,x.ausencia,x.observado)::text,'UTF8'))
$$;
create or replace function r1.capacidade(k text,b text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare cat text:=r1.catalogo(k);s db1.estado:=db1.ler();g uuid;
 x r1.sinais; total int:=0; vals text[]:='{}'; validade timestamptz; estado text;
begin
 select geracao into strict g from db2.servico for share nowait;
 if cat<>'instalado' then estado:=cat;
 elsif s.fase='mediado' and k in ('perfil','modelo','mesa','nota') and exists(
  select from cor2.tentativa a join cor2.ciclos j on j.op=a.op
  where a.tx=pg_current_xact_id_if_assigned() and a.cap=k and a.sid::text=auth.jwt()->>'session_id' and cor2.vivo(j)) then
  -- Foto transitória, restrita ao subbloco que sempre desfaz o ensaio.
  estado:='comprovada';validade:=clock_timestamp()+interval '3 seconds';
 else
 for x in select * from r1.sinais where (geracao,ep,bucket)=(g,s.ep,case when k='objetos' then b else k end) order by fonte for share nowait loop
   if x.estado='comprovada' and not exists(select from cor2.ciclos j join cor2.lab l using(run)
    where j.seq=x.seq and j.ep=x.ep and j.geracao=x.geracao and j.destino=x.bucket
    and j.etapa='publicado' and not l.fechado and j.observado=x.observado
    and x.prova=cor2.digest(j,x.fonte))
   then return jsonb_build_object('catalogo',cat,'operacao','contraditoria','bucket',b);end if;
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
 if exists(select from cor2.ciclos j where j.ep=s.ep and j.geracao=g and j.destino=coalesce(b,k)
  and j.publicado is null and j.ate<=clock_timestamp()) then estado:='indisponivel';end if;
 return jsonb_build_object('catalogo',cat,'operacao',estado,'bucket',b,'validade',validade);
end$$;
-- Conexão técnica de laboratório. O papel não recebe EXECUTE nos comandos da aplicação.
-- A conta Auth sintética, sem vínculo com mesas alheias, é registrada na preparação.
create function cor2.ensaio(o uuid) returns void language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare x cor2.ciclos;l cor2.lab;d jsonb;r jsonb;id uuid:=gen_random_uuid();nota uuid:=gen_random_uuid();
 rotulo text:='COR21-'||left(id::text,10);ok boolean:=false;prova bytea;
begin
 select * into strict x from cor2.ciclos where op=o for update nowait;
 select * into strict l from cor2.lab where run=x.run for share nowait;
 if not cor2.vivo(x) or x.chave is not null or x.etapa<>'inicio' or session_user<>'authenticator'
 or l.sid is null or l.titular is distinct from auth.uid() or l.sid::text is distinct from auth.jwt()->>'session_id'
 or not exists(select from public.mesas where id=l.mesa and mestre_id=l.titular for share nowait)
 or not exists(select from public.fichas where id=l.modelo and usuario_id=l.titular and mesa_id is null for share nowait)
 then raise exception 'FIXTURE' using errcode='42501';end if;
 begin
  insert into cor2.tentativa values(pg_current_xact_id(),o,x.destino,l.sid);
  d:=db2api.r1_descobrir(case when x.destino in ('mesa','nota') then l.mesa end,
     case when x.destino='modelo' then l.modelo end,gen_random_uuid(),2);
  case x.destino
   when 'perfil' then
    r:=db2api.r1_perfil(d,id,l.titular,rotulo);
    ok:=exists(select from public.usuarios u where u.id=l.titular and u.nome=rotulo);
   when 'mesa' then
    r:=db2api.r1_mesa(d,id,l.mesa,rotulo,null);
    ok:=exists(select from public.mesas m where m.id=l.mesa and m.nome=rotulo);
   when 'modelo' then
    r:=db2api.r1_modelo(d,id,l.modelo,rotulo,2);
    ok:=exists(select from public.fichas f where f.id=l.modelo and f.nome_personagem=rotulo and f.nivel=2);
   when 'nota' then
    r:=db2api.r1_nota(d,id,'incluir',nota,null,'pasta',rotulo,null,false);
    ok:=exists(select from public.mesas m,jsonb_array_elements(m.notas_mestre) a where m.id=l.mesa and a->>'id'=nota::text);
  end case;
  if not ok or r->>'op' is distinct from id::text or not exists(select from db2.recibos where op=id and ator=l.titular)
  or not exists(select from db2.auditoria where op=id and ator=l.titular)
  then raise exception 'SEM_EFEITO';end if;
  prova:=sha256(convert_to(jsonb_build_array(o,x.destino,id,r)::text,'UTF8'));
  raise exception 'DESFAZER' using errcode='P2101';
 exception when sqlstate 'P2101' then
  if prova is null then raise;end if;
 end;
 if exists(select from db2.recibos where op=id) or exists(select from db2.auditoria where op=id)
 or exists(select from cor2.tentativa where op=o) then raise exception 'ROLLBACK';end if;
 update cor2.ciclos set etapa='provado',observado=clock_timestamp(),medicao=prova where op=o;
end$$;
create function cor2.publicar(r uuid,o uuid) returns bigint
language plpgsql security definer set search_path='' as $$
declare x cor2.ciclos; f text;
begin
 select * into strict x from cor2.ciclos where run=r and op=o for update nowait;
 if x.resgate or not cor2.vivo(x) or x.etapa<>'provado' or x.medicao is null
 or x.observado is null or x.observado>clock_timestamp() or x.observado<x.inicio
 or (x.chave is not null and (x.ausencia is null or x.medicao<>x.esperado or
  exists(select from storage.objects where bucket_id=x.destino and name=x.chave)))
 then raise exception 'SEM_PROVA' using errcode='55000';end if;
 foreach f in array (case when x.chave is null then array['sql'] else array['storage','verificador'] end) loop
  perform r1.publicar_sinal(x.geracao,x.ep,x.destino,f,'comprovada',x.seq,x.observado,cor2.digest(x,f));
 end loop;
 update cor2.ciclos set etapa='publicado',publicado=clock_timestamp() where op=o;
 return x.seq;
end$$;
-- Permite somente retirar disponibilidade. Ausência e contradição exigem diagnóstico com prova.
create function cor2.invalidar(r uuid,b text,f text,motivo text,h bytea) returns void
language plpgsql security definer set search_path='' as $$
declare g uuid;s db1.estado:=db1.ler();
begin
 if motivo is null or motivo not in ('ausente','indisponivel','contraditoria') or h is null or octet_length(h)<>32
 or not exists(select from cor2.lab where run=r and not fechado)
 then raise exception 'FATO' using errcode='42501';end if;
 select geracao into strict g from db2.servico for share nowait;
 perform r1.publicar_sinal(g,s.ep,b,f,motivo,nextval('cor2.ciclos_seq_seq'),clock_timestamp(),h);
end$$;
revoke execute on function r1.publicar_sinal(uuid,bigint,text,text,text,bigint,timestamptz,bytea) from cor_sonda;
