create table db2.derivados(origem regclass,alvo regclass,primary key(origem,alvo));
insert into db2.derivados values
('public.eventos_mesa','public.mesa_combate_sinais'),('public.fichas','com13_integridade.equipamentos'),('public.fichas','com13_integridade.movimentos_equipamento'),('public.fichas','com13_integridade.recibos_6b_ficha'),('public.fichas','com13_integridade.operacoes_luneta'),('public.mesa_6b_aberto','public.mesa_combate_sinais'),('public.mesa_token_status','public.mesa_combate_sinais'),('public.mesa_tokens','public.mesa_combate_sinais'),('public.mesa_tokens','public.mesa_mapa_sinais'),('public.mesas','com13_integridade.recargas_em_combate'),('public.mesas','com13_integridade.recibos_6b_ficha'),('public.mesas','public.fichas'),('public.fichas','public.itens_entregues_pendentes'),('public.fichas','xerife_6b.presencas'),
('public.mesas','com13_integridade.escrita_ordem'),
('public.fichas','public.mesa_combate_sinais'),
('public.fichas','public.mesa_tokens'),('public.fichas','public.mesa_token_status'),
('public.fichas','com13_integridade.recargas_em_combate'),('public.fichas','com14.interrupcoes'),
('public.mesas','public.mesa_mapa_sinais'),('public.mesas','public.mesa_combate_sinais'),
('public.mesas','public.mesa_tokens'),('public.mesas','public.mesa_token_status'),
('public.mesas','com13_integridade.stash_controle'),('public.mesas','com14.interrupcoes'),
('public.mesa_tokens','public.mesa_token_status'),('public.mesa_tokens','public.mesa_6b_instancia'),
('public.membros_mesa','public.mesa_combate_sinais'),('public.membros_mesa','com13_integridade.com22a_ultima_revisao'),
('public.mesa_combate_sinais','com13_integridade.com22a_ultima_revisao');
-- A passagem de DB1 sozinha deixou de autorizar qualquer alvo.
create or replace function db1.guarda() returns trigger language plpgsql security definer set search_path='' as $$
declare passagem db2.execucao;
begin
 if session_user='supabase_admin' then return null;end if;
 if session_user='supabase_auth_admin' and tg_op='INSERT' and
    ((tg_table_schema='auth' and tg_table_name='users') or
     (tg_table_schema='public' and tg_table_name='usuarios' and pg_trigger_depth()>1)) then
    if (db1.ler()).fase='mediado' then return null;end if;
 end if;
 if session_user='supabase_storage_admin' and tg_table_schema='storage' and tg_table_name='objects' and tg_op in ('INSERT','DELETE','UPDATE')
    and (db1.ler()).fase='mediado' then return null;end if;
 if session_user='authenticator' then
 select e.* into passagem from db2.execucao e
 join db1.passagem p on p.tx=e.tx and p.ator=e.ator
 join db2.bordas b on b.comando=e.comando and ((b.alvo=tg_relid and tg_op=any(b.eventos)) or
  (pg_trigger_depth()>1 and tg_op in ('INSERT','UPDATE','DELETE') and exists(
   with recursive deps(rel) as (select b.alvo union select v.alvo from db2.derivados v join deps d on d.rel=v.origem)
   select from deps where rel=tg_relid)))
 where e.tx=pg_current_xact_id_if_assigned() and e.ator=auth.uid()
 and (p.finalidade='terminal')=(e.comando like 'terminal_%');
 if found then
  insert into db2.auditoria(tx,op,ator,comando,alvo,evento)
  values(passagem.tx,passagem.op,passagem.ator,passagem.comando,tg_relid,tg_op);
  return null;
 end if;
 end if;
 raise exception 'DB2_ENTRADA_FECHADA' using errcode='42501';
end$$;
insert into db2.bordas values
('entidade_npc','public.mesas','{UPDATE}'),
('entidade_nota','public.mesas','{UPDATE}'),
('entidade_cena','public.mesas','{UPDATE}'),
('entidade_cena','com13_integridade.recibos_cena_6b','{INSERT}'),
('retirar_membro','public.membros_mesa','{DELETE}'),
('token_incluir','public.mesa_tokens','{INSERT}'),
('token_mover','public.mesa_tokens','{UPDATE}'),
('token_excluir','public.mesa_tokens','{DELETE}'),
('criar_mesa','public.mesas','{INSERT}'),
('criar_mesa','public.membros_mesa','{INSERT}'),
('registrar_evento','public.eventos_mesa','{INSERT}'),
('criar_ficha','public.fichas','{INSERT}'),
('excluir_ficha','public.fichas','{DELETE}'),
('editar_ficha','public.fichas','{UPDATE}'),
('vinculo','public.fichas','{UPDATE}'),
('progressao','public.fichas','{UPDATE}'),
('terminal_equipamento','com13_integridade.movimentos_equipamento','{INSERT}'),
('terminal_coletivo','com13_integridade.movimentos_equipamento','{INSERT}'),
('terminal_pessoal','com13_integridade.movimentos_equipamento','{INSERT}'),
('terminal_painel','com13_integridade.pedidos_painel_encerrados','{INSERT}'),
('terminal_6b','xerife_6b.conjunto_operacoes','{INSERT}');

insert into db2.bordas
 select c,alvo::regclass, array['INSERT','UPDATE','DELETE'] from (values
 ('abandonar_recarga','com13_integridade.recargas_em_combate'),
 ('adquirir_arma_catalogo','com13_integridade.equipamentos;com13_integridade.movimentos_equipamento;public.fichas'),
 ('ajustar_fadiga_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes'),
 ('alterar_automacao','com13_integridade.transicoes_automacao;com13_integridade.mesas_com18'),
 ('aplicar_dano_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes;public.mesa_token_status'),
 ('aprovar_reacao_ataque','com13_integridade.intencoes_reacao;com13_integridade.recibos_orcamento;public.mesas;com14.interrupcoes'),
 ('confirmar_consequencia_ataque','com13_integridade.ferimentos_ataque;public.mesa_combate_sinais;public.mesa_6b_instancia;xerife_6b.instancia_operacoes;com13_integridade.recibos_6b_ficha;public.fichas;com13_integridade.recibos_orcamento;public.mesas;public.mesa_token_status;com13_integridade.recibos_cena_6b;com13_integridade.armas_instancia;com14.interrupcoes'),
 ('consumir_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes'),
 ('consumir_6b_xerife','xerife_6b.conjunto_operacoes;xerife_6b.conjuntos;public.mesa_6b_aberto'),
 ('curar_dano_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes;public.mesa_token_status'),
 ('definir_visibilidade_token','public.mesa_tokens'),
 ('entrar_na_mesa_por_codigo','public.membros_mesa'),
 ('entregar_reliquia_ficha','com13_integridade.armas_instancia;com13_integridade.equipamentos;public.fichas;com13_integridade.movimentos_equipamento;com13_integridade.recibos_cena_6b;public.mesas'),
 ('enviar_item_para_jogador','public.itens_entregues_pendentes'),
 ('gerenciar_acao_combate','com13_integridade.recibos_orcamento;public.mesas;com14.interrupcoes'),
 ('gerenciar_acoplamento_luneta_ficha','com13_integridade.operacoes_luneta;public.fichas'),
 ('gerenciar_combate_cliente','com13_integridade.escrita_ordem;public.mesas'),
 ('gerenciar_mapas','public.mesa_tokens;public.mesas'),
 ('gerenciar_mira_combate','com13_integridade.recibos_orcamento;public.mesas'),
 ('gerenciar_reacao_combate','com13_integridade.recibos_orcamento;public.mesas;com14.interrupcoes'),
 ('inicializar_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes;public.mesa_token_status'),
 ('iniciar_nova_sessao_mesa','public.fichas;public.eventos_mesa'),
 ('interromper_mira_xerife','com14.interrupcoes;public.mesas'),
 ('intervir_ataque','com13_integridade.intervencoes;public.mesa_combate_sinais'),
 ('operar_6b_individual','com13_integridade.recibos_6b_ficha;public.fichas;com13_integridade.recibos_orcamento;public.mesas;com13_integridade.armas_instancia;com14.interrupcoes'),
 ('operar_equipamento','com13_integridade.equipamentos;public.fichas;com13_integridade.movimentos_equipamento'),
 ('operar_habilidade_criatura','com13_integridade.movimentos_equipamento;com13_integridade.recibos_orcamento;public.mesas;com14.interrupcoes'),
 ('operar_oficio_mesa','com13_integridade.equipamentos;com13_integridade.movimentos_equipamento;public.fichas;public.itens_entregues_pendentes'),
 ('operar_recarga_instancia','com13_integridade.armas_instancia;com13_integridade.recargas_em_combate;com13_integridade.movimentos_equipamento;com13_integridade.recibos_orcamento;public.mesas;com13_integridade.recibos_cena_6b;com14.interrupcoes'),
 ('operar_reliquia','com13_integridade.armas_instancia;com13_integridade.movimentos_equipamento;com13_integridade.recibos_cena_6b;public.mesas'),
 ('plat02_acesso','com13_integridade.stash_controle;com13_integridade.movimentos_equipamento;public.mesa_combate_sinais'),
 ('plat02_movimentar','com13_integridade.equipamentos;public.fichas;com13_integridade.stash_controle;com13_integridade.movimentos_equipamento;public.mesa_combate_sinais'),
 ('plat02_pessoal','com13_integridade.movimentos_equipamento;com13_integridade.equipamentos;public.fichas;com13_integridade.recargas_em_combate;public.mesa_combate_sinais;com13_integridade.recibos_orcamento;public.mesas;public.itens_entregues_pendentes;com14.interrupcoes'),
 ('recarregar_arma_ficha','com13_integridade.recargas_em_combate;com13_integridade.recibos_6b_ficha;public.fichas;com13_integridade.recibos_orcamento;public.mesas;com14.interrupcoes'),
 ('remover_6b_instancia','public.mesa_6b_instancia'),
 ('renovar_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes;public.mesa_token_status'),
 ('renovar_6b_xerife','xerife_6b.conjunto_operacoes;xerife_6b.conjuntos;public.mesa_6b_aberto'),
 ('resolver_ataque','com13_integridade.recibos_6b_ficha;public.fichas;com13_integridade.ataques_confirmados;public.mesa_combate_sinais;com13_integridade.intencoes_reacao;com13_integridade.recibos_orcamento;public.mesas;xerife_6b.conjuntos;public.mesa_6b_aberto;com13_integridade.armas_instancia;com13_integridade.recibos_cena_6b;com14.interrupcoes;public.mesa_6b_instancia;xerife_6b.instancia_operacoes'),
 ('rolar_6b_instancia','public.mesa_6b_instancia;xerife_6b.instancia_operacoes;public.mesa_token_status'),
 ('presenca_6b_xerife','xerife_6b.presencas'),
 ('rolar_6b_xerife','xerife_6b.conjunto_operacoes;xerife_6b.conjuntos;public.mesa_6b_aberto')
 ) v(c,t) cross join lateral unnest(string_to_array(v.t,';')) alvo;
-- Os alvos de projeção abaixo só são válidos na cadeia de um gatilho.

revoke all on schema db1api from public,anon,authenticated,service_role;
revoke all on all functions in schema db1api from public,anon,authenticated,service_role;
revoke insert,update,delete,truncate,references,trigger on all tables in schema public from public,anon,authenticated,service_role;
revoke create on schema public from public,anon,authenticated,service_role;
do $pr$
declare f regprocedure;
begin
 foreach f in array array[
 'public.abandonar_recarga(uuid,uuid)'::regprocedure,
 'public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,integer,text,text,numeric,boolean,bigint)'::regprocedure,
 'public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,integer,text,text,numeric,boolean)'::regprocedure,
 'public.ajustar_fadiga_6b_instancia(uuid,uuid,bigint,integer,text)'::regprocedure,
 'public.alterar_automacao(uuid,uuid,text,bigint)'::regprocedure,
 'public.aplicar_dano_6b_instancia(uuid,uuid,bigint,integer,integer[],text)'::regprocedure,
 'public.aprovar_reacao_ataque(uuid,uuid,uuid,integer,uuid,uuid,text,uuid,bigint,bigint)'::regprocedure,
 'public.confirmar_consequencia_ataque(uuid,uuid,uuid,text,bigint,integer,bigint)'::regprocedure,
 'public.confirmar_entrega_item(uuid)'::regprocedure,
 'public.consumir_6b_instancia(uuid,uuid,bigint,integer[],text)'::regprocedure,
 'public.consumir_6b_xerife(uuid,text,bigint,integer[],uuid)'::regprocedure,
 'public.consumir_6b_xerife(uuid,text,bigint,integer[])'::regprocedure,
 'public.curar_dano_6b_instancia(uuid,uuid,bigint,integer[],text)'::regprocedure,
 'public.definir_visibilidade_token(uuid,boolean)'::regprocedure,
 'public.entrar_na_mesa_por_codigo(text)'::regprocedure,
 'public.entregar_reliquia_ficha(uuid,uuid,uuid,uuid,timestamp with time zone,text,text,integer,integer,bigint,uuid,uuid)'::regprocedure,
 'public.enviar_item_para_jogador(uuid,uuid,jsonb,integer,uuid)'::regprocedure,
 'public.gerenciar_acao_combate(uuid,uuid,uuid,text,text,text,integer,text,boolean,boolean,uuid,integer,bigint,text)'::regprocedure,
 'public.gerenciar_acoplamento_luneta_ficha(uuid,text,text,text,text,text)'::regprocedure,
 'public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure,
 'public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid)'::regprocedure,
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
 'public.plat02_recibo(uuid,uuid,boolean)'::regprocedure,
 'public.presenca_6b_xerife(uuid,uuid,uuid,boolean)'::regprocedure,
 'public.recarregar_arma_ficha(uuid,uuid,uuid,bigint,text,text,uuid,uuid,integer,bigint,bigint)'::regprocedure,
 'public.reconciliar_6b_xerife(uuid,text,uuid)'::regprocedure,
 'public.reconciliar_equipamento(uuid,uuid)'::regprocedure,
 'public.reconciliar_pedido_painel(uuid,uuid)'::regprocedure,
 'public.remover_6b_instancia(uuid,uuid)'::regprocedure,
 'public.renovar_6b_instancia(uuid,uuid,bigint,text,boolean)'::regprocedure,
 'public.renovar_6b_xerife(uuid,text,bigint,uuid)'::regprocedure,
 'public.renovar_6b_xerife(uuid,text,bigint)'::regprocedure,
 'public.resolver_ataque(uuid,uuid,jsonb)'::regprocedure,
 'public.rolar_6b_instancia(uuid,uuid,bigint,text)'::regprocedure,
 'public.rolar_6b_xerife(uuid,text,bigint,uuid)'::regprocedure,
 'public.rolar_6b_xerife(uuid,text,bigint)'::regprocedure,
 'public.salvar_cena_6b(uuid,uuid,bigint,uuid,jsonb,uuid,uuid)'::regprocedure,
 'public.sincronizar_token_status(uuid,integer,integer,integer,integer)'::regprocedure
 ] loop
   execute format('revoke execute on function %s from public,anon,authenticated,service_role',f);
 end loop;
 for f in select oid::regprocedure from pg_proc where pronamespace='xerife_6b'::regnamespace
 and proname in ('presenca','rolar','consumir','renovar','inicializar_instancia','rolar_instancia','consumir_instancia',
 'aplicar_dano_instancia','curar_dano_instancia','ajustar_fadiga_instancia','renovar_instancia','remover_instancia','operar_conjunto') loop
   execute format('revoke execute on function %s from public,anon,authenticated,service_role',f);
   execute format('grant execute on function %s to db1_exec',f);
 end loop;
end $pr$;
revoke all on all tables in schema db2 from public,anon,authenticated,service_role,db1_exec;
revoke all on all functions in schema db2 from public,anon,authenticated,service_role,db1_exec;
grant usage on schema db2,db2api,xerife_6b to db1_exec;
grant execute on function db2.iniciar(jsonb,uuid,text,jsonb),db2.concluir(jsonb),public.gerenciar_combate(uuid,text,bigint,jsonb,uuid,uuid) to db1_exec;
grant select on public.mesa_tokens to db1_exec;
grant authenticated to db1_exec with inherit true, set false;
do $$declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='db2api'::regnamespace and left(proname,4)='cmd_' loop
 execute format('alter function %s owner to db1_exec',f);end loop;
end$$;
revoke all on all functions in schema db2api from public,anon,authenticated,service_role;
grant usage on schema db2api to authenticated;
grant execute on all functions in schema db2api to authenticated;
alter role authenticator set pgrst.db_schemas='db2api, public';
insert into db1.versoes(bloco) values('03-DB2');
