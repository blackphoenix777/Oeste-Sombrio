-- Adaptação de transporte para clientes novos. A RPC e o SQLSTATE históricos permanecem disponíveis.
BEGIN;
CREATE FUNCTION public.gerenciar_combate_cliente(
  p_mesa_id uuid, p_acao text, p_versao bigint DEFAULT NULL,
  p_participantes jsonb DEFAULT NULL, p_token_id uuid DEFAULT NULL, p_combate_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  RETURN public.gerenciar_combate(p_mesa_id,p_acao,p_versao,p_participantes,p_token_id,p_combate_id);
EXCEPTION WHEN serialization_failure THEN
  -- Somente os dois conflitos de versão deliberados do controlador. Falhas reais de serialização
  -- continuam sujeitas à política normal do banco.
  IF SQLERRM NOT IN ('Já existe um combate ativo. Atualize o tracker.',
    'Combate atualizado em outra sessão. Confira a ordem antes de tentar novamente.') THEN RAISE; END IF;
  RAISE SQLSTATE 'PGRST' USING
    MESSAGE=jsonb_build_object('code','40001','message',SQLERRM,'details',NULL,'hint',NULL)::text,
    DETAIL='{"status":409,"headers":{}}';
END $$;
REVOKE ALL ON FUNCTION public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid) TO authenticated;
COMMIT;
