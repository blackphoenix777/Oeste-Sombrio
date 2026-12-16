-- Os comandos de ficha não aceitam uma foto completa.
create function db2api.criar_ficha(ctx jsonb,operacao uuid,id uuid,nome text,tipo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; m uuid:=(ctx->>'mesa')::uuid;
begin
 if id is null or nullif(trim(nome),'') is null or tipo is null or tipo not in ('jogador','npc','monstro')
    or ctx->>'ficha' is not null or (tipo<>'jogador' and m is not null) then raise exception 'FICHA' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'criar_ficha',jsonb_build_array(id,nome,tipo));
 if r is not null then return r;end if;
 insert into public.fichas(id,usuario_id,mesa_id,nome_personagem,dados)
 values(id,auth.uid(),m,nome,jsonb_build_object('nome',nome,'tipo_ficha',tipo,'isBestiaryCustom',tipo<>'jogador','mesa_id',m,'inventoryItems','[]'::jsonb));
 return db2.concluir(jsonb_build_object('id',id));
end$$;
create function db2api.editar_ficha(ctx jsonb,operacao uuid,alterar jsonb,remover text[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; f uuid:=(ctx->>'ficha')::uuid; k text; a jsonb; b jsonb; ts timestamptz;
begin
 if f is null or jsonb_typeof(alterar) is distinct from 'object' or remover is null or
   array_position(remover,null) is not null or alterar ?| remover or (alterar='{}' and cardinality(remover)=0)
   or not remover <@ array['historia','descricao','anotacoes','aparencia','nota']
 then raise exception 'ALTERACAO' using errcode='22023';end if;
 for k in select jsonb_object_keys(alterar) loop
  if k not in ('nome','historia','descricao','anotacoes','aparencia','nota') or jsonb_typeof(alterar->k) not in ('string','null')
   or (k='nome' and nullif(trim(alterar->>k),'') is null) then raise exception 'CAMPO' using errcode='22023';end if;
 end loop;
 r:=db2.iniciar(ctx,operacao,'editar_ficha',jsonb_build_array(alterar,remover));
 if r is not null then return r;end if;
 select dados into strict a from public.fichas where id=f and usuario_id=auth.uid();
 b:=(a-remover)||alterar;
 update public.fichas set dados=b,nome_personagem=case when alterar?'nome' then b->>'nome' else nome_personagem end,
 updated_at=clock_timestamp() where id=f and usuario_id=auth.uid() returning updated_at into strict ts;
 return db2.concluir(jsonb_build_object('id',f,'atualizada',ts::text));
end$$;
create function db2.progredir(a jsonb,k text,n int) returns jsonb language plpgsql set search_path='' as $$
declare b jsonb:=a; d int; face text; selo text:=k||'-ret01'; extra text:=k||'-d12-2';
begin
 if n is null or n not between 0 and 10 or k is null or k not in (
 'pericia-acrobacia','pericia-atletismo','pericia-blefe','pericia-alquimia','pericia-conducao','pericia-natureza',
 'pericia-con-regional','pericia-diplomacia','pericia-engenharia','pericia-furtividade','pericia-intimidacao',
 'pericia-medicina','pericia-misticismo','pericia-montaria','pericia-percepcao','pericia-prestidigitacao',
 'pericia-profissao','pericia-sobrevivencia','combate-arma-curta','combate-arma-longa','combate-corpo-a-corpo')
 then raise exception 'NIVEL' using errcode='22023';end if;
 perform com13_integridade.ret01_validar(a,a);
 perform com13_integridade.ret01_faces(a,k);
 if a ? k and lower(trim(a->>k)) ~ '^d(4|6|8|10|12)$' then b:=b-k; end if;
 foreach d in array array[4,6,8,10,12] loop
   face:=k||'-d'||d;
   b:=b||jsonb_build_object(face,(n>=5 and d=12) or (n>0 and d=4+2*((n-1)%5)));
 end loop;
 if n=10 and a->extra is distinct from 'true'::jsonb then b:=b||jsonb_build_object(selo,gen_random_uuid()); end if;
 if n=10 or b?selo or a?extra then b:=b||jsonb_build_object(extra,n=10); end if;
 perform com13_integridade.ret01_validar(a,b);
 return b;
end$$;
create function db2api.progressao(ctx jsonb,operacao uuid,pericia text,nivel int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; f uuid:=(ctx->>'ficha')::uuid; b jsonb;
begin
 if f is null then raise exception 'FICHA' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'progressao',jsonb_build_array(pericia,nivel));
 if r is not null then return r;end if;
 update public.fichas set dados=db2.progredir(dados,pericia,progressao.nivel),updated_at=clock_timestamp()
 where id=f and usuario_id=auth.uid() returning dados into strict b;
 return db2.concluir(jsonb_build_object('id',f,'nivel',nivel,'faces',com13_integridade.ret01_faces(b,pericia)));
end$$;
create function db2api.vinculo(ctx jsonb,operacao uuid,destino uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; f uuid:=(ctx->>'ficha')::uuid; m uuid:=(ctx->>'mesa')::uuid;
begin
 if f is null or (m is null)=(destino is null) then raise exception 'VINCULO' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'vinculo',jsonb_build_array(destino));
 if r is not null then return r;end if;
 if destino is not null then perform db2.contexto(destino,null,true);end if;
 update public.fichas set mesa_id=destino,dados=dados||jsonb_build_object('mesa_id',destino),updated_at=clock_timestamp()
 where id=f and usuario_id=auth.uid() and (dados->>'tipo_ficha')='jogador';
 if not found then raise exception 'VINCULO' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('id',f,'mesa',destino));
end$$;
create function db2api.excluir_ficha(ctx jsonb,operacao uuid,confirmar boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; f uuid:=(ctx->>'ficha')::uuid;
begin
 if confirmar is distinct from true or f is null then raise exception 'EXCLUSAO' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'excluir_ficha',jsonb_build_array(confirmar));
 if r is not null then return r;end if;
 delete from public.fichas where id=f and usuario_id=auth.uid();
 if not found then raise exception 'EXCLUSAO' using errcode='42501';end if;
 return db2.concluir(jsonb_build_object('id',f));
end$$;
create function db2api.criar_mesa(ctx jsonb,operacao uuid,id uuid,nome text,descricao text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if ctx->>'mesa' is not null or ctx->>'ficha' is not null or id is null or nullif(trim(nome),'') is null then raise exception 'MESA' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'criar_mesa',jsonb_build_array(id,nome,descricao));
 if r is not null then return r;end if;
 insert into public.mesas(id,nome,descricao,mestre_id,codigo_convite) values(id,nome,descricao,auth.uid(),upper(left(gen_random_uuid()::text,8)));
 insert into public.membros_mesa(mesa_id,usuario_id,cargo) values(id,auth.uid(),'mestre');
 return db2.concluir(jsonb_build_object('id',id));
end$$;
create function db2api.registrar_evento(ctx jsonb,operacao uuid,mensagem text,visibilidade text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; m uuid:=(ctx->>'mesa')::uuid;
begin
 if m is null or nullif(trim(mensagem),'') is null or visibilidade is null or visibilidade not in ('todos','mestre')
 then raise exception 'EVENTO' using errcode='22023';end if;
 r:=db2.iniciar(ctx,operacao,'registrar_evento',jsonb_build_array(mensagem,visibilidade));
 if r is not null then return r;end if;
 insert into public.eventos_mesa(id,usuario_id,mesa_id,tipo,conteudo,visivel_para)
 values(operacao,auth.uid(),m,'mensagem',jsonb_build_object('mensagem',mensagem),visibilidade);
 return db2.concluir(jsonb_build_object('id',operacao));
end$$;
