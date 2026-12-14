# 13 · COM-22A · Revisão estática de F1 e F2

13/12/2026 · Oeste Sombrio 1.4.10 · Projeto de referência `jxxhdqoyblykqiiyptsp`

| Unidade | Parecer independente | Condição para avançar |
|---|---|---|
| **F1** | **GO para solicitar validação focalizada. Implantação ainda não liberada.** | Confirmar as guardas e os fluxos essenciais em ambiente isolado. A decisão de retirar o convite antigo pode esperar. |
| **F2** | **NO-GO para revogação agora. Recomendo a alternativa B, preservação temporária.** | Inventariar usos externos e identificar dependências do privilégio de PUBLIC. Com evidência suficiente e autorização, usar a alternativa A já preparada. |

A separação resolve o acoplamento da proposta original. A fase F continua aberta. Não se executaram SQL, CLI Supabase, testes, builds ou laboratórios. Não houve consulta a projetos, métricas ou logs privados, alteração de permissões, migrações, Git remoto, canal público ou instalação. As evidências de Produção são históricas. O baixo uso relatado e a comunicação da atualização aos usuários não comprovam adoção ou abandono de uma RPC.

## Base e proveniência

A worktree `release/1.4.10` coincide com a main publicada no commit `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, árvore `37ebe9fe256581e68876236ecb4b747aa75663da`. Foram usados os registros de COM-22A, integração e publicação disponíveis localmente.

- [01](01-auditoria-focalizada.md) e [02](02-proposta-migracao.sql) fixam os contratos e o escopo. [06](06-homologacao-integrada.md) e [evidências](evidencias-526dfb.json) documentam as seis definições reproduzidas, Auth, privilégios, autoridade e convites em laboratório. Esses arquivos correspondem à origem `9123a1c`.
- [07](07-consolidacao-e-preparacao.md) e a unidade F preservam a separação da integração `2335349`. O ensaio anterior em PG17 conservou OIDs, donos e corpos no próprio ambiente. Houve salvamento pelo titular e visualização pelo Xerife após F.
- [08](08-diagnostico-producao.md) fornece hashes, ACLs, dependências e confiança do esquema antes de A. [09](09-implantacao-fase-a.md) confirma que A preservou os seis contratos e suas permissões. [10](10-preparacao-release-1410.md) e [12](12-publicacao-oficial-1410.md) documentam o conjunto ativo e a publicação NSIS. O relatório 12 e anexos continuam na worktree da release.
- O catálogo técnico local de `.worktrees/com15/database/preparacao-149/validacao-13-6bf48c/catalogo.json` complementa a relação de políticas e ACLs. Só foram usados metadados pertinentes. Não se comparam números de OID entre bancos.

## Seis contratos públicos

Todos pertencem a `postgres`, são `SECURITY DEFINER`, escalares, com uma assinatura por nome no diagnóstico. Não há conversão para invoker. Na tabela, **ampla** inclui EXECUTE para PUBLIC, anon, authenticated, postgres e service_role. **Autenticada** mantém postgres, service_role e authenticated. **Interna** mantém postgres e service_role. O caminho vazio é explícito. A ausência de configuração própria permite herdar o caminho da sessão.

| Função em public | Retorno | search_path de origem → destino | EXECUTE após A → F1 → F2 |
|---|---|---|---|
| `handle_new_user()` | trigger | herdado → pg_catalog, public, pg_temp | ampla → interna → interna |
| `rls_auto_enable()` | event_trigger | pg_catalog mantido | ampla → interna → interna |
| `is_mestre_da_mesa(uuid)` | boolean | vazio mantido | ampla → autenticada → autenticada |
| `iniciar_nova_sessao_mesa(uuid)` | jsonb | public, pg_temp → pg_catalog, public, pg_temp | ampla → autenticada → autenticada |
| `entrar_na_mesa_por_codigo(text)` | uuid | vazio mantido | autenticada → autenticada → autenticada |
| `entrar_mesa_por_codigo(text)` | jsonb | vazio mantido | ampla → ampla → interna, somente se F2 for liberada |

**Cadastro.** `on_auth_user_created` é AFTER INSERT por linha em `auth.users`. O corpo de `handle_new_user` usa NEW.id, nome e e-mail para o perfil em `public.usuarios`. Metadados declarados pelo cliente não devem decidir titularidade ou privilégios. F1 preserva o vínculo e a execução por gatilho. Não muda Auth, renovação, login ou políticas de perfil. Falha no gatilho pode bloquear o cadastro.

**DDL.** `ensure_rls` usa `rls_auto_enable` em `ddl_command_end`. O ensaio 06 observou habilitação de RLS em tabela sintética e uso de identificadores escapados com `%I`. O evento permanece ativo, sem novo caminho, corpo ou política. Confirmar operações administrativas inclusive quando houver recriação futura de gatilhos por papel diferente do proprietário.

**Autoridade.** `is_mestre_da_mesa` compara `public.mesas.mestre_id` com `auth.uid()`. É dependência de políticas e de rotinas como `iniciar_nova_sessao_mesa` e `xerife_6b.autorizar_instancia`. A sessão valida o Xerife, bloqueia fichas, atualiza dados e registra evento. Preservar a autoridade corrente, a autorização no servidor e o acesso de authenticated. Sem gatilho direto registrado para essas duas assinaturas.

**Convites.** A migração [20261109171323](../../supabase/migrations/20261109171323_restrict_membership_events_and_sheet_reads.sql) define a RPC com `na`. Ela exige identidade, normaliza o código, localiza a mesa e insere somente o próprio jogador, com proteção contra duplicidade. A antiga também cria participação e devolve JSON do convite. Nenhuma das duas aparece como gatilho ou dependência direta de política em D. A inserção em membros continua sujeita aos efeitos internos de A. Somente a antiga é alvo de F2.

### Políticas e dependências

D registrou 23 referências às seis funções. Duas são os vínculos de cadastro e DDL. As demais são 21 referências ao helper em 19 políticas distintas. O inventário abaixo reconcilia 16 políticas do catálogo histórico de aplicação com as três de escrita de mapas em [Storage](../../supabase/migrations/20261108013940_create_mesa_maps_bucket_and_mesas_columns.sql). Os dois UPDATE de tokens e mapas usam o helper em USING e WITH CHECK. Revalidar as expressões e papéis no destino antes de aplicar.

| Relação | Políticas |
|---|---|
| public.membros_mesa | `membros_delete_self_or_mestre` e `membros_select_own_or_mestre` para PUBLIC, `membros_insert_mestre_self` para authenticated |
| public.mesa_tokens | `mesa_tokens_delete_mestre_only`, `mesa_tokens_insert_mestre_only`, `mesa_tokens_select_members_or_mestre`, `mesa_tokens_update_mestre_or_owner` |
| public.eventos_mesa | `eventos_insert_own`, `eventos_select_visiveis` |
| public.fichas | `Jogadores leem suas fichas` |
| public.itens_entregues_pendentes | `entregas_leitura` |
| public.mesa_6b_instancia e public.mesa_6b_aberto | `mesa_6b_instancia_leitura`, `mesa_6b_aberto_leitura` |
| public.mesa_mapa_sinais e public.mesa_combate_sinais | `mapa_sinais_select_membros`, `combate_sinais_select_membros` |
| public.mesa_token_status | `token_status_mestre_all` |
| storage.objects | `mesa_maps_insert_mestre`, `mesa_maps_update_mestre`, `mesa_maps_delete_mestre` |

A retirada de EXECUTE de anon pode produzir `42501` onde a política de PUBLIC antes retornava zero linhas. Conferir negativas e compatibilidade sem mudar políticas. A retirada de PUBLIC também alcança papéis internos ou externos que dependam somente desse privilégio implícito. Validar cada operação legítima e seus papéis antes da respectiva etapa. Uma dependência nova exige parar e revisar, sem concessão ampla automática.

## F2 e clientes

Na busca local pelo nome exato, as dez tags de v1.4.1 a v1.4.10 usam a RPC com `na` em `dist/js/mesaScreen.js`. Nas versões prioritárias, os pontos de chamada são os seguintes.

| Versão | Convite atual | Iniciar sessão |
|---|---:|---:|
| 1.4.8 | 2662 | 10006 |
| 1.4.9 | 2788 | 10309 |
| 1.4.10 | [2802](../../dist/js/mesaScreen.js#L2802) | [10473](../../dist/js/mesaScreen.js#L10473) |

- A busca nas fontes e histórico Git disponíveis de `dist`, `src-tauri`, `scripts`, `supabase` e `.github` não revelou chamada literal da legada. Sem Edge Functions versionadas em `supabase/functions`. D não encontrou dependentes da antiga em `pg_depend` nem chamadas textuais nos corpos de public, xerife_6b, com13_integridade e com14. As referências em propostas, diagnósticos, relatórios e `database/publicacao-com13-com14/referencia-homologacao.json` descrevem o contrato.
- **Consumidor de teste confirmado.** [tests/rls-table-isolation.sql](../../tests/rls-table-isolation.sql#L35) assume authenticated. A linha 46 espera exceção de negócio para um UUID e captura `raise_exception`. A linha 70 espera reentrada válida. Após F2 a negativa de ACL pode ocorrer antes do corpo e a expectativa de sucesso deixa de valer. Preservar a prova histórica e usar expectativas por fase em F10. Não alterar o teste original nesta etapa.
- Não foi identificada integração operacional legítima dependente da antiga. Permanecem fora da prova chamadas dinâmicas, clientes particulares, tarefas agendadas, Edge Functions não versionadas e integrações externas. A ausência de ocorrências locais não exclui esses usos. Um consumidor antigo perderia o acesso e não receberia o JSON previsto. O convite atual continuará retornando UUID.
- **Decisão B para a função legada.** Preservar temporariamente a ACL atual mantém o risco residual de uma segunda entrada privilegiada. Antes de F2, obter dos responsáveis a lista de integrações e papéis, confirmação de migração ou desuso e, se autorizados, indicadores agregados por RPC numa janela representativa. Pouco tráfego ou zero chamadas isoladamente não encerram a análise. Documentar a decisão do proprietário e a contingência por consumidor. Com essas condições, recomendar A, revogação controlada sem exclusão. Reservar C para dependência legítima comprovada que não possa migrar, mediante projeto separado. Sem wrapper, redirecionamento ou mudança de retorno. Essa escolha é independente da **fase B** de Realtime.

## SQL preparado e equivalência

| Unidade | Bytes | SHA-256 |
|---|---:|---|
| [02 integral](02-proposta-migracao.sql) | 19.417 | `bdd33ee5d266fbefd95a16401e37c6edc102f37348e2e46862c195c8997f7d5a` |
| [F histórica](implantacao/20261213155355_com22a_f.sql) | 4.174 | `304da8270a08bd41db124e3501242deaf093b8485aebf90f0fb57262c25aa5a1` |
| [Proposta F1 completa](13-proposta-f1.sql) | 8.028 | `6e8e8d77f52119e9870c40cb8d6017339fabaf862ba119756f0992b978bdf81c` |
| [Proposta F2 completa](13-proposta-f2.sql) | 4.177 | `1f45139945c5dc13a2de8fe7f48db139b80e4da17401d1c6f1b097ac402f46e5` |

Bytes das propostas em UTF-8 sem BOM, LF e uma quebra final. Fragmentos abaixo mostram todos os efeitos persistentes previstos. As guardas dos arquivos integrais são obrigatórias.

**F1 · Quatro alvos e dois controles de convite**

```sql
alter function public.handle_new_user() set search_path=pg_catalog,public,pg_temp;
alter function public.iniciar_nova_sessao_mesa(uuid) set search_path=pg_catalog,public,pg_temp;
revoke execute on function public.handle_new_user(), public.rls_auto_enable()
  from public,anon,authenticated restrict;
revoke execute on function public.is_mestre_da_mesa(uuid), public.iniciar_nova_sessao_mesa(uuid)
  from public,anon restrict;
```

**F2 · Um alvo e controle do convite atual**

```sql
revoke execute on function public.entrar_mesa_por_codigo(text)
  from public,anon,authenticated restrict;
```

F original alterava dois caminhos e retirava 13 concessões de EXECUTE em cinco funções. F1 retira 10 e F2 retira três. A combinação reproduz a matriz final original sobre a base de D. Nenhum GRANT novo, substituição de corpo, alteração de dono, política, privilégio padrão ou ação em cascata. Os acessos autenticados restantes exigem grants preexistentes. A equivalência é estática e funcional quanto ao DDL previsto, sem equivalência de bytes ou de atomicidade entre etapas.

**Diferenças nas guardas.** Cada proposta exige `current_user=postgres` e marcador próprio de `com22a.fase`, não definido pelo arquivo. O marcador é uma trava operacional, não concede autorização. Cada transação usa `lock_timeout=3s`, `statement_timeout=30s` e caminho local pg_catalog. Há conferência pré e pós de OID na mesma sessão, tipo, dono, modo, sobrecarga, hashes de definição e corpo, ACL explícita, concedente, repasse, privilégios efetivos, herança e papéis assumíveis pelos clientes. RESTRICT deve interromper em dependência de concessão incompatível.

F1 usa os seis hashes de D antes das mudanças. Para as duas definições alteradas, após o DDL compara corpo e configuração esperada, pois o SHA da definição muda. Confere gatilhos, contagens RLS e confiança em public. D identificou `pg_database_owner` como dono, com CREATE efetivo limitado a ele, postgres e supabase_admin. Revisar também objetos preexistentes, seus donos, SQL dinâmico e resolução de cada nome. `pg_catalog` vem primeiro e `pg_temp` por último. Manter public só sob essas condições. Não se alteram os caminhos vazios ou o caminho de catálogo do evento.

F2 guarda somente os dois convites por assinatura e hash, com veto a dependência registrada do legado. Assim não compara os hashes pré-F1 das duas definições modificadas. A conferência externa das seis funções após cada etapa permanece obrigatória. **Ordem prevista F1 → F2.** F1 exige que a entrada antiga ainda tenha a ACL histórica. F2 usa a mesma linha de base dos convites, não chama F1 nem depende de suas alterações. Não inverter nem reaplicar. Divergência de catálogo, inclusive ambiente sintético incompleto, exige revisão antes de prosseguir.

## Validação focalizada futura

**F01–F12 não executados.** Reutilizar 06, 07, D, 09 e 10 para o comportamento anterior. Uma captura comum por etapa cobre F01–F04 e parte de F11–F12. Repetir fluxos apenas quando afetados. Usar PostgreSQL 17 isolado com metadados compatíveis, Auth e dados sintéticos em duas mesas. Não conectar o ensaio a serviços reais.

| ID | Verificação e critério | Quando repetir |
|---|---|---|
| F01 | Seis assinaturas sem sobrecargas, OIDs estáveis por ambiente, postgres, DEFINER, prosrc e DDL por SHA-256. Desvio sintético deve abortar. | Base e após cada unidade |
| F02 | Comparar argumentos, retornos escalares e corpos. Somente duas configurações de F1 podem alterar o DDL renderizado. | Mesmas capturas de F01 |
| F03 | Caminhos e objetos resolvidos, CREATE direto, herdado e por SET. Em clone, criador inesperado deve bloquear a proposta. | F1. Após F2 apenas comparar |
| F04 | Matriz de EXECUTE direta e efetiva, papéis administrativos e negativos. Simular concessão residual em clone e exigir reversão. | F1 nas seis. F2 nos dois convites e controle das demais |
| F05 | Cadastro via Auth com metadados conflitantes, perfil único com NEW.id, login, renovação e saída. | F1 uma vez |
| F06 | Aproveitar F05 para o gatilho. Confirmar ensure_rls em DDL sintético autorizado, RLS ativa, sem RPC direta dos clientes. | F1 uma vez |
| F07 | Criar mesa, inserir o próprio mestre, confirmar membro, externo, troca e perda de autoridade. Comparar 19 políticas, isolamento de fichas, mapas, Storage e sinais. Negativa de anon nas políticas PUBLIC. | F1 uma vez |
| F08 | RPC com na, código inválido, normalização, convite válido, reentrada, UUID correto e participação única do próprio usuário. | F1 e controle positivo junto a F10 após F2 |
| F09 | Uma sessão iniciada pelo Xerife, evento e alterações coerentes. Negar jogador, externo, ex-Xerife e anon sem efeitos. | F1 uma vez |
| F10 | Após F1 conservar contrato jsonb e ACL histórica. Após F2 negar execução aos dois papéis de cliente, inclusive por SET, sem criar vínculo. Verificar a função preservada e o acesso administrativo. | Em cada fronteira. Diferenciar 42501 em SQL de eventual indisponibilidade da RPC na API |
| F11 | Comparar ACL mínima, quatro políticas de fichas, oito gatilhos de A e sinais. Rejeitar vínculo indevido, permitir vínculo legítimo e observar revisão agrupada. | F1 junto a F07. F2 comparar catálogo e sinal de F08 |
| F12 | Testar marcador ausente, divergência e falha de registro na CLI em clone. Verificar rollback sem linha órfã, commit único por etapa e F1 preservada se F2 falhar. | Uma sequência 36 → 37 → 38 no clone se ambas autorizadas |

Não repetir as baterias integrais de combate, atualização, publicação ou transição Realtime. Conservar evidência sanitizada de resultado, versão, hash, papel e SQLSTATE sem credenciais ou dados de contas.

## Implantação futura sob autorização específica

1. **Preparar.** Exigir aprovação da bateria aplicável, revisão dos hashes finais, autorização de cada fase e janela sem DDL concorrente. Confirmar destino primário, projeto, PG, TLS e conexão dedicada. Repetir somente o recorte de [D](implantacao/D.sql) pertinente à fase em leitura consistente. Conferir as seis definições, seus corpos e objetos referenciados, ACLs, papéis, gatilhos, políticas, dependências, sinais, histórico e contratos de Auth. Comparar renderizações com o mesmo search_path. Parar se houver diferença sem explicação.
2. **Proteger.** Antes da escrita, criar captura atualizada com o mecanismo de 09, em C e F, ACL restrita e DPAPI CurrentUser, sem sobrescrever cópias anteriores. Incluir definições e propriedades, ACLs e concedentes, dependências, vínculos de Auth, políticas, estado de A e histórico. Reler, decifrar e comparar hashes das cópias. Validar recuperação em cópia isolada. Não publicar catálogo bruto, chaves ou dados privados. Não presumir recuperação independente de DPAPI.
3. **Conciliar.** Preservar as [36 entradas](10-migracoes-1410.tsv) e seguir [10-conciliação](10-conciliacao-1410.md). Na área temporária da CLI, usar os blobs Git e os nove nomes conciliados nas posições 20–28. O agregado histórico das 36 linhas em 09 é `ccb3b242252ac9dc8bff8736038d5fefc5fa974b88f00a383407992d0dc2c08b`. Conferir versão, nome e comandos, inclusive o prefixo após cada avanço. A ativa `20261213155349_com22a_a.sql` tem 9.019 bytes, SHA-256 `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f`. A fonte histórica tem 8.999 bytes. F original e [B original](implantacao/20261213155405_com22a_b.sql) permanecem fora do conjunto ativo. B tem 2.840 bytes e SHA-256 `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560`.
4. **Gerar uma unidade por vez.** Confirmar versão instalada e ajuda da CLI antes de operar. A referência anterior era 3.4.0. Somente na futura área conciliada, usar `supabase migration new com22a_f1` e, quando liberada, `supabase migration new com22a_f2`. Aceitar os novos timestamps distintos e crescentes da CLI. Não reutilizar `20261213155355` ou a versão de B. Preservar as fontes e calcular hashes separados das unidades operacionais.
5. **Transação.** Seguir o procedimento de A apenas depois de comprovar em clone que a CLI usada agrupa a unidade e o registro na mesma transação. Na cópia operacional, trocar somente o `begin;` externo por SET LOCAL de `com22a.fase` com o valor específico `F1-contratos-e-namespace-revisados` ou `F2-revogacao-legada-autorizada` e retirar o `commit;` externo. Preservar o bloco DO integral e provar a transformação inversa por hash. Não executar em autocommit. Não usar o marcador genérico de F.
6. **Controlar o destino e aplicar.** Em execução autorizada, conferir `migration list` e a simulação `db push --dry-run` no destino explícito da CLI validada, sem Vault, seeds ou papéis. Exigir exatamente uma pendência aprovada. Somente então aplicar a mesma unidade pela CLI no mesmo destino, parar no primeiro erro e comparar a linha de histórico com a homologada. Sem repair, inserção manual, reenvio de A ou aplicação direta do SQL histórico.
7. **Separar as decisões.** Pode haver uma mesma janela futura com duas transações se ambas forem aprovadas e a dependência externa estiver resolvida. Conferir o estado 37 e as pós-condições de F1 antes de disponibilizar F2 à CLI. Hoje planejar apenas F1. O estado 38 pressupõe ambas e nenhuma migração interveniente. Em caso de mudança, reconciliar de novo.
8. **Conferir e limpar.** Comparar o catálogo após cada commit, inclusive contratos não alterados, políticas, gatilhos, histórico, A e canal Realtime. Verificar fluxos somente no ambiente e alcance autorizados. Encerrar sessões sintéticas e remover apenas recursos identificados do ensaio, conferindo vínculos e resíduos. Preservar backups e registros técnicos.
9. **Falha.** Antes de commit, abortar, desconectar e confirmar que nem catálogo nem histórico avançaram. Se houver perda de conexão, esclarecer o resultado por leitura antes de nova tentativa. Após commit, interromper a sequência, preservar evidências e reproduzir em clone. F1 requer priorizar o cadastro e a autoridade. F2 requer identificar o consumidor afetado. Submeter correção versionada mínima sob nova autorização, mantendo os controles válidos. Não restaurar sobre dados atuais, reabrir PUBLIC indiscriminadamente ou apagar registros. Uma falha de F2 não autoriza desfazer F1.

## Referências e limites

O [changelog do Supabase](https://supabase.com/changelog.md) e a [mudança de destino da CLI v3](https://supabase.com/changelog/supabase-cli-v3) orientam a seleção explícita do remoto autorizado. A CLI v3 usa o ambiente local por padrão. Conferir [geração de migrações](https://supabase.com/docs/guides/deployment/database-migrations) e [registro pelo db push](https://supabase.com/docs/reference/cli/supabase-db-push) com a versão efetivamente utilizada.

A revisão seguiu as orientações de [funções e EXECUTE](https://supabase.com/docs/guides/database/functions), [perfis de Auth](https://supabase.com/docs/guides/auth/managing-user-data) e [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). No PostgreSQL 17, ver [caminho confiável e pg_temp](https://www.postgresql.org/docs/17/sql-createfunction.html), [ALTER FUNCTION](https://www.postgresql.org/docs/17/sql-alterfunction.html) e [privilégios e SET ROLE](https://www.postgresql.org/docs/17/functions-info.html).

Permanecem a 1.4.10 pública, A implantada conforme 09, DEC-08 preservada, DEC-09 vigente quanto a UUID e metadados de DELETE em `public.fichas` e fase B em NO-GO. A separação de F não elimina esse risco. Sem início de transição, encerramento da COM-22A ou desenvolvimento de PLAT-02.
