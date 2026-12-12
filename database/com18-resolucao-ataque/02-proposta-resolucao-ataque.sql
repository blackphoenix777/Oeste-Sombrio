-- Proposta local, posterior às duas propostas do BL-COM-03. Nenhuma mesa aderente por padrão.
begin;

create table com13_integridade.mesas_com18 (
  mesa uuid primary key references com13_integridade.mesas_6b_ativo(mesa_id) on delete cascade
);
alter table com13_integridade.mesas_com18 add column automacao text not null default 'ativa'
 check(automacao in ('ativa','drenando','suspensa')), add column revisao bigint not null default 0;
create table com13_integridade.ataques_confirmados (
  mesa uuid not null references public.mesas(id) on delete cascade,
  operacao uuid not null,
  ator uuid not null,
  defensor_uid uuid,
  pedido jsonb not null,
  resultado jsonb not null,
  confirmado_em timestamptz not null default clock_timestamp(),
  primary key (mesa,operacao)
);
create index ataques_confirmados_ator on com13_integridade.ataques_confirmados(mesa,ator,confirmado_em desc);
create index ataques_confirmados_defensor on com13_integridade.ataques_confirmados(mesa,defensor_uid,confirmado_em desc) where defensor_uid is not null;
create index ataques_confirmados_mesa on com13_integridade.ataques_confirmados(mesa,confirmado_em desc);
alter table com13_integridade.mesas_com18 enable row level security;
alter table com13_integridade.ataques_confirmados enable row level security;
revoke all on com13_integridade.mesas_com18,com13_integridade.ataques_confirmados from public,anon,authenticated,service_role;

-- Rejeição da cauda do byte aleatório evita o viés do operador módulo.
create function com13_integridade.dado_ataque(lados integer) returns integer
language plpgsql volatile strict set search_path='' as $$
declare b integer;
begin
  if lados not in (4,6,8,10,12) then raise exception 'Dado incompatível' using errcode='22023'; end if;
  loop
    b:=get_byte(uuid_send(gen_random_uuid()),0);
    if b < 256 - mod(256,lados) then return 1+mod(b,lados); end if;
  end loop;
end $$;

create function com13_integridade.classificar_ataque(margem integer, inicial integer, explodiu boolean)
returns text language sql immutable strict set search_path='' as $$
  select case when explodiu and margem>=10 then 'acerto_critico'
              when inicial=1 and margem<=-10 then 'falha_critica'
              when margem>=0 then 'acerto' else 'falha' end
$$;

-- Lê as faces separadamente. Apenas a perícia treinada repete o máximo.
create function com13_integridade.rolar_componente(lados integer, explosivo boolean)
returns jsonb language plpgsql volatile strict set search_path='' as $$
declare face integer; faces integer[]:='{}'; soma integer:=0;
begin
  loop
    face:=com13_integridade.dado_ataque(lados);
    faces:=array_append(faces,face);
    soma:=soma+face;
    exit when not explosivo or face<>lados;
  end loop;
  return jsonb_build_object('lados',lados,'faces',faces,'total',soma);
end $$;

create function public.ler_resolucao_ataque(p_mesa uuid,p_op uuid default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare uid uuid:=auth.uid(); xerife boolean; r com13_integridade.ataques_confirmados;
begin
  if uid is null or not coalesce(com13_integridade.usuario_na_mesa(p_mesa,uid),false) then
    raise exception 'Mesa indisponível' using errcode='42501';
  end if;
  select mestre_id=uid into xerife from public.mesas where id=p_mesa;
  select * into r from com13_integridade.ataques_confirmados
    where mesa=p_mesa and (p_op is null or operacao=p_op) and (xerife or ((ator=uid and defensor_uid is null or defensor_uid=uid) and exists(
      select from public.fichas f where f.id=(resultado->>'ficha')::uuid and com13_integridade.vinculo_6b(f,p_mesa,uid))))
    order by confirmado_em desc,operacao limit 1;
  return jsonb_build_object('ativo',exists(select from com13_integridade.mesas_com18 where mesa=p_mesa),
    'resultado',case when r.operacao is not null then
       jsonb_build_object('operacao',r.operacao,'confirmadoEm',r.confirmado_em,'estado','confirmado') ||
       case when xerife then r.resultado
            when r.defensor_uid=uid then jsonb_build_object('perspectiva','defensor','alvo',r.resultado->'alvo',
              'rodada',r.resultado->'rodada','combate',r.resultado->'combate','classificacao',r.resultado->'classificacao',
              'consequencia',r.resultado->'consequencia')
            else r.resultado - array['defesa','margem','interrupcao','versaoDefensor','efeitosConsumidos'] end end);
end $$;

-- Conserva a entrada legada nas demais mesas. Na mesa COM-18 o custo de ataque
-- individual só pode ser invocado pelo produtor privado do resultado.
alter function public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)
  set schema com13_integridade;
revoke all on function com13_integridade.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)
  from public,anon,authenticated,service_role;
create function public.operar_6b_individual(p_mesa uuid,p_ficha uuid,p_versao bigint,p_op uuid,p_tipo text,p_indices integer[],
 p_combate uuid default null,p_token uuid default null,p_rodada integer default null,p_versao_acao bigint default null,p_args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_tipo='ATAQUE' then
    if auth.uid() is null or not coalesce(com13_integridade.usuario_na_mesa(p_mesa,auth.uid()),false) then
      raise exception 'Mesa indisponível' using errcode='42501';
    end if;
    perform from public.mesas where id=p_mesa for update nowait;
    if exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then
      raise exception 'Prepare o ataque na mesa para obter o resultado confirmado.' using errcode='55000';
    end if;
  end if;
  return com13_integridade.operar_6b_individual(p_mesa,p_ficha,p_versao,p_op,p_tipo,p_indices,
    p_combate,p_token,p_rodada,p_versao_acao,p_args);
end $$;

-- O disparo individual aderente consome sua mira somente junto ao resultado.
alter function public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)
  set schema com13_integridade;
revoke all on function com13_integridade.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)
  from public,anon,authenticated,service_role;
create function public.gerenciar_mira_combate(p_mesa_id uuid,p_combate_id uuid,p_token_id uuid,p_operacao text,p_op_id text,
 p_weapon_category text default null,p_weapon_id text default null,p_weapon_name text default null,p_has_scope boolean default false,
 p_elevated_position boolean default false,p_target_token_id uuid default null,p_roll_meta jsonb default null,p_mapa_id uuid default null,
 p_round integer default null,p_expected_combat_version bigint default null,p_expected_action_version bigint default null,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if lower(btrim(p_operacao))='consume' and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa_id)
     and exists(select from public.mesa_tokens where mesa_id=p_mesa_id and id=p_token_id and (owner_type='player' or owner_type='creature')
       and (owner_user_id=auth.uid() or public.is_mestre_da_mesa(p_mesa_id))) then
    raise exception 'Resolva o disparo preparado para consumir a mira.' using errcode='55000';
  end if;
  return com13_integridade.gerenciar_mira_combate(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,
    p_weapon_category,p_weapon_id,p_weapon_name,p_has_scope,p_elevated_position,p_target_token_id,p_roll_meta,
    p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_reason);
end $$;
revoke all on function public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)
  from public,anon,authenticated,service_role;
grant execute on function public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)
  to authenticated;

-- Defesa distribuída na ficha. Divergências com a projeção salva exigem conciliação.
create function com13_integridade.defesa_jogador(d jsonb) returns integer
language plpgsql immutable strict set search_path='' as $$
declare pos integer; base integer:=0; selecao integer[]; bonus integer; carga integer; capacidade integer;
begin
  selecao:=com13_integridade.indices_6b(coalesce(d->'defenseIndices6B','[3,4,5]'));
  if cardinality(selecao)<>3 or d->'hasPerformedInitialReload' is distinct from 'true'::jsonb
     or coalesce(d->>'defesa','') !~ '^-?[0-9]{1,6}$' or d->'freeEdit'='true'::jsonb then
    raise exception 'Distribuição de Defesa não confirmada' using errcode='55000'; end if;
  foreach pos in array selecao loop
    if coalesce(d->>('chamber-'||pos),'') !~ '^[0-9]{1,5}$' or
       (d->>('chamber-'||pos))::int > (d->'originalChambers'->>pos)::int or d->'originalChambers'->>pos is null then
      raise exception 'Valor efetivo de Defesa inválido' using errcode='55000'; end if;
    base:=base+(d->>('chamber-'||pos))::int;
  end loop;
  select coalesce(sum((b->>'flatValue')::int),0) into bonus from jsonb_array_elements(coalesce(d->'activeBuffs','[]')) b
    where b->>'tipo_efeito'='buff_defesa' and jsonb_typeof(b->'flatValue')='number';
  select 2+2*count(*) into capacidade from unnest(array[4,6,8,10,12]) n where d->('pericia-atletismo-d'||n)='true';
  select coalesce(sum(greatest(1,coalesce((i->>'qty')::int,1))),0) into carga from jsonb_array_elements(coalesce(d->'inventoryItems','[]')) i
    where coalesce(nullif(i->>'storageLocation',''),'solto')='solto' and coalesce(i->>'listId','')<>'animais'
    and lower(coalesce(i->>'name','')) not in ('águia','aguia','coruja','cavalo','cabra','vaca')
    and not (coalesce(i->>'equipped','false')='true' and lower(coalesce(i->>'name','')) ~ '^(alforjes?|sela|barda)( |$)');
  base:=base+bonus-case when carga>capacidade then 5 else 0 end;
  if base<>(d->>'defesa')::integer then raise exception 'Defesa efetiva exige conciliação' using errcode='55000'; end if;
  return base;
end $$;

-- Gramática do dano de arma: somas de dados e ajuste inteiro final, mínimo um.
create function com13_integridade.rolar_arma(expressao text) returns jsonb
language plpgsql volatile strict set search_path='' as $$
declare expr text:=regexp_replace(lower(expressao),'[[:space:]]','','g'); termo text[]; faces integer[]:='{}';
  lados integer[]:='{}'; ajuste integer:=0; soma integer:=0; n integer; face integer; final text[];
begin
  expr:=regexp_replace(expr,'\(min1\)$','');
  if length(expr)>80 or expr !~ '^([1-9][0-9]?)?d(4|6|8|10|12)(\+([1-9][0-9]?)?d(4|6|8|10|12))*([+-][0-9]{1,3})?$' then
    raise exception 'Expressão de arma sem contrato' using errcode='55000'; end if;
  final:=regexp_match(expr,'([+-][0-9]+)$');
  ajuste:=coalesce(final[1]::int,0);
  for termo in select regexp_matches(expr,'([0-9]*)d(4|6|8|10|12)','g') loop
    n:=coalesce(nullif(termo[1],'')::int,1);
    if cardinality(faces)+n>32 then raise exception 'Quantidade de dados incompatível' using errcode='22023'; end if;
    for i in 1..n loop
      face:=com13_integridade.dado_ataque(termo[2]::int);
      soma:=soma+face; faces:=array_append(faces,face); lados:=array_append(lados,termo[2]::int);
    end loop;
  end loop;
  return jsonb_build_object('expressao',expr,'faces',faces,'ladosPorFace',lados,'ajuste',ajuste,'total',greatest(1,soma+ajuste));
end $$;

revoke all on function com13_integridade.defesa_jogador(jsonb),com13_integridade.rolar_arma(text) from public,anon,authenticated,service_role;

create function com13_integridade.comprometer_6b_xerife(p_mesa uuid,mapa uuid,token public.mesa_tokens,
  fonte text,versao_esperada bigint,indices integer[],p_op uuid) returns jsonb
language plpgsql volatile set search_path='' as $$
declare instancia6b public.mesa_6b_instancia; recurso jsonb; valores jsonb;
begin
  if fonte not in ('instancia','aberto') or fonte is null or token.owner_type<>'creature' or
     token.mesa_id is distinct from p_mesa or token.mapa_id is distinct from mapa then
    raise exception 'Origem do recurso incompatível' using errcode='42501'; end if;
    if fonte='instancia' then
      select * into strict instancia6b from public.mesa_6b_instancia where mesa_id=p_mesa and instance_id=token.owner_ref for update nowait;
      if not instancia6b.enabled or (instancia6b.mapa_id is not null and instancia6b.mapa_id<>mapa)
         or (instancia6b.token_id is not null and instancia6b.token_id<>token.id) then
        raise exception '6B de instância incompatível' using errcode='PT409'; end if;
      recurso:=public.consumir_6b_instancia(p_mesa,token.owner_ref,versao_esperada,indices,p_op::text);
      if recurso->'idempotentReplay' is distinct from 'false'::jsonb then raise exception 'Consumo anterior' using errcode='PT409'; end if;
      valores:=recurso->'consumedValues';
    else
      if cardinality(indices)>0 then
        -- O recibo do ataque cobre este consumo interno na mesma transação.
        recurso:=xerife_6b.consumir(p_mesa,'aberto',versao_esperada,indices);
      else
        recurso:=public.ler_6b_xerife(p_mesa,'aberto');
        if (recurso->>'versao')::bigint is distinct from versao_esperada then
          raise exception '6B Aberto alterado' using errcode='PT409'; end if;
      end if;
      select coalesce(jsonb_agg(recurso->'resultados'->n order by ord),'[]') into valores from unnest(indices) with ordinality x(n,ord);
    end if;
  return jsonb_build_object('versao',recurso->'versao','valores',valores);
end $$;
revoke all on function com13_integridade.comprometer_6b_xerife(uuid,uuid,public.mesa_tokens,text,bigint,integer[],uuid)
  from public,anon,authenticated,service_role;

-- O uid de um bônus representa uma aplicação. Uma aplicação posterior recebe outro uid.
create index ataques_efeitos_ficha on com13_integridade.ataques_confirmados ((resultado->>'ficha'))
  where resultado->>'fonte'='ficha' and resultado->'efeitosConsumidos'<>'[]'::jsonb;
create function com13_integridade.proteger_efeito_gasto() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (new.dados->'activeBuffs') is distinct from (old.dados->'activeBuffs') and exists(
    select from jsonb_array_elements(coalesce(new.dados->'activeBuffs','[]')) b
    join com13_integridade.ataques_confirmados r on r.resultado->>'ficha'=new.id::text and r.resultado->>'fonte'='ficha'
      and r.resultado->'efeitosConsumidos'<>'[]'::jsonb and (r.resultado->'efeitosConsumidos') ? (b->>'id')
  ) then raise exception 'Efeito de ataque já consumido. Reabra a ficha.' using errcode='PT409'; end if;
  return new;
end $$;
revoke all on function com13_integridade.proteger_efeito_gasto() from public,anon,authenticated,service_role;
create trigger com18_efeitos_gastos before update of dados on public.fichas
  for each row execute function com13_integridade.proteger_efeito_gasto();

-- Substituído pela proposta COM-20 após a instalação do controlador de intenções.
create function com13_integridade.comprometer_reacao_paga(p_mesa uuid,p_op uuid,p_pedido jsonb,p_item jsonb)
returns jsonb language plpgsql set search_path='' as $$begin
  raise exception 'Reação paga sem contrato de intenção' using errcode='55000';
end $$;
revoke all on function com13_integridade.comprometer_reacao_paga(uuid,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;

-- Entrada interna do resolvedor. COM-20 move o controlador histórico ao schema privado.
create function com13_integridade.debitar_oportunidade_ataque(
  mesa uuid, combate uuid, atacante uuid, operacao uuid, oportunidade text,
  alvo uuid, mapa uuid, rodada integer, versao_combate bigint, versao_acao bigint
) returns jsonb language sql volatile security invoker set search_path='' as $$
  select public.gerenciar_reacao_combate(mesa,combate,atacante,'execute_opportunity_reaction',operacao::text||'-opp',
    p_opportunity_id=>oportunidade,p_target_token_id=>alvo,p_mapa_id=>mapa,p_round=>rodada,
    p_expected_combat_version=>versao_combate,p_expected_action_version=>versao_acao)
$$;
revoke all on function com13_integridade.debitar_oportunidade_ataque(uuid,uuid,uuid,uuid,text,uuid,uuid,integer,bigint,bigint)
  from public,anon,authenticated,service_role;

-- Pontos de extensão da criatura. A proposta 7 fornece o estado privado confirmado.
create function com13_integridade.regra_instancia_ataque(m public.mesas,e jsonb,arma text) returns jsonb
language sql stable set search_path='' as $$ select '{}'::jsonb $$;
create function com13_integridade.registrar_disparo_instancia(sala uuid,instancia uuid,arma text) returns void
language plpgsql set search_path='' as $$ begin return;end $$;
revoke all on function com13_integridade.regra_instancia_ataque(public.mesas,jsonb,text),
 com13_integridade.registrar_disparo_instancia(uuid,uuid,text) from public,anon,authenticated,service_role;

create function public.resolver_ataque(p_mesa uuid,p_op uuid,p_pedido jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  oportunidade text:=p_pedido->>'oportunidade'; reserva_previa text:=p_pedido->>'reserva'; autorizacao jsonb;
  intencao text:=p_pedido->>'intencao'; paga jsonb;
  jogador boolean; fonte text; propria boolean; fixa text[]; perfil_armado text[]; linha text; reserva jsonb; debito jsonb; recurso jsonb; valores jsonb;
  projecao jsonb; patch_ficha jsonb; versao_ficha bigint;
  antes_ammo integer; capacidade integer; indice_arma integer; indice_cena integer;
  efeitos text[]:='{}'; efeito_id text; cena_alterada boolean:=false;
  versao_def bigint; pedido_fonte text:=p_pedido->>'fonte'; candidatos jsonb:='[]'; face jsonb; expr text;
  uid uuid:=auth.uid(); m public.mesas; a public.mesa_tokens; t public.mesa_tokens; f public.fichas;
  anterior com13_integridade.ataques_confirmados;
  chaves text[]:=array['mapa','combate','rodada','atacante','alvo','ficha','instancia','arma','modalidade',
    'indices','versao6B','versaoCombate','versaoAcao','posicoes','linhaDeVisao'];
  regra_instancia jsonb; efeito_arma text; estado jsonb; item jsonb; defensor jsonb; entidade jsonb; d jsonb; equipamento jsonb;
  combate uuid; mapa uuid; rodada integer; vc bigint; va bigint; indices integer[];
  arma text; modo text; distancia numeric; alcance text[]; dano text;
  treino integer[]; lado integer; pericia jsonb; dado_arma jsonb; esforco jsonb; mira jsonb; dado_mira jsonb;
  bonus integer:=0; mods jsonb:='[]'; b jsonb; investimento integer; custo jsonb; consumo_mira jsonb;
  defesa integer; total integer; classe text; retorno jsonb; interrompeu boolean:=false;
begin
  if uid is null or not coalesce(com13_integridade.usuario_na_mesa(p_mesa,uid),false) then
    raise exception 'Mesa indisponível' using errcode='42501';
  end if;
  if p_op is null or jsonb_typeof(p_pedido) is distinct from 'object' or not (p_pedido ?& chaves)
     or (p_pedido-chaves)-array['fonte','versaoCena','oportunidade','reserva','intencao'] <> '{}'::jsonb
     or (intencao is not null and (jsonb_typeof(p_pedido->'intencao')<>'string' or oportunidade is not null or reserva_previa is not null))
     or (p_pedido ? 'oportunidade' and jsonb_typeof(p_pedido->'oportunidade')<>'string')
     or (p_pedido ? 'reserva' and jsonb_typeof(p_pedido->'reserva')<>'string') or (oportunidade is not null and reserva_previa is not null)
     or exists(select from jsonb_each(p_pedido) x where x.value='null') then
    raise exception 'Pedido incompatível' using errcode='22023';
  end if;
  select * into strict m from public.mesas where id=p_mesa for update nowait;
  if m.mestre_id is distinct from uid then
    perform from public.membros_mesa where mesa_id=p_mesa and usuario_id=uid for share nowait;
    if not found then raise exception 'Vínculo com a mesa encerrado' using errcode='42501'; end if;
  end if;
  select * into anterior from com13_integridade.ataques_confirmados where mesa=p_mesa and operacao=p_op;
  if found then
    if anterior.ator<>uid or anterior.pedido<>p_pedido then raise exception 'Operação divergente' using errcode='PT409'; end if;
    if anterior.defensor_uid is not null then
      if m.mestre_id is distinct from uid then raise exception 'Autoridade alterada' using errcode='42501';end if;
    else
      perform from public.fichas z where z.id=(anterior.resultado->>'ficha')::uuid
        and com13_integridade.vinculo_6b(z,p_mesa,uid) for share nowait;
      if not found then raise exception 'Titularidade alterada' using errcode='42501';end if;
    end if;
    return jsonb_build_object('operacao',p_op,'recuperado',true);
  end if;
  if not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then
    raise exception 'Resolução desativada nesta mesa' using errcode='55000';
  end if;
  if reserva_previa is null and intencao is null and oportunidade is null and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa and automacao<>'ativa') then
    raise exception 'A automação está em suspensão' using errcode='55000';
  end if;
  estado:=m.combate_ativo; combate:=(p_pedido->>'combate')::uuid; mapa:=(p_pedido->>'mapa')::uuid;
  rodada:=(p_pedido->>'rodada')::integer; vc:=(p_pedido->>'versaoCombate')::bigint;
  va:=(p_pedido->>'versaoAcao')::bigint; arma:=p_pedido->>'arma'; modo:=p_pedido->>'modalidade';
  item:=estado->'ordem'->((estado->>'turno_atual_idx')::int);
  if oportunidade is not null or intencao is not null then
    if estado->>'ativo' is distinct from 'true' or estado->>'id' is distinct from combate::text
       or (estado->>'round')::integer is distinct from rodada then raise exception 'Autorização fora do combate ou rodada' using errcode='PT409'; end if;
    select e into strict item from jsonb_array_elements(estado->'ordem') e where e->>'token_id'=p_pedido->>'atacante';
  end if;
  if estado->>'ativo' is distinct from 'true' or estado->>'id' is distinct from combate::text
     or estado->>'mapa_id' is distinct from mapa::text or m.mapa_ativo_jogadores_id is distinct from mapa
     or (estado->>'round')::int is distinct from rodada or (estado->>'versao')::bigint is distinct from vc
     or item->>'token_id' is distinct from p_pedido->>'atacante' or (item#>>'{action_state,version}')::bigint is distinct from va then
    raise exception 'Turno ou versão alterados' using errcode='PT409';
  end if;
  select * into a from public.mesa_tokens where mesa_id=m.id and mapa_id=mapa and id=(p_pedido->>'atacante')::uuid
    and ((owner_type='player' and owner_user_id=uid) or (owner_type='creature' and m.mestre_id=uid)) for share nowait;
  if not found or item->>'owner_ref' is distinct from a.owner_ref::text or item->>'owner_type' is distinct from a.owner_type then
    raise exception 'Atacante indisponível' using errcode='42501';
  end if;
  jogador:=a.owner_type='player';
  select * into t from public.mesa_tokens where mesa_id=m.id and mapa_id=mapa and id=(p_pedido->>'alvo')::uuid
    and owner_type=case when jogador then 'creature' else 'player' end and (not jogador or visible_to_players) for share nowait;
  if not found or a.owner_ref=t.owner_ref then raise exception 'Alvo indisponível' using errcode='42501'; end if;
  select e into strict defensor from jsonb_array_elements(estado->'ordem') e where e->>'token_id'=t.id::text
    and e->>'owner_type'=t.owner_type and e->>'owner_ref'=t.owner_ref::text and (not jogador or e->>'visible_to_players'='true');
  if (case when jogador then a.owner_ref else t.owner_ref end)::text is distinct from p_pedido->>'ficha'
     or (case when jogador then t.owner_ref else a.owner_ref end)::text is distinct from p_pedido->>'instancia' then
    raise exception 'Vínculo de entidade obsoleto' using errcode='PT409'; end if;
  select e,(ord-1)::int into strict entidade,indice_cena from jsonb_array_elements(m.cena_ativa) with ordinality n(e,ord)
    where e->>'instanceId'=p_pedido->>'instancia';
  regra_instancia:=com13_integridade.regra_instancia_ataque(m,entidade,case when not jogador then p_pedido->>'arma' end);
  if least(a.grid_x,a.grid_y,t.grid_x,t.grid_y)<0 or jsonb_build_array(a.grid_x,a.grid_y,t.grid_x,t.grid_y)<>p_pedido->'posicoes' then
    raise exception 'Posições alteradas' using errcode='PT409'; end if;
  distancia:=1.5*greatest(abs(a.grid_x::numeric-t.grid_x),abs(a.grid_y::numeric-t.grid_y));
  select * into strict f from public.fichas where id=(p_pedido->>'ficha')::uuid
    and usuario_id=case when jogador then uid else t.owner_user_id end for update nowait;
  if not coalesce(com13_integridade.vinculo_6b(f,p_mesa,f.usuario_id),false) or f.dados->>'tipo_ficha' is distinct from 'jogador'
     or f.classe in ('npc','monstro') or coalesce((f.dados->>'isBestiaryCustom')::boolean,false) then
    raise exception 'Ficha incompatível' using errcode='42501'; end if;
  if jogador then
    if pedido_fonte is not null and pedido_fonte<>'ficha' then raise exception 'Origem do 6B incompatível' using errcode='22023'; end if;
    d:=f.dados; fonte:='ficha';
    if coalesce(entidade#>>'{data,defesa}','') !~ '^[0-9]{1,6}$' then
      raise exception 'Defesa da instância exige revisão do Xerife' using errcode='55000'; end if;
    defesa:=(entidade#>>'{data,defesa}')::int;
    if exists(select from com13_integridade.recibos_6b_ficha where ficha_id=f.id and op_id=p_op) then
      raise exception 'Identificador de consumo já utilizado' using errcode='PT409'; end if;
  else
    if m.versao_cena_6b is distinct from (p_pedido->>'versaoCena')::bigint then
      raise exception 'A cena do atacante mudou' using errcode='PT409'; end if;
    d:=entidade->'data';
    propria:=coalesce((d#>>'{own6B,enabled}')::boolean,(entidade#>>'{own6B,enabled}')::boolean,
      (d->>'hasOwn6B')::boolean,(entidade->>'hasOwn6B')::boolean,false);
    if not propria and exists(select from public.mesa_6b_instancia i where i.mesa_id=p_mesa and i.instance_id=a.owner_ref and i.enabled) then
      raise exception 'A configuração do 6B da instância exige conciliação' using errcode='55000'; end if;
    fonte:=case when propria then 'instancia' else 'aberto' end;
    if pedido_fonte is distinct from fonte then raise exception 'A origem do 6B mudou' using errcode='PT409'; end if;
    defesa:=com13_integridade.defesa_jogador(f.dados);
    versao_def:=coalesce((f.dados->>'versao6B')::bigint,0);
    if versao_def<>(select coalesce(max(versao),0) from com13_integridade.recibos_6b_ficha where ficha_id=f.id) then
      raise exception 'Versão da ficha divergente' using errcode='PT409'; end if;
  end if;
  if exists(select from jsonb_array_elements(coalesce((case when jogador then entidade->'data' else f.dados end)->'activeConditions','[]')) cd
    where lower(coalesce(cd->>'nome',cd->>'name',cd->>'id',cd#>>'{}','')) not in ('fatigado','envenenado','doente')) then
    raise exception 'Condição ou cobertura do alvo exige avaliação' using errcode='55000'; end if;
  if oportunidade is not null then
    select e into strict autorizacao from jsonb_array_elements(estado->'oportunidades_reacao') e
      where e->>'opportunityId'=oportunidade and e->>'actionType'='ataque_oportunidade' and e->>'status'='open'
        and e->>'combatantId'=a.id::text and e->>'targetTokenId'=t.id::text and (e->>'round')::int=rodada;
    if autorizacao->'passiveSkillRequired'='true'::jsonb and autorizacao->'passiveSkillConfirmedByGm' is distinct from 'true'::jsonb then
      raise exception 'Perícia passiva da oportunidade pendente' using errcode='55000'; end if;
    if modo<>'corpo_a_corpo' or item#>>'{action_state,aimState,status}'='active' then
      raise exception 'Modalidade de oportunidade incompatível' using errcode='55000'; end if;
  elsif intencao is not null then
    paga:=com13_integridade.comprometer_reacao_paga(p_mesa,p_op,p_pedido,item);
  elsif reserva_previa is not null then
    select e into strict autorizacao from jsonb_array_elements(item#>'{action_state,ledger}') e
      where e->>'reservationId'=reserva_previa and e->>'status'='reserved' and e->>'actionType'='atacar'
        and e->'isReaction'='false' and e->'resultRevealed'='false'
        and (item#>>'{action_state,round}')::int=rodada;
  elsif coalesce((item#>>'{action_state,reservedActions}')::int,0)>0 then raise exception 'Reserva exige fluxo próprio' using errcode='55000'; end if;
  if exists(select from jsonb_array_elements(coalesce(d->'activeConditions','[]')) c
    where lower(coalesce(c->>'nome',c->>'name',c->>'id',c#>>'{}','')) not in ('fatigado','envenenado','doente')) then
    raise exception 'Condição exige resolução assistida' using errcode='55000';
  end if;
  if modo not in ('corpo_a_corpo','arma_longa','arma_curta') then raise exception 'Modalidade incompatível' using errcode='55000'; end if;
  if fonte='instancia' then
    if jsonb_typeof(p_pedido->'indices')<>'array' or jsonb_array_length(p_pedido->'indices')>15
       or exists(select from jsonb_array_elements(p_pedido->'indices') n where n::text !~ '^([0-9]|1[0-4])$') then
      raise exception 'Posições de instância inválidas' using errcode='22023'; end if;
    indices:=array(select n::integer from jsonb_array_elements_text(p_pedido->'indices') n);
  else indices:=com13_integridade.indices_6b(p_pedido->'indices'); end if;
  if arma='__unarmed__' then
    if not jogador and item#>>'{action_state,operationalMode}' is distinct from 'full_sheet' then
      raise exception 'Instância exige ataque cadastrado' using errcode='55000'; end if;
    if modo<>'corpo_a_corpo' then raise exception 'Modalidade incompatível' using errcode='22023'; end if;
  elsif not jogador and arma ~ '^natural-[0-9]{1,4}$' then
    select texto into strict linha from (
      select btrim(v) texto,row_number() over(order by ord)-1 idx from regexp_split_to_table(d->>'equipamentos',E'\\r?\\n') with ordinality l(v,ord)
      where btrim(v)<>'') linhas where idx=substring(arma from 9)::int;
    alcance:=regexp_match(linha,'[,;][[:space:]]*alcance[[:space:]:]+([0-9]+(?:[.,][0-9]+)?) *m(?: */ *([0-9]+(?:[.,][0-9]+)?) *q)?[[:space:]]*$','i');
    if alcance is not null then linha:=regexp_replace(linha,'[,;][[:space:]]*alcance[[:space:]:]+.*$','','i');end if;
    fixa:=regexp_match(linha,'^⚙?[[:space:]]*(.+?)[[:space:]]+(?:—|–|-)[[:space:]]*per[íi]cia[:[:space:]]*d(4|6|8|10|12)[[:space:]]*\+[[:space:]]*dano[:[:space:]]*([0-9d+[:space:]-]+)$','i');
    if fixa is null or (lower(btrim(fixa[1])) is distinct from lower(btrim(d->>(replace(modo,'_','-')||'-arma')))
      and not (regra_instancia->>'modelo' is not distinct from 'verme_do_carvao' and fixa[1]='Agarrão' and modo='corpo_a_corpo'))
      or (modo<>'corpo_a_corpo' and regra_instancia->>'modelo' in ('jebediah_jeb_cale','inebriados')) then
      raise exception 'Ataque fixo sem vínculo ou com efeito especial' using errcode='55000'; end if;
    dano:=fixa[3];
  else
    select e,(ord-1)::int into strict equipamento,indice_arma from jsonb_array_elements(d->'inventoryItems') with ordinality x(e,ord)
      where e->>'id'=arma and e->>'group'='armas' and e->>'equipped'='true' and coalesce(e->>'storageLocation','solto')='solto' and coalesce((e->>'qty')::int,1)>0;
    if nullif(btrim(equipamento#>>'{attrs,raio}'),'') is not null or equipamento->>'listId'='explosivos_e_armas_de_arremesso' then
      raise exception 'Ataque de área ou de arremesso exige contrato próprio' using errcode='55000'; end if;
    if modo='corpo_a_corpo' and not (coalesce(equipamento->>'listId','')='armas_corpo_a_corpo'
      or lower(coalesce(equipamento#>>'{attrs,subtipo}','')) in ('ambos','corpo_a_corpo')
      or lower(coalesce(equipamento#>>'{attrs,alcance}','')) ~ '(corpo[ -]a[ -]corpo|c[.]a[.]c)') then
      raise exception 'Modalidade de arma incompatível' using errcode='55000'; end if;
    dano:=equipamento#>>'{attrs,dano}';
    if not jogador and modo<>'corpo_a_corpo' and regra_instancia->>'modelo' in ('jebediah_jeb_cale','inebriados') then
      select perfil into strict perfil_armado from regexp_split_to_table(d->>'equipamentos',chr(10)) texto
       cross join lateral regexp_matches(btrim(texto),'^⚙?[[:space:]]*(.+?)[[:space:]]+—[[:space:]]*Perícia d(4|6|8|10|12)[[:space:]]*\+[[:space:]]*Dano ([0-9d+[:space:]-]+)$','i') perfil
       where perfil[1]=d->>(replace(modo,'_','-')||'-arma');
      dano:=perfil_armado[3];
    end if;
    if dano is null then raise exception 'Arma sem expressão de dano' using errcode='55000'; end if;
  end if;
  if modo='corpo_a_corpo' then
    if distancia>1.5 then raise exception 'Alvo fora do alcance' using errcode='PT409'; end if;
  elsif fixa is not null then
    if alcance is null or replace(alcance[1],',','.')::numeric<=0 or (alcance[2] is not null and
       replace(alcance[2],',','.')::numeric*1.5<>replace(alcance[1],',','.')::numeric) then
       raise exception 'Alcance do ataque fixo exige avaliação' using errcode='55000'; end if;
    if distancia>replace(alcance[1],',','.')::numeric then raise exception 'Alvo fora do alcance' using errcode='PT409';end if;
  else
    if public.classificar_arma_mira_combate(equipamento)->>'aimCategory' is distinct from modo
       or coalesce(public.classificar_arma_mira_combate(equipamento)->>'weaponKind','') not in ('short_firearm','long_firearm','bow_or_crossbow') then
      raise exception 'Arma de disparo sem contrato de munição' using errcode='55000'; end if;
    alcance:=regexp_match(lower(btrim(equipamento#>>'{attrs,alcance}')),'^([0-9]+(?:[.,][0-9]+)?) *m(?: */ *([0-9]+(?:[.,][0-9]+)?) *q)?$');
    if alcance is null or (alcance[2] is not null and replace(alcance[2],',','.')::numeric*1.5<>replace(alcance[1],',','.')::numeric)
       or distancia>replace(alcance[1],',','.')::numeric or not(equipamento ? 'ammoCurrent') then
      raise exception 'Alcance ou munição indisponível' using errcode='55000'; end if;
  end if;
  if jogador then
    efeito_arma:=lower(btrim(coalesce(equipamento#>>'{attrs,tipo_dano}',equipamento#>>'{attrs,tipoDano}','')));
    if regra_instancia->'imunidades' ? efeito_arma then
      raise exception 'O Xerife deve resolver este efeito' using errcode='55000';end if;
    if regra_instancia->>'modelo'='gosma_eterna' and efeito_arma='perfurante' then defesa:=20;end if;
    defesa:=defesa+coalesce((regra_instancia->>'bonusDefesa')::int,0);
  end if;
  for b in select value from jsonb_array_elements(coalesce(d->'activeBuffs','[]')) loop
    if b->'isNext6BRoll'='true'::jsonb then continue; end if;
    if b->>'tipo_efeito' in ('buff_defesa','buff_iniciativa') then continue; end if;
    if b->>'tipo_efeito'='buff_pericia' then
      if coalesce(b->>'additionalAttackDice','')='' then continue; end if;
      b:=b||jsonb_build_object('tipo_efeito','buff_ataque','restricao',b->'additionalAttackRestriction','diceExpr',b->'additionalAttackDice');
    end if;
    if b->>'tipo_efeito' in ('buff_ataque','bonus_proximo_ataque') and coalesce(b->>'restricao','')<>'' then
      expr:=translate(lower(b->>'restricao'),'áãéíó','aaeio');
      if expr like '%desarmad%' then
        if arma<>'__unarmed__' then continue; end if;
      elsif expr like '%corpo a corpo%' then
        if modo<>'corpo_a_corpo' then continue; end if;
      elsif expr ~ '(projetil|disparad|arremessad)' then
        if modo='corpo_a_corpo' then continue; end if;
      else raise exception 'Restrição de ataque exige avaliação' using errcode='55000'; end if;
    end if;
    if b->>'tipo_efeito'='bonus_proximo_ataque' then
      efeito_id:=nullif(b->>'id','');
      if efeito_id is null or (select count(*) from jsonb_array_elements(d->'activeBuffs') x where x->>'id'=efeito_id)<>1 then
        raise exception 'Efeito de uso único sem identidade estável' using errcode='55000'; end if;
      efeitos:=array_append(efeitos,efeito_id);
    end if;
    if b->>'tipo_efeito' in ('buff_geral','buff_ataque','bonus_proximo_ataque') and lower(btrim(b->>'diceExpr')) ~ '^([1-9][0-9]?)?d(4|6|8|10|12)$' then
      face:=com13_integridade.rolar_arma(b->>'diceExpr');
      bonus:=bonus+(face->>'total')::int;
      mods:=mods||jsonb_build_array(jsonb_build_object('nome',b->>'nome','valor',face->'total','rolagem',face));
    elsif b->>'tipo_efeito' in ('buff_geral','buff_ataque','bonus_proximo_ataque') and coalesce(b->>'diceExpr','')='' and b->>'flatValue' ~ '^-?[0-9]{1,5}$' then
      bonus:=bonus+(b->>'flatValue')::int;
      mods:=mods||jsonb_build_array(jsonb_build_object('nome',b->>'nome','valor',(b->>'flatValue')::int));
    else raise exception 'Modificador exige resolução assistida' using errcode='55000'; end if;
  end loop;
  select array_agg(n order by n) into treino from unnest(array[4,6,8,10,12]) n
    where d->('combate-'||replace(modo,'_','-')||'-d'||n)='true'::jsonb;
  if fixa is not null then treino:=array[fixa[2]::int]; elsif perfil_armado is not null then treino:=array[perfil_armado[2]::int];end if;
  foreach lado in array coalesce(treino,array[4]) loop
    face:=com13_integridade.rolar_componente(lado,treino is not null);
    candidatos:=candidatos||jsonb_build_array(face);
    if pericia is null or (face->>'total')::int>(pericia->>'total')::int then pericia:=face; end if;
  end loop;
  pericia:=pericia||jsonb_build_object('candidatos',candidatos);
  if treino is null then bonus:=bonus-2; mods:=mods||'[{"nome":"Perícia não treinada","valor":-2}]'::jsonb; end if;
  if dano is not null then dado_arma:=com13_integridade.rolar_arma(dano); end if;
  if jogador and modo='corpo_a_corpo' and cardinality(indices)>1 then
    esforco:=com13_integridade.rolar_componente(least(12,2*cardinality(indices)),false);
  end if;
  mira:=item#>'{action_state,aimState}';
  if mira->>'status'='active' then
    if fixa is not null then raise exception 'Mira exige arma equipada identificada' using errcode='55000'; end if;
    if p_pedido->'linhaDeVisao' is distinct from 'true'::jsonb or modo='corpo_a_corpo' or mira->>'weaponId' is distinct from arma or mira->>'weaponCategory' is distinct from modo
       or (mira->>'targetTokenId' is not null and mira->>'targetTokenId'<>t.id::text) then
      raise exception 'Mira incompatível' using errcode='55000'; end if;
    dado_mira:=com13_integridade.rolar_componente((mira->>'dieSides')::int,false);
    consumo_mira:=com13_integridade.gerenciar_mira_combate(p_mesa,combate,a.id,'consume','com18-'||p_op,modo,arma,
      p_target_token_id=>t.id,p_mapa_id=>mapa,p_round=>rodada,p_expected_combat_version=>vc,p_expected_action_version=>va,
      p_roll_meta=>jsonb_build_object('rolledValue',dado_mira->'total','totalBonus',(dado_mira->>'total')::int+coalesce((mira->>'elevationBonus')::int,0)));
    if consumo_mira#>>'{result,idempotentReplay}' is distinct from 'false' or consumo_mira#>>'{result,consumeStatus}' is distinct from 'confirmed' then
      raise exception 'Consumo de mira divergente' using errcode='PT409'; end if;
    dado_mira:=dado_mira||jsonb_build_object('elevacao',(consumo_mira#>>'{result,consumedElevationBonus}')::int,'geracao',mira->'generation');
    select combate_ativo into estado from public.mesas where id=p_mesa;
    vc:=(estado->>'versao')::bigint; va:=(estado->'ordem'->((estado->>'turno_atual_idx')::int)#>>'{action_state,version}')::bigint;
  end if;
  if jogador and oportunidade is null and reserva_previa is null and intencao is null then
    custo:=com13_integridade.operar_6b_individual(p_mesa,f.id,(p_pedido->>'versao6B')::bigint,p_op,'ATAQUE',indices,
      combate,a.id,rodada,va,jsonb_build_object('arma',arma,'modalidade',modo,'versaoCombate',vc));
  else
    if fonte='ficha' then
      select coalesce(max(versao),0) into versao_ficha from com13_integridade.recibos_6b_ficha where ficha_id=f.id;
      if versao_ficha is distinct from (p_pedido->>'versao6B')::bigint or versao_ficha<>coalesce((d->>'versao6B')::bigint,0) then
        raise exception 'Versão da ficha alterada' using errcode='PT409'; end if;
      if coalesce((d->>'freeEdit')::boolean,false) or (versao_ficha=0 and exists(select from jsonb_each(d) x where x.key like 'fadiga-%' and x.value='true')
        and not coalesce((d->>'_fatigueMigrated')::boolean,false)) then raise exception 'Ficha exige conciliação' using errcode='55000'; end if;
      projecao:=case when versao_ficha=0 then com13_integridade.reconciliar_6b(d) else d end;
      patch_ficha:=com13_integridade.transicao_6b(projecao,'ATAQUE',indices,'{}')||jsonb_build_object('versao6B',versao_ficha+1);
      select jsonb_agg((projecao->>('chamber-'||n))::int order by ord) into valores from unnest(indices) with ordinality x(n,ord);
      recurso:=jsonb_build_object('versao',versao_ficha+1);
    else
      recurso:=com13_integridade.comprometer_6b_xerife(p_mesa,mapa,a,fonte,(p_pedido->>'versao6B')::bigint,indices,p_op);
      valores:=recurso->'valores';
    end if;
    if equipamento is not null and modo<>'corpo_a_corpo' and (jogador or regra_instancia->>'reliquia' is distinct from 'morgan_revolveres_brasa') then
      capacidade:=coalesce((equipamento->>'ammoMax')::int,nullif(substring(coalesce(equipamento#>>'{attrs,tambor}',equipamento#>>'{attrs,municao}','') from '^[0-9]+'),'')::int,1);
      antes_ammo:=(equipamento->>'ammoCurrent')::int;
      if not jogador and regra_instancia->>'reliquia'='silas_baioneta_maculada' and regra_instancia->>'segundos' is not null then
        antes_ammo:=least(capacidade,antes_ammo+(regra_instancia->>'recuperadas')::int);
        perform com13_integridade.registrar_disparo_instancia(p_mesa,a.owner_ref,arma);
      end if;
      if jogador then
        antes_ammo:=com13_integridade.saldo_apos_disparo(p_mesa,f.id,arma,antes_ammo,capacidade);
      elsif antes_ammo between 1 and capacidade then
        antes_ammo:=antes_ammo-1;
      else raise exception 'Munição indisponível' using errcode='PT409'; end if;
      equipamento:=equipamento||jsonb_build_object('ammoMax',capacidade,'ammoCurrent',antes_ammo,
        'autoReloadCount',coalesce((equipamento->>'autoReloadCount')::int,0),'_justReloaded',false);
      if jogador then
        patch_ficha:=patch_ficha||jsonb_build_object('inventoryItems',jsonb_set(d->'inventoryItems',array[indice_arma::text],equipamento,false));
      else
        m.cena_ativa:=jsonb_set(m.cena_ativa,array[indice_cena::text,'data','inventoryItems',indice_arma::text],equipamento,false);
        cena_alterada:=true;
      end if;
    end if;
    if intencao is not null then
      debito:=jsonb_build_object('result',paga);
    elsif oportunidade is not null then
      debito:=com13_integridade.debitar_oportunidade_ataque(p_mesa,combate,a.id,p_op,oportunidade,t.id,mapa,rodada,vc,va);
    else
      if reserva_previa is null then
        reserva:=com13_integridade.gerenciar_acao_base_6b(p_mesa,combate,a.id,'reserve',p_op::text||'-r','atacar',
          p_round=>rodada,p_expected_version=>va);
        if reserva#>'{result,idempotentReplay}' is distinct from 'false'::jsonb then raise exception 'Reserva anterior' using errcode='PT409'; end if;
        reserva_previa:=reserva#>>'{result,reservationId}';
      end if;
      debito:=com13_integridade.gerenciar_acao_base_6b(p_mesa,combate,a.id,'commit',p_op::text||'-c',
        p_reservation_id=>reserva_previa,p_round=>rodada);
    end if;
    if debito#>'{result,idempotentReplay}' is distinct from 'false'::jsonb then raise exception 'Débito anterior' using errcode='PT409'; end if;
    custo:=jsonb_build_object('valores',valores,'versao',recurso->'versao','acao',debito->'result');
    if fonte='ficha' then
      custo:=custo||jsonb_build_object('opId',p_op,'ficha',f.id,'mesa',p_mesa,'alteracoes',patch_ficha);
      insert into com13_integridade.recibos_6b_ficha(ficha_id,versao,op_id,ator,pedido,resultado)
        values(f.id,versao_ficha+1,p_op,uid,jsonb_build_object('tipo','ATAQUE_VINCULADO','mesa',p_mesa,'resolucao',p_pedido),custo);
      update public.fichas set dados=dados||patch_ficha,updated_at=now() where id=f.id;
      if not exists(select from com13_integridade.recibos_6b_ficha where ficha_id=f.id and op_id=p_op and aplicado) then
        raise exception 'Projeção individual divergente' using errcode='40001'; end if;
    end if;
  end if;
  if custo ? 'replay' or custo#>>'{acao,status}' is distinct from 'committed' then raise exception 'Débito divergente' using errcode='PT409'; end if;
  if cardinality(efeitos)>0 then
    select coalesce(jsonb_agg(x order by ord),'[]') into projecao from jsonb_array_elements(d->'activeBuffs') with ordinality b0(x,ord)
      where not coalesce(x->>'id'=any(efeitos),false);
    if jogador then
      update public.fichas set dados=jsonb_set(dados,'{activeBuffs}',projecao),updated_at=now() where id=f.id;
    else
      m.cena_ativa:=jsonb_set(m.cena_ativa,array[indice_cena::text,'data','activeBuffs'],projecao); cena_alterada:=true;
    end if;
  end if;
  if cena_alterada then
    if exists(select from com13_integridade.recibos_cena_6b where mesa_id=p_mesa and op=p_op) then
      raise exception 'Identificador de cena já utilizado' using errcode='PT409'; end if;
    perform com13_integridade.gravar_cena_6b(p_mesa,mapa,m.versao_cena_6b,p_op,m.cena_ativa,a.owner_ref,a.id,
      case when antes_ammo is not null and not jogador then jsonb_build_object('instancia',a.owner_ref,'arma',arma,
        'saldo',equipamento->'ammoCurrent','capacidade',equipamento->'ammoMax','recargas',equipamento->'autoReloadCount',
        'attrs',equipamento->'attrs') end);
  end if;
  select coalesce(sum(v::integer),0) into investimento from jsonb_array_elements_text(custo->'valores') v;
  total:=(pericia->>'total')::int+coalesce((dado_arma->>'total')::int,0)+investimento+bonus+
    coalesce((esforco->>'total')::int,0)+coalesce((dado_mira->>'total')::int,0)+coalesce((dado_mira->>'elevacao')::int,0);
  classe:=com13_integridade.classificar_ataque(total-defesa,(pericia#>>'{faces,0}')::int,jsonb_array_length(pericia->'faces')>1);
  select combate_ativo into estado from public.mesas where id=p_mesa;
  select e#>'{action_state,aimState}' into mira from jsonb_array_elements(estado->'ordem') e where e->>'token_id'=t.id::text;
  if mira->>'status'='active' then
    perform com14.interromper(p_mesa,combate,t.id,(mira->>'generation')::uuid,mira->>'weaponId',p_op,
      (estado->>'versao')::bigint,'ataque_sofrido','com18');
    interrompeu:=true;
  end if;
  retorno:=jsonb_build_object('mesa',p_mesa,'combate',combate,'mapa',mapa,'rodada',rodada,'atacante',a.id,'alvo',t.id,
    'ficha',f.id,'instancia',entidade->'instanceId','fonte',fonte,'versaoDefensor',versao_def,'versaoCombateInicial',p_pedido->'versaoCombate','versaoAcaoInicial',p_pedido->'versaoAcao',
    'arma',arma,'modalidade',modo,'pericia',pericia,'dadoArma',dado_arma,'indices',indices,'valores',custo->'valores',
    'esforco',esforco,'mira',dado_mira,'modificadores',mods,'total',total,'defesa',defesa,'margem',total-defesa,
    'classificacao',classe,'interrupcao',interrompeu,'consequencia',case when total>=defesa then 'pendente' else 'nenhuma' end,
    'efeitosConsumidos',to_jsonb(efeitos),'custos',jsonb_build_object('oportunidade',oportunidade,'intencao',intencao,'acaoPreviamenteDebitada',intencao is not null,'reserva',custo#>'{acao,reservationId}','versao6B',custo->'versao','acao',custo->'acao'->'cost',
      'municao',case when modo='corpo_a_corpo' or fixa is not null or (jogador and com13_integridade.municao_inesgotavel(p_mesa,f.id,arma)) or (not jogador and regra_instancia->>'reliquia'='morgan_revolveres_brasa') then 0 else 1 end,'mira',consumo_mira#>'{result,consumedActionsInvested}'));
  insert into com13_integridade.ataques_confirmados(mesa,operacao,ator,defensor_uid,pedido,resultado) values(p_mesa,p_op,uid,case when not jogador then f.usuario_id end,p_pedido,retorno);
  -- Uma reação já paga pode produzir resultado sem outra escrita em combate_ativo.
  if intencao is not null and consumo_mira is null and not interrompeu then
    insert into public.mesa_combate_sinais(mesa_id) values(p_mesa)
      on conflict(mesa_id) do update set revisao=public.mesa_combate_sinais.revisao+1;
  end if;
  -- O cliente exibe dados somente após uma segunda leitura, posterior ao commit.
  return jsonb_build_object('operacao',p_op,'recuperado',false);
exception when lock_not_available then raise exception 'Recurso ocupado. Releia a mesa.' using errcode='PT409';
when no_data_found or too_many_rows then raise exception 'Participante ou equipamento indisponível' using errcode='55000';
end $$;

revoke all on function com13_integridade.dado_ataque(integer),com13_integridade.rolar_componente(integer,boolean),
 com13_integridade.classificar_ataque(integer,integer,boolean),public.ler_resolucao_ataque(uuid,uuid),
 public.resolver_ataque(uuid,uuid,jsonb),public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.ler_resolucao_ataque(uuid,uuid),public.resolver_ataque(uuid,uuid,jsonb),
 public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb) to authenticated;
commit;
