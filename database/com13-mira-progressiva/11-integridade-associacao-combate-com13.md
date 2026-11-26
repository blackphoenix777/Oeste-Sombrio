# COM-13 · Pacote 11.3G · Integridade persistente da associação de combate

**Referência de 25/11/2026. CORREÇÃO LOCAL PREPARADA COM RESSALVAS.** A M6 usa a ordem privada já persistida pela mesa para proteger a ficha até o encerramento do combate. A perda de participação continua produzindo os efeitos de autorização previstos nas RPCs. A COM-13 permanece bloqueada para Produção até a validação operacional.

## Origem e autoridade

Na M5, a busca por tokens de fichas pessoais dependia da participação atual do titular. A saída de `membros_mesa` podia tornar uma ficha invisível ao bloqueio de exclusão ou de troca de mesa, mesmo com o jogador na ordem ativa. A ausência de FK entre participação e token permite essa divergência. [Achado do 11.3F](10-validacao-estatica-final-com13.md)

A fonte é `public.mesas.combate_ativo`, com `ativo`, UUID de combate, UUID de mapa e `ordem[]`. No início e na inclusão, a RPC do Xerife lê o token real da mesa. Cada entrada guarda `token_id`, `owner_type` e `owner_ref`. Para `player`, a referência é `fichas.id`. Para `creature`, ela pertence ao catálogo de instâncias da mesa. O titular está em `mesa_tokens.owner_user_id`. A M6 confere esse titular contra `fichas.usuario_id` na admissão. Nome, posição, iniciativa, índice do turno e JSON enviado pelo cliente não identificam a ficha. [Construção e atualização da ordem](../../supabase/migrations/20261116210603_com05_com08_combat_state_and_actions.sql#L290) · [Controlador vigente](../../supabase/migrations/20261119120000_com09_com12_reactions_and_opportunities.sql#L169)

O controlador oferece início, adição, avanço e encerramento. A atualização do resumo recompõe a lista com um JOIN aos tokens vivos. Um token desaparecido pode sumir do resumo ou aparecer com outra referência. Por isso o trigger compara as identidades da ordem anterior com as da ordem proposta antes da escrita. Preserva a associação original mesmo nesse legado. Um estado ativo com identificadores ilegíveis, repetição de token ou ordem sem formato verificável interrompe a instalação atomicamente. Uma ordem histórica com `ativo = false` não protege a ficha.

## Cobertura e objetos SQL

| Superfície | Comportamento preparado |
|---|---|
| Ficha | `mesas_sem_combate` conserva os critérios anteriores e inclui toda mesa ativa cuja ordem contenha o par `player` e UUID da ficha. A M5 chama essa função em DELETE, transição e acoplamento. Um trigger AFTER INSERT impede reutilizar o UUID de uma ficha ausente ainda representada em combate. Salvamentos comuns continuam no caminho da M5. |
| Token | O trigger existente cobre INSERT, DELETE e UPDATE de ID, ficha, titular, tipo, mesa ou mapa. Bloqueia a mudança de identidade de combatente e a reutilização do ID de token órfão, inclusive em outra mesa. Atualizações de posição, iniciativa e visibilidade conservam o contrato existente. |
| Ordem | A M6 valida formato e duplicidade. A diferença entre conjuntos de identidades permite modificar turno, ações e ordem de iniciativa. Admissões exigem a operação do controlador e o token real. Cada jogador admitido exige também ficha e titular compatíveis. Mudança de combate ou mapa e desaparecimento de participante são recusados enquanto o combate permanece ativo. |
| Participação | Remover ou restabelecer a participação dispensa atualização da ordem. A consulta de integridade não concede direitos de leitura ou ação. O encerramento autorizado grava NULL e libera somente as restrições desse combate. Outras mesas ativas e as regras permanentes de inventário continuam valendo. |
| Mesa, usuário e manutenção | BEFORE DELETE consulta a própria ordem em OLD antes de CASCADE e SET NULL. A exclusão de usuário alcança fichas, tokens e mesas por FK, com bloqueio da operação se atingir associação ativa. TRUNCATE, inclusive em cascata, tem guard de instrução em mesas, fichas e tokens. Para manutenção em massa nesses alvos é necessário encerrar os combates com participantes. A rotina de nova sessão segue pelo salvamento ordinário. |

A M6 redefine `com13_integridade.mesas_sem_combate`, `proteger_exclusao_mesa`, `sincronizar_ficha_token` e o trigger de token. Introduz `verificar_formato_ordem`, `identidades_ordem`, `proteger_ordem`, `proteger_reuso_ficha`, `proteger_truncate_combate` e `gravar_estado_combate` no esquema privado. Acrescenta dois triggers de linha e três de TRUNCATE. A única instrução substituída em `public.gerenciar_combate` é a gravação final do estado. OID, assinatura, validação de Xerife, versão esperada, retorno e ACL pública são preservados.

A tabela privada `escrita_ordem` identifica a mesa, a ação e a transação de uma escrita autorizada. Ela é necessária porque o snapshot sozinho não distingue o encerramento pelo controlador de um UPDATE direto para NULL. O trigger consome a autorização dentro do mesmo UPDATE, e a função exige o consumo antes de retornar. Uma falha desfaz a operação. Nenhuma segunda tabela de associações, histórico de jogadores ou backfill foi introduzido.

## Segurança, locks e limites

- Os novos auxiliares usam `search_path = ''` e objetos qualificados. Os guards que precisam enxergar linhas ocultas por RLS executam como definidor. A tabela privada tem RLS, sem política para clientes. Tabela e funções novas têm privilégios revogados de PUBLIC, anon, authenticated e service_role. A instalação exige o proprietário da RPC definidora. Nenhuma política existente, GUC ou identidade textual de role decide a associação.
- O controlador já bloqueia a mesa. Na admissão, percorre novos UUIDs de token em ordem, bloqueia token e depois ficha com FOR SHARE NOWAIT. A escrita de identidade de token parte do token e busca mesas por UUID com FOR UPDATE NOWAIT, seguindo então o guard de ficha da M5. O caminho inverso parte da ficha e bloqueia as mesas em ordem. Os novos conflitos NOWAIT retornam PT409. O lock original do controlador, FKs, locks já adquiridos, recibos da M5 e manutenção em massa ainda podem esperar ou disputar outras ordens.
- Um snapshot legado identificável é evidência conservadora para impedir perda. Sem token correspondente, a operação que tentaria persistir o resumo reduzido pode falhar até o Xerife encerrar. A migração não reconstrói participantes já ausentes antes da M6. A varredura de mesas por identidade JSON, a validação da ordem a cada escrita de combate e o custo do DDL sob atividade precisam de medição. Donos de objetos capazes de alterar DDL, forjar registros privados ou desabilitar triggers pertencem à fronteira de administração confiável.
- O script transacional é incremental e de aplicação única. O ponto de substituição da RPC deve ocorrer exatamente uma vez. Divergência aborta a aplicação. O rollback inverte a substituição, restaura as três funções e o trigger da M5 e remove apenas objetos M6. Inventários, vínculos e histórico privado da M5 permanecem. **Reverter a M6 reabre a lacuna após perda de participação.**

## Verificação estática e hashes

Os cinco SHA-256 conferem com os registrados nos pacotes anteriores. As migrações M1–M5 permanecem intactas. A revisão cobriu eventos, OLD/NEW, valores NULL, permissões, fontes de escrita, identidades, FKs e locks. A comparação textual conferiu o retorno ao corpo original das três funções, do trigger de token e da instrução da RPC. O diff e os candidatos ao commit passaram por inspeção de whitespace e padrões de segredos. A compatibilidade de execução em PostgreSQL 17 continua pendente.

| Arquivo local | SHA-256 dos bytes em LF |
|---|---|
| [Migração M6](../../supabase/migrations/20261125120000_com13_active_combat_sheet_integrity.sql) | `acbd700ebce8a3c021d0bbf5adc4b51e4c231524232941f9303dbe6b379dc70a` |
| [Rollback M6](11-rollback-com13-active-combat-integrity.sql) | `c017869f832acba46ab304bbe6605b38c2f21b4e68e38694fb5d8e0ec4bba728` |

## Matriz P0 para autorização futura

Todos os casos abaixo estão **NÃO EXECUTADOS**.

| Casos | Verificação esperada em PostgreSQL 17 isolado |
|---|---|
| CMB01–03, SEC05–07 | Com e sem participação, proteger ficha pessoal em combate. Remover a participação como administrador, recusar DELETE e troca de mesa, verificar que o ex-membro continua sem ação na mesa. |
| CMB04–05 | Recusar transição de origem/destino e exclusão de ficha ativa. Incluir ficha associada a dois combates. |
| CMB06–07, SEC08–09, SEC12 | Recusar reassociação, troca de mapa/titular/ID, exclusão e reutilização de token. Exercitar snapshot órfão, resumo reduzido e UUID coincidente entre criatura e ficha independente. |
| CMB08–09, SEC11 | Reingresso sem duplicação. Recusar encerramento por DML direto. Encerrar pela RPC e confirmar liberação somente após o último combate relevante. |
| CMB10, SEC10 | Excluir membro, usuário e mesa em ordens distintas. Exercitar CASCADE, SET NULL e TRUNCATE, verificar atomicidade e repetir manutenção legítima após encerrar. |
| LEG09–10 | Salvar com 1.4.7 e COM-13 antes e depois da perda de participação. Reabrir e conferir os dois itens, `attachedWeaponId`, `installedScopeId` e a associação da ficha. |
| Regressões e concorrência | COM-05/08, COM-09/12, Xerife 6B/nova sessão, M4/M5, replay, administração e exclusões fora de combate. Disputar início/adição com transição, exclusão e escrita do token. Validar erro/retry, custo, ACL efetiva, instalação e rollback M6. |

## Git, ambientes e checkpoint

Branch `feature/com13-progressive-aim`, base verificada `69d3a01` (11.3F), precedida por `81b4218`, `b5b1464`, `7c10cd2` e `7fc6c0c`. Índice inicial vazio. Alteração preexistente em `src-tauri/Cargo.toml` e 33 arquivos não rastreados alheios preservados. `main` e `origin/main` local em `7b9ab35`, tag pública `v1.4.7` em `d038aec`. O commit local `8540bde` contém exclusivamente M6 e rollback. O commit documental deste relatório tem o assunto `docs(com13): record 11.3G static audit and deferred validation`. O fechamento prevê índice vazio e os mesmos itens preexistentes no diretório de trabalho.

Produção e Homologação permaneceram sem conexão. M5, M6 e rollback não foram aplicados. Nenhum PostgreSQL, Docker, Tauri, suíte, build ou instalador foi executado. O próximo checkpoint depende de autorização para executar a matriz em PostgreSQL 17 isolado com dados descartáveis.
