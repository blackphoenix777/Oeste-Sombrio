-- PLAT-02 A | Candidata única, posterior à unidade B da COM-22A.
-- Revisão local. Não inclui provisionamento, timestamp CLI ou alteração da publicação.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '3s';

do $pre$
begin
  if current_user<>'postgres' or current_setting('server_version_num')::int/10000<>17
     or (select count(*) from pg_catalog.pg_publication_tables where pubname='supabase_realtime')<>9
     or not exists(select from pg_proc where oid='com13_integridade.verificar_origem_ficha()'::regprocedure
                   and prosecdef and proowner='postgres'::regrole and prorettype='trigger'::regtype)
     or exists (select from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
             where n.nspname in ('public','com13_integridade') and left(p.proname,7)='plat02_')
     or exists (select from pg_catalog.pg_publication_tables where schemaname='public' and tablename='fichas')
     or not exists (select from pg_catalog.pg_publication_tables where pubname='supabase_realtime'
                    and schemaname='public' and tablename='mesa_combate_sinais'
                    and rowfilter is null and cardinality(attnames)=2
                    and 'mesa_id'=any(attnames) and 'revisao'=any(attnames))
     or exists (select from com13_integridade.movimentos_equipamento where pedido->>'acao'='plat02_stash')
  then raise exception 'PLAT02_BASE_INCOMPATIVEL'; end if;
end $pre$;

-- Ausência da linha = nunca provisionada. Pausar não apaga a linha nem remove as guardas.
create table com13_integridade.stash_controle (
  mesa uuid primary key references public.mesas(id) on delete restrict,
  habilitado boolean not null default false,
  liberado boolean not null default false,
  versao_acesso bigint not null default 1 check (versao_acesso>0),
  revisao_estoque bigint not null default 0 check (revisao_estoque>=0),
  conferencia uuid not null unique,
  provisionado_em timestamptz not null default clock_timestamp(),
  check (habilitado or not liberado)
);
alter table com13_integridade.stash_controle enable row level security;
revoke all on com13_integridade.stash_controle from public,anon,authenticated,service_role;

alter table com13_integridade.equipamentos add column em_stash boolean not null default false,
  add constraint plat02_local_exclusivo check (not em_stash or
    (ficha is null and not retirado and (estado->>'id') is not distinct from arma
     and coalesce((estado->>'qty')::integer,1)>0 and versao>0));
create index plat02_estoque on com13_integridade.equipamentos(mesa,arma) where em_stash;
create index plat02_historico on com13_integridade.movimentos_equipamento(mesa,instante desc,op desc)
  where pedido->>'acao'='plat02_stash';

create function com13_integridade.plat02_quantidade(i jsonb) returns integer
language plpgsql immutable security invoker set search_path='' as $q$
begin
  if jsonb_typeof(i) is distinct from 'object' or jsonb_typeof(i->'id') is distinct from 'string'
     or jsonb_typeof(i->'name') is distinct from 'string'
     or nullif(btrim(i->>'id'),'') is null or nullif(btrim(i->>'name'),'') is null
     or (i ? 'qty' and (jsonb_typeof(i->'qty') is distinct from 'number'
                        or (i->>'qty') !~ '^[1-9][0-9]{0,9}$'))
  then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;
  return coalesce((i->>'qty')::integer,1);
exception when numeric_value_out_of_range then
  raise exception 'QUANTIDADE_INVALIDA' using errcode='22023';
end $q$;

-- Compara a projeção final, inclusive após preservação de recibos e UPSERT.
-- O registro privado é autoridade. Nenhum campo da ficha desliga esta guarda.
create function com13_integridade.plat02_conferir(f public.fichas) returns void
language plpgsql security invoker set search_path='' as $check$
declare itens jsonb:=com13_integridade.inventario(f.dados); i jsonb;
begin
  if jsonb_typeof(f.dados) is distinct from 'object'
     or (f.dados ? 'inventoryItems' and jsonb_typeof(f.dados->'inventoryItems') is distinct from 'array')
     or (not (f.dados ? 'inventoryItems') and nullif(btrim(f.dados->>'inventario'),'') is not null)
     or exists(select from jsonb_array_elements(itens) j group by j->>'id' having count(*)>1)
  then raise exception 'INVENTARIO_AMBIGUO' using errcode='PT409'; end if;
  for i in select value from jsonb_array_elements(itens) loop
    perform com13_integridade.plat02_quantidade(i);
    if coalesce(i->>'storageLocation','solto') not in ('solto','mochila','alforge')
    then raise exception 'LOCAL_PESSOAL_INVALIDO' using errcode='PT409'; end if;
    if not exists(select from com13_integridade.equipamentos e
       where e.mesa=f.mesa_id and e.arma=i->>'id' and e.ficha=f.id and not e.em_stash
         and not e.retirado and e.estado->>'id'=e.arma
         and com13_integridade.estado_equipamento(e.estado)=com13_integridade.estado_equipamento(i))
    then raise exception 'CUSTODIA_DIVERGENTE' using errcode='PT409'; end if;
  end loop;
  if exists(select from com13_integridade.equipamentos e where e.ficha=f.id and
      (e.mesa<>f.mesa_id or (not e.retirado and not exists
        (select from jsonb_array_elements(itens) j where j->>'id'=e.arma))))
  then raise exception 'INVENTARIO_DESATUALIZADO' using errcode='PT409'; end if;
end $check$;

-- Reutiliza o ramo único de procedência da COM-21. Somente o cálculo econômico
-- de 1246–1288 permanece condicionado a mesas_com18. Falha fechada se mudou a base.
do $origem$
declare
  alvo regprocedure:='com13_integridade.verificar_origem_ficha()'::regprocedure;
  ddl text:=pg_get_functiondef(alvo);
  inicio text:='if new.mesa_id is null or not exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then return new; end if;';
  fim text:='perform from public.mesas where id=new.mesa_id for share nowait;';
begin
  if array_length(string_to_array(ddl,inicio),1) is distinct from 2
     or array_length(string_to_array(ddl,fim),1) is distinct from 2
     or strpos(ddl,inicio)>=strpos(ddl,fim) or strpos(ddl,'com13_integridade.stash_controle')<>0
  then raise exception 'PLAT02_ORIGEM_INCOMPATIVEL'; end if;
  ddl:=replace(ddl,inicio,$split$if new.mesa_id is null then return new; end if;
 if not exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then
   if not exists(select from com13_integridade.stash_controle where mesa=new.mesa_id) then return new; end if;
 else$split$);
  execute replace(ddl,fim,'end if; '||fim);
end $origem$;

create function com13_integridade.plat02_ficha() returns trigger
language plpgsql security definer set search_path='' as $guard$
declare anterior uuid; destino uuid; sala uuid;
begin
  if tg_op<>'INSERT' then anterior:=old.mesa_id; end if;
  if tg_op<>'DELETE' then destino:=new.mesa_id; end if;
  for sala in select c.mesa from com13_integridade.stash_controle c
              where c.mesa in (anterior,destino) order by c.mesa loop
    -- Escritores que já detêm a ficha não esperam em ordem inversa.
    perform from public.mesas m where m.id=sala for share nowait;
    if not found then raise exception 'MESA_INDISPONIVEL' using errcode='PT409'; end if;
    if tg_when='BEFORE' and anterior=sala and (tg_op='DELETE' or destino is distinct from anterior) then
      if exists(select from com13_integridade.equipamentos where ficha=old.id)
         or jsonb_array_length(com13_integridade.inventario(old.dados))>0
         or exists(select from public.itens_entregues_pendentes where ficha_id=old.id and not entregue)
         or exists(select from com13_integridade.recargas_em_combate where ficha=old.id and estado='pendente')
         or exists(select from com13_integridade.intencoes_reacao where mesa=sala
           and (entidade=old.id or entidade_alvo=old.id) and resolucao is null)
         or exists(select from com13_integridade.operacoes_luneta where ficha_id=old.id and transacao_pendente is not null)
         or exists(select from com13_integridade.movimentos_equipamento r where r.mesa=sala
            and (r.pedido->>'ficha'=old.id::text or r.pedido#>>'{detalhes,destino}'=old.id::text
              or r.pedido#>>'{stash,personagem}'=old.id::text))
      then raise exception 'FICHA_COM_CUSTODIA_OU_OPERACAO' using errcode='PT409'; end if;
    end if;
    if destino=sala and tg_when='AFTER' then
      if tg_op='UPDATE' and (new.id,new.usuario_id) is distinct from (old.id,old.usuario_id)
      then raise exception 'TITULARIDADE_IMUTAVEL' using errcode='42501'; end if;
      perform com13_integridade.plat02_conferir(new);
    end if;
  end loop;
  if tg_op='DELETE' then return old; end if;
  return new;
end $guard$;
create trigger plat02_saida before delete or update of mesa_id on public.fichas
 for each row execute function com13_integridade.plat02_ficha();
create trigger zz_plat02_projecao after insert or update on public.fichas
 for each row execute function com13_integridade.plat02_ficha();

-- Registro de entrega não é depósito. Serializar emissão mesmo fora da COM-18.
create function com13_integridade.plat02_entrega() returns trigger
language plpgsql security definer set search_path='' as $delivery$
begin
  if exists(select from com13_integridade.stash_controle where mesa=new.mesa_id) then
    perform com13_integridade.bloquear_ator_combate(new.mesa_id);
    if not exists(select from public.mesas where id=new.mesa_id and mestre_id=auth.uid())
    then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
    perform from public.membros_mesa where mesa_id=new.mesa_id and usuario_id=new.destinatario_user_id for share nowait;
    if not found then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
    perform from public.fichas where id=new.ficha_id and mesa_id=new.mesa_id and usuario_id=new.destinatario_user_id for share nowait;
    if not found or (exists(select from com13_integridade.equipamentos where mesa=new.mesa_id and arma=new.id::text)
        and not exists(select from public.itens_entregues_pendentes d where d.id=new.id and d.mesa_id=new.mesa_id
          and d.ficha_id=new.ficha_id and d.destinatario_user_id=new.destinatario_user_id
          and d.quantidade=new.quantidade and d.item_data=new.item_data))
    then raise exception 'ENTREGA_INCOMPATIVEL' using errcode='PT409'; end if;
  end if;
  return new;
end $delivery$;
create trigger plat02_entrega before insert on public.itens_entregues_pendentes
 for each row execute function com13_integridade.plat02_entrega();

-- Autoridade nas leituras. Escritores adicionalmente serializam pela linha da mesa.
create function com13_integridade.plat02_autorizar(sala uuid, exclusivo boolean)
returns public.mesas language plpgsql stable security invoker set search_path='' as $auth$
declare m public.mesas;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false'
  then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
  select * into m from public.mesas where id=sala;
  if not found or (m.mestre_id is distinct from auth.uid() and (exclusivo or not exists(
    select from public.membros_mesa where mesa_id=sala and usuario_id=auth.uid())))
  then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
  return m;
end $auth$;

create function com13_integridade.plat02_combate(d jsonb) returns boolean
language sql immutable security invoker set search_path='' as $combat$
  select case when d is null or d='null'::jsonb then false
              when d->'ativo'='false'::jsonb then false else true end
$combat$;

-- O aviso contém somente a chave da mesa e a revisão. A agrupa produtores no mesmo xid.
create function com13_integridade.plat02_sinal(sala uuid) returns void
language plpgsql security invoker set search_path='' as $signal$
begin
  if exists(select from com13_integridade.com22a_ultima_revisao
            where mesa_id=sala and transacao=pg_current_xact_id()) then return; end if;
  perform from public.mesa_combate_sinais where mesa_id=sala for no key update nowait;
  insert into public.mesa_combate_sinais as s(mesa_id) values(sala)
    on conflict(mesa_id) do update set revisao=s.revisao+1;
end $signal$;

-- Sem chave "ficha" na raiz do pedido. O histórico antigo do painel não inclui
-- estas entradas. Recibo de autor mínimo, detalhes da auditoria somente no pedido.
create function com13_integridade.plat02_registrar(sala uuid, operacao uuid, dados jsonb,
  recibo jsonb, exclusivo boolean) returns void
language plpgsql security invoker set search_path='' as $log$
begin
  if exists(select from com13_integridade.transicoes_automacao where mesa=sala and op=operacao)
    or exists(select from com13_integridade.movimentos_equipamento where mesa=sala and op=operacao)
  then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
  insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta,instante)
    values(sala,operacao,coalesce(auth.uid(),'00000000-0000-0000-0000-000000000000'::uuid),
      jsonb_build_object('acao','plat02_stash','stash',dados),
      recibo||jsonb_build_object('xerife',exclusivo),clock_timestamp());
  perform com13_integridade.plat02_sinal(sala);
end $log$;

-- Somente administração, executado no futuro antes da primeira habilitação e da retomada.
-- A aprovação humana dos escritores externos não substitui as provas de catálogo.
create function com13_integridade.plat02_precondicoes() returns void
language plpgsql security invoker set search_path='' as $checks$
begin
  if exists (
    select from (values
      ('public.fichas'::regclass,'com21_origem_ficha'),
      ('public.fichas'::regclass,'com21_municao_confirmada'),
      ('public.fichas'::regclass,'com22a_identidade'),
      ('public.fichas'::regclass,'com22a_ficha_edicao'),
      ('public.fichas'::regclass,'plat02_saida'),
      ('public.fichas'::regclass,'zz_plat02_projecao'),
      ('public.mesas'::regclass,'plat02_transicao'),
      ('public.itens_entregues_pendentes'::regclass,'plat02_entrega'),
      ('public.mesa_combate_sinais'::regclass,'com22a_agrupar_revisao'),
      ('public.mesa_combate_sinais'::regclass,'com22a_primeira_revisao'),
      ('com13_integridade.equipamentos'::regclass,'plat02_custodia')
    ) as esperado(rel,nome) where not exists(
      select from pg_trigger t where t.tgrelid=esperado.rel and t.tgname=esperado.nome
        and t.tgenabled in ('O','A')))
    or not exists(select from pg_proc where oid='com13_integridade.verificar_origem_ficha()'::regprocedure
                  and strpos(prosrc,'com13_integridade.stash_controle')>0 and prosecdef)
    or exists(select from pg_publication_tables where (schemaname='public' and tablename='fichas')
       or (schemaname='com13_integridade' and tablename in ('equipamentos','movimentos_equipamento','stash_controle')))
    or exists(select from pg_class where oid in ('public.fichas'::regclass,
       'public.mesa_combate_sinais'::regclass,'com13_integridade.stash_controle'::regclass,
       'com13_integridade.equipamentos'::regclass,'com13_integridade.movimentos_equipamento'::regclass)
       and not relrowsecurity)
  then raise exception 'GUARDAS_NAO_CONFIRMADAS' using errcode='55000'; end if;
end $checks$;

-- Administração fora da Data API. O pacote revisado é produzido fora desta função.
-- Contém somente o mapa de fichas/identidades e as fotografias pessoais conferidas.
-- Não há criação automática de estoque, nem backfill em massa.
create function com13_integridade.plat02_provisionar(
  sala uuid, conferencia_id uuid, revisado jsonb, com18_conferida boolean,
  sem_fonte_anterior boolean, escritores_homologados boolean)
returns void language plpgsql security invoker set search_path='' as $provision$
declare m public.mesas; f public.fichas; i jsonb; visto jsonb:='{}'::jsonb;
begin
  if current_user<>'postgres' or conferencia_id is null or sem_fonte_anterior is not true
     or escritores_homologados is not true or jsonb_typeof(revisado) is distinct from 'object'
  then raise exception 'CONFERENCIA_OBRIGATORIA' using errcode='42501'; end if;
  perform com13_integridade.plat02_precondicoes();
  select * into strict m from public.mesas where id=sala for update nowait;
  if com13_integridade.plat02_combate(m.combate_ativo)
     or exists(select from com13_integridade.stash_controle where mesa=sala)
     or com18_conferida is distinct from (exists(select from com13_integridade.mesas_com18 where mesa=sala))
     or exists(select from com13_integridade.equipamentos where mesa=sala and
       (em_stash or ficha is null or versao<1 or estado->>'id' is distinct from arma))
     or exists(select from public.itens_entregues_pendentes where mesa_id=sala and not entregue)
     or exists(select from com13_integridade.recargas_em_combate where mesa=sala and estado='pendente')
     or exists(select from public.mesa_tokens t join public.fichas z on z.id=t.owner_ref
       where t.mesa_id=sala and t.owner_type='player' and z.mesa_id is distinct from sala)
  then raise exception 'MESA_NAO_CONCILIADA' using errcode='PT409'; end if;

  perform from public.membros_mesa where mesa_id=sala order by usuario_id for share nowait;
  perform from public.fichas where mesa_id=sala order by id for update nowait;
  perform from com13_integridade.equipamentos where mesa=sala order by arma for update nowait;
  if exists(select from com13_integridade.equipamentos q where q.mesa=sala and not exists(
       select from public.fichas z where z.id=q.ficha and z.mesa_id=sala))
  then raise exception 'VINCULO_INCOERENTE' using errcode='PT409'; end if;
  for f in select * from public.fichas where mesa_id=sala order by id loop
    if f.usuario_id is null or not com13_integridade.usuario_na_mesa(sala,f.usuario_id)
       or exists(select from com13_integridade.operacoes_luneta where ficha_id=f.id and transacao_pendente is not null)
    then raise exception 'VINCULO_INCOERENTE' using errcode='PT409'; end if;
    visto:=visto||jsonb_build_object(f.id::text,jsonb_build_object('titular',f.usuario_id,
                'itens',com13_integridade.inventario(f.dados)));
  end loop;
  if revisado<>visto then raise exception 'CONFERENCIA_DESATUALIZADA' using errcode='PT409'; end if;

  -- Reconhece apenas os IDs explicitamente conferidos na ficha original.
  -- Nenhuma entrada pessoal muda de dono ou passa ao estoque.
  for f in select * from public.fichas where mesa_id=sala order by id loop
    for i in select value from jsonb_array_elements(com13_integridade.inventario(f.dados)) loop
      perform com13_integridade.plat02_quantidade(i);
      perform 1 from com13_integridade.equipamentos where mesa=sala and arma=i->>'id';
      if not found then
        insert into com13_integridade.equipamentos(mesa,arma,ficha,estado)
          values(sala,i->>'id',f.id,i);
        perform com13_integridade.plat02_registrar(sala,gen_random_uuid(),
          jsonb_build_object('tipo','conferencia','personagem',f.id,'item',i->>'id','referencia',conferencia_id),
          jsonb_build_object('situacao','conferido'),true);
      end if;
    end loop;
    perform com13_integridade.plat02_conferir(f);
  end loop;
  insert into com13_integridade.stash_controle(mesa,conferencia,habilitado)
    values(sala,conferencia_id,true);
  perform com13_integridade.plat02_registrar(sala,gen_random_uuid(),
    jsonb_build_object('tipo','provisionar','referencia',conferencia_id,'liberado',false),
    jsonb_build_object('versaoAcesso',1),true);
end $provision$;

-- Toda mudança automática compartilha a trava já adquirida pelo UPDATE da mesa.
-- Combate muda a época dos pedidos, sem cancelar a permissão narrativa.
create function com13_integridade.plat02_transicao() returns trigger
language plpgsql security definer set search_path='' as $transition$
declare c com13_integridade.stash_controle;
  mapa boolean:=old.mapa_ativo_jogadores_id is distinct from new.mapa_ativo_jogadores_id;
  troca boolean:=old.mestre_id is distinct from new.mestre_id;
  ativo boolean:=com13_integridade.plat02_combate(new.combate_ativo);
begin
  if not mapa and not troca and ativo=com13_integridade.plat02_combate(old.combate_ativo) then return null; end if;
  update com13_integridade.stash_controle
     set liberado=liberado and not (mapa or troca),versao_acesso=versao_acesso+1
     where mesa=new.id returning * into c;
  if found then
    perform com13_integridade.plat02_registrar(new.id,gen_random_uuid(),
      jsonb_build_object('tipo','transicao','mudouMapa',mapa,'mudouXerife',troca,
        'combate',ativo,'liberado',c.liberado),
      jsonb_build_object('versaoAcesso',c.versao_acesso),true);
  end if;
  return null;
end $transition$;
create trigger plat02_transicao after update on public.mesas
 for each row when (old.mapa_ativo_jogadores_id is distinct from new.mapa_ativo_jogadores_id
    or old.mestre_id is distinct from new.mestre_id or old.combate_ativo is distinct from new.combate_ativo)
 execute function com13_integridade.plat02_transicao();

-- Pausa reversível sem descarte. Retomar exige outra conferência, nunca reabre.
create function com13_integridade.plat02_disponibilidade(sala uuid, ativar boolean,
    conferencia_id uuid, revisao bigint, com18_conferida boolean, compatibilidade_confirmada boolean)
returns void language plpgsql security invoker set search_path='' as $availability$
declare c com13_integridade.stash_controle; f public.fichas;
begin
  if current_user<>'postgres' or ativar is null or conferencia_id is null
  then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
  perform from public.mesas where id=sala for update nowait;
  select * into strict c from com13_integridade.stash_controle where mesa=sala for update nowait;
  if c.versao_acesso is distinct from revisao or c.habilitado=ativar
  then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  if ativar then
    perform com13_integridade.plat02_precondicoes();
    if compatibilidade_confirmada is not true or com18_conferida is distinct from
        (exists(select from com13_integridade.mesas_com18 where mesa=sala))
       or exists(select from com13_integridade.equipamentos e where e.mesa=sala and not e.em_stash
                 and not (e.ficha is null and e.retirado and e.estado->>'qty'='0'
                   and exists(select from com13_integridade.movimentos_equipamento r where r.mesa=sala
                     and r.pedido->>'acao'='plat02_stash' and r.pedido#>>'{stash,origem}'=e.arma
                     and r.pedido#>>'{stash,restante}'='0' and r.pedido#>>'{stash,versaoFinal}'=e.versao::text))
                 and not exists(select from public.fichas z where z.id=e.ficha and z.mesa_id=sala))
    then raise exception 'MESA_NAO_CONCILIADA' using errcode='PT409'; end if;
    for f in select * from public.fichas where mesa_id=sala order by id for update nowait loop
      perform com13_integridade.plat02_conferir(f);
    end loop;
  end if;
  update com13_integridade.stash_controle set habilitado=ativar,liberado=false,
    versao_acesso=versao_acesso+1,conferencia=conferencia_id where mesa=sala returning * into c;
  perform com13_integridade.plat02_registrar(sala,gen_random_uuid(),
    jsonb_build_object('tipo','disponibilidade','habilitado',ativar,'liberado',false,'referencia',conferencia_id),
    jsonb_build_object('versaoAcesso',c.versao_acesso),true);
end $availability$;

-- Uma consulta de estado e estoque na mesma fotografia. Não revelar titular,
-- ficha de origem, recibos, anotações, dados livres ou o JSON de uma ficha.
create function public.plat02_ler_stash(p_mesa uuid,p_ficha uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $read$
declare m public.mesas; c com13_integridade.stash_controle; f public.fichas;
  estoque jsonb; pessoais jsonb; ativo boolean;
begin
  m:=com13_integridade.plat02_autorizar(p_mesa,false);
  select * into c from com13_integridade.stash_controle where mesa=p_mesa;
  if not found or not c.habilitado then return jsonb_build_object('habilitado',false); end if;
  ativo:=com13_integridade.plat02_combate(m.combate_ativo);
  if p_ficha is not null then
    select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa and usuario_id=auth.uid();
    if not found then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('id',e.arma,'versao',e.versao) order by e.arma),'[]'::jsonb)
      into pessoais from com13_integridade.equipamentos e
      where e.mesa=p_mesa and e.ficha=f.id and not e.em_stash and not e.retirado;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',e.arma,'nome',e.estado->>'name',
          'quantidade',com13_integridade.plat02_quantidade(e.estado),'versao',e.versao,
          'grupo',e.estado->>'group','lista',e.estado->>'listId','melhorado',e.estado->'upgraded',
          'municao',e.estado->'ammoCurrent','capacidade',e.estado->'ammoMax') order by e.arma),'[]'::jsonb)
    into estoque from com13_integridade.equipamentos e where e.mesa=p_mesa and e.em_stash;
  return jsonb_build_object('habilitado',true,'liberado',c.liberado,'combate',ativo,
    'acessoEfetivo',c.liberado and not ativo,'xerife',m.mestre_id=auth.uid(),
    'versaoAcesso',c.versao_acesso,'revisaoEstoque',c.revisao_estoque,'estoque',estoque,
    'pessoais',pessoais,'fichaAtualizada',f.updated_at);
end $read$;

create function public.plat02_historico(p_mesa uuid,p_limite int default 30,
    p_antes timestamptz default null,p_antes_op uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $history$
declare linhas jsonb;
begin
  perform com13_integridade.plat02_autorizar(p_mesa,true);
  if p_limite is null or p_limite not between 1 and 100 or (p_antes is null)<>(p_antes_op is null)
  then raise exception 'PAGINA_INVALIDA' using errcode='22023'; end if;
  if not exists(select from com13_integridade.stash_controle where mesa=p_mesa)
  then raise exception 'NAO_HABILITADO' using errcode='55000'; end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.instante desc,r.op desc),'[]'::jsonb) into linhas
  from (select op,instante,nullif(ator,'00000000-0000-0000-0000-000000000000'::uuid) as responsavel,
      pedido->'stash' as evento,resposta->'versaoAcesso' as acesso,resposta->'revisaoEstoque' as estoque
    from com13_integridade.movimentos_equipamento where mesa=p_mesa and pedido->>'acao'='plat02_stash'
      and (p_antes is null or (instante,op)<(p_antes,p_antes_op))
    order by instante desc,op desc limit p_limite) r;
  return linhas;
end $history$;

-- Consulta sem encerramento. Para fechar a corrida de um pedido em trânsito,
-- o autor pode solicitar o marcador terminal da COM-21 sob a trava da mesa.
create function public.plat02_recibo(p_mesa uuid,p_op uuid,p_encerrar boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $receipt$
declare r com13_integridade.movimentos_equipamento; m public.mesas;
begin
  if p_op is null or p_encerrar is null then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
  perform com13_integridade.bloquear_ator_combate(p_mesa);
  m:=com13_integridade.plat02_autorizar(p_mesa,false);
  if not exists(select from com13_integridade.stash_controle where mesa=p_mesa)
  then raise exception 'NAO_HABILITADO' using errcode='55000'; end if;
  select * into r from com13_integridade.movimentos_equipamento
   where mesa=p_mesa and op=p_op and ator=auth.uid();
  if found then
    if r.pedido->>'acao'='encerrado' then return jsonb_build_object('op',p_op,'situacao','encerrado'); end if;
    if r.pedido->>'acao' is distinct from 'plat02_stash'
    then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
    if ((r.resposta->>'xerife')::boolean and m.mestre_id is distinct from auth.uid()) or
       (r.pedido#>>'{stash,personagem}' is not null and not exists(select from public.fichas f
         where f.id::text=r.pedido#>>'{stash,personagem}' and f.mesa_id=p_mesa and f.usuario_id=auth.uid()))
    then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
    return r.resposta-'xerife';
  end if;
  if p_encerrar then
    if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op)
      or exists(select from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op)
    then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
    return public.reconciliar_equipamento(p_mesa,p_op);
  end if;
  return jsonb_build_object('op',p_op,'situacao','desconhecido');
end $receipt$;

create function public.plat02_acesso(p_mesa uuid,p_op uuid,p_acao text,p_versao bigint)
returns jsonb language plpgsql security definer set search_path='' as $access$
declare c com13_integridade.stash_controle; r com13_integridade.movimentos_equipamento;
  pedido jsonb; resposta jsonb;
begin
  perform com13_integridade.bloquear_ator_combate(p_mesa);
  perform com13_integridade.plat02_autorizar(p_mesa,true);
  if p_op is null or p_acao is null or p_acao not in ('liberar','bloquear','encerrar_sessao_narrativa')
     or p_versao is null or p_versao<1 then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
  pedido:=jsonb_build_object('tipo',p_acao,'versaoEsperada',p_versao,'liberado',p_acao='liberar');
  select * into c from com13_integridade.stash_controle where mesa=p_mesa for update nowait;
  select * into r from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op
    order by (ator=auth.uid()) desc limit 1;
  if found then
    if r.ator<>auth.uid() or r.pedido->>'acao' is distinct from 'plat02_stash'
       or r.pedido->'stash' is distinct from pedido
    then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
    return r.resposta-'xerife';
  end if;
  if c.habilitado is not true then raise exception 'NAO_HABILITADO' using errcode='55000'; end if;
  if c.versao_acesso<>p_versao then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  update com13_integridade.stash_controle set liberado=(p_acao='liberar'),versao_acesso=versao_acesso+1
    where mesa=p_mesa returning * into c;
  resposta:=jsonb_build_object('op',p_op,'situacao','confirmado','versaoAcesso',c.versao_acesso,
               'liberado',c.liberado,'revisaoEstoque',c.revisao_estoque);
  perform com13_integridade.plat02_registrar(p_mesa,p_op,pedido,resposta,true);
  return resposta;
end $access$;

-- Estados sem representação inequívoca não atravessam a fronteira de custódia.
create function com13_integridade.plat02_disponivel(e com13_integridade.equipamentos,i jsonb)
returns void language plpgsql security invoker set search_path='' as $free$
begin
  if e.retirado or i->>'id' is distinct from e.arma or e.estado->>'id' is distinct from e.arma
     or com13_integridade.estado_equipamento(i) is distinct from com13_integridade.estado_equipamento(e.estado)
     or coalesce(i->>'equipped','false')<>'false'
     or (i-array['id','name','qty','group','listId','equipped','storageLocation','attrs',
        'originalAttrs','upgraded','ammoCurrent','ammoMax','autoReloadCount','slotCategory','slotCategories',
        'lastWeaponRoll','lastWeaponRollText','lastRangedRollText','lastMeleeRollText'])<>'{}'::jsonb
     or e.em_stash is distinct from (coalesce(i->>'storageLocation','solto')='stash')
     or com13_integridade.metadados_item(i)<>'{}'::jsonb
     or coalesce(i->>'scopeAttached','false')<>'false'
     or coalesce(i->>'lunetaAcoplada','false')<>'false'
     or i->>'listId'='animais'
     -- Algumas representações pessoais não têm contador de carga. Só aceitar
     -- a ausência do par inteiro em listas sem carga e sem capacidade positiva.
     or (i->>'group'='armas' and not (
          coalesce(i->>'listId','') in ('armas_corpo_a_corpo','municoes','municoes_alquimicas')
          and not (i ?| array['ammoCurrent','ammoMax'])
          and coalesce(i->>'autoReloadCount','0')='0' and not e.carregador_automatico
          and coalesce(i#>>'{attrs,tambor}','') !~ '[0-9]'
          and coalesce(i#>>'{attrs,municao}','') !~ '[0-9]'
        ) and (
          coalesce(i->>'ammoCurrent','') !~ '^[0-9]{1,9}$' or coalesce(i->>'ammoMax','') !~ '^[0-9]{1,9}$'
          or (i->>'ammoCurrent')::numeric>(i->>'ammoMax')::numeric
          or coalesce(i->>'autoReloadCount','0') !~ '^[0-9]{1,9}$'))
     or exists(select from com13_integridade.armas_instancia a where a.mesa=e.mesa and a.arma=e.arma)
     or exists(select from com13_integridade.recargas_em_combate q where q.mesa=e.mesa
                and q.arma=e.arma and q.estado='pendente')
     or exists(select from public.itens_entregues_pendentes d where d.mesa_id=e.mesa
                and d.id::text=e.arma and not d.entregue)
     or exists(select from com13_integridade.movimentos_equipamento o
        join public.fichas src on src.id=e.ficha and src.mesa_id=e.mesa
        join public.fichas dst on dst.id::text=o.pedido#>>'{detalhes,destino}' and dst.mesa_id=e.mesa
        where o.mesa=e.mesa and o.pedido->>'acao' in ('oferecer','oferecer_xerife')
          and o.pedido->>'arma'=e.arma and o.pedido->>'ficha'=e.ficha::text
          and o.pedido->>'versao'=e.versao::text and o.resposta->'item'=jsonb_strip_nulls(i)
          and o.resposta->'origemAtualizada' is not distinct from to_jsonb(src.updated_at)
          and o.resposta->'destinoAtualizado' is not distinct from to_jsonb(dst.updated_at))
  then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;
end $free$;

-- A linha coletiva nunca é alterada por uma rota legada. Prova interna da
-- transação e da versão de origem, sem confiar em GUC ou campo do cliente.
create function com13_integridade.plat02_proteger_equipamento() returns trigger
language plpgsql security definer set search_path='' as $custody$
declare anterior boolean:=false; sala uuid; identidade text;
begin
  if tg_op<>'INSERT' then
    anterior:=old.em_stash;
    if tg_op='DELETE' or (new.mesa,new.arma) is distinct from (old.mesa,old.arma) then
      if exists(select from com13_integridade.stash_controle where mesa=old.mesa)
      then raise exception 'IDENTIDADE_PROTEGIDA' using errcode='PT409'; end if;
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  sala:=new.mesa; identidade:=new.arma;
  if anterior or new.em_stash then
    if not exists(select from com13_integridade.movimentos_equipamento r
      where r.mesa=sala and r.ator=auth.uid() and r.tx=pg_current_xact_id()
        and r.pedido->>'acao'='plat02_stash'
        and r.pedido#>>'{stash,tipo}' in ('depositar','retirar')
        and (r.pedido#>>'{stash,origem}'=identidade and
             r.pedido#>>'{stash,versaoFinal}'=new.versao::text
          or r.pedido#>>'{stash,destino}'=identidade and
             r.pedido#>>'{stash,versaoFinalDestino}'=new.versao::text))
    then raise exception 'CUSTODIA_PROTEGIDA' using errcode='PT409'; end if;
  end if;
  return new;
end $custody$;
create trigger plat02_custodia before insert or update or delete on com13_integridade.equipamentos
 for each row execute function com13_integridade.plat02_proteger_equipamento();

-- Uma única fronteira de escrita, duas direções. Destino pessoal inicial "solto",
-- como no aceite da COM-21. Movimentos de recipiente continuam operações próprias.
create function public.plat02_movimentar(
 p_mesa uuid,p_op uuid,p_direcao text,p_ficha uuid,p_item text,p_quantidade integer,
 p_versao_item bigint,p_versao_acesso bigint,p_ficha_atualizada timestamptz,
 p_fundir text default null,p_versao_destino bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $move$
declare
  m public.mesas; c com13_integridade.stash_controle; f public.fichas;
  origem com13_integridade.equipamentos; alvo com13_integridade.equipamentos;
  r com13_integridade.movimentos_equipamento;
  deposito boolean:=p_direcao='depositar'; juntar boolean:=p_fundir is not null;
  argumentos jsonb; evento jsonb; recibo jsonb; lista jsonb; item jsonb; outro jsonb;
  parte jsonb; sobra jsonb; alterado jsonb; pos int; pos_destino int; quantidade int;
  resto int; total_destino int; destino text; versao_final_destino bigint;
begin
  if p_op is null or p_ficha is null or p_direcao is null or p_direcao not in ('depositar','retirar')
     or nullif(btrim(p_item),'') is null or p_quantidade is null or p_quantidade<=0
     or p_versao_item is null or p_versao_item<=0 or p_versao_acesso is null or p_versao_acesso<=0
     or juntar<>(p_versao_destino is not null)
     or (juntar and (p_fundir=p_item or btrim(p_fundir)='' or p_versao_destino<=0))
  then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
  argumentos:=jsonb_build_object('direcao',p_direcao,'personagem',p_ficha,'origem',p_item,
    'quantidade',p_quantidade,'versao',p_versao_item,'acesso',p_versao_acesso,
    'fotografia',p_ficha_atualizada at time zone 'UTC','fundir',p_fundir,'versaoDestino',p_versao_destino);

  perform com13_integridade.bloquear_ator_combate(p_mesa);
  m:=com13_integridade.plat02_autorizar(p_mesa,false);
  select * into c from com13_integridade.stash_controle where mesa=p_mesa for update nowait;
  if not found then raise exception 'NAO_HABILITADO' using errcode='55000'; end if;
  select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa and usuario_id=auth.uid()
    for update nowait;
  if not found then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;

  -- Antes das versões consumidas, porém após conferir o vínculo e o titular atuais.
  select * into r from com13_integridade.movimentos_equipamento where mesa=p_mesa and op=p_op
    order by (ator=auth.uid()) desc limit 1;
  if found then
    if r.ator<>auth.uid() or r.pedido->>'acao' is distinct from 'plat02_stash'
       or r.pedido#>'{stash,argumentos}' is distinct from argumentos
    then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
    return r.resposta-'xerife';
  end if;
  if not c.habilitado then raise exception 'NAO_HABILITADO' using errcode='55000'; end if;
  if com13_integridade.plat02_combate(m.combate_ativo) then raise exception 'COMBATE_ATIVO' using errcode='PT409'; end if;
  if not c.liberado then raise exception 'ACESSO_BLOQUEADO' using errcode='PT409'; end if;
  if c.versao_acesso<>p_versao_acesso or f.updated_at is distinct from p_ficha_atualizada
  then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  if f.dados->>'tipo_ficha' is distinct from 'jogador' or coalesce(f.dados->>'freeEdit','false')<>'false'
     or exists(select from com13_integridade.operacoes_luneta where ficha_id=f.id and transacao_pendente is not null)
     or exists(select from com13_integridade.recargas_em_combate where mesa=p_mesa and ficha=f.id and estado='pendente')
     or exists(select from com13_integridade.intencoes_reacao t where t.mesa=p_mesa
       and (t.entidade=f.id or t.entidade_alvo=f.id) and t.resolucao is null)
     or exists(select from com13_integridade.situacoes_com20 s where s.mesa=p_mesa
       and s.vigente not in ('confirmada','sem_dano','cancelada','tratada','impedida'))
  then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;

  perform from com13_integridade.equipamentos e where e.mesa=p_mesa and e.arma in(p_item,p_fundir)
    and (e.em_stash or e.ficha=f.id) order by e.arma for update nowait;
  perform com13_integridade.plat02_conferir(f);
  lista:=com13_integridade.inventario(f.dados);
  select * into origem from com13_integridade.equipamentos where mesa=p_mesa and arma=p_item
    and (em_stash or ficha=f.id);
  if not deposito and (not found or not origem.em_stash)
  then raise exception 'ESTOQUE_INSUFICIENTE' using errcode='PT409'; end if;
  if deposito and (origem.ficha is distinct from f.id or origem.em_stash or origem.retirado)
  then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;
  if deposito then
    select j,(n-1)::int into strict item,pos from jsonb_array_elements(lista) with ordinality x(j,n)
       where j->>'id'=p_item;
  else
    item:=origem.estado;
  end if;
  quantidade:=com13_integridade.plat02_quantidade(item);
  if p_quantidade>quantidade then raise exception 'ESTOQUE_INSUFICIENTE' using errcode='PT409'; end if;
  if origem.versao<>p_versao_item then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  perform com13_integridade.plat02_disponivel(origem,item);
  resto:=quantidade-p_quantidade;

  if (resto>0 or juntar) and (origem.carregador_automatico or
     (item->>'group'='armas' and item->'ammoCurrent' is distinct from item->'ammoMax'))
  then raise exception 'PILHA_INCOMPATIVEL' using errcode='PT409'; end if;
  -- Como no aceite COM-21, a última rolagem pessoal não acompanha o item.
  parte:=(item-array['lastWeaponRoll','lastWeaponRollText','lastRangedRollText','lastMeleeRollText'])
    ||jsonb_build_object('equipped',false,'storageLocation',case when deposito then 'stash' else 'solto' end);
  if resto>0 then parte:=parte||jsonb_build_object('qty',p_quantidade); end if;
  sobra:=item||jsonb_build_object('qty',resto);
  if juntar then
    select * into alvo from com13_integridade.equipamentos where mesa=p_mesa and arma=p_fundir
      and (em_stash or ficha=f.id);
    if not found or alvo.em_stash<>deposito or alvo.retirado
       or (not deposito and alvo.ficha is distinct from f.id)
    then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;
    if alvo.versao<>p_versao_destino then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
    if deposito then outro:=alvo.estado;
    else
      select j,(n-1)::int into strict outro,pos_destino from jsonb_array_elements(lista) with ordinality x(j,n)
        where j->>'id'=p_fundir;
    end if;
    perform com13_integridade.plat02_disponivel(alvo,outro);
    if alvo.carregador_automatico or outro->>'storageLocation' is distinct from parte->>'storageLocation'
       or (outro-array['id','qty','storageLocation','equipped']) is distinct from
          (item-array['id','qty','storageLocation','equipped'])
    then raise exception 'PILHA_INCOMPATIVEL' using errcode='PT409'; end if;
    total_destino:=com13_integridade.plat02_quantidade(outro)+p_quantidade;
    parte:=outro||jsonb_build_object('qty',total_destino);
    destino:=alvo.arma; versao_final_destino:=alvo.versao+1;
  elsif resto>0 then
    destino:=gen_random_uuid()::text; versao_final_destino:=1;
    parte:=parte||jsonb_build_object('id',destino);
  else
    destino:=origem.arma; versao_final_destino:=origem.versao+1;
  end if;

  if deposito then
    lista:=case when resto=0 then lista-pos else jsonb_set(lista,array[pos::text],sobra) end;
  elsif juntar then
    lista:=jsonb_set(lista,array[pos_destino::text],parte);
  else
    lista:=lista||jsonb_build_array(parte);
  end if;

  -- Sem flag explícita, uma fronteira vazio/não vazio alteraria o desconto inferido.
  if (jsonb_array_length(lista)=0)<>(jsonb_array_length(com13_integridade.inventario(f.dados))=0)
      and jsonb_typeof(f.dados->'firstPurchaseDiscountUsed') is distinct from 'boolean'
  then raise exception 'DESCONTO_NAO_CONCILIADO' using errcode='PT409'; end if;
  evento:=jsonb_build_object('tipo',p_direcao,'argumentos',argumentos,'personagem',f.id,
    'origem',p_item,'destino',destino,'nome',item->>'name','quantidade',p_quantidade,'restante',resto,
    'versaoFinal',origem.versao+1,'versaoFinalDestino',versao_final_destino);
  recibo:=jsonb_build_object('op',p_op,'situacao','confirmado','versaoAcesso',c.versao_acesso,
    'revisaoEstoque',c.revisao_estoque+1,'destino',destino,'quantidade',p_quantidade);
  perform com13_integridade.plat02_registrar(p_mesa,p_op,evento,recibo,false);

  if resto=0 and not juntar then
    update com13_integridade.equipamentos set em_stash=deposito,
      ficha=case when deposito then null else f.id end,estado=parte,versao=versao+1
      where mesa=p_mesa and arma=p_item and versao=p_versao_item;
  else
    -- Uma fonte esgotada por fusão fica encerrada com qty=0, nunca em estoque.
    update com13_integridade.equipamentos set estado=sobra,retirado=(resto=0),
      em_stash=em_stash and resto>0,versao=versao+1
      where mesa=p_mesa and arma=p_item and versao=p_versao_item;
  end if;
  if not found then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  if juntar then
    update com13_integridade.equipamentos set estado=parte,versao=versao+1
      where mesa=p_mesa and arma=destino and versao=p_versao_destino;
    if not found then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  elsif resto>0 then
    insert into com13_integridade.equipamentos(mesa,arma,ficha,estado,em_stash)
      values(p_mesa,destino,case when deposito then null else f.id end,parte,deposito);
  end if;

  update public.fichas set dados=jsonb_set(f.dados,'{inventoryItems}',lista),updated_at=clock_timestamp()
    where id=f.id and usuario_id=auth.uid() and mesa_id=p_mesa and updated_at is not distinct from p_ficha_atualizada
    returning dados into alterado;
  if not found or alterado is distinct from jsonb_set(f.dados,'{inventoryItems}',lista)
  then raise exception 'PROJECAO_DIVERGENTE' using errcode='PT409'; end if;
  update com13_integridade.stash_controle set revisao_estoque=revisao_estoque+1
    where mesa=p_mesa and versao_acesso=c.versao_acesso and revisao_estoque=c.revisao_estoque
      and habilitado and liberado;
  if not found then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
  return recibo;
exception
  when no_data_found or too_many_rows then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409';
  when lock_not_available then raise exception 'OCUPADO' using errcode='PT409';
  when numeric_value_out_of_range or invalid_text_representation then
    raise exception 'VALOR_INCOMPATIVEL' using errcode='22023';
end $move$;

-- O prefixo estava livre na pré-condição. Sem privilégios implícitos no período
-- entre a criação das funções e o fechamento da mesma transação.
do $acl$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura from pg_proc p
           join pg_namespace n on n.oid=p.pronamespace
           where n.nspname in ('com13_integridade','public') and left(p.proname,7)='plat02_'
  loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',f.assinatura);
  end loop;
end $acl$;
grant execute on function public.plat02_ler_stash(uuid,uuid),
  public.plat02_historico(uuid,integer,timestamptz,uuid),
  public.plat02_recibo(uuid,uuid,boolean),
  public.plat02_acesso(uuid,uuid,text,bigint),
  public.plat02_movimentar(uuid,uuid,text,uuid,text,integer,bigint,bigint,timestamptz,text,bigint)
to authenticated;

-- Falha fechada se a configuração local alcançar armazenamento ou auxiliares
-- por herança ou SET ROLE. Não corrigir privilégios de outras funções aqui.
do $verify$
declare f record; publico boolean;
begin
  for f in select p.*,n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
            where n.nspname in ('public','com13_integridade') and left(p.proname,7)='plat02_'
  loop
    publico:=f.nspname='public';
    if f.proowner<>'postgres'::regrole or f.proacl is null
       or (publico and not f.prosecdef)
       or exists(select from aclexplode(f.proacl) a where a.is_grantable
           or (a.grantee<>f.proowner and not (publico and a.grantee='authenticated'::regrole)))
       or has_function_privilege('authenticated',f.oid,'EXECUTE')<>publico
       or exists(select from pg_roles origem join pg_roles caminho
           on origem.oid=caminho.oid or pg_has_role(origem.oid,caminho.oid,'SET')
           where origem.rolname in ('anon','authenticated')
            and (origem.rolname='anon' or not publico)
            and has_function_privilege(caminho.oid,f.oid,'EXECUTE'))
    then raise exception 'PLAT02_EXECUTE_INCOMPATIVEL %',f.proname; end if;
  end loop;
  if exists(select from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
      cross join unnest(array['com13_integridade.stash_controle'::regclass,
        'com13_integridade.equipamentos'::regclass,'com13_integridade.movimentos_equipamento'::regclass]) as t(rel)
      where a.rolname in ('anon','authenticated')
        and (b.rolsuper or b.rolbypassrls or b.rolcreaterole or has_schema_privilege(b.oid,'com13_integridade','USAGE')
          or has_schema_privilege(b.oid,'public','CREATE')
          or has_table_privilege(b.oid,t.rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          or has_any_column_privilege(b.oid,t.rel,'SELECT,INSERT,UPDATE,REFERENCES')))
  then raise exception 'PLAT02_ACESSO_INTERNO'; end if;
end $verify$;

commit;
