-- Após final-02/revisao.sql, em transação única e sem escritores durante o corte.
-- Transporte local de uma expectativa, nunca de autoridade. Mesmo se o chamador
-- definir a variável ele precisa fornecer a coleção anterior exata da linha
-- travada. A RPC continua INVOKER, sob RLS. A guarda AFTER vê a linha final.
create function com13_integridade.plat02_cas_npcs()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
declare expectativa jsonb;
begin
  expectativa := nullif(current_setting('plat02.antes_npcs',true),'')::jsonb;
  if auth.uid() is distinct from old.mestre_id or old.mestre_id is null
     or (new.id,new.mestre_id) is distinct from (old.id,old.mestre_id)
     or jsonb_typeof(new.npcs_mesa) is distinct from 'array'
     or expectativa is distinct from jsonb_build_array(old.id,old.npcs_mesa is null,old.npcs_mesa)
  then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  return null;
end $fn$;
revoke all on function com13_integridade.plat02_cas_npcs() from public,anon,authenticated,service_role;
create trigger plat02_cas_npcs after update on public.mesas
for each row when (old.npcs_mesa is distinct from new.npcs_mesa)
execute function com13_integridade.plat02_cas_npcs();

create or replace function public.plat02_gravar_npcs_se_iguais(p_mesa uuid,p_antes jsonb,p_depois jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $fn$
declare resultado jsonb;
begin
  if jsonb_typeof(p_depois) is distinct from 'array' then
    raise exception 'COLECAO_INVALIDA' using errcode='22023';
  end if;
  perform set_config('plat02.antes_npcs',jsonb_build_array(p_mesa,p_antes is null,p_antes)::text,true);
  update public.mesas m set npcs_mesa=p_depois
    where m.id=p_mesa and m.mestre_id=auth.uid()
      and m.npcs_mesa is not distinct from p_antes
    returning jsonb_build_object('id',m.id,'mestre_id',m.mestre_id,'npcs_mesa',m.npcs_mesa)
      into resultado;
  if not found then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  perform set_config('plat02.antes_npcs','',true);
  return resultado;
end $fn$;

-- Outra criação deliberada com o mesmo UUID recebe novos carimbos do servidor.
-- Não transportar revisão antiga via INSERT. Sem tombstone ou migração de linhas.
create function com13_integridade.plat02_criacao_ficha()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
begin
  if tg_op='INSERT' then
    new.created_at := clock_timestamp();
    new.updated_at := new.created_at;
  elsif (new.id,new.created_at) is distinct from (old.id,old.created_at) then
    raise exception 'IDENTIDADE_DIVERGENTE' using errcode='PT409';
  end if;
  return new;
end $fn$;
revoke all on function com13_integridade.plat02_criacao_ficha() from public,anon,authenticated,service_role;
create trigger plat02_criacao_ficha before insert or update on public.fichas
for each row when (current_user='authenticated')
execute function com13_integridade.plat02_criacao_ficha();
