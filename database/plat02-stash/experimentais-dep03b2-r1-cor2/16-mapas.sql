-- 16..19 juntos. Não aplicar em uma instalação existente.
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $$begin
 if session_user<>'supabase_admin' or current_setting('application_name')<>'plat02db1-74d9a1'
 or current_database()<>'postgres' or (db1.ler()).fase<>'fechado'
 or r1.estado()<>'instalado' or not exists(select from db1.versoes where bloco='05-COR')
 or exists(table db1.passagem) or exists(table db2.execucao) or exists(table r1.versoes)
 or exists(select from db2.arquivos where feito is null) or exists(table r1.sinais)
 or not exists(select from storage.buckets where id='mesa-maps' and not public)
 then raise exception 'COR2_BASE';end if;
end$$;
create schema cor2;
revoke all on schema cor2 from public,anon,authenticated,service_role;
create or replace function r1.chave(b text,valor text) returns text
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
 if b='mesa-maps' and k ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/mapas/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}[.](png|gif|webp|jpg|jpeg)$'
 then return k;end if;
 if k !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-z0-9_-]+[.](png|gif|webp|jpg|jpeg)$'
 or (b='mesa-maps' and split_part(k,'/',2) !~ '^(slot_[1-4]|mapa)[.]') then return null;end if;
 return k;
end$$;
CREATE OR REPLACE FUNCTION public.validar_mapas_mesa() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE m jsonb; ids uuid[]:='{}'; slots integer[]:='{}'; mid uuid; slot integer; cols integer;
BEGIN
 IF TG_OP='INSERT' AND coalesce(NEW.mapas,'[]')='[]'::jsonb THEN
  mid:=gen_random_uuid();
  NEW.mapas:=jsonb_build_array(jsonb_build_object('id',mid,'slot',1,'nome','Mapa 1','url',NEW.mapa_url,
   'storage_path',substring(NEW.mapa_url from '/object/public/mesa-maps/([^?]+)'), 'grid_cols',coalesce(NEW.grid_cols,24)));
  NEW.mapa_ativo_jogadores_id:=mid;
 END IF;
 IF NEW.mapas IS NULL OR jsonb_typeof(NEW.mapas)<>'array' OR jsonb_array_length(NEW.mapas) NOT BETWEEN 1 AND 4 THEN
  RAISE EXCEPTION 'A mesa deve conter entre 1 e 4 mapas' USING ERRCODE='22023'; END IF;
 FOR m IN SELECT value FROM jsonb_array_elements(NEW.mapas) LOOP
  mid:=(m->>'id')::uuid; slot:=(m->>'slot')::integer; cols:=(m->>'grid_cols')::integer;
  IF mid IS NULL OR slot IS NULL OR slot NOT BETWEEN 1 AND 4 OR cols IS NULL OR cols NOT BETWEEN 4 AND 64
   OR mid=ANY(ids) OR slot=ANY(slots) OR length(trim(coalesce(m->>'nome',''))) NOT BETWEEN 1 AND 80 THEN
   RAISE EXCEPTION 'Mapa, slot, nome ou grade inválidos/duplicados' USING ERRCODE='22023'; END IF;
  IF nullif(m->>'storage_path','') IS NOT NULL AND m->>'storage_path' !~
   ('^'||NEW.id::text||'/(slot_'||slot||'|mapa)\.(jpg|jpeg|png|webp|gif)$') AND m->>'storage_path' !~
   ('^'||NEW.id::text||'/mapas/'||mid::text||'/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif)$') THEN
   RAISE EXCEPTION 'Arquivo não pertence ao slot desta mesa' USING ERRCODE='22023'; END IF;
  ids:=array_append(ids,mid); slots:=array_append(slots,slot);
 END LOOP;
 IF NEW.mapa_ativo_jogadores_id IS NULL OR NOT NEW.mapa_ativo_jogadores_id=ANY(ids) THEN
  RAISE EXCEPTION 'A flâmula deve apontar para um mapa existente' USING ERRCODE='22023'; END IF;
 IF TG_OP='UPDATE' AND NEW.mapas IS DISTINCT FROM OLD.mapas AND EXISTS(
  SELECT 1 FROM public.mesa_tokens t WHERE t.mesa_id=NEW.id AND NOT t.mapa_id=ANY(ids)) THEN
  RAISE EXCEPTION 'Remova os tokens do mapa antes de excluir o slot' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.gerenciar_mapas(p_mesa_id uuid,p_acao text,p_mapa_id uuid DEFAULT NULL,p_dados jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.mesas; target jsonb; mid uuid; slot integer; arr jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_mestre_da_mesa(p_mesa_id) THEN RAISE EXCEPTION 'Apenas o Mestre pode gerenciar mapas' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.mesas WHERE id=p_mesa_id FOR UPDATE;
 SELECT e INTO target FROM jsonb_array_elements(m.mapas) e WHERE e->>'id'=p_mapa_id::text;
 IF p_acao='adicionar' THEN
  IF jsonb_array_length(m.mapas)>=4 THEN RAISE EXCEPTION 'Limite de 4 mapas atingido' USING ERRCODE='22023'; END IF;
  SELECT n INTO slot FROM generate_series(1,4) n WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.mapas) e WHERE (e->>'slot')::integer=n) ORDER BY n LIMIT 1;
  mid:=gen_random_uuid(); target:=jsonb_build_object('id',mid,'slot',slot,'nome','Mapa '||slot,'url',NULL,'grid_cols',24);
  m.mapas:=m.mapas || jsonb_build_array(target);
 ELSE
  IF target IS NULL THEN RAISE EXCEPTION 'Mapa não existe mais' USING ERRCODE='22023'; END IF;
  mid:=p_mapa_id;
  IF p_acao='flamula' THEN m.mapa_ativo_jogadores_id:=mid;
  ELSIF p_acao='excluir' THEN
   IF jsonb_array_length(m.mapas)<=1 THEN RAISE EXCEPTION 'Preserve ao menos um mapa' USING ERRCODE='22023'; END IF;
   IF m.combate_ativo->>'mapa_id'=mid::text THEN RAISE EXCEPTION 'Encerre o combate deste mapa antes de excluí-lo' USING ERRCODE='22023'; END IF;
   DELETE FROM public.mesa_tokens WHERE mesa_id=p_mesa_id AND mapa_id=mid;
   SELECT jsonb_agg(e ORDER BY (e->>'slot')::integer) INTO m.mapas FROM jsonb_array_elements(m.mapas) e WHERE e->>'id'<>mid::text;
   IF m.mapa_ativo_jogadores_id=mid THEN m.mapa_ativo_jogadores_id:=(m.mapas->0->>'id')::uuid; END IF;
  ELSIF p_acao='editar' THEN
   IF p_dados ? 'nome' THEN target:=target || jsonb_build_object('nome',trim(p_dados->>'nome')); END IF;
   IF p_dados ? 'grid_cols' THEN target:=target || jsonb_build_object('grid_cols',(p_dados->>'grid_cols')::integer); END IF;
   IF p_dados ?| array['url','storage_path'] THEN
    RAISE EXCEPTION 'USAR_R1_PREPARAR' USING ERRCODE='42501';
   END IF;
   SELECT jsonb_agg(CASE WHEN e->>'id'=mid::text THEN target ELSE e END ORDER BY (e->>'slot')::integer) INTO m.mapas FROM jsonb_array_elements(m.mapas) e;
  ELSE RAISE EXCEPTION 'Ação inválida' USING ERRCODE='22023'; END IF;
 END IF;
 UPDATE public.mesas SET mapas=m.mapas,mapa_ativo_jogadores_id=m.mapa_ativo_jogadores_id WHERE id=p_mesa_id;
 RETURN jsonb_build_object('mapas',m.mapas,'mapa_ativo_jogadores_id',m.mapa_ativo_jogadores_id,'mapa_id',mid);
END $$;
create or replace function r1.origem(c jsonb,mid uuid) returns table(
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
 or (mid is not null and split_part(split_part(anterior,'/',2),'.',1) not in ('mapa','slot_'||slot)
     and not (split_part(anterior,'/',2)='mapas' and split_part(anterior,'/',3)=mid::text)))
 then raise exception 'REFERENCIA_AMBIGUA' using errcode='PT409';end if;
 if anterior is not null then
 perform r1.fixar(bucket,anterior);
 select a.id,a.version into anterior_id,anterior_versao from storage.objects a
 where a.bucket_id=z.bucket and a.name=anterior and a.owner_id=auth.uid()::text for share nowait;
 if anterior_id is null or anterior_versao is null then raise exception 'ANTERIOR_INCERTO' using errcode='PT409';end if;
 end if;
 return next;
end$$;
-- Uma chave retirada não volta ao conjunto alocável.
create or replace function r1.ocupado(b text,k text) returns boolean language sql security definer set search_path='' as $$
 select exists(select from storage.objects where bucket_id=b and name=k)
 or exists(select from db2.arquivos where bucket=b and caminho=k)
 or exists(select from r1.versoes where bucket=b and caminho=k)
$$;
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
         else m::text||'/mapas/'||mapa::text||'/'||gen_random_uuid()::text end||'.'||extensao;
 perform r1.fixar(z.bucket,k);
 if k=z.anterior then raise exception 'COLISAO_FISICA' using errcode='PT409';end if;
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

-- Bloqueia novos caminhos legados e a associação manual de uma chave vazada.
-- Não altera registros existentes, nem toca em slots que não mudaram de referência.
create function cor2.ponteiro() returns trigger language plpgsql security definer set search_path='' as $$
declare a jsonb;prev jsonb;e db2.execucao;v r1.versoes;
begin
 for a in select value from jsonb_array_elements(new.mapas) loop
  prev:=null;
  if tg_op='UPDATE' then
   select value into prev from jsonb_array_elements(old.mapas) where value->>'id'=a->>'id';
  end if;
  if (nullif(a->>'storage_path',''),nullif(a->>'url','')) is not distinct from
    (nullif(prev->>'storage_path',''),nullif(prev->>'url','')) then continue;end if;
  select * into e from db2.execucao where tx=pg_current_xact_id_if_assigned() and sala=new.id and ator=new.mestre_id;
  if not found then raise exception 'PONTEIRO' using errcode='42501';end if;
  if e.comando='r1_vincular_mapa' then
   select * into strict v from r1.versoes where op=(e.termos#>>'{}')::uuid and ator=e.ator
    and mesa=new.id and mapa=(a->>'id')::uuid and estado='ativo' and bucket='mesa-maps';
   if (a->>'storage_path',a->>'url') is distinct from (v.caminho,v.caminho||'?v='||v.op)
   then raise exception 'CAMINHO' using errcode='PT409';end if;
  elsif e.comando='r1_retirar_mapa' and a->>'storage_path' is null and a->>'url' is null and
   exists(select from r1.versoes where op=(e.termos->>0)::uuid and estado='retirada' and mapa=(a->>'id')::uuid and mesa=new.id)
   then continue;
  else raise exception 'VIA_FISICA' using errcode='42501';end if;
 end loop;
 return new;
end$$;
create trigger cor2_ponteiro after insert or update of mapas on public.mesas for each row execute function cor2.ponteiro();

create function cor2.legivel(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and r1.chave('mesa-maps',path)=path and exists(
 select from public.mesas m where m.id::text=split_part(path,'/',1) and (
 (m.mestre_id=auth.uid() and (split_part(path,'/',2)<>'mapas' or exists(
  select from r1.versoes x where x.bucket='mesa-maps' and x.caminho=path and x.mesa=m.id
  and x.ator=auth.uid() and x.estado<>'removido')))
 or (exists(select from public.membros_mesa mm where mm.mesa_id=m.id and mm.usuario_id=auth.uid())
 and exists(select from jsonb_array_elements(m.mapas) a where a->>'id'=m.mapa_ativo_jogadores_id::text
 and r1.chave('mesa-maps',coalesce(nullif(a->>'storage_path',''),a->>'url'))=path))))
$$;
-- O dono histórico não recebe leitura direta de r1.versoes nem EXECUTE em r1.chave.
create or replace function public.pode_ler_arquivo_mapa(path text) returns boolean
language sql stable security definer set search_path='' as $$
 select cor2.legivel(path)
$$;
-- Conserva os três vínculos de is_mestre_da_mesa (F1).
create function public.cor2_bilhete(b text,k text,met text) returns boolean
language sql security definer set search_path='' as $$
 select exists(select from db2.arquivos f join r1.versoes v on (v.bucket,v.caminho)=(f.bucket,f.caminho)
 join r1.controle c on c.op=v.op where f.bucket=b and f.caminho=k and f.ator=auth.uid()
 and f.sid::text=auth.jwt()->>'session_id' and f.metodo=met and f.feito is null
 and f.limite>clock_timestamp() and (db1.ler()).fase='mediado' and f.ep=(db1.ler()).ep
 and ((met='enviar' and v.estado='reservado' and v.op=f.op)
 or (met='excluir' and v.estado='retirada' and c.retirada=f.op)))
$$;
revoke all on function public.cor2_bilhete(text,text,text) from public,anon,service_role;
grant execute on function public.cor2_bilhete(text,text,text) to authenticated;
alter policy mesa_maps_slots_insert on storage.objects with check(
 bucket_id<>'mesa-maps' or public.cor2_bilhete(bucket_id,name,'enviar'));
alter policy mesa_maps_slots_update on storage.objects using(bucket_id<>'mesa-maps') with check(bucket_id<>'mesa-maps');
create policy cor2_del on storage.objects as restrictive for delete to authenticated using(
 bucket_id<>'mesa-maps' or public.cor2_bilhete(bucket_id,name,'excluir'));
create function cor2.filtrar() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.bucket='mesa-maps' and not exists(select from db2.execucao e join r1.versoes v
 on v.caminho=new.caminho and v.bucket=new.bucket and v.ator=e.ator and v.mapa=new.mapa and v.mesa=new.mesa
 where e.tx=pg_current_xact_id_if_assigned() and new.op=e.op and e.comando in ('r1_preparar','r1_retirar_mapa')
 and split_part(new.caminho,'/',2)='mapas' and split_part(new.caminho,'/',3)=new.mapa::text)
 then raise exception 'MAPA_LEGADO' using errcode='42501';end if;
 return new;
end$$;
create trigger cor2_filtrar before insert on db2.arquivos for each row execute function cor2.filtrar();
create or replace function r1.links(doc jsonb) returns table(b text,k text,bruto text)
language sql immutable set search_path='' as $$
 select a.b,r1.chave(a.b,p.v),p.v
 from jsonb_path_query(doc,'strict $.** ? (@.type() == "object")') z(o)
 cross join lateral jsonb_each_text(z.o) p(n,v)
 cross join lateral (values (case
   when p.v ~ '/mesa-maps/' then 'mesa-maps'
   when p.n in ('retrato_url','portrait_url','image_url') then 'character-portraits'
   when p.n in ('mapa_url','storage_path') or (p.n='url' and z.o ? 'slot') then 'mesa-maps'
   when p.v ~ '/character-portraits/' then 'character-portraits' end)) a(b)
 where a.b is not null and nullif(p.v,'') is not null and jsonb_typeof(z.o->p.n)='string'
 union
 -- Chaves nuas em vetores ou campos sem nome convencionado. Ambiguidade protege os dois buckets.
 select t.b,r1.chave(t.b,y.v),y.v
 from jsonb_path_query(doc,'strict $.** ? (@.type() == "string")') j(a)
 cross join lateral (select j.a#>>'{}' as v) y
 cross join (values ('mesa-maps'),('character-portraits')) t(b)
 where r1.chave(t.b,y.v) is not null
 or (y.v like '%/'||t.b||'/%' and y.v !~ '[[:space:]]')
$$;
create or replace function r1.referido(bal text,ch text) returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select from public.fichas f cross join lateral r1.links(to_jsonb(f)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from public.mesas m cross join lateral r1.links(to_jsonb(m)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from public.mesa_tokens t cross join lateral r1.links(to_jsonb(t)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from public.usuarios u cross join lateral r1.links(to_jsonb(u)) x
                where x.b=bal and (x.k=ch or x.k is null))
 or exists(select from r1.historico h where h.bucket=bal and h.caminho=ch)
 or exists(select from r1.controle c join r1.versoes v using(op)
           where v.bucket=bal and c.anterior=ch and v.estado in ('reservado','verificado'))
$$;
create trigger cor21_links after insert or update on public.mesa_tokens for each row execute function r1.guardar_links();
create trigger cor21_links after insert or update on public.usuarios for each row execute function r1.guardar_links();
