-- F. Independente de B. Somente depois de revisar as definições originais,
-- inclusive SQL dinâmico, privilégios de criação e dependências externas (03).
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $guard$
declare f record;
begin
 if current_setting('com22a.fase',true) is distinct from 'F-corpos-e-consumidores-revisados'
    or current_user<>'postgres' then raise exception 'F exige revisão específica'; end if;
 for f in select * from (values
 ('public.handle_new_user()', '8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b'),
 ('public.rls_auto_enable()', 'b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4'),
 ('public.is_mestre_da_mesa(uuid)', '5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f'),
 ('public.iniciar_nova_sessao_mesa(uuid)', '434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf'),
 ('public.entrar_mesa_por_codigo(text)', '5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d'),
 ('public.entrar_na_mesa_por_codigo(text)', '91045d0729bfd3e2406778ba75cf7bf9ee23b7fc046d00362993a5d1ec1ac37b')
 ) as contratos(assinatura,digest)
 loop
   if not exists(select from pg_proc p where p.oid=f.assinatura::regprocedure
      and p.prosecdef and p.proowner='postgres'::regrole
      and encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=f.digest
      and not exists(select from pg_proc q where q.pronamespace=p.pronamespace
          and q.proname=p.proname and q.oid<>p.oid))
   then raise exception 'Contrato divergente ou sobrecarga inesperada em %',f.assinatura; end if;
 end loop;
 if not exists(select from pg_trigger where tgrelid='auth.users'::regclass
   and tgfoid='public.handle_new_user()'::regprocedure and tgenabled in ('O','A') and (tgtype & 4)=4)
 or exists(select from pg_trigger where tgfoid='public.handle_new_user()'::regprocedure
   and tgrelid<>'auth.users'::regclass)
 or exists(select from pg_roles where rolname in ('anon','authenticated','authenticator','service_role')
   and has_schema_privilege(oid,'public','CREATE'))
 or exists(select from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
   where n.nspname='public' and a.privilege_type='CREATE' and a.grantee not in
   ('pg_database_owner'::regrole,'postgres'::regrole))
 then raise exception 'Cadastro ou confiança do esquema divergente'; end if;
end $guard$;

-- Manter OID, assinatura, corpo, proprietário e vínculo dos gatilhos. Usar public
-- somente se a revisão confirmou referências legadas e namespace confiável.
alter function public.handle_new_user() set search_path=pg_catalog,public,pg_temp;
alter function public.iniciar_nova_sessao_mesa(uuid) set search_path=pg_catalog,public,pg_temp;
revoke execute on function public.handle_new_user(),public.rls_auto_enable(),
 public.entrar_mesa_por_codigo(text) from public,anon,authenticated restrict;
revoke execute on function public.is_mestre_da_mesa(uuid),
 public.iniciar_nova_sessao_mesa(uuid) from public,anon restrict;
-- Conservar os grants autenticados existentes. A função com "na" é outro contrato.
do $check$
declare f regprocedure; permitido boolean;
begin
 foreach f in array array['public.handle_new_user()'::regprocedure,'public.rls_auto_enable()'::regprocedure,
  'public.entrar_mesa_por_codigo(text)'::regprocedure,'public.is_mestre_da_mesa(uuid)'::regprocedure,
  'public.iniciar_nova_sessao_mesa(uuid)'::regprocedure,'public.entrar_na_mesa_por_codigo(text)'::regprocedure]
 loop
   permitido:=f in ('public.is_mestre_da_mesa(uuid)'::regprocedure,
     'public.iniciar_nova_sessao_mesa(uuid)'::regprocedure,'public.entrar_na_mesa_por_codigo(text)'::regprocedure);
   if has_function_privilege('authenticated',f,'EXECUTE')<>permitido
      or exists(select from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET')
        where a.rolname in ('anon','authenticated') and (a.rolname='anon' or not permitido)
          and has_function_privilege(b.oid,f,'EXECUTE'))
   then raise exception 'ACL efetiva incompatível em %',f; end if;
 end loop;
end $check$;
commit;

