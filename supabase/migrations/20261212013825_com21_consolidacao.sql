-- Instalar após os seis contratos do manifesto, com o mesmo owner. Sem adesão automática.
begin;

-- Estabiliza também o vínculo do jogador, que pode mudar sem UPDATE da mesa.
create function com13_integridade.bloquear_ator_combate(sala uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare mestre uuid;
begin
  if auth.uid() is null or com13_integridade.usuario_na_mesa(sala,auth.uid()) is not true then
    raise exception 'Mesa indisponível' using errcode='42501';
  end if;
  select mestre_id into mestre from public.mesas where id=sala for update nowait;
  if not found then raise exception 'Mesa indisponível' using errcode='42501'; end if;
  if mestre is distinct from auth.uid() then
    perform from public.membros_mesa where mesa_id=sala and usuario_id=auth.uid() for share nowait;
    if not found then raise exception 'Participação encerrada' using errcode='42501'; end if;
  end if;
end $$;
revoke all on function com13_integridade.bloquear_ator_combate(uuid) from public,anon,authenticated,service_role;

-- As assinaturas, OIDs, ACLs e corpos históricos são conservados. A inserção é
-- restrita a definições conhecidas e falha atomicamente se a âncora divergir.
do $locks$
declare f record; ddl text;
begin
  for f in select * from (values
    ('public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure,
     'SELECT * INTO mesa_row FROM public.mesas WHERE id = p_mesa_id FOR UPDATE;',
     $guard$
     IF NOT FOUND OR mesa_row.mestre_id IS DISTINCT FROM auth.uid() THEN
       RAISE EXCEPTION 'Autoridade da mesa alterada' USING ERRCODE='42501';
     END IF;
     IF p_acao IN ('iniciar','adicionar') AND EXISTS(SELECT FROM com13_integridade.mesas_com18
        WHERE mesa=p_mesa_id AND automacao<>'ativa') THEN
       RAISE EXCEPTION 'Automação indisponível para novos participantes' USING ERRCODE='55000'; END IF;
     IF p_acao IN ('proximo','encerrar') AND EXISTS(SELECT FROM com13_integridade.mesas_com18 WHERE mesa=p_mesa_id AND automacao='drenando')
       AND (EXISTS(SELECT FROM jsonb_array_elements(mesa_row.combate_ativo->'solicitacoes_reacao') r WHERE r->>'status'='pending')
         OR EXISTS(SELECT FROM jsonb_array_elements(mesa_row.combate_ativo->'oportunidades_reacao') r WHERE r->>'status'='open')) THEN
       RAISE EXCEPTION 'Concilie solicitações e oportunidades antes de avançar' USING ERRCODE='PT409'; END IF;
     IF p_acao='encerrar' AND EXISTS(SELECT FROM com13_integridade.mesas_6b_ativo WHERE mesa_id=p_mesa_id)
       AND EXISTS(SELECT FROM jsonb_array_elements(mesa_row.combate_ativo->'ordem') e
         WHERE coalesce((e#>>'{action_state,reservedActions}')::int,0)>0 OR EXISTS(
           SELECT FROM jsonb_array_elements(e#>'{action_state,ledger}') l WHERE l->>'status'='reserved')) THEN
       RAISE EXCEPTION 'Resolva as reservas antes de encerrar o combate' USING ERRCODE='PT409';
     END IF;$guard$),
    ('public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,int,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,int,bigint,bigint,text)'::regprocedure,
     E'declare m public.mesas;\nbegin', E'\n  perform com13_integridade.bloquear_ator_combate(p_mesa_id);\n  perform from public.mesa_tokens where mesa_id=p_mesa_id and id=p_token_id for share nowait;'),
    ('public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,int,bigint,bigint,text)'::regprocedure,
     E'begin\n  if lower(btrim(p_operacao))', ''),
    ('com13_integridade.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)'::regprocedure,
     'select * into mesa from public.mesas where id=p_mesa for update nowait;',
     E'\n  perform com13_integridade.bloquear_ator_combate(p_mesa);'),
    ('public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,int,bigint)'::regprocedure,
     'perform from public.mesas where id=p_mesa for update nowait;',
     E'\n  perform com13_integridade.bloquear_ator_combate(p_mesa);')
  ) v(rotina,ancora,acrescimo) loop
    ddl:=replace(pg_catalog.pg_get_functiondef(f.rotina),E'\r\n',E'\n');
    if cardinality(string_to_array(ddl,f.ancora))<>2 then raise exception 'Definição divergente de %',f.rotina; end if;
    if f.acrescimo='' then
      ddl:=replace(ddl,f.ancora,E'begin\n  perform com13_integridade.bloquear_ator_combate(p_mesa_id);\n  perform from public.mesa_tokens where mesa_id=p_mesa_id and id=p_token_id for share nowait;\n  if lower(btrim(p_operacao))');
    else ddl:=replace(ddl,f.ancora,f.ancora||f.acrescimo); end if;
    execute ddl;
  end loop;
end $locks$;

-- Leitura conserva a autorização sem lock da projeção. Na escrita a autoridade
-- do mestre vem da própria mesa bloqueada, e o defensor fixa vínculo e token.
create or replace function xerife_6b.autorizar_instancia(p_mesa uuid,p_instance uuid default null,p_modo text default 'mestre')
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_modo='leitura' then
    if auth.uid() is not null and (public.is_mestre_da_mesa(p_mesa) or exists(
      select from public.mesa_tokens t join public.membros_mesa m on m.mesa_id=t.mesa_id and m.usuario_id=t.owner_user_id
      where t.mesa_id=p_mesa and t.owner_ref=p_instance and t.owner_type='creature' and t.owner_user_id=auth.uid())) then return; end if;
  else
    perform com13_integridade.bloquear_ator_combate(p_mesa);
    if public.is_mestre_da_mesa(p_mesa) then return; end if;
    if p_modo='defensor' then
      perform from public.mesa_tokens where mesa_id=p_mesa and owner_ref=p_instance and owner_type='creature'
        and owner_user_id=auth.uid() order by id for share nowait;
      if found then return; end if;
    end if;
  end if;
  raise exception 'Autoridade de instância indisponível' using errcode='42501';
end $$;

create table com13_integridade.recibos_orcamento (
 mesa uuid references public.mesas on delete cascade, combate uuid,token uuid,op text,ator uuid not null,
 impressao bytea not null, resumo jsonb, versao bigint not null, produtor text not null default 'orcamento', mestre boolean not null default false,primary key(mesa,combate,token,op)
);
alter table com13_integridade.recibos_orcamento enable row level security;
revoke all on com13_integridade.recibos_orcamento from public,anon,authenticated,service_role;
-- A confirmação do orçamento continua no controlador original. O preparo pode
-- usar a reserva de uma criatura, mas seu débito final pertence ao resolvedor.
create or replace function public.gerenciar_acao_combate(
  p_mesa_id uuid,p_combate_id uuid,p_token_id uuid,p_operacao text,p_op_id text,
  p_action_type text default null,p_cost integer default null,p_reservation_id text default null,
  p_is_reaction boolean default false,p_result_revealed boolean default false,p_mapa_id uuid default null,
  p_round integer default null,p_expected_version bigint default null,p_justificativa text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; oper text:=lower(btrim(p_operacao)); protegido boolean; resposta jsonb; r com13_integridade.recibos_orcamento;
 h bytea:=sha256(convert_to(jsonb_build_array(oper,p_action_type,p_cost,p_reservation_id,p_is_reaction,p_result_revealed,p_mapa_id,
   p_round,p_expected_version,p_justificativa)::text,'UTF8'));
begin
  perform com13_integridade.bloquear_ator_combate(p_mesa_id);
  perform from public.mesa_tokens where mesa_id=p_mesa_id and id=p_token_id for share nowait;
  protegido:=nullif(btrim(p_op_id),'') is not null and exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id);
  if protegido then
    select * into r from com13_integridade.recibos_orcamento where mesa=p_mesa_id and combate=p_combate_id and token=p_token_id and op=btrim(p_op_id);
    if found then
      if not public.is_mestre_da_mesa(p_mesa_id) and not exists(select from public.mesa_tokens where id=p_token_id and mesa_id=p_mesa_id and owner_user_id=auth.uid()) then
        raise exception 'Combatente indisponível' using errcode='42501'; end if;
      if r.produtor<>'orcamento' or (r.mestre and not public.is_mestre_da_mesa(p_mesa_id)) or (r.ator,r.impressao) is distinct from (auth.uid(),h) then raise exception 'UUID divergente' using errcode='PT409'; end if;
      if r.resumo is null then raise exception 'Ação confirmada sem detalhe' using errcode='PT410'; end if;
      return public.obter_combate_publico(p_mesa_id)||jsonb_build_object('result',r.resumo||jsonb_build_object('idempotentReplay',true));
    end if;
  end if;
  if oper not in ('commit','cancel') and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa_id and automacao<>'ativa') then
    raise exception 'Conclua as reservas existentes antes da suspensão' using errcode='55000'; end if;
  if oper in ('reserve','commit') then
    if exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id) then
      select e into item from public.mesas m cross join lateral jsonb_array_elements(m.combate_ativo->'ordem') e
        where m.id=p_mesa_id and e->>'token_id'=p_token_id::text;
      if (oper='reserve' and item->>'owner_type'='player' and lower(btrim(p_action_type))='atacar')
        or (oper='commit' and (item->>'owner_type'='player' or exists(
          select from com13_integridade.mesas_com18 where mesa=p_mesa_id))
          and exists(select from jsonb_array_elements(item#>'{action_state,ledger}') l
            where l->>'reservationId'=btrim(p_reservation_id) and l->>'actionType'='atacar')) then
        raise exception 'Confirme o ataque preparado na mesa' using errcode='55000';
      end if;
    end if;
  end if;
  resposta:=com13_integridade.gerenciar_acao_base_6b(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,
    p_action_type,p_cost,p_reservation_id,p_is_reaction,p_result_revealed,p_mapa_id,p_round,p_expected_version,p_justificativa);

  return resposta;
exception when lock_not_available then raise exception 'Mesa ocupada. Releia o orçamento.' using errcode='PT409';
end $$;

-- A reconciliação do painel identifica a operação por mesa, Xerife e UUID.
-- Ambas as escritas já detêm o lock da mesma mesa, inclusive em sessões concorrentes.
create function com13_integridade.verificar_uuid_painel() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_table_name='intervencoes' then
    if exists(select from com13_integridade.intencoes_reacao
        where intencao=new.operacao and mesa=new.mesa) then
      raise exception 'UUID do painel já utilizado' using errcode='PT409';
    end if;
  elsif exists(select from com13_integridade.intervencoes
      where operacao=new.intencao and mesa=new.mesa) then
    raise exception 'UUID do painel já utilizado' using errcode='PT409';
  end if;
  return new;
end $$;
create trigger uuid_painel before insert on com13_integridade.intervencoes
  for each row execute function com13_integridade.verificar_uuid_painel();
create trigger uuid_painel before insert on com13_integridade.intencoes_reacao
  for each row execute function com13_integridade.verificar_uuid_painel();

-- Escritas históricas da Data API não podem substituir o JSON do orçamento.
-- O invoker distingue o papel SQL efetivo do controlador privilegiado. JWT e
-- campos enviados pelo cliente não concedem esta capacidade.
create function com13_integridade.proteger_combate_conectado() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if current_user <> pg_catalog.pg_get_userbyid((select proowner from pg_catalog.pg_proc
      where oid='public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure))
    and public.protocolo_6b_ativo(old.id) then
    raise exception 'Use o controlador de combate da mesa' using errcode='PT409';
  end if;
  return new;
end $$;
create trigger com21_combate_conectado before update of combate_ativo on public.mesas
  for each row when (new.combate_ativo is distinct from old.combate_ativo)
  execute function com13_integridade.proteger_combate_conectado();

-- Identidade do item efetivamente alterado pelo produtor. Os formatos anteriores
-- já existem nos recibos individuais da COM-16 e de ataques vinculados da COM-18.
create function com13_integridade.arma_do_recibo(pedido jsonb) returns text
language sql immutable strict security invoker set search_path='' as $$
  select case pedido->>'tipo'
    when 'CONSUMO' then pedido#>>'{args,arma}'
    when 'RECARGA' then pedido#>>'{args,arma}'
    when 'ATAQUE' then pedido#>>'{args,arma}'
    when 'ATAQUE_VINCULADO' then pedido#>>'{resolucao,arma}'
  end
$$;
revoke all on function com13_integridade.arma_do_recibo(jsonb) from public,anon,authenticated,service_role;
create index com21_municao_por_arma on com13_integridade.recibos_6b_ficha
  (ficha_id,com13_integridade.arma_do_recibo(pedido),versao desc)
  where aplicado and resultado->'alteracoes' ? 'inventoryItems';

-- A ficha é a raiz do 6B, mas um equipamento pode mudar de titular.
create table com13_integridade.equipamentos (
 mesa uuid not null references public.mesas on delete cascade, arma text not null,
 ficha uuid references public.fichas on delete set null, versao bigint not null default 1,
 estado jsonb not null, carregador_automatico boolean not null default false, retirado boolean not null default false, primary key(mesa,arma)
);
create index equipamentos_ficha on com13_integridade.equipamentos(ficha);
create table com13_integridade.movimentos_equipamento (
 mesa uuid not null references public.mesas on delete cascade, op uuid not null, ator uuid not null,
 pedido jsonb not null, resposta jsonb not null, instante timestamptz not null default now(), tx xid8 not null default pg_current_xact_id(), primary key(mesa,op,ator)
);
create unique index movimento_equipamento_confirmado on com13_integridade.movimentos_equipamento(mesa,op)
 where pedido->>'acao'<>'encerrado';
alter table com13_integridade.equipamentos enable row level security;
alter table com13_integridade.movimentos_equipamento enable row level security;
revoke all on com13_integridade.equipamentos,com13_integridade.movimentos_equipamento from public,anon,authenticated,service_role;

create function com13_integridade.estado_equipamento(item jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) from jsonb_each(item)
 where key in ('name','attrs','originalAttrs','listId','group','ammoMax','ammoCurrent','autoReloadCount','qty','upgraded')
 and value <> 'null'::jsonb and not (key='upgraded' and value='false') and not (key='autoReloadCount' and value='0')
$$;
revoke all on function com13_integridade.estado_equipamento(jsonb) from public,anon,authenticated,service_role;

create function public.operar_equipamento(p_mesa uuid,p_op uuid,p_acao text,p_ficha uuid,p_arma text,
 p_versao bigint,p_detalhes jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 m public.mesas; f public.fichas; destino public.fichas; eq com13_integridade.equipamentos;
 anterior com13_integridade.movimentos_equipamento; oferta com13_integridade.movimentos_equipamento;
 item jsonb; lista jsonb; unidades int; restante int; recipiente text; parte jsonb; outro jsonb; novo_id text; indice int; alvo uuid; v bigint; pos int; capacidade int;
 pedido jsonb:=jsonb_build_object('acao',p_acao,'ficha',p_ficha,'arma',p_arma,'versao',p_versao,'detalhes',p_detalhes);
 resposta jsonb;
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 select * into strict m from public.mesas where id=p_mesa;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) then
   raise exception 'Identificador ocupado' using errcode='PT409'; end if;
 if p_op is null or p_arma is null or p_acao is null or p_acao not in ('reconhecer','oferecer','oferecer_xerife','aceitar','melhoria_excepcional','retirar','repor','mover_pilha','consumir_pilha')
 or jsonb_typeof(p_detalhes) is distinct from 'object' then raise exception 'Pedido inválido' using errcode='22023'; end if;
 if not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then raise exception 'Adesão necessária' using errcode='55000'; end if;
 if p_acao in ('reconhecer','melhoria_excepcional','oferecer_xerife') and m.mestre_id is distinct from auth.uid() then raise exception 'Exclusivo do Xerife' using errcode='42501'; end if;
 if p_acao='aceitar' then
   select * into oferta from com13_integridade.movimentos_equipamento mov where mesa=p_mesa and op=(p_detalhes->>'solicitacao')::uuid
    and mov.pedido->>'acao' in ('oferecer','oferecer_xerife') and mov.pedido->>'ficha'=p_ficha::text and mov.pedido->>'arma'=p_arma and mov.pedido->>'versao'=p_versao::text;
   if not found then raise exception 'Oferta indisponível' using errcode='PT409'; end if;
   alvo:=(oferta.pedido#>>'{detalhes,destino}')::uuid;
 elsif p_acao in ('oferecer','oferecer_xerife') then alvo:=(p_detalhes->>'destino')::uuid; end if;
 perform from public.fichas where mesa_id=p_mesa and id in(p_ficha,alvo) order by id for update nowait;
 select * into strict f from public.fichas where mesa_id=p_mesa and id=p_ficha;
 if p_acao in ('aceitar','oferecer','oferecer_xerife') then
   select * into strict destino from public.fichas where mesa_id=p_mesa and id=alvo and id<>f.id and usuario_id<>f.usuario_id;
   perform from public.membros_mesa where mesa_id=p_mesa and usuario_id in(f.usuario_id,destino.usuario_id) order by usuario_id for share nowait;
   if (select count(distinct usuario_id) from public.membros_mesa where mesa_id=p_mesa and usuario_id in(f.usuario_id,destino.usuario_id))<>2
     or (p_acao='oferecer' and f.usuario_id is distinct from auth.uid())
     or (p_acao='aceitar' and (destino.usuario_id is distinct from auth.uid() or oferta.resposta->>'titularOrigem' is distinct from f.usuario_id::text
         or (oferta.pedido->>'acao'='oferecer_xerife' and oferta.ator is distinct from m.mestre_id)
         or oferta.resposta->>'destinatario' is distinct from auth.uid()::text)) then raise exception 'Participantes incompatíveis' using errcode='42501'; end if;
 end if;
 if p_acao in ('retirar','repor','mover_pilha','consumir_pilha') and auth.uid() is distinct from f.usuario_id and auth.uid() is distinct from m.mestre_id then
   raise exception 'Ficha indisponível' using errcode='42501'; end if;
 select * into anterior from com13_integridade.movimentos_equipamento mov where mesa=p_mesa and op=p_op and (ator=auth.uid() or mov.pedido->>'acao'<>'encerrado') order by (ator=auth.uid()) desc limit 1;
 if found then
   if (anterior.ator,anterior.pedido) is distinct from (auth.uid(),pedido) then raise exception 'UUID divergente' using errcode='PT409'; end if;
   return anterior.resposta;
 end if;
 if p_acao in ('aceitar','oferecer','oferecer_xerife','retirar','repor','mover_pilha','consumir_pilha','melhoria_excepcional') and exists(
   select from com13_integridade.armas_instancia where mesa=p_mesa and arma=p_arma and ficha_portadora is not null) then
   raise exception 'Relíquia sob custódia do Xerife' using errcode='42501';end if;
 select * into eq from com13_integridade.equipamentos where mesa=p_mesa and arma=p_arma for update;
 if p_acao='repor' then
   if eq.retirado is distinct from true or coalesce((eq.estado->>'qty')::int,1)<1 or exists(select from jsonb_array_elements(com13_integridade.inventario(f.dados)) j where j->>'id'=p_arma) then
     raise exception 'Item não está retirado' using errcode='PT409'; end if;
   item:=eq.estado;
 else
   select i,(n-1)::int into strict item,pos from jsonb_array_elements(com13_integridade.inventario(f.dados)) with ordinality x(i,n) where i->>'id'=p_arma;
 end if;
 if p_acao='reconhecer' then
   if eq.arma is not null or p_versao is distinct from coalesce((f.dados->>'versao6B')::bigint,0)
      or p_detalhes->'estado' is distinct from item or nullif(btrim(p_detalhes->>'motivo'),'') is null
      or exists(select from public.fichas z cross join lateral jsonb_array_elements(com13_integridade.inventario(z.dados)) i where z.mesa_id=p_mesa and z.id<>f.id and i->>'id'=p_arma)
      then raise exception 'Origem ambígua ou alterada' using errcode='PT409'; end if;
   insert into com13_integridade.equipamentos(mesa,arma,ficha,estado,carregador_automatico)
   values(p_mesa,p_arma,f.id,item,coalesce((p_detalhes->>'carregadorAutomatico')::boolean,false)); v:=1;
 else
   if eq.ficha is distinct from f.id or eq.versao is distinct from p_versao or
     com13_integridade.estado_equipamento(eq.estado) is distinct from com13_integridade.estado_equipamento(item) then raise exception 'Equipamento alterado' using errcode='PT409'; end if;
   v:=eq.versao;
   if p_acao in ('mover_pilha','consumir_pilha') then
     unidades:=(p_detalhes->>'quantidade')::int;
     restante:=coalesce((item->>'qty')::int,1)-unidades;
     recipiente:=p_detalhes->>'destino';
     if unidades is null or unidades<1 or restante<0 or eq.retirado or
       nullif(item->>'attachedWeaponId','') is not null or nullif(item->>'installedScopeId','') is not null then
       raise exception 'Quantidade ou vínculo incompatível' using errcode='PT409'; end if;
     lista:=com13_integridade.inventario(f.dados);
     if p_acao='mover_pilha' then
       if recipiente is null or recipiente not in ('solto','mochila','alforge') or recipiente=coalesce(item->>'storageLocation','solto')
         or item->>'listId'='animais' then raise exception 'Destino incompatível' using errcode='22023'; end if;
       parte:=item||jsonb_build_object('qty',unidades,'storageLocation',recipiente,'equipped',false);
       if p_detalhes->>'fundir' is not null then
         select x,(n-1)::int into strict outro,indice from jsonb_array_elements(lista) with ordinality a(x,n)
           where x->>'id'=p_detalhes->>'fundir' and x->>'id'<>p_arma and x->>'storageLocation'=recipiente;
         if coalesce((outro->>'equipped')::boolean,false) or coalesce((item->>'equipped')::boolean,false)
           or nullif(outro->>'installedScopeId','') is not null or nullif(outro->>'attachedWeaponId','') is not null
           or (outro-array['id','qty','storageLocation','equipped']) is distinct from (parte-array['id','qty','storageLocation','equipped'])
           or (item->>'group'='armas' and item->'ammoCurrent' is distinct from item->'ammoMax') then
           raise exception 'Pilhas incompatíveis' using errcode='PT409'; end if;
         novo_id:=outro->>'id'; outro:=outro||jsonb_build_object('qty',coalesce((outro->>'qty')::int,1)+unidades);
         update com13_integridade.equipamentos set estado=outro,versao=versao+1 where mesa=p_mesa and ficha=f.id
           and arma=novo_id and not retirado and versao=(p_detalhes->>'versaoDestino')::bigint;
         if not found then raise exception 'Pilha destino alterada' using errcode='PT409'; end if;
         lista:=jsonb_set(lista,array[indice::text],outro);
       elsif restante>0 then
         novo_id:=gen_random_uuid()::text; parte:=parte||jsonb_build_object('id',novo_id);
         insert into com13_integridade.equipamentos(mesa,ficha,arma,estado) values(p_mesa,f.id,novo_id,parte);
         lista:=lista||jsonb_build_array(parte);
       else
         item:=parte; restante:=unidades;
       end if;
     end if;
     item:=item||jsonb_build_object('qty',restante);
     update com13_integridade.equipamentos set estado=item,retirado=(restante=0),versao=versao+1
       where mesa=p_mesa and arma=p_arma returning versao into v;
     lista:=case when restante=0 then lista-pos else jsonb_set(lista,array[pos::text],item) end;
     update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',lista),updated_at=now() where id=f.id;
   elsif p_acao in ('retirar','repor') then
     if nullif(item->>'installedScopeId','') is not null or nullif(item->>'attachedWeaponId','') is not null then
       raise exception 'Desacople antes de retirar' using errcode='PT409'; end if;
     item:=item||jsonb_build_object('storageLocation','solto','equipped',false);
     update com13_integridade.equipamentos set retirado=(p_acao='retirar'),estado=item,versao=versao+1 where mesa=p_mesa and arma=p_arma returning versao into v;
     lista:=com13_integridade.inventario(f.dados);
     update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',case when p_acao='retirar' then lista-pos else lista||jsonb_build_array(item) end),
       updated_at=now() where id=f.id;
   elsif p_acao='aceitar' then
     if exists(select from jsonb_array_elements(com13_integridade.inventario(destino.dados)) i where i->>'id'=p_arma)
       or oferta.resposta->'origemAtualizada' is distinct from to_jsonb(f.updated_at) or oferta.resposta->'destinoAtualizado' is distinct from to_jsonb(destino.updated_at)
       or item is distinct from oferta.resposta->'item' or nullif(item->>'installedScopeId','') is not null or nullif(item->>'attachedWeaponId','') is not null then raise exception 'Item vinculado, duplicado ou alterado' using errcode='PT409'; end if;
     item:=(item-array['lastWeaponRoll','lastWeaponRollText','lastRangedRollText','lastMeleeRollText'])||jsonb_build_object('storageLocation','solto','equipped',false);
     update com13_integridade.equipamentos set ficha=destino.id,estado=item,versao=versao+1 where mesa=p_mesa and arma=p_arma returning versao into v;
     update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',com13_integridade.inventario(dados)-pos),updated_at=now() where id=f.id;
     update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',com13_integridade.inventario(dados)||jsonb_build_array(item)),updated_at=now() where id=destino.id;
   elsif p_acao='melhoria_excepcional' then
     if nullif(btrim(p_detalhes->>'motivo'),'') is null or p_detalhes-array['motivo','capacidade']<>'{}' then raise exception 'Justifique a exceção' using errcode='22023'; end if;
     capacidade:=(p_detalhes->>'capacidade')::int;
     if capacidade is null or item->>'ammoCurrent' is null or item->>'ammoMax' is null or capacidade<=(item->>'ammoMax')::int or item->>'group'<>'armas' then raise exception 'Aumento incompatível' using errcode='22023'; end if;
     item:=jsonb_set(item,'{attrs,tambor}',to_jsonb(capacidade))||jsonb_build_object('upgraded',true,'ammoMax',capacidade,'originalAttrs',coalesce(nullif(item->'originalAttrs','null'),item->'attrs'));
     update com13_integridade.equipamentos set estado=item,versao=versao+1 where mesa=p_mesa and arma=p_arma returning versao into v;
     update public.fichas set dados=jsonb_set(dados,array['inventoryItems',pos::text],item),updated_at=now() where id=f.id;
   end if;
 end if;
 resposta:=jsonb_strip_nulls(jsonb_build_object('op',p_op,'acao',p_acao,'versao',v,'arma',p_arma,'pilhaDestino',novo_id,'destinatario',destino.usuario_id,'titularOrigem',f.usuario_id,'origemAtualizada',f.updated_at,'destinoAtualizado',destino.updated_at,'item',item));
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 return resposta;
exception when no_data_found or too_many_rows or lock_not_available then raise exception 'Equipamento indisponível' using errcode='PT409';
end $$;
revoke all on function public.operar_equipamento(uuid,uuid,text,uuid,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.operar_equipamento(uuid,uuid,text,uuid,text,bigint,jsonb) to authenticated;

create function com13_integridade.proteger_municao_confirmada() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  movimento record;
  arma_atual text;
  sala_operacao uuid;
  inventario jsonb:=com13_integridade.inventario(new.dados);
  anterior jsonb:=com13_integridade.inventario(old.dados);
  enviada jsonb;
  gravada jsonb;
  quantidade integer;
begin
  select com13_integridade.arma_do_recibo(r.pedido),(r.pedido->>'mesa')::uuid into arma_atual,sala_operacao
    from com13_integridade.recibos_6b_ficha r
    where r.ficha_id=new.id and r.aplicado and r.transacao=pg_current_xact_id()
      and r.versao=coalesce((old.dados->>'versao6B')::bigint,0)+1
      and r.versao=(new.dados->>'versao6B')::bigint
      and r.resultado#>'{alteracoes,inventoryItems}'=inventario;

  -- A identidade reconhecida segue o titular mesmo quando o item sai do inventário.
  if exists(select from jsonb_array_elements(anterior) o join com13_integridade.equipamentos g on g.mesa=new.mesa_id and g.arma=o->>'id'
    where g.ficha=new.id and not exists(select from jsonb_array_elements(inventario) j where j->>'id'=g.arma))
    and exists(select from jsonb_array_elements(inventario) j where j->>'group'='armas'
      and not exists(select from jsonb_array_elements(anterior) o where o->>'id'=j->>'id')
      and not exists(select from public.itens_entregues_pendentes d where d.id::text=j->>'id' and d.ficha_id=new.id)) then
    raise exception 'Substituição de identidade sem procedência' using errcode='PT409'; end if;
  if exists(select from com13_integridade.equipamentos eq where eq.ficha=new.id and eq.mesa=new.mesa_id and not eq.retirado
      and not exists(select from jsonb_array_elements(inventario) j where j->>'id'=eq.arma)) then
    raise exception 'Inventário omite equipamento ativo. Releia a ficha.' using errcode='PT409'; end if;
  for movimento in select eq.*,i from jsonb_array_elements(inventario) i
    join com13_integridade.equipamentos eq on eq.mesa=new.mesa_id and eq.arma=i->>'id'
  loop
    if movimento.ficha is distinct from new.id or (select count(*) from jsonb_array_elements(inventario) j where j->>'id'=movimento.arma)<>1 then
      raise exception 'Equipamento pertence a outra ficha ou está duplicado' using errcode='PT409';
    end if;
    if movimento.arma=arma_atual then
      if (com13_integridade.estado_equipamento(movimento.i)-array['ammoCurrent','autoReloadCount'])
        is distinct from (com13_integridade.estado_equipamento(movimento.estado)-array['ammoCurrent','autoReloadCount']) then
        raise exception 'Disparo ou recarga alterou características' using errcode='PT409'; end if;
      update com13_integridade.equipamentos set estado=movimento.i,versao=versao+1 where mesa=new.mesa_id and arma=movimento.arma;
    elsif com13_integridade.estado_equipamento(movimento.i) is distinct from com13_integridade.estado_equipamento(movimento.estado) then
      raise exception 'Equipamento diverge do estado reconhecido' using errcode='PT409';
    end if;
  end loop;
  if exists(select from com13_integridade.mesas_6b_ativo where mesa_id=new.mesa_id)
    and exists(select from jsonb_array_elements(anterior) o
      join jsonb_array_elements(inventario) n on n->>'id'=o->>'id'
      where not exists(select from com13_integridade.equipamentos eq where eq.mesa=new.mesa_id and eq.arma=o->>'id')
        and o->>'group'='armas' and coalesce(o->>'ammoMax','0') not in ('','0')
        and (o->'ammoMax',coalesce(o->>'upgraded','false'),o#>>'{attrs,tambor}',o#>>'{attrs,municao}')
          is distinct from (n->'ammoMax',coalesce(n->>'upgraded','false'),n#>>'{attrs,tambor}',n#>>'{attrs,municao}')) then
    raise exception 'Alteração de capacidade ou melhoria requer confirmação específica' using errcode='PT409';
  end if;

  if arma_atual is not null then
    if exists(select from com13_integridade.mesas_com18 where mesa=sala_operacao)
     and not exists(select from com13_integridade.equipamentos where mesa=sala_operacao and ficha=new.id and arma=arma_atual and not retirado)
     and not exists(select from com13_integridade.recibos_6b_ficha r where r.ficha_id=new.id and r.aplicado
       and r.pedido->>'mesa'=sala_operacao::text and r.versao<(new.dados->>'versao6B')::bigint and com13_integridade.arma_do_recibo(r.pedido)=arma_atual and r.resultado->'alteracoes' ? 'inventoryItems') then
      raise exception 'Reconheça a origem da arma existente antes do disparo' using errcode='PT409'; end if;
    -- O comando pode alterar apenas um item preexistente. Inclusive para armas
    -- ainda sem histórico, todos os demais itens devem ser os mesmos de OLD.
    if (select count(*) from jsonb_array_elements(anterior) i where i->>'id'=arma_atual)<>1
      or (select count(*) from jsonb_array_elements(inventario) i where i->>'id'=arma_atual)<>1
      or (select jsonb_agg(i order by n) from jsonb_array_elements(anterior) with ordinality x(i,n)
          where i->>'id' is distinct from arma_atual)
        is distinct from
         (select jsonb_agg(i order by n) from jsonb_array_elements(inventario) with ordinality x(i,n)
          where i->>'id' is distinct from arma_atual) then
      raise exception 'Transição de munição alterou outro item' using errcode='PT409';
    end if;
  end if;

  for movimento in
    select ids.arma,ultimo.itens from (
      select i->>'id' as arma from jsonb_array_elements(anterior) i
      union select i->>'id' from jsonb_array_elements(inventario) i
    ) ids cross join lateral (
      select r.resultado#>'{alteracoes,inventoryItems}' as itens from com13_integridade.recibos_6b_ficha r
      where r.ficha_id=new.id and r.aplicado and r.resultado->'alteracoes' ? 'inventoryItems'
        and com13_integridade.arma_do_recibo(r.pedido)=ids.arma
      order by r.versao desc limit 1
    ) ultimo where not exists(select from com13_integridade.equipamentos eq where eq.mesa=new.mesa_id and eq.arma=ids.arma)
  loop
    select count(*),jsonb_agg(i)->0 into quantidade,enviada from jsonb_array_elements(inventario) i where i->>'id'=movimento.arma;
    if quantidade=0 then
      if exists(select from jsonb_array_elements(inventario) n where n->>'group'='armas'
        and not exists(select from jsonb_array_elements(anterior) o where o->>'id'=n->>'id')
        and not exists(select from public.itens_entregues_pendentes d where d.id::text=n->>'id' and d.ficha_id=new.id
          and d.destinatario_user_id=new.usuario_id and new.dados->'receivedDeliveryIds' ? d.id::text)) then
        raise exception 'Substituição de arma protegida sem origem comprovada' using errcode='PT409';
      end if;
      continue;
    end if;
    select i into strict gravada from jsonb_array_elements(movimento.itens) i where i->>'id'=movimento.arma;
    if quantidade<>1 or coalesce(enviada->>'qty','1') is distinct from coalesce(gravada->>'qty','1')
      or (enviada->'attrs',coalesce(enviada->>'upgraded','false'),enviada->>'originalAttrs',enviada->'listId',enviada->'group')
      is distinct from (gravada->'attrs',coalesce(gravada->>'upgraded','false'),gravada->>'originalAttrs',gravada->'listId',gravada->'group')
      or (enviada->'ammoCurrent',enviada->'autoReloadCount',enviada->'ammoMax')
      is distinct from (gravada->'ammoCurrent',gravada->'autoReloadCount',gravada->'ammoMax') then
      raise exception 'Munição divergente da última alteração autorizada. Reabra a ficha.' using errcode='PT409';
    end if;
  end loop;
  return null;
end $$;
create trigger com21_municao_confirmada after update of dados on public.fichas for each row
  when ((new.dados->'inventoryItems') is distinct from (old.dados->'inventoryItems'))
  execute function com13_integridade.proteger_municao_confirmada();

create index com21_municao_instancia on com13_integridade.recibos_cena_6b
 (mesa_id,(municao->>'instancia'),(municao->>'arma'),versao desc) where municao is not null;
create function com13_integridade.proteger_municao_cena() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from com13_integridade.recibos_cena_6b r where r.mesa_id=new.id and r.versao=new.versao_cena_6b and r.municao is not null
    and not exists(select from com13_integridade.armas_instancia ai where ai.mesa=new.id and ai.instancia::text=r.municao->>'instancia' and ai.arma=r.municao->>'arma')
    and not exists(select from com13_integridade.recibos_cena_6b p where p.mesa_id=new.id and p.versao<r.versao
      and (p.municao->>'instancia',p.municao->>'arma')=(r.municao->>'instancia',r.municao->>'arma'))) then
    raise exception 'Reconheça a arma da instância antes do disparo' using errcode='PT409'; end if;
  if exists(select from jsonb_array_elements(new.cena_ativa) e cross join lateral jsonb_array_elements(com13_integridade.inventario(e->'data')) i
    join com13_integridade.armas_instancia g on g.mesa=new.id and g.instancia::text=e->>'instanceId' and g.arma=i->>'id'
    where (select count(*) from jsonb_array_elements(com13_integridade.inventario(e->'data')) z where z->>'id'=g.arma)<>1
    or (com13_integridade.estado_equipamento(i)-array['ammoCurrent','autoReloadCount']) is distinct from
      (com13_integridade.estado_equipamento(g.estado)-array['ammoCurrent','autoReloadCount'])
    or (i->'ammoCurrent' is distinct from g.estado->'ammoCurrent' and not exists(select from com13_integridade.recibos_cena_6b r
      where r.mesa_id=new.id and r.municao->>'instancia'=e->>'instanceId' and r.municao->>'arma'=i->>'id'))) then
    raise exception 'Arma da instância diverge da procedência' using errcode='PT409'; end if;
  if exists(
    select from jsonb_array_elements(new.cena_ativa) e
    cross join lateral jsonb_array_elements(com13_integridade.inventario(e->'data')) i
    cross join lateral (select municao from com13_integridade.recibos_cena_6b where mesa_id=new.id and municao is not null
      and municao->>'instancia'=e->>'instanceId' and municao->>'arma'=i->>'id' order by versao desc limit 1) r
    where (i->'ammoCurrent',i->'ammoMax',coalesce(i->'autoReloadCount','null'),coalesce(i->'attrs','null'))
      is distinct from (r.municao->'saldo',r.municao->'capacidade',r.municao->'recargas',r.municao->'attrs')
      or (select count(*) from jsonb_array_elements(com13_integridade.inventario(e->'data')) x where x->>'id'=i->>'id')<>1
  ) then raise exception 'Munição da instância divergente' using errcode='PT409'; end if;
  return null;
end $$;
revoke all on function com13_integridade.proteger_municao_cena() from public,anon,authenticated,service_role;
create trigger com21_municao_cena after update of cena_ativa on public.mesas for each row
 when (new.cena_ativa is distinct from old.cena_ativa) execute function com13_integridade.proteger_municao_cena();

-- As FKs encadeiam a entrada. Uma exclusão administrativa de adesão não
-- deve habilitar um protocolo anterior que desconheça os efeitos existentes.
create function com13_integridade.proteger_transicao_protocolo() returns trigger
language plpgsql security definer set search_path='' as $$
declare sala uuid; m public.mesas;
begin
  if tg_op='UPDATE' then
    if tg_table_name='mesas_com18' then
      if to_jsonb(old)->>'mesa'=to_jsonb(new)->>'mesa' and exists(select from com13_integridade.transicoes_automacao t
        where t.mesa=(to_jsonb(old)->>'mesa')::uuid and t.esperada=(to_jsonb(old)->>'revisao')::bigint
        and t.esperada+1=(to_jsonb(new)->>'revisao')::bigint and t.destino=to_jsonb(new)->>'automacao' and t.tx=pg_current_xact_id()
        and t.autor=auth.uid()) then return new; end if;
    end if;
    if old is distinct from new then raise exception 'Adesão vinculada à mesa original' using errcode='PT409'; end if;
    return new;
  end if;
  if tg_op='INSERT' then sala:=(to_jsonb(new)->>tg_argv[0])::uuid;
  else sala:=(to_jsonb(old)->>tg_argv[0])::uuid; end if;
  select * into m from public.mesas where id=sala for update nowait;
  if not found and tg_op='DELETE' then return old; end if; -- Cascata legítima da mesa.
  if m.combate_ativo->>'ativo'='true' then
    raise exception 'Encerre o combate antes de alterar a adesão' using errcode='PT409';
  end if;
  if tg_op='INSERT' then return new; end if;
  if exists(select from jsonb_array_elements(m.combate_ativo->'ordem') e
      where coalesce((e#>>'{action_state,reservedActions}')::int,0)>0 or exists(
        select from jsonb_array_elements(e#>'{action_state,ledger}') l where l->>'status'='reserved')) then
    raise exception 'Reserva ainda presente no orçamento' using errcode='PT409';
  end if;
  if tg_table_name='mesas_com20' then
    if exists(select from com13_integridade.intencoes_reacao where mesa=sala)
      or exists(select from com13_integridade.intervencoes where mesa=sala)
      or exists(select from com13_integridade.pedidos_painel_encerrados where mesa=sala) then
      raise exception 'O painel ainda protege débitos, revisões ou pedidos encerrados' using errcode='PT409';
    end if;
    if exists(select from com13_integridade.situacoes_com20 s where s.mesa=sala
        and s.vigente not in ('sem_dano','confirmada')) then
      raise exception 'Há consequências que o protocolo anterior não representa' using errcode='PT409';
    end if;
  elsif tg_table_name='mesas_com19' then
    if exists(select from com13_integridade.mesas_com20 where mesa=sala)
      or exists(select from com13_integridade.ferimentos_ataque where mesa=sala)
      or exists(select from com13_integridade.ataques_confirmados a where a.mesa=sala
        and a.resultado->>'consequencia'='pendente' and not exists(
          select from com13_integridade.ferimentos_ataque f where f.mesa=sala and f.resolucao=a.operacao)) then
      raise exception 'Concilie as consequências antes da desativação' using errcode='PT409';
    end if;
  elsif tg_table_name='mesas_com18' then
    if exists(select from com13_integridade.mesas_com19 where mesa=sala)
      or exists(select from com13_integridade.transicoes_automacao where mesa=sala)
      or exists(select from com13_integridade.equipamentos where mesa=sala)
      or exists(select from com13_integridade.ataques_confirmados where mesa=sala)
      or exists(select from com13_integridade.recibos_6b_ficha where pedido->>'mesa'=sala::text and pedido->>'tipo'='RECARGA') then
      raise exception 'Confirmação, ataque ou recarga requer o protocolo vigente' using errcode='PT409';
    end if;
  elsif exists(select from com13_integridade.mesas_com18 where mesa=sala)
    or exists(select from com13_integridade.recibos_6b_ficha where pedido->>'mesa'=sala::text and aplicado)
    or exists(select from com13_integridade.recibos_orcamento where mesa=sala)
    or exists(select from xerife_6b.conjunto_operacoes where mesa_id=sala)
    or exists(select from xerife_6b.instancia_operacoes where mesa_id=sala)
    or exists(select from com13_integridade.recibos_cena_6b where mesa_id=sala) then
    raise exception 'Protocolo dependente ou ficha com estado protegido' using errcode='PT409';
  end if;
  return old;
exception when lock_not_available then raise exception 'Mesa ocupada. Reavalie a adesão' using errcode='PT409';
end $$;
create trigger transicao_protocolo before insert or update or delete on com13_integridade.mesas_6b_ativo
  for each row execute function com13_integridade.proteger_transicao_protocolo('mesa_id');
create trigger transicao_protocolo before insert or update or delete on com13_integridade.mesas_com18
  for each row execute function com13_integridade.proteger_transicao_protocolo('mesa');
create trigger transicao_protocolo before insert or update or delete on com13_integridade.mesas_com19
  for each row execute function com13_integridade.proteger_transicao_protocolo('mesa');
create trigger transicao_protocolo before insert or update or delete on com13_integridade.mesas_com20
  for each row execute function com13_integridade.proteger_transicao_protocolo('mesa');

revoke all on function com13_integridade.verificar_uuid_painel(),com13_integridade.proteger_combate_conectado(),
  com13_integridade.proteger_municao_confirmada(),com13_integridade.proteger_transicao_protocolo()
  from public,anon,authenticated,service_role;
-- TRUNCATE não percorre as linhas nem verifica os estados por mesa.
create function com13_integridade.exigir_saida_por_mesa() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  raise exception 'Use a saída individual do protocolo' using errcode='PT409';
end $$;
revoke all on function com13_integridade.exigir_saida_por_mesa() from public,anon,authenticated,service_role;
create trigger com21_saida before truncate on com13_integridade.mesas_6b_ativo
  for each statement execute function com13_integridade.exigir_saida_por_mesa();
create trigger com21_saida before truncate on com13_integridade.mesas_com18
  for each statement execute function com13_integridade.exigir_saida_por_mesa();
create trigger com21_saida before truncate on com13_integridade.mesas_com19
  for each statement execute function com13_integridade.exigir_saida_por_mesa();
create trigger com21_saida before truncate on com13_integridade.mesas_com20
  for each statement execute function com13_integridade.exigir_saida_por_mesa();

-- O ledger de instância exige FK de instância e tem retenção limitada. O conjunto
-- usa a mesa como raiz inclusive para o primeiro lance, antes de existir conjunto.
create table xerife_6b.conjunto_operacoes (
  mesa_id uuid not null references public.mesas(id) on delete cascade,
  op uuid not null, autor uuid not null, tipo text not null check(tipo in ('aberto','secreto')),
  pedido jsonb, resultado jsonb,
  primary key (mesa_id,op),
  check ((pedido is null) = (resultado is null))
);
alter table xerife_6b.conjunto_operacoes enable row level security;
revoke all on xerife_6b.conjunto_operacoes,xerife_6b.conjuntos from public,anon,authenticated,service_role;
create index conjunto_historico on xerife_6b.conjunto_operacoes
  (mesa_id,autor,tipo,((resultado->>'versao')::bigint) desc) where resultado is not null;
do $$ begin
  if exists(select from pg_catalog.pg_publication_tables where schemaname='xerife_6b') then
    raise exception 'Publicação incompatível com o estado privado do Xerife';
  end if;
end $$;

create function xerife_6b.operar_conjunto(p_mesa uuid,p_tipo text,p_versao bigint,p_op uuid,p_acao text,p_indices integer[],legado boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r xerife_6b.conjunto_operacoes; resposta jsonb;
  pedido jsonb:=jsonb_build_object('acao',p_acao,'versao',p_versao,'indices',p_indices);
begin
  perform from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
  if not found then raise exception 'Comando exclusivo do Xerife' using errcode='42501'; end if;
  if p_op is null or p_tipo is null or p_tipo not in ('aberto','secreto') then
    raise exception 'Pedido inválido' using errcode='22023'; end if;
  if legado and exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa) then
    raise exception 'Esta mesa requer UUID para alterar o conjunto' using errcode='55000';
  end if;
  select * into r from xerife_6b.conjunto_operacoes where mesa_id=p_mesa and op=p_op;
  if found then
    if (r.autor,r.tipo,r.pedido) is distinct from (auth.uid(),p_tipo,pedido) then
      raise exception 'UUID encerrado ou divergente' using errcode='PT409'; end if;
    resposta:=r.resultado;
  else
    case p_acao
      when 'rolar' then resposta:=xerife_6b.rolar(p_mesa,p_tipo,p_versao);
      when 'consumir' then resposta:=xerife_6b.consumir(p_mesa,p_tipo,p_versao,p_indices);
      when 'renovar' then resposta:=xerife_6b.renovar(p_mesa,p_tipo,p_versao);
      else raise exception 'Comando inválido' using errcode='22023';
    end case;
    insert into xerife_6b.conjunto_operacoes(mesa_id,op,autor,tipo,pedido,resultado)
      values(p_mesa,p_op,auth.uid(),p_tipo,pedido,resposta);
  end if;
  if legado then return resposta; end if;
  return jsonb_build_object('operacao',p_op,'resultado',resposta);
end $$;
revoke all on function xerife_6b.operar_conjunto(uuid,text,bigint,uuid,text,integer[],boolean),
  xerife_6b.rolar(uuid,text,bigint),xerife_6b.consumir(uuid,text,bigint,integer[]),xerife_6b.renovar(uuid,text,bigint)
  from public,anon,authenticated,service_role;

create or replace function public.rolar_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint)
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,gen_random_uuid(),'rolar',null,true)
$$;
create or replace function public.rolar_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint,p_op uuid)
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,p_op,'rolar',null,false)
$$;
create or replace function public.consumir_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint,p_indices integer[])
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,gen_random_uuid(),'consumir',p_indices,true)
$$;
create or replace function public.consumir_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint,p_indices integer[],p_op uuid)
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,p_op,'consumir',p_indices,false)
$$;
create or replace function public.renovar_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint)
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,gen_random_uuid(),'renovar',null,true)
$$;
create or replace function public.renovar_6b_xerife(p_mesa uuid,p_tipo text,p_versao bigint,p_op uuid)
returns jsonb language sql security definer set search_path='' as $$
  select xerife_6b.operar_conjunto(p_mesa,p_tipo,p_versao,p_op,'renovar',null,false)
$$;

-- Encerra somente o UUID conhecido. Uma entrega tardia encontra o registro sob
-- o mesmo lock. O histórico de pesquisa abaixo é exclusivamente de leitura.
create function public.reconciliar_6b_xerife(p_mesa uuid,p_tipo text,p_op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r xerife_6b.conjunto_operacoes;
begin
  perform from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
  if not found then raise exception 'Consulta exclusiva do Xerife' using errcode='42501'; end if;
  if p_op is null or p_tipo is null or p_tipo not in ('aberto','secreto') then raise exception 'Pedido inválido' using errcode='22023'; end if;
  insert into xerife_6b.conjunto_operacoes(mesa_id,op,autor,tipo) values(p_mesa,p_op,auth.uid(),p_tipo)
    on conflict(mesa_id,op) do nothing;
  select * into strict r from xerife_6b.conjunto_operacoes where mesa_id=p_mesa and op=p_op;
  if (r.autor,r.tipo) is distinct from (auth.uid(),p_tipo) then raise exception 'UUID divergente' using errcode='PT409'; end if;
  return jsonb_build_object('operacao',r.op,'confirmado',r.resultado is not null,'resultado',r.resultado);
end $$;

create function public.historico_6b_xerife(p_mesa uuid,p_tipo text,p_antes bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform from public.mesas where id=p_mesa and mestre_id=auth.uid() for share nowait;
  if not found then raise exception 'Consulta exclusiva do Xerife' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.versao desc),'[]') from (
    select op, pedido->>'acao' as acao,(resultado->>'versao')::bigint as versao,resultado
    from xerife_6b.conjunto_operacoes where mesa_id=p_mesa and autor=auth.uid() and tipo=p_tipo
      and resultado is not null and (p_antes is null or (resultado->>'versao')::bigint<p_antes)
    order by (resultado->>'versao')::bigint desc limit 25
  ) x);
end $$;
revoke all on function
  public.rolar_6b_xerife(uuid,text,bigint),
  public.rolar_6b_xerife(uuid,text,bigint,uuid),
  public.consumir_6b_xerife(uuid,text,bigint,integer[]),
  public.consumir_6b_xerife(uuid,text,bigint,integer[],uuid),
  public.renovar_6b_xerife(uuid,text,bigint),
  public.renovar_6b_xerife(uuid,text,bigint,uuid),
  public.reconciliar_6b_xerife(uuid,text,uuid),public.historico_6b_xerife(uuid,text,bigint)
  from public,anon,authenticated,service_role;
grant execute on function
  public.rolar_6b_xerife(uuid,text,bigint),
  public.rolar_6b_xerife(uuid,text,bigint,uuid),
  public.consumir_6b_xerife(uuid,text,bigint,integer[]),
  public.consumir_6b_xerife(uuid,text,bigint,integer[],uuid),
  public.renovar_6b_xerife(uuid,text,bigint),
  public.renovar_6b_xerife(uuid,text,bigint,uuid),
  public.reconciliar_6b_xerife(uuid,text,uuid),public.historico_6b_xerife(uuid,text,bigint)
  to authenticated;
-- Metadados para investigação por conta e recurso. Um UUID ausente é filtro
-- de listagem, jamais uma seleção implícita do último lançamento.
create function public.consultar_registros_operacao(p_mesa uuid,p_recurso text,p_entidade uuid default null,
  p_combate uuid default null,p_op text default null,p_apos text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; titular uuid:=auth.uid(); mestre boolean; registros jsonb;
begin
  select * into m from public.mesas where id=p_mesa;
  if titular is null or not found or com13_integridade.usuario_na_mesa(p_mesa,titular) is not true then
    raise exception 'Mesa indisponível' using errcode='42501'; end if;
  mestre:=m.mestre_id=titular;
  if p_recurso='ficha' and not exists(select from public.fichas f where f.id=p_entidade
      and com13_integridade.vinculo_6b(f,p_mesa,titular)) then raise exception 'Ficha indisponível' using errcode='42501'; end if;
  if p_recurso in ('painel','cena') and not mestre then raise exception 'Consulta exclusiva do Xerife' using errcode='42501'; end if;
  if p_recurso='instancia' then perform xerife_6b.autorizar_instancia(p_mesa,p_entidade,'leitura'); end if;
  if p_recurso='tracker' and not mestre and not exists(select from public.mesa_tokens where mesa_id=p_mesa and id=p_entidade
      and owner_type='player' and owner_user_id=titular) then raise exception 'Combatente indisponível' using errcode='42501'; end if;
  with registros_autorizados(op,tipo,versao) as (
    select op_id::text,pedido->>'tipo',versao from com13_integridade.recibos_6b_ficha
      where p_recurso='ficha' and ficha_id=p_entidade and ator=titular and pedido->>'mesa'=p_mesa::text and aplicado
    union all select op::text,'cena',versao from com13_integridade.recibos_cena_6b where p_recurso='cena' and mesa_id=p_mesa and autor=titular
    union all select op_id,op_type,version_after from xerife_6b.instancia_operacoes where p_recurso='instancia' and mesa_id=p_mesa and instance_id=p_entidade and actor_id=titular
    union all select intencao::text,'aprovação paga',rodada from com13_integridade.intencoes_reacao where p_recurso='painel' and mesa=p_mesa and aprovador=titular
    union all select operacao::text,tipo,revisao from com13_integridade.intervencoes where p_recurso='painel' and mesa=p_mesa and xerife=titular
    union all select operacao::text,'encerrado',null::bigint from com13_integridade.pedidos_painel_encerrados where p_recurso='painel' and mesa=p_mesa and xerife=titular
    union all select operacao::text,'interromper',versao from com14.interrupcoes where p_recurso='tracker' and mesa=p_mesa and combate=p_combate and token=p_entidade and ator=titular
    union all select op,resumo->>'operation',versao from com13_integridade.recibos_orcamento where p_recurso='tracker' and mesa=p_mesa and combate=p_combate and token=p_entidade and ator=titular
    union all select a->>'opId',a->>'operation',(a->>'version')::bigint
      from jsonb_array_elements(m.combate_ativo->'ordem') e cross join lateral jsonb_array_elements(e#>'{action_state,auditLog}') a
      where p_recurso='tracker' and m.combate_ativo->>'id'=p_combate::text and e->>'token_id'=p_entidade::text and a->>'actorUserId'=titular::text
    union all select r.key,r.value->>'operation',(r.value->>'combatVersion')::bigint
      from jsonb_each(m.combate_ativo->'reaction_op_results') r
      where p_recurso='tracker' and m.combate_ativo->>'id'=p_combate::text and r.value->>'combatantId'=p_entidade::text
        and (exists(select from jsonb_array_elements(m.combate_ativo->'solicitacoes_reacao') s where s->>'requestId'=r.value->>'requestId'
          and ((s->>'opId'=r.key and s->>'requesterUserId'=titular::text) or (s->>'resolutionOpId'=r.key and s->>'resolvedByUserId'=titular::text)))
          or exists(select from jsonb_array_elements(m.combate_ativo->'oportunidades_reacao') o where o->>'opportunityId'=r.value->>'opportunityId'
            and case r.value->>'operation' when 'open_opportunity' then o->>'createdByUserId' when 'close_opportunity' then o->>'closedByUserId'
              when 'execute_opportunity_reaction' then o->>'consumedByUserId' end=titular::text))
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.op),'[]') into registros from
    (select distinct op,tipo,versao from registros_autorizados where op is not null and (p_op is null or op=p_op)
      and (p_apos is null or op>p_apos) order by op,tipo,versao limit 25) x;
  return registros;
end $$;
revoke all on function public.consultar_registros_operacao(uuid,text,uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.consultar_registros_operacao(uuid,text,uuid,uuid,text,text) to authenticated;
create function com13_integridade.modelo_recarga(p_grupo text,p_nome text,p_regra text) returns table(cap int,custo int,unitaria boolean) language sql immutable security invoker set search_path='' as $$
  select c.cap,c.custo,c.unitaria from (values
      ('escopetas','CANO SERRADO',2,'1 ação / cartucho',1,true),
      ('escopetas','BARRIL DUPLO',2,'1 ação / cartucho',1,true),
      ('escopetas','PUMP ACTION',7,'1 ação / cartucho',1,true),
      ('escopetas','SEMI AUTO*',8,'1 ação / cartucho',1,true),
      ('escopetas','REPETIDORA**',8,'1 ação / cartucho',1,true),
      ('pistolas','Volcanic usada',8,'2 ações',2,false),
      ('pistolas','Volcanic Padrão',8,'2 ações',2,false),
      ('pistolas','C-93 Usada',8,'1 ação',1,false),
      ('pistolas','C-93 Padrão',8,'1 ação',1,false),
      ('pistolas','Mouser Padrão',10,'1 ação',1,false),
      ('pistolas','Mouser Silenciada',10,'1 ação',1,false),
      ('rifles','Springfield',1,'1 ação',1,false),
      ('rifles','Ferrolho',5,'1 ação',1,false),
      ('rifles','Remington',1,'1 ação',1,false),
      ('rifles','Carcano',5,'2 ações',2,false),
      ('rifles','Elefante',1,'1 ação',1,false),
      ('revolveres','Colt Usado',6,'3 ações',3,false),
      ('revolveres','Colt Padrão',6,'3 ações',3,false),
      ('revolveres','Colt Aprimorado',6,'3 ações',3,false),
      ('revolveres','Colt Tambor Rápido',6,'2 ações',2,false),
      ('revolveres','Colt Cano Longo',6,'3 ações',3,false),
      ('revolveres','Colt Tambor maior',8,'4 ações',4,false),
      ('revolveres','Colt (AD) Padrão',6,'2 ações',2,false),
      ('revolveres','Colt (AD) Cano Longo',6,'2 ações',2,false),
      ('revolveres','Colt (AD) Aprimorado',6,'2 ações',2,false),
      ('revolveres','Colt (AD) Tambor Maior',8,'3 ações',3,false),
      ('revolveres','Schofield Usado',6,'2 ações',2,false),
      ('revolveres','Schofield Padrão',6,'2 ações',2,false),
      ('revolveres','Schofield Aprimorado',6,'2 ações',2,false),
      ('revolveres','Schofield Rápido',6,'1 ação',1,false),
      ('revolveres','Schofield Cano Longo',6,'3 ações',3,false),
      ('revolveres','Schofield Tambor Maior',8,'3 ações',3,false),
      ('revolveres','Colt Marinha Usado',6,'2 ações',2,false),
      ('revolveres','Colt Marinha Padrão',6,'2 ações',2,false),
      ('espingardas_de_repeticao','Carabina',7,'3 ações',3,false),
      ('espingardas_de_repeticao','Lancaster',14,'4 ações',4,false),
      ('espingardas_de_repeticao','Litchfield',16,'5 ações',5,false),
      ('espingardas_de_repeticao','Evans (AD)',26,'2 ações',2,false),
      ('espingardas_de_repeticao','AntiPragas (AD)',14,'1 ação',1,false)
    ) c(grupo,nome,cap,regra,custo,unitaria)
    where c.grupo=p_grupo and upper(c.nome)=upper(p_nome) and c.regra=p_regra;
$$;
revoke all on function com13_integridade.modelo_recarga(text,text,text) from public,anon,authenticated,service_role;

create table com13_integridade.recargas_em_combate (
 mesa uuid not null references public.mesas on delete cascade, op uuid not null, combate uuid not null,
 token uuid not null, ficha uuid references public.fichas on delete cascade, titular uuid not null,
 arma text not null, modalidade text not null, total int not null check(total>0), pagas int not null check(pagas between 0 and total),
 rodada int not null, saldo int not null, alvo int not null, capacidade int not null, estado text not null, instancia uuid, mapa uuid, check(num_nonnulls(ficha,instancia)=1),
 primary key(mesa,op)
);
create unique index uma_recarga_combatente on com13_integridade.recargas_em_combate(mesa,combate,token) where estado='pendente';
alter table com13_integridade.recargas_em_combate enable row level security;
revoke all on com13_integridade.recargas_em_combate from public,anon,authenticated,service_role;

create function com13_integridade.pagar_recarga(m uuid,c uuid,t uuid,r int,op uuid,pago int,total int,esperada bigint) returns int
language plpgsql security invoker set search_path='' as $$
declare a jsonb; reserva jsonb; debito jsonb; livre int; n int; chave text;
begin
 select e->'action_state' into strict a from public.mesas s cross join lateral jsonb_array_elements(s.combate_ativo->'ordem') e
 where s.id=m and e->>'token_id'=t::text;
 if (a->>'version')::bigint is distinct from esperada then raise exception 'Orçamento alterado' using errcode='PT409'; end if;
 select greatest(0,(a->>'initialBudget')::int-coalesce(sum((l->>'cost')::int),0)) into livre
 from jsonb_array_elements(a->'ledger') l where l->>'status' in ('reserved','committed');
 for n in pago+1..least(total,pago+livre) loop
   chave:=op::text||'-'||n;
   reserva:=com13_integridade.gerenciar_acao_base_6b(m,c,t,'reserve',chave||'-r','recarregar',p_round=>r,p_expected_version=>esperada);
   debito:=com13_integridade.gerenciar_acao_base_6b(m,c,t,'commit',chave||'-c',p_reservation_id=>reserva#>>'{result,reservationId}',p_round=>r);
   if debito#>>'{result,status}' is distinct from 'committed' or reserva#>>'{result,cost}' is distinct from '1'
    or reserva#>>'{result,idempotentReplay}' is distinct from 'false' or debito#>>'{result,idempotentReplay}' is distinct from 'false' then
     raise exception 'Débito divergente' using errcode='PT409'; end if;
   esperada:=(debito#>>'{result,version}')::bigint;
   pago:=n;
 end loop;
 return pago;
end $$;
revoke all on function com13_integridade.pagar_recarga(uuid,uuid,uuid,int,uuid,int,int,bigint) from public,anon,authenticated,service_role;

create function public.recarregar_arma_ficha(p_mesa uuid,p_ficha uuid,p_op uuid,p_versao bigint,p_arma text,
  p_modalidade text,p_combate uuid,p_token uuid,p_rodada integer,p_versao_acao bigint,p_versao_combate bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  m public.mesas; f public.fichas; d public.itens_entregues_pendentes;
  r com13_integridade.recibos_6b_ficha; saldo jsonb; item jsonb; pos integer; capacidade integer;
  eq com13_integridade.equipamentos; origem jsonb; custo int; alvo int; pagas int:=0; por_cartucho boolean;
  anterior integer; v bigint; patch jsonb; resposta jsonb; estado jsonb;
  pedido jsonb:=jsonb_build_object('tipo','RECARGA','mesa',p_mesa,'args',jsonb_build_object('arma',p_arma,'modalidade',p_modalidade),
    'versao',p_versao,'combate',p_combate,'token',p_token,'rodada',p_rodada,'versaoAcao',p_versao_acao,'versaoCombate',p_versao_combate);
begin
  perform com13_integridade.bloquear_ator_combate(p_mesa);
  select * into strict m from public.mesas where id=p_mesa;
  if p_token is not null then
    perform from public.mesa_tokens where id=p_token and mesa_id=p_mesa and owner_ref=p_ficha and owner_type='player'
      and owner_user_id=auth.uid() for share nowait;
    if not found then raise exception 'Token incompatível' using errcode='42501'; end if;
  end if;
  select * into f from public.fichas where id=p_ficha and usuario_id=auth.uid() and mesa_id=p_mesa for update nowait;
  if not found then raise exception 'Ficha indisponível' using errcode='42501'; end if;
  select * into r from com13_integridade.recibos_6b_ficha where ficha_id=f.id and op_id=p_op;
  if found then
    if (r.ator,r.pedido,r.aplicado) is distinct from (auth.uid(),pedido,true) then
      raise exception 'Identificador divergente' using errcode='PT409'; end if;
    return r.resultado||jsonb_build_object('replay',true);
  end if;
  if not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then raise exception 'Protocolo inativo' using errcode='55000'; end if;
  if p_op is null or p_arma is null or coalesce(p_modalidade,'') not in ('arma_longa','arma_curta')
    or public.inspecionar_equipamento_mira_combate(f.dados,p_modalidade,p_arma)->>'weaponIdMatchesCategory' is distinct from 'true'
    or f.dados->>'tipo_ficha' is distinct from 'jogador'
    or coalesce((f.dados->>'freeEdit')::boolean,false) then raise exception 'Modalidade indisponível' using errcode='22023'; end if;
  select coalesce(max(versao),0) into v from com13_integridade.recibos_6b_ficha where ficha_id=f.id;
  if v is null or p_versao is distinct from v or v is distinct from coalesce((f.dados->>'versao6B')::bigint,0) then
    raise exception 'Versão ou saldo anterior sem confirmação' using errcode='PT409'; end if;

  select * into d from public.itens_entregues_pendentes where id::text=p_arma and mesa_id=p_mesa and ficha_id=f.id
    and destinatario_user_id=auth.uid() and quantidade=1 and entregue;
  select * into eq from com13_integridade.equipamentos where mesa=p_mesa and arma=p_arma and ficha=f.id for update;
  origem:=case when eq.arma is not null then jsonb_build_object('nome',eq.estado->>'name','listId',eq.estado->>'listId','recarga',eq.estado#>>'{attrs,recarga}')
    else d.item_data end;
  select mod.cap,mod.custo,mod.unitaria into capacidade,custo,por_cartucho from com13_integridade.modelo_recarga(origem->>'listId',origem->>'nome',origem->>'recarga') mod;
  if capacidade is null then raise exception 'Modelo ou regra sem origem confirmada' using errcode='55000'; end if;
  if eq.arma is not null then capacidade:=(eq.estado->>'ammoMax')::int;
    if eq.carregador_automatico then custo:=1; end if;
  elsif d.item_data->>'tambor' is distinct from capacidade::text then raise exception 'Capacidade divergente' using errcode='PT409'; end if;
  select i,(n-1)::int into strict item,pos from jsonb_array_elements(f.dados->'inventoryItems') with ordinality x(i,n) where i->>'id'=p_arma;
  select resultado#>'{alteracoes,inventoryItems}' into saldo from com13_integridade.recibos_6b_ficha pedido_rec
    where ficha_id=f.id and aplicado and resultado->'alteracoes' ? 'inventoryItems'
      and com13_integridade.arma_do_recibo(pedido_rec.pedido)=p_arma order by versao desc limit 1;
  select i into saldo from jsonb_array_elements(saldo) i where i->>'id'=p_arma;
  saldo:=coalesce(eq.estado,saldo);
  anterior:=(saldo->>'ammoCurrent')::int;
  if anterior is null or anterior not between 0 and capacidade-1 or item->'ammoCurrent' is distinct from saldo->'ammoCurrent'
    or item->>'ammoMax' is distinct from capacidade::text or item->>'qty' is distinct from '1' or item->>'group' is distinct from 'armas'
    or item->>'listId' is distinct from origem->>'listId' or upper(item->>'name') is distinct from upper(origem->>'nome')
    or (eq.arma is null and coalesce((item->>'upgraded')::boolean,false)) or item->>'equipped' is distinct from 'true'
    or coalesce(item->>'storageLocation','solto')<>'solto' then raise exception 'Arma cheia, alterada ou sem saldo confirmado' using errcode='PT409'; end if;

  if exists(select from com13_integridade.mesas_com18 where mesa=p_mesa and automacao<>'ativa') and m.combate_ativo->>'ativo'='true' then
    raise exception 'Resolva a recarga existente durante a suspensão' using errcode='55000'; end if;
  estado:=m.combate_ativo;
  if estado->>'ativo'='true' then
    if p_token is null or p_rodada is null or p_versao_acao is null or p_combate is null
      or estado->>'id' is distinct from p_combate::text or estado->>'round' is distinct from p_rodada::text
      or estado->>'versao' is distinct from p_versao_combate::text
      or (estado->'ordem'->((estado->>'turno_atual_idx')::int)->>'token_id') is distinct from p_token::text then
      raise exception 'Turno ou contexto divergente' using errcode='PT409'; end if;
    if cardinality(com14.incapacitacoes(f.dados))>0 then raise exception 'Combatente incapacitado' using errcode='55000'; end if;
    if exists(select from com13_integridade.recargas_em_combate pend where pend.mesa=p_mesa and pend.combate=p_combate and pend.token=p_token and pend.estado='pendente') then
      raise exception 'Há uma recarga em andamento' using errcode='PT409'; end if;
    pagas:=com13_integridade.pagar_recarga(p_mesa,p_combate,p_token,p_rodada,p_op,0,custo,p_versao_acao);
    if pagas=0 then raise exception 'Sem ações disponíveis' using errcode='22023'; end if;
  elsif num_nonnulls(p_combate,p_token,p_rodada,p_versao_acao,p_versao_combate)>0 then raise exception 'Combate encerrado' using errcode='PT409'; end if;
  alvo:=case when por_cartucho then anterior+1 else capacidade end;
  if p_combate is not null then
    insert into com13_integridade.recargas_em_combate values(p_mesa,p_op,p_combate,p_token,f.id,auth.uid(),p_arma,p_modalidade,custo,pagas,
      p_rodada,anterior,alvo,capacidade,case when pagas=custo then 'concluida' else 'pendente' end);
    if pagas<custo then alvo:=anterior; end if;
  end if;
  patch:=jsonb_build_object('inventoryItems',jsonb_set(f.dados->'inventoryItems',array[pos::text],item||
    jsonb_build_object('ammoCurrent',alvo,'_justReloaded',false)), 'versao6B',v+1);
  resposta:=jsonb_build_object('mesa',p_mesa,'ficha',p_ficha,'opId',p_op,'versao',v+1,'alteracoes',patch,
    'antes',anterior,'depois',alvo,'capacidade',capacidade,'custo',pagas,'total',custo,'pendente',p_combate is not null and pagas<custo);
  insert into com13_integridade.recibos_6b_ficha(ficha_id,versao,op_id,ator,pedido,resultado) values(f.id,v+1,p_op,auth.uid(),pedido,resposta);
  update public.fichas set dados=dados||patch,updated_at=now() where id=f.id;
  if not exists(select from com13_integridade.recibos_6b_ficha where ficha_id=f.id and op_id=p_op and aplicado)
    then raise exception 'Recarga sem projeção' using errcode='40001'; end if;
  return resposta;
exception when no_data_found or too_many_rows or lock_not_available then raise exception 'Arma ou mesa indisponível' using errcode='PT409';
end $$;
revoke all on function public.recarregar_arma_ficha(uuid,uuid,uuid,bigint,text,text,uuid,uuid,int,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function public.recarregar_arma_ficha(uuid,uuid,uuid,bigint,text,text,uuid,uuid,int,bigint,bigint) to authenticated;
create table com13_integridade.armas_instancia (
 mesa uuid references public.mesas on delete cascade, instancia uuid, arma text, estado jsonb not null, primary key(mesa,instancia,arma)
);
-- DEC-01. A chave externa é o registro privado da arma (mesa, instância, item).
-- A ligação canônica é dado de catálogo a provisionar após identificação; a ficha editável não a fornece.
alter table com13_integridade.armas_instancia
 add column ficha_portadora uuid references public.fichas(id) on delete restrict,
 add column reliquia text check (reliquia in ('morgan_revolveres_brasa','silas_baioneta_maculada')),
 add column segundos_recuperacao integer check (segundos_recuperacao is null or (segundos_recuperacao > 0 and reliquia is not distinct from 'silas_baioneta_maculada')),
 add column retornos timestamptz[] not null default '{}';

alter table com13_integridade.armas_instancia enable row level security;
revoke all on com13_integridade.armas_instancia from public,anon,authenticated,service_role;

create function com13_integridade.gravar_saldo_instancia(m public.mesas,ent uuid,t uuid,mapa uuid,arma text,op uuid,idx int,pos int,i jsonb,saldo int)
returns void language plpgsql security invoker set search_path='' as $$
begin
 perform com13_integridade.gravar_cena_6b(m.id,mapa,m.versao_cena_6b,op,
 jsonb_set(m.cena_ativa,array[idx::text,'data','inventoryItems',pos::text,'ammoCurrent'],to_jsonb(saldo)),ent,t,
 jsonb_build_object('instancia',ent,'arma',arma,'saldo',saldo,'capacidade',i->'ammoMax','recargas',i->'autoReloadCount','attrs',i->'attrs'));
 -- Uma recarga manual não deixa projéteis em fila acima das posições ainda vazias.
 update com13_integridade.armas_instancia g set retornos=array(select prazo from unnest(g.retornos) prazo
   order by prazo limit greatest(0,(i->>'ammoMax')::int-saldo))
 where g.mesa=m.id and g.instancia=ent and g.arma=$5 and g.segundos_recuperacao is not null;
end $$;
revoke all on function com13_integridade.gravar_saldo_instancia(public.mesas,uuid,uuid,uuid,text,uuid,int,int,jsonb,int) from public,anon,authenticated,service_role;

create function public.operar_recarga_instancia(p_mesa uuid,p_op uuid,p_instancia uuid,p_mapa uuid,p_token uuid,p_arma text,
 p_modalidade text,p_versao bigint,p_acao text,p_detalhes jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; a jsonb; item jsonb; eq com13_integridade.equipamentos; prev com13_integridade.movimentos_equipamento;
 pos int; idx int; cap int; custo int; unidade boolean; saldo int; alvo int; pagas int:=0; turno jsonb; r int; c uuid;
 pedido jsonb:=jsonb_build_object('acao',p_acao,'instancia',p_instancia,'mapa',p_mapa,'token',p_token,'arma',p_arma,'modalidade',p_modalidade,'versao',p_versao,'detalhes',p_detalhes);
 resposta jsonb;
begin
 select * into strict m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) then
   raise exception 'Identificador ocupado' using errcode='PT409'; end if;
 if p_op is null or p_acao is null or p_acao not in ('reconhecer_instancia','recarregar_instancia') or not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa)
 then raise exception 'Operação inválida' using errcode='22023'; end if;
 select * into prev from com13_integridade.movimentos_equipamento mov where mesa=p_mesa and op=p_op and (ator=auth.uid() or mov.pedido->>'acao'<>'encerrado') order by (ator=auth.uid()) desc limit 1;
 if found then
   if (prev.ator,prev.pedido) is distinct from (auth.uid(),pedido) then raise exception 'UUID divergente' using errcode='PT409'; end if;
   return prev.resposta;
 end if;
 perform from public.mesa_tokens where id=p_token and mesa_id=p_mesa and mapa_id=p_mapa and owner_type='creature' and owner_ref=p_instancia for share nowait;
 if not found or p_versao is distinct from m.versao_cena_6b then raise exception 'Token ou versão de cena divergentes' using errcode='PT409'; end if;
 select x,(n-1)::int into strict a,idx from jsonb_array_elements(m.cena_ativa) with ordinality z(x,n) where x->>'instanceId'=p_instancia::text;
 select x,(n-1)::int into strict item,pos from jsonb_array_elements(com13_integridade.inventario(a->'data')) with ordinality z(x,n) where x->>'id'=p_arma;
 if p_acao='reconhecer_instancia' then
   if p_detalhes->'estado' is distinct from item or nullif(btrim(p_detalhes->>'motivo'),'') is null then raise exception 'Estado divergente' using errcode='PT409'; end if;
   insert into com13_integridade.armas_instancia(mesa,instancia,arma,estado) values(p_mesa,p_instancia,p_arma,item);
 else
   select ai.estado into eq.estado from com13_integridade.armas_instancia ai where mesa=p_mesa and instancia=p_instancia and arma=p_arma;
   if not found or coalesce(p_modalidade,'') not in ('arma_curta','arma_longa') or public.inspecionar_equipamento_mira_combate(a->'data',p_modalidade,p_arma)->>'weaponIdMatchesCategory' is distinct from 'true'
     or item->>'equipped' is distinct from 'true' or coalesce(item->>'qty','1')<>'1' then raise exception 'Procedência ou modalidade inválida' using errcode='PT409'; end if;
   select mod.cap,mod.custo,mod.unitaria into strict cap,custo,unidade from com13_integridade.modelo_recarga(eq.estado->>'listId',eq.estado->>'name',eq.estado#>>'{attrs,recarga}') mod;
   saldo:=(item->>'ammoCurrent')::int;
   if saldo is null or saldo not between 0 and cap-1 or (item->>'ammoMax')::int is distinct from cap then raise exception 'Capacidade ou saldo divergentes' using errcode='PT409'; end if;
   alvo:=case when unidade then saldo+1 else cap end;
   if m.combate_ativo->>'ativo'='true' then
     c:=(m.combate_ativo->>'id')::uuid;r:=(m.combate_ativo->>'round')::int;
     turno:=m.combate_ativo->'ordem'->((m.combate_ativo->>'turno_atual_idx')::int);
     if (m.combate_ativo->>'versao') is distinct from p_detalhes->>'versaoCombate' or c::text is distinct from p_detalhes->>'combate'
       or turno->>'token_id' is distinct from p_token::text or cardinality(com14.incapacitacoes(a->'data'))>0
       or exists(select from com13_integridade.mesas_com18 where mesa=p_mesa and automacao<>'ativa')
       or exists(select from com13_integridade.recargas_em_combate where mesa=p_mesa and token=p_token and estado='pendente') then raise exception 'Turno indisponível' using errcode='PT409'; end if;
     pagas:=com13_integridade.pagar_recarga(p_mesa,c,p_token,r,p_op,0,custo,(p_detalhes->>'versaoAcao')::bigint);
     if pagas=0 then raise exception 'Sem ações' using errcode='22023'; end if;
     insert into com13_integridade.recargas_em_combate(mesa,op,combate,token,titular,arma,modalidade,total,pagas,rodada,saldo,alvo,capacidade,estado,instancia,mapa)
      values(p_mesa,p_op,c,p_token,auth.uid(),p_arma,p_modalidade,custo,pagas,r,saldo,alvo,cap,case when pagas=custo then 'concluida' else 'pendente' end,p_instancia,p_mapa);
   elsif p_detalhes<>'{}' then raise exception 'Combate encerrado' using errcode='PT409'; end if;
   if c is null or pagas=custo then
     perform com13_integridade.gravar_saldo_instancia(m,p_instancia,p_token,p_mapa,p_arma,p_op,idx,pos,item,alvo);
   end if;
 end if;
 resposta:=jsonb_build_object('op',p_op,'acao',p_acao,'total',custo,'pagas',pagas,'pendente',c is not null and pagas<custo);
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 return resposta;
exception when no_data_found or too_many_rows or unique_violation or lock_not_available then raise exception 'Instância ou operação indisponível' using errcode='PT409';
end $$;
revoke all on function public.operar_recarga_instancia(uuid,uuid,uuid,uuid,uuid,text,text,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.operar_recarga_instancia(uuid,uuid,uuid,uuid,uuid,text,text,bigint,text,jsonb) to authenticated;

create function com13_integridade.continuar_recarga() returns trigger language plpgsql security definer set search_path='' as $$
declare q com13_integridade.recargas_em_combate; f public.fichas; turno jsonb:=new.combate_ativo->'ordem'->((new.combate_ativo->>'turno_atual_idx')::int);
 ent jsonb; idx int;
 r int:=(new.combate_ativo->>'round')::int; n int; i jsonb; pos int; v bigint; passo uuid:=gen_random_uuid(); patch jsonb;
begin
 if new.combate_ativo->>'ativo' is distinct from 'true' then
   if exists(select from com13_integridade.recargas_em_combate where mesa=new.id and estado='pendente') then
     raise exception 'Resolva ou abandone a recarga pendente' using errcode='PT409'; end if;
   return null;
 end if;
 select * into q from com13_integridade.recargas_em_combate where mesa=new.id and combate=(new.combate_ativo->>'id')::uuid
 and token=(turno->>'token_id')::uuid and estado='pendente' and rodada<r for update;
 if not found then return null; end if;
 if q.instancia is not null then
   select x,(k-1)::int into ent,idx from jsonb_array_elements(new.cena_ativa) with ordinality z(x,k) where x->>'instanceId'=q.instancia::text;
   select x,(k-1)::int into i,pos from jsonb_array_elements(com13_integridade.inventario(ent->'data')) with ordinality z(x,k) where x->>'id'=q.arma;
   if not exists(select from public.mesa_tokens where id=q.token and mesa_id=q.mesa and owner_ref=q.instancia and mapa_id=q.mapa for share nowait)
     or i->>'equipped' is distinct from 'true' or i->>'ammoMax' is distinct from q.capacidade::text or i->>'ammoCurrent' is distinct from q.saldo::text
     or cardinality(com14.incapacitacoes(ent->'data'))>0 then
     update com13_integridade.recargas_em_combate set estado='interrompida',rodada=r where mesa=q.mesa and op=q.op; return null;
   end if;
   n:=com13_integridade.pagar_recarga(q.mesa,q.combate,q.token,r,q.op,q.pagas,q.total,(turno#>>'{action_state,version}')::bigint);
   update com13_integridade.recargas_em_combate set rodada=r,pagas=n,estado=case when n=q.total then 'concluida' else 'pendente' end where mesa=q.mesa and op=q.op;
   if n=q.total then perform com13_integridade.gravar_saldo_instancia(new,q.instancia,q.token,q.mapa,q.arma,passo,idx,pos,i,q.alvo); end if;
   return null;
 end if;
 select * into f from public.fichas where id=q.ficha and mesa_id=q.mesa and usuario_id=q.titular for update nowait;
 select x,(k-1)::int into i,pos from jsonb_array_elements(com13_integridade.inventario(f.dados)) with ordinality a(x,k) where x->>'id'=q.arma;
 if not exists(select from public.membros_mesa where mesa_id=q.mesa and usuario_id=q.titular for share nowait)
 or not exists(select from public.mesa_tokens where id=q.token and owner_ref=q.ficha and owner_user_id=q.titular and mesa_id=q.mesa for share nowait)
 or cardinality(com14.incapacitacoes(f.dados))>0 or i->>'equipped' is distinct from 'true'
 or i->>'ammoCurrent' is distinct from q.saldo::text or i->>'ammoMax' is distinct from q.capacidade::text then
   update com13_integridade.recargas_em_combate set estado='interrompida',rodada=r where mesa=q.mesa and op=q.op; return null;
 end if;
 n:=com13_integridade.pagar_recarga(q.mesa,q.combate,q.token,r,q.op,q.pagas,q.total,(turno#>>'{action_state,version}')::bigint);
 update com13_integridade.recargas_em_combate set rodada=r,pagas=n,estado=case when n=q.total then 'concluida' else 'pendente' end
 where mesa=q.mesa and op=q.op;
 if n=q.pagas then return null; end if;
 v:=(f.dados->>'versao6B')::bigint+1;
 patch:=jsonb_build_object('versao6B',v,'inventoryItems',jsonb_set(f.dados->'inventoryItems',array[pos::text,'ammoCurrent'],to_jsonb(case when n=q.total then q.alvo else q.saldo end)));
 insert into com13_integridade.recibos_6b_ficha(ficha_id,versao,op_id,ator,pedido,resultado)
 values(f.id,v,passo,q.titular,jsonb_build_object('tipo','RECARGA','mesa',q.mesa,'origem',q.op,'rodada',r,'args',jsonb_build_object('arma',q.arma)),
 jsonb_build_object('opId',passo,'ficha',f.id,'mesa',q.mesa,'versao',v,'alteracoes',patch,'pagas',n,'total',q.total));
 update public.fichas set dados=dados||patch,updated_at=now() where id=f.id;
 return null;
end $$;
revoke all on function com13_integridade.continuar_recarga() from public,anon,authenticated,service_role;
create trigger com21_inicio_turno after update of combate_ativo on public.mesas for each row
 when ((old.combate_ativo->>'round',old.combate_ativo->'ordem'->((old.combate_ativo->>'turno_atual_idx')::int)->>'token_id',old.combate_ativo->>'ativo')
 is distinct from (new.combate_ativo->>'round',new.combate_ativo->'ordem'->((new.combate_ativo->>'turno_atual_idx')::int)->>'token_id',new.combate_ativo->>'ativo'))
 execute function com13_integridade.continuar_recarga();

create function public.abandonar_recarga(p_mesa uuid,p_recarga uuid) returns text language plpgsql security definer set search_path='' as $$
declare q com13_integridade.recargas_em_combate;
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 select * into strict q from com13_integridade.recargas_em_combate where mesa=p_mesa and op=p_recarga for update;
 if not public.is_mestre_da_mesa(p_mesa) and (q.ficha is null or q.titular is distinct from auth.uid() or not exists(select from public.fichas where id=q.ficha and mesa_id=p_mesa and usuario_id=auth.uid() for share nowait)) then raise exception 'Sem autoridade' using errcode='42501'; end if;
 if q.estado='pendente' then update com13_integridade.recargas_em_combate set estado='abandonada' where mesa=p_mesa and op=p_recarga; return 'abandonada'; end if;
 return q.estado;
end $$;
revoke all on function public.abandonar_recarga(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.abandonar_recarga(uuid,uuid) to authenticated;

create table com13_integridade.transicoes_automacao (
 mesa uuid references public.mesas on delete cascade, op uuid, autor uuid not null, destino text not null,
 esperada bigint not null, tx xid8 not null default pg_current_xact_id(), primary key(mesa,op)
);
alter table com13_integridade.transicoes_automacao enable row level security;
revoke all on com13_integridade.transicoes_automacao from public,anon,authenticated,service_role;
create function public.estado_automacao(p_mesa uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s com13_integridade.mesas_com18;
begin
 if auth.uid() is null or not public.is_mestre_da_mesa(p_mesa) then raise exception 'Exclusivo do Xerife' using errcode='42501'; end if;
 select * into s from com13_integridade.mesas_com18 where mesa=p_mesa;
 return jsonb_build_object('estado',coalesce(s.automacao,'sem_adesao'),'versao',s.revisao,'recargas',
  (select coalesce(jsonb_agg(jsonb_build_object('op',op,'arma',arma,'pagas',pagas,'total',total)),'[]') from com13_integridade.recargas_em_combate where mesa=p_mesa and estado='pendente'));
end $$;

create function public.alterar_automacao(p_mesa uuid,p_op uuid,p_destino text,p_versao bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.mesas; s com13_integridade.mesas_com18; t com13_integridade.transicoes_automacao;
begin
 select * into strict m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
 select * into strict s from com13_integridade.mesas_com18 where mesa=p_mesa for update;
 if exists(select from com13_integridade.movimentos_equipamento mov where mesa=p_mesa and op=p_op and (ator=auth.uid() or mov.pedido->>'acao'<>'encerrado')) then
   raise exception 'Identificador encerrado ou ocupado' using errcode='PT409'; end if;
 select * into t from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op;
 if found then
   if (t.autor,t.destino,t.esperada) is distinct from (auth.uid(),p_destino,p_versao) then raise exception 'UUID divergente' using errcode='PT409'; end if;
   return jsonb_build_object('estado',t.destino,'versao',t.esperada+1,'op',t.op);
 end if;
 if p_op is null or p_destino is null or p_versao is distinct from s.revisao or not (
   (s.automacao='ativa' and p_destino='drenando') or (s.automacao='drenando' and p_destino in ('ativa','suspensa'))
   or (s.automacao='suspensa' and p_destino='ativa')) then raise exception 'Transição obsoleta ou incompatível' using errcode='PT409'; end if;
 if p_destino='suspensa' or s.automacao='suspensa' then
   if m.combate_ativo->>'ativo'='true' or exists(select from com13_integridade.recargas_em_combate where mesa=p_mesa and estado='pendente')
   or exists(select from com13_integridade.intencoes_reacao where mesa=p_mesa and resolucao is null)
   or exists(select from com13_integridade.situacoes_com20 where mesa=p_mesa and vigente not in ('confirmada','sem_dano','cancelada','tratada','impedida'))
   or not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa) then raise exception 'Concilie o combate, intenções e consequências' using errcode='PT409'; end if;
 end if;
 insert into com13_integridade.transicoes_automacao values(p_mesa,p_op,auth.uid(),p_destino,p_versao);
 update com13_integridade.mesas_com18 set automacao=p_destino,revisao=revisao+1 where mesa=p_mesa;
 return jsonb_build_object('estado',p_destino,'versao',p_versao+1,'op',p_op);
exception when no_data_found then raise exception 'Mesa indisponível' using errcode='42501';
end $$;
revoke all on function public.estado_automacao(uuid),public.alterar_automacao(uuid,uuid,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.estado_automacao(uuid),public.alterar_automacao(uuid,uuid,text,bigint) to authenticated;

create function com13_integridade.verificar_inicio_automacao() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.combate_ativo is distinct from old.combate_ativo and exists(select from com13_integridade.mesas_com18 where mesa=new.id and automacao='suspensa') then
   raise exception 'Estado de combate suspenso' using errcode='55000'; end if;
 if new.combate_ativo->>'ativo'='true' and old.combate_ativo->>'ativo' is distinct from 'true' and exists(
   select from com13_integridade.mesas_com18 where mesa=new.id and automacao<>'ativa') then
   raise exception 'Combate automatizado suspenso' using errcode='55000';
 end if;
 if old.combate_ativo->>'ativo'='true' and new.combate_ativo->>'ativo' is distinct from 'true' and exists(
   select from com13_integridade.intencoes_reacao where mesa=new.id and resolucao is null) then
   raise exception 'Concilie as intenções pagas antes de encerrar' using errcode='PT409';
 end if;
 return new;
end $$;
create trigger com21_modo_combate before update of combate_ativo on public.mesas for each row execute function com13_integridade.verificar_inicio_automacao();
revoke all on function com13_integridade.verificar_inicio_automacao() from public,anon,authenticated,service_role;

create function public.painel_equipamento(p_mesa uuid,p_ficha uuid default null,p_op uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; f public.fichas; itens jsonb; ofertas jsonb; recarga jsonb; recibo jsonb;
begin
 select * into m from public.mesas where id=p_mesa and com13_integridade.usuario_na_mesa(p_mesa,auth.uid());
 if not found or auth.uid() is null then raise exception 'Mesa indisponível' using errcode='42501'; end if;
 if p_op is not null then
   select jsonb_build_object('op',op,'acao',pedido->>'acao','versao',resposta->'versao','situacao',case when pedido->>'acao'='encerrado' then 'encerrado' else 'confirmado' end) into recibo from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op and ator=auth.uid()
     and (not coalesce((resposta->>'xerife')::boolean,false) or m.mestre_id=auth.uid())
     and (not (resposta ? 'titular') or exists(select from public.fichas z where z.id::text=pedido->>'ficha' and z.mesa_id=p_mesa and z.usuario_id::text=resposta->>'titular'))
     and (pedido->>'acao' not in ('reconhecer','oferecer_xerife','melhoria_excepcional','reconhecer_instancia','recarregar_instancia') or m.mestre_id=auth.uid());
   if recibo is null then select jsonb_build_object('op',op,'estado',destino,'versao',esperada+1) into recibo
     from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op and autor=auth.uid() and m.mestre_id=auth.uid(); end if;
   return jsonb_build_object('recibo',recibo);
 end if;
 select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa and (usuario_id=auth.uid() or m.mestre_id=auth.uid());
 if not found then raise exception 'Ficha indisponível' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('item',i,'versao',e.versao)),'[]') into itens from jsonb_array_elements(com13_integridade.inventario(f.dados)) i
 left join com13_integridade.equipamentos e on e.ficha=f.id and e.mesa=p_mesa and e.arma=i->>'id';
 select coalesce(jsonb_agg(jsonb_build_object('solicitacao',t.op,'ficha',e.ficha,'arma',e.arma,'nome',e.estado->>'name','versao',e.versao)),'[]') into ofertas
 from com13_integridade.movimentos_equipamento t join com13_integridade.equipamentos e on t.mesa=e.mesa and t.pedido->>'arma'=e.arma
   and t.pedido->>'ficha'=e.ficha::text and t.pedido->>'versao'=e.versao::text
 where t.mesa=p_mesa and t.pedido->>'acao' in ('oferecer','oferecer_xerife') and t.pedido#>>'{detalhes,destino}'=f.id::text and t.resposta->>'destinatario'=auth.uid()::text;
 select jsonb_build_object('op',op,'arma',arma,'pagas',pagas,'total',total) into recarga from com13_integridade.recargas_em_combate
 where mesa=p_mesa and ficha=f.id and estado='pendente' limit 1;
 return jsonb_build_object('economiaAtiva',exists(select from com13_integridade.mesas_com18 where mesa=p_mesa),
   'saldo',com13_integridade.saldo_ficha(f.dados),'revisaoDinheiro',coalesce((f.dados->>'revisaoDinheiro')::bigint,0),
   'dia',com13_integridade.dia_oficio(p_mesa),'oficios',(select coalesce(jsonb_agg(h),'[]') from (
     select r.op,r.pedido->>'acao' as acao,r.pedido#>>'{args,pericia}' as pericia,r.pedido#>>'{args,atividade}' as atividade,r.pedido#>>'{args,lista}' as lista,
       r.pedido#>>'{args,modelo}' as modelo,r.pedido#>'{args,quantidade}' as quantidade,case when r.pedido->>'acao'='abertura_pendente' then r.pedido#>'{args,valor}' end as abertura,r.resposta->'conclusao' as conclusao,
       (select a.resposta->>'situacao' from com13_integridade.movimentos_equipamento a where a.mesa=r.mesa and a.pedido#>>'{args,processo}'=r.op::text and a.pedido->>'acao'='concluir') as aval
     from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.pedido->>'ficha'=f.id::text and r.resposta->>'titular'=f.usuario_id::text
       and (r.pedido->>'acao' in ('abertura_pendente','pedir_saque','trabalhar','fabricar') or (r.pedido->>'acao'='parametrizar' and com13_integridade.regra_oficio_vigente(r,f)))
       and not exists(select from com13_integridade.movimentos_equipamento fim where fim.mesa=r.mesa and fim.pedido#>>'{args,processo}'=r.op::text and fim.resposta->>'terminal'='true')
     order by r.instante desc) h),'titularFicha',f.usuario_id,'atualizada',f.updated_at,'versaoFicha',coalesce((f.dados->>'versao6B')::bigint,0),'itens',itens,'ofertas',ofertas,'recarga',recarga,
   'retirados',(select coalesce(jsonb_agg(jsonb_build_object('id',arma,'nome',estado->>'name','versao',versao)),'[]') from com13_integridade.equipamentos where mesa=p_mesa and ficha=f.id and retirado and coalesce((estado->>'qty')::int,1)>0),
   'historico',(select coalesce(jsonb_agg(to_jsonb(h) order by h.instante desc),'[]') from (
     select op,pedido->>'acao' as acao,instante,resposta->'versao' as versao,
       resposta#>'{moeda,valor}' as valor,resposta#>'{moeda,final}' as saldo,resposta->>'situacao' as situacao,
       resposta#>'{teste,total}' as teste from com13_integridade.movimentos_equipamento
     where mesa=p_mesa and (ator=auth.uid() or (resposta->>'titular'=f.usuario_id::text and pedido->>'ficha'=f.id::text
       and pedido->>'acao' in ('premio','encontrado','ajuste','confirmar_abertura','autorizar_saque','critico','trabalhar','fabricar','concluir','complementar'))) and (not coalesce((resposta->>'xerife')::boolean,false) or m.mestre_id=auth.uid() or (f.usuario_id=auth.uid() and resposta->>'titular'=f.usuario_id::text and pedido->>'acao' in ('premio','encontrado','ajuste','confirmar_abertura','autorizar_saque','critico'))) and (pedido->>'acao' not in ('reconhecer','oferecer_xerife','melhoria_excepcional','reconhecer_instancia','recarregar_instancia') or m.mestre_id=auth.uid()) and (pedido->>'ficha'=f.id::text or pedido#>>'{detalhes,destino}'=f.id::text)
     order by instante desc limit 40) h));
end $$;
revoke all on function public.painel_equipamento(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.painel_equipamento(uuid,uuid,uuid) to authenticated;

-- Sem detalhe secreto no marcador. A mesma linha da mesa serializa produção e encerramento.
create function public.reconciliar_equipamento(p_mesa uuid,p_op uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r com13_integridade.movimentos_equipamento; t com13_integridade.transicoes_automacao; resposta jsonb;
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 if p_op is null then raise exception 'UUID obrigatório' using errcode='22023'; end if;
 select * into r from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op and ator=auth.uid();
 if found then
   if coalesce((r.resposta->>'xerife')::boolean,false) and not public.is_mestre_da_mesa(p_mesa) then raise exception 'Autoridade alterada' using errcode='42501';end if;
   if r.resposta ? 'titular' and (coalesce((r.resposta->>'xerife')::boolean,false) and not public.is_mestre_da_mesa(p_mesa)
     or not exists(select from public.fichas f where f.id::text=r.pedido->>'ficha' and f.mesa_id=p_mesa and f.usuario_id::text=r.resposta->>'titular')) then
     raise exception 'Autoridade alterada' using errcode='42501';end if;
   if r.pedido->>'acao' in ('reconhecer','melhoria_excepcional','oferecer_xerife','reconhecer_instancia','recarregar_instancia')
      and not public.is_mestre_da_mesa(p_mesa) then raise exception 'Autoridade alterada' using errcode='42501'; end if;
   return jsonb_build_object('op',p_op,'situacao',case when r.pedido->>'acao'='encerrado' then 'encerrado' else 'confirmado' end,
     'acao',r.pedido->>'acao','versao',r.resposta->'versao','recibo',
     (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(r.resposta)
       where key in ('op','acao','arma','versao','custo','total','pagas','pendente','situacao','teste','processo','moeda','entrega','quantidade','terminal','testeOriginal')));
 end if;
 select * into t from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op and autor=auth.uid();
 if found then
   if not public.is_mestre_da_mesa(p_mesa) then raise exception 'Autoridade alterada' using errcode='42501'; end if;
   return jsonb_build_object('op',p_op,'situacao','confirmado','estado',t.destino,'versao',t.esperada+1);
 end if;
 resposta:=jsonb_build_object('op',p_op,'situacao','encerrado');
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),'{"acao":"encerrado"}',resposta);
 return resposta;
end $$;
revoke all on function public.reconciliar_equipamento(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reconciliar_equipamento(uuid,uuid) to authenticated;
create function com13_integridade.saldo_ficha(d jsonb) returns numeric language sql immutable set search_path='' as $$
 select coalesce(nullif(replace(replace(btrim(d->>'dinheiro'),'$',''),',','.'),'')::numeric,0)
$$;
create function com13_integridade.movimento_moeda(d jsonb, final numeric, desconto jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('anterior',com13_integridade.saldo_ficha(d),'final',final,'valor',final-com13_integridade.saldo_ficha(d),
   'revisaoAnterior',coalesce((d->>'revisaoDinheiro')::bigint,0),'revisao',coalesce((d->>'revisaoDinheiro')::bigint,0)+1,'descontoFinal',desconto)
$$;
revoke all on function com13_integridade.saldo_ficha(jsonb),com13_integridade.movimento_moeda(jsonb,numeric,jsonb) from public,anon,authenticated,service_role;
create function com13_integridade.verificar_origem_ficha() returns trigger language plpgsql security definer set search_path='' as $$
declare item jsonb; base jsonb; cap int; entrega public.itens_entregues_pendentes;
 anteriores jsonb:='[]'; atual jsonb:=com13_integridade.inventario(new.dados); mesma public.fichas; abertura numeric; id_abertura uuid;
begin
 if tg_op='UPDATE' and old.mesa_id is not null and new.mesa_id is null and new.dados is not distinct from old.dados and new.usuario_id=old.usuario_id and not exists(select from public.mesas m where m.id=old.mesa_id) then return new; end if;
 if tg_op='UPDATE' and old.mesa_id is distinct from new.mesa_id and (exists(
   select from com13_integridade.equipamentos where ficha=old.id) or (exists(
   select from com13_integridade.mesas_com18 where mesa=old.mesa_id) and jsonb_array_length(com13_integridade.inventario(old.dados))>0)) then
   raise exception 'Concilie os equipamentos reconhecidos antes de mudar a ficha de mesa' using errcode='PT409'; end if;
 if tg_op='UPDATE' and old.mesa_id is distinct from new.mesa_id and exists(select from com13_integridade.mesas_com18 where mesa=old.mesa_id)
     then raise exception 'Vínculo financeiro ativo' using errcode='PT409'; end if;
 if tg_op='UPDATE' and old.mesa_id is null and new.mesa_id is not null and exists(
   select from com13_integridade.mesas_com18 a where a.mesa<>new.mesa_id and com13_integridade.vinculo_6b(old,a.mesa,old.usuario_id)) then
   raise exception 'Concilie o vínculo existente antes de mudar de mesa' using errcode='PT409'; end if;
 if new.mesa_id is null and tg_op='UPDATE' and exists(select from com13_integridade.mesas_com18 a where com13_integridade.vinculo_6b(old,a.mesa,old.usuario_id))
    and (com13_integridade.saldo_ficha(old.dados),old.dados->'firstPurchaseDiscountUsed') is distinct from
        (com13_integridade.saldo_ficha(new.dados),new.dados->'firstPurchaseDiscountUsed') then
   raise exception 'Concilie o vínculo da ficha para movimentar dinheiro' using errcode='PT409';end if;
 if new.mesa_id is null or not exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then return new; end if;
 if tg_op='INSERT' then
   select * into mesma from public.fichas where id=new.id and mesa_id=new.mesa_id and usuario_id=new.usuario_id;
   if not found then
     abertura:=com13_integridade.saldo_ficha(new.dados);
     new.dados:=new.dados||jsonb_build_object('dinheiro','0','revisaoDinheiro',0);
   end if;
 elsif old.mesa_id is distinct from new.mesa_id then
   abertura:=com13_integridade.saldo_ficha(old.dados);
   new.dados:=new.dados||jsonb_build_object('dinheiro','0','revisaoDinheiro',0);
 elsif com13_integridade.saldo_ficha(old.dados)<>com13_integridade.saldo_ficha(new.dados)
    or (old.dados->'firstPurchaseDiscountUsed' is distinct from new.dados->'firstPurchaseDiscountUsed'
       and coalesce((old.dados->>'firstPurchaseDiscountUsed')::boolean,jsonb_array_length(com13_integridade.inventario(old.dados))>0)
         is distinct from coalesce((new.dados->>'firstPurchaseDiscountUsed')::boolean,jsonb_array_length(com13_integridade.inventario(old.dados))>0))
    or (new.dados->>'revisaoDinheiro')::bigint=coalesce((old.dados->>'revisaoDinheiro')::bigint,0)+1 then
   if not exists(select from com13_integridade.movimentos_equipamento r where r.mesa=new.mesa_id and r.ator=auth.uid()
     and r.tx=pg_current_xact_id() and r.pedido->>'ficha'=new.id::text and r.resposta->>'titular'=new.usuario_id::text
     and r.resposta->'moeda'=com13_integridade.movimento_moeda(old.dados,com13_integridade.saldo_ficha(new.dados),new.dados->'firstPurchaseDiscountUsed')
     and (new.dados->>'revisaoDinheiro')::bigint=(r.resposta#>>'{moeda,revisao}')::bigint) then
     raise exception 'Saldo ou desconto sem recibo autorizado' using errcode='PT409'; end if;
 else
   -- Um save alheio à economia deve continuar byte a byte compatível com o patch COM-16.
   new.dados:=(new.dados-array['dinheiro','revisaoDinheiro','firstPurchaseDiscountUsed'])||
     (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(old.dados)
       where key in ('dinheiro','revisaoDinheiro','firstPurchaseDiscountUsed'));
 end if;
 -- Tornar explícita a inelegibilidade histórica quando uma edição comum reabriria o desconto.
 if tg_op='UPDATE' and old.mesa_id=new.mesa_id
    and (coalesce((old.dados->>'freeEdit')::boolean,false) or coalesce((old.dados->>'firstPurchaseDiscountUsed')::boolean,jsonb_array_length(com13_integridade.inventario(old.dados))>0))
    and not coalesce((new.dados->>'freeEdit')::boolean,false)
    and not coalesce((new.dados->>'firstPurchaseDiscountUsed')::boolean,jsonb_array_length(atual)>0) then
   new.dados:=new.dados||jsonb_build_object('firstPurchaseDiscountUsed',true);
 end if;
 if abertura<>0 then
   if abertura::text in ('NaN','Infinity','-Infinity') or abertura<>round(abertura,2) or abertura<0 or auth.uid() is null then
      raise exception 'Saldo inicial exige conciliação' using errcode='22023';end if;
   id_abertura:=gen_random_uuid();
   insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta)
   values(new.mesa_id,id_abertura,auth.uid(),jsonb_build_object('acao','abertura_pendente','ficha',new.id,'args',jsonb_build_object('valor',abertura)),
     jsonb_build_object('op',id_abertura,'titular',new.usuario_id,'situacao','aguarda_xerife'));
 end if;
 if com13_integridade.saldo_ficha(new.dados)::text in ('NaN','Infinity','-Infinity') or
   com13_integridade.saldo_ficha(new.dados)<>round(com13_integridade.saldo_ficha(new.dados),2) then
   raise exception 'Saldo incompatível com a precisão monetária' using errcode='22023'; end if;
 perform from public.mesas where id=new.mesa_id for share nowait;
 if tg_op='UPDATE' and old.mesa_id=new.mesa_id then
   anteriores:=com13_integridade.inventario(old.dados);
   if anteriores=atual then return new; end if;
 elsif tg_op='INSERT' then
   -- BEFORE INSERT também precede ON CONFLICT. A etapa UPDATE volta a conferir a linha real.
   select * into mesma from public.fichas where id=new.id and mesa_id=new.mesa_id and usuario_id=new.usuario_id;
   if found then anteriores:=com13_integridade.inventario(mesma.dados); end if;
 elsif tg_op='UPDATE' and old.mesa_id is null and public.is_mestre_da_mesa(new.mesa_id)
       and old.usuario_id=new.usuario_id and com13_integridade.inventario(old.dados)=atual then
   anteriores:=atual; -- Vinculação pelo Xerife de uma ficha histórica sem modificar sua fotografia.
 end if;
 if exists(select from jsonb_array_elements(atual) i group by i->>'id' having count(*)>1 or nullif(btrim(i->>'id'),'') is null) then
   raise exception 'Identidades ausentes ou repetidas exigem conciliação' using errcode='PT409'; end if;
 for item in select value from jsonb_array_elements(atual) loop
   if exists(select from com13_integridade.equipamentos e where e.mesa=new.mesa_id and e.arma=item->>'id') then
     if not exists(select from com13_integridade.equipamentos e where e.mesa=new.mesa_id and e.ficha=new.id
          and e.arma=item->>'id' and not e.retirado and (tg_op='UPDATE' or
          com13_integridade.estado_equipamento(e.estado)=com13_integridade.estado_equipamento(item))) then raise exception 'Identidade indisponível' using errcode='PT409'; end if;
     continue; -- A projeção de estado é conferida pelo gatilho posterior.
   end if;
   if exists(select from jsonb_array_elements(anteriores) j where j->>'id'=item->>'id'
      and (j->'name',j->'group',j->'listId',j->'attrs') is not distinct from (item->'name',item->'group',item->'listId',item->'attrs')
      and coalesce((item->>'qty')::int,1) between 1 and coalesce((j->>'qty')::int,1)) then continue; end if;
   select * into entrega from public.itens_entregues_pendentes d where d.mesa_id=new.mesa_id and d.ficha_id=new.id
     and d.destinatario_user_id=new.usuario_id and d.id::text=item->>'id' and not d.entregue;
   if not found then raise exception 'Equipamento requer aquisição, entrega ou conciliação de origem' using errcode='PT409'; end if;
   select coalesce(jsonb_object_agg(key,value),'{}') into base from jsonb_each(entrega.item_data-array['nome','id','group','listId','kit','mutagenico'])
     where jsonb_typeof(value) in ('string','number','boolean') and value<>'""'::jsonb;
   cap:=coalesce(nullif(substring(coalesce(base->>'tambor',base->>'municao') from '^[0-9]+'),'')::int,1);
   if (item->>'name',item->>'group',item->>'listId',item->'attrs',item->>'qty')
     is distinct from (coalesce(entrega.item_data->>'nome',entrega.item_data->>'kit',entrega.item_data->>'mutagenico'),entrega.item_data->>'group',entrega.item_data->>'listId',base,entrega.quantidade::text)
     or (item->>'group'='armas' and (item->>'ammoMax',item->>'ammoCurrent') is distinct from (cap::text,cap::text))
     or coalesce((item->>'upgraded')::boolean,false) then raise exception 'Item divergente da entrega' using errcode='PT409'; end if;
   insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(new.mesa_id,item->>'id',new.id,item);
 end loop;
 return new;
end $$;
create trigger com21_origem_ficha before insert or update of mesa_id,dados on public.fichas for each row execute function com13_integridade.verificar_origem_ficha();
revoke all on function com13_integridade.verificar_origem_ficha() from public,anon,authenticated,service_role;

create function com13_integridade.interromper_recarga_incapaz() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='fichas' then
   if cardinality(com14.incapacitacoes(new.dados))>0 then update com13_integridade.recargas_em_combate set estado='interrompida' where ficha=new.id and estado='pendente'; end if;
 else
   update com13_integridade.recargas_em_combate q set estado='interrompida'
     where q.mesa=new.id and q.instancia is not null and q.estado='pendente' and not exists(
       select from jsonb_array_elements(new.cena_ativa) e where e->>'instanceId'=q.instancia::text and coalesce(cardinality(com14.incapacitacoes(e->'data')),0)=0);
 end if;
 return null;
end $$;
create trigger com21_incapacidade_ficha after update of dados on public.fichas for each row when(old.dados is distinct from new.dados)
 execute function com13_integridade.interromper_recarga_incapaz();
create trigger com21_incapacidade_cena after update of cena_ativa on public.mesas for each row when(old.cena_ativa is distinct from new.cena_ativa)
 execute function com13_integridade.interromper_recarga_incapaz();
revoke all on function com13_integridade.interromper_recarga_incapaz() from public,anon,authenticated,service_role;

-- O corpo histórico continua privado. Todos os seus chamadores passam pela mesma chave.
alter function com13_integridade.gerenciar_acao_base_6b(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text) rename to gerenciar_acao_base_6b_historico;
create function com13_integridade.gerenciar_acao_base_6b(
  p_mesa_id uuid,p_combate_id uuid,p_token_id uuid,p_operacao text,p_op_id text,
  p_action_type text default null,p_cost integer default null,p_reservation_id text default null,
  p_is_reaction boolean default false,p_result_revealed boolean default false,p_mapa_id uuid default null,
  p_round integer default null,p_expected_version bigint default null,p_justificativa text default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare oper text:=lower(btrim(p_operacao)); h bytea; recibo com13_integridade.recibos_orcamento;
 modo text; xerife boolean; resposta jsonb;
begin
 if not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id) then
   return com13_integridade.gerenciar_acao_base_6b_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_reservation_id,p_is_reaction,p_result_revealed,p_mapa_id,p_round,p_expected_version,p_justificativa);
 end if;
 perform com13_integridade.bloquear_ator_combate(p_mesa_id);
 if nullif(btrim(p_op_id),'') is null then raise exception 'Identificador obrigatório' using errcode='22023'; end if;
 xerife:=public.is_mestre_da_mesa(p_mesa_id);
 h:=sha256(convert_to(jsonb_build_array(oper,p_action_type,p_cost,p_reservation_id,p_is_reaction,p_result_revealed,p_mapa_id,p_round,p_expected_version,p_justificativa)::text,'UTF8'));
 select * into recibo from com13_integridade.recibos_orcamento where mesa=p_mesa_id and combate=p_combate_id and token=p_token_id and op=btrim(p_op_id);
 if found then
   if recibo.ator is distinct from auth.uid() or (recibo.mestre and not xerife) or (not xerife and not exists(
     select from public.mesa_tokens where id=p_token_id and mesa_id=p_mesa_id and owner_user_id=auth.uid() for share nowait)) then
     raise exception 'Autoridade atual incompatível' using errcode='42501'; end if;
   if recibo.produtor<>'orcamento' or recibo.impressao<>h then raise exception 'Pedido divergente' using errcode='PT409'; end if;
   if recibo.resumo is null then raise exception 'Operação confirmada sem detalhes' using errcode='PT410'; end if;
   return public.obter_combate_publico(p_mesa_id)||jsonb_build_object('result',recibo.resumo||jsonb_build_object('idempotentReplay',true));
 end if;
 select automacao into modo from com13_integridade.mesas_com18 where mesa=p_mesa_id;
 if modo='suspensa' or (modo='drenando' and not (oper in ('commit','cancel') or (oper='reserve' and p_action_type='recarregar' and exists(
       select from com13_integridade.recargas_em_combate q where q.mesa=p_mesa_id and q.combate=p_combate_id
       and q.token=p_token_id and q.estado='pendente' and exists(select from generate_series(q.pagas+1,q.total) parcela where p_op_id=q.op::text||'-'||parcela::text||'-r')))
     )) then
   raise exception 'Novo compromisso indisponível neste modo' using errcode='55000'; end if;
 resposta:=com13_integridade.gerenciar_acao_base_6b_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_reservation_id,p_is_reaction,p_result_revealed,p_mapa_id,p_round,p_expected_version,p_justificativa);
 insert into com13_integridade.recibos_orcamento(mesa,combate,token,op,ator,impressao,resumo,versao,produtor,mestre)
 values(p_mesa_id,p_combate_id,p_token_id,btrim(p_op_id),auth.uid(),h,resposta->'result',
   coalesce((resposta#>>'{result,version}')::bigint,(resposta#>>'{result,combatVersion}')::bigint,(resposta->>'revisao')::bigint,0),'orcamento',xerife);
 return resposta;
end $$;
revoke all on function com13_integridade.gerenciar_acao_base_6b(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text),com13_integridade.gerenciar_acao_base_6b_historico(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text) from public,anon,authenticated,service_role;

-- O corpo histórico continua privado. Todos os seus chamadores passam pela mesma chave.
alter function com13_integridade.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text) rename to gerenciar_mira_combate_historico;
create function com13_integridade.gerenciar_mira_combate(p_mesa_id uuid,p_combate_id uuid,p_token_id uuid,p_operacao text,p_op_id text,
 p_weapon_category text default null,p_weapon_id text default null,p_weapon_name text default null,p_has_scope boolean default false,
 p_elevated_position boolean default false,p_target_token_id uuid default null,p_roll_meta jsonb default null,p_mapa_id uuid default null,
 p_round integer default null,p_expected_combat_version bigint default null,p_expected_action_version bigint default null,p_reason text default null) returns jsonb language plpgsql security invoker set search_path='' as $$
declare oper text:=lower(btrim(p_operacao)); h bytea; recibo com13_integridade.recibos_orcamento;
 modo text; xerife boolean; resposta jsonb;
begin
 if not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id) then
   return com13_integridade.gerenciar_mira_combate_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_weapon_category,p_weapon_id,p_weapon_name,p_has_scope,p_elevated_position,p_target_token_id,p_roll_meta,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_reason);
 end if;
 perform com13_integridade.bloquear_ator_combate(p_mesa_id);
 if nullif(btrim(p_op_id),'') is null then raise exception 'Identificador obrigatório' using errcode='22023'; end if;
 xerife:=public.is_mestre_da_mesa(p_mesa_id);
 h:=sha256(convert_to(jsonb_build_array(oper,p_weapon_category,p_weapon_id,p_weapon_name,p_has_scope,p_elevated_position,p_target_token_id,p_roll_meta,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_reason)::text,'UTF8'));
 select * into recibo from com13_integridade.recibos_orcamento where mesa=p_mesa_id and combate=p_combate_id and token=p_token_id and op=btrim(p_op_id);
 if found then
   if recibo.ator is distinct from auth.uid() or (recibo.mestre and not xerife) or (not xerife and not exists(
     select from public.mesa_tokens where id=p_token_id and mesa_id=p_mesa_id and owner_user_id=auth.uid() for share nowait)) then
     raise exception 'Autoridade atual incompatível' using errcode='42501'; end if;
   if recibo.produtor<>'mira' or recibo.impressao<>h then raise exception 'Pedido divergente' using errcode='PT409'; end if;
   if recibo.resumo is null then raise exception 'Operação confirmada sem detalhes' using errcode='PT410'; end if;
   return public.obter_combate_publico(p_mesa_id)||jsonb_build_object('result',recibo.resumo||jsonb_build_object('idempotentReplay',true));
 end if;
 select automacao into modo from com13_integridade.mesas_com18 where mesa=p_mesa_id;
 if modo='suspensa' or (modo='drenando' and not (oper in ('clear','consume','revoke_elevation'))) then
   raise exception 'Novo compromisso indisponível neste modo' using errcode='55000'; end if;
 resposta:=com13_integridade.gerenciar_mira_combate_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_weapon_category,p_weapon_id,p_weapon_name,p_has_scope,p_elevated_position,p_target_token_id,p_roll_meta,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_reason);
 insert into com13_integridade.recibos_orcamento(mesa,combate,token,op,ator,impressao,resumo,versao,produtor,mestre)
 values(p_mesa_id,p_combate_id,p_token_id,btrim(p_op_id),auth.uid(),h,resposta->'result',
   coalesce((resposta#>>'{result,version}')::bigint,(resposta#>>'{result,combatVersion}')::bigint,(resposta->>'revisao')::bigint,0),'mira',xerife);
 return resposta;
end $$;
revoke all on function com13_integridade.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text),com13_integridade.gerenciar_mira_combate_historico(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text) from public,anon,authenticated,service_role;

-- O corpo histórico continua privado. Todos os seus chamadores passam pela mesma chave.
alter function com13_integridade.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text) rename to gerenciar_reacao_combate_historico;
create function com13_integridade.gerenciar_reacao_combate(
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
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare oper text:=lower(btrim(p_operacao)); h bytea; recibo com13_integridade.recibos_orcamento;
 modo text; xerife boolean; resposta jsonb;
begin
 if not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id) then
   return com13_integridade.gerenciar_reacao_combate_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_opportunity_id,p_request_id,p_target_token_id,p_reach_meters,p_range_confirmed,p_passive_skill,p_passive_skill_required,p_passive_skill_confirmed,p_trigger_label,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_justificativa);
 end if;
 perform com13_integridade.bloquear_ator_combate(p_mesa_id);
 if nullif(btrim(p_op_id),'') is null then raise exception 'Identificador obrigatório' using errcode='22023'; end if;
 xerife:=public.is_mestre_da_mesa(p_mesa_id);
 h:=sha256(convert_to(jsonb_build_array(oper,p_action_type,p_cost,p_opportunity_id,p_request_id,p_target_token_id,p_reach_meters,p_range_confirmed,p_passive_skill,p_passive_skill_required,p_passive_skill_confirmed,p_trigger_label,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_justificativa)::text,'UTF8'));
 select * into recibo from com13_integridade.recibos_orcamento where mesa=p_mesa_id and combate=p_combate_id and token=p_token_id and op=btrim(p_op_id);
 if found then
   if recibo.ator is distinct from auth.uid() or (recibo.mestre and not xerife) or (not xerife and not exists(
     select from public.mesa_tokens where id=p_token_id and mesa_id=p_mesa_id and owner_user_id=auth.uid() for share nowait)) then
     raise exception 'Autoridade atual incompatível' using errcode='42501'; end if;
   if recibo.produtor<>'reacao' or recibo.impressao<>h then raise exception 'Pedido divergente' using errcode='PT409'; end if;
   if recibo.resumo is null then raise exception 'Operação confirmada sem detalhes' using errcode='PT410'; end if;
   return public.obter_combate_publico(p_mesa_id)||jsonb_build_object('result',recibo.resumo||jsonb_build_object('idempotentReplay',true));
 end if;
 select automacao into modo from com13_integridade.mesas_com18 where mesa=p_mesa_id;
 if modo='suspensa' or (modo='drenando' and not (oper in ('approve_early_reaction','deny_early_reaction','cancel_early_reaction','execute_opportunity_reaction','close_opportunity'))) then
   raise exception 'Novo compromisso indisponível neste modo' using errcode='55000'; end if;
 resposta:=com13_integridade.gerenciar_reacao_combate_historico(p_mesa_id,p_combate_id,p_token_id,p_operacao,p_op_id,p_action_type,p_cost,p_opportunity_id,p_request_id,p_target_token_id,p_reach_meters,p_range_confirmed,p_passive_skill,p_passive_skill_required,p_passive_skill_confirmed,p_trigger_label,p_mapa_id,p_round,p_expected_combat_version,p_expected_action_version,p_justificativa);
 insert into com13_integridade.recibos_orcamento(mesa,combate,token,op,ator,impressao,resumo,versao,produtor,mestre)
 values(p_mesa_id,p_combate_id,p_token_id,btrim(p_op_id),auth.uid(),h,resposta->'result',
   coalesce((resposta#>>'{result,version}')::bigint,(resposta#>>'{result,combatVersion}')::bigint,(resposta->>'revisao')::bigint,0),'reacao',xerife);
 return resposta;
end $$;
revoke all on function com13_integridade.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text),com13_integridade.gerenciar_reacao_combate_historico(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text) from public,anon,authenticated,service_role;
-- Catálogo convencional usado para emitir uma nova identidade sem aceitar atributos, saldo ou ID do cliente.
create function com13_integridade.item_catalogo(grupo text,modelo text) returns jsonb language sql immutable security invoker set search_path='' as $$
 select c.item from (values
    ('animais','{"preco":10,"nome":"Águia","_grupo":"animais e equipamentos"}'::jsonb),
    ('animais','{"preco":8,"nome":"Coruja","_grupo":"animais e equipamentos"}'::jsonb),
    ('animais','{"preco":20,"nome":"Cavalo","_grupo":"animais e equipamentos"}'::jsonb),
    ('animais','{"preco":10,"nome":"Cabra","_grupo":"animais e equipamentos"}'::jsonb),
    ('animais','{"preco":35,"nome":"Vaca","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":50,"volume":4.0,"detalhes":"Uma sela feita sob medida para montaria com um aprimoramento que impede o vaqueiro de cair dela mesmo estando inconsciente.","nome":"Sela de Batalha","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":"30¢","volume":0,"capacidade_volumes":5,"detalhes":"Vendidos em par. Capacidade de 5 volumes para o cavalo.","nome":"Alforjes 2 bolsos","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":1,"volume":0,"capacidade_volumes":10,"detalhes":"Vendidos em par. Capacidade de 10 volumes para o cavalo.","nome":"Alforjes 4 bolsos","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":4,"volume":0,"capacidade_volumes":15,"detalhes":"Vendidos em par. Capacidade de 15 volumes para o cavalo.","nome":"Alforjes 6 bolsos","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":10,"volume":2.0,"detalhes":"Conjunto de peças leves que garantem proteção para animais de médio porte","nome":"Barda Pequena Leve","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":20,"volume":3.0,"detalhes":"Conjunto de peças leves que garantem proteção para Montarias","nome":"Barda Grande Leve","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":25,"volume":3.0,"detalhes":"Conjunto de peças leves que garantem proteção para animais de médio porte","nome":"Barda Pequena Pesada","_grupo":"animais e equipamentos"}'::jsonb),
    ('equipamentos_de_montaria','{"preco":50,"volume":4.0,"detalhes":"Conjunto de peças leves que garantem proteção pesada para Montarias","nome":"Barda Grande Pesada","_grupo":"animais e equipamentos"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d6","alcance":"60m/40q","recarga":"X","tambor":"X","preco":2,"volume":2,"nome":"Arco Curto","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d8","alcance":"60m/40q","recarga":"X","tambor":"X","preco":7,"volume":2,"nome":"Arco Longo","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":2,"nome":"LANÇA DE COMBATE","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d4","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":1,"volume":1,"nome":"LÂMINAS CURTAS","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d6","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":2,"volume":1,"nome":"FACA DE CAÇA","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":1,"nome":"MACHETE","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d4-2 (min 1)","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":"X","volume":1,"nome":"ARMA IMPROVISADA","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":2,"nome":"PICARETA","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d6","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":1,"nome":"MACHADINHA","_grupo":"armas"}'::jsonb),
    ('arcos_e_bestas','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":2,"nome":"MACHADO","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":2,"nome":"FOICE","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":2,"nome":"MARRETA","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":2,"nome":"LANÇA DE COMBATE","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d4","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":1,"volume":1,"nome":"LÂMINAS CURTAS","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d6","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":2,"volume":1,"nome":"FACA DE CAÇA","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":1,"nome":"MACHETE","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d4-2 (min 1)","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":"X","volume":1,"nome":"ARMA IMPROVISADA","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":2,"nome":"PICARETA","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d6","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":5,"volume":1,"nome":"MACHADINHA","_grupo":"armas"}'::jsonb),
    ('armas_corpo_a_corpo','{"dano":"d8","alcance":"corpo-a-corpo","recarga":"X","tambor":"X","preco":7,"volume":2,"nome":"MACHADO","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"2d6","alcance":"3m/2q","recarga":"2 ações","tambor":"X","preco":45,"volume":1,"descricao":"Uma luva de borracha envolve o braço do usuário, a ela está preso um dispositivo de vidro com uma manivela que faz girar pedaços de carvão eterno e metal acumulando cargas elétricas. Um curto cabo de cobre funciona como um chicote que descarrega no inimigo essa carga elétrica acumulada.","nome":"Chicote Elétrico","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"1d6","alcance":"9m/6q","recarga":"2 ações","tambor":1,"preco":60,"volume":1,"descricao":"Um bracelete elegante que esconde um mecanismo interno capaz de lançar dardos. Após o disparo é possível fazer um teste de furtividade e permanecer incógnito. Para identificar o mecanismo é necessário um teste de percepção passiva DB+15.","nome":"Bracelete Lançador","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"1d6+1d4","alcance":"c.a.c","recarga":"3 ações","tambor":3,"preco":10,"volume":1,"descricao":"Uma luva que quando ativa aplica pequenas detonações de energia (frio, fogo, ácido, eletricidade) cada ativação concede 3 golpes. A luva fica ativa por 1m e leva 3 ações para recarregar completamente. Cada carga adicional custa 3$","nome":"Luvas de Explosão Energética","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"1d4","alcance":"9m/6q","recarga":1,"tambor":1,"preco":8,"volume":1,"descricao":"Uma arma capaz de disparar uma ampola que pode ser carregada com qualquer tipo de químicos líquidos. Essa arma precisa de manutenção diária para garantir o bom funcionamento","nome":"Lançador de Seringas","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"1d8","alcance":"6m/4q","recarga":3,"tambor":1,"preco":35,"volume":1,"descricao":"Aplica queimando de acordo com a munição elemental usada. Atléticos DB+3 para reduzir pela metade","nome":"Lança Chamas Pequeno (uma mão)","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"2d8","alcance":"9m/6q","recarga":3,"tambor":1,"preco":70,"volume":2,"descricao":"Aplica queimando de acordo com a munição elemental usada. Atléticos DB+5 para reduzir pela metade","nome":"Lança Chamas Padrão","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"4d8","alcance":"12m/8q","recarga":4,"tambor":1,"preco":350,"volume":3,"descricao":"Aplica queimando de acordo com a munição elemental usada. Atléticos DB+7 para reduzir pela metade","nome":"Lança Chamas Montado","_grupo":"armas"}'::jsonb),
    ('armas_estranhas','{"dano":"8d8","alcance":"12m/8q","recarga":2,"tambor":2,"preco":3500,"volume":2,"descricao":"Aplica queimando de acordo com a munição elemental usada. Atléticos DB+10 para reduzir pela metade","nome":"Lança Chamas Obra Prima","_grupo":"armas"}'::jsonb),
    ('escopetas','{"dano":"d10","alcance":"15m/10q","recarga":"1 ação / cartucho","tambor":2,"preco":10,"volume":1,"nome":"CANO SERRADO","_grupo":"armas"}'::jsonb),
    ('escopetas','{"dano":"d12","alcance":"30m/20q","recarga":"1 ação / cartucho","tambor":2,"preco":12,"volume":2,"nome":"BARRIL DUPLO","_grupo":"armas"}'::jsonb),
    ('escopetas','{"dano":"d10","alcance":"30m/20q","recarga":"1 ação / cartucho","tambor":7,"preco":15,"volume":2,"nome":"PUMP ACTION","_grupo":"armas"}'::jsonb),
    ('escopetas','{"dano":"d8","alcance":"30m/20q","recarga":"1 ação / cartucho","tambor":8,"preco":25,"volume":2,"nome":"SEMI AUTO*","_grupo":"armas"}'::jsonb),
    ('escopetas','{"dano":"d6","alcance":"30m/20q","recarga":"1 ação / cartucho","tambor":8,"preco":40,"volume":2,"nome":"REPETIDORA**","_grupo":"armas"}'::jsonb),
    ('espingardas_de_repeticao','{"dano":"d6","alcance":"60m/40q","recarga":"3 ações","tambor":7,"preco":9,"volume":2,"nome":"Carabina","_grupo":"armas"}'::jsonb),
    ('espingardas_de_repeticao','{"dano":"d6","alcance":"60m/40q","recarga":"4 ações","tambor":14,"preco":20,"volume":2,"nome":"Lancaster","_grupo":"armas"}'::jsonb),
    ('espingardas_de_repeticao','{"dano":"d6","alcance":"60m/40q","recarga":"5 ações","tambor":16,"preco":22,"volume":2,"nome":"Litchfield","_grupo":"armas"}'::jsonb),
    ('espingardas_de_repeticao','{"dano":"d4","alcance":"60m/40q","recarga":"2 ações","tambor":26,"preco":14,"volume":2,"nome":"Evans (AD)","_grupo":"armas"}'::jsonb),
    ('espingardas_de_repeticao','{"dano":"d4","alcance":"60m/40q","recarga":"1 ação","tambor":14,"preco":8,"volume":2,"nome":"AntiPragas (AD)","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"nome":"Frasco de ácido Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"nome":"Frasco de ácido Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"nome":"Frasco de ácido Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"nome":"Frasco de ácido Supremo","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d8","raio":"1m","preco":3,"volume":0.1,"descricao":"Aplica queimando 1","nome":"Fogo alquímico Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d8","raio":"3m","preco":10,"volume":0.1,"descricao":"Aplica queimando 2","nome":"Fogo alquímico Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d8","raio":"4m","preco":250,"volume":0.1,"descricao":"Aplica queimando 3","nome":"Fogo alquímico Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d8","raio":"6m","preco":2500,"volume":0.1,"descricao":"Aplica queimando 4","nome":"Fogo alquímico Supremo","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"nome":"Relâmpago Engarrafado Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"nome":"Relâmpago Engarrafado Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"nome":"Relâmpago Engarrafado Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"nome":"Relâmpago Engarrafado Supremo","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"nome":"Ampola Congelada Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"nome":"Ampola Congelada Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"nome":"Ampola Congelada Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"nome":"Ampola Congelada Suprema","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Um frasco com uma gosma luminosa. Quando esse frasco é arremessado em um inimigo ou nas proximidades ele explode lançando gosma para todos os lados. Acrobacia DB+4 para evitar ser atingido pela gosma. Atletismo DB+4 para evitar ficar Ofuscado pelo brilho. A gosma brilha por 24 horas depois de sair do frasco.","nome":"Bomba bioluminescente","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d4","raio":"1m","preco":3,"volume":0.1,"descricao":"Uma bomba de fragmentos venenosos que causa dano de explosão e aplica 1d4 de veneno","nome":"Bomba de Toxina Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d4","raio":"3m","preco":10,"volume":0.1,"descricao":"Uma bomba de fragmentos venenosos que causa dano de explosão e aplica 2d4 de veneno","nome":"Bomba de Toxina Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d4","raio":"4m","preco":250,"volume":0.1,"descricao":"Uma bomba de fragmentos venenosos que causa dano de explosão e aplica 3d4 de veneno","nome":"Bomba de Toxina Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d4","raio":"6m","preco":2500,"volume":0.1,"descricao":"Uma bomba de fragmentos venenosos que causa dano de explosão e aplica 4d4 de veneno","nome":"Bomba de Toxina Suprema","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"descricao":"Um flash alucinógeno que traz à tona o pior dos seus medos. Causa dano mental e aplica a condição Abalado por 1d4 turnos","nome":"Ampola Aterrorizante Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"descricao":"Um flash alucinógeno que traz à tona o pior dos seus medos. Causa dano mental e aplica a condição Abalado por 2d4 turnos","nome":"Ampola Aterrorizante Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":300,"volume":0.1,"descricao":"Um flash alucinógeno que traz à tona o pior dos seus medos. Causa dano mental e aplica a condição Abalado por 3d4 turnos","nome":"Ampola Aterrorizante Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":3000,"volume":0.1,"descricao":"Um flash alucinógeno que traz à tona o pior dos seus medos. Causa dano mental e aplica a condição Abalado por 4d4 turnos","nome":"Ampola Aterrorizante Suprema","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d8","raio":"1m","preco":3,"volume":0.1,"descricao":"Um explosivo de impacto com sais benzidos e outros químicos que causam dano em criaturas mortas (inclusive veteranos). Em criaturas vivas causa metade do dano.","nome":"Carga Fantasma Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d8","raio":"3m","preco":10,"volume":0.1,"descricao":"Um explosivo de impacto com sais benzidos e outros químicos que causam dano em criaturas mortas (inclusive veteranos). Em criaturas vivas causa metade do dano.","nome":"Carga Fantasma Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d8","raio":"4m","preco":250,"volume":0.1,"descricao":"Um explosivo de impacto com sais benzidos e outros químicos que causam dano em criaturas mortas (inclusive veteranos). Em criaturas vivas causa metade do dano.","nome":"Carga Fantasma Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d8","raio":"6m","preco":2500,"volume":0.1,"descricao":"Um explosivo de impacto com sais benzidos e outros químicos que causam dano em criaturas mortas (inclusive veteranos). Em criaturas vivas causa metade do dano.","nome":"Carga Fantasma Suprema","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d4","raio":"1m","preco":3,"volume":0.1,"descricao":"Uma gosma que gruda em superfícies causando dano na defesa todo turno. Acrobacia DB+3 ou 3 ações para limpar","nome":"Bomba de Gosma Ácida Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d4","raio":"3m","preco":10,"volume":0.1,"descricao":"Uma gosma que gruda em superfícies causando dano na defesa todo turno. Acrobacia DB+4 ou 4 ações para limpar","nome":"Bomba de Gosma Ácida Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d4","raio":"4m","preco":250,"volume":0.1,"descricao":"Uma gosma que gruda em superfícies causando dano na defesa todo turno. Acrobacia DB+10 ou 5 ações para limpar","nome":"Bomba de Gosma Ácida Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d4","raio":"6m","preco":2500,"volume":0.1,"descricao":"Uma gosma que gruda em superfícies causando dano na defesa todo turno. Acrobacia DB+16 ou 6 ações para limpar","nome":"Bomba de Gosma Ácida Suprema","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"descricao":"Aplica Desorientado por 1d4 turnos","nome":"Bomba de Lama Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"descricao":"Aplica Desorientado por 2d4 turnos","nome":"Bomba de Lama Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"descricao":"Aplica Desorientado por 3d4 turnos","nome":"Bomba de Lama Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"descricao":"Aplica Desorientado por 4d4 turnos","nome":"Bomba de Lama Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"descricao":"Aplica Enjoado por 1d4 turnos","nome":"Bomba Necrose Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"descricao":"Aplica Enjoado por 2d4 turnos","nome":"Bomba Necrose Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"descricao":"Aplica Enjoado por 3d4 turnos","nome":"Bomba Necrose Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"descricao":"Aplica Enjoado por 4d4 turnos","nome":"Bomba Necrose Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Causa 1d4 de dano persistente na defesa.","nome":"Bomba de Esporos Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":10,"volume":0.1,"descricao":"Causa 2d4 de dano persistente na defesa.","nome":"Bomba de Esporos Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":250,"volume":0.1,"descricao":"Causa 3d4 de dano persistente na defesa.","nome":"Bomba de Esporos Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2500,"volume":0.1,"descricao":"Causa 4d4 de dano persistente na defesa.","nome":"Bomba de Esporos Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":3,"volume":0.1,"descricao":"Aplica 1d4 de sangramento","nome":"Bomba Baiacu Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":10,"volume":0.1,"descricao":"Aplica 2d4 de sangramento","nome":"Bomba Baiacu Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":250,"volume":0.1,"descricao":"Aplica 3d4 de sangramento","nome":"Bomba Baiacu Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":2500,"volume":0.1,"descricao":"Aplica 4d4 de sangramento","nome":"Bomba Baiacu Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Aplica 1d4 de queimando","nome":"Bomba Incendiária Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":10,"volume":0.1,"descricao":"Aplica 2d4 de queimando","nome":"Bomba Incendiária Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":250,"volume":0.1,"descricao":"Aplica 3d4 de queimando","nome":"Bomba Incendiária Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2500,"volume":0.1,"descricao":"Aplica 4d4 de queimando","nome":"Bomba Incendiária Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d8","raio":"1m","preco":3,"volume":0.1,"descricao":"Uma dinamite especialmente preparada para não explodir num raio. A explosão da dinamite estrela é controlada e explode em linha reta. Quando uma Dinamite Estrela explode sem controle ela gera uma explosão em cruz. Para preparar uma explosão controlada para algum lado específico é necessário 1 minuto.","nome":"Dinamite Estrela Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d8","raio":"3m","preco":10,"volume":0.1,"descricao":"Uma dinamite especialmente preparada para não explodir num raio. A explosão da dinamite estrela é controlada e explode em linha reta. Quando uma Dinamite Estrela explode sem controle ela gera uma explosão em cruz. Para preparar uma explosão controlada para algum lado específico é necessário 1 minuto.","nome":"Dinamite Estrela Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d8","raio":"4m","preco":250,"volume":0.1,"descricao":"Uma dinamite especialmente preparada para não explodir num raio. A explosão da dinamite estrela é controlada e explode em linha reta. Quando uma Dinamite Estrela explode sem controle ela gera uma explosão em cruz. Para preparar uma explosão controlada para algum lado específico é necessário 1 minuto.","nome":"Dinamite Estrela Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d8","raio":"6m","preco":2500,"volume":0.1,"descricao":"Uma dinamite especialmente preparada para não explodir num raio. A explosão da dinamite estrela é controlada e explode em linha reta. Quando uma Dinamite Estrela explode sem controle ela gera uma explosão em cruz. Para preparar uma explosão controlada para algum lado específico é necessário 1 minuto.","nome":"Dinamite Estrela Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Uma mistura de gordura animal com agentes incendiários que grudam na pele. Aplica 1d4 de queimando. Atléticos DB+3 ou rolar no chão por 1 turno para apagar o fogo","nome":"Bomba Incendiária Gordurosa Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":10,"volume":0.1,"descricao":"Uma mistura de gordura animal com agentes incendiários que grudam na pele. Aplica 2d4 de queimando. Atléticos DB+5 ou rolar no chão por 1 turno para apagar o fogo","nome":"Bomba Incendiária Gordurosa Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":250,"volume":0.1,"descricao":"Uma mistura de gordura animal com agentes incendiários que grudam na pele. Aplica 3d4 de queimando. Atléticos DB+7 ou rolar no chão por 1 turno para apagar o fogo","nome":"Bomba Incendiária Gordurosa Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2500,"volume":0.1,"descricao":"Uma mistura de gordura animal com agentes incendiários que grudam na pele. Aplica 4d4 de queimando. Atléticos DB+10 ou rolar no chão por 1 turno para apagar o fogo","nome":"Bomba Incendiária Gordurosa Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Um saco com explosivo que espalha uma gosma grudenta que reduz em 3m o movimento na área de explosão. Atlético DB+3 para não ser afetado.","nome":"Saco de Grude Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":10,"volume":0.1,"descricao":"Um saco com explosivo que espalha uma gosma grudenta que reduz em 4m o movimento na área de explosão. Atlético DB+5 para não ser afetado.","nome":"Saco de Grude Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":250,"volume":0.1,"descricao":"Um saco com explosivo que espalha uma gosma grudenta que reduz em 4m o movimento na área de explosão. Atlético DB+7 para não ser afetado.","nome":"Saco de Grude Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2500,"volume":0.1,"descricao":"Um saco com explosivo que espalha uma gosma grudenta que reduz em 6m o movimento na área de explosão. Atlético DB+10 para não ser afetado.","nome":"Saco de Grude Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":3,"volume":0.1,"descricao":"Um balão cheio de água que apaga qualquer foco de fogo não mágico dentro do raio de explosão","nome":"Balão d''água Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":10,"volume":0.1,"descricao":"Um balão cheio de água que apaga qualquer foco de fogo não mágico dentro do raio de explosão","nome":"Balão d''água Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":250,"volume":0.1,"descricao":"Um balão cheio de água que apaga qualquer foco de fogo não mágico dentro do raio de explosão","nome":"Balão d''água Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2500,"volume":0.1,"descricao":"Um balão cheio de água que apaga qualquer foco de fogo não mágico dentro do raio de explosão","nome":"Balão d''água Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d4","raio":"1m","preco":4,"volume":0.1,"descricao":"Aplica 1d6 de sangramento","nome":"Explosivo Cortante Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d4","raio":"3m","preco":11,"volume":0.1,"descricao":"Aplica 2d6 de sangramento","nome":"Explosivo Cortante Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d4","raio":"4m","preco":275,"volume":0.1,"descricao":"Aplica 3d6 de sangramento","nome":"Explosivo Cortante Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d4","raio":"6m","preco":2750,"volume":0.1,"descricao":"Aplica 6d6 de sangramento","nome":"Explosivo Cortante Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d4","raio":"1m","preco":4,"volume":0.1,"descricao":"Aplica 1d4 de sangramento e 1d4 de doença (DB+3)","nome":"Bomba de Lixo Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d4","raio":"3m","preco":11,"volume":0.1,"descricao":"Aplica 2d4 de sangramento e 2d4 de doença (DB+5)","nome":"Bomba de Lixo Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d4","raio":"4m","preco":275,"volume":0.1,"descricao":"Aplica 3d4 de sangramento e 3d4 de doença (DB+7)","nome":"Bomba de Lixo Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d4","raio":"6m","preco":2750,"volume":0.1,"descricao":"Aplica 4d4 de sangramento e 4d4 de doença (DB+10)","nome":"Bomba de Lixo Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":4,"volume":0.1,"descricao":"Aplica 1d4 de doença e 1d4 turnos Enjoado (DB+3)","nome":"Bomba de Excrementos Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":12,"volume":0.1,"descricao":"Aplica 2d4 de doença e 2d4 turnos Enjoado (DB+5)","nome":"Bomba de Excrementos Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":240,"volume":0.1,"descricao":"Aplica 3d4 de doença e 1d4 turnos Nauseado (DB+7)","nome":"Bomba de Excrementos Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2400,"volume":0.1,"descricao":"Aplica 4d4 de doença e 2d4 turnos Nauseado (DB+10)","nome":"Bomba de Excrementos Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":4,"volume":0.1,"descricao":"Bomba feita de algas que grudam na pele, perfeita pra envenenar corpos d''água. Causa 1d8 de dano de veneno.","nome":"Bomba de Alga Pegajosa Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":12,"volume":0.1,"descricao":"Bomba feita de algas que grudam na pele, perfeita pra envenenar corpos d''água. Causa 2d8 de dano de veneno.","nome":"Bomba de Alga Pegajosa Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":280,"volume":0.1,"descricao":"Bomba feita de algas que grudam na pele, perfeita pra envenenar corpos d''água. Causa 3d8 de dano de veneno.","nome":"Bomba de Alga Pegajosa Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":2800,"volume":0.1,"descricao":"Bomba feita de algas que grudam na pele, perfeita pra envenenar corpos d''água. Causa 4d8 de dano de veneno.","nome":"Bomba de Alga Pegajosa Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d4","raio":"1m","preco":4,"volume":0.1,"descricao":"Causa Penalidade de 1d6 em Percepção","nome":"Bomba Sulfúrica Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d4","raio":"3m","preco":12,"volume":0.1,"descricao":"Causa Penalidade de 2d6 em Percepção","nome":"Bomba Sulfúrica Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d4","raio":"4m","preco":275,"volume":0.1,"descricao":"Causa Penalidade de 2d6 em Percepção + Enjoado","nome":"Bomba Sulfúrica Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d4","raio":"6m","preco":2750,"volume":0.1,"descricao":"Causa Penalidade de 2d6 em Percepção + Nauseado","nome":"Bomba Sulfúrica Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":4,"volume":0.1,"descricao":"Um pó vermelho e fino feito de frutas e ervas que causam dano mental e Confusão por 1d4 turnos","nome":"Vapores Confusos Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":12,"volume":0.1,"descricao":"Um pó vermelho e fino feito de frutas e ervas que causam dano mental e Confusão por 1d6 turnos","nome":"Vapores Confusos Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":300,"volume":0.1,"descricao":"Um pó vermelho e fino feito de frutas e ervas que causam dano mental e Confusão por 1d8 turnos","nome":"Vapores Confusos Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":3000,"volume":0.1,"descricao":"Um pó vermelho e fino feito de frutas e ervas que causam dano mental e Confusão por 1d10 turnos","nome":"Vapores Confusos Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"1d6","raio":"1m","preco":6,"volume":0.1,"descricao":"Uma série de pequenos explosivos que se acionam em cadeia produzindo explosões em um volume muito alto. Aplica Desorientado e Surdo por 1d4 turnos","nome":"Estampidos Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":18,"volume":0.1,"descricao":"Uma série de pequenos explosivos que se acionam em cadeia produzindo explosões em um volume muito alto. Aplica Desorientado e Surdo por 2d4 turnos","nome":"Estampidos Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"1m","preco":7,"volume":0.1,"descricao":"Um frasco espelhado que produz luz num raio de 3m. Ao explodir causa cegueira temporária por 1d4 turnos. Reflexos DB+3 reduz o tempo pela metade.","nome":"Sol Engarrafado Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"3m","preco":20,"volume":0.1,"descricao":"Um frasco espelhado que produz luz num raio de 3m. Ao explodir causa cegueira temporária por 2d4 turnos. Reflexos DB+5 reduz o tempo pela metade.","nome":"Sol Engarrafado Moderado","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"4m","preco":360,"volume":0.1,"descricao":"Um frasco espelhado que produz luz num raio de 3m. Ao explodir causa cegueira temporária por 3d4 turnos. Reflexos DB+7 reduz o tempo pela metade.","nome":"Sol Engarrafado Maior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"X","raio":"6m","preco":4500,"volume":0.1,"descricao":"Um frasco espelhado que produz luz num raio de 3m. Ao explodir causa cegueira temporária por 4d4 turnos. Reflexos DB+10 reduz o tempo pela metade.","nome":"Sol Engarrafado Superior","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"2d6","raio":"3m","preco":19,"volume":0.1,"descricao":"Uma pequena esfera de vidro injetada com fumaça de Carvão Eterno. A pressão no interior da esfera causa uma explosão intensa ao impacto causando dano e empurrando os alvos 3m para os lados. Acrobacia DB+3 para não tomar um dano adicional de queda no SB","nome":"Esfera de Vidro Explosiva Menor","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"3d6","raio":"4m","preco":360,"volume":0.1,"descricao":"Uma pequena esfera de vidro injetada com fumaça de Carvão Eterno. A pressão no interior da esfera causa uma explosão intensa ao impacto causando dano e empurrando os alvos 3m para os lados. Acrobacia DB+3 para não tomar um dano adicional de queda no SB","nome":"Esfera de Vidro Explosiva Moderada","_grupo":"armas"}'::jsonb),
    ('explosivos_e_armas_de_arremesso','{"dano":"4d6","raio":"6m","preco":3400,"volume":0.1,"descricao":"Uma pequena esfera de vidro injetada com fumaça de Carvão Eterno. A pressão no interior da esfera causa uma explosão intensa ao impacto causando dano e empurrando os alvos 3m para os lados. Acrobacia DB+3 para não tomar um dano adicional de queda no SB","nome":"Esfera de Vidro Explosiva Maior","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":3,"volume":0.1,"detalhes":"Um compartimento secreto usado para guardar objetos leves","nome":"Cabo falso","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":50,"volume":0.1,"detalhes":"Reduz o tempo de recarga de uma arma de fogo para uma ação. Aumenta a frequência de manutenção da arma.","nome":"Carregador Automático","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":50,"volume":0.1,"detalhes":"Asas que são acopladas em armas de arremesso, aumenta a distância em 10 metros e permite fazer curvas leves de até 3m para acertar o alvo","nome":"Asas planadoras","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":10,"volume":0.1,"detalhes":"Uma modificação que pode ser aplicada na maioria das lâminas permitindo que elas possam ser usadas para inocular venenos no alvo.","nome":"Reservatório de Veneno","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":10,"volume":0.1,"detalhes":"Uma modificação que pode ser aplicada em armas contusivas permitindo que elas causem 1d4 de dano energético (frio, fogo, ácido, eletricidade) adicional nos próximos 3 golpes. Recarregar a arma gasta 3 ações e cada carga adicional custa 3$","nome":"Explosão Energética","_grupo":"armas"}'::jsonb),
    ('modificacoes_armas','{"preco":1,"volume":0.1,"detalhes":"Extremamente raro, pode silenciar um disparo de uma arma de fogo uma única vez","nome":"Silenciador","_grupo":"armas"}'::jsonb),
    ('municoes','{"preco":"50¢","volume":1.5,"detalhes":"Caixa com 20","nome":"Munição Leve","_grupo":"armas"}'::jsonb),
    ('municoes','{"preco":1,"volume":1.5,"detalhes":"Caixa com 20","nome":"Munição Pesada","_grupo":"armas"}'::jsonb),
    ('municoes','{"preco":1,"volume":0.1,"detalhes":"Causa 1d2 de dano no SB","nome":"Munição Explosiva","_grupo":"armas"}'::jsonb),
    ('municoes','{"preco":2,"volume":0.1,"detalhes":"Pode ser disparado uma vez a partir de uma arma de fogo. Também pode ser usado 5 vezes com bestas ou arcos.","nome":"Projétil de escalada","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":3,"volume":0.1,"detalhes":"Aplica 1d4 de dano de veneno","nome":"Munição Tóxica Menor","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":25,"volume":0.1,"detalhes":"Aplica 2d4 de dano de veneno","nome":"Munição Tóxica Moderada","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":250,"volume":0.1,"detalhes":"Aplica 3d4 de dano de veneno","nome":"Munição Tóxica Maior","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":3,"volume":0.1,"detalhes":"Aplica 1d4 de dano Elemental","nome":"Munição Elemental Menor","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":21,"volume":0.1,"detalhes":"Aplica 2d4 de dano Elemental","nome":"Munição Elemental Moderada","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":210,"volume":0.1,"detalhes":"Aplica 3d4 de dano Elemental","nome":"Munição Elemental Maior","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":5,"volume":0.1,"detalhes":"Durante 1 hora, qualquer criatura atingida por essa munição exala um odor característico facilitando sua localização, garantindo bônus de +1d6 em testes para rastreá-la e penalidade de 1d8 em Furtividade.","nome":"Munição Aromática","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":7,"volume":0.1,"detalhes":"Aplica 1d4 de dano ácido persistente. -2m de movimento. DB+4","nome":"Munição Gosma Ácida Menor","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":42,"volume":0.1,"detalhes":"Aplica 2d4 de dano ácido persistente. -3m de movimento. DB+6","nome":"Munição Gosma Ácida Moderada","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":350,"volume":0.1,"detalhes":"Aplica 3d4 de dano ácido persistente. -5m de movimento. DB+8","nome":"Munição Gosma Ácida Maior","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":3250,"volume":0.1,"detalhes":"Aplica 4d4 de dano ácido persistente. -6m de movimento. DB+10","nome":"Munição Gosma Ácida Superior","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":15,"volume":0.1,"detalhes":"Aplica 1d4 de sangramento e 1 de fatiga","nome":"Munição Sanguinária Menor","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":80,"volume":0.1,"detalhes":"Aplica 1d6 de sangramento e 2 de fatiga","nome":"Munição Sanguinária Moderada","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":360,"volume":0.1,"detalhes":"Aplica 1d8 de sangramento e 3 de fatiga","nome":"Munição Sanguinária Maior","_grupo":"armas"}'::jsonb),
    ('municoes_alquimicas','{"preco":16,"volume":0.1,"detalhes":"Um cartucho repleto de supercola que explode no impacto reduzindo em 1d4 as ações do alvo. Atléticos DB+5 para soltar","nome":"Munição Cola Forte","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Smith & Wesson 1855 Volcanic","dano":"d6","alcance":"5m","recarga":"2 ações","tambor":8,"preco":15,"volume":1,"nome":"Volcanic usada","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Smith & Wesson 1855 Volcanic","dano":"d8","alcance":"5m","recarga":"2 ações","tambor":8,"preco":18,"volume":1,"nome":"Volcanic Padrão","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Borchardt C-93 (Semi-Automática)","dano":"d4","alcance":"5m","recarga":"1 ação","tambor":8,"preco":20,"volume":1,"nome":"C-93 Usada","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Borchardt C-93 (Semi-Automática)","dano":"d6","alcance":"5m","recarga":"1 ação","tambor":8,"preco":25,"volume":1,"nome":"C-93 Padrão","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Mouser C96","dano":"d4","alcance":"5m","recarga":"1 ação","tambor":10,"preco":15,"volume":1,"nome":"Mouser Padrão","_grupo":"armas"}'::jsonb),
    ('pistolas','{"modelo":"Mouser C96","dano":"d4","alcance":"5m","recarga":"1 ação","tambor":10,"preco":20,"volume":1,"nome":"Mouser Silenciada","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d4","alcance":"12m/8q","recarga":"3 ações","tambor":6,"preco":2,"volume":1,"nome":"Colt Usado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d6","alcance":"15m/10q","recarga":"3 ações","tambor":6,"preco":5,"volume":1,"nome":"Colt Padrão","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d8","alcance":"15m/10q","recarga":"3 ações","tambor":6,"preco":8,"volume":1,"nome":"Colt Aprimorado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d6","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":6,"volume":1,"nome":"Colt Tambor Rápido","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d6","alcance":"18m/12q","recarga":"3 ações","tambor":6,"preco":8,"volume":1,"nome":"Colt Cano Longo","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1873 Ação Única","dano":"d6","alcance":"15m/10q","recarga":"4 ações","tambor":8,"preco":10,"volume":1,"nome":"Colt Tambor maior","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1892 Ação Dupla (AD)","dano":"d6","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":22,"volume":1,"nome":"Colt (AD) Padrão","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1892 Ação Dupla (AD)","dano":"d6","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":25,"volume":1,"nome":"Colt (AD) Cano Longo","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1892 Ação Dupla (AD)","dano":"d8","alcance":"18m/12q","recarga":"2 ações","tambor":6,"preco":28,"volume":1,"nome":"Colt (AD) Aprimorado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1892 Ação Dupla (AD)","dano":"d6","alcance":"15m/10q","recarga":"3 ações","tambor":8,"preco":30,"volume":1,"nome":"Colt (AD) Tambor Maior","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d6","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":3,"volume":1,"nome":"Schofield Usado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d8","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":8,"volume":1,"nome":"Schofield Padrão","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d10","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":10,"volume":1,"nome":"Schofield Aprimorado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d8","alcance":"15m/10q","recarga":"1 ação","tambor":6,"preco":10,"volume":1,"nome":"Schofield Rápido","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d8","alcance":"18m/12q","recarga":"3 ações","tambor":6,"preco":12,"volume":1,"nome":"Schofield Cano Longo","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Smith & Wesson \"Schofield\"","dano":"d8","alcance":"15m/10q","recarga":"3 ações","tambor":8,"preco":15,"volume":1,"nome":"Schofield Tambor Maior","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"LeMat","dano":"d8/d12","alcance":"(15m/10q) ou (30m/20q)","recarga":"3/1 ações","tambor":"9/1 (escopeta)","preco":20,"volume":1,"nome":"LeMat Padrão","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1851 Marinha","dano":"d6","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":5,"volume":1,"nome":"Colt Marinha Usado","_grupo":"armas"}'::jsonb),
    ('revolveres','{"modelo":"Colt 1851 Marinha","dano":"d8","alcance":"15m/10q","recarga":"2 ações","tambor":6,"preco":8,"volume":1,"nome":"Colt Marinha Padrão","_grupo":"armas"}'::jsonb),
    ('rifles','{"dano":"d8","alcance":"90m/80q","recarga":"1 ação","tambor":1,"preco":12,"volume":2,"nome":"Springfield","_grupo":"armas"}'::jsonb),
    ('rifles','{"dano":"d6","alcance":"90m/80q","recarga":"1 ação","tambor":5,"preco":18,"volume":2,"nome":"Ferrolho","_grupo":"armas"}'::jsonb),
    ('rifles','{"dano":"d10","alcance":"90m/80q","recarga":"1 ação","tambor":1,"preco":22,"volume":2,"nome":"Remington","_grupo":"armas"}'::jsonb),
    ('rifles','{"dano":"d8","alcance":"90m/80q","recarga":"2 ações","tambor":5,"preco":25,"volume":2,"nome":"Carcano","_grupo":"armas"}'::jsonb),
    ('rifles','{"dano":"d12+4","alcance":"90m/80q","recarga":"1 ação","tambor":1,"preco":30,"volume":2,"nome":"Elefante","_grupo":"armas"}'::jsonb),
    ('equipamentos_avancados','{"preco":1.0,"volume":0.2,"detalhes":"Usado para medir a profundidade de poços, rios e lagos.","nome":"Medidor de Profundidade","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":1.0,"volume":0.3,"detalhes":"Uma lanterna a óleo feita com espelhos que produz um cone de luz de 10 metros.","nome":"Laterna Frontal","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":1.0,"volume":0.2,"detalhes":"Uma estojo de madeira que pode ser aberto no meio contendo cera dos dois lados. É usado para fazer cópias de chaves.","nome":"Estojo de cera","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":10.0,"volume":0.1,"detalhes":"Um compartimento secreto esconde uma pequena agulha que inocula qualquer tipo de veneno com um aperto de mão","nome":"Anel Envenenado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":2.0,"volume":0.3,"detalhes":"Uma pinça que se estende até uma distância de 1,5m e possui um mecanismo que possibilita que sua ponta abra e feche, simulando uma garra.","nome":"Pinça extensível","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":3.0,"volume":0.6,"detalhes":"Correntes de metal usadas para arrastar coisas pesadas pela estrada.","nome":"Cabo de Reboque","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":3.0,"volume":0.1,"detalhes":"Com um compartimento secreto que pode ser usado para esconder uma breve mensagem. Também pode ser usado em fichas de poker. A dificuldade para detectar esse compartimento é DB+10.","nome":"Moeda falsa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":3.0,"volume":2.0,"detalhes":"Uma arma parecida com um rifle de madeira que pode atirar um projétil de escalada até uma distãncia de 30m. pode ser usada até 5 vezes antes de quebrar. Não danifica o Projétil de Escalada.","nome":"Arma de escalada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":15.0,"volume":2.5,"detalhes":"Uma arma que pode atirar um projétil de escalada até uma distãncia de 30m. com um mecanismo de roldanas usada para puxar o usuário rapidamente. Pode ser usada até 3 vezes antes de quebrar. Não danifica o Projétil de Escalada.","nome":"Arma de escalada automática","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":0.3,"detalhes":"Um mecanismo que solta um projétil de escalada com finas mas resistentes cordas de aço lançadas a partir do pulso do usuário.","nome":"Escalador de Pulso","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":5.0,"volume":0.1,"detalhes":"Um pequeno bastão com uma lâmina de metal temperado com carvão eterno na ponta própria para cortar vidros. Acompanha uma ventosa de borracha. Leva cerca de 1m para cortar um buraco grande o bastante para uma mão.","nome":"Cortador de Vidro","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":5.0,"volume":0.5,"detalhes":"Uma longa e fina haste de metal resistente para pendurar bandeiras. Ela pode ser colocada na sela de um cavalo ou amarrada na mochila de um viajante.","nome":"Estandarte","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":5.0,"volume":0.1,"detalhes":"Uma pequena garrafa de metal e vidro com minerais e agentes purificadores. Os filtros podem ser trocados para tipos específicos de tratamentos. Venenos, doenças, toxinas entre outros. Cada filtro só pode ser usado uma vez.","nome":"Purificador de Água","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":10.0,"volume":0.2,"detalhes":"Praticamente indistinguíveis de uma algema normal (percepção DB+10)","nome":"Algemas Falsas","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":5.0,"volume":0.1,"detalhes":"Uma geringonça criada para produzir faíscas, tal qual uma pederneira, utilizando apenas uma mão.","nome":"Acendedor","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":5.0,"volume":0.1,"detalhes":"Um caderno ou livro envolto numa capa de couro ipermeável.","nome":"Caderno á prova d''água","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":10.0,"volume":0.3,"detalhes":"Uma tocha mecânica que utiliza a queima de carvão eterno para gerar pressão e mover engrenagens que produzem faíscas constantes iluminando o local como uma tocha comum.","nome":"Tocha Mecânica","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":10.0,"volume":0.3,"detalhes":"A cada 24 horas é preciso dar corda novamente. Esse processo leva 1 minuto","nome":"Relógio de Mesa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":0.1,"detalhes":"A cada 24 horas é preciso dar corda novamente. Esse processo leva 1 minuto","nome":"Relógio de Bolso","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":50.0,"volume":5.0,"detalhes":"A cada 48 horas é preciso dar corda novamente. Esse processo leva 1 minuto","nome":"Relógio de Pêndulo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":15.0,"volume":15.0,"detalhes":"Uma estante de livros que rotaciona ente os livros colocados nela ao acionar de uma alavanca","nome":"Estante de Livros Mecanizada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":15.0,"volume":0.3,"detalhes":"Mecanismo internos premitem ajustar o volume da voz do usuário para aumentar o volume.","nome":"Projetor de voz mecânico","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":15.0,"volume":2.0,"detalhes":"Um suporte com placas de metal extensível feitas com liga de Carvão Eterno podem ser montadas rapidamente (2 ações) dando cobertura média para uma pessoa","nome":"Cobertura Desdobrável Pequena","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":35.0,"volume":4.0,"detalhes":"Um suporte com placas de metal extensível feitas com liga de Carvão Eterno podem ser montadas rapidamente (3 ações) dando cobertura total para uma pessoa ou média para 3 pessoas","nome":"Cobertura Desdobrável Grande","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":16.0,"volume":1.5,"detalhes":"Um equipamento raro utilizado para lançar uma rede até 6m de distância. Leva 1 minuto para colocar a rede de forma correta dentro do equipamento.","nome":"Lança Rede","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":18.0,"volume":0.3,"detalhes":"Um dispositivo montado no cabo de uma faca que, através de molas e engranagens consegue expulsar  a lâmina de uma arma à uma distância de 6m","nome":"Lâmina Voadora","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":20.0,"volume":2.0,"detalhes":"Um dispositivo semelhante a uma arma de cano grosso que pode lançar uma dinamide até uma distância de 10m","nome":"Lançador de Dinamites","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":0.3,"detalhes":"Usado para aprender idiomas diferentes. Possuir um dicionário possibilita fazer testes de diplomacia em idiomas não dominados pelo personagem com uma penalidade de -2","nome":"Dicionário","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":125.0,"volume":0.3,"detalhes":"Esse dicionário contem frases e expressões que facilitam a comunicação. Usar esse dicionário em testes de diplomacia removem a penalidade do dicionário comum","nome":"Dicionário de expressões","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":30.0,"volume":1.0,"detalhes":"Com um teste de Sobrevivência é possível navegar por locais desconhecidos analizando os astro por 1 minuto. O Astrolábio padrão precisa estar apoiado em uma base fixa.","nome":"Astrolábio padrão","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":50.0,"volume":0.5,"detalhes":"Esse isntrumento possui um estabilizador interno que possibilita seu uso em movimento","nome":"Astrolábio de Marinheiro","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":6.0,"volume":0.2,"detalhes":"Cada diário possui um assunto específico. É possível consultá-los antes de realizar alguns testes de conhecimento para ganhar +1d6 de bônus","nome":"Diários Acadêmicos","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":30.0,"volume":1.0,"detalhes":"Uma coleção contendo vários diáriossobre assuntos diferentes.","nome":"Diários Acadêmicos Coleção","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":6.0,"volume":0.2,"detalhes":"Um apanhado de histórias (verdadeiras ou não) sobre o que acontece em Nova Jordana. Pode ser utilizado como um Diário Acadêmico sobre a história e fatos locais.","nome":"Crônicas do Oeste Sombrio","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":10.0,"volume":0.1,"detalhes":"Um mapa detalhado de um condado com informações sobre o bioma e relevos locais. +1d6 no teste de sobrevivência","nome":"Mapa Topográfico","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":50.0,"volume":0.5,"detalhes":"Livro ilustrado com um conjunto de mapas detalhado de uma região inteira.","nome":"Atlas Topográfico","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":0.2,"detalhes":"Um coldre para armas curtas que pode ser facilmente escondido em qualquer parte do corpo. +1d6 nos testes para esconder uma arma.","nome":"Coldre Camuflado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":0.2,"detalhes":"Uma bainha para lâminas curtas que pode ser facilmente escondida em qualquer parte do corpo. +1d6 nos testes para esconder uma lâmia curta.","nome":"Bainha Camuflada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":25.0,"volume":3.0,"detalhes":"Esse altear pode ser facilmente colocado numa carroça e montado emqualquer lugar, Geralmente dedicado à uma divindade específica, confere +1d6 de bônus para rituais ou testes de misticismo para conduzir uma cerimônia religiosa.","nome":"Altar Portátil","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":125.0,"volume":10.0,"detalhes":"Um dispositivo criado para resfirar o ar de umambiente a partir de cubos de gelo. O mecanismo usa o poder do carvão eterno para gerar uma leve brisa refescante que resfria o ambiente em minutos, tranformando ambientes quentes e abafados em agradáveis e frescos.","nome":"Máquina do vento Frio","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":150.0,"volume":20.0,"detalhes":"Um dispositivo que permite, através de um ritual, canalizar as vozes dos espíritos no ambiente. Renovar os componentes do ritual custa 50$.","nome":"Canalizador espiritual","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":1250.0,"volume":8.0,"detalhes":"Pode ser facilmente transportado em uma carroça e  instalado em qualquer lugar","nome":"Canalizador espiritual Portátil","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":1650.0,"volume":8.0,"detalhes":"Além  de sons é capaz de reproduzir uma imagem fraca e tremeluzente de um espírito que tenta se comunicar através do dispositivo","nome":"Canalizador espiritual Imagético","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":250.0,"volume":2.0,"detalhes":"Um dispositivo capaz de captar a vibração sonora do ambiente eatravés de uma fina agulha metálica transcrever essas vibraçoes para uma placa lisa de carvão eterno. Posteriormente as vibácões nessa placa podem ser repoduzidas e o som gravado pode ser ouvido novamente.","nome":"Replicador de Vibrações","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":600.0,"volume":25.0,"detalhes":"Usada para imprimir uma grande quantidade de um mesmo documentode forma rápida.","nome":"Impressora Tipográfica","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_avancados','{"preco":6000.0,"volume":8.0,"detalhes":"Uma mochila com um mecanismoalimentárdo por várias pedras de Carvão Eterno capaz de produzir vapor com força suficiente para erguer uma pessoa no ar. Controlar o vôo com esse dispositivo demanda um teste de Atléticos DB+10","nome":"Mochila de vôo a vapor","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.2,"detalhes":"Caixa com 5","nome":"Velas comuns","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.2,"detalhes":"10 peças","nome":"Caixa de giz","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":2.0,"detalhes":"2 quilos de argila","nome":"Argila","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"5¢","volume":0.1,"detalhes":"Feito de papel e madeira. Indica a direção do vento","nome":"Cata-Vento","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.2,"detalhes":"Caixa com 5","nome":"Agarras de escalada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"5¢","volume":0.3,"detalhes":"Vara de madeira com 3 metros","nome":"Vara longa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.2,"detalhes":"Par de tochas","nome":"Tocha","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.5,"nome":"Saco de Dormir","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"2¢","volume":0.1,"nome":"Sabão","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"3¢","volume":0.1,"nome":"Bola de couro","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"90¢","volume":1.0,"detalhes":"3 Metros","nome":"Escada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"4¢","volume":0.1,"nome":"Pipa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"5¢","volume":0.1,"nome":"Ioiô","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"5¢","volume":0.1,"nome":"Pederneira","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"5¢","volume":0.1,"nome":"Cantil","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"8¢","volume":0.1,"nome":"Apito","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"60¢","volume":0.3,"detalhes":"Ar suficiennte para 1 minuto","nome":"Balão de Mergulho","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"30¢","volume":0.0,"capacidade_volumes":15,"nome":"Mochila","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.1,"detalhes":"Instruções para manufatura de um item comum","nome":"Manual de engenharia","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":0.1,"detalhes":"Instruções para manufatura de um item avançado ou armas de fogo","nome":"Manual de engenharia Avançado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.1,"nome":"Boneca","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"detalhes":"Possui um compartimento interno capaz de guardar um item pequeno","nome":"Boneca Surpresa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":10.0,"volume":0.1,"detalhes":"Uma boneca surpresa muito bem feita. Itens escondidos dentro dela são mais difíceis de ser encontrados","nome":"Boneca Requintada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.2,"detalhes":"10 doses de óleo","nome":"Lata de óleo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.1,"detalhes":"Corda vendida separadamente","nome":"Gancho de escalada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"10¢","volume":0.2,"nome":"Martelo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.1,"detalhes":"Qualquer tipo de material pulverizado","nome":"Saco de pó","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.1,"detalhes":"Feito de madeira","nome":"Simbolo Religioso","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":1.0,"detalhes":"Um cofre com tranca simples (DB)","nome":"Cofre simples","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":15.0,"volume":1.5,"detalhes":"Cofre com uma boa tranca (DB+3)","nome":"Cofre bom","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":100.0,"volume":3.0,"detalhes":"Cofre com tranca complexa (DB+6)","nome":"Cofre Superior","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":200.0,"volume":6.0,"detalhes":"Cofre grande e seguro com excelente tranca e armadilha (DB+12)","nome":"Caixa Forte","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":0.3,"detalhes":"Saco com 200","nome":"Bolas de Gude","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.1,"detalhes":"Pacote com 10","nome":"Alvos de papel","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.2,"detalhes":"Uma caixa engenhosa com um segredo para montar (DB)","nome":"Caixa Enigma","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":0.3,"detalhes":"Uma caixa engenhosa ainda mais complexa (DB+3)","nome":"Caixa Enigma Complexa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":10.0,"volume":0.4,"detalhes":"Uma caixa engenhosa com um compartimento secreto (DB+6)","nome":"Caixa Enigma Secreta","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.3,"detalhes":"Para sustentar uma câmera ou a mira de um rifle","nome":"Tripé","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"20¢","volume":0.1,"detalhes":"Espaço para carregar um punhado de qualquer coisa","nome":"Estojo à prova dágua","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"30¢","volume":0.2,"detalhes":"Estrelas de ferro usadas para furar os pés. Acrobacia DB (1d4 de sangramento por turno)","nome":"Estrepes","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"30¢","volume":0.2,"detalhes":"Feitas de madeira. DB","nome":"Algemas básicas","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":3.0,"volume":0.2,"detalhes":"Algemas feitas de Ferro. DB+3","nome":"Algemas Simples","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":0.3,"detalhes":"Algemas reforçadas de ferro . DB+6","nome":"Algemas Padrão","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":250.0,"volume":0.4,"detalhes":"Algemas de ferro seguras quase impossível de abrir sem chave. DB+12","nome":"Algemas Seguras","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":5000.0,"volume":0.5,"detalhes":"Algemas feitas com ferro e pó de carvão. Indestrutíveis e só abrem com chave. Tentar removê-las de outra forma causa 1 de dano no 6B","nome":"Algemas Estranhas","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"40¢","volume":0.3,"detalhes":"Ferramentas para trabalhos comuns (carpintaria, trabalhos no campo etc)","nome":"Ferramentas de ofício","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.3,"nome":"Pé de cabra","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":0.4,"detalhes":"1d6 para testes de arrombamento forçado","nome":"Pé de cabra aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.1,"detalhes":"Geralmente usada para esconder mensagens no fundo de uma canenca.","nome":"Caneca de fundo falso","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢ - 5$","volume":0.1,"detalhes":"Existem uma enorme variedade de cartas e outros tipos de jogos (inclusive com efeitos mágicos)","nome":"Baralhos e outros jogos","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.2,"detalhes":"Usado por místicos para guardar componentes ritualísticos","nome":"Estojo de componente mágicos","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.4,"detalhes":"15 metros de corda","nome":"Corda","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.1,"detalhes":"Régua comum de madeira medindo 50cm","nome":"Régua","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.1,"detalhes":"Um baralho modificado para fazer truques de mágica","nome":"Baralho do ilusionista","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.2,"detalhes":"Miniatura de uma carroça, não acompaha cavalos","nome":"Carroça de Brinquedo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.1,"detalhes":"Usada para fazer waffles em uma fogueira","nome":"Forma de Waffle","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":3.0,"detalhes":"Feito de madeira","nome":"Carrinho de Mão","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"60¢","volume":2.0,"nome":"Baú","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"70¢","volume":0.2,"detalhes":"Cada dose de óleo mantém acesa por 2 horas","nome":"Lanterna a óleo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"80¢","volume":0.5,"detalhes":"Tamanho máximo de um violão","nome":"Instrumento Musical básico","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"80¢","volume":1.0,"detalhes":"Tenda de acampamento para uma pessoa","nome":"Tenda Pequena","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":2.0,"detalhes":"Tenda de acampamento para duas pessoas","nome":"Tenda Média","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":5.0,"volume":4.0,"detalhes":"Tenda de acampamento para quatro pessoas","nome":"Tenda Grande","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":40.0,"volume":8.0,"detalhes":"Tenda de acampamento para seis pessoas","nome":"Tenda Pavilhão","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"detalhes":"Instrumento usado para escutar melhor através de portas e paredes finas","nome":"Orelhudo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"detalhes":"1d6 em testes de sobrevivência para encontrar caminho","nome":"Bússula","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":0.2,"detalhes":"Possui uma lente de aumento que possibilita melhor visualização. +1d8 em testes de Sobrevivência para encontrar caminho","nome":"Bússula aprimorada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.2,"detalhes":"Preco padrão para qualquer utensílio","nome":"Utensílios de cozinha","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"nome":"Sangue Falso","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"detalhes":"Instruções para manufatura de um item alquímico até 30$","nome":"Formula Química","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":30.0,"volume":0.1,"detalhes":"Instruções para manufatura de um item alquímico entre 30$ e 100$","nome":"Formula Química Avançada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":50.0,"volume":0.1,"detalhes":"Instruções para manufatura de um item alquímico acima até 100$","nome":"Formula Química Rara","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.2,"detalhes":"50x30cm","nome":"Espelho","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.3,"detalhes":"Usada para capturar criaturas com armadilhas ou pesca","nome":"Rede","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.1,"detalhes":"1d6 no teste para acumular energias místicas","nome":"Textos Místicos","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.2,"detalhes":"Uma bandoleira com espaços para colocar os cartunhos de munição. Reduz o tempo de recarga completa de qualquer arma de fogo em 1 ação (mínimo 1)","nome":"Bandoleira de Atirador","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":1.0,"volume":0.2,"detalhes":"Usado apra anotar rituais mágicos. (comporta até 100 rituais)","nome":"Livro de Feitiços","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":0.1,"detalhes":"Uma lanterna bioluminescente contendo uma ou algumas águas-vivas tão luminosas quanto uma vela. Pode vir em várias cores.","nome":"Lanterna de água-viva","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":40.0,"detalhes":"Instrumento musical tão grande quanto um piano, não sendo possível andar com ele.","nome":"Instrumento Musical fixo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":2.0,"volume":0.1,"detalhes":"Simbolo religioso feito em prata. Pode conceder proteção extra contra criaturas da noite.","nome":"Simbolo Religioso em Prata","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":3.0,"volume":0.6,"detalhes":"Uma escada de 3 metros que pode ser dobrada em 3 partes para facilitar o transporte","nome":"Escada Dobrável","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":3.0,"volume":0.1,"nome":"Ampulheta","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":4.0,"volume":0.5,"detalhes":"3 metros de correntes","nome":"Correntes","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":0.2,"detalhes":"Enxerga 8 vezes mais longe","nome":"Binóculo","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":80.0,"volume":0.3,"detalhes":"Adiciona +1d6 nos testes de percepção","nome":"Binóculo Aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":5.0,"volume":0.1,"detalhes":"Um dado com um peso diferente em um dos lados feito para dar o resultado desjado mais vezes. +1d6 de bônus em testes para jogos.","nome":"Dado Viciado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":25.0,"volume":0.3,"detalhes":"Uma luneta angulada feita com tubos de metal e espelhos. Usada para olhar o entorno sem abandonar uma cobertura","nome":"Periscópio","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":20.0,"volume":2.0,"detalhes":"Aritete feito de madeira e ferro usado para arrombar portase fechaduras. +1d6  para testes de arrombamento forçado","nome":"Aríete Portátil","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":600.0,"volume":2.5,"detalhes":"O Ferro fundido com Carvão eterno garante +1d12 no teste de arrombamento forçado","nome":"Aríete Portátil Reforçado","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":40.0,"volume":0.1,"detalhes":"Uma lente de aumento que garante +1d6 em testes para analisar pequenos detalhes em documentos ou objetos.","nome":"Lupa","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":7.0,"volume":0.2,"detalhes":"Permite que um personagem utilize ações para mirar com uma arma de fogo longa adicionando 1d4 ao seu ataque","nome":"Luneta","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":80.0,"volume":0.3,"detalhes":"Uma Luneta que pode ser acoplada a uma arma de fogo longa. Adiciona um dado extra (d6) ao ataque quando o presonagem usa a ação de mira. para cada ação extra mirando o dado sobe uma categoria (até o máximo de d12)","nome":"Luneta Aprimorada","_grupo":"equipamentos"}'::jsonb),
    ('equipamentos_comuns','{"preco":"50¢","volume":0.3,"detalhes":"Raçãode viagem para uma semana","nome":"Ração","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":"30¢","detalhes":"Kit para realizar a higiene corporal diária. Dura 1 semana. 10¢ para reposição","nome":"Kit de Higiene","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":2.0,"detalhes":"Acessórios para disfarce (peruca, pelos faciais, maquiagem etc)","nome":"Kit de Disfarce","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":40.0,"detalhes":"Garante +1d6 de bônus em testes relevantes","nome":"Kit de Disfarce Aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":"50¢","detalhes":"Ferramentas necessárias para limpar qualquer arma de Fogo.","nome":"Kit de Limpeza de Armas de Fogo","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":"50¢","detalhes":"Caneta, tinta extra, caderno para anotações","nome":"Kit de escrivão","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":1.0,"detalhes":"15m de corda, polias, martelo, gancho de escalada, agarras e grampos.","nome":"Kit de escalada","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":40.0,"detalhes":"Ferramentas excepcionais para escalada que garantem um adicional de +1d6 nos testes","nome":"Kit de Escalada aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":1.5,"detalhes":"Vara, anzol, iscas artificiais e uma rede pequena","nome":"Kit de Pescaria","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":20.0,"detalhes":"Bônus de +1d6 para testes de pescaria","nome":"Kit de Pescaria Profissional","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":1.0,"detalhes":"Pincéis, tintas, e pequenas telas. 10¢ para repor as tintas","nome":"Kit de Pintura","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":1.5,"detalhes":"Mochila, saco de dormir, 05 pedaços de giz, pederneira, 10m de corda, sabão e cantil","nome":"Kit de Aventureiro","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":2.0,"detalhes":"Um kit usado para fazer reparos em armas ou outros objetos quebrados.","nome":"Kit de Reparos","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":25.0,"detalhes":"Um kit usado para fazer reparos em armas ou outros objetos quebrados. As ferramentas e materiais desse kit são de excelente qualidade e conferem +1d6 de bônus nos testes.","nome":"Kit de Reparos Aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":3.0,"detalhes":"Uma maleta que pode virar uma mesa com diversas ferramentas para produção de tônicos e outras substâncias químicas","nome":"Kit alquímico portátil","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":3.0,"detalhes":"Este kit permite usar engenharia para abrir fechaduras e desarmar algumas armadilhas. Não possuir esse kit aumenta a dificuldade do teste","nome":"Kit do Ladrão","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":50.0,"detalhes":"Garante +1d6 nos testes para destrancar fechaduras e desarmar armadilhas","nome":"Kit de Ladrão Aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":80.0,"detalhes":"Funciona como um kit Aprimorado mas é menor, mais resistente e mais fácil de ser escondido. +1d6 para testes de furtividade para tentar escondê-lo","nome":"Kit de Ladrão Oculto","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":4.0,"detalhes":"Usado para criar os mais variados tipos de itens, esculturas, entalhes, e até jóias. É necessário identificar que tipo de kit o personagem posui","nome":"Kit de Artesão","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":50.0,"detalhes":"Com ferramentas melhoradas o kit concede +1d6 de bônus nos testes.","nome":"Kit de Artesão Aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":4.0,"detalhes":"Conjunto e equipamentos usados para montarias  incluindo sela, rédeas, cabresto, estribos, e outros acessórios utilizados para o manejo e controle do animal montado","nome":"Kit de Equitação","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":5.0,"detalhes":"Contém ferramentas e material para realizar ações de primeiros socorros, tratar venenos e feridas.","nome":"Kit médico","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":50.0,"detalhes":"As ferramentas e materiais de qualidade excepcional garantem +1d6 nos testes.","nome":"Kit médico aprimorado","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":5.0,"detalhes":"Ferramentas e materiais utilizados no preparo de armadilhas para pequenas presas","nome":"Kit de armadilheiro","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":55.0,"detalhes":"Ferramentas e materiais utilizados no preparo de armadilhas para grandes presas ou animais específicos. além do kit comum também possui uma variedade de iscas olfativas complexas","nome":"Kit de armadilheiro especialista","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":50.0,"detalhes":"Inclui Saco de dormir, kit de escalada, bússula, faca pequena, kit de reparos, pá de cabo curto, serra corta gelo, skis e bastôes, roupas de inverno, sapatos de neve, binóculo, óculos de neve e 20 gravetos","nome":"Kit do Montanhês","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":1.0,"detalhes":"Usando esse kit é possível rapidamente fazer cópias de texturas em relevo. o Kit contem uma folha finha de papel, carvão e pó de carvão e um estojo à prova dágua","nome":"Kit de impressao Texturizada","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":30.0,"detalhes":"Kit com ferramentas para garimpo e mineração em rios. Contém pá, peneira, picareta, lanterna a óleo, bateia, ferramentas de reparo e uma tenda pequena","nome":"Kit de Garimpeiro","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":25.0,"detalhes":"Bolsa de couro, frascos vazios, pinças, pequenos panos de linho, réguas e medidores, giz, caderno para anotações. A qualidade dos equipamentos é excepcional adicionando +1d6 nos testes de investigação","nome":"Kit de Detetive","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":30.0,"detalhes":"Encontrado apenas em grandes metrópolis, com esse kit é possível coletar e analizar as impressões digitais de um ambiente.","nome":"Kit de Impressão Digital","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":30.0,"detalhes":"Contém todos os equipamentos de um kit de escalada com adição de ferramentes específicas para uma descida rápida e segura. Usar um kit de Rapel dobra a velocidade de descida normal.","nome":"Kit de Rapel","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":42.0,"detalhes":"Contém um kit de escrivão, uma bússula, um astrolábio, uma égua e um mapa topográfico","nome":"Kit de Cartógrafo","_grupo":"equipamentos"}'::jsonb),
    ('kits','{"preco":50.0,"detalhes":"Uma caixa com diversos materiais para identificar criaturas  mitológicas. Usar esse equipamento para identificar rastros de criaturas concede +1d6 de bônus.","nome":"Kit de Caçador de Mitos","_grupo":"equipamentos"}'::jsonb),
    ('componentes_quimicos','{"preco":"10¢","volume":0.1,"detalhes":"Comumente adquirido em bebidas e destilados em geral","nome":"Álcool","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":"10¢","volume":0.1,"detalhes":"Uma quantidade suficiente para produzir uma única bala.","nome":"Pólvora (cartucho)","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":5.0,"volume":0.3,"detalhes":"Quantidade de pólvora suficiente para 50 balas","nome":"Pólvora (estojo)","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":50.0,"volume":3.0,"detalhes":"Quantidade de pólvora sufiiciente para 500 balas","nome":"Pólvora (Barril)","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":"20¢","volume":0.1,"detalhes":"10 unidades","nome":"Caixa de fósforo","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":3.0,"volume":0.1,"detalhes":"Usado para repelir um tipo de animal específico. DB+3 para resistir","nome":"Repelente animal fraco","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":15.0,"volume":0.1,"detalhes":"Usado para um tipo de animal específico. DB+5 para resistir","nome":"Repelente animal","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":75.0,"volume":0.2,"detalhes":"Usado para repelir dois tipos de animais específicos. DB+8 para resistir","nome":"Repelente animal moderado","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":350.0,"volume":0.2,"detalhes":"Usado para repelir até três tipos de animais específicos. DB+11 para resistir","nome":"Repelente animal forte","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":1600.0,"volume":0.3,"detalhes":"Usado para repelir animais lendarios ou do submundo. DB+15 para resistir","nome":"Repelente animal potente","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":"1$ / 10g","volume":0.1,"detalhes":"Para cada 5$ do valor original do item é usado até 100g de carvão eterno para fabricar um item aprimorado.","nome":"Carvão Eterno","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":7.0,"volume":0.1,"detalhes":"Uma pimenta forte pulverizada que pode ser usada a culinária. É possível jogar um punhado desse pó no rosto de uma criatura. Atléticos BD+4 para não ser acometido por uma tosse incontrolável e ficar Desprevinido por 1 round.","nome":"Pimenta Negra","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":20.0,"volume":0.1,"detalhes":"Um óleo extraído do Carvão Eterno capaz de dobrar a duração de qualquer tônico, veneno ou mutagêncio.","nome":"Óleo Eterno","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":11.0,"volume":0.1,"detalhes":"Um mix de ervas usadas para tratar veneno. Ao usar elas em testes de Medicina para tratar venenos concede bônus de 1d6. As ervas revigorantes permitem que o personagem role novamente o 6B.","nome":"Ervas de Purificação","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":12.0,"volume":0.1,"detalhes":"Usado para aumentar o valor de artesanato com metais. Qualquer item feito ou aprimorado com esses sais pode ser vendido por até 1d10 dólares a mais que o normal.","nome":"Sais de Obra Prima","_grupo":"itens"}'::jsonb),
    ('componentes_quimicos','{"preco":14.0,"volume":0.1,"detalhes":"Jogar esses sais na comida não altera o sabor mas evita que elas envelheçam, preservando a integridade e temperatura de qualquer porção de comida por até 1 semana.","nome":"Sais Conservantes","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":"40¢","volume":0.1,"descricao":"Acelerador de Pó Eterno. Um estimulante feito de pó de carvão e ervas trituradas","duracao_maxima":"8 horas","resistencia":"DB + 4","estagio_1":"10m: uma ação extra","estagio_2":"1d4 horas: Abalado","estagio_3":"x","estagio_4":"x","nome":"APE","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":"50¢","volume":0.1,"descricao":"O café mais forte de Nova Jordana. Capaz de deixar dormente algumas partes do corpo","duracao_maxima":"8 horas","resistencia":"DB + 4","estagio_1":"10m: +1d4 de proteção na defesa","estagio_2":"1d4 horas: Abalado","estagio_3":"1d4 pontos de fatiga","estagio_4":"x","nome":"Café Veterano","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":1.0,"volume":0.1,"descricao":"Um conjunto de ervas secas para mascar.","duracao_maxima":"7 horas","resistencia":"DB + 2","estagio_1":"1h: +1d6 para testes contra efeitos mentais","estagio_2":"1h: 1d4 de fatiga","estagio_3":"1h: Abalado","estagio_4":"1d4 horas: Enjoado","nome":"Ervas de Euforia","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":1.5,"volume":0.1,"descricao":"Uma pasta feita com couro de peixe, destilados fortes e ervas finas","duracao_maxima":"4 horas","resistencia":"DB + 2","estagio_1":"1h: Desorientado e +1d4 em diplomacia","estagio_2":"1h: Enjoado e -5 de defesa","estagio_3":"30m: Ofuscado e nauseado","estagio_4":"x","nome":"Pasta de Peixe","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":2.0,"volume":0.1,"descricao":"Uma pasta recrativa feita com um mix de ervas que causa alucinação","duracao_maxima":"6 horas","resistencia":"DB + 2","estagio_1":"1m: Desorientado; +2d4 contra efeitos de medo","estagio_2":"1m: +1d4 no 6B; desorientado; enjoado","estagio_3":"1h: confuso; desorientado","estagio_4":"x","nome":"Pasta de Ervas Alucinógenas","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":3.0,"volume":0.1,"descricao":"Uma toxina feita com arsênio e outras substâncias","duracao_maxima":"5 Minutos","resistencia":"DB+5 (não remove enjoado)","estagio_1":"1m: 1d4 Veneno e Enjoado","estagio_2":"1m: 1d6 Veneno e Enjoado","estagio_3":"1m: 2d6 Veneno e Enjoado","estagio_4":"x","nome":"Arsênio","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":3.0,"volume":0.1,"descricao":"Estumulante desenvolvido em comunidades pobres de Fon Labou. O abuso dessa substância causa alucinações","duracao_maxima":"4 horas","resistencia":"DB+3","estagio_1":"10m: +1d4 em Intimidação e Atléticos","estagio_2":"1h: +1d4 em Atléticos e Intimidação -2 em Percepção","estagio_3":"2h: -4 em Percepção","estagio_4":"50m: Confusão. Após o efeito passar o usuário fica inconsciente por 1d8 horas","nome":"Coragem","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":3.0,"volume":0.1,"descricao":"Um mix de ervas capaz de aumentar as capacidades olfativas do usuário","duracao_maxima":"8 horas","resistencia":"DB+1","estagio_1":"1h: É capaz de usar o olfato para dar +1d6 de bônus para testes de sobrevivência quando seguindo um rastro","estagio_2":"6h: Enjoado","estagio_3":"x","estagio_4":"x","nome":"Nariga","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":3.0,"volume":0.1,"descricao":"Coletado de algumas espécies de sapos esse veneno causa uma fraquena nos membros e urticária","duracao_maxima":"6 turnos","resistencia":"DB+4","estagio_1":"1 turno: veneno 1d4","estagio_2":"1 turno: veneno1d6 e Nauseado","estagio_3":"x","estagio_4":"x","nome":"Veneno Anfíbio","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":4.0,"volume":0.1,"descricao":"Destilado de videiras ribeirinhas que produz um xarope vermelho vivo que mancha nos lábios e os dentes.","duracao_maxima":"3 horas","resistencia":"DB+4","estagio_1":"10m: Fatigado 1; +1d6 em testes de ataque, acrobacia e atletismo","estagio_2":"1h: Pasmo","estagio_3":"x","estagio_4":"x","nome":"Seiva de Sangue","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":4.0,"volume":0.1,"descricao":"Veneno extraido de vermes do submundo que causa uma severa rigidez muscular","duracao_maxima":"6 turnos","resistencia":"DB+5","estagio_1":"1 turno: veneno 1d6","estagio_2":"1 turno: veneno 1d8 e desprevinido","estagio_3":"1 turno: veneno 1d2 desorientado e desprevinido","estagio_4":"x","nome":"Veveno do Submundo","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":5.0,"volume":0.1,"descricao":"Uma toxina amplamente conhecida retirada de uma planta muito similar ao tomateiro.","duracao_maxima":"30 minutos","resistencia":"DB+5","estagio_1":"10m: Desorientado","estagio_2":"10m: 1d6 veneno e Enjoado","estagio_3":"1m: 1d6 Veneno; Confuso e Enjoado","estagio_4":"x","nome":"Beladona","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":5.0,"volume":0.1,"descricao":"Um veneno produzido por fungos subterrâneos encontrados nas minas de carvão","duracao_maxima":"6 turnos","resistencia":"DB+4","estagio_1":"2 turno: 1d6 veneno e Abalado","estagio_2":"1 turno: 1d6 veneno Abalado e Pasmo","estagio_3":"x","estagio_4":"x","nome":"Veneno Mancha Negra","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":5.0,"volume":0.1,"descricao":"Muito semelhante ás Ervas de Euforia mas com um mix de toxinas fortes. Conhecimento Biológico DB+3 pra identificar","duracao_maxima":"30 minutos","resistencia":"DB+5","estagio_1":"10m: Desorientado","estagio_2":"10m: 1d6 veneno e enjoado","estagio_3":"1m: 1d6 veneno, confuso e enjoado","estagio_4":"x","nome":"Falsa Euforia","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":6.0,"volume":0.1,"descricao":"Extraído de répteis peçonhentos e potencializado com Carvão Eterno","duracao_maxima":"3 turnos","resistencia":"DB+5","estagio_1":"1 turno: 1d8 veneno","estagio_2":"1 turno: 1d10 veneno","estagio_3":"1 turno: 2d6 veneno","estagio_4":"x","nome":"Víbora Negra","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":6.0,"volume":0.1,"descricao":"Comummente usada em armadilhas contra invasores e ladrões em geral. Reduz a força do alvo fazendo ele ficar cada vez mais lento.","duracao_maxima":"1 hora","resistencia":"DB+5","estagio_1":"1 minuto: -3 metros de movimento","estagio_2":"10 minutos: Iniciativa -5; -3 metros de movimento","estagio_3":"10 minutos: Iniciativa -10; -3 metros de movimento; Desprevinido","estagio_4":"x","nome":"Letargia Afanadora","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":6.0,"volume":0.1,"descricao":"Uma solução que pode ser misturado a qualquer comida ou bebida sem alterar o sabor ou aparênncia.","duracao_maxima":"30 minutos","resistencia":"DB+5","estagio_1":"10m: Desorientado","estagio_2":"1m: Desorientado e Confuso","estagio_3":"x","estagio_4":"x","nome":"Lágrimas de Sapo","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":7.0,"volume":0.1,"descricao":"Uma mistura de pólvora, pó de Carvão Eterno, Sais naturais e pimenta. pode ser mascado ou aceso e inalado.","duracao_maxima":"4 horas","resistencia":"DB+4","estagio_1":"1h: Reduz os efeitos de climas quentes e concede bônus de 1d6 para testes de resistência contra efeitos de fogo.","estagio_2":"1h: Reduz os efeitos de climas quentes; Desorientado","estagio_3":"1h: 1d4 de fatiga: Desorientado","estagio_4":"x","nome":"Brasa","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":7.0,"volume":0.1,"descricao":"Esse veneno causa letargia diminuindo aos poucos o movimento do alvo","duracao_maxima":"4 horas","resistencia":"DB+5","estagio_1":"1 turno: -1 ação","estagio_2":"1m: -1d4 ações","estagio_3":"1d4 horas: inconsciente (não é possível acordar)","estagio_4":"x","nome":"Veneno Letargia","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":7.0,"volume":0.1,"descricao":"Uma núvem produzida por pólens de diversas plantas alucinógenas","duracao_maxima":"2 turnos","resistencia":"DB+4","estagio_1":"1 turno: Pasmo","estagio_2":"1 turno: Pasmo e Desprevinido","estagio_3":"x","estagio_4":"x","nome":"Nuvem Amarela","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":7.0,"volume":0.1,"descricao":"Os Corsários da Lama usam esse veneno para despertar poderes divinos, mas em outros povos é um alucinógeno potente","duracao_maxima":"30 minutos","resistencia":"DB+4","estagio_1":"10m: Desorientado","estagio_2":"10m: Desorientado e Abalado","estagio_3":"1m: Abalado e Confuso","estagio_4":"x","nome":"Veneno da Libélula Azul","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":10.0,"volume":0.1,"descricao":"Um óleo extraído de fungos letais e destilado para purificar as toxinas.","duracao_maxima":"4 turnos","resistencia":"DB+5","estagio_1":"1 turno: 1d10 veneno","estagio_2":"1 turno: 1d12 veneno","estagio_3":"1 turno: 2d10 veneno","estagio_4":"x","nome":"Óleo Fungico Letal","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":10.0,"volume":0.1,"descricao":"Gotas incolores que podem ser colocadas direto na boca ou misturado na comida.","duracao_maxima":"1 hora","resistencia":"DB+5","estagio_1":"10 minutos: Pasmo","estagio_2":"20 minutos: Pasmo e Desorientado","estagio_3":"30 minutos: Confuso","estagio_4":"x","nome":"Mata Mente","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":10.0,"volume":0.1,"descricao":"Raizes colhidas de cemitérios antigos tem a capacidade de confundir a mente","duracao_maxima":"4 turnos","resistencia":"DB+5","estagio_1":"1 turno 1d4 dano mental no SB","estagio_2":"1 turno 1d4 dano mental no SB","estagio_3":"1 turno 1d4 dano mental no SB","estagio_4":"x","nome":"Raiz Sepulcral","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":10.0,"volume":0.1,"descricao":"Um composto extraído de substâncias alucinógenas dos venenos de certos aracnídeos","duracao_maxima":"4 horas","resistencia":"DB+5","estagio_1":"10 minutos: Assustado","estagio_2":"1 hora: -2 ações","estagio_3":"1 hora: Dormindo (incapaz de ser acordado)","estagio_4":"x","nome":"Veneno Arrepio","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":12.0,"volume":0.1,"descricao":"Extraído cuidadosamente de fungos encontrados em minas de Carvão Eterno.","duracao_maxima":"6 turnos","resistencia":"DB+4","estagio_1":"1 turno: 1d6 veneno 1 de fatiga","estagio_2":"1 turno: 1d6 veneno, 1d4 fatiga","estagio_3":"1 turno: 2d6 veneno, 2d4 fatiga","estagio_4":"x","nome":"Veneno Violeta","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":13.0,"volume":0.1,"descricao":"Um chá de frutas cítricas e ervas raras capaz de induzir sono.","duracao_maxima":"30 minutos","resistencia":"DB+7","estagio_1":"1 minuto: Pasmo","estagio_2":"10 minutos: Inconsciente e não pode ser despertado","estagio_3":"x","estagio_4":"x","nome":"Sonhador","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":14.0,"volume":0.1,"descricao":"Assemelha-se a uma apetitosa barra de chocolate, mas contém toxinas fortes","duracao_maxima":"1 hora","resistencia":"DB+6","estagio_1":"1 hora: Enjoado","estagio_2":"10 minutos: -3 em Atléticos, Enjoado","estagio_3":"10 minutos: 1d4 fatiga, Nauseado","estagio_4":"x","nome":"Sabotagem","_grupo":"itens"}'::jsonb),
    ('drogas_e_venenos','{"preco":15.0,"volume":0.1,"descricao":"Veneno injetável que causa lentidão e enfraquecimento.","duracao_maxima":"6 turnos","resistencia":"DB+6","estagio_1":"1 turno: 1d10 de veneo 1 de fatiga","estagio_2":"1 turno: 2d6 veneno, 2 de fatiga","estagio_3":"1 turno: 2d6 veneno, 2d4 de fatiga","estagio_4":"x","nome":"Perna Bamba","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":1.0,"volume":0.1,"detalhes":"Um pó feito com carvão eterno e pequenas pedras. Ele pode ser espalhado no chão e quando alguém pisa solta um pequeno estalo.","nome":"Pó de Alerta","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":2.0,"volume":0.1,"detalhes":"Usado para deixar uma parte do corpo dormente, aliviando por 1h sintomas de dor causado por ferimentos.","nome":"Óleo de cobra","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":2.0,"volume":0.1,"detalhes":"Bônus de +1d4 para resistir ao vício de alguma droga","nome":"Supressor de vício Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":30.0,"volume":0.1,"detalhes":"Bônus de +1d6 para resistir ao vício de alguma droga","nome":"Supressor de vício Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":140.0,"volume":0.1,"detalhes":"Bônus de +1d8 para resistir ao vício de alguma droga","nome":"Supressor de vício Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":500.0,"volume":0.1,"detalhes":"Bônus de +1d10 para resistir ao vício de alguma droga","nome":"Supressor de Vício Supremo","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":3.0,"volume":0.1,"detalhes":"Cada paviu alongado adiciona 1d6 turnos em a uma dinamite. É possível juntar dois ou mais alongadores","nome":"Paviu alongado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":3.0,"volume":0.1,"detalhes":"Protege contra toxinas por 6 horas. +1d4 de bônus para resistir à venenos","nome":"Antídoto Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":35.0,"volume":0.1,"detalhes":"Protege contra toxinas por 8 horas. +1d6 de bônus para resistir à venenos","nome":"Antídoto Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":160.0,"volume":0.1,"detalhes":"Protege contra toxinas por 10 horas. +1d8 de bônus para resistir à venenos","nome":"Antídoto Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":675.0,"volume":0.1,"detalhes":"Protege contra toxinas por 12 horas. +1d10 de bônus para resistir à venenos","nome":"Antídoto Supremo","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":3.0,"volume":0.1,"detalhes":"Protege contra doenças por 6 horas. +1d4 de bônus para testes de resistência","nome":"Imunizante Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":35.0,"volume":0.1,"detalhes":"Protege contra doenças por 8 horas. +1d6 de bônus para testes de resistência","nome":"Imunizante Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":160.0,"volume":0.1,"detalhes":"Protege contra doenças por 10 horas. +1d8 de bônus para testes de resistência","nome":"Imunizante Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":675.0,"volume":0.1,"detalhes":"Protege contra doenças por 12 horas. +1d10 de bônus para testes de resistência","nome":"Imunizante Supremo","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":3.0,"volume":0.1,"detalhes":"Ao se romper espalha rapidamente uma cortina de fumaça num raio de 1,5m","nome":"Frasco Fumaça","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":53.0,"volume":0.1,"detalhes":"Uma mistura com fumaça de carvão eterno se espalha numa raio de 6m. DB+5 para não causar cegueira por 1d4 turnos","nome":"Frasco Fumaça Eterna","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":3.0,"volume":0.2,"detalhes":"Um bastão feito de uma liga de metal e carvão eterno de 30 cm e banhado de ouro. Quando o usuário bate em algo com o bastão ele brilha como uma tocha durante 6h.","nome":"Tocha Douro","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":6.0,"volume":0.2,"detalhes":"Ao acionar a máscara o usuário ganha um leve olfato podendo distinguir odores. +1d6 para testes de percepção olfativa. Duração: 10 minutos","nome":"Máscara do Cão do Farejador Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":40.0,"volume":0.2,"detalhes":"Ao acionar a máscara o usuário ganha um leve olfato podendo distinguir odores. +1d8 para testes de percepção olfativa. Duração: 1 hora","nome":"Máscara do Cão do Farejador Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":250.0,"volume":0.2,"detalhes":"Ao acionar a máscara o usuário ganha um leve olfato podendo distinguir odores. +1d10 para testes de percepção olfativa. Duração: 8 horas","nome":"Máscara do Cão do Farejador Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":6.0,"volume":0.1,"detalhes":"Uma cola natural feita de forma ritualística que pode ser usada para reparar itens quebrados, reconhecendo as partes quebradas do item e retaurando-o de forma que pareça que nunca foi quebrado. Se as partes quebradas não forem do mesmo item originalmente a cola não funciona.","nome":"Cola Original","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":6.0,"volume":0.1,"detalhes":"É possível espalhar essa pasta por uma lâmina, ou por 10 unidades de munição, para torná-las de prata. Esse efeito dura 1h.","nome":"Pasta de Prata","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":7.0,"volume":0.1,"detalhes":"Um mis de pimentas e ervas pulverizadas que podem ser jogadas no rosto de uma criatura adjacente causando uma profusão de espirros consecutivos. A criatura perde 1d4 ações no seu próximo turno","nome":"Pó de Espirro","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":8.0,"volume":0.1,"detalhes":"Uma tinta de secagem rápida capaz de estabilizar qualquer superfície. Adiciona +1d6 na dificuldade em testes de atletismo para quebrar alguma coisa ou para testes de Acrobacia em superfícies instáveis. Duração 1 minuto","nome":"Tinta Mágica Azul","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":8.0,"volume":0.1,"detalhes":"Torna qualquer superfície perfeitamente plana. Transforma terrenos difíceis em terrenos comuns. Duração 1 Minuto","nome":"Tinta Mágica Amarela","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":10.0,"volume":0.1,"detalhes":"Deixa a superfície escorregadia. Teste de acrobacia DB+6 para não escorregar e cair, ou de Atléticos para subir em uma superfície com essa tinta. Duração 1 minuto","nome":"Tinta Mágica Verde","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":10.0,"volume":0.1,"detalhes":"Bônus de 1d4 em testes de atléticos para quebrar a superfície. Causa 1d4 de dano ácido por turno no local pintado. Duração 1 minuto.","nome":"Tinta Mágica Branca","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":10.0,"volume":0.1,"detalhes":"Torna a superfície levemente mais macia, reduzindo o dano de queda. Duração 1 Minuto","nome":"Tinta Mágica Vermelha","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":12.0,"volume":0.1,"detalhes":"Solta uma núvem tóxica que causa 1 de dano no 6B em quem entrar em contato. Atléticos DB+6 para resistir. Duração 1 Minuto","nome":"Tinta Mágica Laranja","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":15.0,"volume":0.1,"detalhes":"Torna a superfície grudenta. Acrobacia DB+6 para evitar ser imobilizado pela superfície. Atléticos DB+6 para conseguir se soltar uma vez imobilizado. Duração 1 Minuto","nome":"Tinta Mágica Violeta","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":9.0,"volume":0.2,"detalhes":"Um óelo capaz de mascarar os odores corporais de uma pessoa. Durante 10 minutos concede +1d8 em testes de furtividade contra criaturas que usam faro.","nome":"Máscara Olfativa","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":225.0,"volume":0.2,"detalhes":"Um óelo capaz de mascarar os odores corporais de uma pessoa. Durante 8 horas concede +1d8 em testes de furtividade contra criaturas que usam faro.","nome":"Máscara Olfativa Aprimorada","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":9.0,"volume":0.2,"detalhes":"Uma lata com ar comprimido que solta químicos em um cone de 3 metros destacando detalhes do ambiente difíceis de enxergar. Bônus de 1d6 em testes de percepção ativa","nome":"Spray de Busca","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":60.0,"volume":0.2,"detalhes":"Uma lata com ar comprimido que solta químicos em um cone de 6 metros destacando detalhes do ambiente difíceis de enxergar. Bônus de 1d8 em testes de percepção ativa","nome":"Spray de Busca Aprimorado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":10.0,"volume":0.1,"detalhes":"Uma mistura de ervas pulverizadas com outros elementos que pode ser espalhada pelo corpo. Após um turno totalmente imóvel concede +1d6 em testes de furtividade. O efeito dura 10 Minutos e desativa com qualquer movimento ou ação ofensiva.","nome":"Pó de Camuflagem","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":60.0,"volume":0.1,"detalhes":"Uma mistura de ervas pulverizadas com outros elementos que pode ser espalhada pelo corpo. Após um turno totalmente imóvel concede +1d6 em testes de furtividade. O efeito dura 10 Minutos mas não desativa com movimentos apenas com ações ofensivas.","nome":"Pó de Camuflagem Aprimorado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":11.0,"volume":0.1,"detalhes":"Um dedo de veterano congelado e encantado para conceder 1d6 de bônus em testes de sobrevivência em climas frios","nome":"Dedo de Gelo","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_basicos','{"preco":12.0,"volume":0.1,"detalhes":"Bandagem feita com ervas medicinais potentes. Com duas ações é possível aplicar essa bandagem para estancar um sangramento e curar 1 ponto do SB","nome":"Banndagem Mil-Folhas","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":"40¢","volume":0.1,"detalhes":"Uma vareta curta que produz uma faísca brilhante capaz de iluminar num raio de 3m por 1 minuto. Enquanto acesa, pode ser usada como arma improvisada causando 1d4 de dano de fogo.","nome":"Vareta Brilhante","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":2.0,"volume":0.1,"detalhes":"Usado para restauração de ferramentas antigas. Ou em péssimo estado de conservação","nome":"Removedor de Ferrugem","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Um frasco com uma gosma luminosa. Quando esse frasco é arremessado em um inimigo ou nnas proximidades ele exploda lançando gosma para todos os lados. Acrobacia BD+4 para evitar ser atingido pela gosma. Atletismo DB+4 para evitar ficar Ofuscado pelo brilho. A gosma brilha por 24 horas depois de sair do frasco.","nome":"Bomba bioluminescente","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.2,"detalhes":"Um tubo de bambu carregado com um mix de pimentas pulverizado. Com duas acões o personagem pode remover o lacre do tubo e soprar o conteúdo no rosto de uma criatura. A criatura faz um teste de Acrobacia DB+3 para esquivar do jato de pimenta. Caso falhe a criatura fica Abalada e Cega por 1 turno.","nome":"Zarabatana Picante","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Uma solução viscosa que pode ser espalhada em uma folha de papel e após um minuto ela seca e pode ser removida como uma segunda folha de papel contendo uma cópia espe;hada de todo o conteúdo que página original.","nome":"Copiador Líquido","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Um frasco com um líquido transparente onde pode ser colocado uma amostra de sangue ou outros fluidos. após um minuto o líquido pode ser usado para identificar se há traços da mesma substância em outro lugar. Caso haja, um leve brilho azul se manifesta no local onde o líquido transparente foi espalhado.","nome":"Tinta Forense","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Uma tinta levemente azul que após usada torna-se invisível em um minuto. Quando aplicado ao calor a tinta revel-se novamente numa cor vermelha viva.","nome":"Tinta Fantasma","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Óleo abençoado por rituais xamânicos que garante um bônus de +1d6 em testes de Medicina para primeiros socorros e tratamentos a longo prazo.","nome":"Óleo Abençoado de Avanyu","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Uma série de bandagens com pólvora de pó de carvão eterno que quando acesa estanca imediatamente um sangramento ao custo de 1 ponto de dano no 6B","nome":"Sutura Quente","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":120.0,"volume":0.1,"detalhes":"Uma bandagem menor e mais localizada, não causa dano no 6B","nome":"Sutura Quente Aprimorada","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"Após 5 minutos de exposição ao ar o papel pega fogo e é destruido imediatamente.","nome":"Papel Auto-queimante","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":5.0,"volume":0.1,"detalhes":"Uma tinta feita com compostos químicos específicos e aplicados através de um carimbo de madeira. A tinta é levemente prateada e some logo depois de aplicada, sendo revelada apenas quando a luz da lua incide sobre o ela por 1 minuto. Repor a tinta custa 10¢","nome":"Tinnta Lunar","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3.0,"volume":0.1,"detalhes":"10m: Um doce feito qímicos pesados e fumaça de carvão eterno. O alquimista pode inserir uma menagem de até 25 palavras no doce que se desprendem dele quando é mastigado fazendo ressoar uma voz artificial para quem o consome.","nome":"Doce Falante","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":8.0,"volume":0.1,"detalhes":"Um repelente que garante +1 proteção natural contra Insetos e Vermes durante 1 minuto.","nome":"Repelente de Vermes Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":75.0,"volume":0.1,"detalhes":"Um repelente que garante +2 proteção natural contra Insetos e Vermes durante 10 minutos.","nome":"Repelente de Vermes Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":315.0,"volume":0.1,"detalhes":"Um repelente que garante +3 proteção natural contra Insetos e Vermes durante 30 minutos.","nome":"Repelente de Vermes Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":3150.0,"volume":0.1,"detalhes":"Um repelente que garante +4 proteção natural contra Insetos e Vermes durante1 hora.","nome":"Repelente de Vermes Superior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":9.0,"volume":0.1,"detalhes":"Feito de cogumelos luminosos na intenção de simular a visão noturna de um animal. Conecede visão no escuro num raio de 10m por 1d4 Minutos.","nome":"Colírio Luminescente","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":10.0,"volume":0.1,"detalhes":"Um óleo bentificado e ungido que pode ser espalhado em uma arma,ou em 10 unidades de munição, para conceder (durante 10 golpes ou 10 minutos) um bônus de 1d4 contra Veteranos.","nome":"Óleo Veterano Menor","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":140.0,"volume":0.1,"detalhes":"Um óleo bentificado e ungido que pode ser espalhado em uma arma,ou em 15 unidades de munição, para conceder (durante 15 golpes ou 30 minutos) um bônus de 1d6 contra Veteranos.","nome":"Óleo Veterano Moderado","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":1700.0,"volume":0.1,"detalhes":"Um óleo bentificado e ungido que pode ser espalhado em uma arma,ou em 20 unidades de munição, para conceder (durante 20 golpes ou 1h minutos) um bônus de 1d8 contra Veteranos.","nome":"Óleo Veterano Maior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":10.0,"volume":0.1,"detalhes":"Pode ser usada durante o combate com duas ações para reparar qualquer item quebrado. O reparo dura 1 minuto e depois se desfaz quebrando o item definitivamente e impedindo que outro Reparo Rápido seja usado.","nome":"Reparo Rápido","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":10.0,"volume":0.1,"detalhes":"Uma pomada que pode ser passada no corpo inteiro e dura 10 minutos. Ao ser atacado a poada reage soltando vapores no inimigo causando 1d4 dano persistente de veneno.","nome":"Pomada de Sapo","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":55.0,"volume":0.1,"detalhes":"Uma pomada que pode ser passada no corpo inteiro e dura 10 minutos. Ao ser atacado a poada reage soltando vapores no inimigo causando 2d4 dano persistente de veneno.","nome":"Pomada de Sapo Aprimorada","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":225.0,"volume":0.1,"detalhes":"Uma pomada que pode ser passada no corpo inteiro e dura 10 minutos. Ao ser atacado a poada reage soltando vapores no inimigo causando 3d4 dano persistente de veneno.","nome":"Pomada de Sapo Superior","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":11.0,"volume":0.2,"detalhes":"Uma esfera de metal do tamanho de uma laranja. Ao ser acionada ela libera uma nuvem de fumaça num raio de 2 metros","nome":"Esfera Nevoeiro","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":90.0,"volume":0.2,"detalhes":"Uma esfera de metal do tamanho de uma laranja. Ao ser acionada ela libera uma nuvem de fumaça num raio de 3 metros","nome":"Esfera Nevoeiro Aprimorada","_grupo":"itens"}'::jsonb),
    ('itens_alquimicos_raros','{"preco":500.0,"volume":0.2,"detalhes":"Uma esfera de metal do tamanho de uma laranja. Ao ser acionada ela libera uma nuvem de fumaça num raio de 5 metros","nome":"Esfera Nevoeiro Superior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"1m","detalhes":"Aumenta sua velocidade de movimento em 1,5m por ação","nome":"Cheeta Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":25.0,"volume":0.1,"duracao":"10m","detalhes":"Aumenta sua velocidade de movimento em 3m por ação","nome":"Cheeta Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":110.0,"volume":0.1,"duracao":"1h","detalhes":"Aumenta sua velocidade de movimento em 3m por ação","nome":"Cheeta Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"1m","detalhes":"Cura 1 de dano do 6B","nome":"Cura Básico","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":30.0,"volume":0.1,"duracao":"10m","detalhes":"Cura 2 de dano do 6B","nome":"Cura Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":150.0,"volume":0.1,"duracao":"30m","detalhes":"Cura 3 de dano do 6B","nome":"Cura Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":600.0,"volume":0.1,"duracao":"1h","detalhes":"Cura 4 de dano do 6B","nome":"Cura Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":1300.0,"volume":0.1,"duracao":"24h","detalhes":"Cura 5 de dano do 6B","nome":"Cura Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":8000.0,"volume":0.1,"duracao":"1 Semana","detalhes":"Se aplicado em alguém morto a menos de 1m revive o personagem e cura todo o 6B","nome":"Cura Verdadeiro","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"1m","detalhes":"Remove os níveis de fatiga e cura uma condição","nome":"Revitalizante Belle Thornton","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"1h","detalhes":"Um tônico quente e viscoso que alimenta e garante +1d4 de bônus para testes de furtividade","nome":"Ladrão Alimentado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"1m","detalhes":"Pode executar um salto à distância sem precisar tomar impulso","nome":"Saltador","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":55.0,"volume":0.1,"duracao":"1m","detalhes":"Dobra a distância do salto e garante bônus de 1d6.","nome":"Saltador Aprimorado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3.0,"volume":0.1,"duracao":"10m","detalhes":"Um doce feito qímicos pesados e fumaça de carvão eterno. O alquimista pode inserir uma menagem de até 25 palavras no doce que se desprendem dele quando é mastigado fazendo ressoar uma voz artificial para quem o consome.","nome":"Doce Falante","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":4.0,"volume":0.1,"duracao":"1m","detalhes":"Bônus +1d6 em percepção","nome":"Perspicaz Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":27.0,"volume":0.1,"duracao":"5m","detalhes":"Bônus +1d8 em percepção","nome":"Perspicaz Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":200.0,"volume":0.1,"duracao":"10m","detalhes":"Bônus +1d10 em percepção","nome":"Perspicaz Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":2000.0,"volume":0.1,"duracao":"15m","detalhes":"Bônus +1d12 em percepção","nome":"Perspicaz Superior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":4.0,"volume":0.1,"duracao":"1m","detalhes":"Recupera 1 de dano do 6B por turno","nome":"Regenerativo Básico","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":30.0,"volume":0.1,"duracao":"5m","nome":"Regenerativo Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":150.0,"volume":0.1,"duracao":"10m","nome":"Regenerativo Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":600.0,"volume":0.1,"duracao":"30m","nome":"Regenerativo Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":1300.0,"volume":0.1,"duracao":"45m","detalhes":"Recupera 1d4 de dano do 6B por turno","nome":"Regenerativo Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":8000.0,"volume":0.1,"duracao":"1h","detalhes":"Recupera 1d6 de dano do 6B por turno","nome":"Regenerativo Verdadeiro","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":4.0,"volume":0.1,"duracao":"1m","detalhes":"Bônus +1d4 em testes de Percepção e Empatia para discernir mentiras e enganações.","nome":"Cético Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":50.0,"volume":0.1,"duracao":"10m","detalhes":"Bônus +1d6 em testes de Percepção e Empatia para discernir mentiras e enganações.","nome":"Cético Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":300.0,"volume":0.1,"duracao":"1h","detalhes":"Bônus +1d8 em testes de Percepção e Empatia para discernir mentiras e enganações.","nome":"Cético Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":4.0,"volume":0.1,"duracao":"1h","detalhes":"Um tônico milagroso que garante imunidade a determinados tipos de doença comuns e fáceis de tratar. Além disso garante bônus de 2d6 em testes de resistência contra doenças desconhecidas, trazidas do submundo ou criadas a partir do Carvão Eterno","nome":"Imunizante Básico","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":12.0,"volume":0.1,"duracao":"24h","nome":"Imunizante Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":50.0,"volume":0.1,"duracao":"1 semana","nome":"Imunizante Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":400.0,"volume":0.1,"duracao":"1 ano","nome":"Imunizante Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":5000.0,"volume":0.1,"duracao":"Permanente","nome":"Imunizante Superior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":5.0,"volume":0.1,"duracao":"1h","detalhes":"Um tônico muito semelhante em gosto e aparência à um gole de cerveja preta. Bônus de +1d6 em testes de resistência contra Abalado e Pasmo. 1d6 de penalidade em testes de percepção","nome":"Hans Brauer","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":5.0,"volume":0.1,"duracao":"1m","detalhes":"Remove e protege a mente contra as condições Confuso e Pasmo","nome":"Foco Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":15.0,"volume":0.1,"duracao":"10m","nome":"Foco Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":325.0,"volume":0.1,"duracao":"1h","nome":"Foco Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3250.0,"volume":0.1,"duracao":"24h","nome":"Foco Superior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":6.0,"volume":0.1,"duracao":"10m","detalhes":"Deixa a visão mais aguçada durante a noite e em locais escuros","nome":"Visão Noturna Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":11.0,"volume":0.1,"duracao":"1h","nome":"Visão Noturna Moderada","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":90.0,"volume":0.1,"duracao":"8h","nome":"Visão Noturna Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":6.0,"volume":0.1,"duracao":"10m","detalhes":"Altera a aparência de uma criatura dando bônus de 1d8 em testes de blefe para se passar por outra pessoa.","nome":"Transmorfo","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":6.0,"volume":0.1,"duracao":"1m","detalhes":"Deixa seus passos leves e ligeiros removendo a penalidade de andar em terrenos difíceis como neve, água, terrenos acidentados etc:","nome":"Pés Leves Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":36.0,"volume":0.1,"duracao":"10m","nome":"Pés Leves Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":160.0,"volume":0.1,"duracao":"1h","nome":"Pés Leves Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":640.0,"volume":0.1,"duracao":"8h","nome":"Pés Leves Superior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":7.0,"volume":0.1,"duracao":"1m","detalhes":"Aprimora a visão e concede bônus de +1d6 para testes de percepção ativa.","nome":"Olho de Gato","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":7.0,"volume":0.1,"duracao":"1m","detalhes":"Bônus de +1d6 para testes envolvedo outro idioma falado ou escrito","nome":"Compreensão Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":54.0,"volume":0.1,"duracao":"10m","detalhes":"Bônus de +1d8 para testes envolvedo outro idioma falado ou escrito","nome":"Compreensão Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":30.0,"volume":0.1,"duracao":"1h","detalhes":"Durante um descanso curto recupera 1d4 de fatiga e cura 1d4 de SB","nome":"Repouso Reforçado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":9.0,"volume":0.1,"duracao":"10m","detalhes":"Protege o sangue e concede +1d6 de bônus em testes de atléticos contra Sangramento e Envenenamento","nome":"Proteção Sanguínea Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":225.0,"volume":0.1,"duracao":"10m","detalhes":"Protege o sangue e concede +1d8 de bônus em testes de atléticos contra Sangramento e Envenenamento","nome":"Proteção Sanguínea Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":3400.0,"volume":0.1,"duracao":"10m","detalhes":"Protege o sangue e concede +1d10 de bônus em testes de atléticos contra Sangramento e Envenenamento","nome":"Proteção Sanguínea Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":13.0,"volume":0.1,"duracao":"1h","detalhes":"Ataques desarmados causam 1d6 de dano extra.","nome":"Punhos de Aço","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":15.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d6 em testes de atlético contra climas quentes","nome":"Salamandra Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":320.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d8 em testes de atlético contra climas quentes e 1d4 de resistência a Fogo","nome":"Salamandra Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":1400.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d10 em testes de atlético contra climas quentes e 1d6 de resistência a fogo","nome":"Salamandra Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":15.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d6 em testes de atlético contra climas Frios","nome":"Lobo Montanhês Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":320.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d8 em testes de atlético contra climas Frios e 1d4 de Proteção contra ataques congelantes","nome":"Lobo Montanhês Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":1400.0,"volume":0.1,"duracao":"24h","detalhes":"Concede +1d8 em testes de atlético contra climas Frios e 1d6 de Proteção contra ataques congelantes","nome":"Lobo Montanhês Maior","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":17.0,"volume":0.1,"duracao":"1 hora","detalhes":"Um tônico transparente e dolorosamente ácido. Causa 1 de dano no 6B e concede uma saliva ácida que pode ser cuspida no alvo próximo causando 2d6 de dano ácido","nome":"Saliva Ácida","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":18.0,"volume":0.1,"duracao":"3 turnos","detalhes":"Um tônico que faz emanar da pele uma leve camada de fumaça envolvendo quem bebe em uma nevoa aumentando a proteção em 1d6 contra ataques a distância","nome":"Enevoado Menor","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":56.0,"volume":0.1,"duracao":"1 minuto","nome":"Enevoado Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos','{"preco":180.0,"volume":0.1,"duracao":"5 minutos","nome":"Enevoado Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d6 em Acrobacia para escapar, se espremer ou atravessar lugares apertados","desvantagem":"Penalidade de -3 em Atletismo, Furtividade, e ataques corpo-a-corpo","mutagenico":"Mutagênico do Mané Magro","descricao":"Capaz de afinar os membros do usuário permitindo que eles sejam espremidos e torcidos de formas que normalmente não seria possível","nome":"Mané Magro Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +2d6 em Acrobacia para escapar, se espremer ou atravessar lugares apertados","desvantagem":"Penalidade de -4 em Atletismo, Furtividade, e ataques corpo-a-corpo","mutagenico":"Mutagênico do Mané Magro","descricao":"Capaz de afinar os membros do usuário permitindo que eles sejam espremidos e torcidos de formas que normalmente não seria possível","nome":"Mané Magro Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +3d6 em Acrobacia para escapar, se espremer ou atravessar lugares apertados","desvantagem":"Penalidade de -5 em Atletismo, Furtividade, e ataques corpo-a-corpo","mutagenico":"Mutagênico do Mané Magro","descricao":"Capaz de afinar os membros do usuário permitindo que eles sejam espremidos e torcidos de formas que normalmente não seria possível","nome":"Mané Magro Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +4d6 em Acrobacia para escapar, se espremer ou atravessar lugares apertados","desvantagem":"Penalidade de -6 em Atletismo, Furtividade, e ataques corpo-a-corpo","mutagenico":"Mutagênico do Mané Magro","descricao":"Capaz de afinar os membros do usuário permitindo que eles sejam espremidos e torcidos de formas que normalmente não seria possível","nome":"Mané Magro Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d6 em defesa contra ataques corpo a corpo e em testes de resistência física","desvantagem":"Sua movimentação é reduzida a 3m por ação. Torna-se incapaz de nadar","mutagenico":"Mutagênico do Peso Morto","descricao":"Suas articulações afrouxam e os ossos se espessam, tornando seu corpo incrivelmente pesado e difícil de manobrar","nome":"Peso Morto Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +2d6 em defesa contra ataques corpo a corpo e em testes de resistência física","desvantagem":"Sua movimentação é reduzida a 3m por ação. Torna-se incapaz de nadar","mutagenico":"Mutagênico do Peso Morto","descricao":"Suas articulações afrouxam e os ossos se espessam, tornando seu corpo incrivelmente pesado e difícil de manobrar","nome":"Peso Morto Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +3d6 em defesa contra ataques corpo a corpo e em testes de resistência física","desvantagem":"Sua movimentação é reduzida a 3m por ação. Torna-se incapaz de nadar","mutagenico":"Mutagênico do Peso Morto","descricao":"Suas articulações afrouxam e os ossos se espessam, tornando seu corpo incrivelmente pesado e difícil de manobrar","nome":"Peso Morto Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +4d6 em defesa contra ataques corpo a corpo e em testes de resistência física","desvantagem":"Sua movimentação é reduzida a 3m por ação. Torna-se incapaz de nadar","mutagenico":"Mutagênico do Peso Morto","descricao":"Suas articulações afrouxam e os ossos se espessam, tornando seu corpo incrivelmente pesado e difícil de manobrar","nome":"Peso Morto Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Ferimentos perfurantes ou de corte aplicam 1d4 e sangramento","mutagenico":"Mutagênico Sanguíneo","descricao":"Suas Capacidade de produção de sangue aumenta, dobrando a capacidade de filtrar venenos e doenças. Aumenta os bônus de atléticos e acrobacia para testes de resistência. (dobra o bônus contra venenos e doenças)","nome":"Sanquíneo Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +2d4","desvantagem":"Ferimentos perfurantes ou de corte aplicam 1d6 e sangramento","mutagenico":"Mutagênico Sanguíneo","descricao":"Suas Capacidade de produção de sangue aumenta, dobrando a capacidade de filtrar venenos e doenças. Aumenta os bônus de atléticos e acrobacia para testes de resistência. (dobra o bônus contra venenos e doenças)","nome":"Sanguíneo Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +3d4","desvantagem":"Ferimentos perfurantes ou de corte aplicam 1d8 e sangramento","mutagenico":"Mutagênico Sanguíneo","descricao":"Suas Capacidade de produção de sangue aumenta, dobrando a capacidade de filtrar venenos e doenças. Aumenta os bônus de atléticos e acrobacia para testes de resistência. (dobra o bônus contra venenos e doenças)","nome":"Sanguíneo Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +4d4","desvantagem":"Ferimentos perfurantes ou de corte aplicam 1d10 e sangramento","mutagenico":"Mutagênico Sanguíneo","descricao":"Suas Capacidade de produção de sangue aumenta, dobrando a capacidade de filtrar venenos e doenças. Aumenta os bônus de atléticos e acrobacia para testes de resistência. (dobra o bônus contra venenos e doenças)","nome":"Sanguíneo Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -3 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Criativo","descricao":"Usado tanto por artista quanto por artesãos o tônico reforça a criatividade dos usuários aumentando os bônus em Acrobacia e Engenharia em testes para criar alguma coisa","nome":"Criativo Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +2d4","desvantagem":"Penalidade de -4 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Criativo","descricao":"Usado tanto por artista quanto por artesãos o tônico reforça a criatividade dos usuários aumentando os bônus em Acrobacia e Engenharia em testes para criar alguma coisa","nome":"Criativo Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +3d4","desvantagem":"Penalidade de -5 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Criativo","descricao":"Usado tanto por artista quanto por artesãos o tônico reforça a criatividade dos usuários aumentando os bônus em Acrobacia e Engenharia em testes para criar alguma coisa","nome":"Criativo Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +4d4","desvantagem":"Penalidade de -6 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Criativo","descricao":"Usado tanto por artista quanto por artesãos o tônico reforça a criatividade dos usuários aumentando os bônus em Acrobacia e Engenharia em testes para criar alguma coisa","nome":"Criativo Supremo","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -3 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Besta-Fera","descricao":"O usuário ganha um enorme aprimoramento muscular e garras afiadas. Bônus em atléticos e em combate corpo-a-corpo","nome":"Besta-Fera Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","desvantagem":"Penalidade de -4 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Besta-Fera","descricao":"O usuário ganha um enorme aprimoramento muscular e garras afiadas. Bônus em atléticos e em combate corpo-a-corpo","nome":"Besta-Fera Morderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","desvantagem":"Penalidade de -5 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Besta-Fera","descricao":"O usuário ganha um enorme aprimoramento muscular e garras afiadas. Bônus em atléticos e em combate corpo-a-corpo","nome":"Besta-Fera Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d10","desvantagem":"Penalidade de -6 em testes de percepção e resistências mentais","mutagenico":"Mutagênico Besta-Fera","descricao":"O usuário ganha um enorme aprimoramento muscular e garras afiadas. Bônus em atléticos e em combate corpo-a-corpo","nome":"Besta-Fera Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -3 em testes de Ataque, atléticos, acrobacia e furtividade","mutagenico":"Mutagênico Cognitivo","descricao":"Aumenta o foco e deixa a mente mais clara, mas aspectos físicos se tornam quase obsoletos. Bônus para ciência estranha, misticismo, conhecimentos e cultura.","nome":"Cognitivo Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","desvantagem":"Penalidade de -4 em testes de Ataque, atléticos, acrobacia e furtividade","mutagenico":"Mutagênico Cognitivo","descricao":"Aumenta o foco e deixa a mente mais clara, mas aspectos físicos se tornam quase obsoletos. Bônus para ciência estranha, misticismo, conhecimentos e cultura.","nome":"Cognitivo Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","desvantagem":"Penalidade de -5 em testes de Ataque, atléticos, acrobacia e furtividade","mutagenico":"Mutagênico Cognitivo","descricao":"Aumenta o foco e deixa a mente mais clara, mas aspectos físicos se tornam quase obsoletos. Bônus para ciência estranha, misticismo, conhecimentos e cultura.","nome":"Cognitivo Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d10","desvantagem":"Penalidade de -6 em testes de Ataque, atléticos, acrobacia e furtividade","mutagenico":"Mutagênico Cognitivo","descricao":"Aumenta o foco e deixa a mente mais clara, mas aspectos físicos se tornam quase obsoletos. Bônus para ciência estranha, misticismo, conhecimentos e cultura.","nome":"Cognitivo Superios","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Proteção 4 / Percpepção 1d4","desvantagem":"Penalidade de -3 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Escamoso","descricao":"Endurece a pele do usuário, deixando-a com um aspecto escamoso, e afina as pupilas permitindo-o enxergar melhor. Garante bônus de proteção e Percepção.","nome":"Escamoso Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Proteção 6 / Percpepção 1d6","desvantagem":"Penalidade de -4 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Escamoso","descricao":"Endurece a pele do usuário, deixando-a com um aspecto escamoso, e afina as pupilas permitindo-o enxergar melhor. Garante bônus de proteção e Percepção.","nome":"Escamooso Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Proteção 8 / Percpepção 1d8","desvantagem":"Penalidade de -5 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Escamoso","descricao":"Endurece a pele do usuário, deixando-a com um aspecto escamoso, e afina as pupilas permitindo-o enxergar melhor. Garante bônus de proteção e Percepção.","nome":"Escamoso Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Proteção 10 / Percpepção 1d10","desvantagem":"Penalidade de -6 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Escamoso","descricao":"Endurece a pele do usuário, deixando-a com um aspecto escamoso, e afina as pupilas permitindo-o enxergar melhor. Garante bônus de proteção e Percepção.","nome":"Escamoso Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Proteção 4 / Ataque 1d4","desvantagem":"Penalidade de -3 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Energético","descricao":"Concede bônus de proteção contra um tipo de elemento permitindo que ele seja aplicado naturalmente em um golpe desarmado. O elemento em questão é escolhido durante a fabricação do mutagênico.","nome":"Energético Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Proteção 6 / Ataque 1d6","desvantagem":"Penalidade de -4 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Energético","descricao":"Concede bônus de proteção contra um tipo de elemento permitindo que ele seja aplicado naturalmente em um golpe desarmado. O elemento em questão é escolhido durante a fabricação do mutagênico.","nome":"Energético Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Proteção 8 / Ataque 1d8","desvantagem":"Penalidade de -5 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Energético","descricao":"Concede bônus de proteção contra um tipo de elemento permitindo que ele seja aplicado naturalmente em um golpe desarmado. O elemento em questão é escolhido durante a fabricação do mutagênico.","nome":"Energético Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Proteção 10 / Ataque 1d10","desvantagem":"Penalidade de -6 em resistências mentais e testes que envolvem inteligência","mutagenico":"Mutagênico Energético","descricao":"Concede bônus de proteção contra um tipo de elemento permitindo que ele seja aplicado naturalmente em um golpe desarmado. O elemento em questão é escolhido durante a fabricação do mutagênico.","nome":"Ennergético Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"1 6B / Atléticos 1d4","desvantagem":"Penalidade de -3 em resistências mentais Percepção e -5 em Iniciativa","mutagenico":"Mutagênico Implacável","descricao":"Seu corpo fica robusto e resistente. Emanando um brilho saudável. Ganha bônus nos testes de resistência física e um aumento de 6B temporário usado apenas para aumentar a quantidade de vida.","nome":"Implacável Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"2 6B / Atléticos 1d6","desvantagem":"Penalidade de -4 em resistências mentais Percepção e -10 em Iniciativa","mutagenico":"Mutagênico Implacável","descricao":"Seu corpo fica robusto e resistente. Emanando um brilho saudável. Ganha bônus nos testes de resistência física e um aumento de 6B temporário usado apenas para aumentar a quantidade de vida.","nome":"Implacável Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"3 6B / Atléticos 1d8","desvantagem":"Penalidade de -5 em resistências mentais Percepção e -15 em Iniciativa","mutagenico":"Mutagênico Implacável","descricao":"Seu corpo fica robusto e resistente. Emanando um brilho saudável. Ganha bônus nos testes de resistência física e um aumento de 6B temporário usado apenas para aumentar a quantidade de vida.","nome":"Implacável Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"4 6B / Atléticos 1d10","desvantagem":"Penalidade de -6 em resistências mentais Percepção e -20 em Iniciativa","mutagenico":"Mutagênico Implacável","descricao":"Seu corpo fica robusto e resistente. Emanando um brilho saudável. Ganha bônus nos testes de resistência física e um aumento de 6B temporário usado apenas para aumentar a quantidade de vida.","nome":"Implacável Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"1 Ação adicional por turno","desvantagem":"Penalidade de -3 na defesa","mutagenico":"Mutagênico da Pressa","descricao":"Uma mistura de toxinas equilibradas que garante um aumento nas capacidades estratégicas em batalha. Bônus na quantidade de ações por turno.","nome":"Pressa Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"2 Ações adicionais por turno","desvantagem":"Penalidade de -4 defesa","mutagenico":"Mutagênico da Pressa","descricao":"Uma mistura de toxinas equilibradas que garante um aumento nas capacidades estratégicas em batalha. Bônus na quantidade de ações por turno.","nome":"Pressa Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"3 Ações adicionais por turno","desvantagem":"Penalidade de -5 defesa","mutagenico":"Mutagênico da Pressa","descricao":"Uma mistura de toxinas equilibradas que garante um aumento nas capacidades estratégicas em batalha. Bônus na quantidade de ações por turno.","nome":"Pressa Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"4 Ações adicionais por turno","desvantagem":"Penalidade de -6 defesa","mutagenico":"Mutagênico da Pressa","descricao":"Uma mistura de toxinas equilibradas que garante um aumento nas capacidades estratégicas em batalha. Bônus na quantidade de ações por turno.","nome":"Pressa Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Todo dano que receber de oponentes é dobrado","mutagenico":"Mutagênico de Mercúrio","descricao":"Deixa seu corpo ágil e veloz, porém frágil. Bônus em testes de Acrobacia, Furtividade e Prestidigitação.","nome":"Mercúrio Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","mutagenico":"Mutagênico de Mercúrio","descricao":"Deixa seu corpo ágil e veloz, porém frágil. Bônus em testes de Acrobacia, Furtividade e Prestidigitação.","nome":"Mercúrio Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","mutagenico":"Mutagênico de Mercúrio","descricao":"Deixa seu corpo ágil e veloz, porém frágil. Bônus em testes de Acrobacia, Furtividade e Prestidigitação.","nome":"Mercúrio Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d10","mutagenico":"Mutagênico de Mercúrio","descricao":"Deixa seu corpo ágil e veloz, porém frágil. Bônus em testes de Acrobacia, Furtividade e Prestidigitação.","nome":"Mercúrio Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -5 em todos os testes de Ataque","mutagenico":"Mutagênico da Serenidade","descricao":"Uma mistura especial que te faz focar nos mínimos detalhes. Dá bônus em Percepção, Medicina, Conhecimentos e Sobrevivência.","nome":"Serenidade Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","desvantagem":"Penalidade de -7 em todos os testes de Ataque","mutagenico":"Mutagênico da Serenidade","descricao":"Uma mistura especial que te faz focar nos mínimos detalhes. Dá bônus em Percepção, Medicina, Conhecimentos e Sobrevivência.","nome":"Serenidade Moderado","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","desvantagem":"Penalidade de -9 em todos os testes de Ataque","mutagenico":"Mutagênico da Serenidade","descricao":"Uma mistura especial que te faz focar nos mínimos detalhes. Dá bônus em Percepção, Medicina, Conhecimentos e Sobrevivência.","nome":"Serenidade Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d10","desvantagem":"Penalidade de -12 em todos os testes de Ataque","mutagenico":"Mutagênico da Serenidade","descricao":"Uma mistura especial que te faz focar nos mínimos detalhes. Dá bônus em Percepção, Medicina, Conhecimentos e Sobrevivência.","nome":"Serenidade Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":4.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -3 em todos os testes de Cultura e Misticismo","mutagenico":"Mutagênico da Lábia","descricao":"Você ganha uma atração natural e sua voz se torna melodiosa e persuasiva. Bônus em testes de Blefe, Diplomacia e Intimidação","nome":"Lábia Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","desvantagem":"Penalidade de -4 em todos os testes de Cultura e Misticismo","mutagenico":"Mutagênico da Lábia","descricao":"Você ganha uma atração natural e sua voz se torna melodiosa e persuasiva. Bônus em testes de Blefe, Diplomacia e Intimidação","nome":"Lábia Moderada","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":300.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","desvantagem":"Penalidade de -5 em todos os testes de Cultura e Misticismo","mutagenico":"Mutagênico da Lábia","descricao":"Você ganha uma atração natural e sua voz se torna melodiosa e persuasiva. Bônus em testes de Blefe, Diplomacia e Intimidação","nome":"Lábia Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":3000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d10","desvantagem":"Penalidade de -6 em todos os testes de Cultura e Misticismo","mutagenico":"Mutagênico da Lábia","descricao":"Você ganha uma atração natural e sua voz se torna melodiosa e persuasiva. Bônus em testes de Blefe, Diplomacia e Intimidação","nome":"Lábia Superior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":12.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4","desvantagem":"Penalidade de -3 em todos os testes de Diplomacia e Empatia","mutagenico":"Mutagênico da Aranha","descricao":"Um mutagênico viscoso feito de secreções das glandulas que produzem teias em aranhas. Deixa o corpo coberto de pelos grossos. Concede bônus em testes de atléticos para escalar superfícies.","nome":"Aranha Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":150.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6","desvantagem":"Penalidade de -4 em todos os testes de Diplomacia e Empatia","mutagenico":"Mutagênico da Aranha","descricao":"Um mutagênico viscoso feito de secreções das glandulas que produzem teias em aranhas. Deixa o corpo coberto de pelos grossos. Concede bônus em testes de atléticos para escalar superfícies.","nome":"Aranha Moderada","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":2500.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8","desvantagem":"Penalidade de -5 em todos os testes de Diplomacia e Empatia","mutagenico":"Mutagênico da Aranha","descricao":"Um mutagênico viscoso feito de secreções das glandulas que produzem teias em aranhas. Deixa o corpo coberto de pelos grossos. Concede bônus em testes de atléticos para escalar superfícies.","nome":"Aranha Maior","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":20.0,"volume":0.1,"duracao":"1m","vantagem":"Bônus de +1d4 Aumenta a velocidade em 3m","desvantagem":"-3 em todos os testes de resistência com Acrobacia; -2 de proteção","mutagenico":"Mutagênico Pernalta","descricao":"Um liquido viscoso e grudento. As pernas esticam e dobrem de tamanho. Facilmente notado a meos que uma peça de roupa muito longa esconda as pernas inteiras. Cocede bônus em testes de Atletismo.","nome":"Pernalta Menor","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":400.0,"volume":0.1,"duracao":"10m","vantagem":"Bônus de +1d6 aumennte a velocidade em 5m","desvantagem":"-4 em todos os testes de resistência com Acrobacia; -3 de proteção","mutagenico":"Mutagênico Pernalta","descricao":"Um liquido viscoso e grudento. As pernas esticam e dobrem de tamanho. Facilmente notado a meos que uma peça de roupa muito longa esconda as pernas inteiras. Cocede bônus em testes de Atletismo.","nome":"Pernalta Moderada","_grupo":"itens"}'::jsonb),
    ('tonicos_mutagenicos','{"preco":5000.0,"volume":0.1,"duracao":"1hr","vantagem":"Bônus de +1d8 aumenta a velocidade em 6m","desvantagem":"-5 em todos os testes de resistência com Acrobacia; -4 de proteção","mutagenico":"Mutagênico Pernalta","descricao":"Um liquido viscoso e grudento. As pernas esticam e dobrem de tamanho. Facilmente notado a meos que uma peça de roupa muito longa esconda as pernas inteiras. Cocede bônus em testes de Atletismo.","nome":"Pernalta Maior","_grupo":"itens"}'::jsonb),
    ('itens_de_protecao','{"preco":"10¢","volume":0.1,"protecao":0,"detalhes":"Protege o ouvido contra sons altos. +1 de bônus em testes de resistência relacionadas a sons.","nome":"Protetor Auricular","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":1,"volume":0.1,"protecao":0,"detalhes":"Protege o ouvido contra sons altos. +1d6 de bônus em testes de resistência relacionadas a sons.","nome":"Abafador de ruído","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":"50¢","volume":0.3,"protecao":1,"detalhes":"Usando uma ação esconde um dos membros dentro da capa fornecendo 1 ponto extra de proteção e gerando um bônus de +1d4 para teste de blefe para distrair o oponente em batalha","nome":"Capa de duelo","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":"50¢","volume":0.1,"protecao":1,"detalhes":"Usada para aparar golpes em uma luta corpo-a-corpo. +1 de proteção na defesa.","nome":"Bainha reforçada","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":2,"volume":0.3,"protecao":1,"detalhes":"Uma saia reforçada com finas placas de metal costuradas internamente. Muito usada por ferreiros. Concede +1 de proteção na defesa","nome":"Saia Reforçada","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":2,"volume":0.5,"protecao":2,"detalhes":"Um sobretudo com placas de metal costuradas internamente. Concede +2 de proteção na defesa mas é pesado suficiente para gerar 1d4 de penalidade em testes de perícias relacionadas a agilidade e destreza.","nome":"Sobretudo Reforçado","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":20,"volume":0.5,"protecao":3,"detalhes":"Uma roupa que cobre o usuário da cabeça aos pés dificultando a entrada de pequenos insetos. Garante +3 de proteção contra ataques de enxames de insetos","nome":"Roupa de Apicultor","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":420,"volume":0.6,"protecao":10,"detalhes":"É quase impossível que algum inseto consiga entrar nessa roupa. +10 na proteção contra enxames","nome":"Roupa de Apicultor Impenetrável","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":200,"volume":1.5,"protecao":4,"detalhes":"Um verdadeiro milagre da tecnologia. Possui um filtro interno que permite respirar debaixo d''água além de conferir proteção contra ataques aumentando a defesa em +4. Quaisquer ações feitas fora da água têm uma penalidade de -1d8","nome":"Roupa de Mergulho Mecanizada","_grupo":"vestuario"}'::jsonb),
    ('itens_de_protecao','{"preco":20,"volume":0.1,"protecao":0,"detalhes":"As lentes possuem duas camadas finas de vidro e entre elas um pouco de fumaça do carvão eterno. Concede +1d6 de bônus para testes de resistência mágica contra efeitos mentais causados pela visão. O usuário tem uma visão turva gerando chance de erro de 20% nos ataques.","nome":"Óculos de proteção mental","_grupo":"vestuario"}'::jsonb),
    ('modificacoes_vestuario','{"preco":10,"volume":0.1,"detalhes":"Bolsos internos escondidos são costurados nas peças de roupa dificultando a percepção de itens colocados neles","nome":"Bolso Falso","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":"10¢","volume":0.2,"protecao":0,"detalhes":"Preço por peça de roupa","nome":"Roupas Comuns","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":"40¢","volume":0.3,"protecao":0,"detalhes":"Roupas apropriadas para suportar climas frios","nome":"Roupas de Inverno","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":2,"volume":0.2,"protecao":0,"detalhes":"Peças de roupas de luxo, nobres e bem alinhadas. Geralmente feitas sob medida","nome":"Roupas Caras","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":7,"volume":0.3,"protecao":0,"detalhes":"Essa capa se ajusta à variação do clima, podendo manter o usuário confortável independente das variações de temperatura. Apesar disso ela não é feita para suportar temperaturas severas.","nome":"Capa do Viajante","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":25,"volume":0.3,"protecao":0,"detalhes":"Roupas Caras feitas por estilistas excêntricos. Podem garantir +1d6 nos testes de Diplomacia caso o interlocutor entenda alguma coisa sobre moda","nome":"Vestimentas Exóticas","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":30,"volume":0.1,"protecao":0,"detalhes":"Um óculos com lentes escurecidas que protegem o usuário de luzes fortes. Testes de percepção visual têm -2 de penalidade.","nome":"Óculos de Proteção Solar","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":160,"volume":0.3,"protecao":0,"detalhes":"Uma capa costurada com fibras de carvão eterno ligeiramente aquecido. É capaz de manter o usuário aquecido mesmo no frio severo.","nome":"Capa Aquecida","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":10,"volume":0.2,"protecao":0,"detalhes":"Vestimentas apropriadas para camuflagem em diferentes ambientes. Ganhe +1d6 nos testes de furtividade","nome":"Vestimenta Camuflada","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":140,"volume":0.2,"protecao":0,"detalhes":"Bônus de +1d10 nos testes de Furtividade","nome":"Vestimenta Camuflada Superior","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":"5¢","volume":0.1,"protecao":0,"nome":"Máscara Comum","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":2,"volume":0.1,"protecao":0,"detalhes":"Uma máscara bem construída e impecável, com alguns traços de ouro ou pequenas pedras preciosas.","nome":"Máscara de luxo","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":5,"volume":0.1,"protecao":0,"detalhes":"Esculpida de uma forma que simula o rosto de outra pessoa.","nome":"Máscara disfarce","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":10,"volume":0.1,"protecao":0,"detalhes":"Máscara com nariz alongado como o bico de uma ave, pode-se usar ervas e outros materiais para filtrar o ar respirado.","nome":"Máscara da Praga","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":5,"volume":0.3,"protecao":0,"detalhes":"Um colete usado para prevenir afogamentos.","nome":"Colete de flutuação","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":5,"volume":0.2,"protecao":0,"detalhes":"Nadadeiras para ser usadas nos pés. Aumenta a velocidade de movimento dentro d''água","nome":"Nadadeiras","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":10,"volume":0.3,"protecao":0,"detalhes":"É difícil andar com esses sapatos em um local onde não há neve","nome":"Sapatos de Neve","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":100,"volume":1.5,"protecao":0,"detalhes":"Grossas camadas de couro garantem a impermeabilidade desse traje. Um capacete de cobre pesado ajuda a afundar. Ela possui um tanque de ar nas costas com ar suficiente para 30 minutos de mergulho.","nome":"Roupa de Mergulho","_grupo":"vestuario"}'::jsonb),
    ('vestuario','{"preco":40,"volume":0.1,"protecao":0,"detalhes":"Um par de óculos tratados quimicamente para detectar odores visualmente. Concede +1d6 em testes de sobrevivência para seguir trilhas.","nome":"Lentes Vaporizantes","_grupo":"vestuario"}'::jsonb)
 ) c(grupo,item) where c.grupo=$1 and c.item->>'nome'=$2
$$;
revoke all on function com13_integridade.item_catalogo(text,text) from public,anon,authenticated,service_role;
create function com13_integridade.item_emitido(modelo jsonb,p_grupo text,p_modelo text,p_quantidade int,p_destino text,identificador uuid)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb; cap int;
begin

 cap:=coalesce(nullif(substring(coalesce(modelo->>'tambor',modelo->>'municao') from '^[0-9]+'),'')::int,1);
 item:=jsonb_build_object('id',identificador,'name',p_modelo,'listId',p_grupo,'group',modelo->>'_grupo','attrs',modelo-array['nome','_grupo'],
   'qty',p_quantidade,'equipped',false,'storageLocation',p_destino);
 if modelo->>'_grupo'='armas' then
   item:=item||jsonb_build_object('ammoCurrent',cap,'ammoMax',cap,'autoReloadCount',0);
 end if;
 if p_grupo='animais' and p_destino<>'solto' then raise exception 'Animal fora do inventário principal' using errcode='22023';end if;
 return item;
end $$;
revoke all on function com13_integridade.item_emitido(jsonb,text,text,int,text,uuid) from public,anon,authenticated,service_role;
create function com13_integridade.preco_catalogo(modelo jsonb) returns numeric language sql immutable strict set search_path='' as $$
 select case when btrim(modelo->>'preco') ~ '^[0-9]+([.,][0-9]{1,2})? *[$¢]?$' then
   replace(rtrim(btrim(modelo->>'preco'),' $¢'),',','.')::numeric
   /case when right(btrim(modelo->>'preco'),1)='¢' then 100 else 1 end end
$$;
revoke all on function com13_integridade.preco_catalogo(jsonb) from public,anon,authenticated,service_role;
create function public.adquirir_arma_catalogo(p_mesa uuid,p_ficha uuid,p_op uuid,p_grupo text,p_modelo text,
 p_quantidade int,p_destino text,p_modo text,p_saldo numeric,p_desconto boolean,p_revisao bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f public.fichas; m com13_integridade.movimentos_equipamento; modelo jsonb; item jsonb; cap int; identificador uuid; custo numeric;
 saldo numeric; desconto boolean; novos_dados jsonb; resposta jsonb;
 pedido jsonb:=jsonb_build_object('acao','catalogo','ficha',p_ficha,'grupo',p_grupo,'modelo',p_modelo,'quantidade',p_quantidade,
   'destino',p_destino,'modo',p_modo,'saldo',p_saldo,'desconto',p_desconto,'revisao',p_revisao);
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 select * into strict f from public.fichas where id=p_ficha and mesa_id=p_mesa and usuario_id=auth.uid() for update nowait;
 if not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then raise exception 'Mesa sem adesão' using errcode='55000'; end if;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) then raise exception 'UUID ocupado' using errcode='PT409'; end if;
 select * into m from com13_integridade.movimentos_equipamento mov where mesa=p_mesa and op=p_op and (ator=auth.uid() or mov.pedido->>'acao'<>'encerrado')
 order by (ator=auth.uid()) desc limit 1;
 if found then
   if (m.ator,m.pedido) is distinct from (auth.uid(),pedido) then raise exception 'UUID encerrado ou divergente' using errcode='PT409'; end if;
   return m.resposta;
 end if;
 if p_op is null or p_quantidade is null or p_quantidade not between 1 and 999 or coalesce(p_destino,'') not in ('solto','mochila','alforge')
 or coalesce(p_modo,'') not in ('loot','compra') then raise exception 'Aquisição inválida' using errcode='22023'; end if;
 if p_modo='loot' then raise exception 'Saque exige entrega específica do Xerife' using errcode='42501'; end if;
 if p_revisao is distinct from coalesce((f.dados->>'revisaoDinheiro')::bigint,0) then raise exception 'Saldo alterado' using errcode='PT409'; end if;
 modelo:=com13_integridade.item_catalogo(p_grupo,p_modelo);
 if modelo is null then raise exception 'Modelo sem referência de catálogo' using errcode='55000'; end if;
 saldo:=coalesce(nullif(replace(replace(f.dados->>'dinheiro','$',''),',','.'),'')::numeric,0);
 desconto:=not coalesce((f.dados->>'freeEdit')::boolean,false) and not coalesce((f.dados->>'firstPurchaseDiscountUsed')::boolean,
   jsonb_array_length(com13_integridade.inventario(f.dados))>0);
 if p_modo='compra' and (saldo,desconto) is distinct from (p_saldo,p_desconto) then raise exception 'Condições de compra alteradas' using errcode='PT409'; end if;
 custo:=case when p_modo='loot' then 0 else round(com13_integridade.preco_catalogo(modelo)*(p_quantidade-case when desconto then 0.5 else 0 end),2) end;
 if custo is null then raise exception 'Preço por unidade indefinido. Consulte o Xerife' using errcode='22023';end if;
 if custo>saldo then raise exception 'Saldo insuficiente' using errcode='22023'; end if;
 identificador:=gen_random_uuid();
 item:=com13_integridade.item_emitido(modelo,p_grupo,p_modelo,p_quantidade,p_destino,identificador);
 insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(p_mesa,identificador::text,f.id,item);
 novos_dados:=jsonb_set(f.dados,'{inventoryItems}',com13_integridade.inventario(f.dados)||jsonb_build_array(item));
 novos_dados:=novos_dados||jsonb_build_object('dinheiro',(saldo-custo)::text,'firstPurchaseDiscountUsed',true,'revisaoDinheiro',p_revisao+1);
 resposta:=jsonb_build_object('op',p_op,'arma',identificador,'item',item,'custo',custo,'versao',p_revisao+1,'titular',f.usuario_id,
   'moeda',com13_integridade.movimento_moeda(f.dados,saldo-custo,'true'::jsonb));
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 update public.fichas set dados=novos_dados,updated_at=now() where id=f.id;
 return resposta;
end $$;
revoke all on function public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,int,text,text,numeric,boolean,bigint) from public,anon,authenticated,service_role;
grant execute on function public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,int,text,text,numeric,boolean,bigint) to authenticated;
-- Compatibilidade: a assinatura histórica conserva o UUID e compara o saldo e o desconto.
create function public.adquirir_arma_catalogo(p_mesa uuid,p_ficha uuid,p_op uuid,p_grupo text,p_modelo text,
 p_quantidade int,p_destino text,p_modo text,p_saldo numeric,p_desconto boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v bigint;
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 select coalesce((r.pedido->>'revisao')::bigint,(f.dados->>'revisaoDinheiro')::bigint,0) into v
 from public.fichas f left join com13_integridade.movimentos_equipamento r on r.mesa=p_mesa and r.op=p_op and r.ator=auth.uid()
 where f.id=p_ficha and f.mesa_id=p_mesa and f.usuario_id=auth.uid();
 return public.adquirir_arma_catalogo(p_mesa,p_ficha,p_op,p_grupo,p_modelo,p_quantidade,p_destino,p_modo,p_saldo,p_desconto,v);
end $$;
revoke all on function public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,int,text,text,numeric,boolean) from public,anon,authenticated,service_role;
grant execute on function public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,int,text,text,numeric,boolean) to authenticated;
create function com13_integridade.autorizar_entrega_aderente() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then
   perform com13_integridade.bloquear_ator_combate(new.mesa_id);
   if not public.is_mestre_da_mesa(new.mesa_id) then raise exception 'Exclusivo do Xerife atual' using errcode='42501';end if;
   perform from public.fichas where id=new.ficha_id and mesa_id=new.mesa_id and usuario_id=new.destinatario_user_id for share nowait;
   if not found then raise exception 'Titular alterado' using errcode='PT409';end if;
   perform from public.membros_mesa where mesa_id=new.mesa_id and usuario_id=new.destinatario_user_id for share nowait;
   if not found then raise exception 'Participação alterada' using errcode='42501';end if;
 end if;
 return new;
end $$;
revoke all on function com13_integridade.autorizar_entrega_aderente() from public,anon,authenticated,service_role;
create trigger com21_autorizar_entrega before insert on public.itens_entregues_pendentes for each row execute function com13_integridade.autorizar_entrega_aderente();

-- Os dias são narrativos e compartilhados pela mesa. O Xerife registra a passagem do tempo
-- uma vez para todos os trabalhos. As transições reutilizam o ledger de equipamento.
create index com21_oficio_processo on com13_integridade.movimentos_equipamento(mesa,(pedido#>>'{args,processo}'))
 where pedido ? 'args';
create index com21_oficio_ficha on com13_integridade.movimentos_equipamento(mesa,(pedido->>'ficha'),(pedido->>'acao'));
create function com13_integridade.dia_oficio(m uuid) returns numeric language sql stable set search_path='' as $$
 select coalesce(max((resposta->>'dia')::numeric),0) from com13_integridade.movimentos_equipamento
 where mesa=m and pedido->>'acao'='avancar_tempo'
$$;
create function com13_integridade.teste_oficio(d jsonb,pericia text,dados jsonb,bonus int) returns jsonb
 language plpgsql volatile set search_path='' as $$
declare lado int; rolagem jsonb; melhor jsonb; faces jsonb:='[]'; tambor int; treinada boolean:=jsonb_array_length(dados)>0;
begin
 select coalesce(max((d->>('chamber-'||n))::int),0) into tambor from generate_series(0,5) n
 where not coalesce(d->'usedChambers','[]') @> jsonb_build_array(n);
 for lado in select value::int from jsonb_array_elements_text(case when treinada then dados else '[4]' end) loop
   rolagem:=com13_integridade.rolar_componente(lado,treinada); faces:=faces||jsonb_build_array(rolagem);
   if melhor is null or (rolagem->>'total')::int>(melhor->>'total')::int then melhor:=rolagem; end if;
 end loop;
 return jsonb_build_object('pericia',pericia,'rolagens',faces,'maior6B',tambor,'bonus',bonus,
   'total',tambor+(melhor->>'total')::int+bonus-case when treinada then 0 else 2 end,
   'explodiu',jsonb_array_length(melhor->'faces')>1,'umNatural',melhor#>>'{faces,0}'='1');
end $$;
revoke all on function com13_integridade.dia_oficio(uuid),com13_integridade.teste_oficio(jsonb,text,jsonb,int) from public,anon,authenticated,service_role;

create function com13_integridade.regra_oficio_vigente(r com13_integridade.movimentos_equipamento,f public.fichas)
returns boolean language sql stable set search_path='' as $$
 select r.ator=(select mestre_id from public.mesas where id=r.mesa)
   and not exists(select from com13_integridade.movimentos_equipamento n where n.mesa=r.mesa and n.pedido->>'acao'='revogar_regra' and n.pedido#>>'{args,regra}'=r.op::text)
   and r.resposta->>'titular'=f.usuario_id::text
   and r.resposta->'contexto'=jsonb_build_array(f.dados->'activeBuffs',f.dados->'activeConditions',f.dados->'sceneTerrorLevel')
   and r.resposta->'dados'=(select coalesce(jsonb_agg(n order by n),'[]') from unnest(array[4,6,8,10,12]) n
       where f.dados->>('pericia-'||(r.pedido#>>'{args,pericia}')||'-d'||n)='true')
   and (nullif(r.pedido#>>'{args,idFerramenta}','') is null or exists(select from com13_integridade.equipamentos e
       where e.mesa=r.mesa and e.ficha=f.id and e.arma=r.pedido#>>'{args,idFerramenta}' and not e.retirado))
   and not exists(select from com13_integridade.movimentos_equipamento n where n.mesa=r.mesa and n.ator=r.ator and n.pedido->>'acao'='parametrizar'
       and n.pedido->>'ficha'=f.id::text and (n.resposta->>'edicao')::bigint>(r.resposta->>'edicao')::bigint
       and (n.pedido#>>'{args,pericia}',n.pedido#>>'{args,lista}',n.pedido#>>'{args,modelo}')
         is not distinct from (r.pedido#>>'{args,pericia}',r.pedido#>>'{args,lista}',r.pedido#>>'{args,modelo}'))
$$;
revoke all on function com13_integridade.regra_oficio_vigente(com13_integridade.movimentos_equipamento,public.fichas) from public,anon,authenticated,service_role;
create unique index com21_credito_tempo_unico on com13_integridade.movimentos_equipamento
 (mesa,(resposta->>'creditoDe')) where resposta ? 'creditoDe';
create function public.operar_oficio_mesa(p_mesa uuid,p_ficha uuid,p_op uuid,p_acao text,p_revisao bigint,p_args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 f public.fichas; xerife boolean; recibo com13_integridade.movimentos_equipamento;
 inicio com13_integridade.movimentos_equipamento; regra com13_integridade.movimentos_equipamento; aval com13_integridade.movimentos_equipamento;
 pedido_rpc jsonb:=jsonb_build_object('acao',p_acao,'ficha',p_ficha,'revisao',p_revisao,'args',p_args);
 resp jsonb:=jsonb_build_object('op',p_op,'acao',p_acao); delta numeric:=0; monetario boolean:=false;
 saldo numeric; v bigint; dia numeric; passagem numeric; sequencia bigint; credito numeric; origem_credito uuid; dias int; preco numeric; custo numeric; qt int; lista text; nome text; habilidade text;
 perfil jsonb; modelo jsonb; teste jsonb; margem int; resultado text; produto jsonb; processo uuid; id_item uuid; patch jsonb:='{}';
 gmop boolean:=p_acao in ('premio','encontrado','ajuste','avancar_tempo','parametrizar','revogar_regra','critico','cancelar','autorizar_saque','confirmar_abertura');
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 xerife:=public.is_mestre_da_mesa(p_mesa);
 if not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then raise exception 'Mesa sem adesão' using errcode='55000';end if;
 select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa for update nowait;
 if not found or (gmop and not xerife) or (not gmop and auth.uid() is distinct from f.usuario_id) then raise exception 'Autoridade incompatível' using errcode='42501';end if;
 if p_op is null or p_acao is null or jsonb_typeof(p_args) is distinct from 'object' then raise exception 'Pedido inválido' using errcode='22023';end if;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) then raise exception 'Identificador ocupado' using errcode='PT409';end if;
 select * into recibo from com13_integridade.movimentos_equipamento r where mesa=p_mesa and op=p_op and (ator=auth.uid() or r.pedido->>'acao'<>'encerrado') order by (ator=auth.uid()) desc limit 1;
 if found then
   if (recibo.pedido,recibo.ator,recibo.resposta->>'titular') is distinct from (pedido_rpc,auth.uid(),f.usuario_id::text) then raise exception 'UUID encerrado ou divergente' using errcode='PT409'; end if;
   return recibo.resposta;
 end if;
 saldo:=com13_integridade.saldo_ficha(f.dados); v:=coalesce((f.dados->>'revisaoDinheiro')::bigint,0);
 if p_revisao is distinct from v then raise exception 'Revisão monetária alterada' using errcode='PT409';end if;
 dia:=com13_integridade.dia_oficio(p_mesa);
 if gmop and nullif(btrim(p_args->>'motivo'),'') is null then raise exception 'Justificativa obrigatória' using errcode='22023';end if;
 if p_acao in ('premio','encontrado','ajuste') then
   delta:=(p_args->>'valor')::numeric;
   if delta is null or delta::text in ('NaN','Infinity','-Infinity') or delta<>round(delta,2) or delta=0
      or (p_acao<>'ajuste' and delta<0) then raise exception 'Valor inválido' using errcode='22023';end if;
   monetario:=true;
 elsif p_acao='confirmar_abertura' then
   processo:=(p_args->>'processo')::uuid;
   select * into inicio from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=processo and pedido->>'acao'='abertura_pendente'
     and pedido->>'ficha'=f.id::text and resposta->>'titular'=f.usuario_id::text;
   if not found or exists(select from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.pedido#>>'{args,processo}'=processo::text
     and r.resposta->>'terminal'='true') then raise exception 'Saldo inicial já tratado ou indisponível' using errcode='PT409';end if;
   delta:=(inicio.pedido#>>'{args,valor}')::numeric;monetario:=true;resp:=resp||jsonb_build_object('processo',processo,'terminal',true);
 elsif p_acao='pedir_saque' then
   lista:=p_args->>'lista';nome:=p_args->>'modelo';qt:=(p_args->>'quantidade')::int;
   if qt is null or qt not between 1 and 999 or com13_integridade.item_catalogo(lista,nome) is null then raise exception 'Pedido inválido' using errcode='22023';end if;
   resp:=resp||jsonb_build_object('situacao','aguarda_xerife');
 elsif p_acao='autorizar_saque' then
   processo:=(p_args->>'processo')::uuid;
   select * into inicio from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=processo
      and pedido->>'ficha'=f.id::text and pedido->>'acao'='pedir_saque' and ator=f.usuario_id;
   if not found or exists(select from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa
      and r.pedido#>>'{args,processo}'=processo::text and r.resposta->>'terminal'='true') then raise exception 'Saque indisponível' using errcode='PT409';end if;
   lista:=inicio.pedido#>>'{args,lista}';nome:=inicio.pedido#>>'{args,modelo}';qt:=(inicio.pedido#>>'{args,quantidade}')::int;
   modelo:=com13_integridade.item_catalogo(lista,nome);
   perform public.enviar_item_para_jogador(p_mesa,f.id,(modelo-'_grupo')||jsonb_build_object('group',modelo->>'_grupo','listId',lista),qt,p_op);
   resp:=resp||jsonb_build_object('situacao','entrega_autorizada','entrega',p_op,'terminal',true,'processo',processo);
 elsif p_acao='avancar_tempo' then
   passagem:=(p_args->>'dias')::numeric;
   if passagem is null or passagem<=0 or passagem::text in ('NaN','Infinity','-Infinity') or (p_args->>'dia')::numeric is distinct from dia then raise exception 'Dia narrativo alterado' using errcode='PT409';end if;
   resp:=resp||jsonb_build_object('dia',dia+passagem);
 elsif p_acao='revogar_regra' then
   select * into regra from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=(p_args->>'regra')::uuid
     and pedido->>'ficha'=f.id::text and pedido->>'acao'='parametrizar';
   if not found or not com13_integridade.regra_oficio_vigente(regra,f) then raise exception 'Regra indisponível' using errcode='PT409';end if;
   resp:=resp||jsonb_build_object('regra',regra.op,'situacao','revogada');
 elsif p_acao='parametrizar' then
   habilidade:=p_args->>'pericia'; lista:=p_args->>'lista'; nome:=p_args->>'modelo';
   if habilidade is null or (habilidade not in ('profissao','alquimia','engenharia') and
      (p_args->>'atividade' is distinct from 'renda' or habilidade not in
      ('acrobacia','atletismo','blefe','conducao','natureza','con-regional','diplomacia','furtividade','intimidacao','medicina','misticismo','montaria','percepcao','prestidigitacao','sobrevivencia'))) then raise exception 'Perícia inválida' using errcode='22023';end if;
   modelo:=com13_integridade.item_catalogo(lista,nome);
   if habilidade<>'profissao' and p_args->>'atividade' is distinct from 'renda' and modelo is null and lista='itens_criados' then
     modelo:=p_args->'objeto';
     if nullif(btrim(nome),'') is null or jsonb_typeof(modelo) is distinct from 'object' or modelo ?| array['id','qty','group','listId','upgraded','ammoCurrent','ammoMax']
       or modelo->>'nome' is distinct from nome or coalesce(modelo->>'_grupo','') not in ('armas','vestuario','equipamentos','itens')
       or jsonb_typeof(modelo->'preco') is distinct from 'number' or (modelo->>'preco')::numeric<0
       or exists(select from jsonb_each(modelo) kv where jsonb_typeof(kv.value) not in ('string','number','boolean'))
       then raise exception 'Parâmetros excepcionais inválidos' using errcode='22023';end if;
   end if;
   if habilidade<>'profissao' and p_args->>'atividade' is distinct from 'renda' and (modelo is null or jsonb_typeof(p_args->'dificuldade') is distinct from 'number'
      or nullif(btrim(p_args->>'ferramentas'),'') is null) then raise exception 'Modelo, ferramentas e dificuldade do contexto obrigatórios' using errcode='22023';end if;
   if habilidade<>'profissao' and p_args->>'atividade' is distinct from 'renda' and com13_integridade.preco_catalogo(modelo) is null then raise exception 'Preço unitário indefinido. Utilize parâmetros excepcionais do Xerife' using errcode='55000';end if;
   select coalesce(jsonb_agg(n order by n),'[]') into perfil from unnest(array[4,6,8,10,12]) n where f.dados->>('pericia-'||habilidade||'-d'||n)='true';
   select coalesce(max((n.resposta->>'edicao')::bigint),0)+1 into sequencia from com13_integridade.movimentos_equipamento n
     where n.mesa=p_mesa and n.pedido->>'ficha'=f.id::text and n.pedido->>'acao'='parametrizar';
   resp:=resp||jsonb_build_object('edicao',sequencia,'produtoAutorizado',modelo,'dados',perfil,'cilindroInicial',com13_integridade.campos_cilindro(f.dados),'contexto',jsonb_build_array(f.dados->'activeBuffs',f.dados->'activeConditions',f.dados->'sceneTerrorLevel'),'bonus',coalesce((p_args->>'bonus')::int,0),
     'dificuldade',case when habilidade<>'profissao' and p_args->>'atividade' is distinct from 'renda' then (p_args->>'dificuldade')::int-case when coalesce((p_args->>'receita')::boolean,false) then 6 else 0 end end);
 elsif p_acao in ('trabalhar','fabricar') then
   if p_args-array['regra']<>'{}' then raise exception 'Somente a regra autorizada é aceita' using errcode='22023';end if;
   select * into regra from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=(p_args->>'regra')::uuid
     and pedido->>'acao'='parametrizar' and pedido->>'ficha'=f.id::text and resposta->>'titular'=f.usuario_id::text and ator=(select mestre_id from public.mesas where id=p_mesa);
   if not found or ((p_acao='trabalhar') is distinct from (regra.pedido#>>'{args,pericia}'='profissao' or coalesce(regra.pedido#>>'{args,atividade}'='renda',false))) then raise exception 'Regra indisponível' using errcode='PT409';end if;
   if not com13_integridade.regra_oficio_vigente(regra,f) then raise exception 'Contexto mudou. Releia a regra' using errcode='PT409';end if;
   if exists(select from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.pedido->>'ficha'=f.id::text and r.pedido->>'acao' in ('trabalhar','fabricar')
      and not exists(select from com13_integridade.movimentos_equipamento fim where fim.mesa=r.mesa and fim.pedido#>>'{args,processo}'=r.op::text and fim.resposta->>'terminal'='true')) then raise exception 'Há atividade em andamento' using errcode='PT409';end if;
   dias:=7; custo:=0;
   if p_acao='fabricar' then
     lista:=regra.pedido#>>'{args,lista}'; nome:=regra.pedido#>>'{args,modelo}'; modelo:=regra.resposta->'produtoAutorizado';
     preco:=com13_integridade.preco_catalogo(modelo); custo:=round(preco/2,2); dias:=1+floor(preco/10)::int; delta:=-custo; monetario:=true;
   end if;
   -- O último crítico pode ter terminado antes do dia corrente. O intervalo livre
   -- pertence a esse calendário e só pode ser usado pelo próximo compromisso da ficha.
   select fim.op,case when anterior.resposta->>'titular'=f.usuario_id::text and fim.pedido->>'acao'='critico' and fim.pedido#>>'{args,escolha}'='tempo' and (fim.resposta->>'diaPrevisto')::numeric=dia then greatest(0,dia-(fim.resposta->>'fimEfetivo')::numeric) else 0 end
     into origem_credito,credito from com13_integridade.movimentos_equipamento anterior
     join com13_integridade.movimentos_equipamento fim on fim.mesa=anterior.mesa and fim.pedido#>>'{args,processo}'=anterior.op::text
       and fim.resposta->>'terminal'='true'
     where anterior.mesa=p_mesa and anterior.pedido->>'ficha'=f.id::text
       and anterior.pedido->>'acao' in ('trabalhar','fabricar')
     order by (anterior.resposta->>'sequencia')::bigint desc nulls last, anterior.instante desc limit 1;
   select coalesce(max((r.resposta->>'sequencia')::bigint),0)+1 into sequencia
     from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.pedido->>'ficha'=f.id::text and r.pedido->>'acao' in ('trabalhar','fabricar');
   credito:=least(coalesce(credito,0),dias);
   if credito>0 then resp:=resp||jsonb_build_object('creditoDe',origem_credito,'diasAproveitados',credito);end if;
   resp:=resp||jsonb_build_object('situacao','em_andamento','regra',regra.op,'sequencia',sequencia,'inicio',dia-credito,'conclusao',dia-credito+dias,'dias',dias,'custo',custo,'lista',lista,'modelo',nome);
 elsif p_acao in ('concluir','complementar','critico','cancelar','desistir') then
   if p_args-array['processo','motivo','escolha']<>'{}' then raise exception 'Parâmetro de resolução inválido' using errcode='22023';end if;
   processo:=(p_args->>'processo')::uuid;
   select * into inicio from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=processo and pedido->>'ficha'=f.id::text and pedido->>'acao' in ('trabalhar','fabricar');
   if not found or (p_acao<>'cancelar' and inicio.resposta->>'titular' is distinct from f.usuario_id::text)
     or exists(select from com13_integridade.movimentos_equipamento fim where fim.mesa=p_mesa and fim.pedido#>>'{args,processo}'=processo::text and fim.resposta->>'terminal'='true') then raise exception 'Processo indisponível' using errcode='PT409';end if;
   select * into strict regra from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=(inicio.resposta->>'regra')::uuid and pedido->>'acao'='parametrizar';
   habilidade:=regra.pedido#>>'{args,pericia}'; custo:=(inicio.resposta->>'custo')::numeric;
   select * into aval from com13_integridade.movimentos_equipamento where mesa=p_mesa and pedido#>>'{args,processo}'=processo::text and pedido->>'acao'='concluir';
   if p_acao in ('cancelar','desistir') then resultado:='encerrado';
   elsif p_acao='concluir' then
     if aval.op is not null or dia<(inicio.resposta->>'conclusao')::numeric then raise exception 'Período incompleto ou teste já aplicado' using errcode='PT409';end if;
     if coalesce((f.dados->>'versao6B')::bigint,0)=0 then
       if f.dados->>'tipo_ficha' is distinct from 'jogador' or jsonb_array_length(f.dados->'originalChambers') is distinct from 6
         or regra.resposta->'cilindroInicial' is distinct from com13_integridade.campos_cilindro(f.dados) then
         raise exception 'Cilindro inicial sem confirmação' using errcode='55000';end if;
       f.dados:=com13_integridade.reconciliar_6b(f.dados);
     elsif not exists(select from com13_integridade.recibos_6b_ficha r where r.ficha_id=f.id and r.versao=(f.dados->>'versao6B')::bigint and r.aplicado) then
       raise exception 'Versão do cilindro sem recibo' using errcode='PT409';
     end if;
     if not com13_integridade.regra_oficio_vigente(regra,f) then raise exception 'Contexto do teste alterado' using errcode='PT409';end if;
     teste:=com13_integridade.teste_oficio(f.dados,habilidade,regra.resposta->'dados',(regra.resposta->>'bonus')::int);
     if inicio.pedido->>'acao'='trabalhar' then resultado:='renda';delta:=greatest(0,(teste->>'total')::numeric)/case when habilidade='profissao' then 1 else 2 end;monetario:=true;
     else
       margem:=(teste->>'total')::int-(regra.resposta->>'dificuldade')::int;
       resultado:=case when margem>=10 and (teste->>'explodiu')::boolean then 'critico_pendente' when margem>=0 then 'sucesso'
         when margem<=-10 and (teste->>'umNatural')::boolean then 'falha_critica' else 'falha_comum' end;
     end if;
   elsif p_acao='complementar' and aval.resposta->>'situacao'='falha_comum' then resultado:='sucesso';delta:=-custo;monetario:=true;
   elsif p_acao='critico' and aval.resposta->>'situacao'='critico_pendente' and p_args->>'escolha' in ('tempo','materiais') then
     resultado:='sucesso';if p_args->>'escolha'='materiais' then delta:=custo-round(custo/2,2);monetario:=true;
     else resp:=resp||jsonb_build_object('diasEfetivos',(inicio.resposta->>'dias')::numeric/2,'diaPrevisto',(inicio.resposta->>'conclusao')::numeric,'fimEfetivo',(inicio.resposta->>'inicio')::numeric+(inicio.resposta->>'dias')::numeric/2);end if;
   else raise exception 'Transição incompatível' using errcode='PT409';end if;
   if resultado='sucesso' then
     lista:=inicio.resposta->>'lista';nome:=inicio.resposta->>'modelo';modelo:=regra.resposta->'produtoAutorizado';
     qt:=case when habilidade='alquimia' then 4 else 1 end;id_item:=gen_random_uuid();
     produto:=com13_integridade.item_emitido(modelo,lista,nome,qt,'solto',id_item);
     insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(p_mesa,id_item::text,f.id,produto);
     patch:=jsonb_build_object('inventoryItems',com13_integridade.inventario(f.dados)||jsonb_build_array(produto));
   end if;
   resp:=resp||jsonb_build_object('situacao',resultado,'processo',processo,'teste',teste,'testeOriginal',coalesce(aval.op,p_op),
     'arma',id_item,'quantidade',qt,'terminal',resultado not in ('falha_comum','critico_pendente'));
 else raise exception 'Operação desconhecida' using errcode='22023';end if;
 if monetario then
   if saldo+delta<0 then raise exception 'Saldo insuficiente' using errcode='22023';end if;
   resp:=resp||jsonb_build_object('moeda',com13_integridade.movimento_moeda(f.dados,saldo+delta,f.dados->'firstPurchaseDiscountUsed'));
   v:=v+1;patch:=patch||jsonb_build_object('dinheiro',(saldo+delta)::text,'revisaoDinheiro',v);
 end if;
 resp:=resp||jsonb_build_object('versao',v,'titular',f.usuario_id,'xerife',gmop);
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido_rpc,resp);
 if patch<>'{}' then update public.fichas set dados=dados||patch,updated_at=now() where id=f.id;end if;
 return resp;
end $$;
revoke all on function public.operar_oficio_mesa(uuid,uuid,uuid,text,bigint,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.operar_oficio_mesa(uuid,uuid,uuid,text,bigint,jsonb) to authenticated;

-- COM-22: a pista pública é a revisão genérica já protegida pela RLS da mesa.
create function com13_integridade.sinalizar_operacao_mesa() returns trigger language plpgsql security definer set search_path='' as $$
declare sala uuid;
begin
 sala:=(to_jsonb(new)->>tg_argv[0])::uuid;
 if exists(select from com13_integridade.mesas_com18 where mesa=sala) then
   insert into public.mesa_combate_sinais(mesa_id) values(sala) on conflict(mesa_id)
     do update set revisao=public.mesa_combate_sinais.revisao+1;
 end if;
 return null;
end $$;
revoke all on function com13_integridade.sinalizar_operacao_mesa() from public,anon,authenticated,service_role;
create trigger com22_sinal_equipamento after insert on com13_integridade.movimentos_equipamento for each row
 execute function com13_integridade.sinalizar_operacao_mesa('mesa');
create trigger com22_sinal_evento_publico after insert on public.eventos_mesa for each row when (new.visivel_para='todos')
 execute function com13_integridade.sinalizar_operacao_mesa('mesa_id');
create trigger com22_sinal_autoridade after update of mestre_id on public.mesas for each row when (new.mestre_id is distinct from old.mestre_id)
 execute function com13_integridade.sinalizar_operacao_mesa('id');
-- COM-22. Só revisões atravessam o canal da candidata.
create trigger com22_status after insert or update on public.mesa_token_status
 for each row execute function com13_integridade.sinalizar_operacao_mesa('mesa_id');
create trigger com22_aberto after insert or update on public.mesa_6b_aberto
 for each row execute function com13_integridade.sinalizar_operacao_mesa('mesa_id');

-- O catálogo fechado só identifica contratos conhecidos da ficha oficial.
create function com13_integridade.modelo_criatura(m public.mesas, e jsonb) returns text
language sql stable set search_path='' as $$
 select case when e->>'sourceType'='oficial' and coalesce(e#>>'{data,isBestiaryCustom}','false')<>'true'
   then coalesce(nullif(e->>'bestiaryId',''),(select modelo->>'sourceId' from jsonb_array_elements(m.npcs_mesa) modelo
     where modelo->>'mesaNpcId'=e->>'sourceId' and modelo->>'sourceType'='oficial'),e->>'sourceId') end
$$;

create function com13_integridade.habilidades_criatura(modelo text) returns table
 (habilidade text, nome text, custo integer, alvo text, regra text)
language sql immutable set search_path='' as $$
 select id, rotulo, acoes, tipo, descricao from (values
 ('verme_do_carvao','quebrar_objeto','Quebrar Objeto',2,'objeto','Habilidade — Quebrar Objeto: O Verme do Carvão pode se prender a um objeto e usar duas ações para destruí-lo imediatamente. Esse ataque não pode afetar o 6B de nenhuma criatura.'),
 ('verme_do_carvao','consumir_carvao','Consumir Carvão',1,'carvao','Habilidade — Consumir Carvão: Para cada ação que o Verme do Carvão gasta se alimentando de Carvão Eterno, sua defesa aumenta em 5 durante 1d4 turnos. Após realizar essa ação, a criatura precisa esperar 1d4 horas até poder se alimentar novamente.'),
 ('gosma_eterna','onda_de_dejetos','Onda de Dejetos',2,'area','Habilidade — Onda de Dejetos: A Gosma Eterna pode gastar duas ações e lançar uma onda ácida de restos mortais num cone de 6m. Esse ataque causa 1d4 de dano automático no 6B. As criaturas no alcance podem fazer um teste de Acrobacia (Dificuldade Base +3) para reduzir o valor pela metade (mínimo 1).'),
 ('cao_das_sombras','salto_das_sombras','Salto das Sombras',2,'sombra','Habilidade — Salto das Sombras: Uma vez por dia, usando duas ações, o Cão das Sombras pode materializar-se a partir da sombra de um alvo que esteja a pelo menos 30 metros de onde ele se encontra.')
 ) h(especie,id,rotulo,acoes,tipo,descricao) where h.especie=modelo
$$;

-- O histórico sobrevive à troca do token, ao fim do combate e ao descarte da fotografia da ficha.
create index com23_usos_instancia on com13_integridade.movimentos_equipamento
 (mesa,(pedido->>'instancia'),(pedido->>'habilidade'),instante desc) where pedido->>'acao'='usar_habilidade';
create function com13_integridade.intervalos_criatura(sala uuid, instancia uuid) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('uso',u.op,'habilidade',u.pedido->'habilidade',
  'inicio',u.instante,'combate',u.pedido->'combate','rodada',u.pedido->'rodada',
  'intervalo',i.key,'quantidade',i.value->'quantidade','unidade',i.value->'unidade') order by u.instante),'[]')
 from com13_integridade.movimentos_equipamento u cross join lateral jsonb_each(u.resposta->'intervalos') i
 where u.mesa=sala and u.pedido->>'instancia'=instancia::text and u.pedido->>'acao'='usar_habilidade'
 and not exists(select from com13_integridade.movimentos_equipamento f where f.mesa=u.mesa
   and f.pedido->>'acao'='encerrar_intervalo' and f.pedido->>'uso'=u.op::text and f.pedido->>'intervalo'=i.key)
$$;

create function public.painel_habilidades_criatura(p_mesa uuid,p_instancia uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; e jsonb; b jsonb; turno jsonb; a jsonb; saldo int; lista jsonb; intervalos jsonb; modelo text;
begin
 select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid();
 if not found then raise exception 'Instância indisponível' using errcode='42501'; end if;
 select x into strict e from jsonb_array_elements(m.cena_ativa) x where x->>'instanceId'=p_instancia::text;
 b:=m.combate_ativo; turno:=b->'ordem'->((b->>'turno_atual_idx')::int);
 a:=turno->'action_state'; modelo:=com13_integridade.modelo_criatura(m,e);
 if b->>'ativo'='true' and turno->>'owner_type'='creature' and turno->>'owner_ref'=p_instancia::text
   and a->>'budgetDefined'='true' and a->>'turnEnded'='false'
   and exists(select from com13_integridade.mesas_com18 where mesa=m.id and automacao='ativa')
   and exists(select from public.mesa_tokens t where t.id::text=turno->>'token_id' and t.mesa_id=p_mesa
     and t.mapa_id::text=b->>'mapa_id' and t.owner_type='creature' and t.owner_ref=p_instancia)
   and coalesce(cardinality(com14.incapacitacoes(e->'data')),0)=0
   and not exists(select from jsonb_array_elements(coalesce(e#>'{data,activeConditions}','[]')) c
     where lower(coalesce(c->>'nome',c->>'name',c->>'id',c#>>'{}')) in ('apavorado','cobertura total'))
 then
   select greatest(0,(a->>'initialBudget')::int-coalesce(sum((l->>'cost')::int),0)) into saldo
   from jsonb_array_elements(a->'ledger') l where l->>'status' in ('reserved','committed');
 end if;
 intervalos:=com13_integridade.intervalos_criatura(p_mesa,p_instancia);
 select coalesce(jsonb_agg(to_jsonb(h)||jsonb_build_object('disponivel',coalesce(saldo>=h.custo,false) and not exists(
    select from jsonb_array_elements(intervalos) i where i->>'habilidade'=h.habilidade and i->>'intervalo'='recuperacao'))),'[]')
   into lista from com13_integridade.habilidades_criatura(modelo) h
   where h.regra=any(string_to_array(replace(e#>>'{data,notas}',chr(13),''),chr(10)));
 return jsonb_build_object('instancia',p_instancia,'nome',e->'name','mapa',b->'mapa_id','combate',b->'id',
   'rodada',b->'round','turno',turno->'token_id','saldo',saldo,'versaoCena',m.versao_cena_6b,
   'versaoCombate',b->'versao','versaoAcao',a->'version','habilidades',lista,'intervalos',intervalos,
   'resistencias',(select coalesce(jsonb_agg(jsonb_build_object('uso',u.op,'token',t.id,'nome',t.display_name)
      order by u.instante,t.id),'[]') from com13_integridade.movimentos_equipamento u
     cross join lateral jsonb_array_elements_text(u.pedido#>'{alvo,tokens}') x
     join public.mesa_tokens t on t.id::text=x.value and t.mesa_id=p_mesa and t.mapa_id::text=u.pedido->>'mapa'
      and t.owner_ref::text=u.resposta->'entidades'->x.value->>'ref' and t.owner_type=u.resposta->'entidades'->x.value->>'tipo'
     where u.mesa=p_mesa and u.pedido->>'instancia'=p_instancia::text and u.pedido->>'acao'='usar_habilidade'
      and u.pedido->>'habilidade'='onda_de_dejetos' and not exists(select from com13_integridade.movimentos_equipamento r
       where r.mesa=p_mesa and r.pedido->>'acao'='registrar_resistencia' and r.pedido->>'uso'=u.op::text and r.pedido->>'token'=t.id::text)),
   'ultimoUso',(select u.resposta from com13_integridade.movimentos_equipamento u where u.mesa=p_mesa
     and u.pedido->>'instancia'=p_instancia::text and u.pedido->>'acao'='usar_habilidade' order by u.instante desc limit 1));
end $$;

create function public.operar_habilidade_criatura(p_mesa uuid,p_op uuid,p_instancia uuid,p_pedido jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.mesas; painel jsonb; h jsonb; reserva jsonb; debito jsonb; resposta jsonb; recibo com13_integridade.movimentos_equipamento;
 pedido jsonb; acao text:=p_pedido->>'acao'; modo text; token uuid; mapa uuid; combate uuid; rodada int; alvo jsonb; alvos jsonb;
 intervalos jsonb:='{}'; entidades jsonb:='{}'; pendente jsonb; destino public.mesa_tokens; origem public.mesa_tokens;
begin
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid();
 if not found then raise exception 'Somente o Xerife atual pode adjudicar' using errcode='42501';end if;
 if p_op is null or p_instancia is null or jsonb_typeof(p_pedido) is distinct from 'object' or acao is null then
   raise exception 'Pedido incompleto' using errcode='22023';end if;
 pedido:=p_pedido||jsonb_build_object('instancia',p_instancia);
 select * into recibo from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.op=p_op
   and (r.ator=auth.uid() or r.pedido->>'acao'<>'encerrado') order by (r.ator=auth.uid()) desc limit 1;
 if found then
   if (recibo.ator,recibo.pedido) is distinct from (auth.uid(),pedido) then raise exception 'UUID divergente' using errcode='PT409';end if;
   return recibo.resposta;
 end if;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) then
   raise exception 'UUID ocupado' using errcode='PT409';end if;
 painel:=public.painel_habilidades_criatura(p_mesa,p_instancia);
 if p_pedido->'versaoCena' is distinct from painel->'versaoCena' then raise exception 'Cena alterada' using errcode='PT409';end if;
 if acao='usar_habilidade' then
   if p_pedido-array['acao','habilidade','alvo','mapa','combate','rodada','turno','versaoCena','versaoCombate','versaoAcao']<>'{}' then
     raise exception 'Parâmetro desconhecido' using errcode='22023';end if;
   if exists(select from unnest(array['mapa','combate','rodada','turno','versaoCombate','versaoAcao']) k where p_pedido->k is distinct from painel->k) then
     raise exception 'Turno alterado' using errcode='PT409';end if;
   select x into h from jsonb_array_elements(painel->'habilidades') x where x->>'habilidade'=p_pedido->>'habilidade';
   if h->>'disponivel' is distinct from 'true' then raise exception 'Habilidade indisponível' using errcode='55000';end if;
   token:=(painel->>'turno')::uuid; mapa:=(painel->>'mapa')::uuid; combate:=(painel->>'combate')::uuid; rodada:=(painel->>'rodada')::int;
   select * into strict origem from public.mesa_tokens where mesa_id=p_mesa and mapa_id=mapa and id=token and owner_ref=p_instancia for share nowait;
   alvo:=p_pedido->'alvo'; modo:=h->>'alvo';
   if jsonb_typeof(alvo) is distinct from 'object' or alvo->>'tipo' is distinct from modo then raise exception 'Tipo de alvo incompatível' using errcode='22023';end if;
   if modo in ('objeto','carvao') then
     if alvo-array['tipo','descricao']<>'{}' or jsonb_typeof(alvo->'descricao') is distinct from 'string'
       or length(btrim(alvo->>'descricao')) not between 1 and 300 then raise exception 'Identifique o objeto na cena' using errcode='22023';end if;
   else
     alvos:=alvo->'tokens';
     if alvo-array['tipo','tokens']<>'{}' or jsonb_typeof(alvos) is distinct from 'array' then raise exception 'Alvos inválidos' using errcode='22023';end if;
     if jsonb_array_length(alvos)<1 or (modo='sombra' and jsonb_array_length(alvos)<>1) or
       (select count(distinct x) from jsonb_array_elements(alvos) x)<>jsonb_array_length(alvos) then raise exception 'Seleção de alvos inválida' using errcode='22023';end if;
     for destino in select t.* from public.mesa_tokens t where t.mesa_id=p_mesa and t.mapa_id=mapa and t.id<>token
       and t.owner_ref<>p_instancia and t.owner_type in ('creature','player') and alvos ? t.id::text order by t.id for share nowait loop
       entidades:=entidades||jsonb_build_object(destino.id::text,jsonb_build_object('ref',destino.owner_ref,'tipo',destino.owner_type));
       alvos:=alvos-destino.id::text;
       if modo='sombra' and 1.5*greatest(abs(origem.grid_x-destino.grid_x),abs(origem.grid_y-destino.grid_y))<30 then
         raise exception 'Alvo a menos de 30 m' using errcode='22023';end if;
     end loop;
     if alvos<>'[]' then raise exception 'Alvo fora do mapa' using errcode='22023';end if;
   end if;
   -- O orçamento público registra apenas ação narrativa/custo. O nome, alvos e resultados ficam privados.
   reserva:=com13_integridade.gerenciar_acao_base_6b(p_mesa,combate,token,'reserve',p_op::text||'-r',
      case when (h->>'custo')::int=2 then 'habilidade_2_acoes' else 'narrativa' end,(h->>'custo')::int,
      p_mapa_id=>mapa,p_round=>rodada,p_expected_version=>(painel->>'versaoAcao')::bigint);
   debito:=com13_integridade.gerenciar_acao_base_6b(p_mesa,combate,token,'commit',p_op::text||'-c',
      p_reservation_id=>reserva#>>'{result,reservationId}',p_mapa_id=>mapa,p_round=>rodada);
   if reserva#>>'{result,idempotentReplay}' is distinct from 'false' or debito#>>'{result,idempotentReplay}' is distinct from 'false'
     or debito#>>'{result,status}' is distinct from 'committed' or reserva#>>'{result,cost}' is distinct from h->>'custo' then
     raise exception 'Débito divergente' using errcode='PT409';end if;
   if modo='carvao' then
     intervalos:=jsonb_build_object('duracao',jsonb_build_object('unidade','turnos','quantidade',1+floor(random()*4)::int),
       'recuperacao',jsonb_build_object('unidade','horas','quantidade',1+floor(random()*4)::int));
   elsif modo='sombra' then
     intervalos:='{"recuperacao":{"unidade":"dia","quantidade":1}}';
   end if;
   resposta:=jsonb_build_object('situacao','uso confirmado','habilidade',h->'nome','alvo',alvo,'custo',h->'custo',
     'entidades',entidades,'saldo',(painel->>'saldo')::int-(h->>'custo')::int,'versao',debito#>'{result,version}','intervalos',intervalos);
 elsif acao='registrar_resistencia' then
   if p_pedido-array['acao','uso','token','versaoCena','resultado']<>'{}' or coalesce(p_pedido->>'resultado','') not in ('resistiu','nao_resistiu') then
     raise exception 'Resultado de resistência inválido' using errcode='22023';end if;
   if not exists(select from jsonb_array_elements(painel->'resistencias') i where i->>'uso'=p_pedido->>'uso' and i->>'token'=p_pedido->>'token') then
     raise exception 'Resistência já registrada ou alvo indisponível' using errcode='PT409';end if;
   perform from public.mesa_tokens t join com13_integridade.movimentos_equipamento u on u.mesa=t.mesa_id
     and u.op=(p_pedido->>'uso')::uuid and u.pedido->>'acao'='usar_habilidade' and u.pedido->>'instancia'=p_instancia::text
     and t.mapa_id::text=u.pedido->>'mapa' and t.owner_ref::text=u.resposta->'entidades'->(t.id::text)->>'ref'
     and t.owner_type=u.resposta->'entidades'->(t.id::text)->>'tipo'
    where t.mesa_id=p_mesa and t.id=(p_pedido->>'token')::uuid for share of t nowait;
   if not found then raise exception 'Alvo indisponível' using errcode='PT409';end if;
   resposta:=jsonb_build_object('situacao','resistência registrada','resultado',p_pedido->'resultado','token',p_pedido->'token','uso',p_pedido->'uso');
 elsif acao='encerrar_intervalo' then
   if p_pedido-array['acao','uso','intervalo','versaoCena','motivo']<>'{}' or coalesce(length(btrim(p_pedido->>'motivo')),0) not between 1 and 300 then
     raise exception 'Registre a passagem do intervalo na unidade original' using errcode='22023';end if;
   select i into pendente from jsonb_array_elements(painel->'intervalos') i where i->>'uso'=p_pedido->>'uso' and i->>'intervalo'=p_pedido->>'intervalo';
   if pendente is null then raise exception 'Intervalo encerrado ou de outra instância' using errcode='PT409';end if;
   resposta:=jsonb_build_object('situacao','intervalo encerrado pelo Xerife','intervalo',pendente);
 else raise exception 'Operação desconhecida' using errcode='22023';end if;
 resposta:=resposta||jsonb_build_object('op',p_op,'instancia',p_instancia,'xerife',true,'inicio',statement_timestamp());
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 return resposta;
end $$;
revoke all on function com13_integridade.modelo_criatura(public.mesas,jsonb),com13_integridade.habilidades_criatura(text),
 com13_integridade.intervalos_criatura(uuid,uuid),public.painel_habilidades_criatura(uuid,uuid),
 public.operar_habilidade_criatura(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.painel_habilidades_criatura(uuid,uuid),public.operar_habilidade_criatura(uuid,uuid,uuid,jsonb) to authenticated;

create or replace function com13_integridade.regra_instancia_ataque(m public.mesas,e jsonb,arma text) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('modelo',com13_integridade.modelo_criatura(m,e),
    'bonusDefesa',(select 5*count(*) from jsonb_array_elements(com13_integridade.intervalos_criatura(m.id,(e->>'instanceId')::uuid)) i
      where i->>'habilidade'='consumir_carvao' and i->>'intervalo'='duracao'),
    'imunidades',case com13_integridade.modelo_criatura(m,e) when 'verme_do_carvao' then '["fogo","veneno","ácido"]'::jsonb
      when 'jebediah_jeb_cale' then '["fogo"]'::jsonb else '[]'::jsonb end)
   || coalesce((select jsonb_build_object('reliquia',g.reliquia,'segundos',g.segundos_recuperacao,
      'recuperadas',(select count(*) from unnest(g.retornos) prazo where prazo<=statement_timestamp()))
     from com13_integridade.armas_instancia g where g.mesa=m.id and g.instancia=(e->>'instanceId')::uuid
      and g.arma=$3 and g.reliquia is not null),'{}'::jsonb)
$$;
create or replace function com13_integridade.registrar_disparo_instancia(sala uuid,instancia uuid,arma text) returns void
language plpgsql set search_path='' as $$
begin
 update com13_integridade.armas_instancia g set retornos=array(select prazo from unnest(g.retornos) prazo
   where prazo>statement_timestamp())||array[statement_timestamp()+make_interval(secs=>g.segundos_recuperacao)]
 where g.mesa=$1 and g.instancia=$2 and g.arma=$3 and g.reliquia='silas_baioneta_maculada' and g.segundos_recuperacao is not null;
 if not found then raise exception 'Vínculo sobrenatural indisponível' using errcode='PT409';end if;
end $$;
create function public.ler_municao_sobrenatural(p_mesa uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not com13_integridade.usuario_na_mesa(p_mesa,auth.uid()) then raise exception 'Mesa indisponível' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('instancia',g.instancia,'arma',g.arma,
    'inesgotavel',g.reliquia='morgan_revolveres_brasa','recuperadas',(select count(*) from unnest(g.retornos) prazo where prazo<=statement_timestamp()))),'[]')
    from com13_integridade.armas_instancia g where g.mesa=p_mesa and (public.is_mestre_da_mesa(p_mesa) or exists(select from public.fichas f where f.id=g.ficha_portadora and f.mesa_id=p_mesa and f.usuario_id=auth.uid())) and (g.reliquia='morgan_revolveres_brasa' or g.segundos_recuperacao is not null));
end $$;
revoke all on function public.ler_municao_sobrenatural(uuid) from public,anon,authenticated,service_role;
grant execute on function public.ler_municao_sobrenatural(uuid) to authenticated;

-- Identidades de campanha. Apenas a concessão do Xerife ocupa um dos exemplares.
alter table com13_integridade.armas_instancia add column exemplar integer check (exemplar between 1 and 2);
create unique index com23_reliquia_exemplar on com13_integridade.armas_instancia(mesa,reliquia,exemplar) where reliquia is not null;
create unique index com23_reliquia_arma on com13_integridade.armas_instancia(mesa,arma) where reliquia is not null;

create function com13_integridade.validar_portadores(sala uuid,cena jsonb) returns void language plpgsql set search_path='' as $$
begin
 if exists(select from com13_integridade.armas_instancia g where g.mesa=sala and g.reliquia is not null and
   (select case when g.ficha_portadora is not null then count(*)=0 else count(*)=1 and bool_and(e->>'instanceId'=g.instancia::text and coalesce(i->>'qty','1')='1') end
    from jsonb_array_elements(cena) e cross join lateral jsonb_array_elements(com13_integridade.inventario(e->'data')) i
    where i->>'id'=g.arma) is distinct from true) then raise exception 'Identidade ou portador divergente' using errcode='PT409';end if;
end $$;
create function com13_integridade.validar_portadores_cena() returns trigger language plpgsql security definer set search_path='' as $$
begin perform com13_integridade.validar_portadores(new.id,new.cena_ativa);return new;end $$;
create trigger com23_portadores before update of cena_ativa on public.mesas for each row
 when(old.cena_ativa is distinct from new.cena_ativa) execute function com13_integridade.validar_portadores_cena();

create function public.operar_reliquia(p_mesa uuid,p_op uuid,p_instancia uuid,p_mapa uuid,p_arma text,p_versao bigint,
 p_modelo text,p_exemplar integer,p_segundos integer,p_destino uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.mesas; g com13_integridade.armas_instancia; r com13_integridade.movimentos_equipamento;
 pedido jsonb:=jsonb_build_object('acao','reliquia','instancia',p_instancia,'mapa',p_mapa,'arma',p_arma,'versao',p_versao,
 'modelo',p_modelo,'exemplar',p_exemplar,'segundos',p_segundos,'destino',p_destino);
 orig int; dest int; item jsonb; itens jsonb; cena jsonb; resposta jsonb;
begin
 select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
 if not found then raise exception 'Somente o Xerife atual' using errcode='42501';end if;
 select * into r from com13_integridade.movimentos_equipamento x where x.mesa=p_mesa and x.op=p_op order by (x.ator=auth.uid()) desc limit 1;
 if found then
   if (r.ator,r.pedido) is distinct from (auth.uid(),pedido) then raise exception 'Pedido divergente' using errcode='PT409';end if;
   return r.resposta;
 end if;
 if p_op is null or exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) or
   p_versao is distinct from m.versao_cena_6b or not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa and automacao='ativa') then
   raise exception 'Operação indisponível' using errcode='PT409';end if;
 if p_modelo is null or p_modelo not in ('morgan_revolveres_brasa','silas_baioneta_maculada') or p_exemplar is null or
   (p_modelo='morgan_revolveres_brasa' and (p_segundos is not null or p_exemplar not in (1,2))) or
   (p_modelo='silas_baioneta_maculada' and (coalesce(p_segundos,0)<=0 or p_exemplar<>1)) then
   raise exception 'Exemplar ou tempo de recuperação inválido' using errcode='22023';end if;
 perform from public.mesa_tokens t where t.mesa_id=p_mesa and t.mapa_id=p_mapa and t.owner_ref=p_instancia and t.owner_type='creature' for share nowait;
 if not found then raise exception 'Portador indisponível' using errcode='PT409';end if;
 select * into strict g from com13_integridade.armas_instancia where (mesa,instancia,arma)=(p_mesa,p_instancia,p_arma) and ficha_portadora is null for update;
 cena:=m.cena_ativa;
 select (n-1)::int into strict orig from jsonb_array_elements(cena) with ordinality x(e,n) where e->>'instanceId'=p_instancia::text;
 itens:=com13_integridade.inventario(cena->orig->'data');
 select i into strict item from jsonb_array_elements(itens) i where i->>'id'=p_arma;
 if p_destino is null then
   if g.reliquia is not null or item->>'group' is distinct from 'armas' or coalesce((item->>'ammoMax')::int,0)<1 or
     (p_modelo='morgan_revolveres_brasa' and item->>'listId' is distinct from 'revolveres') then
     raise exception 'Arma incompatível ou já concedida' using errcode='PT409';end if;
   update com13_integridade.armas_instancia set reliquia=p_modelo,exemplar=p_exemplar,segundos_recuperacao=p_segundos
   where (mesa,instancia,arma)=(p_mesa,p_instancia,p_arma);
 else
   if p_destino=p_instancia or (g.reliquia,g.exemplar,g.segundos_recuperacao) is distinct from (p_modelo,p_exemplar,p_segundos) then
     raise exception 'Vínculo incompatível' using errcode='PT409';end if;
   select (n-1)::int into strict dest from jsonb_array_elements(cena) with ordinality x(e,n) where e->>'instanceId'=p_destino::text;
   perform from public.mesa_tokens t where t.mesa_id=p_mesa and t.mapa_id=p_mapa and t.owner_type='creature' and t.owner_ref=p_destino for share nowait;
   if not found then raise exception 'Destino indisponível' using errcode='PT409';end if;
   if exists(select from com13_integridade.recargas_em_combate where mesa=p_mesa and instancia=p_instancia and arma=p_arma and estado='pendente') then
     raise exception 'Recarga em andamento' using errcode='PT409';end if;
   update com13_integridade.armas_instancia set instancia=p_destino,estado=item where (mesa,instancia,arma)=(p_mesa,p_instancia,p_arma);
   cena:=jsonb_set(cena,array[orig::text,'data','inventoryItems'],(select coalesce(jsonb_agg(i order by n),'[]') from jsonb_array_elements(itens) with ordinality x(i,n) where i->>'id'<>p_arma));
   cena:=jsonb_set(cena,array[dest::text,'data','inventoryItems'],coalesce(com13_integridade.inventario(cena->dest->'data'),'[]')||jsonb_build_array(item));
   perform com13_integridade.gravar_cena_6b(p_mesa,p_mapa,p_versao,p_op,cena,null,null,null);
 end if;
 perform com13_integridade.validar_portadores(p_mesa,cena);
 resposta:=jsonb_build_object('op',p_op,'xerife',true,'arma',p_arma,'reliquia',p_modelo,'exemplar',p_exemplar,'portador',coalesce(p_destino,p_instancia),'segundos',p_segundos);
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 return resposta;
end $$;
revoke all on function com13_integridade.validar_portadores(uuid,jsonb),com13_integridade.validar_portadores_cena(),public.operar_reliquia(uuid,uuid,uuid,uuid,text,bigint,text,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.operar_reliquia(uuid,uuid,uuid,uuid,text,bigint,text,integer,integer,uuid) to authenticated;

-- A ficha usa o inventário reconhecido da COM-21. A marca privada acompanha o exemplar.
create or replace function com13_integridade.municao_inesgotavel(sala uuid,ficha uuid,arma text)
returns boolean language sql stable set search_path='' as $$
 select exists(select from com13_integridade.armas_instancia g where (g.mesa,g.ficha_portadora,g.arma)=($1,$2,$3)
   and g.reliquia='morgan_revolveres_brasa')
$$;
create or replace function com13_integridade.saldo_apos_disparo(sala uuid,ficha uuid,arma text,saldo int,capacidade int)
returns int language plpgsql set search_path='' as $$
declare g com13_integridade.armas_instancia;
begin
 if capacidade is null or capacidade<1 or saldo is null or saldo not between 0 and capacidade then
   raise exception 'Saldo inválido' using errcode='PT409';
 end if;
 select * into g from com13_integridade.armas_instancia a where (a.mesa,a.ficha_portadora,a.arma)=($1,$2,$3) for update;
 if g.reliquia='morgan_revolveres_brasa' then return saldo; end if;
 if g.segundos_recuperacao is not null then
   saldo:=least(capacidade,saldo+(select count(*) from unnest(g.retornos) p where p<=statement_timestamp()));
 end if;
 if saldo=0 then raise exception 'Munição indisponível' using errcode='PT409'; end if;
 if g.segundos_recuperacao is not null then perform com13_integridade.registrar_disparo_instancia(sala,ficha,arma);end if;
 return saldo-1;
end $$;

create function public.entregar_reliquia_ficha(p_mesa uuid,p_op uuid,p_ficha uuid,p_titular uuid,p_atualizada timestamptz,
 p_arma text,p_modelo text,p_exemplar int,p_segundos int,p_versao bigint,p_instancia uuid,p_mapa uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.mesas; f public.fichas; eq com13_integridade.equipamentos; g com13_integridade.armas_instancia;
 r com13_integridade.movimentos_equipamento; item jsonb; cena jsonb; lista jsonb; pos int; resposta jsonb;
 pedido jsonb:=jsonb_build_object('acao','entregar_reliquia','ficha',p_ficha,'titular',p_titular,'atualizada',p_atualizada,
 'arma',p_arma,'modelo',p_modelo,'exemplar',p_exemplar,'segundos',p_segundos,'versao',p_versao,'instancia',p_instancia,'mapa',p_mapa);
begin
 select * into m from public.mesas where id=p_mesa and mestre_id=auth.uid() for update nowait;
 if not found then raise exception 'Somente o Xerife atual' using errcode='42501';end if;
 select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa and usuario_id=p_titular for update nowait;
 if not found then raise exception 'Titular divergente' using errcode='42501';end if;
 perform from public.membros_mesa where mesa_id=p_mesa and usuario_id=p_titular for share nowait;
 if not found then raise exception 'Portador fora da mesa' using errcode='42501';end if;
 select * into r from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op order by (ator=auth.uid()) desc limit 1;
 if found then
   if (r.ator,r.pedido) is distinct from (auth.uid(),pedido) then raise exception 'Operação divergente' using errcode='PT409';end if;
   return r.resposta;
 end if;
 if p_op is null or p_arma is null or f.updated_at is distinct from p_atualizada or
   exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op) or
   not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa and automacao='ativa') then
   raise exception 'Operação indisponível' using errcode='PT409';end if;
 if p_modelo is null or p_exemplar is null or p_modelo not in ('morgan_revolveres_brasa','silas_baioneta_maculada')
   or (p_modelo='morgan_revolveres_brasa' and (p_exemplar not in (1,2) or p_segundos is not null))
   or (p_modelo='silas_baioneta_maculada' and (p_exemplar<>1 or coalesce(p_segundos,0)<1)) then
   raise exception 'Parâmetros inválidos' using errcode='22023';end if;
 lista:=com13_integridade.inventario(f.dados);
 if p_instancia is null then
   select * into strict eq from com13_integridade.equipamentos where mesa=p_mesa and arma=p_arma and ficha=p_ficha and not retirado for update;
   select i into strict item from jsonb_array_elements(lista) i where i->>'id'=p_arma;
   if eq.versao is distinct from p_versao or com13_integridade.estado_equipamento(item) is distinct from com13_integridade.estado_equipamento(eq.estado)
     or item->>'group' is distinct from 'armas' or coalesce((item->>'ammoMax')::int,0)<=0 or coalesce((item->>'qty')::int,1)<>1
     or (p_modelo='morgan_revolveres_brasa' and item->>'listId' is distinct from 'revolveres') then
     raise exception 'Arma incompatível' using errcode='PT409';end if;
   insert into com13_integridade.armas_instancia(mesa,instancia,ficha_portadora,arma,estado,reliquia,exemplar,segundos_recuperacao)
     values(p_mesa,f.id,f.id,p_arma,item,p_modelo,p_exemplar,p_segundos);
   perform com13_integridade.validar_portadores(p_mesa,m.cena_ativa);
 else
   if p_versao is distinct from m.versao_cena_6b or exists(select from jsonb_array_elements(lista) i where i->>'id'=p_arma)
     or exists(select from com13_integridade.recargas_em_combate where mesa=p_mesa and instancia=p_instancia and arma=p_arma and estado='pendente') then
     raise exception 'Estado de origem ou destino divergente' using errcode='PT409';end if;
   perform from public.mesa_tokens where mesa_id=p_mesa and mapa_id=p_mapa and owner_type='creature' and owner_ref=p_instancia for share nowait;
   if not found then raise exception 'Representação indisponível' using errcode='PT409';end if;
   select * into strict g from com13_integridade.armas_instancia where (mesa,instancia,arma)=(p_mesa,p_instancia,p_arma)
     and ficha_portadora is null for update;
   if (g.reliquia,g.exemplar,g.segundos_recuperacao) is distinct from (p_modelo,p_exemplar,p_segundos) then
     raise exception 'Procedência divergente' using errcode='PT409';end if;
   cena:=m.cena_ativa;
   select (n-1)::int into strict pos from jsonb_array_elements(cena) with ordinality x(e,n) where e->>'instanceId'=p_instancia::text;
   select i into strict item from jsonb_array_elements(com13_integridade.inventario(cena->pos->'data')) i where i->>'id'=p_arma;
   update com13_integridade.armas_instancia set ficha_portadora=f.id,instancia=f.id,estado=item where (mesa,instancia,arma)=(p_mesa,p_instancia,p_arma);
   insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(p_mesa,p_arma,f.id,item);
   cena:=jsonb_set(cena,array[pos::text,'data','inventoryItems'],(select coalesce(jsonb_agg(i order by n),'[]')
     from jsonb_array_elements(com13_integridade.inventario(cena->pos->'data')) with ordinality x(i,n) where i->>'id'<>p_arma));
   perform com13_integridade.gravar_cena_6b(p_mesa,p_mapa,p_versao,p_op,cena,null,null,null);
   update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',lista||jsonb_build_array(item)),updated_at=now() where id=f.id;
 end if;
 resposta:=jsonb_build_object('op',p_op,'xerife',true,'portador',f.id,'titular',f.usuario_id,'arma',p_arma,'reliquia',p_modelo,'exemplar',p_exemplar);
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta) values(p_mesa,p_op,auth.uid(),pedido,resposta);
 return resposta;
end $$;
revoke all on function public.entregar_reliquia_ficha(uuid,uuid,uuid,uuid,timestamptz,text,text,int,int,bigint,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.entregar_reliquia_ficha(uuid,uuid,uuid,uuid,timestamptz,text,text,int,int,bigint,uuid,uuid) to authenticated;

-- A fronteira de instalação evita aceitar como novo um comando antigo de combate ainda vivo.
-- A adesão posterior também exige combate encerrado em proteger_transicao_protocolo.
do $fronteira$
begin
  if exists(select from public.mesas m join com13_integridade.mesas_6b_ativo a on a.mesa_id=m.id
    where m.combate_ativo->>'ativo'='true') then raise exception 'Encerre o combate aderente antes da instalação' using errcode='PT409'; end if;
end $fronteira$;

commit;
