-- Aplicar somente em laboratório autorizado, após as propostas COM-18A e COM-19 revisadas.
begin;
create table com13_integridade.mesas_com20 (
  mesa uuid primary key references public.mesas(id) on delete cascade,
  foreign key(mesa) references com13_integridade.mesas_com19(mesa) deferrable initially deferred
);
-- Evidência positiva de que o ataque nasceu sob o protocolo. Nenhum backfill.
create table com13_integridade.ataques_com20 (
  mesa uuid, resolucao uuid, primary key(mesa,resolucao),
  foreign key(mesa,resolucao) references com13_integridade.ataques_confirmados(mesa,operacao) on delete cascade
);
create table com13_integridade.intervencoes (
  operacao uuid primary key, mesa uuid not null, resolucao uuid not null, combate uuid not null, rodada integer not null,
  xerife uuid not null, tipo text not null, motivo text not null, aviso text, anterior text not null, vigente text not null,
  situacao_anterior text not null,
  revisao_anterior bigint not null, revisao bigint not null check(revisao=revisao_anterior+1),
  momento timestamptz not null default clock_timestamp(), unique(mesa,resolucao,revisao),
  foreign key(mesa,resolucao) references com13_integridade.ataques_confirmados(mesa,operacao) on delete cascade
);
alter table com13_integridade.mesas_com20 enable row level security;
alter table com13_integridade.ataques_com20 enable row level security;
alter table com13_integridade.intervencoes enable row level security;
revoke all on com13_integridade.mesas_com20,com13_integridade.ataques_com20,com13_integridade.intervencoes from public,anon,authenticated,service_role;
create index com20_historico on com13_integridade.ataques_confirmados(mesa,confirmado_em desc,operacao desc);
-- Fecha um UUID incerto que ainda não chegou ao servidor. A mesa serializa
-- esta decisão com os dois comandos do painel, inclusive após resposta perdida.
create table com13_integridade.pedidos_painel_encerrados (
  mesa uuid references public.mesas(id) on delete cascade,
  xerife uuid not null, operacao uuid not null,
  primary key(mesa,xerife,operacao)
);
alter table com13_integridade.pedidos_painel_encerrados enable row level security;
revoke all on com13_integridade.pedidos_painel_encerrados from public,anon,authenticated,service_role;
alter table com13_integridade.ferimentos_ataque add column revisao_escolha bigint not null default 0;

create function com13_integridade.registrar_origem_com20() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from com13_integridade.mesas_com20 where mesa=new.mesa) then
    insert into com13_integridade.ataques_com20 values(new.mesa,new.operacao);
  end if;
  return new;
end $$;
create trigger registrar_origem_com20 after insert on com13_integridade.ataques_confirmados
for each row execute function com13_integridade.registrar_origem_com20();

create view com13_integridade.situacoes_com20 with (security_invoker=true) as
  select a.mesa,a.operacao,a.ator,a.defensor_uid,a.resultado,a.confirmado_em,
    greatest(coalesce(e.revisao,0),coalesce(f.revisao_escolha+1,0)) as revisao,
    case when f.resolucao is not null then 'confirmada'
       when e.vigente is not null then e.vigente
       when a.resultado->>'classificacao' in ('falha','falha_critica') and a.resultado->>'consequencia'='nenhuma' then 'sem_dano'
       when a.resultado->>'classificacao' in ('acerto','acerto_critico') and a.resultado->>'consequencia'='pendente' then
         case when n.resolucao is null then 'conciliar' else 'pendente' end
       else 'incompativel' end as vigente
  from com13_integridade.ataques_confirmados a
  left join com13_integridade.ferimentos_ataque f on (f.mesa,f.resolucao)=(a.mesa,a.operacao)
  left join com13_integridade.ataques_com20 n on (n.mesa,n.resolucao)=(a.mesa,a.operacao)
  left join lateral (select revisao,vigente from com13_integridade.intervencoes
    where (mesa,resolucao)=(a.mesa,a.operacao) order by revisao desc limit 1) e on true;
revoke all on com13_integridade.situacoes_com20 from public,anon,authenticated,service_role;

create function com13_integridade.estado_com20(a com13_integridade.ataques_confirmados) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('revisao',s.revisao,'vigente',s.vigente)
  from com13_integridade.situacoes_com20 s where (s.mesa,s.operacao)=(a.mesa,a.operacao)
$$;

create function com13_integridade.projecao_com20(m public.mesas,a com13_integridade.ataques_confirmados) returns jsonb
language plpgsql stable set search_path='' as $$
declare base jsonb; s jsonb; aviso text; ficha public.fichas; d jsonb; impedida boolean:=false;
begin
  base:=com13_integridade.projetar_consequencia(m,a);
  if base is null then
    if m.mestre_id is distinct from auth.uid() then return null; end if;
    base:=jsonb_build_object('resolucao',a.operacao,'momento',a.confirmado_em,'recebido',false,
      'classificacao',a.resultado->'classificacao','criticoPendente',a.resultado->>'classificacao'='acerto_critico');
  end if;
  s:=com13_integridade.estado_com20(a);
  -- O painel recebe só a situação de uma ficha de terceiro, inclusive após troca de Xerife.
  if s->>'vigente' in ('pendente','suspensa','conciliar') and a.defensor_uid is not null and m.mestre_id=auth.uid() then
    select f.* into ficha from public.fichas f join public.mesa_tokens t on t.owner_ref=f.id and t.owner_user_id=f.usuario_id
      where f.id::text=a.resultado->>'ficha' and t.id::text=a.resultado->>'alvo' and t.mapa_id::text=a.resultado->>'mapa'
        and t.mesa_id=m.id and t.owner_type='player' and com13_integridade.vinculo_6b(f,m.id,f.usuario_id);
    impedida:=ficha.id is null or ficha.dados->>'tipo_ficha' is distinct from 'jogador' or ficha.dados->>'freeEdit'='true';
    if not coalesce(impedida,false) then
      begin
        d:=case when coalesce((ficha.dados->>'versao6B')::bigint,0)=0 then com13_integridade.reconciliar_6b(ficha.dados) else ficha.dados end;
        impedida:=jsonb_typeof(d->'damagedChambers') is distinct from 'array' or jsonb_array_length(d->'damagedChambers')>=6;
      exception when data_exception or sqlstate '55000' then impedida:=true;
      end;
    end if;
  end if;
  if s->>'vigente'<>'pendente' then base:=base-'vitalidade'-'motivo'; end if;
  select e.aviso into aviso from com13_integridade.intervencoes e where (mesa,resolucao)=(m.id,a.operacao) and e.aviso is not null order by revisao desc limit 1;
  return base||s||jsonb_build_object('estado',case when s->>'vigente'='pendente' and (impedida or base->>'estado'='impedida') then 'impedida' else s->>'vigente' end,
    'criticoPendente',a.resultado->>'classificacao' in ('acerto_critico','falha_critica'),
    'aviso',aviso,'rodada',a.resultado->'rodada','combate',a.resultado->'combate');
end $$;

alter function public.listar_consequencias_ataque(uuid) rename to listar_consequencias_pre20;
alter function public.listar_consequencias_pre20(uuid) set schema com13_integridade;
revoke all on function com13_integridade.listar_consequencias_pre20(uuid) from public,anon,authenticated,service_role;
create function public.listar_consequencias_ataque(p_mesa uuid,p_antes timestamptz,p_desempate uuid,p_limite int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; itens jsonb; total bigint; a_confirmar bigint; mais boolean; uid_atual uuid:=auth.uid();
begin
  if (p_antes is null)<>(p_desempate is null) or p_limite not between 1 and 100 then
    raise exception 'Página inválida' using errcode='22023'; end if;
  if not exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then return com13_integridade.listar_consequencias_pre20(p_mesa); end if;
  if com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) is not true then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  select * into strict m from public.mesas where id=p_mesa;
  with candidatos as materialized (
    select a.operacao,a.confirmado_em,a.vigente,
      jsonb_build_array(a.ator,a.defensor_uid,a.resultado->'ficha',a.resultado->'mapa',a.resultado->'alvo',a.resultado->'instancia') as vinculo
    from com13_integridade.situacoes_com20 a where a.mesa=p_mesa and a.resultado->>'consequencia'='pendente' and a.vigente in ('pendente','suspensa')
      and (a.defensor_uid=uid_atual or (a.defensor_uid is null and m.mestre_id=uid_atual) or
        (a.defensor_uid is not null and exists(select from public.fichas f where f.id=(a.resultado->>'ficha')::uuid and f.usuario_id=uid_atual)))
  ), amostras as (
    select vinculo,min(operacao::text)::uuid as operacao from candidatos group by vinculo
  ), autorizados as materialized (
    -- Na mesma fotografia do banco, vitalidade_defensor depende apenas da mesa,
    -- usuário, ator, defensor e referências originais agrupadas em vinculo.
    select s.vinculo from amostras s join com13_integridade.ataques_confirmados a on a.mesa=p_mesa and a.operacao=s.operacao
    where com13_integridade.vitalidade_defensor(m,a) is not null
  ), fila as materialized (
    select c.operacao,c.confirmado_em,c.vigente from candidatos c join autorizados using(vinculo)
  ), janela as materialized (
    select operacao,confirmado_em from fila where p_antes is null or (confirmado_em,operacao)<(p_antes,p_desempate)
    order by confirmado_em desc,operacao desc limit (p_limite+1)
  ), pagina as (
    select * from janela order by confirmado_em desc,operacao desc limit p_limite
  )
  select (select count(*) from fila),(select count(*) from fila where vigente='pendente'),
    coalesce((select count(*)>p_limite from janela),false),
    coalesce((select jsonb_agg(com13_integridade.projecao_com20(m,a) order by p.confirmado_em desc,p.operacao desc)
      from pagina p join com13_integridade.ataques_confirmados a on a.mesa=p_mesa and a.operacao=p.operacao),'[]')
    into total,a_confirmar,mais,itens;
  return jsonb_build_object('ativo',true,'com20',true,'xerife',m.mestre_id=auth.uid(),'itens',itens,'total',total,'aConfirmar',a_confirmar,'mais',mais);
end $$;
revoke all on function public.listar_consequencias_ataque(uuid,timestamptz,uuid,int) from public,anon,authenticated,service_role;
grant execute on function public.listar_consequencias_ataque(uuid,timestamptz,uuid,int) to authenticated;

-- Mantém o contrato integral de um argumento para chamadores anteriores.
create function public.listar_consequencias_ataque(p_mesa uuid) returns jsonb language sql stable security invoker set search_path='' as $$
  select public.listar_consequencias_ataque(p_mesa,null,null,null)
$$;

-- Historico por cursor exclusivo (tempo, UUID). A busca exata também reconcilia pedidos locais.
create function public.historico_ataques(p_mesa uuid,p_resolucao uuid default null,p_combatente uuid default null,p_combate uuid default null,
  p_rodada int default null,p_situacao text default null,p_antes timestamptz default null,p_desempate uuid default null,p_limite int default 25)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; a com13_integridade.ataques_confirmados; j jsonb; itens jsonb:='[]'; mais boolean:=false; gm boolean;
begin
  if com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) is not true then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  if not exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then raise exception 'Painel inativo' using errcode='55000'; end if;
  if p_limite is null or p_limite not between 1 and 100 or (p_antes is null)<>(p_desempate is null) then raise exception 'Página inválida' using errcode='22023'; end if;
  select * into strict m from public.mesas where id=p_mesa; gm:=m.mestre_id=auth.uid();
  if not gm and p_combatente is not null then raise exception 'Filtro privado' using errcode='42501'; end if;
  for a in select * from com13_integridade.ataques_confirmados r where mesa=p_mesa and (p_resolucao is null or operacao=p_resolucao)
    and (gm or ator=auth.uid() or defensor_uid=auth.uid() or (defensor_uid is not null and exists(select from public.fichas f where f.id=(r.resultado->>'ficha')::uuid and f.usuario_id=auth.uid())))
    and (p_antes is null or (confirmado_em,operacao)<(p_antes,p_desempate))
    and (p_combatente is null or p_combatente::text in (resultado->>'atacante',resultado->>'alvo'))
    and (p_combate is null or resultado->>'combate'=p_combate::text) and (p_rodada is null or resultado->>'rodada'=p_rodada::text)
    order by confirmado_em desc,operacao desc loop
    j:=com13_integridade.projecao_com20(m,a); if j is null then continue; end if;
    if p_situacao is not null and p_situacao not in (j->>'estado',j->>'classificacao') and
      (p_situacao<>'intervencao' or not gm or not exists(select from com13_integridade.intervencoes where mesa=p_mesa and resolucao=a.operacao)) then continue; end if;
    if jsonb_array_length(itens)=p_limite then mais:=true; exit; end if;
    if gm then j:=j||jsonb_build_object('atacanteId',a.resultado->'atacante','alvoId',a.resultado->'alvo','total',a.resultado->'total'); end if;
    itens:=itens||jsonb_build_array(j);
  end loop;
  return jsonb_build_object('itens',itens,'mais',mais);
end $$;

create function public.historico_intervencoes(p_mesa uuid,p_resolucao uuid,p_antes bigint default null,p_op uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.mesas where id=p_mesa and mestre_id=auth.uid()) then raise exception 'Painel exclusivo do Xerife' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(e) order by revisao desc) from
    (select * from com13_integridade.intervencoes where mesa=p_mesa and resolucao=p_resolucao and (p_op is null or operacao=p_op)
      and (p_antes is null or revisao<p_antes) order by revisao desc limit 25) e),'[]');
end $$;

create function public.intervir_ataque(p_mesa uuid,p_resolucao uuid,p_op uuid,p_revisao bigint,p_tipo text,p_motivo text,p_aviso text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; a com13_integridade.ataques_confirmados; e com13_integridade.intervencoes; s jsonb; anterior text; novo text; situacao text;
begin
  select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
  if not found then raise exception 'Painel exclusivo do Xerife' using errcode='42501'; end if;
  if not exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then raise exception 'Painel inativo' using errcode='55000'; end if;
  if exists(select from com13_integridade.pedidos_painel_encerrados where mesa=p_mesa and xerife=auth.uid() and operacao=p_op) then
    raise exception 'Pedido encerrado na reconciliação' using errcode='PT409'; end if;
  if p_op is null or p_revisao is null or p_tipo is null or p_motivo is null or p_motivo !~ '[^[:space:]]' or length(p_motivo)>2000
     or length(p_aviso)>500 then raise exception 'Justificativa ou pedido inválido' using errcode='22023'; end if;
  select * into a from com13_integridade.ataques_confirmados where mesa=p_mesa and operacao=p_resolucao for update nowait;
  if not found then raise exception 'Resolução indisponível' using errcode='42501'; end if;
  perform from com13_integridade.ferimentos_ataque where mesa=p_mesa and resolucao=p_resolucao for share nowait;
  select * into e from com13_integridade.intervencoes where operacao=p_op;
  if found then
    if (e.mesa,e.resolucao,e.xerife,e.tipo,e.motivo,e.aviso,e.revisao_anterior) is distinct from
       (p_mesa,p_resolucao,auth.uid(),p_tipo,p_motivo,p_aviso,p_revisao) then raise exception 'Operação divergente' using errcode='PT409'; end if;
    return to_jsonb(e);
  end if;
  s:=com13_integridade.estado_com20(a); anterior:=s->>'vigente';
  if (s->>'revisao')::bigint<>p_revisao then raise exception 'A consequência mudou' using errcode='PT409'; end if;
  novo:=case
    when p_tipo='anotar' then anterior
    when p_tipo='cancelar' and anterior in ('pendente','suspensa','conciliar') then 'cancelada'
    when p_tipo='suspender' and anterior='pendente' then 'suspensa'
    when p_tipo='corrigir' and anterior in ('suspensa','pendente') then 'pendente'
    when p_tipo='reconhecer_pendente' and anterior='conciliar' then 'pendente'
    when p_tipo='reconhecer_tratada' and anterior='conciliar' then 'tratada'
    end;
  if novo is null then raise exception 'Intervenção incompatível com o estado vigente' using errcode='PT409'; end if;
  situacao:=com13_integridade.projecao_com20(m,a)->>'estado';
  insert into com13_integridade.intervencoes(operacao,mesa,resolucao,combate,rodada,xerife,tipo,motivo,aviso,anterior,vigente,situacao_anterior,revisao_anterior,revisao)
    values(p_op,p_mesa,p_resolucao,(a.resultado->>'combate')::uuid,(a.resultado->>'rodada')::integer,auth.uid(),p_tipo,p_motivo,p_aviso,anterior,novo,situacao,
      p_revisao,p_revisao+1) returning * into e;
  insert into public.mesa_combate_sinais(mesa_id) values(p_mesa) on conflict(mesa_id) do update set revisao=public.mesa_combate_sinais.revisao+1;
  return to_jsonb(e);
exception when lock_not_available then raise exception 'Recurso ocupado. Reconcilie a operação.' using errcode='PT409';
when unique_violation then raise exception 'Identificador já utilizado' using errcode='PT409';
end $$;

alter function public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,int) set schema com13_integridade;
revoke all on function com13_integridade.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,int) from public,anon,authenticated,service_role;
create function public.confirmar_consequencia_ataque(p_mesa uuid,p_resolucao uuid,p_confirmacao uuid,p_origem text,p_versao bigint,p_posicao int,p_revisao bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a com13_integridade.ataques_confirmados; f com13_integridade.ferimentos_ataque; s jsonb; resposta jsonb;
begin
  if com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) is not true then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  perform from public.mesas where id=p_mesa for update nowait;
  if exists(select from com13_integridade.mesas_com20 where mesa=p_mesa) then
    select * into a from com13_integridade.ataques_confirmados where mesa=p_mesa and operacao=p_resolucao for update nowait;
    if not found or com13_integridade.vitalidade_defensor((select m from public.mesas m where id=p_mesa),a) is null then
      raise exception 'Consequência indisponível' using errcode='42501'; end if;
    select * into f from com13_integridade.ferimentos_ataque where mesa=p_mesa and resolucao=p_resolucao;
    if found then
      if p_revisao is distinct from f.revisao_escolha and not (p_revisao is null and f.confirmacao=p_confirmacao and
         not exists(select from com13_integridade.ataques_com20 where mesa=p_mesa and resolucao=p_resolucao) and f.revisao_escolha=0)
        then raise exception 'Revisão divergente' using errcode='PT409'; end if;
    else
      s:=com13_integridade.estado_com20(a);
      if p_revisao is distinct from (s->>'revisao')::bigint or s->>'vigente'<>'pendente' then
        raise exception 'A consequência mudou. Refaça a seleção.' using errcode='PT409'; end if;
    end if;
  end if;
  resposta:=com13_integridade.confirmar_consequencia_ataque(p_mesa,p_resolucao,p_confirmacao,p_origem,p_versao,p_posicao);
  if s is not null then update com13_integridade.ferimentos_ataque set revisao_escolha=p_revisao where mesa=p_mesa and resolucao=p_resolucao; end if;
  return resposta;
exception when lock_not_available then raise exception 'Recurso ocupado. Reconcilie o pedido.' using errcode='PT409';
end $$;
revoke all on function com13_integridade.estado_com20(com13_integridade.ataques_confirmados),
  com13_integridade.registrar_origem_com20(),com13_integridade.projecao_com20(public.mesas,com13_integridade.ataques_confirmados) from public,anon,authenticated,service_role;
revoke all on function public.listar_consequencias_ataque(uuid),public.historico_ataques(uuid,uuid,uuid,uuid,int,text,timestamptz,uuid,int),
 public.historico_intervencoes(uuid,uuid,bigint,uuid),public.intervir_ataque(uuid,uuid,uuid,bigint,text,text,text),
 public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,int,bigint) from public,anon,authenticated,service_role;
grant execute on function public.listar_consequencias_ataque(uuid),public.historico_ataques(uuid,uuid,uuid,uuid,int,text,timestamptz,uuid,int),
 public.historico_intervencoes(uuid,uuid,bigint,uuid),public.intervir_ataque(uuid,uuid,uuid,bigint,text,text,text),
 public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,int,bigint) to authenticated;
commit;
