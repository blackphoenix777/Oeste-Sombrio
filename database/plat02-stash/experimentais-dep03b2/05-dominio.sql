-- Geração única de adaptadores concretos. O cliente não escolhe um nome SQL.
do $ddl$
declare p record; entrada text; chamada text; termos text; corpo text; regras text; t text; cod text;
begin
 for p in select oid,proname,proargnames,proargtypes,pronargs,prorettype from pg_proc where oid=any(array[
  'public.abandonar_recarga(uuid,uuid)'::regprocedure,
  'public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,integer,text,text,numeric,boolean,bigint)'::regprocedure,
  'public.ajustar_fadiga_6b_instancia(uuid,uuid,bigint,integer,text)'::regprocedure,
  'public.alterar_automacao(uuid,uuid,text,bigint)'::regprocedure,
  'public.aplicar_dano_6b_instancia(uuid,uuid,bigint,integer,integer[],text)'::regprocedure,
  'public.aprovar_reacao_ataque(uuid,uuid,uuid,integer,uuid,uuid,text,uuid,bigint,bigint)'::regprocedure,
  'public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,integer,bigint)'::regprocedure,
  'public.consumir_6b_instancia(uuid,uuid,bigint,integer[],text)'::regprocedure,
  'public.consumir_6b_xerife(uuid,text,bigint,integer[],uuid)'::regprocedure,
  'public.curar_dano_6b_instancia(uuid,uuid,bigint,integer[],text)'::regprocedure,
  'public.definir_visibilidade_token(uuid,boolean)'::regprocedure,
  'public.entrar_na_mesa_por_codigo(text)'::regprocedure,
  'public.entregar_reliquia_ficha(uuid,uuid,uuid,uuid,timestamp with time zone,text,text,integer,integer,bigint,uuid,uuid)'::regprocedure,
  'public.enviar_item_para_jogador(uuid,uuid,jsonb,integer,uuid)'::regprocedure,
  'public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure,
  'public.gerenciar_acoplamento_luneta_ficha(uuid,text,text,text,text,text)'::regprocedure,
  'public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure,
  'public.gerenciar_mapas(uuid,text,uuid,jsonb)'::regprocedure,
  'public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)'::regprocedure,
  'public.gerenciar_reacao_combate(uuid,uuid,uuid,text,text,text,integer,text,text,uuid,numeric,boolean,text,boolean,boolean,text,uuid,integer,bigint,bigint,text)'::regprocedure,
  'public.inicializar_6b_instancia(uuid,uuid,integer[],text,uuid,uuid,text,text,integer,integer[],integer[],integer[])'::regprocedure,
  'public.iniciar_nova_sessao_mesa(uuid)'::regprocedure,
  'public.interromper_mira_xerife(uuid,uuid,uuid,uuid,text,uuid,bigint,text)'::regprocedure,
  'public.intervir_ataque(uuid,uuid,uuid,bigint,text,text,text)'::regprocedure,
  'public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)'::regprocedure,
  'public.operar_equipamento(uuid,uuid,text,uuid,text,bigint,jsonb)'::regprocedure,
  'public.operar_habilidade_criatura(uuid,uuid,uuid,jsonb)'::regprocedure,
  'public.operar_oficio_mesa(uuid,uuid,uuid,text,bigint,jsonb)'::regprocedure,
  'public.operar_recarga_instancia(uuid,uuid,uuid,uuid,uuid,text,text,bigint,text,jsonb)'::regprocedure,
  'public.operar_reliquia(uuid,uuid,uuid,uuid,text,bigint,text,integer,integer,uuid)'::regprocedure,
  'public.plat02_acesso(uuid,uuid,text,bigint)'::regprocedure,
  'public.plat02_movimentar(uuid,uuid,text,uuid,text,integer,bigint,bigint,timestamp with time zone,text,bigint)'::regprocedure,
  'public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,
  'public.recarregar_arma_ficha(uuid,uuid,uuid,bigint,text,text,uuid,uuid,integer,bigint,bigint)'::regprocedure,
  'public.presenca_6b_xerife(uuid,uuid,uuid,boolean)'::regprocedure,
  'public.remover_6b_instancia(uuid,uuid)'::regprocedure,
  'public.renovar_6b_instancia(uuid,uuid,bigint,text,boolean)'::regprocedure,
  'public.renovar_6b_xerife(uuid,text,bigint,uuid)'::regprocedure,
  'public.resolver_ataque(uuid,uuid,jsonb)'::regprocedure,
  'public.rolar_6b_instancia(uuid,uuid,bigint,text)'::regprocedure,
  'public.rolar_6b_xerife(uuid,text,bigint,uuid)'::regprocedure
 ]::oid[]) loop
  cod:=p.proname;
  select string_agg(format('%I %s',p.proargnames[i],format_type(p.proargtypes[i-1],null)),', ' order by i),
         string_agg(format('$%s',i+2),', ' order by i) into entrada,chamada from generate_series(1,p.pronargs) i;
  regras:='';
  if cod='entrar_na_mesa_por_codigo' then
   regras:=$r$if ctx->>'mesa' is not null or ctx->>'ficha' is not null then raise exception 'ESCOPO' using errcode='42501';end if;$r$;
  elsif cod='definir_visibilidade_token' then
   regras:=$r$if not exists(select from public.mesa_tokens where id=p_token_id and mesa_id=(ctx->>'mesa')::uuid) then raise exception 'ESCOPO' using errcode='42501';end if;$r$;
  elsif cod='gerenciar_acoplamento_luneta_ficha' then
   regras:=$r$if p_ficha_id is distinct from (ctx->>'ficha')::uuid or p_ficha_id is null then raise exception 'ESCOPO' using errcode='42501';end if;$r$;
  else
   regras:=$r$if $3 is null or $3 is distinct from (ctx->>'mesa')::uuid then raise exception 'ESCOPO' using errcode='42501';end if;$r$;
  end if;
  if 'p_op'=any(p.proargnames) then regras:=regras||$r$if p_op is distinct from operacao then raise exception 'UUID' using errcode='22023';end if;$r$;end if;
  if cod='enviar_item_para_jogador' then regras:=regras||$r$if p_entrega_id is distinct from operacao then raise exception 'UUID' using errcode='22023';end if;$r$;end if;
  if cod='plat02_pessoal' then regras:=regras||$r$if p_acao in ('consultar','encerrar') then raise exception 'VIA' using errcode='22023';end if;$r$;end if;
  if cod='gerenciar_mapas' then regras:=regras||$r$if jsonb_typeof(p_dados) is distinct from 'object' or p_dados-array['nome','grid_cols']<>'{}' then raise exception 'MAPA' using errcode='22023';end if;$r$;end if;
  if cod in ('plat02_movimentar','adquirir_arma_catalogo','operar_oficio_mesa','operar_6b_individual','recarregar_arma_ficha') then
    regras:=regras||$r$if p_ficha is null or p_ficha is distinct from (ctx->>'ficha')::uuid then raise exception 'FICHA' using errcode='42501';end if;$r$;
  end if;
  t:=case when p.prorettype='void'::regtype then format('perform public.%I(%s); r:=''true'';',cod,chamada)
     when p.prorettype='int8'::regtype then format('select to_jsonb(public.%I(%s)::text) into r;',cod,chamada)
     else format('select to_jsonb(public.%I(%s)) into r;',cod,chamada) end;
  corpo:=format($b$
   declare r jsonb;
   begin
    %s
    r:=db2.iniciar(ctx,operacao,%L,jsonb_build_array(%s));
    if r is not null then return r;end if;
    %s
    return db2.concluir(r);
   end$b$,regras,cod,chamada,t);
  execute format('create function db2api.%I(ctx jsonb,operacao uuid,%s) returns jsonb language plpgsql security definer set search_path='''' as %L','cmd_'||cod,entrada,corpo);
  execute format('grant execute on function %s to db1_exec',p.oid::regprocedure);
 end loop;
 if (select count(*) from pg_proc where pronamespace='db2api'::regnamespace and left(proname,4)='cmd_')<>41 then raise exception 'ADAPTADORES';end if;
end $ddl$;
-- Fronteira de conciliação. Os terminais exigem confirmação expressa.
create function db2api.comprovante(mesa uuid,operacao uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare t db2.recibos;
begin
 perform db1.admitir('leitura',null);
 if operacao is null then raise exception 'OPERACAO' using errcode='22023'; end if;
 select * into t from db2.recibos where op=operacao and ator=auth.uid() and sala is not distinct from mesa;
 if not found then return jsonb_build_object('op',operacao,'situacao','desconhecido');end if;
 return jsonb_build_object('op',operacao,'situacao',coalesce(t.resposta#>>'{resultado,situacao}','confirmado'));
end$$;
create function db2api.prova_historica(mesa uuid,operacao uuid,familia text,tipo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s text; a uuid:=auth.uid();
begin
 perform db1.admitir('leitura',null);
 if mesa is null or operacao is null then raise exception 'IDENTIDADE' using errcode='22023'; end if;
 case
 when familia='equipamento' then
   select case when r.pedido->>'acao'='encerrado' then 'encerrado'
     when r.resposta->>'situacao' in ('pendente','cancelado') then r.resposta->>'situacao' else 'confirmado' end into s
   from com13_integridade.movimentos_equipamento r where r.mesa=prova_historica.mesa and r.ator=a and r.op=operacao;
   if s is null and exists(select from com13_integridade.transicoes_automacao v where v.mesa=prova_historica.mesa and v.autor=a and v.op=operacao)
   then s:='confirmado';end if;
 when familia='6b' and tipo in ('aberto','secreto') then
   select case when v.resultado is null then 'encerrado' else 'confirmado' end into s from xerife_6b.conjunto_operacoes v
     where v.mesa_id=mesa and v.op=operacao and v.autor=a and v.tipo=prova_historica.tipo;
 when familia='painel' then
   if exists(select from com13_integridade.intervencoes v where v.mesa=prova_historica.mesa and v.xerife=a and v.operacao=prova_historica.operacao)
     or exists(select from com13_integridade.intencoes_reacao v where v.mesa=prova_historica.mesa and v.aprovador=a and v.intencao=prova_historica.operacao)
     then s:='confirmado';
   elsif exists(select from com13_integridade.pedidos_painel_encerrados v where v.mesa=prova_historica.mesa and v.xerife=a and v.operacao=prova_historica.operacao)
     then s:='encerrado';end if;
 else raise exception 'LIVRO' using errcode='22023';end case;
 return jsonb_build_object('op',operacao,'situacao',coalesce(s,'desconhecido'));
end$$;
create function db2api.terminal(mesa uuid,operacao uuid,epoca bigint,familia text,tipo text,confirmar boolean,ficha uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 if confirmar is distinct from true or mesa is null or operacao is null or familia is null or familia not in ('equipamento','6b','painel','coletivo','pessoal')
 then raise exception 'CONFIRMACAO' using errcode='22023';end if;
 perform db1.admitir('terminal',epoca);
 perform db2.contexto(mesa,ficha,true);
 if not pg_try_advisory_xact_lock(hashtextextended(operacao::text,18)) then raise exception 'EM_CURSO' using errcode='55P03';end if;
 if exists(select from db2.recibos v where v.op=operacao and (v.ator<>auth.uid() or v.sala is distinct from terminal.mesa))
 then raise exception 'TERMOS' using errcode='PT409';end if;
 if exists(select from db2.recibos v where v.op=operacao) then
   r:=db2api.comprovante(mesa,operacao);
 else
   insert into db2.execucao values(pg_current_xact_id(),auth.uid(),operacao,mesa,ficha,'terminal_'||familia,'{}','autor');
   case familia
   when 'equipamento' then r:=public.reconciliar_equipamento(mesa,operacao);
   when '6b' then r:=public.reconciliar_6b_xerife(mesa,tipo,operacao);
   when 'painel' then r:=public.reconciliar_pedido_painel(mesa,operacao);
   when 'coletivo' then r:=public.plat02_recibo(mesa,operacao,true);
   when 'pessoal' then r:=public.plat02_pessoal(mesa,operacao,ficha,'encerrar',null,'{}');
   end case;
   delete from db2.execucao where tx=pg_current_xact_id();
 end if;
 perform db1.sair();return r;
end$$;
create function db2api.consultar(mesa uuid,operacao uuid,ficha uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if mesa is null or operacao is null then raise exception 'IDENTIDADE' using errcode='22023';end if;
 perform db2.contexto(mesa,ficha,false);
 return db1api.consultar(mesa,operacao,ficha);
end$$;
