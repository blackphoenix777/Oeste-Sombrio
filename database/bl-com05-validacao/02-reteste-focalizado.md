# BL-COM-05 — Reteste focalizado de 11/12/2026

**BL-COM-05 VALIDADO PARCIALMENTE.** A instalação limpa, a entrega transacional de relíquias a fichas e a recuperação automática de duas sessões nativas produziram evidência nesta execução. Permanecem limites na atribuição da falha histórica, na matriz de navegação com resposta privada em trânsito e na comparação histórica de desempenho.

| Decisão | Parecer | Fundamento |
|---|---|---|
| Desenvolvimento da COM-24 | **NO-GO** | Ainda falta fechar o roteiro nativo de troca de contexto durante uma leitura privada. |
| Preparação de futura publicação | **NO-GO técnico** | O aceite de segurança ponta a ponta continua parcial. A distribuição permanece bloqueada. |

## Identificação e instalação

Worktree `.worktrees/com15`, branch `feature/com15-com17-attack-preparation`, base `668235697f21dff30572e97cf9dbe2d5ad5fc4e5`. A candidata inclui alterações locais. O manifesto identifica os arquivos entregues. O relatório 01 e seu conjunto de evidências constituem o registro da primeira validação. [Manifesto da candidata](../com21-operacoes-transacionais/manifesto-sha256.tsv) · [Validação anterior](01-validacao-integrada.md)

O laboratório usou PostgreSQL 17.12, WAL lógico, redes internas e dois conjuntos de recursos etiquetados. O segundo conjunto recebeu a instalação final desde um banco vazio. A primeira sondagem encontrou o servidor durante a criação do banco. A instalação seguinte aplicou as 28 migrações sobre o bootstrap de compatibilidade Supabase e as sete propostas, em ordem, verificando os hashes. A proposta 7 terminou com código zero. As fixtures subsequentes usaram o catálogo instalado. [Prontidão inicial](evidencias-reteste-b5f1a92c/final-base.log) · [Base e contagem](evidencias-reteste-b5f1a92c/final-base-2.log) · [Sete propostas](evidencias-reteste-b5f1a92c/final-propostas.log) · [Catálogo, owners e permissões](evidencias-reteste-b5f1a92c/catalogo-final.json)

O Cargo compilou as fontes Rust da candidata com lockfile, dependências em cache, perfil de desenvolvimento, identificador próprio e frontend servido em loopback. O ensaio nativo usou esse executável e perfis WebView2 distintos. Rust e Cargo 1.95.0. SHA-256 do executável de teste `e809d111b87c3c764e3ff3971166d25e4bb1d625166c50a242db3d1b1136f467`. O inventário do build registra os arquivos do frontend e a configuração isolada. Os testes e relatórios receberam atualizações posteriores à compilação. [Entradas do build](evidencias-reteste-b5f1a92c/build-inputs.json) · [Compilação](evidencias-reteste-b5f1a92c/build.log) · [Executável](evidencias-reteste-b5f1a92c/build-exe.json)

## Realtime e privacidade

| Camada | Resultado observado |
|---|---|
| PostgreSQL | Commit confirmado por releitura, revisão crescente, publicação das tabelas de sinais e slots ativos de pgoutput e wal2json. |
| Serviço | Tenant realtime-dev, autenticação com papel authenticated, inscrição no canal e confirmação separada de Postgres Changes. |
| Transporte independente | Com os quatro filtros da candidata, a revisão 2 do banco final chegou ao Xerife e ao jogador. O participante externo recebeu zero sinais na janela observada. A releitura pelo jogador confirmou a versão. |
| SDK e proxy nativo | As duas primeiras aberturas WebSocket receberam 503 controlado. Com o proxy encaminhando o upgrade pela API HTTP de Node, houve resposta 101, quadros nas duas direções e reinscrição automática nas mesmas janelas. |
| Tauri/WebView2 | No banco final, as duas janelas confirmaram Postgres Changes. O commit de 10:09:50.583 UTC produziu a revisão 3. Os sinais chegaram às 10:09:51.216 e 10:09:51.217. As interfaces convergiram no Turn Tracker às 10:09:51.450 e 10:09:51.508. |

Na primeira tentativa independente, o commit precedeu a confirmação de Postgres Changes do Xerife. O jogador recebeu a revisão e o Xerife perdeu esse evento. A barreira explícita corrigiu o ensaio. Na tentativa nativa com o encaminhamento TCP anterior, o cliente chegou a tentar nova inscrição e obteve timeout. A mudança focalizada no proxy do laboratório produziu o ciclo completo em duas execuções. A primeira validação não registrou informação suficiente para atribuir todos os seus timeouts a uma causa única. [Evento anterior à prontidão](evidencias-reteste-b5f1a92c/transport-inicial.log) · [Camadas do serviço](evidencias-reteste-b5f1a92c/rt-final.json) · [Transporte final](evidencias-reteste-b5f1a92c/transport-final.log) · [Timeout nativo reproduzido](evidencias-reteste-b5f1a92c/nativo-2.log) · [Quadros do proxy](evidencias-reteste-b5f1a92c/nativo-3.log) · [Aceite nas janelas](evidencias-reteste-b5f1a92c/nativo-final.log)

O painel privado respondeu ao titular antes da revogação. Após a remoção do jogador, o canal que continuou aberto deixou de receber a operação seguinte. O novo Xerife recebeu o sinal. Renovação de sessão e logout também foram exercitados. A mudança direta de titular da ficha protegida recebeu 42501. Na troca de Xerife, seis leituras antes autorizadas passaram a 403/42501 e devolveram zero campos privados, cobrindo 6B Secreto, habilidade, saldo e inventário, recibo, resultado e justificativa. A justificativa foi conferida pela RPC específica de histórico de intervenções. A prova de revogação para justificativas usou um motivo sintético distinguível no conteúdo retornado antes da perda de autoridade. As cinco tabelas privadas examinadas têm RLS, sem publicação ou acesso direto pelo papel authenticated. [Revogação com canal aberto](evidencias-reteste-b5f1a92c/revogacao-3.log) · [Respostas transmitidas](evidencias-reteste-b5f1a92c/projecoes-5.log) · [Catálogo efetivo](evidencias-reteste-b5f1a92c/catalogo-final.json)

O teste simulado de COM-22 comprovou descarte da leitura que voltou após troca de conta/mesa, invalidação da cena privada e agrupamento de sinais durante uma leitura. A confirmação real de inscrição separa a abertura WebSocket da entrega após o commit. As referências consultadas incluem o protocolo oficial, a autorização de Postgres Changes e o changelog vigente. [Simulação de cliente](evidencias-reteste-b5f1a92c/recuperacao.log) · [Protocolo](https://supabase.com/docs/guides/realtime/protocol) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [Changelog](https://supabase.com/changelog)

## Relíquias e combate

A concessão direta exige arma reconhecida da ficha, Xerife atual, titular vinculado, versão e UUID. A transferência remove o item da instância, grava a mesma identidade no inventário da ficha e conserva exemplar, munição e prazos na transação. O vínculo sobrenatural fica privado. O painel do Xerife oferece a ficha como destino. O titular consulta apenas as propriedades das suas armas. A preparação e os caminhos de disparo individual e de resolução COM-18 usam a procedência do equipamento. O saldo de ações e o investimento de 6B seguem seus contratos existentes.

| Caso | Evidência desta execução |
|---|---|
| Concessão a ficha, transferência e replay | O jogador recebeu o exemplar legítimo. A repetição da operação conservou uma única arma. A falha controlada na atualização da ficha reverteu a remoção e a procedência. |
| Exclusividade e origem | Dois exemplares distintos de Morgan puderam ser confirmados. O terceiro recebeu 23505. Compra, loot, pedido de saque e parametrização de fabricação comum foram recusados para os modelos das relíquias. O nome sem vínculo privado consumiu munição comum. |
| Ataques de jogador | O disparo e seu replay produziram um recibo e uma versão de 6B. Brasa conservou munição zero. Silas debitou a munição e criou um vencimento. |
| Recuperação de Silas | Um intervalo sintético de 18 s conservou o mesmo vencimento na mudança de portador. Conexões psql independentes viram zero antes e um depois do vencimento. O PostgreSQL indicou 14.681 ms restantes após a transferência. A sonda aguardou esse saldo mais 100 ms e abriu uma nova conexão. |
| Criaturas | Nas janelas nativas, o Xerife distinguiu duas representações da mesma instância em mapas diferentes e um clone com UUID próprio. A Onda debitou duas ações uma vez. Uma resistência ficou pendente depois da adjudicação da outra. O jogador recebeu recusa na leitura do painel reservado. |

[Relíquias e vias comuns](evidencias-reteste-b5f1a92c/reliquias-3.log) · [Ataques pelo jogador](evidencias-reteste-b5f1a92c/disparos-2.log) · [Exemplares, portador e espera](evidencias-reteste-b5f1a92c/disputa-reliquias-2.log) · [Gosma e mapas nas janelas](evidencias-reteste-b5f1a92c/bestiario-nativo-1.log)

## Concorrência e reconciliação

| Disputa | Resultado |
|---|---|
| Ataque contra recarga | O ataque venceu. A munição passou de 7 para 6, com um recibo. A recarga recebeu PT409. |
| Compra contra fabricação | A fixture exigiu um vencedor e conciliou o processo pela revisão financeira. O mesmo executor conferiu a conclusão única da fabricação e o custo da habilidade de criatura. |
| Ferimento contra intervenção | Cancelamento e correção foram disputados em pares separados. Em cada par houve um efeito confirmado e um PT409. |
| Concessão e transferência | A reserva dos dois exemplares aceitou replay do UUID após contenção. Duas transferências da mesma Baioneta tiveram um vencedor, uma recusa 55P03 e um recibo. |
| Suspensão ou revogação durante pedido | Enquanto a mesa estava bloqueada, a concessão recebeu 55P03. Após o commit da mudança, novas tentativas receberam PT409 na mesa suspensa e 42501 para o ex-Xerife. O contador de exemplares e o de recibos continuaram em zero. |
| Transferência contra salvamento obsoleto | Uma segunda conexão aguardou o lock da ficha durante a transferência. Após o commit, o save recebeu PT409. A cena passou da versão 1 para 2 e a ficha ficou com uma única cópia. [Disputa e correlação](evidencias-reteste-b5f1a92c/disputa-reliquias-save.log) |
| HTTP 409 e resposta perdida | O cliente conserva o UUID quando só conhece o status HTTP. O recibo positivo resolve a incerteza sem nova cobrança. O teste separou essa condição da recusa com SQLSTATE terminal. A suíte de recuperação exerceu segunda perda e entrega tardia. |

[Ataque e recarga](evidencias-reteste-b5f1a92c/ataque-recarga.log) · [Disputas COM-21](evidencias-reteste-b5f1a92c/com21-1.log) · [Ferimento e intervenção](evidencias-reteste-b5f1a92c/ferimento-intervencao.log) · [Autoridade durante o pedido](evidencias-reteste-b5f1a92c/disputa-autoridade.log) · [37 verificações XER06](evidencias-reteste-b5f1a92c/xer06-4.log) · [Recuperação do cliente](evidencias-reteste-b5f1a92c/recuperacao.log)

## Compatibilidade e desempenho

A tag local v1.4.8 identifica o commit `cc11a182e1e154d9a8141c094dae6c1abf3593b4`. Os controladores de salvamento das duas edições usaram o PostgREST do laboratório, com salvamentos comuns em mesa nunca aderente e em adesão, drenagem, suspensão e reativação. A alteração de saldo sem recibo foi recusada nos modos protegidos, seguida de releitura. A candidata sinalizou erro. A ficha avulsa passou pela Data API. Duas janelas do executável de teste serviram as fontes históricas e atuais e confirmaram salvamento comum, proteção de saldo e releitura. O binário público oficial teve apenas versão e hash conferidos. [Proveniência das fontes](evidencias-reteste-b5f1a92c/fontes-compatibilidade.json) · [Matriz de salvamento](evidencias-reteste-b5f1a92c/compat-1.log) · [Janelas de versões diferentes](evidencias-reteste-b5f1a92c/compat-nativa-2.log)

Foram concluídos 72 EXPLAIN ANALYZE com buffers. Os volumes foram 220, 1.000, 10.000 e 50.000, com três passagens por consulta e ANALYZE das tabelas. Na maior carga, a primeira página de 25 resultados da assinatura de quatro argumentos levou **902,504 / 777,746 / 575,996 ms**. Cada passagem fez 297.602 acessos a blocos já em shared buffers e zero leituras de blocos do plano principal. O histórico individual levou **13,87 / 20,65 / 14,07 ms**. O valor histórico de 6.825,512 ms não se repetiu. Os UUIDs e o estado anterior da máquina histórica não puderam ser reconstituídos integralmente. A evidência não isola a causa daquele pico. A consulta e seus filtros de autorização foram preservados. [Planos e buffers](evidencias-reteste-b5f1a92c/planos-buffers.json) · [Comparação com o BL-COM-04](evidencias-reteste-b5f1a92c/comparacao-volume.json)

## Falhas e pendências

As sondagens de prontidão falharam antes da conclusão do bootstrap. O teste transacional de COM-20 é silencioso quando passa. Seu código de saída foi complementado pelas disputas com UUID e SQLSTATE. A primeira fixture de arma tentou introduzir um item sem procedência e recebeu PT409. Ela passou a preparar o vínculo legítimo antes do teste. A primeira expectativa do cliente confundiu conciliação com uma nova operação bem-sucedida. A expectativa corrigida exige replay sem nova cobrança. Uma execução do Chrome falhou no canal de controle. O teste de compatibilidade nativo perdeu uma conexão no proxy, e a repetição completou os dois perfis. As primeiras sondas de justificativa, a tentativa durante indisponibilidade do Auth e as falhas de preparação foram preservadas. Reexecuções de um mesmo executor contam como tentativas. [Negativa de procedência](evidencias-reteste-b5f1a92c/reliquias-1.log) · [Fixture de ataque](evidencias-reteste-b5f1a92c/disparos-1.log) · [Primeira expectativa do replay](evidencias-reteste-b5f1a92c/xer06-2.log) · [Controle do navegador](evidencias-reteste-b5f1a92c/xer06-3.log) · [Primeira compatibilidade nativa](evidencias-reteste-b5f1a92c/compat-nativa.log)

| Critério ainda parcial | Alcance comprovado e lacuna |
|---|---|
| Resposta privada em trânsito | Há revogação real com canal aberto e descarte simulado de resposta antiga. Falta uma captura nativa da resposta retida durante a troca de conta, mesa e mapa para a mesma operação. |
| Mudança de titular | A escrita direta foi recusada. A substituição legítima de titular em fluxo de produto ficou sem demonstração. |
| Capacidade e navegação | As duas representações em mapas distintos e o saldo do clone foram conferidos. A navegação interativa de ida e volta, acompanhada de ferimento independente nas mesmas janelas, ficou sem prova conjunta. |
| Desempenho | Mediram-se as consultas no banco. Faltam uma comparação A/B com o estado histórico integralmente idêntico e uma medição nativa de pico de requisições de polling sob carga. |
| Recuperação e compatibilidade | O prazo sobreviveu à troca de conexão PostgreSQL e ao disparo de jogador. O logout e login no WebView2 durante esse mesmo prazo ficaram sem prova. A ficha avulsa foi exercitada na API. |


O índice registra separadamente os comandos, seus códigos de saída e as verificações de cada modo. [Execuções](evidencias-reteste-b5f1a92c/execucoes.tsv) · [Roteiros das sondas](evidencias-reteste-b5f1a92c/roteiros/)

## Encerramento do laboratório

Os 2 contêineres externos, as 4 redes e os 45 volumes do inventário inicial conservaram suas identidades. A limpeza removeu os dois conjuntos etiquetados. Foram removidos 17 diretórios de perfil dentro do laboratório, o perfil temporário correlacionado à primeira tentativa e as pastas locais do identificador exclusivo de teste. A verificação final encontrou zero processos associados aos perfis e ao executável de teste. O inventário de processos gerais registra também as mudanças independentes ocorridas na máquina. [Docker antes](evidencias-reteste-b5f1a92c/docker-inicial.json) · [Docker depois](evidencias-reteste-b5f1a92c/docker-final.json) · [Perfis e processos](evidencias-reteste-b5f1a92c/residuos-finais.json) · [Diferença dos processos](evidencias-reteste-b5f1a92c/diferenca-processos.csv)

A instalação pública continuou na versão 1.4.8 com SHA-256 `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`. As 28 migrações conferem com a base histórica, as sete propostas conferem com os bytes instalados e os 88 hashes da primeira validação continuam válidos. O manifesto da candidata incorpora o relatório 02 e o manifesto separado das novas evidências. [Verificação da instalação pública](evidencias-reteste-b5f1a92c/instalacao-publica.json) · [Integridade](evidencias-reteste-b5f1a92c/integridade-final.json) · [Manifesto das novas evidências](evidencias-reteste-b5f1a92c/manifesto-sha256.tsv)
