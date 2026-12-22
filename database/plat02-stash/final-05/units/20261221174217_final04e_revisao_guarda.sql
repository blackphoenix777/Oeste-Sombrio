-- Candidata inédita, sem registro ou execução. Aplicar em uma transação
-- somente em ensaio futuro após as 39 oficiais, A, A2, B, B2, C e RET01.
-- Pré-condições: verificar ordem dos triggers, updated_at timestamptz com
-- microssegundos finitos, JSONB, RLS COM-22A e papel efetivo de cada escritor.
-- A API deve entregar x-plat02-revision em request.headers (inclusive CORS).
-- Falta de suporte bloqueia a troca de inventário. Nunca liberar por versão.
--
-- Alcance global em fichas. Revisão sobe em todo PATCH direto, mesmo quando
-- o cliente omite updated_at. Uma RPC de domínio SECURITY DEFINER conserva
-- sua autorização e seu próprio carimbo crescente. O papel é o efetivo
-- no gatilho INVOKER, não um parâmetro HTTP ou claim fornecido pelo cliente.
create function com13_integridade.plat02_revisao_ficha()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
declare
  esperada text;
  inventario boolean;
begin
  inventario := (old.dados->'inventoryItems',old.dados->'inventario',
                  old.dados->'equipamentos',old.dados->'receivedDeliveryIds')
    is distinct from (new.dados->'inventoryItems',new.dados->'inventario',
                      new.dados->'equipamentos',new.dados->'receivedDeliveryIds');
  if current_user = 'authenticated' then
    if inventario and (old.mesa_id is not null or new.mesa_id is not null) then
      esperada := nullif(current_setting('request.headers',true),'')::jsonb->>'x-plat02-revision';
      if esperada is null or split_part(esperada,'/',1) <> old.id::text
         or new.id is distinct from old.id or new.usuario_id is distinct from old.usuario_id
         or old.usuario_id is distinct from auth.uid()
         or length(esperada) - length(replace(esperada,'/','')) <> 1
      then raise exception 'REVISAO_NECESSARIA' using errcode='PT409'; end if;
      esperada := split_part(esperada,'/',2);
      if old.updated_at is null then
        if esperada <> 'null' then raise exception 'REVISAO_DIVERGENTE' using errcode='PT409'; end if;
      elsif esperada !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}(:[0-9]{2})?)$'
         or esperada::timestamptz is distinct from old.updated_at then
        raise exception 'REVISAO_DIVERGENTE' using errcode='PT409';
      end if;
    end if;
    new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
  elsif inventario and (new.updated_at is null or new.updated_at <= old.updated_at) then
    new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
  end if;
  return new;
exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then
  raise exception 'REVISAO_INVALIDA' using errcode='PT409';
end $fn$;
revoke all on function com13_integridade.plat02_revisao_ficha() from public, anon, authenticated;
create trigger zzz_plat02_revisao before update on public.fichas
for each row execute function com13_integridade.plat02_revisao_ficha();

-- A coleção também contém inventários. Não há revisão própria no 45.
-- Comparar o JSONB completo em corpo POST evita nomes, notas e itens na URL.
-- Única coluna gravável aqui. Sem definer, sem bypass de RLS ou grants de tabela.
create function public.plat02_gravar_npcs_se_iguais(p_mesa uuid,p_antes jsonb,p_depois jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $fn$
declare resultado jsonb;
begin
  if jsonb_typeof(p_depois) is distinct from 'array' then
    raise exception 'COLECAO_INVALIDA' using errcode='22023';
  end if;
  update public.mesas m set npcs_mesa=p_depois
    where m.id=p_mesa and m.mestre_id=auth.uid()
      and m.npcs_mesa is not distinct from p_antes
    returning jsonb_build_object('id',m.id,'mestre_id',m.mestre_id,'npcs_mesa',m.npcs_mesa)
      into resultado;
  if not found then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  return resultado;
end $fn$;
revoke all on function public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb) to authenticated;

-- FINAL-03: comparar catálogo e ACL, exigir PT409 no PATCH sem revisão e
-- com revisão antiga, aceitar titular atual incluindo null anterior e [].
-- Duas sessões com mesma revisão: só uma troca. Testar vínculos, anônimo,
-- terceiro, pausa, COM-18 ligado/desligado, 6B, entrega, compra, RET-01,
-- repetição do UUID e recibos com data exata. Verificar retorno e RLS da
-- coleção com dois Xerifes em sessões concorrentes e com usuário sem acesso.
-- Riscos: clientes antigos sem cabeçalho, CORS, carimbos de RPC, chamadas
-- invoker não mapeadas, custo do JSONB e escritas diretas antigas em mesas.
-- Não impede titular com revisão ATUAL de fabricar intenções tradicionais,
-- nem DELETE + INSERT, SQL privilegiado ou PATCH legado direto da coleção.
-- Reversão em clone, sem usuários escrevendo: reverter cliente em conjunto,
-- remover trigger zzz_plat02_revisao de public.fichas, depois as duas funções
-- acima pelas assinaturas exatas, sem CASCADE. Comparar catálogo com 45 e
-- reler dados e recibos. A retirada das guardas não desfaz dados confirmados.

-- Após final-02/revisao.sql, em transação única e sem escritores durante o corte.
-- Transporte local de uma expectativa, nunca de autoridade. Mesmo se o chamador
-- definir a variável ele precisa fornecer a coleção anterior exata da linha
-- travada. A RPC continua INVOKER, sob RLS. A guarda AFTER vê a linha final.
create function com13_integridade.plat02_cas_npcs()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
declare expectativa jsonb;
begin
  expectativa := nullif(current_setting('plat02.antes_npcs',true),'')::jsonb;
  if auth.uid() is distinct from old.mestre_id or old.mestre_id is null
     or (new.id,new.mestre_id) is distinct from (old.id,old.mestre_id)
     or jsonb_typeof(new.npcs_mesa) is distinct from 'array'
     or expectativa is distinct from jsonb_build_array(old.id,old.npcs_mesa is null,old.npcs_mesa)
  then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  return null;
end $fn$;
revoke all on function com13_integridade.plat02_cas_npcs() from public,anon,authenticated,service_role;
create trigger plat02_cas_npcs after update on public.mesas
for each row when (old.npcs_mesa is distinct from new.npcs_mesa)
execute function com13_integridade.plat02_cas_npcs();

create or replace function public.plat02_gravar_npcs_se_iguais(p_mesa uuid,p_antes jsonb,p_depois jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $fn$
declare resultado jsonb;
begin
  if jsonb_typeof(p_depois) is distinct from 'array' then
    raise exception 'COLECAO_INVALIDA' using errcode='22023';
  end if;
  perform set_config('plat02.antes_npcs',jsonb_build_array(p_mesa,p_antes is null,p_antes)::text,true);
  update public.mesas m set npcs_mesa=p_depois
    where m.id=p_mesa and m.mestre_id=auth.uid()
      and m.npcs_mesa is not distinct from p_antes
    returning jsonb_build_object('id',m.id,'mestre_id',m.mestre_id,'npcs_mesa',m.npcs_mesa)
      into resultado;
  if not found then raise exception 'COLECAO_DIVERGENTE' using errcode='PT409'; end if;
  perform set_config('plat02.antes_npcs','',true);
  return resultado;
end $fn$;

-- Outra criação deliberada com o mesmo UUID recebe novos carimbos do servidor.
-- Não transportar revisão antiga via INSERT. Sem tombstone ou migração de linhas.
create function com13_integridade.plat02_criacao_ficha()
returns trigger language plpgsql security invoker set search_path = '' as $fn$
begin
  if tg_op='INSERT' then
    new.created_at := clock_timestamp();
    new.updated_at := new.created_at;
  elsif (new.id,new.created_at) is distinct from (old.id,old.created_at) then
    raise exception 'IDENTIDADE_DIVERGENTE' using errcode='PT409';
  end if;
  return new;
end $fn$;
revoke all on function com13_integridade.plat02_criacao_ficha() from public,anon,authenticated,service_role;
create trigger plat02_criacao_ficha before insert or update on public.fichas
for each row when (current_user='authenticated')
execute function com13_integridade.plat02_criacao_ficha();
