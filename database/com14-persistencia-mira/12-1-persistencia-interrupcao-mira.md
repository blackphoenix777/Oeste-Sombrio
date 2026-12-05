# COM-14 · Pacote 12.1 · Persistência e interrupção da mira

**27/11/2026.** A COM-14 foi implementada na branch `feature/com13-progressive-aim`. PostgreSQL 17 isolado validou a persistência, os gatilhos, a concorrência e a reversão. A homologação integrada passou no projeto `igyupxczhczidfgtjiws`, PostgreSQL 17.12. Produção permanece bloqueada até autorização expressa. O cliente público continua na versão 1.4.7.

## Arquitetura e contratos

| Classificação | Resultado |
|---|---|
| COM-14 — Implementação | Concluída |
| COM-14 — Validação local | Aprovada |
| COM-13 + COM-14 — Homologação integrada | Aprovada |

O último reteste em Chrome passou em **66 verificações**, incluindo o cancelamento por falta de linha de visão com munição, mira e ações preservadas. No shell Tauri, a rodada de regressão teve **63 verificações**. O caso adicional de linha de visão foi exercitado em Chrome.

A fonte de verdade é `mesas.combate_ativo.ordem[].action_state.aimState`. Cada nova mira recebe uma geração UUID no servidor. A RPC de avanço transporta apenas a mira ativa do mesmo combate, mesa e token para o estado de ações recém-criado. Ela conserva arma, luneta, investimento e dado. A nova rodada recalcula o orçamento e inicia os contadores e reservas usuais. Uma mira consumida, interrompida ou pertencente a outro combate não é transportada.

O núcleo privado `com14.interromper` recebe mesa, combate, token, geração, arma, UUID da operação, versão, motivo e origem. Bloqueia a linha da mesa, valida as identidades e altera estado e recibo na mesma transação. A ação gasta permanece no orçamento. O replay do mesmo pedido é idempotente. Mudanças nos parâmetros, no ator ou na versão produzem conflito. A tabela privada guarda quem atuou e por quê. O jogador afetado recebe o motivo pelo snapshot já filtrado. O banco protege o UPDATE direto do estado de combate pelo cliente. A ordem de locks conserva a linha da mesa como ponto de serialização. Os caminhos iniciados por token ou ficha usam NOWAIT e PT409 em caso de contenção.

A RPC pública `interromper_mira_xerife` confere o Xerife da mesa inclusive no replay. Fixa a origem no servidor e aceita nove motivos enumerados. Na barra do Xerife, **Interromper mira** pede confirmação com combatente, arma, dado e motivo. O jogador vê a interrupção ao receber o snapshot. A troca de alvo continua opcional. Para o disparo com mira ativa, a interface pede confirmação de linha de visão antes de consumir os recursos. A mesa julga a visibilidade do terreno.

A futura COM-18 poderá chamar o núcleo privado na própria transação que confirmar o ataque. O teste chamou o núcleo, desfez a transação e confirmou que a mira continuava ativa. Uma transação confirmada interrompeu a mira. Nenhum cliente recebeu permissão de chamar esse núcleo. A decisão de que um ataque realmente ocorreu cabe ao Xerife nesta versão.

## Matriz individual

| Evento | Caminho e resultado verificado |
|---|---|
| Passagem de turno | PostgreSQL local preservou a geração e o investimento. |
| Virada de rodada | Local e Homologação preservaram a mira e renovaram o orçamento. Reservas e saldo anterior ficaram na rodada de origem. |
| Progressão normal | Acúmulo local em três rodadas até 1d12. Em Homologação, d4, d6, d8, d10 e d12 em rodadas sucessivas. |
| Luneta aprimorada | Acoplamento por RPC e escala d6, d8, d10, d12 entre rodadas, local e gerenciada. |
| Teto, identidade e isolamento | Investimento acima do teto recusado localmente. Outro token e novo combate não herdaram a mira. |
| Ataque válido contra quem mira, inclusive erro | Manual pelo Xerife, com motivo ataque sofrido. Validado localmente e pelo Tauri autenticado. |
| Movimento voluntário | Mudança efetiva das coordenadas interrompe na transação do token. Movimento recusado ou atualização sem deslocamento preservou a mira. |
| Deslocamento forçado | O mesmo trigger atende deslocamento real efetuado pelo Xerife. Movimento físico fica registrado como movimento. O Xerife pode identificar deslocamento forçado na intervenção manual. |
| Recarga | A confirmação de uma reserva de recarga interrompe no servidor. Recarga controlada somente na ficha local usa o motivo manual. Alteração no contador de munição isoladamente não identifica uma recarga. |
| Ataque com outra arma | Caminho manual de ação incompatível. O servidor continua exigindo o weaponId original para consumir o bônus. |
| Ataque de oportunidade corpo a corpo | Execução confirmada na RPC de reação interrompeu a mira. O controlador de ações também trata o compromisso dessa ação. |
| Tônico | Caminho manual de ação incompatível testado individualmente. |
| Elixir | Caminho manual de ação incompatível testado individualmente. O registro genérico de uso de item não determina seu tipo. |
| Inconsciência | Inclusão da condição na ficha interrompeu a mira. Condições sem ficha autoritativa usam a opção do Xerife. |
| Paralisia | Inclusão da condição na ficha interrompeu a mira. |
| Troca de arma | Desequipar a arma vinculada na ficha interrompeu. Troca entre armas já equipadas sem evento persistido usa a intervenção manual. |
| Encerramento | A RPC legítima encerrou o estado. Nova instância de combate começou sem a mira anterior. |
| Interrupção narrativa | Xerife autorizado interrompeu sem devolução de ações. Perda de concentração também foi exercitada. |
| Ataque declarado e cancelado | Reserva cancelada preservou a geração. |
| Movimento inimigo | Mover outro token preservou a mira do atirador. |
| Recebimento de oportunidade | Abertura preservou a mira. |
| Recusa de reação | Fechamento da oportunidade sem execução preservou a mira. |
| Dano por veneno | Gravação da condição e dano sintético preservou a geração. |
| Dano por sangramento | Gravação da condição e dano sintético preservou a geração. |
| Desconexão e reconexão | Releitura em nova sessão recuperou a mira válida. Em Homologação, nova conexão recebeu sinal Realtime e releu o estado sem restaurar mira interrompida. |
| Seleção de alvo | Primeiro investimento sem alvo e investimento posterior com alvo conservaram a geração. |
| Autorização e metadados | Jogador, terceiro e ex-participante não puderam interromper arbitrariamente. Outro combate e geração obsoleta foram rejeitados. Apresentar origem privilegiada não dá acesso ao núcleo privado. Data API recusou o schema privado com PGRST106. |

### Concorrência

| Disputa | PostgreSQL 17 local | Homologação |
|---|---|---|
| Interrupção × consumo | Duas ordens, bônus consumido ou interrompido uma vez | Duas ordens aprovadas |
| Interrupção × investimento | Duas ordens, nova geração distinta quando cabível | Duas ordens aprovadas |
| Investimento × avanço de rodada | Duas ordens, geração preservada | Duas ordens aprovadas |
| Interrupção duplicada | Um efeito sobre a versão | Duas ordens aprovadas |
| Evento atrasado × nova mira | Geração nova protegida após consumo da antiga | Duas ordens aprovadas |
| Evento atrasado × encerramento | Evento antigo não recriou estado | Duas ordens aprovadas |

O teste local manteve uma transação aberta e observou a espera da segunda sessão no catálogo ou sua resposta imediata com a primeira ainda aberta. Em Homologação, o teste enviou pares de requisições em paralelo com ordem de envio invertida e conferiu o estado final. A ordem física dos locks remotos não foi instrumentada. Uma fixture inicialmente não tinha ação disponível para o novo investimento. O reteste verificou o orçamento depois da virada antes de liberar as duas requisições.

## Clientes, segurança e regressões

- **Web e desktop.** Chrome e Tauri/WebView2 isolados passaram em 63 verificações com dados simulados, incluindo cancelamento da confirmação e tratamento visual de conflito. Na aplicação desktop conectada à Homologação, o Xerife entrou pelo formulário real, viu a mira 1d6, recebeu o conflito real no tracker, confirmou a interrupção e releu o estado interrompido. O perfil temporário que ficou aberto pelo WebView2 foi encerrado e removido separadamente. A instalação pública não participou.
- **Transporte de conflito.** Dois HTTP 504 de `gerenciar_combate` aparecem nos logs históricos do gateway. A RPC SQL usa 40001 tanto como código reconhecido pelo ecossistema para serialização quanto para sua recusa deliberada de versão. O histórico do Xerife 6B já documentava a interação com retries. Os logs agregados não estabelecem toda a cadeia causal de cada timeout. O novo adaptador SECURITY INVOKER delega ao controlador e traduz apenas as duas mensagens deliberadas em HTTP 409 com `code=40001`. O teste local preservou o SQLSTATE original da RPC legada. O Tauri apresentou o código real e, na janela consultada, o gateway registrou 62 respostas 200 e sete 409 do novo adaptador. [Erros personalizados do PostgREST](https://docs.postgrest.org/en/stable/references/errors.html)
- **Segurança.** Novas contas sintéticas entraram pelo Auth normal. Chave administrativa foi usada no provisionamento e limpeza de contas. Os testes funcionais usaram JWTs de jogadores ou Xerife. O projeto confirmou três triggers COM-14 habilitados na instalação, schema privado inacessível ao cliente, ausência de publicação Realtime das tabelas privadas e execução anônima negada nas duas RPCs novas. O advisor passou de 5 para 6 informes de tabela com RLS sem política e de 21 para 22 avisos de RPC definidora executável por autenticados. As adições correspondem à tabela privada de recibos e à RPC exclusiva do Xerife. Os quatro avisos de funções executáveis por anônimos e o aviso prévio de proteção de senha permaneceram.
- **COM-13.** A regressão dirigida conferiu salvamento com a lista fixa legada, par 1:1, histórico preservado, leitura de Xerife 6B, reações e proteção M6 da ficha pessoal após perda de participação. A matriz completa anterior continua em seu [relatório de Homologação](../com13-mira-progressiva/13-homologacao-controlada-com13.md). Os testes desta rodada cobrem os caminhos afetados.

## Migrações, recuperação e reprodução

| Arquivo | Versão gerenciada | SHA-256 |
|---|---|---|
| [Persistência e interrupção](../../supabase/migrations/20261127120000_com14_persistencia_interrupcao_mira.sql) | 20261127172811 | `2101f92952c48ea5a6ccc1907b62f73df6418241f6994209a85c9659ceba95d7` |
| [Adaptador de conflito](../../supabase/migrations/20261127180000_com14_conflito_versao_cliente.sql) | 20261127173607 | `b219b6930983f27c383cb012fa6dced112987e2af8912e1328ba37ca9d18e5bf` |
| [Rollback do adaptador](rollback-conflito-cliente.sql) | Local | `dff5559e8442fa0c9b894ac8faa25cfa24b4517b00baeb63c6c77c8282056dbd` |
| [Rollback da persistência](rollback-12-1.sql) | Local | `0f0d0bfe94bc9fede4c6bebb73d327d93fec9b598eaf4fe23ad6bd5ea3e6319c` |

No PostgreSQL 17 descartável, rollback e reaplicação passaram. Os quatro corpos SQL preexistentes voltaram exatamente ao conteúdo de origem. O rollback preservou os recibos no schema privado de recuperação e a reaplicação os recuperou. Para retorno coordenado, retirar primeiro o cliente que depende do adaptador, usar o rollback do adaptador, encerrar combates e usar o rollback da persistência. Os rollbacks ficaram restritos ao ambiente local.

Em Homologação, M1–M6 estavam instaladas, as quatro RPCs existiam e havia zero combates ativos antes da primeira migração. PITR estava desabilitado e a API não listou backup gerenciado. As capturas consistentes e cifradas com DPAPI abrangem as quatro tabelas operacionais, funções, donos, ACLs e triggers atingidos. Hashes do conteúdo decifrado coincidiram com os calculados no servidor. A primeira captura foi reconferida imediatamente antes da migração. Local das cópias: `%LOCALAPPDATA%/OesteSombrio/backups/com14-121-pre-migracao/`. SHA-256 dos conteúdos: `47ffc386b4310abcdfb41441e3527ab46995438d13a6a1c6453c23791475fd17` e `5e4bebd9383d6e2a5e329e9434d1e3d552e6185020154b7f52526f3bc0008d66`. O escopo é recuperação dos objetos e dados afetados. Não foi ensaiada restauração integral do projeto.

A limpeza foi verificada ao final, inclusive após as tentativas de provisionamento e reconexão: zero contas marcadas da rodada, zero combates ativos e zero recibos de QA. A comparação integral com a primeira captura confirmou igualdade de **2 mesas, 4 fichas, 9 tokens e 4 participações**.

**Arquivos e reprodução.** A implementação usa os fontes canônicos carregados por Tauri em `dist/js/rules/aimRules.js`, `dist/js/turnTracker.js` e `dist/js/inventoryUI.js`. Os testes são `tests/com14-pg17.cjs`, `tests/com14-homolog.cjs`, `tests/com14-tauri-homolog.cjs` e `tests/com13-progressive-aim-ui.cjs`. O bootstrap existente foi exportado em `tests/com13-pg17-validation.cjs`. Localmente, usar `node tests/com14-pg17.cjs` e `node tests/com13-progressive-aim-ui.cjs --tauri`. O roteiro gerenciado exige explicitamente o projeto de Homologação e chaves temporárias via ambiente. O modo `--desktop` testa o cliente autenticado. O modo `--disputas` repete somente a parte de concorrência e suas pré-condições.

**Git e limites.** Branch `feature/com13-progressive-aim`, base `f11504c`, main `7b9ab35`, tag `v1.4.7` em `d038aec`. M1–M6 e os rollbacks históricos foram preservados. A alteração anterior de `src-tauri/Cargo.toml` e os arquivos particulares do diretório de trabalho não integram o pacote. Produção não foi acessada. Não houve push, merge, release nem implantação da COM-18.
