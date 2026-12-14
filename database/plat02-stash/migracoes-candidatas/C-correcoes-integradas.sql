-- PLAT-02 C. Executar somente depois de B2 no laboratório isolado.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $base$
begin
 if current_user<>'postgres' or current_setting('server_version_num')::int/10000<>17
 then raise exception 'BASE_INCOMPATIVEL'; end if;
 perform com13_integridade.plat02_precondicoes();
end $base$;

-- Mesma lista de perícias e progressão de config.js e skill-progression.js.
create function com13_integridade.plat02c_retreino(a jsonb,b jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare chave text; dado int; campo text; anterior int; posterior int; perdas int:=0; ganhos int:=0;
begin
 foreach chave in array array['pericia-acrobacia','pericia-atletismo','pericia-blefe','pericia-alquimia',
   'pericia-conducao','pericia-natureza','pericia-con-regional','pericia-diplomacia','pericia-engenharia',
   'pericia-furtividade','pericia-intimidacao','pericia-medicina','pericia-misticismo','pericia-montaria',
   'pericia-percepcao','pericia-prestidigitacao','pericia-profissao','pericia-sobrevivencia',
   'combate-arma-curta','combate-arma-longa','combate-corpo-a-corpo'] loop
   anterior:=0; posterior:=0;
   foreach dado in array array[4,6,8,10,12] loop
     campo:=chave||'-d'||dado;
     if a->campo='true' then anterior:=anterior+dado/2-1; end if;
     if b->campo='true' then posterior:=posterior+dado/2-1; end if;
   end loop;
   if anterior=posterior then continue; end if;
   if anterior>10 or posterior>10 then return false; end if;
   if posterior=anterior-1 then perdas:=perdas+1;
   elsif posterior=anterior+1 then ganhos:=ganhos+1;
   else return false; end if;
   foreach dado in array array[4,6,8,10,12] loop
     campo:=chave||'-d'||dado;
     if coalesce(b->campo,'false') is distinct from to_jsonb(
        (posterior>=5 and dado=12) or dado/2-1=posterior%5)
     then return false; end if;
   end loop;
 end loop;
 return perdas=1 and ganhos=1;
end $$;
revoke all on function com13_integridade.plat02c_retreino(jsonb,jsonb) from public,anon,authenticated,service_role;

-- Fixar nome, tipo e dado do único bônus de catálogo aplicável hoje.
-- O parecer independente continua indispensável para atestar vigência.
create function com13_integridade.plat02c_bonus(d jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare termos jsonb:=com13_integridade.plat02b_bonus(d);
begin
 if termos='[]' then return; end if;
 if termos is distinct from '[{"nome":"Orientação Espiritual","dados":"1d6","fixo":0}]'::jsonb
    or not exists(select from jsonb_array_elements(d->'activeBuffs') b
      where b @> '{"nome":"Orientação Espiritual","tipo_efeito":"buff_geral","caminho":"Vodu","diceExpr":"1d6","flatValue":0}'::jsonb)
 then raise exception 'BONUS_NAO_CONCILIADO' using errcode='PT409'; end if;
end $$;
revoke all on function com13_integridade.plat02c_bonus(jsonb) from public,anon,authenticated,service_role;

do $fix$
declare passo record; ddl text;
begin
 for passo in select * from (values
 ('com13_integridade.plat02b_ficha()'::regprocedure,$a$   and (select count(distinct regexp_replace(k,'-d(4|6|8|10|12)$',''))
        from jsonb_object_keys(old.dados||new.dados) k where k ~ '^(pericia|combate)-.+-d(4|6|8|10|12)$'
          and coalesce(old.dados->>k,'false') is distinct from coalesce(new.dados->>k,'false'))<2$a$,$b$   and (depois<>antes+1 or not com13_integridade.plat02c_retreino(old.dados,new.dados))$b$),
 ('com13_integridade.plat02b_profissao(jsonb,jsonb)'::regprocedure,$a$ for b in select value from jsonb_array_elements(com13_integridade.plat02b_bonus(d)) loop$a$,$b$ perform com13_integridade.plat02c_bonus(d);
 for b in select value from jsonb_array_elements(com13_integridade.plat02b_bonus(d)) loop$b$),
 ('public.plat02_estado_autor(uuid,uuid)'::regprocedure,$a$    when r.resposta->>'situacao' in ('confirmado','cancelado','pendente')$a$,$b$    when r.resposta->>'situacao'='pendente' and exists(
       select from com13_integridade.movimentos_equipamento z where z.mesa=r.mesa
         and z.pedido->>'acao'='plat02_pessoal' and z.pedido->>'resolve'=r.op::text)
      then 'resolvido'
    when r.resposta->>'situacao' in ('confirmado','cancelado','pendente')$b$),
 ('com13_integridade.plat02b_sem_carga(text,jsonb)'::regprocedure,$a$('armas_corpo_a_corpo','municoes','municoes_alquimicas')$a$,$b$('armas_corpo_a_corpo','municoes','municoes_alquimicas','arcos_e_bestas')$b$),
 ('com13_integridade.plat02_disponivel(com13_integridade.equipamentos,jsonb)'::regprocedure,$a$('armas_corpo_a_corpo','municoes','municoes_alquimicas')$a$,$b$('armas_corpo_a_corpo','municoes','municoes_alquimicas','arcos_e_bestas')$b$)
 ) v(alvo,antes,depois) loop
   if not exists(select from pg_proc where oid=passo.alvo and proowner='postgres'::regrole)
     then raise exception 'DONO_DIVERGENTE'; end if;
   ddl:=replace(pg_get_functiondef(passo.alvo),E'\r\n',E'\n');
   if cardinality(string_to_array(ddl,passo.antes)) is distinct from 2
     then raise exception 'ANCORA_DIVERGENTE %',passo.alvo; end if;
   execute replace(ddl,passo.antes,passo.depois);
 end loop;
end $fix$;
commit;
