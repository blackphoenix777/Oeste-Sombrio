-- Rollback específico da 4ª migração COM-13 (20261119210000_com13_aim_scope_weapon_binding.sql)
-- Remove trigger, RPC gerenciar_acoplamento_luneta_ficha e helpers da 11.3B.
-- Para restaurar o estado exato pós-Migração 3, reaplique 20261119200000 e 20261119203000 após este script.
-- Para rollback completo de toda COM-13 a partir da Migração 4, execute na ordem:
--   1) 06-rollback-com13-scope-binding.sql
--   2) 04-rollback-com13-hardening.sql
--   3) 02-rollback-com13.sql

DROP TRIGGER IF EXISTS trg_validar_acoplamento_luneta_ficha ON public.fichas;
DROP FUNCTION IF EXISTS public.validar_integridade_acoplamento_luneta_ficha();
DROP FUNCTION IF EXISTS public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.validar_estrutura_vinculos_luneta(jsonb);
DROP FUNCTION IF EXISTS public.extrair_vinculos_luneta_ficha(jsonb);
DROP FUNCTION IF EXISTS public.eh_item_luneta_aprimorada_mira(jsonb);
DROP FUNCTION IF EXISTS public.classificar_arma_mira_combate(jsonb);
