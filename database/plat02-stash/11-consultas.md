# HIST-01 · Registro de leitura

Conector Supabase. Uma consulta de identificação `get_project` com o ID explícito `jxxhdqoyblykqiiyptsp`. O identificador, a referência e o host retornados corresponderam ao destino esperado. Nenhuma listagem de projetos ou obtenção de chaves. Seguiram-se duas chamadas `execute_sql` para esse ID. Horários UTC do banco. Cada chamada abriu e reverteu sua própria transação. Não houve sessão compartilhada entre elas.

## Q1 · 2026-12-15 14:22:43.834781+00

Metadados e hashes. Foram devolvidos cinco contratos, o vínculo administrativo, o controle estrutural do gatilho de cadastro e contagens das dependências. Os nomes qualificados usados como regclass identificam objetos no catálogo. Nenhuma consulta leu linhas das relações referenciadas. Os testes de privilégio usaram somente funções internas do PostgreSQL.

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '8s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;
WITH alvo(assinatura) AS (VALUES
 ('public.entrar_mesa_por_codigo(text)'),
 ('public.handle_new_user()'),
 ('public.iniciar_nova_sessao_mesa(uuid)'),
 ('public.is_mestre_da_mesa(uuid)'),
 ('public.rls_auto_enable()')
), cinco AS (
 SELECT a.assinatura, p.* FROM alvo a JOIN pg_proc p ON p.oid=to_regprocedure(a.assinatura)
 WHERE current_setting('transaction_read_only')='on'
)
SELECT current_setting('transaction_read_only') AS ro,
 current_setting('transaction_isolation') AS isolamento,
 current_setting('statement_timeout') AS limite,
 current_setting('server_version') AS pg, statement_timestamp() AS captura,
 (SELECT jsonb_agg(jsonb_build_object(
  'assinatura',p.assinatura,'schema',p.pronamespace::regnamespace::text,'proname',p.proname,
  'args',pg_get_function_identity_arguments(p.oid),'argumentos',pg_get_function_arguments(p.oid),
  'ret',pg_get_function_result(p.oid),'owner',pg_get_userbyid(p.proowner),
  'linguagem',(SELECT lanname FROM pg_language WHERE oid=p.prolang),
  'prosecdef',p.prosecdef,'proconfig',p.proconfig,'proretset',p.proretset,'prokind',p.prokind,
  'corpo',encode(sha256(convert_to(p.prosrc,'UTF8')),'hex'),
  'ddl',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'),
  'acl',(SELECT jsonb_agg(jsonb_build_array(CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,pg_get_userbyid(a.grantor),a.is_grantable) ORDER BY a.grantee) FROM aclexplode(p.proacl) a WHERE a.privilege_type='EXECUTE'),
  'efetivo',(SELECT jsonb_object_agg(r.rolname,jsonb_build_array(has_function_privilege(r.oid,p.oid,'EXECUTE'),
    EXISTS(SELECT FROM pg_roles b WHERE pg_has_role(r.oid,b.oid,'SET') AND has_function_privilege(b.oid,p.oid,'EXECUTE'))))
    FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role'))
 ) ORDER BY p.proname) FROM cinco p) AS contratos,
 (SELECT jsonb_agg(jsonb_build_array(e.evtname,e.evtenabled,e.evtevent,e.evttags,pg_get_userbyid(e.evtowner))) FROM pg_event_trigger e JOIN cinco p ON e.evtfoid=p.oid WHERE p.proname='rls_auto_enable' AND e.evtname='ensure_rls') AS evento,
 (SELECT count(*) FROM pg_event_trigger e JOIN cinco p ON e.evtfoid=p.oid WHERE p.proname='rls_auto_enable') AS n_eventos,
 (SELECT jsonb_agg(jsonb_build_array(t.tgname,t.tgtype,t.tgenabled,t.tgisinternal,t.tgrelid='auth.users'::regclass)) FROM pg_trigger t JOIN cinco p ON t.tgfoid=p.oid WHERE p.proname='handle_new_user' AND t.tgname='on_auth_user_created') AS cadastro,
 (SELECT count(*) FROM pg_trigger t JOIN cinco p ON t.tgfoid=p.oid WHERE p.proname='handle_new_user') AS n_gatilhos,
 (SELECT jsonb_build_array(count(*),count(DISTINCT pol.oid),count(DISTINCT pol.oid) FILTER(WHERE pol.polrelid='storage.objects'::regclass))
  FROM pg_depend d JOIN pg_policy pol ON pol.oid=d.objid JOIN cinco p ON p.oid=d.refobjid
  WHERE p.proname='is_mestre_da_mesa' AND d.refclassid='pg_proc'::regclass AND d.classid='pg_policy'::regclass) AS referencias,
 (SELECT count(*) FROM pg_depend d JOIN cinco p ON p.oid=d.refobjid WHERE p.proname='entrar_mesa_por_codigo' AND d.refclassid='pg_proc'::regclass) AS dependentes_legado;
ROLLBACK;
```

## Q2 · 2026-12-15 14:23:00.978929+00

Após a comparação de Q1 com os registros originais, a segunda leitura exigiu as mesmas assinaturas e os dois hashes observados em Q1. Foram devolvidos cinco pares de corpo e definição. A captura local conserva uma vez cada corpo, embutido no respectivo DDL. As duas respostas registraram ro igual a on, isolamento repeatable read e limite de 8s. A consistência entre leituras para os textos está vinculada aos hashes. As ACLs e os vínculos são os do instante Q1.

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '8s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;
WITH alvo(assinatura) AS (VALUES
 ('public.entrar_mesa_por_codigo(text)'),
 ('public.handle_new_user()'),
 ('public.iniciar_nova_sessao_mesa(uuid)'),
 ('public.is_mestre_da_mesa(uuid)'),
 ('public.rls_auto_enable()')
), cinco AS (
 SELECT a.assinatura, p.* FROM alvo a JOIN pg_proc p ON p.oid=to_regprocedure(a.assinatura)
 WHERE current_setting('transaction_read_only')='on'
)
SELECT current_setting('transaction_read_only') AS ro,
 current_setting('transaction_isolation') AS isolamento,
 current_setting('statement_timeout') AS limite,
 current_setting('server_version') AS pg, statement_timestamp() AS captura,
 (SELECT jsonb_agg(jsonb_build_object('assinatura',p.assinatura,
 'corpo',p.prosrc,'definicao',pg_get_functiondef(p.oid)) ORDER BY p.proname)
 FROM cinco p JOIN (VALUES
 ('public.entrar_mesa_por_codigo(text)','e30c4c8e21a519fce317d32feca9000f7d769676e2b3d746d800f4d5b42d1c4e','5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d'),
 ('public.handle_new_user()','39f3c3daf8ccc18c3485d045749c03f6ec1ab209f9d2775de38659dca8cd967b','7c5f1d8a17f1b37e4dc332c5ae1850e5fbb7e30283acca8b429fa5608e93e3dc'),
 ('public.iniciar_nova_sessao_mesa(uuid)','29b85b4a6ca848388421e1149aa254a412a81e42b618d161fac9835a5522ffe3','ae0e8b180bb2330d7769e6daea1f5c78b40d149a84efc62037fd5e10afb705de'),
 ('public.is_mestre_da_mesa(uuid)','4037bf677092d2ab65cdd5d30538ade85acfb2303cdab23bdffeff87c3d5dc86','5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f'),
 ('public.rls_auto_enable()','325ae266d9b166715ef5230ceaf7ff9d523e483cf5610dfb9779ab3f183f4af9','b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4')
 ) AS esperado(assinatura,corpo,ddl)
 ON p.assinatura=esperado.assinatura
 AND encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=esperado.corpo
 AND encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')=esperado.ddl
 ) AS fontes;
ROLLBACK;
```
