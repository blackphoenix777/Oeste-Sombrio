-- Edição de uma entidade por UUID, sem substituição da coleção.
create function db2api.entidade(ctx jsonb,operacao uuid,grupo text,acao text,alvo uuid,nome text,conteudo text,mapa uuid,versao bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; r jsonb; itens jsonb; elem jsonb; idx int; campo text; seq bigint;
begin
 if grupo is null or grupo not in ('npc','nota','cena') or acao is null or acao not in ('incluir','editar','excluir')
 or alvo is null or (acao<>'excluir' and nullif(trim(nome),'') is null) or (grupo<>'nota' and conteudo is not null)
 then raise exception 'ENTIDADE' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'entidade_'||grupo,jsonb_build_array(acao,alvo,nome,conteudo,mapa,versao));
 if r is not null then return r;end if;
 select * into m from public.mesas where id=(ctx->>'mesa')::uuid and mestre_id=auth.uid() for update nowait;
 if not found then raise exception 'AUTORIDADE' using errcode='42501';end if;
 case grupo
 when 'nota' then itens:=m.notas_mestre;campo:='id';seq:=m.notas_mestre_versao;
 when 'npc' then itens:=m.npcs_mesa;campo:='mesaNpcId';seq:=null;
 when 'cena' then itens:=m.cena_ativa;campo:='instanceId';seq:=m.versao_cena_6b;
 end case;
 if seq is distinct from versao then raise exception 'CAS' using errcode='PT409';end if;
 itens:=coalesce(itens,'[]');
 select (i-1)::int,x into idx,elem from jsonb_array_elements(itens) with ordinality as a(x,i) where x->>campo=alvo::text;
 if (idx is null)<>(acao='incluir') or (select count(*) from jsonb_array_elements(itens) x where x->>campo=alvo::text)>1
 then raise exception 'IDENTIDADE' using errcode='PT409';end if;
 if acao='excluir' then
  if grupo='cena' and exists(select from public.mesa_tokens where mesa_id=m.id and owner_ref=alvo)
  then raise exception 'VINCULO' using errcode='PT409';end if;
  itens:=itens-idx;
 else
  if grupo='nota' then
   if (elem is not null and elem->>'tipo'<>'arquivo') or conteudo is null then raise exception 'NOTA' using errcode='22023';end if;
   elem:=coalesce(elem,'{}')||jsonb_build_object('id',alvo,'nome',nome,'tipo','arquivo','conteudo',conteudo);
  else
   elem:=coalesce(elem,jsonb_build_object(campo,alvo,'data',jsonb_build_object('tipo_ficha','npc')));
   elem:=jsonb_set(elem,'{data,nome}',to_jsonb(nome));
  end if;
  itens:=case when idx is null then itens||jsonb_build_array(elem) else jsonb_set(itens,array[idx::text],elem) end;
 end if;
 case grupo
 when 'nota' then update public.mesas set notas_mestre=itens where id=m.id returning notas_mestre_versao into seq;
 when 'npc' then update public.mesas set npcs_mesa=itens where id=m.id;
 when 'cena' then seq:=public.salvar_cena_6b(m.id,mapa,versao,operacao,itens,null,null);
 end case;
 return db2.concluir(jsonb_build_object('id',alvo,'versao',seq::text));
end$$;

create function db2api.token(ctx jsonb,operacao uuid,acao text,id_token uuid,mapa uuid,referencia uuid,especie text,x int,y int,revisao text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m uuid:=(ctx->>'mesa')::uuid; r jsonb; t public.mesa_tokens; dono uuid; titulo text;
begin
 if acao is null or acao not in ('incluir','mover','excluir') or id_token is null or mapa is null or referencia is null
 or especie is null or especie not in ('creature','player') or (acao<>'excluir' and (x is null or y is null))
 then raise exception 'TOKEN' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'token_'||acao,jsonb_build_array(id_token,mapa,referencia,especie,x,y,revisao));
 if r is not null then return r;end if;
 if m is null or (ctx->>'papel'<>'xerife' and acao<>'mover') then raise exception 'AUTORIDADE' using errcode='42501';end if;
 if acao='incluir' then
  if especie='player' then
   select usuario_id,nome_personagem into dono,titulo from public.fichas f where f.id=referencia and f.mesa_id=m
   and exists(select from public.membros_mesa mm where mm.mesa_id=m and mm.usuario_id=f.usuario_id) for share nowait;
  else
   select item#>>'{data,nome}' into titulo from public.mesas z,jsonb_array_elements(z.cena_ativa) item
   where z.id=m and item->>'instanceId'=referencia::text;
  end if;
  if titulo is null then raise exception 'FONTE' using errcode='42501';end if;
  insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,grid_x,grid_y)
  values(id_token,m,mapa,especie,referencia,dono,titulo,x,y) returning * into t;
 else
  select * into t from public.mesa_tokens where id=id_token and mesa_id=m and mapa_id=mapa and owner_ref=referencia and owner_type=especie for update nowait;
  if not found or (ctx->>'papel'<>'xerife' and (t.owner_user_id is distinct from auth.uid() or especie<>'player' or not public.mapa_visivel_ao_usuario(m,mapa)))
  then raise exception 'AUTORIDADE' using errcode='42501';end if;
  if t.updated_at is distinct from revisao::timestamptz then raise exception 'CAS' using errcode='PT409';end if;
  if acao='mover' then update public.mesa_tokens set grid_x=x,grid_y=y,updated_at=clock_timestamp() where id=id_token returning * into t;
  else delete from public.mesa_tokens where id=id_token;end if;
 end if;
 return db2.concluir(jsonb_build_object('token',id_token,'versao',t.updated_at::text));
end$$;

create function db2api.retirar_membro(ctx jsonb,operacao uuid,membro uuid,confirmar boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;m uuid:=(ctx->>'mesa')::uuid;
begin
 if confirmar is distinct from true or membro is null then raise exception 'CONFIRMAR' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'retirar_membro',jsonb_build_array(membro,confirmar));
 if r is not null then return r;end if;
 if m is null or (ctx->>'papel'<>'xerife' and membro<>auth.uid()) then raise exception 'AUTORIDADE' using errcode='42501';end if;
 delete from public.membros_mesa where usuario_id=membro and mesa_id=m and cargo<>'mestre';
 if not found then raise exception 'MEMBRO' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('removido',true));
end$$;
