-- Reverte somente a M5 e restaura a superfície pública da M4.
-- Preservar previamente, sob autorização, os recibos M5 e os IDs descartados.
-- O JSON persistido em fichas fica intacto. Clientes 1.4.7 voltam a sofrer
-- a rejeição da M4 em gravações que omitem os vínculos. A proteção de replay
-- e descarte da M5 deixa de valer. Executar como uma única transação.

BEGIN;

DROP TRIGGER trg_com13_sincronizar_ficha_token ON public.mesa_tokens;
DROP TRIGGER trg_com13_proteger_exclusao_mesa ON public.mesas;
DROP TRIGGER com13_requer_inventario_explicito ON public.fichas;
CREATE OR REPLACE TRIGGER trg_validar_acoplamento_luneta_ficha
  BEFORE INSERT OR UPDATE ON public.fichas
  FOR EACH ROW
  WHEN (current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.validar_integridade_acoplamento_luneta_ficha();

DROP FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text);
ALTER FUNCTION com13_integridade.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)
  SET SCHEMA public;
GRANT EXECUTE ON FUNCTION public.gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)
  TO authenticated;

DROP FUNCTION com13_integridade.sincronizar_ficha_token();
DROP FUNCTION com13_integridade.proteger_exclusao_mesa();
DROP FUNCTION com13_integridade.proteger_ficha();
DROP FUNCTION com13_integridade.exigir_inventario_explicito();
DROP FUNCTION com13_integridade.mesas_sem_combate(uuid, uuid, uuid);
DROP FUNCTION com13_integridade.usuario_na_mesa(uuid, uuid);
DROP FUNCTION com13_integridade.verificar_par(jsonb, jsonb, uuid);
DROP FUNCTION com13_integridade.inventario(jsonb);
DROP FUNCTION com13_integridade.metadados_item(jsonb);
DROP TABLE com13_integridade.itens_descartados;
DROP TABLE com13_integridade.operacoes_luneta;
DROP SCHEMA com13_integridade;

COMMIT;
