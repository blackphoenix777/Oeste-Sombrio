-- PLAT-02 A2. Candidata local, posterior a A-stash-coletivo.sql.
-- Não provisiona mesas nem altera adesão. Sem timestamp operacional.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $pre$
begin
 if current_user<>'postgres' or current_setting('server_version_num')::integer/10000<>17
 or exists(select from com13_integridade.movimentos_equipamento where pedido->>'acao'='plat02_pessoal')
 or exists(select from pg_proc where pronamespace in ('public'::regnamespace,'com13_integridade'::regnamespace)
           and (proname in ('plat02_pessoal','plat02_inventario') or left(proname,7)='plat02x'))
 then raise exception 'A2_BASE_INCOMPATIVEL'; end if;
 perform com13_integridade.plat02_precondicoes();
end $pre$;

-- COM-21 remove nulos recursivamente da resposta, mas exige igualdade exata
-- no aceite. Preservar o item integral só para novas ofertas provisionadas.
-- A reserva do Bloco A precisa reconhecer também esse formato, além do antigo.
do $oferta$
declare
 a text:=pg_get_functiondef('public.operar_equipamento(uuid,uuid,text,uuid,text,bigint,jsonb)'::regprocedure);
 b text:=pg_get_functiondef('com13_integridade.plat02_disponivel(com13_integridade.equipamentos,jsonb)'::regprocedure);
 fim text:=$s$'destinoAtualizado',destino.updated_at,'item',item));$s$;
 aceitar text:=$s$mov.pedido->>'acao' in ('oferecer','oferecer_xerife')$s$;
 original text:=$s$o.resposta->'item'=jsonb_strip_nulls(i)$s$;
begin
 if cardinality(string_to_array(a,aceitar))<>2 or cardinality(string_to_array(a,fim))<>2 or cardinality(string_to_array(b,original))<>2
 then raise exception 'CONTRATO_OFERTA_DIVERGENTE'; end if;
 a:=replace(a,aceitar,aceitar||$s$
    and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=p_mesa
      and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=mov.op::text)$s$);
 execute replace(a,fim,fim||$s$
 if p_acao in ('oferecer','oferecer_xerife') and item is not null and
    exists(select from com13_integridade.stash_controle where mesa=p_mesa)
 then resposta:=jsonb_set(resposta,'{item}',item); end if;$s$);
 execute replace(b,original,$s$(o.resposta->'item'=i or o.resposta->'item'=jsonb_strip_nulls(i))
          and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=o.mesa
            and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=o.op::text)$s$);
end $oferta$;

-- Uma intenção só pode ter um desfecho, inclusive em mudança de autoridade.
create unique index plat02x_desfecho on com13_integridade.movimentos_equipamento
 (mesa,(pedido->>'resolve')) where pedido->>'acao'='plat02_pessoal' and pedido->>'resolve' is not null;

create function com13_integridade.plat02x_economia(d jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
 select jsonb_build_array(com13_integridade.saldo_ficha(d),
   coalesce((d->>'revisaoDinheiro')::bigint,0),
   coalesce((d->>'firstPurchaseDiscountUsed')::boolean,jsonb_array_length(com13_integridade.inventario(d))>0),
   coalesce((d->>'downtimeDays')::numeric,(d->>'downtime-days')::numeric,0))
$$;

-- Proteção também durante pausa. Nunca usar parâmetros do cliente como prova de débito.
create function com13_integridade.plat02x_guardar() returns trigger
language plpgsql security definer set search_path='' as $$
declare antes jsonb; depois jsonb;
begin
 if new.mesa_id is null or not exists(select from com13_integridade.stash_controle where mesa=new.mesa_id)
    or exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then return new; end if;
 if tg_when='BEFORE' then
   if old.mesa_id=new.mesa_id and coalesce((old.dados->>'freeEdit')::boolean,false)
      and not coalesce((new.dados->>'freeEdit')::boolean,false)
      and not (com13_integridade.plat02x_economia(new.dados)->>2)::boolean
   then raise exception 'DESCONTO_NAO_CONCILIADO' using errcode='PT409'; end if;
   new.updated_at:=greatest(clock_timestamp(),old.updated_at+interval '1 microsecond');
   return new;
 end if;
 depois:=com13_integridade.plat02x_economia(new.dados);
 if tg_op='INSERT' or old.mesa_id is distinct from new.mesa_id then
   -- Abertura com saldo ou bens anteriores depende de conciliação na origem.
   if (depois->>0)::numeric<>0 or (depois->>1)::bigint<>0
   then raise exception 'ABERTURA_NAO_CONCILIADA' using errcode='PT409'; end if;
   return null;
 end if;
 antes:=com13_integridade.plat02x_economia(old.dados);
 if antes is distinct from depois and not exists(
   select from com13_integridade.movimentos_equipamento r
   where r.mesa=new.mesa_id and r.tx=pg_current_xact_id() and r.ator=auth.uid()
     and r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'personagem'=new.id::text
     and r.pedido->'antes'=antes and r.pedido->'depois'=depois)
 then raise exception 'ECONOMIA_SEM_COMANDO' using errcode='PT409'; end if;
 return null;
end $$;
create trigger zz_plat02x_foto before update on public.fichas
 for each row execute function com13_integridade.plat02x_guardar();
create trigger zz_plat02x_economia after insert or update on public.fichas
 for each row execute function com13_integridade.plat02x_guardar();

-- Oferta pessoal é uma reserva de versão. Cancelar não transfere nem apaga o pedido.
create function com13_integridade.plat02x_ofertado(e com13_integridade.equipamentos) returns boolean
language sql stable security invoker set search_path='' as $$
 select e.ficha is not null and exists(
   select from com13_integridade.movimentos_equipamento r
   join public.fichas a on a.id=e.ficha and a.mesa_id=r.mesa and a.usuario_id=r.ator
   join public.fichas b on b.id::text=r.pedido->>'destino' and b.mesa_id=r.mesa
   where r.mesa=e.mesa and r.pedido->>'acao'='plat02_pessoal'
    and r.pedido->>'tipo'='oferecer' and r.pedido->>'personagem'=e.ficha::text
    and r.pedido#>>'{args,item}'=e.arma and r.pedido#>>'{args,versao}'=e.versao::text
    and a.updated_at=(r.pedido->>'foto')::timestamptz
    and b.updated_at=(r.pedido->>'fotoDestino')::timestamptz
    and com13_integridade.usuario_na_mesa(r.mesa,b.usuario_id)
    and not exists(select from com13_integridade.movimentos_equipamento z
        where z.mesa=r.mesa and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=r.op::text))
$$;
create function com13_integridade.plat02x_reserva() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if com13_integridade.plat02x_ofertado(old) then raise exception 'OFERTA_VIGENTE' using errcode='PT409'; end if;
 return new;
end $$;
create trigger plat02x_reserva before update on com13_integridade.equipamentos
 for each row execute function com13_integridade.plat02x_reserva();

-- Versões e leitura de intenções necessárias mesmo em pausa técnica.
create function public.plat02_inventario(p_mesa uuid,p_ficha uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare m public.mesas; f public.fichas; pessoal boolean; tradicional boolean;
begin
 m:=com13_integridade.plat02_autorizar(p_mesa,false);
 select * into f from public.fichas where id=p_ficha and mesa_id=p_mesa;
 if not found or (auth.uid() is distinct from f.usuario_id and m.mestre_id is distinct from auth.uid())
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 pessoal:=auth.uid()=f.usuario_id;
 if not exists(select from com13_integridade.stash_controle where mesa=p_mesa)
 then return jsonb_build_object('protegido',false); end if;
 tradicional:=not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa);
 return jsonb_build_object('protegido',true,'tradicional',tradicional,'atualizada',f.updated_at,
  'itens',(select coalesce(jsonb_agg(jsonb_build_object('id',arma,'versao',versao,'retirado',retirado,
     'nome',estado->>'name') order by arma),'[]') from com13_integridade.equipamentos
     where mesa=p_mesa and ficha=f.id and not em_stash and coalesce((estado->>'qty')::int,1)>0),
  'pendentes',(select coalesce(jsonb_agg(jsonb_build_object('op',r.op,'tipo',r.pedido->>'tipo',
      'ficha',r.pedido->'personagem','foto',r.pedido->'foto','args',r.pedido->'args')
      order by r.instante,r.op),'[]')
    from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa
    and r.pedido->>'acao'='plat02_pessoal' and r.resposta->>'situacao'='pendente'
    and ((r.pedido->>'personagem'=f.id::text and (r.ator=auth.uid() or m.mestre_id=auth.uid()))
      or (pessoal and r.pedido->>'destino'=f.id::text and r.pedido->>'destinatario'=auth.uid()::text))
    and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=r.mesa
      and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=r.op::text)));
end $$;

create function public.plat02_pessoal(p_mesa uuid,p_op uuid,p_ficha uuid,p_acao text,
 p_atualizada timestamptz,p_args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $cmd$
declare
 m public.mesas; f public.fichas; d public.fichas; e com13_integridade.equipamentos;
 r com13_integridade.movimentos_equipamento; req com13_integridade.movimentos_equipamento;
 autor uuid:=auth.uid(); alvo uuid; resolver uuid; tipo text:=p_acao; args jsonb:=p_args;
 pedido jsonb; resp jsonb; lista jsonb; novo jsonb; outro jsonb; origem jsonb; item jsonb; modelo jsonb;
 pos int; n int; qtd int; preco numeric; custo numeric:=0; dias numeric:=0; saldo numeric;
 desc1 boolean; economia jsonb; habilidade text; resultado text; k text; valor text; capacidade int;
 decisao boolean:=p_acao='decidir'; pendente boolean:=false; mudar boolean:=false; emitir boolean:=false;
 gravar boolean:=false; retirar boolean:=false; validar jsonb;
begin
 if p_op is null or p_ficha is null or p_acao is null or jsonb_typeof(args) is distinct from 'object'
    or octet_length(args::text)>8192
 then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
 perform com13_integridade.bloquear_ator_combate(p_mesa);
 m:=com13_integridade.plat02_autorizar(p_mesa,decisao);
 perform from com13_integridade.stash_controle where mesa=p_mesa for update nowait;
 if not found then raise exception 'NAO_PROVISIONADA' using errcode='55000'; end if;
 select * into f from public.fichas where mesa_id=p_mesa and id=p_ficha;
 if not found or (not decisao and autor is distinct from f.usuario_id and p_acao not in ('consultar','encerrar','cancelar'))
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 select * into r from com13_integridade.movimentos_equipamento
   where mesa=p_mesa and op=p_op order by (ator=autor) desc limit 1;
 if found then
   if r.ator is distinct from autor then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
   if r.pedido->>'acao'='encerrado' and p_acao in ('consultar','encerrar')
   then return jsonb_build_object('op',p_op,'situacao','encerrado'); end if;
   if r.pedido->>'acao' is distinct from 'plat02_pessoal' or r.pedido->>'personagem' is distinct from p_ficha::text
   then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
   if (r.resposta->'xerife'='true'::jsonb and m.mestre_id is distinct from autor)
      or (r.resposta->'xerife'='false'::jsonb and f.usuario_id is distinct from autor)
   then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
   if p_acao not in ('consultar','encerrar') and
      (r.pedido->>'tipo' is distinct from p_acao or r.pedido->'args' is distinct from p_args
       or (r.pedido->>'foto')::timestamptz is distinct from p_atualizada)
   then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
   if p_acao='consultar' and r.resposta->>'situacao'='pendente' then
     select z.resposta into resp from com13_integridade.movimentos_equipamento z
       where z.mesa=p_mesa and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=p_op::text;
     if found then return jsonb_build_object('op',p_op,'situacao','resolvido','desfecho',resp-'xerife'); end if;
   end if;
   return r.resposta-'xerife';
 end if;
 if exists(select from com13_integridade.transicoes_automacao where mesa=p_mesa and op=p_op)
 then raise exception 'OPERACAO_INCOMPATIVEL' using errcode='PT409'; end if;
 if p_acao in ('consultar','encerrar') then
   if f.usuario_id is distinct from autor and m.mestre_id is distinct from autor
   then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
   if p_acao='encerrar' then return public.reconciliar_equipamento(p_mesa,p_op); end if;
   return jsonb_build_object('op',p_op,'situacao','desconhecido');
 end if;
 if p_acao<>'cancelar' and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa)
 then raise exception 'USAR_COM21' using errcode='55000'; end if;
 if com13_integridade.plat02_combate(m.combate_ativo) then raise exception 'COMBATE_ATIVO' using errcode='PT409'; end if;
 pedido:=jsonb_build_object('acao','plat02_pessoal','tipo',p_acao,'args',p_args,'foto',p_atualizada,'personagem',p_ficha);
 if p_acao in ('decidir','aceitar','cancelar') then
   resolver:=(args->>'intencao')::uuid;
   select * into req from com13_integridade.movimentos_equipamento z where z.mesa=p_mesa and z.op=resolver
       and z.pedido->>'acao'='plat02_pessoal' and resposta->>'situacao'='pendente';
   if not found and p_acao='cancelar' then
     -- Somente o autor da oferta COM-21 ainda vigente pode cancelá-la.
     select z.* into req from com13_integridade.movimentos_equipamento z
      join com13_integridade.equipamentos eq on eq.mesa=z.mesa and eq.arma=z.pedido->>'arma'
        and eq.versao::text=z.pedido->>'versao' and eq.ficha=p_ficha and not eq.em_stash and not eq.retirado
      where z.mesa=p_mesa and z.op=resolver and z.ator=autor and z.pedido->>'ficha'=p_ficha::text
        and ((z.pedido->>'acao'='oferecer' and autor=f.usuario_id)
          or (z.pedido->>'acao'='oferecer_xerife' and autor=m.mestre_id));
     if found then
       if args-'intencao'<>'{}' or f.updated_at is distinct from p_atualizada
         or exists(select from com13_integridade.movimentos_equipamento z where z.mesa=p_mesa
          and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=resolver::text)
       then raise exception 'INTENCAO_INDISPONIVEL' using errcode='PT409'; end if;
       resp:=jsonb_build_object('op',p_op,'situacao','cancelado','xerife',req.pedido->>'acao'='oferecer_xerife');
       insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta,instante)
         values(p_mesa,p_op,autor,pedido||jsonb_build_object('resolve',resolver),resp,clock_timestamp());
       perform com13_integridade.plat02_sinal(p_mesa);
       return resp-'xerife';
     end if;
     raise exception 'INTENCAO_INDISPONIVEL' using errcode='PT409';
   end if;
   if not found or exists(select from com13_integridade.movimentos_equipamento z where z.mesa=p_mesa
        and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=resolver::text)
   then raise exception 'INTENCAO_INDISPONIVEL' using errcode='PT409'; end if;
   if p_acao='aceitar' then
     if req.pedido->>'tipo'<>'oferecer' or req.pedido->>'destino' is distinct from p_ficha::text
       or req.pedido->>'destinatario' is distinct from autor::text or args-'intencao'<>'{}'
     then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
     alvo:=(req.pedido->>'personagem')::uuid;
   elsif req.pedido->>'personagem' is distinct from p_ficha::text
      or (decisao and (req.ator=autor or req.ator is distinct from f.usuario_id
        or req.pedido->>'tipo' not in ('fabricar','modificar','ajuste')))
      or (p_acao='cancelar' and (req.ator<>autor or args-'intencao'<>'{}'))
   then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
   pedido:=pedido||jsonb_build_object('resolve',resolver);
   args:=req.pedido->'args';
 elsif p_acao='oferecer' then
   alvo:=(args->>'destino')::uuid;
   if alvo is null or alvo=p_ficha then raise exception 'DESTINO_INVALIDO' using errcode='22023'; end if;
 end if;
 perform from public.fichas where mesa_id=p_mesa and id in(p_ficha,alvo) order by id for update nowait;
 select * into strict f from public.fichas where id=p_ficha and mesa_id=p_mesa;
 if f.usuario_id is distinct from (case when decisao then req.ator else autor end)
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 if alvo is not null then
   select * into d from public.fichas where id=alvo and mesa_id=p_mesa;
   if not found or d.usuario_id=f.usuario_id or d.dados->>'tipo_ficha' is distinct from 'jogador'
      or (p_acao='aceitar' and d.usuario_id is distinct from req.ator)
   then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
   perform com13_integridade.plat02_conferir(d);
 end if;
 perform from public.membros_mesa where mesa_id=p_mesa and usuario_id in(f.usuario_id,d.usuario_id)
   order by usuario_id for share nowait;
 if com13_integridade.usuario_na_mesa(p_mesa,f.usuario_id) is not true
   or (alvo is not null and com13_integridade.usuario_na_mesa(p_mesa,d.usuario_id) is not true)
   or f.dados->>'tipo_ficha' is distinct from 'jogador'
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 if f.updated_at is null or not isfinite(f.updated_at) or f.updated_at is distinct from p_atualizada
   or (decisao and (req.pedido->>'foto')::timestamptz is distinct from f.updated_at)
   or (p_acao='aceitar' and ((req.pedido->>'foto')::timestamptz is distinct from d.updated_at
       or (req.pedido->>'fotoDestino')::timestamptz is distinct from f.updated_at))
 then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 perform com13_integridade.plat02_conferir(f);
 lista:=com13_integridade.inventario(f.dados);
 novo:=f.dados;
 economia:=com13_integridade.plat02x_economia(novo);
 saldo:=(economia->>0)::numeric;
 if saldo::text in ('NaN','Infinity','-Infinity') or saldo<0 or saldo<>round(saldo,2)
 then raise exception 'SALDO_NAO_CONCILIADO' using errcode='PT409'; end if;
 resp:=jsonb_build_object('op',p_op,'situacao','confirmado','xerife',decisao);
 if decisao then
   tipo:=req.pedido->>'tipo';
   resultado:=p_args->>'resultado';
   if p_args-array['intencao','resultado','motivo','dificuldade','total','ferramentas','receita']<>'{}'
     or nullif(btrim(p_args->>'motivo'),'') is null or resultado is null
   then raise exception 'PARECER_OBRIGATORIO' using errcode='22023'; end if;
   if resultado='recusado' then tipo:='recusado'; end if;
 end if;

 if tipo in ('comprar','fabricar') then
   if jsonb_typeof(args->'lista') is distinct from 'string' or jsonb_typeof(args->'modelo') is distinct from 'string'
   then raise exception 'CATALOGO_INVALIDO' using errcode='22023'; end if;
   modelo:=com13_integridade.item_catalogo(args->>'lista',args->>'modelo');
   preco:=com13_integridade.preco_catalogo(modelo);
   -- Mesmo primeiro valor numérico de parseItemPrice para as duas formas compostas do catálogo.
   if modelo->>'preco'='50¢ - 5$' then preco:=0.50;
   elsif modelo->>'preco'='1$ / 10g' then preco:=1;
   elsif modelo->>'preco'='X' then preco:=0; end if;
   if modelo is null or preco is null or preco<0 then raise exception 'PRECO_OU_MODELO_INDEFINIDO' using errcode='55000'; end if;
   if tipo='comprar' then
     if args-array['lista','modelo','quantidade','destino']<>'{}' or jsonb_typeof(args->'quantidade') is distinct from 'number'
        or (args->>'quantidade') !~ '^[1-9][0-9]*$' or coalesce(args->>'destino','solto') not in ('solto','mochila','alforge')
     then raise exception 'COMPRA_INVALIDA' using errcode='22023'; end if;
     qtd:=(args->>'quantidade')::int;
     desc1:=coalesce(novo->>'freeEdit','false')='false' and not (economia->>2)::boolean;
     custo:=round(preco*(qtd-case when desc1 then 0.5 else 0 end),2);
     if desc1 then novo:=novo||jsonb_build_object('firstPurchaseDiscountUsed',true); end if;
     emitir:=true;
   else
     habilidade:=args->>'pericia';
     if args-array['lista','modelo','pericia','complementar']<>'{}'
       or (args?'complementar' and jsonb_typeof(args->'complementar')<>'boolean')
       or habilidade is null or not ((habilidade='alquimia' and modelo->>'_grupo' in ('itens','equipamentos'))
         or (habilidade='engenharia' and modelo->>'_grupo' in ('armas','equipamentos','vestuario','itens')))
     then raise exception 'FABRICACAO_INVALIDA' using errcode='22023'; end if;
     qtd:=case when habilidade='alquimia' then 4 else 1 end;
     dias:=1+floor(preco/10);
     custo:=round(preco/2,2);
     if decisao then
       if p_args->'ferramentas' is distinct from 'true'::jsonb
         or jsonb_typeof(p_args->'receita') is distinct from 'boolean'
         or jsonb_typeof(p_args->'total') is distinct from 'number'
         or jsonb_typeof(p_args->'dificuldade') is distinct from 'number'
         or resultado not in ('sucesso','critico_tempo','critico_materiais','falha','falha_critica')
         or ((p_args->>'total')::numeric >= (p_args->>'dificuldade')::numeric
              -case when (p_args->>'receita')::boolean then 6 else 0 end)
             is distinct from (resultado in ('sucesso','critico_tempo','critico_materiais'))
       then raise exception 'RESULTADO_INCOMPATIVEL' using errcode='22023'; end if;
       emitir:=resultado in ('sucesso','critico_tempo','critico_materiais');
       if resultado='critico_materiais' then custo:=round(custo/2,2);
       elsif resultado='critico_tempo' then dias:=dias/2;
       elsif resultado='falha' and args->'complementar'='true'::jsonb then
         custo:=custo+round(preco/2,2); emitir:=true;
       end if;
     else pendente:=true; end if;
   end if;
   if saldo<custo then raise exception 'SALDO_INSUFICIENTE' using errcode='PT409'; end if;
   resp:=resp||jsonb_build_object('custo',custo,'dias',dias,'quantidade',case when emitir or pendente then qtd else 0 end);
   if emitir then
     item:=com13_integridade.item_emitido(modelo,args->>'lista',args->>'modelo',qtd,coalesce(args->>'destino','solto'),gen_random_uuid());
     insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(p_mesa,item->>'id',f.id,item);
     lista:=lista||jsonb_build_array(item);
     resp:=resp||jsonb_build_object('item',item->>'id','versao',1);
   end if;
   gravar:=not pendente;
 elsif tipo='ajuste' then
   -- Correção/recompensa individual não verificável, apenas após decisão vinculada.
   if args-array['valor','motivo']<>'{}' or nullif(btrim(args->>'motivo'),'') is null
      or jsonb_typeof(args->'valor') is distinct from 'number' or (args->>'valor')::numeric=0
      or (args->>'valor')::numeric<>round((args->>'valor')::numeric,2)
      or (decisao and resultado<>'autorizado')
   then raise exception 'AJUSTE_INVALIDO' using errcode='22023'; end if;
   custo:=-(args->>'valor')::numeric;
   if saldo<custo then raise exception 'SALDO_INSUFICIENTE' using errcode='PT409'; end if;
   pendente:=not decisao;gravar:=decisao;
 elsif tipo in ('consumir','retirar','repor','oferecer','aceitar','modificar') then
   if args-array['item','versao']-(case when tipo='consumir' then 'quantidade'
        when tipo in ('oferecer','aceitar') then 'destino' when tipo='modificar' then 'alteracoes' else 'item' end) <> '{}'::jsonb
      or jsonb_typeof(args->'item') is distinct from 'string' or nullif(btrim(args->>'item'),'') is null
      or jsonb_typeof(args->'versao') is distinct from 'number' or (args->>'versao') !~ '^[1-9][0-9]*$'
   then raise exception 'ITEM_INVALIDO' using errcode='22023'; end if;
   origem:=case when tipo='aceitar' then d.dados else f.dados end;
   select * into e from com13_integridade.equipamentos eq where eq.mesa=p_mesa and eq.arma=args->>'item'
      and eq.ficha=case when tipo='aceitar' then d.id else f.id end and not eq.em_stash for update nowait;
   if not found or e.retirado is distinct from (tipo='repor')
   then raise exception 'CUSTODIA_INDISPONIVEL' using errcode='PT409'; end if;
   if e.versao<>(args->>'versao')::bigint then raise exception 'VERSAO_ITEM' using errcode='PT409'; end if;
   if tipo='repor' then item:=e.estado; e.retirado:=false;
   else
     select j,(nro-1)::int into strict item,pos from jsonb_array_elements(com13_integridade.inventario(origem))
       with ordinality src(j,nro) where j->>'id'=e.arma;
   end if;
   if exists(select from com13_integridade.intencoes_reacao t where t.mesa=p_mesa and t.resolucao is null
          and (t.entidade in(f.id,d.id) or t.entidade_alvo in(f.id,d.id)))
     or exists(select from com13_integridade.operacoes_luneta where ficha_id in(f.id,d.id) and transacao_pendente is not null)
     or exists(select from com13_integridade.situacoes_com20 t where t.mesa=p_mesa and
          t.vigente not in ('confirmada','sem_dano','cancelada','tratada','impedida'))
   then raise exception 'OPERACAO_PENDENTE' using errcode='PT409'; end if;
   perform com13_integridade.plat02_disponivel(e,item);
   n:=com13_integridade.plat02_quantidade(item);
   if tipo='consumir' then
     if jsonb_typeof(args->'quantidade') is distinct from 'number' or (args->>'quantidade') !~ '^[1-9][0-9]*$'
     then raise exception 'QUANTIDADE_INVALIDA' using errcode='22023'; end if;
     qtd:=(args->>'quantidade')::int;
     if qtd>n then raise exception 'QUANTIDADE_INSUFICIENTE' using errcode='PT409'; end if;
     item:=item||jsonb_build_object('qty',n-qtd);
     retirar:=qtd=n;
   elsif tipo='oferecer' then
     if com13_integridade.plat02x_ofertado(e)
     then raise exception 'OFERTA_VIGENTE' using errcode='PT409'; end if;
     pedido:=pedido||jsonb_build_object('destino',d.id,'destinatario',d.usuario_id,'fotoDestino',d.updated_at);
     pendente:=true;
   elsif tipo='modificar' then
     if jsonb_typeof(args->'alteracoes') is distinct from 'object' or args->'alteracoes'='{}'
       or jsonb_typeof(item->'attrs') is distinct from 'object'
     then raise exception 'ALTERACAO_INVALIDA' using errcode='22023'; end if;
     for k,valor in select key,value from jsonb_each_text(args->'alteracoes') loop
       if not (item->'attrs'?k) or k in ('nome','name','id','preco','volume','capacidade_volumes','descricao',
         'mutagenico','group','listId','modelo','kit','qty','ammoCurrent','ammoMax','autoReloadCount')
         or nullif(btrim(valor),'') is null or jsonb_typeof(args->'alteracoes'->k) not in ('string','number')
       then raise exception 'ATRIBUTO_INVALIDO' using errcode='22023'; end if;
     end loop;
     if not decisao then pendente:=true;
     else
       if resultado<>'sucesso' or jsonb_typeof(p_args->'total') is distinct from 'number'
         or jsonb_typeof(p_args->'dificuldade') is distinct from 'number'
         or (p_args->>'total')::numeric<(p_args->>'dificuldade')::numeric
       then raise exception 'TESTE_NAO_CONFIRMADO' using errcode='22023'; end if;
       item:=item||jsonb_build_object('upgraded',true,'attrs',(item->'attrs')||(args->'alteracoes'),
         'originalAttrs',coalesce(nullif(item->'originalAttrs','null'::jsonb),item->'attrs'));
       if item->>'group'='armas' and (args->'alteracoes') ?| array['tambor','municao'] then
         capacidade:=substring(coalesce(item#>>'{attrs,tambor}',item#>>'{attrs,municao}') from '^[0-9]+')::int;
         if capacidade is null or capacidade<=0 or not (item ?& array['ammoCurrent','ammoMax']) or n<>1
         then raise exception 'CAPACIDADE_INVALIDA' using errcode='22023'; end if;
         item:=item||jsonb_build_object('ammoMax',capacidade,'ammoCurrent',least(capacidade,(item->>'ammoCurrent')::int));
       end if;
     end if;
   else
     retirar:=tipo='retirar';
     item:=item||jsonb_build_object('storageLocation','solto','equipped',false);
     if tipo='aceitar' then
       item:=item-array['lastWeaponRoll','lastWeaponRollText','lastRangedRollText','lastMeleeRollText'];
       outro:=jsonb_set(d.dados,'{inventoryItems}',com13_integridade.inventario(d.dados)-pos);
     end if;
   end if;
   if not pendente then
     gravar:=true;
     if retirar then lista:=lista-pos;
     elsif tipo in ('aceitar','repor') then lista:=lista||jsonb_build_array(item);
     else lista:=jsonb_set(lista,array[pos::text],item); end if;
     resp:=resp||jsonb_build_object('item',e.arma,'versao',e.versao+1,'restante',item->'qty');
     mudar:=true;
   end if;
 elsif tipo not in ('cancelar','recusado') then raise exception 'ACAO_INVALIDA' using errcode='22023';
 end if;

 if gravar then
   novo:=jsonb_set(novo,'{inventoryItems}',lista);
   if not (novo?'firstPurchaseDiscountUsed') then novo:=novo||jsonb_build_object('firstPurchaseDiscountUsed',economia->2); end if;
   if tipo in ('comprar','fabricar','ajuste') then
     novo:=novo||jsonb_build_object('dinheiro',(saldo-custo)::text,'revisaoDinheiro',(economia->>1)::bigint+1);
     if dias>0 then
       novo:=novo||jsonb_build_object('downtimeDays',(economia->>3)::numeric+dias,
           'downtime-days',((economia->>3)::numeric+dias)::text);
     end if;
     resp:=resp||jsonb_build_object('saldo',saldo-custo,'revisaoDinheiro',novo->'revisaoDinheiro');
   end if;
   pedido:=pedido||jsonb_build_object('antes',economia,'depois',com13_integridade.plat02x_economia(novo));
 end if;
 if pendente then resp:=resp||jsonb_build_object('situacao','pendente'); end if;
 if decisao then resp:=resp||jsonb_build_object('resultado',resultado); end if;
 if tipo='cancelar' then resp:=resp||jsonb_build_object('situacao','cancelado'); end if;
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta,instante)
   values(p_mesa,p_op,autor,pedido,resp,clock_timestamp());
 perform com13_integridade.plat02_sinal(p_mesa);
 if mudar then
   update com13_integridade.equipamentos set estado=item,versao=e.versao+1,ficha=f.id,retirado=retirar
     where mesa=p_mesa and arma=e.arma and ficha=e.ficha and not em_stash and equipamentos.versao=e.versao;
   if not found then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 end if;
 if outro is not null then
   if not (outro?'firstPurchaseDiscountUsed') then
     outro:=outro||jsonb_build_object('firstPurchaseDiscountUsed',com13_integridade.plat02x_economia(d.dados)->2);
   end if;
   update public.fichas set dados=outro,updated_at=clock_timestamp() where id=d.id and mesa_id=p_mesa returning dados into validar;
   if validar is distinct from outro then raise exception 'PROJECAO_DIVERGENTE' using errcode='PT409'; end if;
 end if;
 if gravar then
   update public.fichas set dados=novo,updated_at=clock_timestamp() where id=f.id and mesa_id=p_mesa
      and updated_at is not distinct from p_atualizada returning dados into validar;
   if validar is distinct from novo then raise exception 'PROJECAO_DIVERGENTE' using errcode='PT409'; end if;
 end if;
 return resp-'xerife';
exception
 when lock_not_available then raise exception 'OCUPADO' using errcode='PT409';
 when no_data_found or too_many_rows then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409';
 when numeric_value_out_of_range or invalid_text_representation then raise exception 'VALOR_INVALIDO' using errcode='22023';
end $cmd$;

revoke all on function com13_integridade.plat02x_economia(jsonb),com13_integridade.plat02x_guardar(),
 com13_integridade.plat02x_ofertado(com13_integridade.equipamentos),com13_integridade.plat02x_reserva(),public.plat02_inventario(uuid,uuid),
 public.plat02_pessoal(uuid,uuid,uuid,text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.plat02_inventario(uuid,uuid),
 public.plat02_pessoal(uuid,uuid,uuid,text,timestamptz,jsonb) to authenticated;
do $acl$
declare f record; api boolean;
begin
 for f in select p.* from pg_proc p where p.proname in ('plat02_inventario','plat02_pessoal',
   'plat02x_economia','plat02x_guardar','plat02x_ofertado','plat02x_reserva') and
   p.pronamespace in ('public'::regnamespace,'com13_integridade'::regnamespace)
 loop
  api:=f.pronamespace='public'::regnamespace;
  if f.proowner<>'postgres'::regrole or (api and not f.prosecdef) or f.proacl is null
   or exists(select from aclexplode(f.proacl) a where a.is_grantable or
      (a.grantee<>f.proowner and not(api and a.grantee='authenticated'::regrole)))
   or exists(select from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
      where a.rolname in ('authenticated','anon') and
        (has_function_privilege(b.oid,f.oid,'EXECUTE') and (not api or a.rolname='anon')))
   or has_function_privilege('authenticated',f.oid,'execute')<>api
  then raise exception 'ACL_INCOMPATIVEL'; end if;
 end loop;
end $acl$;
commit;
