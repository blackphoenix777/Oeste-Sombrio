-- Somente após confirmação das oito etapas e das assinaturas no catálogo.
-- Rodar com leitura autorizada dos schemas privados, uma única sessão e parada no erro.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='2s';
SET LOCAL search_path=pg_catalog;
SELECT (SELECT count(*) FROM com13_integridade.operacoes_luneta) AS recibos_luneta,
       (SELECT count(*) FROM com13_integridade.operacoes_luneta
         WHERE transacao_pendente IS NOT NULL OR resultado IS NULL) AS recibos_incompletos,
       (SELECT count(*) FROM com13_integridade.escrita_ordem) AS autorizacoes_transitorias,
       (SELECT count(*) FROM com14.interrupcoes) AS recibos_interrupcao;
-- Um item ligado deve encontrar exatamente um parceiro na MESMA ficha, no sentido inverso.
WITH itens AS (
  SELECT f.id AS ficha,i.item FROM public.fichas f
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(f.dados->'inventoryItems')='array' THEN f.dados->'inventoryItems'
         ELSE '[]'::jsonb END) AS i(item)
), ligacoes AS (
  SELECT ficha,item->>'id' AS origem,item->>'installedScopeId' AS destino,'attachedWeaponId' AS inverso
  FROM itens WHERE nullif(item->>'installedScopeId','') IS NOT NULL
  UNION ALL
  SELECT ficha,item->>'id',item->>'attachedWeaponId','installedScopeId'
  FROM itens WHERE nullif(item->>'attachedWeaponId','') IS NOT NULL
)
SELECT count(*) AS ligacoes, count(*) FILTER (WHERE
  (SELECT count(*) FROM itens i WHERE i.ficha=l.ficha AND i.item->>'id'=l.origem) <> 1 OR
  (SELECT count(*) FROM itens i WHERE i.ficha=l.ficha AND i.item->>'id'=l.destino
    AND i.item->>l.inverso=l.origem) <> 1) AS ligacoes_inconsistentes FROM ligacoes l;
SELECT count(*) AS tabelas_privadas_em_realtime FROM pg_publication_tables
WHERE pubname='supabase_realtime' AND schemaname IN ('com13_integridade','com14','com14_recuperacao');
COMMIT;
