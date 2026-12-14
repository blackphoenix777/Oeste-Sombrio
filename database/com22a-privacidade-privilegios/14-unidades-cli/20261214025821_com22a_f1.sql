-- Proposta F1 fora do histórico. Exige decisão própria, sessão dedicada e parada no primeiro erro.
-- Não altera a entrada legada. Conferir corpos, SQL dinâmico, objetos e criadores antes do uso.
set local com22a.fase='F1-contratos-e-namespace-revisados';
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;

do $F1$
declare
  f record;
  p pg_proc%rowtype;
  etapa integer;
  anteriores oid[] := array[]::oid[];
  pos integer;
  amplo boolean;
  autenticado boolean;
  esperados oid[];
  alterada boolean;
begin
  if current_user<>'postgres' or current_setting('com22a.fase',true)
     is distinct from 'F1-contratos-e-namespace-revisados' then
    raise exception 'F1: contexto não autorizado';
  end if;
  if (select nspowner from pg_namespace where nspname='public')
       is distinct from 'pg_database_owner'::regrole::oid
     or exists (select from pg_roles r
                where has_schema_privilege(r.oid,'public','CREATE')
                  and r.rolname not in ('postgres','pg_database_owner','supabase_admin'))
     or exists (select from pg_namespace n
                cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
                where n.nspname='public' and a.privilege_type='CREATE'
                  and a.grantee not in ('pg_database_owner'::regrole,'postgres'::regrole))
     or exists (select from pg_roles a join pg_roles b
                on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
                where a.rolname in ('anon','authenticated','authenticator','service_role')
                  and has_schema_privilege(b.oid,'public','CREATE')) then
    raise exception 'F1: criação fora do perímetro de confiança em public';
  end if;

  -- 0 = pré-condições, 1 = pós-condições na mesma transação.
  for etapa in 0..1 loop
    -- O cadastro é AFTER INSERT por linha. O evento administrativo não é uma RPC.
    if (select count(*) from pg_trigger where tgfoid='public.handle_new_user()'::regprocedure)<>1
       or not exists (select from pg_trigger where tgrelid='auth.users'::regclass
                      and tgname='on_auth_user_created' and not tgisinternal
                      and tgfoid='public.handle_new_user()'::regprocedure
                      and tgenabled in ('O','A') and tgtype=5)
       or (select count(*) from pg_event_trigger
           where evtfoid='public.rls_auto_enable()'::regprocedure)<>1
       or not exists (select from pg_event_trigger where evtname='ensure_rls'
                      and evtfoid='public.rls_auto_enable()'::regprocedure
                      and evtevent='ddl_command_end' and evtenabled in ('O','A')) then
      raise exception 'F1: vínculos de cadastro ou DDL divergentes';
    end if;
    -- Perfil de D. Conferir também nomes, papéis e expressões no pré-voo.
    if not (select count(*)=21 and count(distinct pol.oid)=19
                   and count(distinct pol.oid) filter (where pol.polrelid='storage.objects'::regclass)=3
            from pg_depend d join pg_policy pol on pol.oid=d.objid
            where d.refclassid='pg_proc'::regclass and d.classid='pg_policy'::regclass
              and d.refobjid='public.is_mestre_da_mesa(uuid)'::regprocedure) then
      raise exception 'F1: dependências RLS divergentes';
    end if;
    pos := 0;
    for f in select * from (values
        ('public.handle_new_user()', 'trigger',
         '8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b',
         '39f3c3daf8ccc18c3485d045749c03f6ec1ab209f9d2775de38659dca8cd967b'),
        ('public.rls_auto_enable()', 'event_trigger',
         'b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4',
         '325ae266d9b166715ef5230ceaf7ff9d523e483cf5610dfb9779ab3f183f4af9'),
        ('public.is_mestre_da_mesa(uuid)', 'boolean',
         '5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f',
         '4037bf677092d2ab65cdd5d30538ade85acfb2303cdab23bdffeff87c3d5dc86'),
        ('public.iniciar_nova_sessao_mesa(uuid)', 'jsonb',
         '434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf',
         '29b85b4a6ca848388421e1149aa254a412a81e42b618d161fac9835a5522ffe3'),
        ('public.entrar_mesa_por_codigo(text)', 'jsonb',
         '5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d',
         'e30c4c8e21a519fce317d32feca9000f7d769676e2b3d746d800f4d5b42d1c4e'),
        ('public.entrar_na_mesa_por_codigo(text)', 'uuid',
         '91045d0729bfd3e2406778ba75cf7bf9ee23b7fc046d00362993a5d1ec1ac37b',
         '88230d5720064a49e72a19c5dbb31d833451ffaf84d4684cd607930d748688db')
    ) as contratos(assinatura,retorno,ddl,corpo)
    loop
      pos := pos+1;
      select * into strict p from pg_proc where oid=f.assinatura::regprocedure;
      if etapa=0 then
        anteriores := array_append(anteriores,p.oid);
      end if;
      alterada := etapa=1 and f.assinatura in
                  ('public.handle_new_user()','public.iniciar_nova_sessao_mesa(uuid)');
      if p.oid is distinct from anteriores[pos] or p.prokind<>'f' or p.proretset
         or not p.prosecdef or p.proowner<>'postgres'::regrole
         or p.prorettype<>f.retorno::regtype
         or exists (select from pg_proc q where q.pronamespace=p.pronamespace
                    and q.proname=p.proname and q.oid<>p.oid)
         or encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')<>f.corpo
         or (not alterada and encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')<>f.ddl)
         or (alterada and p.proconfig is distinct from array['search_path=pg_catalog, public, pg_temp']) then
        raise exception 'F1: contrato divergente em %, etapa %',f.assinatura,etapa;
      end if;

      -- O convite legado é somente controle em F1, inclusive EXECUTE de PUBLIC.
      amplo := f.assinatura='public.entrar_mesa_por_codigo(text)'
               or (etapa=0 and f.assinatura<>'public.entrar_na_mesa_por_codigo(text)');
      autenticado := amplo or f.assinatura in ('public.is_mestre_da_mesa(uuid)',
                       'public.iniciar_nova_sessao_mesa(uuid)','public.entrar_na_mesa_por_codigo(text)');
      esperados := array['postgres'::regrole::oid,'service_role'::regrole::oid];
      if autenticado then
        esperados := array_append(esperados,'authenticated'::regrole::oid);
      end if;
      if amplo then
        esperados := esperados || array[0::oid,'anon'::regrole::oid];
      end if;
      -- ACL explícita observada em D, inclusive concedente, sem repasse ou cascata.
      if p.proacl is null
         or (select array_agg(a.grantee order by a.grantee) from aclexplode(p.proacl) a)
            is distinct from array(select x from unnest(esperados) x order by x)
         or exists (select from aclexplode(p.proacl) a where a.grantor<>p.proowner
                    or a.is_grantable or a.privilege_type<>'EXECUTE')
         or not has_function_privilege('service_role',p.oid,'EXECUTE')
         or has_function_privilege('anon',p.oid,'EXECUTE')<>amplo
         or has_function_privilege('authenticated',p.oid,'EXECUTE')<>autenticado
         or exists (select from pg_roles a join pg_roles b
                    on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
                    where ((a.rolname='anon' and not amplo)
                       or (a.rolname='authenticated' and not autenticado))
                      and has_function_privilege(b.oid,p.oid,'EXECUTE')) then
        raise exception 'F1: ACL divergente em %, etapa %',f.assinatura,etapa;
      end if;
    end loop;

    if etapa=0 then
      alter function public.handle_new_user() set search_path=pg_catalog,public,pg_temp;
      alter function public.iniciar_nova_sessao_mesa(uuid) set search_path=pg_catalog,public,pg_temp;
      revoke execute on function public.handle_new_user(), public.rls_auto_enable()
        from public,anon,authenticated restrict;
      revoke execute on function public.is_mestre_da_mesa(uuid), public.iniciar_nova_sessao_mesa(uuid)
        from public,anon restrict;
    end if;
  end loop;
end;
$F1$;
