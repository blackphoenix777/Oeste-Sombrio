-- Proposta local posterior à COM-18A. A adesão é explícita e começa vazia.
begin;
create table com13_integridade.mesas_com19 (
  mesa uuid primary key references com13_integridade.mesas_com18(mesa) on delete cascade
);
create table com13_integridade.ferimentos_ataque (
  mesa uuid not null, resolucao uuid not null, confirmacao uuid not null unique,
  autor uuid not null, operacao_vitalidade uuid not null unique,
  origem text not null check (origem in ('ficha','instancia','cena')),
  posicao integer not null check (posicao >= 0), versao bigint not null,
  versao_final bigint not null check (versao_final = versao + 1),
  confirmado_em timestamptz not null default clock_timestamp(),
  primary key (mesa,resolucao),
  foreign key (mesa,resolucao) references com13_integridade.ataques_confirmados(mesa,operacao) on delete cascade
);
alter table com13_integridade.mesas_com19 enable row level security;
alter table com13_integridade.ferimentos_ataque enable row level security;
revoke all on com13_integridade.mesas_com19,com13_integridade.ferimentos_ataque from public,anon,authenticated,service_role;

-- O trigger de 1.4.8 recalcula todas as barras a partir da cena, inclusive as de
-- outras instâncias cuja vida já foi projetada pelo XER-06. Filtrar apenas na mesa aderente.
create function com13_integridade.status_cena_com19() returns trigger
language plpgsql security definer set search_path='' as $$
declare t public.mesa_tokens; aderente boolean;
begin
  aderente:=exists(select from com13_integridade.mesas_com19 where mesa=new.id);
  for t in select * from public.mesa_tokens where mesa_id=new.id and owner_type='creature' loop
    if aderente and exists(select from jsonb_array_elements(old.cena_ativa) anterior
      join jsonb_array_elements(new.cena_ativa) atual on atual=anterior where anterior->>'instanceId'=t.owner_ref::text)
      then continue; end if;
    perform public.atualizar_status_da_fonte(t.id);
  end loop;
  return new;
end $$;
revoke all on function com13_integridade.status_cena_com19() from public,anon,authenticated,service_role;
drop trigger status_cena_fonte on public.mesas;
create trigger status_cena_fonte after update of cena_ativa on public.mesas
  for each row execute function com13_integridade.status_cena_com19();

-- Chamador já conferiu a participação na mesa. NULL significa ausência de direito à leitura.
create function com13_integridade.vitalidade_defensor(m public.mesas, a com13_integridade.ataques_confirmados)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  t public.mesa_tokens; f public.fichas; i public.mesa_6b_instancia; st public.mesa_token_status;
  mapa uuid:=(a.resultado->>'mapa')::uuid; alvo uuid:=(a.resultado->>'alvo')::uuid;
  instancia uuid:=(a.resultado->>'instancia')::uuid; entidade jsonb; d jsonb;
  propria boolean; origem text; versao bigint; feridas jsonb; n integer;
begin
  if a.mesa is distinct from m.id or auth.uid() is null then return null; end if;
  select * into t from public.mesa_tokens where mesa_id=m.id and mapa_id=mapa and id=alvo;
  if a.defensor_uid is not null then
    select * into f from public.fichas where id=(a.resultado->>'ficha')::uuid and usuario_id=auth.uid();
    if f.id is null or com13_integridade.vinculo_6b(f,m.id,auth.uid()) is not true then return null; end if;
    -- Um titular posterior precisa de ficha, mesa e token atuais concordantes.
    if auth.uid()<>a.defensor_uid and (auth.uid()=a.ator or f.mesa_id is distinct from m.id or
       t.owner_type is distinct from 'player' or t.owner_ref is distinct from f.id or t.owner_user_id is distinct from auth.uid()) then return null; end if;
    if t.owner_type is distinct from 'player' or t.owner_ref is distinct from f.id or t.owner_user_id is distinct from auth.uid()
       or f.dados->>'tipo_ficha' is distinct from 'jogador' or f.classe in ('npc','monstro')
       or coalesce((f.dados->>'isBestiaryCustom')::boolean,false) then
      return jsonb_build_object('motivo','O vínculo original entre a ficha e o token mudou.'); end if;
    origem:='ficha'; n:=6; versao:=coalesce((f.dados->>'versao6B')::bigint,0);
    d:=case when versao=0 then com13_integridade.reconciliar_6b(f.dados) else f.dados end;
    feridas:=d->'damagedChambers';
  else
    if m.mestre_id is distinct from auth.uid() then return null; end if;
    if t.owner_type is distinct from 'creature' or t.owner_ref is distinct from instancia
       or (select count(*) from jsonb_array_elements(m.cena_ativa) e where e->>'instanceId'=instancia::text)<>1 then
      return jsonb_build_object('motivo','O token ou a instância original está indisponível.'); end if;
    select e into entidade from jsonb_array_elements(m.cena_ativa) e where e->>'instanceId'=instancia::text;
    d:=entidade->'data';
    if jsonb_typeof(d) is distinct from 'object' then
      return jsonb_build_object('motivo','A instância não possui dados de vitalidade.'); end if;
    propria:=coalesce((d#>>'{own6B,enabled}')::boolean,(entidade#>>'{own6B,enabled}')::boolean,
      (d->>'hasOwn6B')::boolean,(entidade->>'hasOwn6B')::boolean,(d->>'has-own-6b')::boolean,false);
    select * into i from public.mesa_6b_instancia where mesa_id=m.id and instance_id=instancia;
    if propria is distinct from coalesce(i.enabled,false) then
      return jsonb_build_object('motivo','O cadastro e o 6B da instância precisam de conciliação.'); end if;
    if propria then
      if (i.mapa_id is not null and i.mapa_id<>mapa) or (i.token_id is not null and i.token_id<>alvo) then
        return jsonb_build_object('motivo','O 6B próprio pertence a outro token ou mapa.'); end if;
      origem:='instancia'; versao:=i.versao; n:=cardinality(i.dados); feridas:=to_jsonb(i.bloqueados);
    else
      origem:='cena'; versao:=m.versao_cena_6b;
      select * into st from public.mesa_token_status where mesa_id=m.id and mapa_id=mapa and token_id=t.id
        and owner_type='creature' and owner_ref=instancia;
      n:=st.six_b_total; feridas:=d->'damagedChambers';
      if n is distinct from (public.resumo_status_dados(d,1)->>'six_b_total')::int then
        return jsonb_build_object('motivo','O total de vida do token diverge da cena.'); end if;
      if feridas is null and coalesce(d->'markedChambers','[]')='[]' and st.danos_bloqueados=0
         and not exists(select from jsonb_each(d) e where e.key ~ '^chamber-[0-9]+-mark$' and e.value='true') then feridas:='[]'; end if;
      if jsonb_typeof(feridas)='array' and jsonb_array_length(feridas) is distinct from st.danos_bloqueados then
        return jsonb_build_object('motivo','As posições de vida divergem do estado do token.'); end if;
    end if;
  end if;
  if n is null or n<1 or versao is null or jsonb_typeof(feridas) is distinct from 'array' then
    return jsonb_build_object('motivo','A vitalidade do defensor precisa de conciliação.'); end if;
  if exists(select from jsonb_array_elements(feridas) x where jsonb_typeof(x)<>'number' or x::text !~ '^[0-9]+$'
      or (x::text)::numeric>=n) or
      (select count(distinct x) from jsonb_array_elements(feridas) x)<>jsonb_array_length(feridas) then
    return jsonb_build_object('motivo','Há posições de vida inconsistentes.'); end if;
  return jsonb_build_object('origem',origem,'versao',versao,'total',n,'feridas',feridas,'defensor',t.display_name)
    ||case when jsonb_array_length(feridas)=n then jsonb_build_object('motivo','Todas as posições estão feridas.') else '{}' end;
exception when data_exception or sqlstate '55000' then
  return jsonb_build_object('motivo','O estado de vitalidade exige conciliação.');
end $$;

create function com13_integridade.projetar_consequencia(m public.mesas,a com13_integridade.ataques_confirmados) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c com13_integridade.ferimentos_ataque; v jsonb; item jsonb; estado text; nome text; sem_controlador boolean;
begin
    v:=com13_integridade.vitalidade_defensor(m,a);
    if v is null and (a.ator<>auth.uid() or (a.defensor_uid is not null and m.mestre_id<>auth.uid())) then return null; end if;
    select * into c from com13_integridade.ferimentos_ataque where mesa=m.id and resolucao=a.operacao;
    if a.defensor_uid is not null and auth.uid() not in (a.defensor_uid,a.ator) and
       (c.resolucao is not null and c.autor<>auth.uid() or a.resultado->>'consequencia'<>'pendente') then return null; end if;
    -- O Xerife que atacou pode acompanhar o impedimento sem receber a vitalidade da ficha.
    sem_controlador:=a.defensor_uid is not null and a.ator=auth.uid() and m.mestre_id=auth.uid() and not exists(
      select from public.mesa_tokens t join public.fichas f on f.id=t.owner_ref and f.usuario_id=t.owner_user_id
      where t.mesa_id=m.id and t.id=(a.resultado->>'alvo')::uuid and t.mapa_id=(a.resultado->>'mapa')::uuid
        and t.owner_type='player' and f.id=(a.resultado->>'ficha')::uuid and com13_integridade.vinculo_6b(f,m.id,f.usuario_id));
    estado:=case when a.resultado->>'consequencia'<>'pendente' then 'sem_dano' when c.resolucao is not null then 'confirmada'
      when sem_controlador or v ? 'motivo' then 'impedida' else 'pendente' end;
    select display_name into nome from public.mesa_tokens where mesa_id=m.id and mapa_id=(a.resultado->>'mapa')::uuid
      and id=(a.resultado->>'atacante')::uuid and (m.mestre_id=auth.uid() or visible_to_players or owner_user_id=auth.uid())
      and owner_ref=(case when a.defensor_uid is null then a.resultado->>'ficha' else a.resultado->>'instancia' end)::uuid;
    item:=jsonb_build_object('resolucao',a.operacao,'momento',a.confirmado_em,'estado',estado,'classificacao',a.resultado->'classificacao',
      'criticoPendente',a.resultado->>'classificacao'='acerto_critico','recebido',v is not null,'atacante',nome);
    if v is not null and estado in ('pendente','impedida') then item:=item||jsonb_build_object('vitalidade',v); end if;
    if sem_controlador and estado='impedida' then item:=item||jsonb_build_object('motivo','Vínculo do defensor indisponível.'); end if;
    if c.autor=auth.uid() and v ? 'origem' then item:=item||jsonb_build_object('confirmacao',c.confirmacao); end if;
  return item;
end $$;
revoke all on function com13_integridade.projetar_consequencia(public.mesas,com13_integridade.ataques_confirmados) from public,anon,authenticated,service_role;

create function public.listar_consequencias_ataque(p_mesa uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; a com13_integridade.ataques_confirmados; c com13_integridade.ferimentos_ataque;
  itens jsonb:='[]'; item jsonb; v jsonb; estado text; nome text; sem_controlador boolean;
begin
  if auth.uid() is null or com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) is not true then
    raise exception 'Mesa indisponível' using errcode='42501'; end if;
  if not exists(select from com13_integridade.mesas_com19 where mesa=p_mesa) then
    return jsonb_build_object('ativo',false,'itens','[]'::jsonb); end if;
  select * into strict m from public.mesas where id=p_mesa;
  for a in select * from com13_integridade.ataques_confirmados where mesa=p_mesa and
     (ator=auth.uid() or defensor_uid=auth.uid() or (defensor_uid is null and m.mestre_id=auth.uid()) or
       (defensor_uid is not null and exists(select from public.fichas f where f.id=(resultado->>'ficha')::uuid
          and f.usuario_id=auth.uid() and f.mesa_id=p_mesa)))
     order by confirmado_em desc,operacao loop
    item:=com13_integridade.projetar_consequencia(m,a);
    if item is not null then itens:=itens||jsonb_build_array(item); end if;
  end loop;
  return jsonb_build_object('ativo',true,'itens',itens);
end $$;

create function public.confirmar_consequencia_ataque(p_mesa uuid,p_resolucao uuid,p_confirmacao uuid,p_origem text,p_versao bigint,p_posicao integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; a com13_integridade.ataques_confirmados; c com13_integridade.ferimentos_ataque;
  v jsonb; x jsonb; nova bigint; instancia uuid; ficha uuid; alvo uuid; mapa uuid; idx integer; interno uuid;
begin
  if auth.uid() is null or com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) is not true then
    raise exception 'Mesa indisponível' using errcode='42501'; end if;
  if p_confirmacao is null or p_resolucao is null or p_origem is null or p_versao is null or p_posicao is null then
    raise exception 'Pedido incompleto' using errcode='22023'; end if;
  select * into strict m from public.mesas where id=p_mesa for update nowait;
  if m.mestre_id<>auth.uid() then
    perform from public.membros_mesa where mesa_id=p_mesa and usuario_id=auth.uid() for share nowait;
    if not found then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  end if;
  perform from com13_integridade.mesas_com19 where mesa=p_mesa for share nowait;
  if not found then raise exception 'Confirmação dividida inativa' using errcode='55000'; end if;
  select * into a from com13_integridade.ataques_confirmados where mesa=p_mesa and operacao=p_resolucao for share nowait;
  if not found or (a.defensor_uid is null and m.mestre_id is distinct from auth.uid()) or
     (a.defensor_uid is not null and not exists(select from public.fichas f where f.id=(a.resultado->>'ficha')::uuid and f.usuario_id=auth.uid())) then
    raise exception 'Consequência indisponível' using errcode='42501'; end if;
  alvo:=(a.resultado->>'alvo')::uuid; mapa:=(a.resultado->>'mapa')::uuid;
  instancia:=(a.resultado->>'instancia')::uuid; ficha:=(a.resultado->>'ficha')::uuid;
  perform from public.mesa_tokens where id=alvo and mesa_id=p_mesa and mapa_id=mapa for share nowait;
  if a.defensor_uid is not null then
    perform from public.fichas where id=ficha for update nowait;
  else
    perform from public.mesa_6b_instancia where mesa_id=p_mesa and instance_id=instancia for update nowait;
    perform from public.mesa_token_status where mesa_id=p_mesa and token_id=alvo for update nowait;
  end if;
  v:=com13_integridade.vitalidade_defensor(m,a);
  if v is null then raise exception 'Defensor indisponível' using errcode='42501'; end if;
  if a.resultado->>'consequencia' is distinct from 'pendente' or coalesce(a.resultado->>'classificacao','') not in ('acerto','acerto_critico') then
    raise exception 'O resultado não autoriza ferimento' using errcode='55000'; end if;
  select * into c from com13_integridade.ferimentos_ataque where mesa=p_mesa and resolucao=p_resolucao;
  if found then
    if c.autor<>auth.uid() or not (v ? 'origem') or (c.confirmacao,c.origem,c.versao,c.posicao)
      is distinct from (p_confirmacao,p_origem,p_versao,p_posicao) then raise exception 'Consequência já confirmada' using errcode='PT409'; end if;
    return jsonb_build_object('resolucao',c.resolucao,'confirmacao',c.confirmacao,'versao',c.versao_final);
  end if;
  if v ? 'motivo' or v->>'origem' is distinct from p_origem or (v->>'versao')::bigint is distinct from p_versao
     or p_posicao not between 0 and (v->>'total')::int-1 or v->'feridas' @> jsonb_build_array(p_posicao) then
    raise exception 'Escolha desatualizada. Releia a vitalidade e escolha uma posição intacta.' using errcode='PT409'; end if;
  -- O recibo interno nunca é escolhido pelo cliente nem reaproveitado de dano avulso.
  interno:=gen_random_uuid();
  case p_origem
    when 'ficha' then
      x:=public.operar_6b_individual(p_mesa,ficha,p_versao,interno,'DANO',array[p_posicao]); nova:=(x->>'versao')::bigint;
    when 'instancia' then
      x:=xerife_6b.aplicar_dano_instancia(p_mesa,instancia,p_versao,1,array[p_posicao],interno::text); nova:=(x->>'versao')::bigint;
    when 'cena' then
      select (ord-1)::int into strict idx from jsonb_array_elements(m.cena_ativa) with ordinality n(e,ord)
        where e->>'instanceId'=instancia::text;
      m.cena_ativa:=jsonb_set(m.cena_ativa,array[idx::text,'data','damagedChambers'],v->'feridas'||jsonb_build_array(p_posicao));
      nova:=public.salvar_cena_6b(p_mesa,mapa,p_versao,interno,m.cena_ativa,instancia,alvo);
      if not exists(select from public.mesa_token_status where token_id=alvo and mesa_id=p_mesa
         and mapa_id=mapa and owner_ref=instancia and six_b_total=(v->>'total')::int
         and danos_bloqueados=jsonb_array_length(v->'feridas')+1) then
        raise exception 'A vitalidade projetada divergiu da cena' using errcode='PT409'; end if;
    else raise exception 'Origem incompatível' using errcode='PT409';
  end case;
  if nova is distinct from p_versao+1 then raise exception 'Versão final inconsistente' using errcode='PT409'; end if;
  insert into com13_integridade.ferimentos_ataque(mesa,resolucao,confirmacao,autor,operacao_vitalidade,origem,posicao,versao,versao_final)
    values(p_mesa,p_resolucao,p_confirmacao,auth.uid(),interno,p_origem,p_posicao,p_versao,nova);
  insert into public.mesa_combate_sinais(mesa_id) values(p_mesa)
    on conflict(mesa_id) do update set revisao=public.mesa_combate_sinais.revisao+1;
  return jsonb_build_object('resolucao',p_resolucao,'confirmacao',p_confirmacao,'versao',nova);
exception when lock_not_available then raise exception 'Recurso ocupado. Reconcilie o pedido.' using errcode='PT409';
when unique_violation then raise exception 'Identificador de confirmação já utilizado' using errcode='PT409';
end $$;
revoke all on function com13_integridade.vitalidade_defensor(public.mesas,com13_integridade.ataques_confirmados),
  public.listar_consequencias_ataque(uuid),public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,integer) from public,anon,authenticated,service_role;
grant execute on function public.listar_consequencias_ataque(uuid),public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,integer) to authenticated;
commit;
