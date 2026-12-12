-- Revisão local. A instalação não inscreve mesas nem fichas.
begin;
create table com13_integridade.mesas_6b_ativo (
  mesa_id uuid primary key references public.mesas(id) on delete cascade
);
create table com13_integridade.recibos_6b_ficha (
  ficha_id uuid not null references public.fichas(id) on delete cascade,
  versao bigint not null check (versao > 0), op_id uuid not null, ator uuid not null,
  pedido jsonb not null, resultado jsonb not null, transacao xid8 not null default pg_current_xact_id(),
  aplicado boolean not null default false, primary key(ficha_id,op_id), unique(ficha_id,versao)
);
alter table com13_integridade.mesas_6b_ativo enable row level security;
alter table com13_integridade.recibos_6b_ficha enable row level security;
revoke all on com13_integridade.recibos_6b_ficha,com13_integridade.mesas_6b_ativo from public,anon,authenticated,service_role;

create function public.protocolo_6b_ativo(p_mesa uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not (exists(select from public.mesas where id=p_mesa and mestre_id=auth.uid())
    or exists(select from public.membros_mesa where mesa_id=p_mesa and usuario_id=auth.uid())) then
    raise exception 'Mesa indisponível' using errcode='42501';
  end if;
  return exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa);
end $$;
revoke all on function public.protocolo_6b_ativo(uuid) from public, anon, authenticated;
grant execute on function public.protocolo_6b_ativo(uuid) to authenticated;

create function com13_integridade.campos_cilindro(d jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce(jsonb_object_agg(key,value),'{}') || jsonb_build_object('condicoes',
   (select coalesce(jsonb_agg(c order by c::text),'[]') from jsonb_array_elements(coalesce(d->'activeConditions','[]')) c
    where lower(coalesce(c->>'nome',c->>'name',c->>'id',c#>>'{}')) in ('fatigado','envenenado','doente')))
 from jsonb_each(d) where key like 'chamber-%' or key=any(array['originalChambers','consumedChambers','damagedChambers','usedChambers',
 'markedChambers','fatigueZeroedChambers','fatigueAbsorbed6B','defenseIndices6B','versao6B','hasPerformedInitialReload','tipo_ficha','freeEdit']);
$$;

create function com13_integridade.preservar_6b_ficha() returns trigger
language plpgsql security definer set search_path='' as $$
declare r com13_integridade.recibos_6b_ficha;
begin
  select * into r from com13_integridade.recibos_6b_ficha where ficha_id=old.id order by versao desc limit 1;
  if not found then
    if exists(select from com13_integridade.mesas_6b_ativo m where com13_integridade.vinculo_6b(old,m.mesa_id,old.usuario_id))
       and old.dados->>'tipo_ficha'='jogador' and old.dados ? 'originalChambers'
       and com13_integridade.campos_cilindro(new.dados) is distinct from com13_integridade.campos_cilindro(old.dados) then
       raise exception 'Mesa aderiu ao protocolo do 6B' using errcode='PT409'; end if;
    return new;
  end if;
  if new.id<>old.id then raise exception 'Identificador da ficha imutável' using errcode='55000'; end if;
  if (new.mesa_id,new.usuario_id) is distinct from (old.mesa_id,old.usuario_id) then
    perform com13_integridade.mesas_sem_combate(old.id,old.mesa_id,new.mesa_id);
  end if;
  if r.transacao=pg_current_xact_id() and not r.aplicado and new.dados=(old.dados||(r.resultado->'alteracoes')) then
    update com13_integridade.recibos_6b_ficha set aplicado=true where ficha_id=old.id and op_id=r.op_id;
    return new;
  end if;
  if com13_integridade.campos_cilindro(new.dados) is distinct from com13_integridade.campos_cilindro(old.dados) then
    raise exception '6B protegido. Recarregue a ficha e utilize o comando correspondente.' using errcode='PT409'; end if;
  return new;
end $$;
create trigger preservar_6b_individual before update on public.fichas for each row execute function com13_integridade.preservar_6b_ficha();

create function com13_integridade.vinculo_6b(f public.fichas, sala uuid, ator uuid) returns boolean
language sql stable set search_path='' as $$
 select f.usuario_id=ator and com13_integridade.usuario_na_mesa(sala,ator) and
 (f.mesa_id=sala or (f.mesa_id is null and exists(select from public.mesa_tokens t where t.mesa_id=sala and t.owner_type='player'
 and t.owner_ref=f.id and t.owner_user_id=ator) and not exists(select from public.mesa_tokens t where t.owner_type='player' and t.owner_ref=f.id and t.mesa_id<>sala)));
$$;
-- Uma transição deriva o cilindro da ficha bloqueada. Os índices são físicos e começam em zero.
create function com13_integridade.indices_6b(a jsonb) returns integer[]
language plpgsql immutable set search_path='' as $$
declare result integer[];
begin
  if jsonb_typeof(a) is distinct from 'array' then raise exception 'Posições ausentes' using errcode='22023'; end if;
  if exists(select from jsonb_array_elements(a) i where i::text !~ '^[0-5]$') then
    raise exception 'Posição inválida' using errcode='22023'; end if;
  select coalesce(array_agg(i::integer order by ord),'{}') into result from jsonb_array_elements_text(a) with ordinality a(i,ord);
  if cardinality(result) <> (select count(distinct i) from unnest(result) i) then
    raise exception 'Posição repetida' using errcode='22023'; end if;
  return result;
end $$;

-- Reconcilia somente uma decomposição demonstrável. Nunca transforma uma marca em ferimento.
create function com13_integridade.reconciliar_6b(d jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare gastos jsonb:=d->'consumedChambers'; feridas jsonb:=d->'damagedChambers'; zeros jsonb:=d->'fatigueZeroedChambers'; marcadas integer[];
begin
 marcadas:=com13_integridade.indices_6b(coalesce(d->'markedChambers','[]'));
 if feridas is null then
   if cardinality(marcadas)>0 then raise exception 'Marca sem origem comprovada' using errcode='55000'; end if;
   feridas:='[]';
 end if;
 if zeros is null then
   if exists(select from generate_series(0,5) i where (d->'originalChambers'->>i)::int>0 and coalesce(nullif(d->>('chamber-'||i),''),'0')::int=0
        and not feridas @> jsonb_build_array(i)) then raise exception 'Zero sem origem comprovada' using errcode='55000'; end if;
   zeros:='[]';
 end if;
 if gastos is null then
   if jsonb_array_length(feridas||zeros)>0 then raise exception 'Consumo anterior ao bloqueio desconhecido' using errcode='55000'; end if;
   gastos:=d->'usedChambers';
 end if;
 if exists(select from generate_series(0,5) i where coalesce((d->>('chamber-'||i||'-mark'))::boolean,false)
    and not ((feridas||zeros) @> jsonb_build_array(i))) or not marcadas <@ (com13_integridade.indices_6b(feridas)||com13_integridade.indices_6b(zeros)) then
   raise exception 'Marcas divergentes' using errcode='55000'; end if;
 if not (d ? 'fatigueAbsorbed6B') and jsonb_array_length(feridas)>0 and exists(
    select from jsonb_array_elements(coalesce(d->'activeConditions','[]')) c where lower(coalesce(c->>'nome',c->>'name',c#>>'{}'))='fatigado') then
   raise exception 'Fadiga absorvida sem histórico' using errcode='55000'; end if;
 return d||jsonb_build_object('consumedChambers',gastos,'damagedChambers',feridas,'fatigueZeroedChambers',zeros);
end $$;

-- Diferentemente do teto da fadiga de uma instância, a soma de condições individuais pode ultrapassar 40.
create function com13_integridade.cascata_individual(raw integer[],bloqueados integer[],penalidade integer,
 out out_resultados integer[],out out_zerados_fadiga integer[]) language plpgsql immutable set search_path='' as $$
declare pos integer; desconto integer;
begin
 out_resultados:=raw; out_zerados_fadiga:='{}';
 foreach pos in array bloqueados loop out_resultados[pos+1]:=0; end loop;
 for pos in select i from generate_subscripts(raw,1) i where out_resultados[i]>0 order by raw[i] desc,i loop
   exit when penalidade<=0;
   desconto:=least(penalidade,out_resultados[pos]);
   penalidade:=penalidade-desconto; out_resultados[pos]:=out_resultados[pos]-desconto;
   if out_resultados[pos]=0 then out_zerados_fadiga:=array_append(out_zerados_fadiga,pos-1); end if;
 end loop;
end $$;

create function com13_integridade.transicao_6b(d jsonb, tipo text, indices integer[], args jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  gastos integer[] := com13_integridade.indices_6b(d->'consumedChambers');
  feridas integer[] := com13_integridade.indices_6b(d->'damagedChambers');
  temporarios integer[] := com13_integridade.indices_6b(d->'fatigueZeroedChambers');
  usados integer[] := com13_integridade.indices_6b(d->'usedChambers');
  defesa integer[] := com13_integridade.indices_6b(coalesce(d->'defenseIndices6B','[3,4,5]'));
  raw integer[] := '{}'; efetivos integer[] := '{}'; novas integer[]; zeros integer[];
  cond jsonb := coalesce(d->'activeConditions','[]'); c jsonb; nome text; grau integer;
  fadiga integer := 0; outras integer := 0; absorvida integer := coalesce((d->>'fatigueAbsorbed6B')::int,0);
  patch jsonb := '{}'; i integer; lados integer; pool integer[] := '{}'; alvo text;
  base_def integer := 0; base_ini integer := 0; nova_def integer := 0; nova_ini integer := 0;
  bonus integer:=0; buffs jsonb:=coalesce(d->'activeBuffs','[]');
  jogou boolean := coalesce((d->>'hasPerformedInitialReload')::boolean,true);
begin
  if jsonb_typeof(d->'originalChambers') is distinct from 'array' or jsonb_array_length(d->'originalChambers')<>6
     or cardinality(defesa)<>3 or not (usados @> gastos and usados @> feridas and usados @> temporarios and usados <@ (gastos||feridas||temporarios))
     or (feridas && temporarios) then raise exception 'Cilindro exige conciliação' using errcode='55000'; end if;
  for i in 0..5 loop
    raw := array_append(raw,(d->'originalChambers'->>i)::int);
    efetivos := array_append(efetivos,(d->>('chamber-'||i))::int);
    if raw[i+1] is null or raw[i+1]<0 or efetivos[i+1] is null or efetivos[i+1] not between 0 and raw[i+1] then
      raise exception 'Resultados legados ambíguos' using errcode='55000'; end if;
    if i=any(defesa) then base_def:=base_def+efetivos[i+1]; else base_ini:=base_ini+efetivos[i+1]; end if;
  end loop;
  if tipo in ('CONSUMO','ATAQUE') then
    if cardinality(indices)=0 or indices && usados or exists(select from unnest(indices) p where efetivos[p+1]<=0) then
      raise exception 'Câmara indisponível' using errcode='PT409'; end if;
    gastos:=gastos||indices;
  elsif tipo='DANO' then
    if cardinality(indices)<1 or indices && feridas then raise exception 'Escolha uma posição intacta' using errcode='PT409'; end if;
    feridas:=feridas||indices;
  elsif tipo='CURA' then
    if cardinality(indices)<>1 or not indices <@ feridas then raise exception 'Posição sem ferimento' using errcode='PT409'; end if;
    feridas:=array_remove(feridas,indices[1]);
  elsif tipo='DEFESA' then
    if cardinality(indices)<>3 or not jogou then raise exception 'Distribuição inválida' using errcode='22023'; end if;
    defesa:=indices;
  elsif tipo='CONDICAO' then
    alvo:=args->>'nome'; grau:=(args->>'grau')::int;
    if alvo is null or alvo not in ('Fatigado','Envenenado','Doente') or grau is null or grau not between 0 and 40 then
      raise exception 'Condição inválida' using errcode='22023'; end if;
  elsif tipo='RENOVAR' then
    if cardinality(feridas)=6 or (jogou and exists(select from generate_series(0,5) p where not p=any(usados) and efetivos[p+1]>0)) then
      raise exception 'Renovação indisponível' using errcode='PT409'; end if;
    select coalesce(sum(coalesce((b->>'flatValue')::integer,0)),0) into bonus from jsonb_array_elements(buffs) b
      where b->>'tipo_efeito'='bonus_proximo_ataque' and b->>'isNext6BRoll'='true';
    select coalesce(jsonb_agg(b order by ord),'[]') into buffs from jsonb_array_elements(buffs) with ordinality t(b,ord)
      where (b->>'tipo_efeito'='bonus_proximo_ataque' and b->>'isNext6BRoll'='true') is not true;
    foreach lados in array array[12,10,8,6,4] loop
      for i in 1..least(6,coalesce((d->'config6B'->>('d'||lados))::int,0)) loop pool:=array_append(pool,lados); end loop;
    end loop;
    for i in 1..6 loop raw[i]:=greatest(0,1+floor(random()*coalesce(pool[i],6))::int+bonus); end loop;
    gastos:='{}'; absorvida:=0;
    if jogou then alvo:='Fatigado'; end if;
    jogou:=true;
    patch:=jsonb_build_object('activeBuffs',buffs,'originalChambers',to_jsonb(array(select v::text from unnest(raw) v)),'hasPerformedInitialReload',true);
  elsif tipo <> 'CONFERIR' then raise exception 'Operação desconhecida' using errcode='22023';
  end if;
  if alvo is not null then
    select value into c from jsonb_array_elements(cond) where lower(coalesce(value->>'nome',value->>'name',value#>>'{}'))=lower(alvo) limit 1;
    if tipo='RENOVAR' then grau:=least(40,coalesce((c->>'grau')::integer,case when c is null then 0 else 1 end)+1); end if;
    select coalesce(jsonb_agg(value order by n),'[]') into cond from jsonb_array_elements(cond) with ordinality e(value,n)
      where lower(coalesce(value->>'nome',value->>'name',value#>>'{}')) is distinct from lower(alvo);
    if grau>0 then cond:=cond||jsonb_build_array((case when jsonb_typeof(c)='object' then c else '{}'::jsonb end)
      ||jsonb_build_object('nome',alvo,'grau',grau,'possui_grau',true,'cumulativo',true)); end if;
    patch:=patch||jsonb_build_object('activeConditions',cond);
  end if;
  for c in select value from jsonb_array_elements(cond) loop
    nome:=lower(coalesce(c->>'nome',c->>'name',c->>'id',c#>>'{}'));
    if nome='fatigado' then fadiga:=coalesce((c->>'grau')::int,1);
    elsif nome in ('envenenado','doente') then outras:=outras+coalesce((c->>'grau')::int,1); end if;
  end loop;
  absorvida:=least(absorvida,fadiga);
  select f.out_resultados,f.out_zerados_fadiga into efetivos,zeros from com13_integridade.cascata_individual(raw,feridas,fadiga-absorvida+outras) f;
  select f.out_zerados_fadiga into novas from com13_integridade.cascata_individual(raw,feridas,fadiga-absorvida) f;
  if cardinality(novas)>0 and not (tipo='RENOVAR' or (tipo='CONDICAO' and alvo='Fatigado')) then
    if tipo='CONFERIR' then raise exception 'Fadiga histórica ambígua' using errcode='55000'; end if;
    novas:='{}';
  end if;
  foreach i in array novas loop absorvida:=absorvida+raw[i+1]; end loop;
  feridas:=array(select distinct n from unnest(feridas||novas) n order by n);
  temporarios:=array(select n from unnest(zeros) n where not n=any(feridas) order by n);
  usados:=array(select distinct n from unnest(feridas||temporarios||gastos) n order by n);
  for i in 0..5 loop
    if tipo='CONFERIR' and (efetivos[i+1] <> (d->>('chamber-'||i))::int or
        (i=any(temporarios)) <> ((d->'fatigueZeroedChambers') @> jsonb_build_array(i))) then
      raise exception 'Projeção histórica divergente' using errcode='55000'; end if;
    patch:=patch||jsonb_build_object('chamber-'||i,efetivos[i+1]::text,'chamber-'||i||'-mark',i=any(feridas||temporarios));
    if i=any(defesa) then nova_def:=nova_def+efetivos[i+1]; else nova_ini:=nova_ini+efetivos[i+1]; end if;
  end loop;
  if nova_def<>base_def then patch:=patch||jsonb_build_object('defesa',(coalesce(nullif(d->>'defesa','')::int,base_def)+nova_def-base_def)::text); end if;
  if nova_ini<>base_ini then patch:=patch||jsonb_build_object('iniciativa',(coalesce(nullif(d->>'iniciativa','')::int,base_ini)+nova_ini-base_ini)::text); end if;
  return patch||jsonb_build_object('defenseIndices6B',defesa,'consumedChambers',gastos,'damagedChambers',feridas,'fatigueZeroedChambers',temporarios,
    'markedChambers',array(select distinct n from unnest(feridas||temporarios) n order by n),'usedChambers',usados,'fatigueAbsorbed6B',absorvida);
end $$;

-- Somente a resposta do titular contém o seu recibo. A projeção atual acompanha reconciliações.
create function public.ler_6b_individual(p_mesa uuid,p_ficha uuid,p_op uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare f public.fichas; r jsonb;
begin
 select * into f from public.fichas where id=p_ficha;
 if auth.uid() is null or not found or com13_integridade.vinculo_6b(f,p_mesa,auth.uid()) is not true then
   raise exception 'Ficha indisponível' using errcode='42501'; end if;
 select resultado into r from com13_integridade.recibos_6b_ficha where ficha_id=p_ficha and ator=auth.uid() and op_id=p_op
   and pedido->>'mesa'=p_mesa::text and aplicado;
 return jsonb_build_object('ativo',exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa),
   'ficha',f.id,'versao',coalesce((f.dados->>'versao6B')::bigint,0),'dados',f.dados,'recibo',r);
end $$;

-- O controlador histórico continua sendo a única implementação de reserva/débito.
-- Apenas a entrada pública de ataque ordinário em mesa aderente passa a exigir o comando conjunto.
do $copiar$
declare original regprocedure:='public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure;
 prefixo text:='CREATE OR REPLACE FUNCTION public.gerenciar_acao_combate('; ddl text:=pg_catalog.pg_get_functiondef(original);
begin
 if left(ddl,length(prefixo))<>prefixo then raise exception 'Definição inesperada do controlador de ações'; end if;
 execute overlay(ddl placing 'CREATE FUNCTION com13_integridade.gerenciar_acao_base_6b(' from 1 for length(prefixo));
end $copiar$;
revoke all on function com13_integridade.gerenciar_acao_base_6b(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text) from public,anon,authenticated,service_role;

create or replace function public.gerenciar_acao_combate(p_mesa_id uuid,p_combate_id uuid,p_token_id uuid,p_operacao text,p_op_id text,
 p_action_type text default null,p_cost integer default null,p_reservation_id text default null,p_is_reaction boolean default false,
 p_result_revealed boolean default false,p_mapa_id uuid default null,p_round integer default null,p_expected_version bigint default null,p_justificativa text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; oper text:=lower(btrim(p_operacao));
begin
 if auth.uid() is null or com13_integridade.usuario_na_mesa(p_mesa_id,auth.uid()) is not true then raise exception 'Mesa indisponível' using errcode='42501'; end if;
 if oper in ('reserve','commit') and exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id) then
   select e into item from public.mesas m cross join lateral jsonb_array_elements(m.combate_ativo->'ordem') e
     where m.id=p_mesa_id and e->>'token_id'=p_token_id::text and e->>'owner_type'='player' for update of m nowait;
   if found and ((oper='reserve' and lower(btrim(p_action_type))='atacar') or (oper='commit' and exists(
     select from jsonb_array_elements(item#>'{action_state,ledger}') l where l->>'reservationId'=btrim(p_reservation_id) and l->>'actionType'='atacar'))) then
     raise exception 'Ataque ordinário exige confirmação conjunta do 6B' using errcode='55000';
   end if;
 end if;
 return com13_integridade.gerenciar_acao_base_6b(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_reservation_id,
   p_is_reaction,p_result_revealed,p_mapa_id,p_round,p_expected_version,p_justificativa);
end $$;

-- A proposta de procedência especializa estes contratos privados.
create function com13_integridade.municao_inesgotavel(sala uuid, ficha uuid, arma text)
returns boolean language sql stable set search_path='' as $$ select false $$;

create function com13_integridade.saldo_apos_disparo(sala uuid,ficha uuid,arma text,saldo integer,capacidade integer)
returns integer language plpgsql set search_path='' as $$
begin
 if capacidade is null or capacidade<=0 or saldo is null or saldo not between 1 and capacidade then
   raise exception 'Munição indisponível' using errcode='PT409';
 end if;
 return saldo-1;
end $$;
revoke all on function com13_integridade.municao_inesgotavel(uuid,uuid,text),
 com13_integridade.saldo_apos_disparo(uuid,uuid,text,int,int) from public,anon,authenticated,service_role;

create function public.operar_6b_individual(
  p_mesa uuid,p_ficha uuid,p_versao bigint,p_op uuid,p_tipo text,p_indices integer[],
  p_combate uuid default null,p_token uuid default null,p_rodada integer default null,p_versao_acao bigint default null,p_args jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare titular uuid:=auth.uid(); mesa public.mesas; ficha public.fichas; anterior com13_integridade.recibos_6b_ficha;
  versao_atual bigint; pedido jsonb; alteracoes jsonb; resultado jsonb; valores integer[]; reserva jsonb; debito jsonb;
  atual jsonb; estado jsonb; arma jsonb; capacidade integer; municao integer;
begin
  if titular is null or not com13_integridade.usuario_na_mesa(p_mesa,titular) then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  select * into mesa from public.mesas where id=p_mesa for update nowait;
  if not found then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  if p_tipo='ATAQUE' then
    perform from public.mesa_tokens where id=p_token and mesa_id=p_mesa and owner_ref=p_ficha and owner_type='player' and owner_user_id=titular for share nowait;
    if not found then raise exception 'Token incompatível' using errcode='42501'; end if;
  end if;
  select * into ficha from public.fichas where id=p_ficha for update nowait;
  if not found or com13_integridade.vinculo_6b(ficha,p_mesa,titular) is not true then raise exception 'Ficha indisponível' using errcode='42501'; end if;
  if p_op is null or p_versao is null or p_versao<0 or p_indices is null or p_tipo is null or p_tipo not in ('CONSUMO','ATAQUE','DANO','CURA','CONDICAO','DEFESA','RENOVAR')
    or jsonb_typeof(p_args) is distinct from 'object' or cardinality(p_indices)>6
    or (p_tipo in ('RENOVAR','CONDICAO') and cardinality(p_indices)<>0)
    or (p_tipo='CONDICAO' and (p_args - array['nome','grau'] <> '{}' or not p_args ?& array['nome','grau']))
    or (p_tipo='ATAQUE' and (p_combate is null or p_token is null or p_rodada is null or p_versao_acao is null or
       p_args - array['versaoCombate','arma','modalidade'] <> '{}' or not p_args ?& array['versaoCombate','arma','modalidade']))
    or (p_tipo<>'ATAQUE' and (p_combate is not null or p_token is not null or p_rodada is not null or p_versao_acao is not null))
    or (p_tipo='CONSUMO' and p_args<>'{}' and (p_args-array['arma','modalidade']<>'{}' or not p_args ?& array['arma','modalidade']
      or coalesce(p_args->>'modalidade','') not in ('arma_longa','arma_curta')))
    or (p_tipo not in ('ATAQUE','CONDICAO','CONSUMO') and p_args <> '{}') then raise exception 'Pedido inválido' using errcode='22023'; end if;
  perform com13_integridade.indices_6b(to_jsonb(p_indices));
  pedido:=jsonb_build_object('tipo',p_tipo,'mesa',p_mesa,'versao',p_versao,'indices',p_indices,'combate',p_combate,'token',p_token,'rodada',p_rodada,'versaoAcao',p_versao_acao,'args',p_args);
  select * into anterior from com13_integridade.recibos_6b_ficha where ficha_id=p_ficha and op_id=p_op;
  if found then
    if anterior.ator<>titular or anterior.pedido<>pedido or not anterior.aplicado then raise exception 'Identificador divergente' using errcode='PT409'; end if;
    return anterior.resultado||jsonb_build_object('replay',true);
  end if;
  if not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa) then raise exception 'Protocolo inativo nesta mesa' using errcode='55000'; end if;
  select coalesce(max(versao),0) into versao_atual from com13_integridade.recibos_6b_ficha where ficha_id=p_ficha;
  if versao_atual<>p_versao or versao_atual<>coalesce((ficha.dados->>'versao6B')::bigint,0) then raise exception 'Versão obsoleta' using errcode='PT409'; end if;
  if ficha.dados->>'tipo_ficha' is distinct from 'jogador' or coalesce((ficha.dados->>'freeEdit')::boolean,false) then
    raise exception 'Modalidade não admitida' using errcode='55000'; end if;
  if versao_atual=0 then
    if exists(select from jsonb_each(ficha.dados) e where e.key like 'fadiga-%' and e.value='true') and not coalesce((ficha.dados->>'_fatigueMigrated')::boolean,false) then
      raise exception 'Fadiga legada exige conciliação' using errcode='55000'; end if;
    ficha.dados:=com13_integridade.reconciliar_6b(ficha.dados);
    perform com13_integridade.transicao_6b(ficha.dados,'CONFERIR','{}','{}');
  end if;
  if p_tipo='CONSUMO' and coalesce((mesa.combate_ativo->>'ativo')::boolean,false) then raise exception 'Combate exige vínculo com a ação' using errcode='55000'; end if;
  select coalesce(array_agg((ficha.dados->>('chamber-'||n))::int order by ord),'{}') into valores from unnest(p_indices) with ordinality p(n,ord);
  alteracoes:=com13_integridade.transicao_6b(ficha.dados,p_tipo,p_indices,p_args)||jsonb_build_object('versao6B',versao_atual+1);
  if p_tipo='ATAQUE' then
    estado:=mesa.combate_ativo;
    atual:=estado->'ordem'->((estado->>'turno_atual_idx')::int);
    if estado->>'ativo' is distinct from 'true' or estado->>'id' is distinct from p_combate::text or atual->>'token_id' is distinct from p_token::text
      or (estado->>'versao')::bigint is distinct from (p_args->>'versaoCombate')::bigint or (estado->>'round')::int is distinct from p_rodada
      or not exists(select from public.mesa_tokens where id=p_token and mapa_id=(estado->>'mapa_id')::uuid) then
      raise exception 'Contexto de ataque obsoleto' using errcode='PT409'; end if;
  end if;
  if p_tipo='ATAQUE' or (p_tipo='CONSUMO' and p_args ? 'arma') then
    if p_args->>'modalidade' is null or p_args->>'modalidade' not in ('corpo_a_corpo','arma_curta','arma_longa') or nullif(p_args->>'arma','') is null then
      raise exception 'Modalidade inválida' using errcode='22023'; end if;
    if p_args->>'arma'='__unarmed__' then
      if p_args->>'modalidade'<>'corpo_a_corpo' then raise exception 'Ataque desarmado exige corpo a corpo' using errcode='22023'; end if;
    else
      select item into arma from jsonb_array_elements(coalesce(ficha.dados->'inventoryItems','[]')) item
        where item->>'id'=p_args->>'arma' and item->>'group'='armas' and item->>'equipped'='true' and coalesce(item->>'storageLocation','solto')='solto'
          and coalesce((item->>'qty')::int,1)>0;
      if not found or (select count(*) from jsonb_array_elements(ficha.dados->'inventoryItems') e where e->>'id'=p_args->>'arma')<>1 then
        raise exception 'Arma indisponível' using errcode='PT409'; end if;
      if p_args->>'modalidade'='corpo_a_corpo' then
        if not (coalesce(arma->>'listId','')='armas_corpo_a_corpo' or lower(coalesce(arma#>>'{attrs,subtipo}','')) in ('ambos','corpo_a_corpo')
           or lower(coalesce(arma#>>'{attrs,alcance}','')) ~ '(corpo[ -]a[ -]corpo|c[.]a[.]c)') then
          raise exception 'Modalidade sem classificação inequívoca' using errcode='55000'; end if;
      elsif public.inspecionar_equipamento_mira_combate(ficha.dados,p_args->>'modalidade',p_args->>'arma')->>'weaponIdMatchesCategory' is distinct from 'true' then
        raise exception 'Arma incompatível com a modalidade' using errcode='55000'; end if;
    end if;
    if p_args->>'modalidade' in ('arma_curta','arma_longa') then
      capacidade:=coalesce(nullif(arma->>'ammoMax','')::integer,
        nullif(substring(coalesce(arma#>>'{attrs,tambor}',arma#>>'{attrs,municao}','') from '^[0-9]+'),'')::integer,1);
      municao:=coalesce(nullif(arma->>'ammoCurrent','')::integer,capacidade);
      municao:=com13_integridade.saldo_apos_disparo(p_mesa,p_ficha,p_args->>'arma',municao,capacidade);
      arma:=arma||jsonb_build_object('ammoMax',capacidade,'ammoCurrent',municao,
        'autoReloadCount',coalesce((arma->>'autoReloadCount')::integer,0),'_justReloaded',false);
      alteracoes:=alteracoes||jsonb_build_object('inventoryItems',(select jsonb_agg(case when v->>'id'=p_args->>'arma' then arma else v end order by ord)
        from jsonb_array_elements(ficha.dados->'inventoryItems') with ordinality t(v,ord)));
    end if;
  end if;
  if p_tipo='ATAQUE' then
    if atual#>>'{action_state,aimState,status}'='active' or coalesce((atual#>>'{action_state,reservedActions}')::integer,0)>0 then
      raise exception 'Mira ou reserva exige operação própria' using errcode='55000'; end if;
    reserva:=com13_integridade.gerenciar_acao_base_6b(p_mesa,p_combate,p_token,'reserve',p_op::text||'-r','atacar',p_round=>p_rodada,p_expected_version=>p_versao_acao);
    if (reserva#>>'{result,idempotentReplay}')::boolean is distinct from false then raise exception 'Reserva preexistente' using errcode='PT409'; end if;
    debito:=com13_integridade.gerenciar_acao_base_6b(p_mesa,p_combate,p_token,'commit',p_op::text||'-c',p_reservation_id=>reserva#>>'{result,reservationId}',p_round=>p_rodada);
    if (debito#>>'{result,idempotentReplay}')::boolean is distinct from false or debito#>>'{result,status}' is distinct from 'committed' then
      raise exception 'Débito não confirmado' using errcode='PT409'; end if;
  end if;
  resultado:=jsonb_build_object('opId',p_op,'ficha',p_ficha,'mesa',p_mesa,'versao',versao_atual+1,'alteracoes',alteracoes,'valores',valores,'acao',debito->'result');
  insert into com13_integridade.recibos_6b_ficha(ficha_id,versao,op_id,ator,pedido,resultado) values(p_ficha,versao_atual+1,p_op,titular,pedido,resultado);
  update public.fichas set dados=ficha.dados||alteracoes,updated_at=now() where id=p_ficha;
  if not exists(select from com13_integridade.recibos_6b_ficha where ficha_id=p_ficha and op_id=p_op and aplicado) then raise exception 'Projeção não confirmada' using errcode='40001'; end if;
  return resultado;
end $$;
revoke all on function com13_integridade.campos_cilindro(jsonb),com13_integridade.indices_6b(jsonb),
  com13_integridade.reconciliar_6b(jsonb),com13_integridade.cascata_individual(integer[],integer[],integer),com13_integridade.transicao_6b(jsonb,text,integer[],jsonb),com13_integridade.preservar_6b_ficha(),com13_integridade.vinculo_6b(public.fichas,uuid,uuid),
  public.ler_6b_individual(uuid,uuid,uuid), public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.ler_6b_individual(uuid,uuid,uuid),public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb) to authenticated;
-- O espelho local conserva a base de edição. A versão também distingue A → B → A.
alter table public.mesas add column versao_cena_6b bigint not null default 0;
create table com13_integridade.recibos_cena_6b (
 mesa_id uuid references public.mesas(id) on delete cascade, op uuid, autor uuid not null,
 pedido bytea not null, versao bigint not null, tx xid8 not null default pg_current_xact_id(),
 municao jsonb,
 primary key(mesa_id,op),unique(mesa_id,versao)
);
alter table com13_integridade.recibos_cena_6b enable row level security;
revoke all on com13_integridade.recibos_cena_6b from public,anon,authenticated,service_role;
create function com13_integridade.versionar_cena() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.cena_ativa is not distinct from old.cena_ativa then new.versao_cena_6b:=old.versao_cena_6b; return new; end if;
 if exists(select from com13_integridade.mesas_6b_ativo where mesa_id=old.id) and not exists(
   select from com13_integridade.recibos_cena_6b where mesa_id=old.id and versao=old.versao_cena_6b+1 and tx=pg_current_xact_id()) then
   raise exception 'Cena protegida. Reabra a cena no cliente compatível.' using errcode='PT409'; end if;
 new.versao_cena_6b:=old.versao_cena_6b+1;
 return new;
end $$;
create trigger versionar_cena_6b before update of cena_ativa,versao_cena_6b on public.mesas for each row execute function com13_integridade.versionar_cena();
create function com13_integridade.gravar_cena_6b(p_mesa uuid,p_mapa uuid,p_versao bigint,p_op uuid,p_cena jsonb,p_entidade uuid,p_token uuid,p_municao jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare m public.mesas; r com13_integridade.recibos_cena_6b; h bytea; item jsonb;
begin
 if auth.uid() is null or p_op is null or p_versao is null or jsonb_typeof(p_cena) is distinct from 'array' then
   raise exception 'Pedido inválido' using errcode='22023'; end if;
 select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
 if not found then raise exception 'Mesa indisponível' using errcode='42501'; end if;
 h:=sha256(convert_to(jsonb_build_array(p_mapa,p_versao,p_cena,p_entidade,p_token)::text,'UTF8'));
 select * into r from com13_integridade.recibos_cena_6b where mesa_id=p_mesa and op=p_op;
 if found then
   if r.pedido<>h or r.autor<>auth.uid() or r.municao is distinct from p_municao then raise exception 'Pedido divergente' using errcode='PT409'; end if;
   return r.versao;
 end if;
 if m.versao_cena_6b<>p_versao then raise exception 'A cena mudou em outra sessão' using errcode='PT409'; end if;
 if not exists(select from jsonb_array_elements(m.mapas) mapa where mapa->>'id'=p_mapa::text) then raise exception 'Mapa indisponível' using errcode='42501'; end if;
 if (p_entidade is null)<>(p_token is null) then raise exception 'Token e instância obrigatórios' using errcode='22023'; end if;
 if p_entidade is not null then
   perform from public.mesa_tokens where mesa_id=p_mesa and mapa_id=p_mapa and id=p_token and owner_type='creature' and owner_ref=p_entidade for share nowait;
   if not found or not exists(select from jsonb_array_elements(p_cena) e where e->>'instanceId'=p_entidade::text) then raise exception 'Instância divergente' using errcode='42501'; end if;
 end if;
 if exists(select from jsonb_array_elements(p_cena) e group by e->>'instanceId' having e->>'instanceId' is null or count(*)>1) then
   raise exception 'Instância ausente ou duplicada' using errcode='22023'; end if;
 -- O token já validado representa a mesma instância em qualquer mapa.
 -- As demais entidades continuam sujeitas à delimitação da edição por mapa.
 for item in select n from jsonb_array_elements(p_cena) n where not exists(select from jsonb_array_elements(coalesce(m.cena_ativa,'[]')) o where o=n)
   union all select o from jsonb_array_elements(coalesce(m.cena_ativa,'[]')) o where not exists(select from jsonb_array_elements(p_cena) n where n=o) loop
   if (item->>'instanceId')::uuid is distinct from p_entidade and exists(
     select from public.mesa_tokens where mesa_id=p_mesa and owner_type='creature'
       and owner_ref=(item->>'instanceId')::uuid and mapa_id<>p_mapa) then
     raise exception 'Instância vinculada a outro mapa' using errcode='42501'; end if;
 end loop;
 -- Salvar a mesma cena é uma leitura de confirmação, sem criar uma mutação.
 if m.cena_ativa is not distinct from p_cena then return p_versao; end if;
 insert into com13_integridade.recibos_cena_6b(mesa_id,op,autor,pedido,versao,municao) values(p_mesa,p_op,auth.uid(),h,p_versao+1,p_municao);
 update public.mesas set cena_ativa=p_cena where id=p_mesa;
 return p_versao+1;
end $$;
create function public.salvar_cena_6b(p_mesa uuid,p_mapa uuid,p_versao bigint,p_op uuid,p_cena jsonb,p_entidade uuid default null,p_token uuid default null) returns bigint
language sql security definer set search_path='' as $$
 select com13_integridade.gravar_cena_6b(p_mesa,p_mapa,p_versao,p_op,p_cena,p_entidade,p_token,null)
$$;
revoke all on function com13_integridade.gravar_cena_6b(uuid,uuid,bigint,uuid,jsonb,uuid,uuid,jsonb),
 com13_integridade.versionar_cena(),public.salvar_cena_6b(uuid,uuid,bigint,uuid,jsonb,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.salvar_cena_6b(uuid,uuid,bigint,uuid,jsonb,uuid,uuid) to authenticated;
commit;
