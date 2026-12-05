-- Reverter após retirar os clientes que usam este ponto de entrada.
BEGIN;
DROP FUNCTION public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid);
COMMIT;
