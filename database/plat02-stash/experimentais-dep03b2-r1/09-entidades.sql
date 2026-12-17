create function db2api.r1_perfil(ctx jsonb,operacao uuid,titular uuid,nome text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if titular is distinct from auth.uid() or ctx->>'mesa' is not null or ctx->>'ficha' is not null
 then raise exception 'TITULAR' using errcode='42501';end if;
 if nullif(trim(nome),'') is null then raise exception 'NOME' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_perfil',jsonb_build_array(titular,nome));
 if r is not null then return r;end if;
 perform id from public.usuarios where id=titular for update nowait;
 if not found or r1.rev_perfil() is distinct from ctx#>>'{r1,perfil}' then raise exception 'CAS' using errcode='PT409';end if;
 update public.usuarios set nome=r1_perfil.nome where id=titular;
 if not found then raise exception 'PERFIL' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('rev',r1.rev_perfil()));
end$$;
create function db2api.r1_modelo(ctx jsonb,operacao uuid,alvo uuid,nome text,nivel int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if alvo is null or alvo is distinct from (ctx->>'ficha')::uuid or ctx->>'mesa' is not null then raise exception 'MODELO' using errcode='42501';end if;
 if nullif(trim(nome),'') is null or nivel is null or nivel not between 0 and 10 then raise exception 'VALORES' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_modelo',jsonb_build_array(alvo,nome,nivel));
 if r is not null then return r;end if;
 update public.fichas f set dados=f.dados||jsonb_build_object('nome',nome,'nivel',r1_modelo.nivel),
 nome_personagem=nome,classe=f.dados->>'tipo_ficha',nivel=r1_modelo.nivel,updated_at=clock_timestamp()
 where f.id=alvo and f.mesa_id is null and f.usuario_id=auth.uid() and f.dados->>'tipo_ficha' in ('npc','monstro')
 and f.dados->'isBestiaryCustom'='true'::jsonb;
 if not found then raise exception 'MODELO' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('id',alvo));
end$$;
create function db2api.r1_mesa(ctx jsonb,operacao uuid,alvo uuid,nome text,descricao text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if alvo is null or alvo is distinct from (ctx->>'mesa')::uuid or ctx->>'papel' is distinct from 'xerife'
 then raise exception 'MESA' using errcode='42501';end if;
 if nullif(trim(nome),'') is null then raise exception 'NOME' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_mesa',jsonb_build_array(alvo,nome,descricao));
 if r is not null then return r;end if;
 update public.mesas set nome=r1_mesa.nome,descricao=r1_mesa.descricao,updated_at=clock_timestamp() where id=alvo and mestre_id=auth.uid();
 if not found then raise exception 'MESA' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('id',alvo));
end$$;
create function db2api.r1_nota(ctx jsonb,operacao uuid,acao text,alvo uuid,pai uuid,tipo text,nome text,conteudo text,confirmar boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m uuid:=(ctx->>'mesa')::uuid;r jsonb;arvore jsonb;item jsonb;dest text[];caminho text[];rev bigint;
begin
 if m is null or ctx->>'papel' is distinct from 'xerife' then raise exception 'MESA' using errcode='42501';end if;
 if alvo is null or alvo=pai or tipo is null or tipo not in ('pasta','arquivo') or acao is null or acao not in ('incluir','editar','excluir')
 or (acao='excluir' and confirmar is distinct from true) or
 (acao<>'excluir' and (nullif(trim(nome),'') is null or (tipo='pasta')<>(conteudo is null)))
 then raise exception 'NOTA' using errcode='22023';end if;
 r:=r1.abrir(ctx,operacao,'r1_nota',jsonb_build_array(acao,alvo,pai,tipo,nome,conteudo,confirmar));
 if r is not null then return r;end if;
 select notas_mestre,notas_mestre_versao into strict arvore,rev from public.mesas where id=m and mestre_id=auth.uid();
 with recursive nodes(obj,path) as (
 select value,array[(i-1)::text] from jsonb_array_elements(arvore) with ordinality as n(value,i)
 union all
 select n.value,nodes.path||array['itens',(n.i-1)::text] from nodes
 cross join lateral jsonb_array_elements(nodes.obj->'itens') with ordinality n(value,i) where nodes.obj->>'tipo'='pasta')
 select (select path from nodes where obj->>'id'=alvo::text),
 (select path||array['itens'] from nodes where obj->>'id'=pai::text and obj->>'tipo'='pasta') into caminho,dest;
 if pai is null then dest:='{}';end if;
 if dest is null or (caminho is null)<>(acao='incluir')
 or (caminho is not null and (caminho[1:cardinality(caminho)-1]<>dest or (arvore#>caminho)->>'tipo'<>tipo))
 then raise exception 'POSICAO' using errcode='PT409';end if;
 if acao='excluir' then arvore:=arvore#-caminho;
 else
 item:=coalesce(arvore#>caminho,jsonb_build_object('id',alvo,'tipo',tipo)||case when tipo='pasta' then '{"itens":[]}'::jsonb else '{}' end)
 ||jsonb_build_object('nome',nome);
 if tipo='arquivo' then item:=item||jsonb_build_object('conteudo',conteudo);end if;
 if caminho is not null then arvore:=jsonb_set(arvore,caminho,item,false);
 elsif pai is null then arvore:=arvore||jsonb_build_array(item);
 else arvore:=jsonb_set(arvore,dest,(arvore#>dest)||jsonb_build_array(item),false);end if;
 end if;
 update public.mesas set notas_mestre=arvore where id=m and mestre_id=auth.uid() and notas_mestre_versao=rev returning notas_mestre_versao into strict rev;
 return db2.concluir(jsonb_build_object('id',alvo,'revisao',rev::text));
end$$;
