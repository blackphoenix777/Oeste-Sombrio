-- Em transação isolada, com escritores suspensos. Conserva os dados e carimbos.
drop trigger plat02_criacao_ficha on public.fichas;
drop function com13_integridade.plat02_criacao_ficha();
drop trigger plat02_cas_npcs on public.mesas;
drop function com13_integridade.plat02_cas_npcs();
create or replace function public.plat02_gravar_npcs_se_iguais(p_mesa uuid,p_antes jsonb,p_depois jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $fn$
declare resultado jsonb;
begin
  if jsonb_typeof(p_depois) is distinct from 'array' then
    raise exception 'COLECAO_INVALIDA' using errcode='22023';
  end if;
  update public.mesas m set npcs_mesa=p_depois
    where m.id=p_mesa and m.mestre_id=auth.uid()
      and m.npcs_mesa is not distinct from p_antes
    returning jsonb_build_object('id',m.id,'mestre_id',m.mestre_id,'npcs_mesa',m.npcs_mesa)
      into resultado;
  if not found then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  return resultado;
end $fn$;
