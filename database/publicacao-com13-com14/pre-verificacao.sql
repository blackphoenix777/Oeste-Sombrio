-- Pacote 13.1. Escolher o projeto explicitamente na conexão e conferir a ref no painel.
-- Somente leitura. Executar o bloco inteiro em sessão única, com parada ao primeiro erro.
-- Uma relação essencial ausente gera erro: interromper a pré-verificação.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL search_path = pg_catalog;

SELECT current_database() AS banco, session_user AS operador,
       current_setting('server_version') AS versao, transaction_timestamp() AS instante,
       current_setting('transaction_read_only') AS somente_leitura;

-- Nome e conteúdo, pois os IDs gerenciados podem diferir dos nomes de arquivo.
-- SHA desta coluna usa o texto armazenado, normalizado a LF e sem espaços finais no fim do script.
SELECT version, name, cardinality(statements) AS partes,
       encode(sha256(convert_to(rtrim(replace(array_to_string(statements, E'\n'), E'\r\n', E'\n'), E' \t\n\r'), 'UTF8')), 'hex') AS sha_texto_normalizado
FROM supabase_migrations.schema_migrations ORDER BY version;

SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') ORDER BY 1;
SELECT to_regprocedure('auth.uid()') AS auth_uid, to_regprocedure('auth.role()') AS auth_role,
       to_regclass('auth.users') AS usuarios_auth, to_regclass('public.mesa_combate_sinais') AS sinais;

SELECT (SELECT count(*) FROM public.mesas) AS mesas, (SELECT count(*) FROM public.fichas) AS fichas,
       (SELECT count(*) FROM public.mesa_tokens) AS tokens, (SELECT count(*) FROM public.membros_mesa) AS membros,
       count(*) FILTER (WHERE combate_ativo->>'ativo'='true') AS combates_ativos,
       count(*) FILTER (WHERE combate_ativo IS NOT NULL AND
          (jsonb_typeof(combate_ativo) IS DISTINCT FROM 'object' OR
           jsonb_typeof(combate_ativo->'ativo') IS DISTINCT FROM 'boolean')) AS estados_inesperados
FROM public.mesas;

SELECT count(*) AS tokens_pessoais_sem_ficha_ou_titular_compativel
FROM public.mesa_tokens t LEFT JOIN public.fichas f ON f.id::text=t.owner_ref::text
WHERE t.owner_type='player' AND (f.id IS NULL OR f.usuario_id IS DISTINCT FROM t.owner_user_id
       OR (f.mesa_id IS NOT NULL AND f.mesa_id IS DISTINCT FROM t.mesa_id));

SELECT n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relowner::regrole AS dono, c.relacl,
       has_schema_privilege('anon',n.oid,'USAGE') AS uso_anon,
       has_schema_privilege('authenticated',n.oid,'USAGE') AS uso_autenticado,
       has_table_privilege('anon',c.oid,'SELECT') AS leitura_anon,
       has_table_privilege('authenticated',c.oid,'SELECT') AS leitura_autenticada,
       has_table_privilege('service_role',c.oid,'INSERT') AS insert_servico
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind IN ('r','p') AND (n.nspname IN ('com13_integridade','com14','com14_recuperacao')
   OR (n.nspname='public' AND c.relname IN ('mesas','fichas','mesa_tokens','membros_mesa','mesa_combate_sinais')))
ORDER BY 1,2;

SELECT p.oid::regprocedure::text AS assinatura, p.prosecdef, p.proowner::regrole AS dono, p.proconfig, p.proacl,
       has_function_privilege('anon',p.oid,'EXECUTE') AS exec_anon,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS exec_autenticado,
       has_function_privilege('service_role',p.oid,'EXECUTE') AS exec_servico,
       encode(sha256(convert_to(replace(pg_get_functiondef(p.oid),E'\r\n',E'\n'),'UTF8')),'hex') AS sha_ddl
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE p.prokind='f' AND (n.nspname IN ('com13_integridade','com14','com14_recuperacao')
   OR (n.nspname='public' AND p.proname ~ '(combate|mira|luneta|6b)'))
ORDER BY 1;

SELECT t.tgrelid::regclass AS tabela, t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) AS definicao
FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid IN
 ('public.mesas'::regclass,'public.mesa_tokens'::regclass,'public.fichas'::regclass,'public.membros_mesa'::regclass)
ORDER BY 1,2;
SELECT c.conrelid::regclass AS tabela, c.conname, c.convalidated, pg_get_constraintdef(c.oid) AS definicao
FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace
WHERE (n.nspname='public' AND t.relname IN ('mesas','fichas','mesa_tokens','membros_mesa'))
   OR n.nspname IN ('com13_integridade','com14','com14_recuperacao') ORDER BY 1,2;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check FROM pg_policies
WHERE (schemaname='public' AND tablename IN ('mesas','fichas','mesa_tokens','membros_mesa','mesa_combate_sinais'))
   OR schemaname IN ('com13_integridade','com14','com14_recuperacao') ORDER BY 1,2,3;
SELECT schemaname,tablename FROM pg_publication_tables WHERE pubname='supabase_realtime' ORDER BY 1,2;

SELECT count(*) AS esperas_nas_tabelas FROM pg_locks
WHERE database=(SELECT oid FROM pg_database WHERE datname=current_database()) AND NOT granted
AND relation IN ('public.mesas'::regclass,'public.mesa_tokens'::regclass,'public.fichas'::regclass,'public.membros_mesa'::regclass);
COMMIT;
