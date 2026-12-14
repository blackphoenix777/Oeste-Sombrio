-- PLAT-02 B2. Complemento candidato após A, A2 e B. Sem adesão automática.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $base$
begin
 if current_user<>'postgres' or current_setting('server_version_num')::int/10000<>17
    or not exists(select from pg_proc where oid='com13_integridade.plat02_ficha()'::regprocedure
      and position('POSICAO_SEM_COMANDO' in prosrc)>0)
 then raise exception 'BASE_B_INCOMPATIVEL'; end if;
 perform com13_integridade.plat02_precondicoes();
end $base$;

-- Mesmos valores e precedência de volumeRules.js e getBackpackCapacity.
create function com13_integridade.plat02b_decimal(v text) returns numeric
language sql immutable strict set search_path='' as $$
 select case when btrim(v) ~ '^[0-9]+([.,][0-9]+)?$' then round(replace(btrim(v),',','.')::numeric,2) end
$$;

create function com13_integridade.plat02b_carga(d jsonb) returns void
language plpgsql stable set search_path='' as $$
declare
 i jsonb; modelo jsonb; v numeric; n int; localizacao text; nome text; lista text;
 cap numeric; mochila numeric; alforge numeric; usado_m numeric:=0; usado_a numeric:=0;
 cavalo boolean:=false; slots text[]:='{}'; encaixe text;
begin
 for i in select value from jsonb_array_elements(com13_integridade.inventario(d)) loop
   localizacao:=coalesce(i->>'storageLocation','solto');
   nome:=lower(btrim(i->>'name')); lista:=i->>'listId'; n:=com13_integridade.plat02_quantidade(i);
   if lista='animais' or (coalesce(lista,'') in ('','animais_e_equipamentos')
       and nome in ('águia','aguia','coruja','cavalo','cabra','vaca')) then
     if localizacao<>'solto' then raise exception 'ANIMAL_EM_RECIPIENTE' using errcode='PT409'; end if;
     if nome='cavalo' then cavalo:=true; end if;
     continue;
   end if;
   modelo:=com13_integridade.item_catalogo(lista,i->>'name');
   cap:=coalesce(com13_integridade.plat02b_decimal(i#>>'{attrs,capacidade_volumes}'),
     com13_integridade.plat02b_decimal(i->>'capacidade_volumes'),
     com13_integridade.plat02b_decimal(modelo->>'capacidade_volumes'));
   if nome='mochila' and mochila is null and cap>0 then mochila:=cap; end if;
   if i->>'equipped'='true' then
     if localizacao<>'solto' then raise exception 'EQUIPADO_EM_RECIPIENTE' using errcode='PT409'; end if;
     encaixe:=case when nome ~ '^alforjes?($| )' then 'alforge'
       when nome ~ '^sela($| )' then 'sela' when nome ~ '^barda($| )' then 'barda'
       when (lista='equipamentos_de_montaria' or i->>'group' in ('equipamentos_de_montaria','animais e equipamentos')) and cap>0 then 'alforge' end;
     if encaixe is not null then
       if n<>1 or encaixe=any(slots) then raise exception 'CONCILIE_MONTARIA' using errcode='PT409'; end if;
       slots:=array_append(slots,encaixe);
       if encaixe='alforge' then
         alforge:=coalesce(nullif(cap,0),case when nome like 'alforjes 2 bolsos%' then 5
           when nome like 'alforjes 4 bolsos%' then 10 when nome like 'alforjes 6 bolsos%' then 15 end);
       end if;
     end if;
   end if;
   if localizacao='solto' then continue; end if;
   -- Um volume ausente segue o fallback explícito de volumeRules, sem inventar atributos.
   v:=coalesce(com13_integridade.plat02b_decimal(i#>>'{attrs,volume}'),
     com13_integridade.plat02b_decimal(i->>'volume'),com13_integridade.plat02b_decimal(modelo->>'volume'),1);
   if localizacao='mochila' then usado_m:=usado_m+n*v;
   elsif localizacao='alforge' then
     usado_a:=usado_a+n*v;
     if not ('conteudo'=any(slots)) then slots:=array_append(slots,'conteudo'); end if;
   else raise exception 'LOCAL_PESSOAL_INVALIDO' using errcode='PT409'; end if;
 end loop;
 if usado_m>coalesce(mochila,15) or usado_a>coalesce(alforge,0)
   or ('conteudo'=any(slots) and coalesce(alforge,0)<=0)
   or (cardinality(slots)>0 and not cavalo)
 then raise exception 'CAPACIDADE_INSUFICIENTE' using errcode='PT409'; end if;
end $$;

create function com13_integridade.plat02b_divisivel(i jsonb) returns boolean
language sql immutable set search_path='' as $$
 select not (i ?| array['ammoMax','ammoCurrent','installedScopeId','attachedWeaponId'])
    and coalesce(i->>'upgraded','false')='false' and coalesce(i->>'listId','')<>'animais' and coalesce(i->>'equipped','false')='false'
    and com13_integridade.metadados_item(i)='{}'::jsonb
    and coalesce(i->>'autoReloadCount','0')='0'
$$;

-- Somente representações sem carga inequívocas. Modelos compostos ficam para conciliação.
create function com13_integridade.plat02b_sem_carga(lista text, atributos jsonb) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(lista,'') in ('armas_corpo_a_corpo','municoes','municoes_alquimicas')
  and coalesce(atributos->>'tambor','') !~ '[0-9]' and coalesce(atributos->>'municao','') !~ '[0-9]'
$$;

create function com13_integridade.plat02b_semana(d jsonb) returns bigint
language sql immutable set search_path='' as $$
 select coalesce(nullif(d->>'downtimeWeeks','')::bigint,nullif(d->>'downtime-weeks','')::bigint,0)
$$;

-- Um pagamento por ordinal, independente de replay ou mudança de Xerife.
create unique index plat02b_trabalho_pago on com13_integridade.movimentos_equipamento
 (mesa,(pedido->>'personagem'),(resposta->>'semana'))
 where pedido->>'acao'='plat02_pessoal' and pedido->>'tipo'='decidir' and resposta ? 'rendimento';

create function com13_integridade.plat02b_ficha() returns trigger
language plpgsql security definer set search_path='' as $$
declare antes bigint; depois bigint; a jsonb; b jsonb;
begin
 if new.mesa_id is null or not exists(select from com13_integridade.stash_controle where mesa=new.mesa_id)
 then return null; end if;
 if tg_op='INSERT' or old.mesa_id is distinct from new.mesa_id or
    old.dados->'inventoryItems' is distinct from new.dados->'inventoryItems' then
   -- Campos históricos fora de attrs não fazem parte de estado_equipamento.
   if exists(select from jsonb_array_elements(com13_integridade.inventario(new.dados)) i
     join com13_integridade.equipamentos eq on eq.mesa=new.mesa_id and eq.arma=i->>'id'
     where (i->'volume',i->'capacidade_volumes') is distinct from (eq.estado->'volume',eq.estado->'capacidade_volumes'))
   then raise exception 'VOLUME_DIVERGENTE' using errcode='PT409'; end if;
   perform com13_integridade.plat02b_carga(new.dados);
 end if;
 if tg_op<>'UPDATE' or old.mesa_id is distinct from new.mesa_id then return null; end if;
 -- Impedir mutação de vínculo durante reserva, mesmo em uma RPC histórica.
 for a,b in select x,y from jsonb_array_elements(com13_integridade.inventario(old.dados)) x
   join jsonb_array_elements(com13_integridade.inventario(new.dados)) y on x->>'id'=y->>'id'
   where com13_integridade.metadados_item(x) is distinct from com13_integridade.metadados_item(y)
 loop
   if exists(select from com13_integridade.recargas_em_combate q where q.mesa=new.mesa_id and q.ficha=new.id
       and q.arma=a->>'id' and q.estado='pendente')
     or exists(select from com13_integridade.equipamentos eq where eq.mesa=new.mesa_id and eq.arma=a->>'id'
       and exists(select from com13_integridade.movimentos_equipamento r where r.mesa=eq.mesa
        and ((r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'tipo'='oferecer'
          and r.pedido#>>'{args,item}'=eq.arma and r.pedido#>>'{args,versao}'=eq.versao::text)
         or (r.pedido->>'acao' in ('oferecer','oferecer_xerife') and r.pedido->>'arma'=eq.arma
           and r.pedido->>'versao'=eq.versao::text))
        and not exists(select from com13_integridade.movimentos_equipamento z where z.mesa=r.mesa
          and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=r.op::text)))
   then raise exception 'EQUIPAMENTO_RESERVADO' using errcode='PT409'; end if;
 end loop;
 if exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then return null; end if;
 antes:=com13_integridade.plat02b_semana(old.dados); depois:=com13_integridade.plat02b_semana(new.dados);
 if antes<0 or depois<antes or (new.dados ? 'downtime-weeks' and new.dados->>'downtime-weeks' is distinct from depois::text
    and new.dados->'downtime-weeks' is distinct from old.dados->'downtime-weeks')
 then raise exception 'SEMANA_DIVERGENTE' using errcode='PT409'; end if;
 -- Sem recibo de Profissão, só o escritor de retreino pode avançar o contador.
 -- O resultado do retreino muda duas perícias. Não é autorização de crédito.
 if depois>antes and not exists(
   select from com13_integridade.movimentos_equipamento r where r.mesa=new.mesa_id and r.tx=pg_current_xact_id()
    and r.ator=auth.uid() and r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'tipo'='decidir'
    and r.pedido->>'personagem'=new.id::text and r.resposta ? 'rendimento'
    and r.resposta->>'semana'=depois::text and depois=antes+1)
   and (select count(distinct regexp_replace(k,'-d(4|6|8|10|12)$',''))
        from jsonb_object_keys(old.dados||new.dados) k where k ~ '^(pericia|combate)-.+-d(4|6|8|10|12)$'
          and coalesce(old.dados->>k,'false') is distinct from coalesce(new.dados->>k,'false'))<2
 then raise exception 'SEMANA_DIVERGENTE' using errcode='PT409'; end if;
 return null;
end $$;
create trigger zz_plat02b_ficha after insert or update of dados,mesa_id on public.fichas
 for each row execute function com13_integridade.plat02b_ficha();

-- Contexto literal devolvido ao próprio titular. A autoridade vem das linhas travadas.
create function com13_integridade.plat02b_contexto(m public.mesas,f public.fichas) returns jsonb
language plpgsql stable set search_path='' as $$
declare t jsonb; s jsonb:=m.combate_ativo;
begin
 if not com13_integridade.plat02_combate(s) then return '{}'::jsonb; end if;
 select x into t from jsonb_array_elements(s->'ordem') x join public.mesa_tokens mt on mt.id::text=x->>'token_id'
   where mt.mesa_id=m.id and mt.owner_ref=f.id and mt.owner_user_id=f.usuario_id and mt.owner_type='player'
   order by (x->>'token_id'=s->'ordem'->((s->>'turno_atual_idx')::int)->>'token_id') desc limit 1;
 return jsonb_build_object('combate',s->>'id','versao',s->>'versao','rodada',s->>'round',
   'token',t->>'token_id','acao',t#>>'{action_state,version}','mira',t#>>'{action_state,aimState,generation}');
end $$;

-- Consumo de mira e débito têm o mesmo UUID e a mesma transação.
create function com13_integridade.plat02b_disparo(m public.mesas,f public.fichas,e com13_integridade.equipamentos,
  operacao uuid,args jsonb) returns jsonb language plpgsql set search_path='' as $$
declare c jsonb:=com13_integridade.plat02b_contexto(m,f); t jsonb; mira jsonb; rolagem jsonb; consumo jsonb;
 s jsonb:=m.combate_ativo; modo text:=args->>'modalidade'; extra int;
begin
 if coalesce(f.dados->>'freeEdit','false')<>'false' or args->'contexto' is distinct from c or cardinality(com14.incapacitacoes(f.dados))>0
   or exists(select from com13_integridade.mesas_6b_ativo where mesa_id=m.id)
   or exists(select from com13_integridade.mesas_com18 where mesa=m.id)
 then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 if c='{}' then
   if args->'linhaDeVisao'='true'::jsonb then raise exception 'MIRA_DIVERGENTE' using errcode='PT409'; end if;
   return jsonb_build_object('ataque',operacao);
 end if;
 select x into strict t from jsonb_array_elements(s->'ordem') x
   join public.mesa_tokens mt on mt.id::text=x->>'token_id'
   where mt.mesa_id=m.id and mt.owner_ref=f.id and mt.owner_user_id=auth.uid() and mt.owner_type='player'
   for share of mt nowait;
 if c->>'token' is null or t->>'token_id' is distinct from c->>'token'
    or coalesce((t#>>'{action_state,reservedActions}')::int,0)>0
    or exists(select from jsonb_array_elements(t#>'{action_state,ledger}') l where l->>'status'='reserved')
 then raise exception 'OPERACAO_PENDENTE' using errcode='PT409'; end if;
 mira:=t#>'{action_state,aimState}';
 if mira->>'status'='active' then
   if args->'linhaDeVisao' is distinct from 'true'::jsonb or mira->>'weaponId' is distinct from e.arma
     or mira->>'weaponCategory' is distinct from modo or c->>'mira' is null
   then raise exception 'MIRA_DIVERGENTE' using errcode='PT409'; end if;
   rolagem:=com13_integridade.rolar_componente((mira->>'dieSides')::int,false);
   consumo:=com13_integridade.gerenciar_mira_combate(m.id,(c->>'combate')::uuid,(c->>'token')::uuid,
     'consume','plat02-'||operacao,modo,e.arma,p_target_token_id=>(mira->>'targetTokenId')::uuid,
     p_mapa_id=>(s->>'mapa_id')::uuid,p_round=>(c->>'rodada')::int,p_expected_combat_version=>(c->>'versao')::bigint,
     p_expected_action_version=>(c->>'acao')::bigint,
     p_roll_meta=>jsonb_build_object('rolledValue',rolagem->'total','totalBonus',(rolagem->>'total')::int+coalesce((mira->>'elevationBonus')::int,0)));
   if consumo#>>'{result,idempotentReplay}' is distinct from 'false' or consumo#>>'{result,consumeStatus}' is distinct from 'confirmed'
     or consumo#>>'{result,consumedDieSides}' is distinct from rolagem->>'lados'
   then raise exception 'MIRA_DIVERGENTE' using errcode='PT409'; end if;
   extra:=coalesce((consumo#>>'{result,consumedElevationBonus}')::int,0);
   return jsonb_build_object('ataque',operacao,'mira',rolagem||jsonb_build_object('geracao',c->>'mira',
     'elevacao',extra,'totalBonus',(rolagem->>'total')::int+extra));
 end if;
 if args->'linhaDeVisao'='true'::jsonb then raise exception 'MIRA_DIVERGENTE' using errcode='PT409'; end if;
 return jsonb_build_object('ataque',operacao);
end $$;

-- Para uso, nunca para transferência. A luneta instalada permanece vinculada.
create function com13_integridade.plat02b_uso(f public.fichas,e com13_integridade.equipamentos,i jsonb,modo text) returns void
language plpgsql set search_path='' as $$
declare a jsonb; vinculo jsonb;
begin
 if e.ficha is distinct from f.id or e.em_stash or e.retirado or i->>'equipped' is distinct from 'true'
    or exists(select from com13_integridade.armas_instancia a1 where a1.mesa=e.mesa and a1.arma=e.arma)
    or i->>'group' is distinct from 'armas' or coalesce(i->>'storageLocation','solto')<>'solto'
    or com13_integridade.plat02_quantidade(i)<>1 or com13_integridade.plat02x_ofertado(e)
    or coalesce(modo,'') not in ('arma_curta','arma_longa')
    or not (i ?& array['ammoCurrent','ammoMax']) or i->>'attachedWeaponId' is not null or i->>'ammoCurrent' is null or i->>'ammoMax' is null
    or com13_integridade.estado_equipamento(i) is distinct from com13_integridade.estado_equipamento(e.estado)
 then raise exception 'EQUIPAMENTO_INDISPONIVEL' using errcode='PT409'; end if;
 vinculo:=public.inspecionar_equipamento_mira_combate(f.dados,modo,e.arma);
 if vinculo->>'weaponIdMatchesCategory' is distinct from 'true' then raise exception 'MODALIDADE_INVALIDA' using errcode='PT409'; end if;
 if com13_integridade.metadados_item(i)<>'{}' then
   select j into strict a from jsonb_array_elements(com13_integridade.inventario(f.dados)) j
     where j->>'id'=i->>'installedScopeId' and j->>'attachedWeaponId'=e.arma;
   if modo<>'arma_longa' or vinculo->>'hasEnhancedScope' is distinct from 'true'
      or vinculo->>'scopeItemId' is distinct from a->>'id'
      or not exists(select from com13_integridade.equipamentos eq where eq.ficha=f.id and eq.mesa=f.mesa_id
         and eq.arma=a->>'id' and not eq.em_stash and not eq.retirado and not com13_integridade.plat02x_ofertado(eq))
   then raise exception 'VINCULO_INCOMPATIVEL' using errcode='PT409'; end if;
 end if;
end $$;

-- Projeção temporária para as guardas de uso após verificação do par.
create function com13_integridade.plat02b_para_uso(i jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select (i-array['installedScopeId','installedScopeName','scopeName','scopeAttachedAt','scopeAttachedBy',
   'scopeBindingVersion','_justReloaded'])||'{"equipped":false}'::jsonb
$$;

-- A mesma reserva privada da COM-21. Não gerar recibo ou versão de 6B para este caminho.
create function com13_integridade.plat02b_recarga(m public.mesas, p_ficha_id uuid, operacao uuid,
 acao text, foto timestamptz, args jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare f public.fichas; e com13_integridade.equipamentos; q com13_integridade.recargas_em_combate;
 i jsonb; pos int; modelo record; pedido jsonb; resp jsonb; contexto jsonb; t jsonb;
 s jsonb:=m.combate_ativo; combate boolean:=com13_integridade.plat02_combate(s);
 narrativa boolean:=acao='atestar_recarga'; nova boolean:=acao='recarregar';
 anterior int; alvo int; custo int; pago int:=0; modo text; rota text; chave uuid; parcela int;
begin
 select * into strict f from public.fichas where id=p_ficha_id and mesa_id=m.id for update nowait;
 if exists(select from com13_integridade.mesas_com18 where mesa=m.id)
    or f.dados->>'tipo_ficha' is distinct from 'jogador' or coalesce(f.dados->>'freeEdit','false')<>'false'
    or (narrativa and (m.mestre_id is distinct from auth.uid() or f.usuario_id=auth.uid()))
    or (not narrativa and f.usuario_id is distinct from auth.uid())
    or com13_integridade.usuario_na_mesa(m.id,f.usuario_id) is not true
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 perform from public.membros_mesa mm where mm.mesa_id=m.id and mm.usuario_id=f.usuario_id for share nowait;
 if (not found and f.usuario_id<>m.mestre_id) or foto is null or f.updated_at is distinct from foto or not isfinite(foto)
    or cardinality(com14.incapacitacoes(f.dados))>0
    or exists(select from com13_integridade.operacoes_luneta o where o.ficha_id=f.id and o.transacao_pendente is not null)
    or exists(select from com13_integridade.intencoes_reacao r where r.mesa=m.id and r.resolucao is null
       and (r.entidade=f.id or r.entidade_alvo=f.id))
    or exists(select from com13_integridade.situacoes_com20 z where z.mesa=m.id and z.vigente not in
       ('confirmada','sem_dano','cancelada','tratada','impedida'))
 then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 perform com13_integridade.plat02_conferir(f);
 contexto:=com13_integridade.plat02b_contexto(m,f);
 if args->'contexto' is distinct from contexto then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 if nova then
   if coalesce(args->>'versao','') !~ '^[1-9][0-9]*$' or args-array['item','versao','modalidade','contexto']<>'{}' then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
   chave:=operacao; modo:=args->>'modalidade';
   if exists(select from com13_integridade.recargas_em_combate where mesa=m.id and ficha=f.id and estado='pendente')
   then raise exception 'EQUIPAMENTO_RESERVADO' using errcode='PT409'; end if;
 else
   if not combate or args-array['intencao','pagas','contexto','acoes']<>'{}'
      or (not narrativa and args?'acoes') then raise exception 'PEDIDO_INVALIDO' using errcode='22023'; end if;
   chave:=(args->>'intencao')::uuid;
   select * into strict q from com13_integridade.recargas_em_combate where mesa=m.id and ficha=f.id and titular=f.usuario_id
     and op=chave and estado='pendente' for update nowait;
   if q.pagas::text is distinct from args->>'pagas' or q.combate::text is distinct from contexto->>'combate'
     or q.token::text is distinct from contexto->>'token' then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
   modo:=q.modalidade;
 end if;
 select * into strict e from com13_integridade.equipamentos where mesa=m.id and ficha=f.id
   and arma=case when nova then args->>'item' else q.arma end for update nowait;
 select j,(ord-1)::int into strict i,pos from jsonb_array_elements(com13_integridade.inventario(f.dados))
   with ordinality x(j,ord) where j->>'id'=e.arma;
 perform com13_integridade.plat02b_uso(f,e,i,modo);
 if nova then
   if e.versao::text is distinct from args->>'versao' then raise exception 'VERSAO_ITEM' using errcode='PT409'; end if;
   perform com13_integridade.plat02_disponivel(e,com13_integridade.plat02b_para_uso(i));
 end if;
 select * into strict modelo from com13_integridade.modelo_recarga(i->>'listId',i->>'name',i#>>'{attrs,recarga}');
 anterior:=(i->>'ammoCurrent')::int;
 if anterior is null or (i->>'ammoMax') is null or anterior not between 0 and (i->>'ammoMax')::int-1
 then raise exception 'CARGA_INVALIDA' using errcode='PT409'; end if;
 alvo:=case when modelo.unitaria then anterior+1 else (i->>'ammoMax')::int end;
 custo:=case when not combate then 0 when e.carregador_automatico then 1 else modelo.custo end;
 rota:='livre';
 if combate then
   t:=s->'ordem'->((s->>'turno_atual_idx')::int);
   if contexto->>'token' is null or contexto->>'rodada' is null or contexto->>'combate' is null
      or t->>'token_id' is distinct from contexto->>'token' or not exists(
         select from public.mesa_tokens mt where mt.mesa_id=m.id and mt.id=(contexto->>'token')::uuid
         and mt.owner_user_id=f.usuario_id and mt.owner_ref=f.id for share nowait)
   then raise exception 'TURNO_DIVERGENTE' using errcode='PT409'; end if;
   if t->'action_state' ? 'initialBudget' then
     if coalesce(t#>>'{action_state,initialBudget}','') !~ '^[0-9]+$'
       or jsonb_typeof(t#>'{action_state,ledger}') is distinct from 'array' or contexto->>'acao' is null
     then raise exception 'ORCAMENTO_INVALIDO' using errcode='PT409'; end if;
     rota:='orcamento';
   else
     if t->'action_state' ?| array['ledger','reservedActions','remainingBudget'] then
       raise exception 'ORCAMENTO_INVALIDO' using errcode='PT409';
     end if;
     rota:='narrativa';
     if f.usuario_id=m.mestre_id then raise exception 'SEM_PARECER_INDEPENDENTE' using errcode='55000'; end if;
   end if;
   if exists(select from jsonb_array_elements(t#>'{action_state,ledger}') l where l->>'status'='reserved')
      or coalesce((t#>>'{action_state,reservedActions}')::int,0)>0
   then raise exception 'OPERACAO_PENDENTE' using errcode='PT409'; end if;
   if not nova then
     if q.saldo<>anterior or q.alvo<>alvo or q.total<>custo or q.capacidade<>(i->>'ammoMax')::int
       or narrativa is distinct from (rota='narrativa')
       or not exists(select from com13_integridade.movimentos_equipamento r where r.mesa=m.id and r.op=chave
         and r.ator=f.usuario_id and r.pedido->>'tipo'='recarregar' and r.pedido->>'rota'=rota
         and r.pedido#>>'{args,versao}'=e.versao::text and r.pedido#>>'{args,item}'=e.arma)
     then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
   end if;
   if rota='orcamento' then
     pago:=com13_integridade.pagar_recarga(m.id,(contexto->>'combate')::uuid,(contexto->>'token')::uuid,
        (contexto->>'rodada')::int,chave,coalesce(q.pagas,0),custo,(contexto->>'acao')::bigint);
     if pago<=coalesce(q.pagas,0) then raise exception 'SEM_ACOES' using errcode='PT409'; end if;
   elsif narrativa then
     if coalesce(args->>'acoes','') !~ '^[1-9][0-9]*$' or jsonb_typeof(args->'acoes')<>'number'
     then raise exception 'PARCELA_INVALIDA' using errcode='22023'; end if;
     parcela:=(args->>'acoes')::int;
     if parcela>custo-q.pagas then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
     pago:=q.pagas+parcela;
     perform com14.evento_atual(m.id,q.token,'recarga','acao');
   end if;
   if nova then
     insert into com13_integridade.recargas_em_combate(mesa,op,combate,token,ficha,titular,arma,modalidade,total,pagas,
       rodada,saldo,alvo,capacidade,estado) values(m.id,chave,(contexto->>'combate')::uuid,(contexto->>'token')::uuid,
       f.id,f.usuario_id,e.arma,modo,custo,pago,(contexto->>'rodada')::int,anterior,alvo,(i->>'ammoMax')::int,
       case when pago=custo then 'concluida' else 'pendente' end);
   else
     update com13_integridade.recargas_em_combate set pagas=pago,rodada=(contexto->>'rodada')::int,
        estado=case when pago=custo then 'concluida' else 'pendente' end where mesa=m.id and op=chave and estado='pendente';
     if not found then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
   end if;
 end if;
 pedido:=jsonb_build_object('acao','plat02_pessoal','personagem',f.id,'tipo',acao,'args',args,'foto',foto,'rota',rota);
 resp:=jsonb_build_object('op',operacao,'situacao','confirmado','xerife',narrativa,'recarga',chave,'pagas',pago,'total',custo,'versao',e.versao+case when pago=custo then 1 else 0 end,
    'item',e.arma,'rota',rota,'saldoCarga',case when pago=custo then alvo else anterior end,'emCurso',pago<custo);
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta,instante)
   values(m.id,operacao,auth.uid(),pedido,resp,clock_timestamp());
 if pago=custo then
   i:=i||jsonb_build_object('ammoCurrent',alvo);
   update com13_integridade.equipamentos set estado=i,versao=versao+1
     where mesa=m.id and ficha=f.id and arma=e.arma and versao=e.versao;
   if not found then raise exception 'VERSAO_ITEM' using errcode='PT409'; end if;
   update public.fichas set dados=jsonb_set(f.dados,array['inventoryItems',pos::text],i),updated_at=clock_timestamp()
     where id=f.id and mesa_id=m.id and usuario_id=f.usuario_id and updated_at=foto;
   if not found then raise exception 'ESTADO_DESATUALIZADO' using errcode='PT409'; end if;
 end if;
 perform com13_integridade.plat02_sinal(m.id);
 return resp-'xerife';
end $$;

create function com13_integridade.plat02b_reserva() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from com13_integridade.recargas_em_combate q
    join com13_integridade.movimentos_equipamento r on r.mesa=q.mesa and r.op=q.op
      and r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'tipo'='recarregar'
    where q.mesa=old.mesa and q.ficha=old.ficha and q.arma=old.arma and q.estado='pendente')
 then raise exception 'EQUIPAMENTO_RESERVADO' using errcode='PT409'; end if;
 return new;
end $$;
create trigger plat02b_reserva before update on com13_integridade.equipamentos
 for each row execute function com13_integridade.plat02b_reserva();

-- Uma oferta pode ser registrada sem UPDATE da custódia. Serializar também esse caminho.
create function com13_integridade.plat02b_oferta() returns trigger
language plpgsql security definer set search_path='' as $$
declare id_item text;
begin
 if new.pedido->>'acao' in ('oferecer','oferecer_xerife') then
   id_item:=new.pedido->>'arma';
 elsif new.pedido->>'acao'='plat02_pessoal' and new.pedido->>'tipo'='oferecer' then
   id_item:=new.pedido#>>'{args,item}';
 else return new; end if;
 if exists(select from com13_integridade.stash_controle where mesa=new.mesa) and exists(
    select from com13_integridade.recargas_em_combate where mesa=new.mesa and arma=id_item and estado='pendente')
 then raise exception 'EQUIPAMENTO_RESERVADO' using errcode='PT409'; end if;
 return new;
end $$;
create trigger plat02b_oferta before insert on com13_integridade.movimentos_equipamento
 for each row execute function com13_integridade.plat02b_oferta();

-- Complementar somente a emissão nova nos regimes protegidos. Não tocar em itens anteriores.
create function com13_integridade.plat02b_emitido(sala uuid,i jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
begin
 if i->>'group'='armas' and exists(select from com13_integridade.stash_controle where mesa=sala) then
   if com13_integridade.plat02b_sem_carga(i->>'listId',i->'attrs')
   then return i-array['ammoCurrent','ammoMax','autoReloadCount']; end if;
   if coalesce(i#>>'{attrs,tambor}',i#>>'{attrs,municao}','') !~ '^[1-9][0-9]*$'
   then raise exception 'CARGA_NAO_RECONHECIDA' using errcode='PT409'; end if;
 end if;
 return i;
end $$;

-- O Xerife vê os termos aplicáveis à Profissão antes do parecer.
-- O cliente não fornece total, faces nem bônus numérico no comando.
create function com13_integridade.plat02b_bonus(d jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('nome',b->>'nome','dados',nullif(lower(btrim(b->>'diceExpr')),''),
   'fixo',case when jsonb_typeof(b->'flatValue')='number' then b->'flatValue' else '0'::jsonb end) order by ord),'[]')
 from jsonb_array_elements(case when jsonb_typeof(d->'activeBuffs')='array' then d->'activeBuffs' else '[]' end)
    with ordinality z(b,ord)
 where b->>'tipo_efeito'='buff_geral' or (b->>'tipo_efeito'='buff_pericia' and exists(
   select from jsonb_array_elements_text(case when jsonb_typeof(b->'pericias_afetadas')='array'
     then b->'pericias_afetadas' else '[]' end) p
   where regexp_replace(translate(lower(p),'ãáâà','aaaa'),'[^a-z0-9]','','g')='profissao'))
$$;
create function com13_integridade.plat02b_profissao(d jsonb,dados jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare b jsonb; partes text[]; n int; soma numeric:=0; face int; faces jsonb:='[]'; teste jsonb;
begin
 for b in select value from jsonb_array_elements(com13_integridade.plat02b_bonus(d)) loop
   if b->>'dados' is null then soma:=soma+(b->>'fixo')::numeric;
   else
     partes:=regexp_match(b->>'dados','^([0-9]*)d(4|6|8|10|12)$');
     if partes is null then raise exception 'BONUS_NAO_CONCILIADO' using errcode='PT409'; end if;
     n:=coalesce(nullif(partes[1],'')::int,1);
     -- Limite técnico para impedir laço descontrolado sobre dados de ficha editáveis.
     if n>1024 or jsonb_array_length(faces)+n>1024 then raise exception 'BONUS_NAO_CONCILIADO' using errcode='PT409'; end if;
     for k in 1..n loop
       face:=com13_integridade.dado_ataque(partes[2]::int);
       soma:=soma+face; faces:=faces||jsonb_build_array(face);
     end loop;
   end if;
 end loop;
 teste:=com13_integridade.teste_oficio(d,'profissao',dados,0);
 return teste||jsonb_build_object('bonus',soma,'facesBonus',faces,'total',(teste->>'total')::numeric+soma);
end $$;

-- Recibo mínimo do próprio autor após revogação. Sem leitura da mesa, estoque ou histórico.
create function public.plat02_estado_autor(p_mesa uuid,p_op uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s text;
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or p_op is null or p_mesa is null
 then raise exception 'SEM_AUTORIZACAO' using errcode='42501'; end if;
 select case when r.pedido->>'acao'='encerrado' then 'encerrado'
    when r.resposta->>'situacao' in ('confirmado','cancelado','pendente') then r.resposta->>'situacao' end into s
   from com13_integridade.movimentos_equipamento r where r.mesa=p_mesa and r.op=p_op and r.ator=auth.uid()
    and r.pedido->>'acao' in ('plat02_pessoal','plat02_stash','encerrado')
    and not exists(select from public.mesas m where m.id=p_mesa and (m.mestre_id=auth.uid() or
       (coalesce(r.resposta->>'xerife','false')<>'true' and exists(
         select from public.membros_mesa mm where mm.mesa_id=m.id and mm.usuario_id=auth.uid()))));
 return jsonb_build_object('op',p_op,'situacao',coalesce(s,'desconhecido'));
end $$;
revoke all on function public.plat02_estado_autor(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.plat02_estado_autor(uuid,uuid) to authenticated;

-- Reaproveitar os corpos homologados. Uma âncora ausente ou ambígua aborta a candidata.
do $integracao$
declare etapa record; ddl text; anterior text; novo text; alvo regprocedure;
 pessoal regprocedure:='public.plat02_pessoal(uuid,uuid,uuid,text,timestamptz,jsonb)'::regprocedure;
 painel regprocedure:='public.plat02_inventario(uuid,uuid)'::regprocedure;
begin
 for etapa in select * from (values
 (painel,$a$'itens',(select$a$,$b$'contexto',com13_integridade.plat02b_contexto(m,f),
   'semana',com13_integridade.plat02b_semana(f.dados)+1,
   'recarga',(select jsonb_build_object('intencao',q.op,'item',q.arma,'pagas',q.pagas,'total',q.total,
       'nome',eq.estado->>'name','rota',r.pedido->>'rota','titular',q.titular)
     from com13_integridade.recargas_em_combate q
     join com13_integridade.movimentos_equipamento r on r.mesa=q.mesa and r.op=q.op
       and r.pedido->>'acao'='plat02_pessoal' and r.pedido->>'tipo'='recarregar'
     join com13_integridade.equipamentos eq on eq.mesa=q.mesa and eq.arma=q.arma and eq.ficha=q.ficha
     where q.mesa=p_mesa and q.ficha=f.id and q.estado='pendente'),
   'itens',(select$b$),
 (painel,$a$'args',r.pedido->'args'$a$,$b$'args',r.pedido->'args','bonus',case when r.pedido->>'tipo'='profissao'
       then com13_integridade.plat02b_bonus(f.dados) end$b$),
 ('com13_integridade.plat02_entrega()'::regprocedure,
 $a$perform from public.membros_mesa where mesa_id=new.mesa_id$a$,
 $b$if new.destinatario_user_id=auth.uid() or new.item_data ?| array['installedScopeId','attachedWeaponId','ammoCurrent','em_stash']
    then raise exception 'ENTREGA_INCOMPATIVEL' using errcode='PT409'; end if;
    perform from public.membros_mesa where mesa_id=new.mesa_id$b$),
 (pessoal,$a$not decisao and autor is distinct from f.usuario_id$a$,$b$not decisao and p_acao<>'atestar_recarga' and autor is distinct from f.usuario_id$b$),
 (pessoal,$a$if p_acao not in ('cancelar','receber','equipar','desequipar') and exists$a$,$b$if p_acao in ('recarregar','continuar_recarga','atestar_recarga','abandonar') then
   if p_acao='abandonar' then
     if args-'intencao'<>'{}' or autor is distinct from f.usuario_id
        or not exists(select from com13_integridade.recargas_em_combate q
           join com13_integridade.movimentos_equipamento h on h.mesa=q.mesa and h.op=q.op
            and h.pedido->>'acao'='plat02_pessoal' and h.pedido->>'tipo'='recarregar'
           where q.mesa=p_mesa and q.ficha=f.id and q.op=(args->>'intencao')::uuid and q.titular=autor and q.estado='pendente')
     then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
     if public.abandonar_recarga(p_mesa,(args->>'intencao')::uuid) is distinct from 'abandonada'
     then raise exception 'PARCELA_DIVERGENTE' using errcode='PT409'; end if;
     resp:=jsonb_build_object('op',p_op,'situacao','cancelado','xerife',false);
     insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta,instante)
      values(p_mesa,p_op,autor,jsonb_build_object('acao','plat02_pessoal','tipo',p_acao,'args',args,
        'foto',p_atualizada,'personagem',p_ficha),resp,clock_timestamp());
     perform com13_integridade.plat02_sinal(p_mesa);
     return resp-'xerife';
   end if;
   return com13_integridade.plat02b_recarga(m,p_ficha,p_op,p_acao,p_atualizada,args);
 end if;
 if p_acao not in ('cancelar','receber','equipar','desequipar') and exists$b$),
 (pessoal,$a$req.pedido->>'tipo' not in ('fabricar','modificar','ajuste')$a$,$b$req.pedido->>'tipo' not in ('fabricar','modificar','ajuste','profissao','saque')$b$),
 (pessoal,$a$'motivo','dificuldade','total','ferramentas','receita']<>'{}'$a$,$b$'motivo','dificuldade','total','ferramentas','receita','bonusConferidos']<>'{}'
      or (p_args?'bonusConferidos' and tipo<>'profissao')$b$),
 (pessoal,$a$if tipo in ('comprar','fabricar') then$a$,$b$if tipo='profissao' then
   if coalesce(novo->>'freeEdit','false')<>'false' or args-'semana'<>'{}' or args->>'semana' is distinct from (com13_integridade.plat02b_semana(novo)+1)::text
     or (not decisao and (autor=m.mestre_id or exists(select from com13_integridade.movimentos_equipamento w
       where w.mesa=p_mesa and w.ator=autor and w.pedido->>'tipo'='profissao' and w.pedido->>'personagem'=f.id::text
       and w.pedido#>>'{args,semana}'=args->>'semana' and not exists(select from com13_integridade.movimentos_equipamento z
         where z.mesa=w.mesa and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=w.op::text))))
   then raise exception 'SEMANA_DIVERGENTE' using errcode='PT409'; end if;
   resp:=resp||jsonb_build_object('semana',args->>'semana');
   if decisao then
     if resultado<>'autorizado' or p_args-array['intencao','motivo','resultado','bonusConferidos']<>'{}'
       or p_args->'bonusConferidos' is distinct from com13_integridade.plat02b_bonus(f.dados)
     then raise exception 'PARECER_INVALIDO' using errcode='22023'; end if;
     select coalesce(jsonb_agg(lado order by lado),'[]') into detalhe from unnest(array[4,6,8,10,12]) lado
       where f.dados->>('pericia-profissao-d'||lado)='true';
     detalhe:=com13_integridade.plat02b_profissao(f.dados,detalhe);
     custo:=-round(greatest(0,(detalhe->>'total')::numeric),2);
     novo:=novo||jsonb_build_object('downtimeWeeks',(args->>'semana')::bigint,'downtime-weeks',args->>'semana');
     resp:=resp||jsonb_build_object('teste',detalhe,'rendimento',-custo);
     gravar:=true;
   else pendente:=true; end if;
 elsif tipo in ('comprar','fabricar','saque') then$b$),
 (pessoal,$a$if tipo='comprar' then$a$,$b$if tipo='saque' then
     if coalesce(novo->>'freeEdit','false')<>'false' or args-array['lista','modelo','quantidade']<>'{}' or jsonb_typeof(args->'quantidade') is distinct from 'number'
       or (args->>'quantidade') !~ '^[1-9][0-9]*$' or (decisao and resultado<>'autorizado')
       or (not decisao and autor=m.mestre_id)
     then raise exception 'SAQUE_INVALIDO' using errcode='22023'; end if;
     qtd:=(args->>'quantidade')::int; pendente:=not decisao; emitir:=decisao;
   elsif tipo='comprar' then$b$),
 (pessoal,$a$if tipo in ('comprar','fabricar','ajuste') then$a$,$b$if tipo in ('comprar','fabricar','ajuste','profissao') then$b$),
 (pessoal,$a$if (args-array['item','versao']-(case$a$,$b$if (args-array['item','versao']-(case when tipo='disparar' then array['contexto','linhaDeVisao'] else array[]::text[] end)-(case$b$),
 (pessoal,$a$perform com13_integridade.plat02_disponivel(e,item||'{"equipped":false}'::jsonb);$a$,$b$if tipo='disparar' then
       perform com13_integridade.plat02b_uso(f,e,item,args->>'modalidade');
       perform com13_integridade.plat02_disponivel(e,com13_integridade.plat02b_para_uso(item));
     else
       perform com13_integridade.plat02_disponivel(e,item||'{"equipped":false}'::jsonb);
     end if;$b$),
 (pessoal,$a$item:=item||jsonb_build_object('ammoCurrent',(item->>'ammoCurrent')::int-1);$a$,$b$resp:=resp||com13_integridade.plat02b_disparo(m,f,e,p_op,args);
     item:=item||jsonb_build_object('ammoCurrent',(item->>'ammoCurrent')::int-1);
     resp:=resp||jsonb_build_object('saldoCarga',item->'ammoCurrent');$b$),
 (pessoal,$a$if qtd>n or (qtd<n and item->>'group'='armas' and item ? 'ammoCurrent')$a$,$b$if qtd>n or (qtd<n and (e.carregador_automatico or not com13_integridade.plat02b_divisivel(item)))$b$),
 (pessoal,$a$pedido:=pedido||jsonb_build_object('derivado',parte->>'id');$a$,$b$pedido:=pedido||jsonb_build_object('derivado',parte->>'id','origem',e.arma,'versaoOrigem',e.versao,
         'antesQtd',n,'restante',n-qtd,'separadas',qtd);$b$),
 (pessoal,$a$capacidade:=coalesce(substring(coalesce(detalhe->>'tambor',detalhe->>'municao') from '^[0-9]+')::int,1);
       item:=item||jsonb_build_object('ammoCurrent',capacidade,'ammoMax',capacidade);$a$,$b$if not com13_integridade.plat02b_sem_carga(item->>'listId',detalhe) then
         if coalesce(detalhe->>'tambor',detalhe->>'municao','') !~ '^[1-9][0-9]*$'
         then raise exception 'CARGA_NAO_RECONHECIDA' using errcode='PT409'; end if;
         capacidade:=coalesce(detalhe->>'tambor',detalhe->>'municao')::int;
         item:=item||jsonb_build_object('ammoCurrent',capacidade,'ammoMax',capacidade);
       end if;$b$),
 (pessoal,$a$item:=com13_integridade.item_emitido(modelo,args->>'lista',args->>'modelo',qtd,coalesce(args->>'destino','solto'),gen_random_uuid());$a$,$b$item:=com13_integridade.plat02b_emitido(p_mesa,com13_integridade.item_emitido(modelo,args->>'lista',args->>'modelo',qtd,coalesce(args->>'destino','solto'),gen_random_uuid()));$b$),

 (pessoal,$a$if modelo is null or preco is null or preco<0 then$a$,$b$if modelo is null or (tipo<>'saque' and (preco is null or preco<0)) then$b$),
 (pessoal,$a$return r.resposta-'xerife';$a$,$b$return (r.resposta-'xerife')||jsonb_build_object('repetido',true)||
     coalesce((select jsonb_build_object('estadoRecarga',q.estado,'emCurso',q.estado='pendente','pagas',q.pagas)
       from com13_integridade.recargas_em_combate q where q.mesa=p_mesa and q.ficha=p_ficha
       and q.op::text=r.resposta->>'recarga'),'{}'::jsonb);$b$),
 (pessoal,$a$or coalesce(item->>'storageLocation','solto')=args->>'destino'$a$,$b$or (coalesce(item->>'storageLocation','solto')=args->>'destino'
           and not (args->>'destino'='solto' and item->>'listId' is not distinct from 'equipamentos_de_montaria'
                    and n>1 and args->>'quantidade' is not distinct from '1'))$b$),
 ('com13_integridade.continuar_recarga()'::regprocedure,$a$if q.instancia is not null then$a$,$b$if exists(select from com13_integridade.movimentos_equipamento b2
     where b2.mesa=q.mesa and b2.op=q.op and b2.pedido->>'acao'='plat02_pessoal' and b2.pedido->>'tipo'='recarregar')
 then return null; end if;
 if q.instancia is not null then$b$),
 ('public.gerenciar_mira_combate(uuid,uuid,uuid,text,text,text,text,text,boolean,boolean,uuid,jsonb,uuid,integer,bigint,bigint,text)'::regprocedure,
 $a$if lower(btrim(p_operacao))='consume' and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa_id)$a$,
 $b$if lower(btrim(p_operacao))='consume' then
    perform com13_integridade.bloquear_ator_combate(p_mesa_id);
    if exists(select from com13_integridade.stash_controle where mesa=p_mesa_id)
       and not exists(select from com13_integridade.mesas_6b_ativo where mesa_id=p_mesa_id)
       and exists(select from public.mesa_tokens where mesa_id=p_mesa_id and id=p_token_id and owner_type='player')
    then raise exception 'USE_DISPARO_VINCULADO' using errcode='55000'; end if;
  end if;
  if lower(btrim(p_operacao))='consume' and exists(select from com13_integridade.mesas_com18 where mesa=p_mesa_id)$b$),
 ('com13_integridade.verificar_origem_ficha()'::regprocedure,
 $a$or (item->>'group'='armas' and (item->>'ammoMax',item->>'ammoCurrent') is distinct from (cap::text,cap::text))$a$,
 $b$or (item->>'group'='armas' and case
       when not exists(select from com13_integridade.stash_controle where mesa=new.mesa_id)
          then (item->>'ammoMax',item->>'ammoCurrent') is distinct from (cap::text,cap::text)
       when com13_integridade.plat02b_sem_carga(item->>'listId',base)
          then item ?| array['ammoCurrent','ammoMax','autoReloadCount']
       else coalesce(base->>'tambor',base->>'municao','') !~ '^[1-9][0-9]*$'
         or (item->>'ammoMax',item->>'ammoCurrent') is distinct from (cap::text,cap::text) end)$b$),
 ('public.adquirir_arma_catalogo(uuid,uuid,uuid,text,text,integer,text,text,numeric,boolean,bigint)'::regprocedure,
 $a$item:=com13_integridade.item_emitido(modelo,p_grupo,p_modelo,p_quantidade,p_destino,identificador);$a$,
 $b$item:=com13_integridade.plat02b_emitido(p_mesa,com13_integridade.item_emitido(modelo,p_grupo,p_modelo,p_quantidade,p_destino,identificador));$b$),
 ('public.operar_oficio_mesa(uuid,uuid,uuid,text,bigint,jsonb)'::regprocedure,
 $a$produto:=com13_integridade.item_emitido(modelo,lista,nome,qt,'solto',id_item);$a$,
 $b$produto:=com13_integridade.plat02b_emitido(p_mesa,com13_integridade.item_emitido(modelo,lista,nome,qt,'solto',id_item));$b$),
 ('public.plat02_movimentar(uuid,uuid,text,uuid,text,integer,bigint,bigint,timestamptz,text,bigint)'::regprocedure,
 $a$if (resto>0 or juntar) and (origem.carregador_automatico or$a$,
 $b$if (resto>0 or juntar) and not com13_integridade.plat02b_divisivel(item)
   then raise exception 'PILHA_INCOMPATIVEL' using errcode='PT409'; end if;
   if (resto>0 or juntar) and (origem.carregador_automatico or$b$),
 ('public.operar_equipamento(uuid,uuid,text,uuid,text,bigint,jsonb)'::regprocedure,
 $a$if p_acao='mover_pilha' then$a$,
 $b$if p_acao='mover_pilha' and exists(select from com13_integridade.stash_controle where mesa=p_mesa)
       and (restante>0 or p_detalhes->>'fundir' is not null)
       and (eq.carregador_automatico or not com13_integridade.plat02b_divisivel(item))
     then raise exception 'PILHA_INCOMPATIVEL' using errcode='PT409'; end if;
     if p_acao='mover_pilha' then$b$),
 ('com13_integridade.plat02_disponivel(com13_integridade.equipamentos,jsonb)'::regprocedure,
 $a$'lastWeaponRoll','lastWeaponRollText'$a$,$b$'_justReloaded','lastWeaponRoll','lastWeaponRollText'$b$)
 ) as partes(funcao,antes,depois) loop
   alvo:=etapa.funcao;
   if not exists(select from pg_proc where oid=alvo and proowner='postgres'::regrole
     and (prosecdef or alvo='com13_integridade.plat02_disponivel(com13_integridade.equipamentos,jsonb)'::regprocedure))
   then raise exception 'CONTRATO_INCOMPATIVEL %',alvo; end if;
   ddl:=replace(pg_get_functiondef(alvo),E'\r\n',E'\n');
   anterior:=replace(etapa.antes,E'\r\n',E'\n'); novo:=replace(etapa.depois,E'\r\n',E'\n');
   if cardinality(string_to_array(ddl,anterior)) is distinct from 2 then
     raise exception 'ANCORA_DIVERGENTE % %',alvo,left(anterior,60);
   end if;
   execute replace(ddl,anterior,novo);
 end loop;
end $integracao$;

revoke all on function
 com13_integridade.plat02b_bonus(jsonb), com13_integridade.plat02b_profissao(jsonb,jsonb),
 com13_integridade.plat02b_decimal(text), com13_integridade.plat02b_carga(jsonb),
 com13_integridade.plat02b_divisivel(jsonb), com13_integridade.plat02b_sem_carga(text,jsonb),
 com13_integridade.plat02b_semana(jsonb), com13_integridade.plat02b_ficha(),
 com13_integridade.plat02b_contexto(public.mesas,public.fichas),
 com13_integridade.plat02b_disparo(public.mesas,public.fichas,com13_integridade.equipamentos,uuid,jsonb),
 com13_integridade.plat02b_uso(public.fichas,com13_integridade.equipamentos,jsonb,text),
 com13_integridade.plat02b_para_uso(jsonb),
 com13_integridade.plat02b_recarga(public.mesas,uuid,uuid,text,timestamptz,jsonb),
 com13_integridade.plat02b_reserva(), com13_integridade.plat02b_oferta(), com13_integridade.plat02b_emitido(uuid,jsonb)
 from public,anon,authenticated,service_role;
commit;
