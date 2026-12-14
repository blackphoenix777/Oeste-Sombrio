-- Candidata B, após A e A2. Integração estática, sem versão operacional.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $b$
declare
 alvo regprocedure;
 ddl text;
 anterior text;
 etapa record;
begin
 if current_user<>'postgres' or current_setting('server_version_num')::int/10000<>17
 then raise exception 'BASE_INCOMPATIVEL'; end if;
 perform com13_integridade.plat02_precondicoes();
 -- A projeção da COM-21 compara atributos, mas não a posição nem o uso.
 -- Mudar esses campos requer também a projeção canônica da custódia.
 alvo:='com13_integridade.plat02_ficha()'::regprocedure;
 if not exists(select from pg_proc where oid=alvo and prosecdef and proowner='postgres'::regrole)
   then raise exception 'GUARDA_INCOMPATIVEL'; end if;
 ddl:=pg_get_functiondef(alvo);
 anterior:='perform com13_integridade.plat02_conferir(new);';
 if cardinality(string_to_array(ddl,anterior))<>2 or strpos(ddl,'POSICAO_SEM_COMANDO')>0
   then raise exception 'CONTRATO_DIVERGENTE %',alvo; end if;
 execute replace(ddl,anterior,anterior||$posicao$
      if tg_op='UPDATE' and old.mesa_id=sala and exists(
        select from jsonb_array_elements(com13_integridade.inventario(old.dados)) a
        join jsonb_array_elements(com13_integridade.inventario(new.dados)) b on a->>'id'=b->>'id'
        join com13_integridade.equipamentos eq on eq.mesa=sala and eq.ficha=new.id and eq.arma=b->>'id'
        where (coalesce(a->>'storageLocation','solto'),coalesce(a->>'equipped','false'))
           is distinct from (coalesce(b->>'storageLocation','solto'),coalesce(b->>'equipped','false'))
          and ((coalesce(eq.estado->>'storageLocation','solto'),coalesce(eq.estado->>'equipped','false'))
           is distinct from (coalesce(b->>'storageLocation','solto'),coalesce(b->>'equipped','false'))
           or (not exists(select from com13_integridade.mesas_com18 where mesa=sala)
             and not exists(select from com13_integridade.movimentos_equipamento r
               where r.mesa=sala and r.tx=pg_current_xact_id() and r.ator=auth.uid()
                and r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'personagem'=new.id::text
                and r.pedido#>>'{args,item}'=eq.arma and r.pedido->>'tipo' in ('equipar','desequipar','mover')))))
      then raise exception 'POSICAO_SEM_COMANDO' using errcode='PT409'; end if;
$posicao$);
 alvo:=null;
 -- Manter as assinaturas, ACLs e a ordem de bloqueio das funções originais.
 for etapa in select * from (values
  ('public.painel_equipamento(uuid,uuid,uuid)'::regprocedure,$orig$t.pedido#>>'{detalhes,destino}'=f.id::text and t.resposta->>'destinatario'=auth.uid()::text$orig$,$novo$t.pedido#>>'{detalhes,destino}'=f.id::text and t.resposta->>'destinatario'=auth.uid()::text
    and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=t.mesa
      and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=t.op::text)$novo$),
  ('public.plat02_ler_stash(uuid,uuid)'::regprocedure,$orig$if not found or not c.habilitado then return jsonb_build_object('habilitado',false); end if;$orig$,$novo$if not found then return jsonb_build_object('habilitado',false,'protegido',false,'xerife',m.mestre_id=auth.uid()); end if;
  if not c.habilitado then return jsonb_build_object('habilitado',false,'protegido',true,
    'tradicional',not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa),
    'combate',com13_integridade.plat02_combate(m.combate_ativo),'xerife',m.mestre_id=auth.uid()); end if;$novo$),
  ('public.plat02_ler_stash(uuid,uuid)'::regprocedure,$orig$'habilitado',true,'liberado'$orig$,$novo$'habilitado',true,'protegido',true,
    'tradicional',not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa),'liberado'$novo$),
  ('public.plat02_ler_stash(uuid,uuid)'::regprocedure,$orig$'grupo',e.estado->>'group'$orig$,$novo$'atributos',e.estado->'attrs','grupo',e.estado->>'group'$novo$),
  ('public.plat02_inventario(uuid,uuid)'::regprocedure,$orig$'foto',r.pedido->'foto','args'$orig$,$novo$'foto',r.pedido->'foto',
      'solicitante',case when m.mestre_id=auth.uid() then r.ator end,
      'nome',coalesce(r.pedido#>>'{args,modelo}',(select eq.estado->>'name' from com13_integridade.equipamentos eq
        where eq.mesa=r.mesa and eq.arma=r.pedido#>>'{args,item}')),
      'args'$novo$),
  ('public.plat02_inventario(uuid,uuid)'::regprocedure,$orig$'pendentes',(select$orig$,$novo$'ofertasEmitidas',(select coalesce(jsonb_agg(jsonb_build_object('op',o.op,'nome',o.resposta#>>'{item,name}')),'[]')
    from com13_integridade.movimentos_equipamento o join com13_integridade.equipamentos eq
     on eq.mesa=o.mesa and eq.ficha=f.id and eq.arma=o.pedido->>'arma' and eq.versao::text=o.pedido->>'versao'
    where o.mesa=p_mesa and o.ator=auth.uid() and o.pedido->>'ficha'=f.id::text
      and o.pedido->>'acao' in ('oferecer','oferecer_xerife')
      and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=o.mesa
        and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=o.op::text)),
  'pendentes',(select$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$p_acao<>'cancelar' and exists$orig$,$novo$p_acao not in ('cancelar','receber','equipar','desequipar') and exists$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$if com13_integridade.plat02_combate(m.combate_ativo) then$orig$,$novo$if com13_integridade.plat02_combate(m.combate_ativo)
    and p_acao not in ('disparar','consumir','equipar','desequipar','cancelar','receber') then$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$if not (novo?'firstPurchaseDiscountUsed') then$orig$,$novo$if not (novo?'firstPurchaseDiscountUsed')
     and not exists(select from com13_integridade.mesas_com18 where mesa=p_mesa) then$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$validar jsonb;$orig$,$novo$validar jsonb;
 entrega public.itens_entregues_pendentes; detalhe jsonb; parte jsonb; encaixe text;$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$elsif tipo in ('consumir','retirar','repor','oferecer','aceitar','modificar') then$orig$,$novo$elsif tipo='receber' then
   if args-'entrega'<>'{}' then raise exception 'ENTREGA_INVALIDA' using errcode='22023'; end if;
   if not exists(select from public.itens_entregues_pendentes where id=(args->>'entrega')::uuid
       and destinatario_user_id=autor and mesa_id=p_mesa and ficha_id=f.id and not entregue)
   then raise exception 'ENTREGA_INDISPONIVEL' using errcode='PT409'; end if;
   select * into strict entrega from public.itens_entregues_pendentes
     where id=(args->>'entrega')::uuid and destinatario_user_id=autor and mesa_id=p_mesa and ficha_id=f.id
       and not entregue for update nowait;
   if not (coalesce(novo->'receivedDeliveryIds','[]') ? entrega.id::text) then
     if exists(select from com13_integridade.equipamentos eq where eq.mesa=p_mesa and eq.arma=entrega.id::text)
     then raise exception 'ENTREGA_INCOMPATIVEL' using errcode='PT409'; end if;
     -- O gatilho de origem COM-21 verifica e registra a projeção antes do ACK.
     select coalesce(jsonb_object_agg(key,value),'{}') into detalhe
       from jsonb_each(entrega.item_data-array['nome','id','group','listId','kit','mutagenico'])
       where jsonb_typeof(value) in ('string','number','boolean') and value<>'""'::jsonb;
     item:=jsonb_build_object('id',entrega.id,'name',coalesce(entrega.item_data->>'nome',entrega.item_data->>'kit',
       entrega.item_data->>'mutagenico'),'group',entrega.item_data->>'group','listId',entrega.item_data->>'listId',
       'qty',entrega.quantidade,'attrs',detalhe,'storageLocation','solto','equipped',false);
     if item->>'group'='armas' then
       capacidade:=coalesce(substring(coalesce(detalhe->>'tambor',detalhe->>'municao') from '^[0-9]+')::int,1);
       item:=item||jsonb_build_object('ammoCurrent',capacidade,'ammoMax',capacidade);
     end if;
     perform com13_integridade.plat02_quantidade(item);
     lista:=lista||jsonb_build_array(item);
     novo:=novo||jsonb_build_object('receivedDeliveryIds',coalesce(novo->'receivedDeliveryIds','[]')||jsonb_build_array(entrega.id));
     gravar:=true;
   elsif not exists(select from com13_integridade.equipamentos eq where eq.mesa=p_mesa and eq.arma=entrega.id::text and eq.ficha=f.id)
   then raise exception 'CONCILIE_ENTREGA' using errcode='PT409'; end if;
   resp:=resp||jsonb_build_object('item',entrega.id);
 elsif tipo in ('consumir','retirar','repor','oferecer','aceitar','modificar','equipar','desequipar','mover','disparar') then$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$when tipo in ('oferecer','aceitar') then 'destino'$orig$,$novo$when tipo='mover' then 'destino' when tipo='disparar' then 'modalidade'
        when tipo in ('oferecer','aceitar') then 'destino'$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$if args-array['item','versao']-$orig$,$novo$if (args-array['item','versao']-(case when tipo='mover' then 'quantidade' else 'item' end))-$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$jsonb_typeof(args->'versao') is distinct from 'number'$orig$,$novo$coalesce(jsonb_typeof(args->'versao'),'') not in ('string','number')$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$perform com13_integridade.plat02_disponivel(e,item);
   n:=com13_integridade.plat02_quantidade(item);
   if tipo='consumir' then$orig$,$novo$n:=com13_integridade.plat02_quantidade(item);
   if tipo in ('disparar','desequipar') then
     if item->>'equipped' is distinct from 'true' or coalesce(item->>'storageLocation','solto')<>'solto'
       or com13_integridade.plat02x_ofertado(e)
     then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
     -- Somente estas ações exigem que o item pessoal esteja equipado.
     perform com13_integridade.plat02_disponivel(e,item||'{"equipped":false}'::jsonb);
   else
     perform com13_integridade.plat02_disponivel(e,item);
   end if;
   if tipo='disparar' then
     if exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa)
        or item->>'group' is distinct from 'armas' or coalesce(args->>'modalidade','') not in ('arma_longa','arma_curta')
        or public.inspecionar_equipamento_mira_combate(f.dados,args->>'modalidade',e.arma)->>'weaponIdMatchesCategory' is distinct from 'true'
        or n<>1 or coalesce((item->>'ammoCurrent')::int,0)<1
     then raise exception 'ACAO_INCOMPATIVEL' using errcode='PT409'; end if;
     item:=item||jsonb_build_object('ammoCurrent',(item->>'ammoCurrent')::int-1);
   elsif tipo in ('equipar','desequipar') then
     if coalesce(item->>'storageLocation','solto')<>'solto' then
       raise exception 'CONCILIE_EQUIPAMENTO' using errcode='PT409'; end if;
     if item->>'listId'='equipamentos_de_montaria' then
       -- Para trocar, desequipar antes. Nenhuma segunda identidade é alterada implicitamente.
       encaixe:=lower(split_part(btrim(item->>'name'),' ',1));
       if encaixe not in ('sela','barda','alforjes','alforje') or n<>1
         or (tipo='equipar' and (not exists(select from jsonb_array_elements(lista) j
            where j->>'listId'='animais' and lower(btrim(j->>'name'))='cavalo')
            or exists(select from jsonb_array_elements(lista) j where j->>'equipped'='true'
             and j->>'listId'='equipamentos_de_montaria'
             and rtrim(lower(split_part(btrim(j->>'name'),' ',1)),'s')=rtrim(encaixe,'s'))))
         or (encaixe in ('alforjes','alforje') and exists(select from jsonb_array_elements(lista) j
           where j->>'storageLocation'='alforge'))
       then raise exception 'CONCILIE_MONTARIA' using errcode='PT409'; end if;
     elsif coalesce(item->>'group','') not in ('armas','vestuario') or item->>'listId' in ('kits','animais')
     then raise exception 'CONCILIE_EQUIPAMENTO' using errcode='PT409'; end if;
     item:=item||jsonb_build_object('equipped',tipo='equipar');
   elsif tipo='mover' then
     if coalesce(args->>'destino','') not in ('mochila','solto','alforge')
        or coalesce(item->>'storageLocation','solto')=args->>'destino'
        or jsonb_typeof(args->'quantidade') is distinct from 'number' or (args->>'quantidade') !~ '^[1-9][0-9]*$'
     then raise exception 'DESTINO_INVALIDO' using errcode='22023'; end if;
     qtd:=(args->>'quantidade')::int;
     if qtd>n or (qtd<n and item->>'group'='armas' and item ? 'ammoCurrent')
     then raise exception 'PILHA_INCOMPATIVEL' using errcode='PT409'; end if;
     parte:=item||jsonb_build_object('storageLocation',args->>'destino','qty',qtd);
     if qtd=n then item:=parte;
     else
       parte:=parte||jsonb_build_object('id',gen_random_uuid());
       insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values(p_mesa,parte->>'id',f.id,parte);
       lista:=lista||jsonb_build_array(parte);
       item:=item||jsonb_build_object('qty',n-qtd);
       pedido:=pedido||jsonb_build_object('derivado',parte->>'id');
       resp:=resp||jsonb_build_object('destino',parte->>'id');
     end if;
   elsif tipo='consumir' then$novo$),
  ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$orig$return resp-'xerife';
exception$orig$,$novo$if tipo='receber' then perform public.confirmar_entrega_item(entrega.id); end if;
 return resp-'xerife';
exception$novo$)
 ) as v(rotina,trecho,substituto) loop
   if alvo is distinct from etapa.rotina then
     if alvo is not null then execute ddl; end if;
     alvo:=etapa.rotina;
     if not exists(select from pg_proc where oid=alvo and prosecdef and proowner='postgres'::regrole)
       or has_function_privilege('anon',alvo,'execute') or not has_function_privilege('authenticated',alvo,'execute')
     then raise exception 'ACL_INCOMPATIVEL'; end if;
     ddl:=replace(pg_get_functiondef(alvo),E'\r\n',E'\n');
   end if;
   anterior:=etapa.trecho;
   if cardinality(string_to_array(ddl,anterior))<>2 then raise exception 'CONTRATO_DIVERGENTE %',alvo; end if;
   ddl:=replace(ddl,anterior,etapa.substituto);
 end loop;
 execute ddl;
end $b$;
commit;
