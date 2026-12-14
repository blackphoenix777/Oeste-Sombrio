-- Proposta F2 fora do histórico. Exige decisão própria, sessão dedicada e parada no primeiro erro.
-- Somente após resolver consumidores externos. Preserva a função, o corpo e o retorno jsonb.
set local com22a.fase='F2-revogacao-legada-autorizada';
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;

do $F2$
declare
  f record;
  p pg_proc%rowtype;
  etapa integer;
  anteriores oid[] := array[]::oid[];
  pos integer;
  amplo boolean;
  autenticado boolean;
  esperados oid[];
begin
  if current_user<>'postgres' or current_setting('com22a.fase',true)
     is distinct from 'F2-revogacao-legada-autorizada' then
    raise exception 'F2: contexto não autorizado';
  end if;

  -- 0 = pré-condições, 1 = pós-condições na mesma transação.
  for etapa in 0..1 loop
    if exists (select from pg_depend where refclassid='pg_proc'::regclass
               and refobjid='public.entrar_mesa_por_codigo(text)'::regprocedure) then
      raise exception 'F2: dependência registrada da entrada legada exige revisão';
    end if;
    pos := 0;
    for f in select * from (values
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
      if p.oid is distinct from anteriores[pos] or p.prokind<>'f' or p.proretset
         or not p.prosecdef or p.proowner<>'postgres'::regrole
         or p.prorettype<>f.retorno::regtype
         or exists (select from pg_proc q where q.pronamespace=p.pronamespace
                    and q.proname=p.proname and q.oid<>p.oid)
         or encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')<>f.corpo
         or encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')<>f.ddl then
        raise exception 'F2: contrato divergente em %, etapa %',f.assinatura,etapa;
      end if;

      -- Nenhuma dependência das duas definições cujo search_path muda em F1.
      amplo := etapa=0 and f.assinatura='public.entrar_mesa_por_codigo(text)';
      autenticado := amplo or f.assinatura='public.entrar_na_mesa_por_codigo(text)';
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
        raise exception 'F2: ACL divergente em %, etapa %',f.assinatura,etapa;
      end if;
    end loop;

    if etapa=0 then
      revoke execute on function public.entrar_mesa_por_codigo(text)
        from public,anon,authenticated restrict;
    end if;
  end loop;
end;
$F2$;
