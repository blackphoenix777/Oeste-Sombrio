-- 08 a 11 em transação única de laboratório depois da série 18.
set local search_path=pg_catalog;
set local lock_timeout='5s';
do $$begin
 if session_user<>'supabase_admin' or current_database()<>'postgres' or current_setting('application_name')<>'plat02db1-74d9a1'
 or (select count(*) from supabase_migrations.schema_migrations)<>45 or (db1.ler()).fase<>'fechado'
 or exists(table db1.passagem) or exists(table db2.execucao) or exists(table storage.objects)
 or not exists(select from db1.versoes where bloco='03-DB2')
 or (select count(*) from pg_proc where pronamespace='db2api'::regnamespace)<>57
 then raise exception 'BASE_R1';end if;
end$$;
create role r1_editor nologin noinherit nobypassrls;
create role r1_verificador nologin noinherit nobypassrls;
create schema r1;
revoke all on schema r1 from public,anon,authenticated,service_role;
grant usage on schema r1 to r1_editor,r1_verificador;
grant usage on schema db2,db2api,public,auth to r1_editor;
grant execute on function auth.uid(),auth.jwt(),db2api.fotografia(uuid,uuid,uuid,int),db2.iniciar(jsonb,uuid,text,jsonb),db2.concluir(jsonb) to r1_editor;
-- O editor não é membro de authenticated e não pode assumir papéis.
grant select(id,nome),update(nome) on public.usuarios to r1_editor;
grant select(id,nome,descricao,mestre_id,mapas,notas_mestre,notas_mestre_versao),update(nome,descricao,mapas,notas_mestre,updated_at) on public.mesas to r1_editor;
grant select(id,usuario_id,mesa_id,dados,retrato_url),update(nome_personagem,classe,nivel,dados,retrato_url,updated_at) on public.fichas to r1_editor;
-- Dependência do gatilho de validação de mapas. Nenhuma política nova de leitura de tokens.
grant select(mesa_id,mapa_id) on public.mesa_tokens to r1_editor;
create policy r1_perfil_ler on public.usuarios for select to r1_editor using(id=auth.uid());
create policy r1_perfil_editar on public.usuarios for update to r1_editor using(id=auth.uid()) with check(id=auth.uid());
create policy r1_mesa_ler on public.mesas for select to r1_editor using(mestre_id=auth.uid());
create policy r1_mesa_editar on public.mesas for update to r1_editor using(mestre_id=auth.uid()) with check(mestre_id=auth.uid());
create policy r1_ficha_ler on public.fichas for select to r1_editor using(usuario_id=auth.uid());
create policy r1_ficha_editar on public.fichas for update to r1_editor using(usuario_id=auth.uid()) with check(usuario_id=auth.uid());
insert into db2.bordas values
 ('r1_perfil','public.usuarios','{UPDATE}'),('r1_modelo','public.fichas','{UPDATE}'),
 ('r1_mesa','public.mesas','{UPDATE}'),('r1_nota','public.mesas','{UPDATE}'),
 ('r1_vincular_mapa','public.mesas','{UPDATE}'),('r1_vincular_foto','public.fichas','{UPDATE}'),
 ('r1_retirar_mapa','public.mesas','{UPDATE}'),('r1_retirar_foto','public.fichas','{UPDATE}');
create table r1.contrato(id boolean primary key check(id),segredo uuid not null default gen_random_uuid());
insert into r1.contrato(id) values(true);
create table r1.assinaturas(id regprocedure primary key,corpo bytea not null);
create function r1.assinar(d jsonb) returns text language sql security definer set search_path='' as $$
 select db2.carimbo(jsonb_build_array(segredo,d)) from r1.contrato where id
$$;
create function r1.estado() returns text language sql security definer set search_path='' as $$
 select case when not exists(select from db1.versoes where bloco='04-R1') then 'desconhecida'
 when (select count(*) from r1.assinaturas)<>8 or exists(
 select from r1.assinaturas a left join pg_proc p on p.oid=a.id
 where p.oid is null or sha256(convert_to(p.prosrc,'UTF8'))<>a.corpo or not p.prosecdef
 or p.proowner<>'r1_editor'::regrole or not has_function_privilege('authenticated',p.oid,'execute')
 or has_function_privilege('anon',p.oid,'execute'))
 then 'contraditoria' else 'comprovada' end
$$;
create function r1.rev_perfil() returns text language sql security definer set search_path='' as $rev$
 select u.xmin::text from public.usuarios u where id=auth.uid() for share nowait
$rev$;
create function db2api.r1_descobrir(mesa uuid,ficha uuid,visita uuid,protocolo int)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare d jsonb; e text; v text;
begin
 d:=db2api.fotografia(mesa,ficha,visita,protocolo);
 e:=r1.estado();
 v:=r1.rev_perfil();if v is null then raise exception 'PERFIL' using errcode='42501';end if;
 d:=d||jsonb_build_object('r1',jsonb_build_object('estado',e,'contrato',1,'perfil',v,
 'capacidades',jsonb_build_object('perfil',e,'modelo',e,'mesa',e,'nota',e,'objetos',e,
 'r2','indisponivel','r3','indisponivel')));
 return d||jsonb_build_object('assinatura',r1.assinar(d));
end$$;
create function r1.abrir(c jsonb,o uuid,acao text,args jsonb)
returns jsonb language plpgsql set search_path='' as $$
begin
 if c is null or c->>'assinatura' is null or c->>'assinatura' is distinct from r1.assinar(c-'assinatura')
 then raise exception 'CONTEXTO' using errcode='42501';end if;
 if c#>>'{r1,estado}' is distinct from 'comprovada' or r1.estado()<>'comprovada'
 then raise exception 'INDISPONIVEL' using errcode='55000';end if;
 return db2.iniciar(c-array['r1','assinatura'],o,acao,args);
end$$;
