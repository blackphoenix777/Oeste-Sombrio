-- RET-01. Candidata local, após C. Nenhuma reescrita de fichas existentes.
begin;
set local search_path=pg_catalog;
set local lock_timeout='3s';
do $$
begin
 if current_user <> 'postgres' or current_setting('server_version_num')::int/10000 <> 17
 then raise exception 'BASE_INCOMPATIVEL'; end if;
 perform com13_integridade.plat02_precondicoes();
end $$;

-- Mesma ordem crescente dos perfis de Ofício. NULL mantém o caminho não treinado.
create function com13_integridade.ret01_faces(d jsonb, k text) returns int[]
language plpgsql immutable set search_path='' as $$
declare faces int[]; n int; campo text; escalar text:=lower(trim(d->>k));
begin
 foreach n in array array[4,6,8,10,12] loop
   campo:=k||'-d'||n;
   if d ? campo and d->>campo in ('true','false') then
     if d->>campo='true' then faces:=array_append(faces,n); end if;
   elsif d ? campo then
     raise exception 'RET01_FACE_INVALIDA %',k using errcode='PT409';
   end if;
 end loop;
 if d ? (k||'-d12-2') and jsonb_typeof(d->(k||'-d12-2')) <> 'boolean'
 then raise exception 'RET01_SLOT_INVALIDO %',k using errcode='PT409'; end if;
 if d->(k||'-d12-2')='true' then
   if faces is distinct from array[12] or d->(k||'-d12') is distinct from 'true'::jsonb
   then raise exception 'RET01_DUPLO_INVALIDO %',k using errcode='PT409'; end if;
   faces:=array[12,12];
 end if;
 if escalar ~ '^d(4|6|8|10|12)$' then
   n:=substr(escalar,2)::int;
   if faces is not null and faces<>array[n]
      or faces is null and d ? (k||'-d'||n)
   then raise exception 'RET01_LEGADO_DIVERGENTE %',k using errcode='PT409'; end if;
   faces:=array[n];
 end if;
 return faces;
end $$;

-- Um UUID identifica uma ocorrência de 2d12. Mantido na retirada para
-- distinguir regressão deliberada de uma gravação velha com a caixa desligada.
create function com13_integridade.ret01_validar(a jsonb,b jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare k text; extra text; selo text; id text;
begin
 foreach k in array array['pericia-acrobacia','pericia-atletismo','pericia-blefe','pericia-alquimia',
   'pericia-conducao','pericia-natureza','pericia-con-regional','pericia-diplomacia','pericia-engenharia',
   'pericia-furtividade','pericia-intimidacao','pericia-medicina','pericia-misticismo','pericia-montaria',
   'pericia-percepcao','pericia-prestidigitacao','pericia-profissao','pericia-sobrevivencia',
   'combate-arma-curta','combate-arma-longa','combate-corpo-a-corpo'] loop
   extra:=k||'-d12-2'; selo:=k||'-ret01'; id:=b->>selo;
   if (a ? selo or b ? selo or b->extra='true' or a->extra='true') and
     (coalesce(id,'') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
       or jsonb_typeof(b->extra) is distinct from 'boolean'
       or (a->extra='true' and id is distinct from a->>selo)
       or (a->extra='false' and b->extra='true' and id=a->>selo)
       or (a ? selo and b->extra='false' and id is distinct from a->>selo))
   then raise exception 'RET01_RELEIA_A_FICHA %',k using errcode='PT409'; end if;
   if b ? extra or a ? extra or b ? selo then
     perform com13_integridade.ret01_faces(b,k);
   end if;
 end loop;
end $$;

create function com13_integridade.ret01_guardar() returns trigger
language plpgsql security definer set search_path='' as $$
declare lista text; chave text; antes jsonb; depois jsonb; item jsonb; anterior jsonb;
begin
 if tg_table_name='fichas' then
   perform com13_integridade.ret01_validar(case when tg_op='UPDATE' then old.dados end,new.dados);
   return new;
 end if;
 -- Os editores de NPC e de cena trocam listas inteiras. Comparar por
 -- identidade estável, não por posição. Remoções seguem o contrato da mesa.
 foreach lista in array array['npcs_mesa','cena_ativa'] loop
   if lista='npcs_mesa' then
     chave:='mesaNpcId'; antes:=old.npcs_mesa; depois:=new.npcs_mesa;
   else
     chave:='instanceId'; antes:=old.cena_ativa; depois:=new.cena_ativa;
   end if;
   if antes is not distinct from depois or jsonb_typeof(depois) is distinct from 'array'
     then continue; end if;
   if jsonb_typeof(antes) is distinct from 'array' then antes:='[]'; end if;
   for item in select value from jsonb_array_elements(depois) loop
     anterior:=(select o->'data' from jsonb_array_elements(antes) o where o->>chave=item->>chave);
     if anterior is distinct from item->'data' then
       perform com13_integridade.ret01_validar(anterior,item->'data');
     end if;
   end loop;
 end loop;
 return new;
end $$;

revoke all on function com13_integridade.ret01_faces(jsonb,text),
 com13_integridade.ret01_validar(jsonb,jsonb),com13_integridade.ret01_guardar() from public,anon,authenticated,service_role;
create trigger ret01_pericias before insert or update of dados on public.fichas
 for each row execute function com13_integridade.ret01_guardar();

create trigger ret01_pericias_mesa before insert or update of npcs_mesa,cena_ativa on public.mesas
 for each row execute function com13_integridade.ret01_guardar();

-- Substituir somente leituras com âncora única, conservando contratos e ACL.
do $fix$
declare passo record; ddl text;
begin
 for passo in select * from (values
 ('com13_integridade.plat02c_retreino(jsonb,jsonb)'::regprocedure,$a$declare chave text; dado int; campo text; anterior int; posterior int; perdas int:=0; ganhos int:=0;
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
   end loop;$a$,$b$declare chave text; origem int[]; destino int[]; nivel int; canonico int[]; anterior int; posterior int; perdas int:=0; ganhos int:=0;
begin
 foreach chave in array array['pericia-acrobacia','pericia-atletismo','pericia-blefe','pericia-alquimia',
   'pericia-conducao','pericia-natureza','pericia-con-regional','pericia-diplomacia','pericia-engenharia',
   'pericia-furtividade','pericia-intimidacao','pericia-medicina','pericia-misticismo','pericia-montaria',
   'pericia-percepcao','pericia-prestidigitacao','pericia-profissao','pericia-sobrevivencia',
   'combate-arma-curta','combate-arma-longa','combate-corpo-a-corpo'] loop
   origem:=com13_integridade.ret01_faces(a,chave);
   destino:=com13_integridade.ret01_faces(b,chave);
   if origem is not distinct from destino then continue; end if;
   select coalesce(sum(n/2-1),0) into anterior from unnest(origem) n;
   select coalesce(sum(n/2-1),0) into posterior from unnest(destino) n;
   -- Validar os dois vetores, sem trocar combinações por somas equivalentes.
   foreach nivel in array array[anterior,posterior] loop
     canonico:=case when nivel=0 then null when nivel<=5 then array[2*nivel+2]
       when nivel<=10 then array[2*(nivel-5)+2,12] end;
     if nivel>10 or canonico is distinct from
       (case when nivel=anterior then origem else destino end) then return false; end if;
   end loop;
   if posterior=anterior-1 then perdas:=perdas+1;
   elsif posterior=anterior+1 then ganhos:=ganhos+1;
   else return false; end if;$b$),
 ('public.calcular_orcamento_inicial_combate(public.mesas,public.mesa_tokens,integer)'::regprocedure,$a$  FOREACH v_die IN ARRAY ARRAY['d4', 'd6', 'd8', 'd10', 'd12'] LOOP
    IF (v_dados->('pericia-atletismo-' || v_die)) = 'true'::jsonb THEN
      v_atletismo_lvl := v_atletismo_lvl + 1;
    END IF;
  END LOOP;$a$,$b$  v_atletismo_lvl := coalesce(cardinality(com13_integridade.ret01_faces(v_dados,'pericia-atletismo')),0);$b$),
 ('com13_integridade.defesa_jogador(jsonb)'::regprocedure,$a$  select 2+2*count(*) into capacidade from unnest(array[4,6,8,10,12]) n where d->('pericia-atletismo-d'||n)='true';$a$,$b$  capacidade:=2+2*coalesce(cardinality(com13_integridade.ret01_faces(d,'pericia-atletismo')),0);$b$),
 ('public.resolver_ataque(uuid,uuid,jsonb)'::regprocedure,$a$  select array_agg(n order by n) into treino from unnest(array[4,6,8,10,12]) n
    where d->('combate-'||replace(modo,'_','-')||'-d'||n)='true'::jsonb;$a$,$b$  treino:=com13_integridade.ret01_faces(d,'combate-'||replace(modo,'_','-'));$b$),
 ('public.operar_oficio_mesa(uuid,uuid,uuid,text,bigint,jsonb)'::regprocedure,$a$   select coalesce(jsonb_agg(n order by n),'[]') into perfil from unnest(array[4,6,8,10,12]) n where f.dados->>('pericia-'||habilidade||'-d'||n)='true';$a$,$b$   perfil:=coalesce(to_jsonb(com13_integridade.ret01_faces(f.dados,'pericia-'||habilidade)),'[]');$b$),
 ('com13_integridade.regra_oficio_vigente(com13_integridade.movimentos_equipamento,public.fichas)'::regprocedure,$a$   and r.resposta->'dados'=(select coalesce(jsonb_agg(n order by n),'[]') from unnest(array[4,6,8,10,12]) n
       where f.dados->>('pericia-'||(r.pedido#>>'{args,pericia}')||'-d'||n)='true')$a$,$b$   and r.resposta->'dados'=coalesce(to_jsonb(com13_integridade.ret01_faces(f.dados,'pericia-'||(r.pedido#>>'{args,pericia}'))),'[]')$b$),
 ('public.plat02_pessoal(uuid,uuid,uuid,text,timestamp with time zone,jsonb)'::regprocedure,$a$     select coalesce(jsonb_agg(lado order by lado),'[]') into detalhe from unnest(array[4,6,8,10,12]) lado
       where f.dados->>('pericia-profissao-d'||lado)='true';$a$,$b$     detalhe:=coalesce(to_jsonb(com13_integridade.ret01_faces(f.dados,'pericia-profissao')),'[]');$b$)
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
