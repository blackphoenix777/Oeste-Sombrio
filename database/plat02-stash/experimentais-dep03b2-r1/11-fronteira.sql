-- Impedir remoção de recurso ou mudança do vínculo por outra entrada durante uma intenção.
create function r1.proteger() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='fichas' then
 if exists(select from r1.versoes v where v.ficha=old.id and v.estado<>'removido' and
 (tg_op='DELETE' or (new.usuario_id,new.mesa_id) is distinct from (old.usuario_id,old.mesa_id) or
 (v.estado='ativo' and (new.retrato_url is distinct from 'http://127.0.0.1:56385/object/public/character-portraits/'||v.caminho
 or new.dados->>'retrato_url' is distinct from new.retrato_url))))
 then raise exception 'ARQUIVO_PENDENTE' using errcode='PT409';end if;
 else
 if exists(select from r1.versoes v where v.mesa=old.id and v.mapa is not null and v.estado<>'removido' and
 (tg_op='DELETE' or new.mestre_id is distinct from old.mestre_id or not exists(
 select from jsonb_array_elements(new.mapas) e where e->>'id'=v.mapa::text and
 (v.estado<>'ativo' or e->>'storage_path'=v.caminho))))
 then raise exception 'MAPA_PENDENTE' using errcode='PT409';end if;
 end if;
 return coalesce(new,old);
end$$;
create trigger r1_proteger before update or delete on public.fichas for each row execute function r1.proteger();
create trigger r1_proteger before update or delete on public.mesas for each row execute function r1.proteger();
revoke all on all tables in schema r1 from public,authenticated,anon,service_role,db1_exec;
revoke all on all functions in schema r1 from public,authenticated,anon,service_role,db1_exec,r1_editor,r1_verificador;
grant execute on function r1.meta(uuid),r1.ocupado(text,text),r1.rev_perfil(),r1.assinar(jsonb),r1.estado(),
 r1.abrir(jsonb,uuid,text,jsonb),r1.alvo(jsonb,uuid),r1.apontar(r1.versoes,boolean) to r1_editor;
alter function r1.conferir(uuid,uuid,text,text,bigint) owner to r1_editor;
grant execute on function r1.conferir(uuid,uuid,text,text,bigint) to r1_verificador;
do $$declare p record;
begin
 for p in select oid::regprocedure as sig from pg_proc where pronamespace='db2api'::regnamespace and left(proname,3)='r1_' loop
 execute format('alter function %s owner to r1_editor',p.sig);
 execute format('revoke all on function %s from public,authenticated,anon,service_role',p.sig);
 execute format('grant execute on function %s to authenticated',p.sig);
 end loop;
end$$;
insert into r1.assinaturas select oid::regprocedure,sha256(convert_to(prosrc,'UTF8')) from pg_proc
 where pronamespace='db2api'::regnamespace and left(proname,3)='r1_';
insert into db1.versoes(bloco) values('04-R1');
do $$begin if r1.estado()<>'comprovada' then raise exception 'CATALOGO';end if;end$$;
