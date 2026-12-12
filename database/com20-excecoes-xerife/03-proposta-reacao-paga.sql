-- Posterior à proposta de intervenções e ao núcleo COM-18A revisado.
begin;
-- O controlador histórico continua executando a aprovação e seu débito.
alter function public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,int,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,int,bigint,bigint,text) set schema com13_integridade;
revoke all on function com13_integridade.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,int,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,int,bigint,bigint,text) from public,anon,authenticated,service_role;
create or replace function com13_integridade.debitar_oportunidade_ataque(
  mesa uuid, combate uuid, atacante uuid, operacao uuid, oportunidade text,
  alvo uuid, mapa uuid, rodada integer, versao_combate bigint, versao_acao bigint
) returns jsonb language sql volatile security invoker set search_path='' as $$
  select com13_integridade.gerenciar_reacao_combate(mesa,combate,atacante,'execute_opportunity_reaction',operacao::text||'-opp',
    p_opportunity_id=>oportunidade,p_target_token_id=>alvo,p_mapa_id=>mapa,p_round=>rodada,
    p_expected_combat_version=>versao_combate,p_expected_action_version=>versao_acao)
$$;

CREATE OR REPLACE FUNCTION public.gerenciar_reacao_combate(
  p_mesa_id uuid,
  p_combate_id uuid,
  p_token_id uuid,
  p_operacao text,
  p_op_id text,
  p_action_type text DEFAULT 'reacao',
  p_cost integer DEFAULT NULL,
  p_opportunity_id text DEFAULT NULL,
  p_request_id text DEFAULT NULL,
  p_target_token_id uuid DEFAULT NULL,
  p_reach_meters numeric DEFAULT NULL,
  p_range_confirmed boolean DEFAULT false,
  p_passive_skill text DEFAULT NULL,
  p_passive_skill_required boolean DEFAULT NULL,
  p_passive_skill_confirmed boolean DEFAULT false,
  p_trigger_label text DEFAULT NULL,
  p_mapa_id uuid DEFAULT NULL,
  p_round integer DEFAULT NULL,
  p_expected_combat_version bigint DEFAULT NULL,
  p_expected_action_version bigint DEFAULT NULL,
  p_justificativa text DEFAULT NULL
) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas;
begin
  if lower(btrim(p_operacao))='execute_opportunity_reaction' then
    select * into m from public.mesas where id=p_mesa_id
      and com13_integridade.usuario_na_mesa(p_mesa_id,auth.uid()) for update nowait;
    if not found then raise exception 'Mesa indisponível' using errcode='42501'; end if;
    if exists(select from com13_integridade.mesas_com18 where mesa=p_mesa_id) and exists(
      select from jsonb_array_elements(m.combate_ativo->'oportunidades_reacao') e
      where e->>'opportunityId'=btrim(p_opportunity_id) and e->>'combatantId'=p_token_id::text
        and e->>'actionType'='ataque_oportunidade' and e->>'status'='open'
    ) then raise exception 'Prepare o ataque de oportunidade na mesa.' using errcode='55000'; end if;
  end if;
  if lower(btrim(p_operacao))='approve_early_reaction' and exists(select from com13_integridade.mesas_com20 where mesa=p_mesa_id) then
    select * into m from public.mesas where id=p_mesa_id and mestre_id=auth.uid() for update nowait;
    if not found then raise exception 'Aprovação exclusiva do Xerife' using errcode='42501'; end if;
    if exists(select from jsonb_array_elements(m.combate_ativo->'solicitacoes_reacao') e where e->>'requestId'=btrim(p_request_id)
      and e->>'status'='pending' and e->>'actionType'='ataque_oportunidade') then
      raise exception 'Selecione um alvo e aprove como ataque' using errcode='55000'; end if;
  end if;
  return com13_integridade.gerenciar_reacao_combate(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_opportunity_id,p_request_id,p_target_token_id,p_reach_meters,p_range_confirmed,p_passive_skill,p_passive_skill_required,p_passive_skill_confirmed,p_trigger_label,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_justificativa);
end $$;
revoke all on function public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,int,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,int,bigint,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,int,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,int,bigint,bigint,text) to authenticated;

create table com13_integridade.intencoes_reacao (
  intencao uuid primary key, mesa uuid not null references public.mesas(id) on delete cascade,
  combate uuid not null, mapa uuid not null, rodada int not null, token uuid not null, entidade uuid not null,
  alvo uuid not null, entidade_alvo uuid not null, aprovador uuid not null, controlador uuid not null, solicitacao text not null,
  reserva text not null, custo int not null check(custo>0), oportunidade boolean not null, pedido jsonb not null,
  resposta jsonb not null, resolucao uuid, unique(mesa,combate,rodada,solicitacao),unique(mesa,combate,rodada,reserva),unique(mesa,resolucao),
  foreign key(mesa,resolucao) references com13_integridade.ataques_confirmados(mesa,operacao) on delete cascade deferrable initially deferred
);
alter table com13_integridade.intencoes_reacao enable row level security;
revoke all on com13_integridade.intencoes_reacao from public,anon,authenticated,service_role;

create function public.reconciliar_pedido_painel(p_mesa uuid,p_op uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare confirmado boolean;
begin
  perform from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
  if not found then raise exception 'Painel exclusivo do Xerife' using errcode='42501'; end if;
  if p_op is null then raise exception 'Pedido inválido' using errcode='22023'; end if;
  if not exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then
    raise exception 'Painel inativo' using errcode='55000'; end if;
  confirmado:=exists(select from com13_integridade.intervencoes where mesa=p_mesa and xerife=auth.uid() and operacao=p_op)
    or exists(select from com13_integridade.intencoes_reacao where mesa=p_mesa and aprovador=auth.uid() and intencao=p_op);
  if not confirmado then
    insert into com13_integridade.pedidos_painel_encerrados(mesa,xerife,operacao)
      values(p_mesa,auth.uid(),p_op) on conflict do nothing;
  end if;
  return jsonb_build_object('operacao',p_op,'confirmado',confirmado);
exception when lock_not_available then raise exception 'Recurso ocupado. Reconcilie a operação.' using errcode='PT409';
end $$;
revoke all on function public.reconciliar_pedido_painel(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reconciliar_pedido_painel(uuid,uuid) to authenticated;

create function public.aprovar_reacao_ataque(p_mesa uuid,p_combate uuid,p_mapa uuid,p_rodada int,p_token uuid,p_alvo uuid,
 p_solicitacao text,p_intencao uuid,p_vcombate bigint,p_vacao bigint) returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; i com13_integridade.intencoes_reacao; req jsonb; opp jsonb; ret jsonb; a public.mesa_tokens; t public.mesa_tokens;
  pedido jsonb:=jsonb_build_array(p_mesa,p_combate,p_mapa,p_rodada,p_token,p_alvo,p_solicitacao,p_intencao,p_vcombate,p_vacao);
begin
  select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
  if not found then raise exception 'Aprovação exclusiva do Xerife' using errcode='42501'; end if;
  if not exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then raise exception 'Protocolo inativo' using errcode='55000'; end if;
  if exists(select from com13_integridade.pedidos_painel_encerrados where mesa=p_mesa and xerife=auth.uid() and operacao=p_intencao) then
    raise exception 'Pedido encerrado na reconciliação' using errcode='PT409'; end if;
  select * into i from com13_integridade.intencoes_reacao where intencao=p_intencao;
  if found then
    if i.pedido<>pedido or i.aprovador<>auth.uid() then raise exception 'Intenção divergente' using errcode='PT409'; end if;
    return i.resposta;
  end if;
  if p_intencao is null or p_vcombate is null or p_vacao is null or m.combate_ativo->>'id' is distinct from p_combate::text
     or m.combate_ativo->>'mapa_id' is distinct from p_mapa::text or (m.combate_ativo->>'round')::int is distinct from p_rodada then
    raise exception 'Contexto obsoleto' using errcode='PT409'; end if;
  select * into a from public.mesa_tokens where id=p_token and mesa_id=p_mesa and mapa_id=p_mapa for share nowait;
  select * into t from public.mesa_tokens where id=p_alvo and mesa_id=p_mesa and mapa_id=p_mapa for share nowait;
  if a.id is null or t.id is null or a.owner_type=t.owner_type or a.owner_ref=t.owner_ref or
     not exists(select from jsonb_array_elements(m.combate_ativo->'ordem') e where e->>'token_id'=p_alvo::text and e->>'owner_ref'=t.owner_ref::text
       and (a.owner_type='creature' or (t.visible_to_players and e->>'visible_to_players'='true'))) then
    raise exception 'Alvo incompatível' using errcode='PT409'; end if;
  select e into req from jsonb_array_elements(m.combate_ativo->'solicitacoes_reacao') e where e->>'requestId'=p_solicitacao and e->>'combatantId'=a.id::text;
  if req->>'status' is distinct from 'pending' or coalesce(req->>'actionType','') not in ('reacao','ataque_oportunidade') then
    raise exception 'Aprovação anterior ou solicitação incompatível' using errcode='PT409'; end if;
  if req->>'opportunityId' is not null then
    select e into opp from jsonb_array_elements(m.combate_ativo->'oportunidades_reacao') e where e->>'opportunityId'=req->>'opportunityId'
      and e->>'combatantId'=a.id::text and (e->>'targetTokenId' is null or e->>'targetTokenId'=t.id::text);
    if opp is null or (opp->'passiveSkillRequired'='true' and opp->'passiveSkillConfirmedByGm' is distinct from 'true'::jsonb) then
      raise exception 'Incompatível com a oportunidade' using errcode='PT409'; end if;
  end if;
  ret:=com13_integridade.gerenciar_reacao_combate(p_mesa,p_combate,p_token,'approve_early_reaction',p_intencao::text,
    p_request_id=>p_solicitacao,p_mapa_id=>p_mapa,p_round=>p_rodada,p_expected_combat_version=>p_vcombate,p_expected_action_version=>p_vacao);
  if ret#>>'{result,status}' is distinct from 'approved' or ret#>'{result,idempotentReplay}' is distinct from 'false'::jsonb then
    raise exception 'A aprovação não gerou um débito novo' using errcode='PT409'; end if;
  insert into com13_integridade.intencoes_reacao(intencao,mesa,combate,mapa,rodada,token,entidade,alvo,entidade_alvo,aprovador,controlador,solicitacao,
    reserva,custo,oportunidade,pedido,resposta) values(p_intencao,p_mesa,p_combate,p_mapa,p_rodada,p_token,a.owner_ref,p_alvo,t.owner_ref,
    auth.uid(),case when a.owner_type='player' then a.owner_user_id else m.mestre_id end,p_solicitacao,ret#>>'{result,reservationId}',(ret#>>'{result,cost}')::int,req->>'actionType'='ataque_oportunidade',pedido,ret);
  return ret;
exception when lock_not_available or unique_violation then raise exception 'Aprovação concorrente' using errcode='PT409';
end $$;

create function public.reacoes_pagas_ataque(p_mesa uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('intencao',i.intencao,'token',i.token,'alvo',i.alvo,'custo',i.custo,
      'combate',i.combate,'rodada',i.rodada,'oportunidade',i.oportunidade)),'[]')
  from com13_integridade.intencoes_reacao i join public.mesas m on m.id=i.mesa
  join public.mesa_tokens a on a.id=i.token and a.mesa_id=i.mesa and a.mapa_id=i.mapa and a.owner_ref=i.entidade
  join public.mesa_tokens t on t.id=i.alvo and t.mesa_id=i.mesa and t.mapa_id=i.mapa and t.owner_ref=i.entidade_alvo
  where i.mesa=p_mesa and i.controlador=auth.uid() and i.resolucao is null and com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) and m.combate_ativo->>'ativo'='true'
    and m.combate_ativo->>'id'=i.combate::text and m.combate_ativo->>'round'=i.rodada::text
    and ((a.owner_type='player' and a.owner_user_id=auth.uid() and t.visible_to_players and exists(select from jsonb_array_elements(m.combate_ativo->'ordem') e
          where e->>'token_id'=t.id::text and e->>'visible_to_players'='true'))
      or (a.owner_type='creature' and m.mestre_id=auth.uid()))
$$;

create or replace function com13_integridade.comprometer_reacao_paga(p_mesa uuid,p_op uuid,p_pedido jsonb,p_item jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare i com13_integridade.intencoes_reacao; m public.mesas; l jsonb;
begin
  select * into m from public.mesas where id=p_mesa;
  select * into i from com13_integridade.intencoes_reacao where intencao=(p_pedido->>'intencao')::uuid and mesa=p_mesa for update nowait;
  if not found or i.controlador is distinct from auth.uid() or i.resolucao is not null or (i.combate::text,i.mapa::text,i.rodada::text,i.token::text,i.alvo::text)
    is distinct from (p_pedido->>'combate',p_pedido->>'mapa',p_pedido->>'rodada',p_pedido->>'atacante',p_pedido->>'alvo')
    or i.entidade::text is distinct from p_item->>'owner_ref' or not exists(select from public.mesa_tokens where id=i.alvo and owner_ref=i.entidade_alvo)
    or (i.oportunidade and p_pedido->>'modalidade'<>'corpo_a_corpo') then raise exception 'Intenção indisponível' using errcode='PT409'; end if;
  if not exists(
    select from jsonb_array_elements(m.combate_ativo->'solicitacoes_reacao') r where r->>'requestId'=i.solicitacao and r->>'status'='approved'
     and r->>'resolutionOpId'=i.intencao::text and r->>'consumedReservationId'=i.reserva and r->>'resolvedByUserId'=i.aprovador::text) then
    raise exception 'Autorização expirada ou ausente na rodada' using errcode='PT409'; end if;
  select e into l from jsonb_array_elements(p_item#>'{action_state,ledger}') e where e->>'reservationId'=i.reserva and e->>'status'='committed'
    and e->>'requestId'=i.solicitacao and e->>'finalOpId'=i.intencao::text and e->>'authorizedByGm'='true' and (e->>'cost')::int=i.custo;
  if l is null then raise exception 'Débito sem vínculo' using errcode='PT409'; end if;
  update com13_integridade.intencoes_reacao set resolucao=p_op where intencao=i.intencao;
  return l||jsonb_build_object('idempotentReplay',false);
end $$;
revoke all on function public.aprovar_reacao_ataque(uuid,uuid,uuid,int,uuid,uuid,text,uuid,bigint,bigint),public.reacoes_pagas_ataque(uuid),
 com13_integridade.comprometer_reacao_paga(uuid,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.aprovar_reacao_ataque(uuid,uuid,uuid,int,uuid,uuid,text,uuid,bigint,bigint),public.reacoes_pagas_ataque(uuid) to authenticated;
commit;
