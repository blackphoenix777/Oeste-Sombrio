-- Rollback controlado da migração COM-13 (20261119170000_com13_progressive_aim.sql)
-- Remove exclusivamente as funções criadas em COM-13 sem afetar tabelas, dados reais nem RPCs da v1.4.7.

DROP FUNCTION IF EXISTS public.gerenciar_mira_combate(
  uuid, uuid, uuid, text, text, text, text, text, boolean, boolean, uuid, jsonb, uuid, integer, bigint, bigint, text
);

DROP FUNCTION IF EXISTS public.calcular_dado_mira_combate(integer, text, boolean);
