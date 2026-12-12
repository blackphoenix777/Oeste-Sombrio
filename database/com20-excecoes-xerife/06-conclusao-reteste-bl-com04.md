# Reteste integrado do BL-COM-04 — 07/12/2026

**BL-COM-04 VALIDADO PARCIALMENTE.** As nove etapas do procedimento foram percorridas. As nove regressões obrigatórias passaram. O reteste comprovou entrega real de sinais aos dois participantes, recuperação das operações por UUID, proteção da justificativa privada nas interfaces de armazenamento inspecionadas e uma única cobrança da reação antecipada. A fila atingiu a referência de um segundo com 50 mil resoluções. O cliente histórico 1.4.8 ainda anuncia salvamento após uma escrita recusada. A autorização desta operação termina com o encerramento do laboratório.

Este relatório registra a execução identificada por `bl03-778e23f1`. O ensaio anterior e suas falhas permanecem registrados separadamente. [Procedimento](04-validacao-integrada-bl-com04.md) · [Primeiro ensaio](05-validacao-integrada-bl-com04.md) · [Índice SHA-256 das evidências deste reteste](evidencias-reteste-778e23f1/SHA256SUMS.txt)

## Pareceres independentes

| Área | Resultado | Fundamento e limite |
|---|---|---|
| COM-18 e COM-18A | APROVADO no laboratório | Resolução originada na barra, persistida e identificada por UUID. Regressões de custo, mira, munição, esforço, críticos e concorrência aprovadas. |
| COM-19 | APROVADO no laboratório | O defensor escolheu uma posição intacta. Uma correção tornou a escolha antiga obsoleta. Uma nova escolha foi aceita. |
| COM-20 | APROVADO no laboratório | Corrigir, cancelar, anotar e consultar histórico respeitaram autoridade, revisão e sigilo. O ferimento já confirmado resistiu a cancelamento posterior. |
| Privacidade | APROVADO nos mecanismos inspecionados | Troca de conta, logout, transferência e reinício no mesmo perfil mantiveram o texto privado fora do armazenamento acessível. O antigo Xerife perdeu a leitura administrativa. |
| Realtime | APROVADO para entrega e isolamento; cobertura nativa parcial | Commit real, evento recebido e releitura autorizada correlacionados. A recuperação automática desde a recusa inicial nas mesmas duas janelas ficou NÃO EXECUTADA. |
| Desempenho | APROVADO no cenário medido | Todas as oito medições de páginas com 50 mil resoluções ficaram entre 577,06 e 714,29 ms após a correção. |
| Integridade transacional | APROVADO nas disputas e falhas injetadas | Um vencedor por revisão ou intenção. Repetição e reconciliação preservaram resultado, ferimento e lançamento individual do débito. |
| Compatibilidade com 1.4.8 | REPROVADO para o feedback de salvamento; proteção do banco APROVADA | Duas recusas 409 produziram indicação de sucesso na interface histórica. A candidata mostrou a falha. |
| Início da COM-21 | BLOQUEADO nesta execução | O reteste termina aqui. Cabe ao proprietário decidir o avanço considerando a coexistência e a cobertura nativa remanescente. |
| Publicação | BLOQUEADO | Versão 1.4.8 e bloqueio de publicação preservados. A validação descartável não habilita mesas reais. |

## Ambiente, base e contratos

Worktree `.worktrees/com15`, branch `feature/com15-com17-attack-preparation`, HEAD `6682356`. PostgreSQL 17.12 no banco `com16_teste`, contêiner `b823a0a3c76f2f183d7f6416c6d4bf9373ca7cc09d028a4aeaeb6f3a1bf858db`, etiqueta `os.qa.bl03=bl03-778e23f1`. Auth, Data API e Realtime atenderam exclusivamente ao laboratório local. As duas janelas Tauri/WebView2 usaram contas sintéticas, perfis descartáveis e frontend servido em loopback. O código histórico também rodou nesse ambiente.

A primeira preparação encontrou a inicialização do PostgreSQL ainda em andamento. A preparação bem-sucedida identificou base, versão e 28 migrações históricas. As adesões começaram em zero. As regressões COM-18 e COM-19 foram executadas antes da instalação COM-20. As propostas permaneceram fora da sequência oficial. [Identidade do contêiner](evidencias-reteste-778e23f1/container.json) · [Base confirmada](evidencias-reteste-778e23f1/base-confirmada.log) · [Instalação](evidencias-reteste-778e23f1/install.log)

| Contrato instalado, em ordem | SHA-256 |
|---|---|
| COM-16 · 6B individual | `3960ae10efe4a66ddd3bb901c425f7f51020141aa77118c70124a36ecd465820` |
| COM-17 · fadiga por instância | `84d6d7ff5ab3a1929911666a280e75057872053dc9a7c4ce63047a5da5c0a54e` |
| COM-18A · resolução | `e2e53417022318c4e45c907d5a5a1b5ae9f676c523742361cd4687aa50f18111` |
| COM-19 · confirmação | `98394f789890f8f21ad6cbadbca2a8fcfbaf283785e9c4650cd46f43ec14e7af` |
| COM-20 · intervenções, primeira instalação | `239abad69345cfcc8c029bbba0a4fd3589ded3adb7bb920b8b543cbc0d91f62f` |
| COM-20 · reação paga | `e0c73e61bcbf691cfa584192ed16c00af6d7a00202b188795ed641821dff0e1e` |
| COM-20 · intervenções após a correção da fila | `53bb64b5729fed2a0432ced22c48e153253f66235e0fe25bc68e0ba3b0092c33` |

## Código e PostgreSQL

| Grupo | Executado neste reteste | Resultado |
|---|---|---|
| Cliente | COM-18 resolução, COM-19 confirmação, COM-20 painel, COM-17 preparação, COM-13 mira, Turn Tracker, XER-06 instância | APROVADO · 7/7 |
| PostgreSQL | COM-16 integridade individual, COM-18 funcional e concorrente, COM-19 funcional e concorrente, COM-20 funcional e concorrente | APROVADO · 7/7 |
| Regressão após a correção da consulta | COM-20 PostgreSQL funcional e concorrente | APROVADO · 2/2 reexecuções |
| Ensaios complementares | 6 grupos de reconciliação, 10 de disputa e reação, 10 de casos de borda e 4 de segurança | APROVADO · 30/30 grupos finais |

Foram **14 combinações distintas de suíte e modo**, com 16 execuções concluídas. As nove obrigatórias estão incluídas nessas 14. Mira, Turn Tracker e XER-06 identificam individualmente 66, 28 e 35 verificações, respectivamente. As demais suítes registram sucesso por processo ou cenário. A contagem de 129 verificações nomeadas refere-se apenas àquelas três. Um coletor complementar leu a linha de preparação junto com a observação final de suspensão e cancelamento. Corrigida a leitura no instrumento, os dez casos foram repetidos. [Saídas de cliente](evidencias-reteste-778e23f1/cliente.log) · [Execuções PostgreSQL](evidencias-reteste-778e23f1/runs.jsonl) · [Identidade das suítes](evidencias-reteste-778e23f1/suites.sha256) · [Casos de borda](evidencias-reteste-778e23f1/edges06.json)

## Privacidade, reconciliação e segurança

**Privacidade — APROVADO.** Um pedido legado sintético de outra conta, gravado antes da inicialização dos módulos, foi reduzido ao marcador `1`. Uma intervenção realmente confirmada no servidor teve a resposta descartada. O texto privado ficou ausente dos marcadores pendentes, após transferência, logout e login de outra conta. O aviso público chegou ao defensor. O histórico administrativo recusou o antigo Xerife com `42501`. Após reiniciar no mesmo perfil, o exame de localStorage e sessionStorage, IndexedDB (zero bancos e objetos) e CacheStorage (zero caches) preservou esse resultado. O primeiro roteiro auxiliar de reinício excedeu o prazo depois da inspeção de armazenamento. A repetição completou a autenticação e a operação em duas janelas. A cobertura é dos mecanismos normais do aplicativo; recuperação forense de disco e logs externos ficam fora do alcance desta constatação. [Sessões nativas](evidencias-reteste-778e23f1/native06.log) · [Tentativa auxiliar](evidencias-reteste-778e23f1/restart06.log) · [Repetição concluída](evidencias-reteste-778e23f1/final-ui.log)

**Reconciliação — APROVADO.** Para intervenção e aprovação, o encerramento antes do envio devolveu ausência de efeito e impediu entrega tardia. Com pedido executado em transação ainda aberta, outra sessão observou conflito. Depois do commit com resposta perdida, duas reconciliações recuperaram o mesmo resultado. Mudança de autoridade e acesso alheio receberam recusa. O ledger acompanhou a operação individual. [Seis grupos e lançamento](evidencias-reteste-778e23f1/settle.json)

**Segurança — APROVADO no catálogo e identidades testados.** A inspeção cobriu 15 relações e 17 assinaturas, owners, RLS, grants efetivos, FKs, modo de segurança das funções e da view, `search_path`, adesões, recibos, pedidos encerrados e publicação. Foram verificadas as assinaturas de listagem atuais e históricas. As tabelas privadas ficaram fora da publicação. As operações administrativas recusaram anônimo, terceiro, usuário de outra mesa e antigo Xerife. Registros anteriores à adesão com recibo foram distinguidos dos ambíguos, incompatíveis e cancelados. A ausência de recibo exige conciliação e não gerou ferimento retroativo. [Catálogo e resultados](evidencias-reteste-778e23f1/security06.json)

## Concorrência, rollback, custos e críticos

**APROVADO.** Em sessões PostgreSQL independentes, confirmação contra cancelamento, confirmação contra correção e duas intervenções na mesma revisão produziram um vencedor e um `PT409`. O estado final continha uma só transição. A falha injetada durante a gravação do sinal reverteu a intervenção. As regressões de resolução verificaram recursos, rolagem e persistência, incluindo munição, mira e interrupção. As de confirmação verificaram ferimento convencional de um ponto e repetição. Os testes de críticos cobriram a explosão da perícia com margem de acerto de dez e a face inicial 1 com margem de falha de dez. A anotação preservou a classificação e o ferimento. As consequências narrativas adicionais e a política de compensação seguem dependentes do proprietário.

**Reação antecipada paga — APROVADO.** Duas aprovações simultâneas e a repetição após perda de resposta deixaram um lançamento confirmado de custo 1. O vínculo restringiu a resolução ao contexto e alvo autorizados. Outra mesa, alvo errado, rodada seguinte e combate encerrado receberam recusa. Uma falha de persistência após comprometer a intenção preservou sua disponibilidade para a tentativa válida. Dois UUIDs de resolução disputaram a mesma intenção. O vencedor recuperou o resultado por replay e o ledger manteve o mesmo débito. Os recibos históricos ambíguos permaneceram sem poder para autorizar nova resolução. [Disputas, estados e ledger](evidencias-reteste-778e23f1/extended.json) · [Aprovação simultânea e isolamento](evidencias-reteste-778e23f1/edges06.json)

## Realtime e interface nativa

A primeira tentativa reproduziu um canal `SUBSCRIBED` seguido de recusa explícita da assinatura de mudanças. O banco tinha WAL lógico, mas a migração interna do serviço Realtime encontrou ausência de `supabase_admin`. O PostgREST também mantinha cache anterior à instalação COM-20 e recusou a consulta preparatória. Essa tentativa recebeu zero eventos e não estabeleceu um commit de ataque. A correção **exclusiva do laboratório** criou o papel técnico sem login, recarregou o cache do PostgREST e reiniciou o serviço Realtime etiquetado. Na repetição, os slots `wal2json` e `pgoutput` estavam ativos, com oito registros de assinatura na fotografia coletada. As proteções das tabelas do jogo permaneceram ativas. [Diagnóstico inicial](evidencias-reteste-778e23f1/rt-first.json) · [Diagnóstico final](evidencias-reteste-778e23f1/rt-second.json) · [Recusa inicial](evidencias-reteste-778e23f1/events-first.log)

| Identidade | Controle real em mesa_tokens | Sinais reais de combate |
|---|---:|---:|
| Xerife | 1 | 3 |
| Jogador | 1 | 2 |
| Usuário externo | 0 | 0 |

O jogador saiu do canal durante a segunda intervenção, recuperou a revisão por releitura autorizada após a reconexão e recebeu o terceiro sinal pelo canal. As revisões das consequências foram 1, 2 e 3. Os sinais correspondentes foram 2, 3 e 4. Os horários UTC de inscrição, commit e recebimento identificam as **sete entregas reais**. Outro ensaio registrou nove callbacks do canal nas janelas nativas. Sinais duplicados e atrasados foram injetados no cliente para testar sua reação a eles e ficam fora da contagem de tráfego recebido. A recuperação automática de uma primeira inscrição recusada até a entrega nas mesmas duas janelas ficou **NÃO EXECUTADA** de ponta a ponta. [Eventos com horários e destinatários](evidencias-reteste-778e23f1/events-second.log) · [Callbacks nativos](evidencias-reteste-778e23f1/native06.log)

| Cenário nativo | Resultado observado |
|---|---|
| A · Ataque e confirmação | APROVADO. A barra originou a resolução `f10a5998-c63e-42ab-88c5-f38b1dd21786`, acerto de total 8 contra Defesa 1, com face de perícia 2. A confirmação do defensor ficou visível nas duas sessões autorizadas. |
| B · Correção | APROVADO. Com seleção aberta no registro correto, o Xerife corrigiu pelo painel. A revisão antiga recebeu 409. O defensor refez a escolha e confirmou. |
| C · Cancelamento | APROVADO com consequência sintética previamente preparada. A pendência saiu da fila e a escolha antiga foi recusada. |
| D · Ferimento confirmado | APROVADO. A tentativa de cancelar a confirmação recebeu 409. A anotação narrativa preservou o ferimento. |
| E · Projeções e instâncias | APROVADO. O defensor recebeu o aviso autorizado. Uma entidade de cena recebeu ferimento na posição 0 e uma instância de 6B próprio na posição 8, sem exposição da vitalidade privada à outra sessão. |

O primeiro roteiro de interface atribuiu ao clique um recibo crítico pré-carregado. Essa atribuição foi descartada. O UUID da linha A foi identificado no banco pelo pedido efetivamente persistido e acompanhado nas duas sessões subsequentes. Os recibos preparados serviram aos cenários de conflito e cancelamento. [Resultado original](evidencias-reteste-778e23f1/actual.json) · [Confirmação e anotação](evidencias-reteste-778e23f1/actual-ui.log) · [Correção com nova escolha](evidencias-reteste-778e23f1/final-ui.log) · [Instâncias](evidencias-reteste-778e23f1/instances.log)

## Desempenho e completude

No **primeiro ensaio**, o histórico paginado levou 58 ms e a fila ultrapassou 120 s a 50 mil resoluções. Neste **reteste**, antes do ajuste adicional, cinco das oito consultas de página a 50 mil superaram um segundo. O plano mostrou recomputação de identidade e ordenação de linhas largas para escolher um representante por vínculo.

A única alteração no produto durante este reteste foi em `public.listar_consequencias_ataque`, assinatura de quatro parâmetros. A função captura a identidade uma vez, agrupa por vínculo para escolher o representante e limita as colunas intermediárias da fila. A função revisada foi reinstalada somente no banco descartável. No plano interno da mesma carga, o tempo caiu de 1.261 para 703 ms e os blocos temporários escritos caíram de 5.270 para 1.795. As duas suítes PostgreSQL COM-20 passaram novamente. [Proposta SQL corrigida](02-proposta-intervencoes.sql) · [Plano anterior](evidencias-reteste-778e23f1/inner-before.json) · [Plano final](evidencias-reteste-778e23f1/inner-after.json)

Tempos finais em milissegundos no PostgreSQL, duas execuções por célula. Total autorizado e total pendente foram devolvidos e medidos dentro da consulta paginada.

| Resoluções acrescentadas | Primeira | Intermediária | Última | Vazia | Histórico | Por UUID |
|---:|---:|---:|---:|---:|---:|---:|
| 220 | 40,6 / 38,4 | 37,1 / 46,0 | 19,0 / 26,3 | 31,2 / 17,2 | 40,5 / 38,4 | 23,7 / 13,2 |
| 1.000 | 81,8 / 48,6 | 47,6 / 46,7 | 37,7 / 25,6 | 22,1 / 22,2 | 34,7 / 33,4 | 14,4 / 14,1 |
| 10.000 | 147,1 / 149,7 | 145,1 / 145,5 | 129,6 / 145,5 | 130,9 / 132,4 | 34,7 / 38,0 | 17,2 / 15,1 |
| 50.000 | 637,9 / 714,3 | 601,2 / 622,4 | 577,1 / 706,7 | 637,8 / 633,8 | 41,9 / 35,4 | 17,8 / 16,6 |

Cada volume incluiu uma pendência original adicional. Em fotografia `REPEATABLE READ`, a união de todas as páginas coincidiu, linha por linha, com a leitura integral autorizada. As contagens de linhas e de pendências foram 221, 1.001, 10.001 e 50.001. Percorreram-se 3, 11, 101 e 501 páginas de até 100 itens, total de **616 páginas**, sem omissões ou duplicações. O percurso integral do maior cenário, incluindo a comparação, levou 382,97 s. As medições de página acima têm carga e finalidade distintas. A fila ainda cresce com o volume e os tempos se referem a este hardware e a esta distribuição sintética. [Planos e buffers anteriores](evidencias-reteste-778e23f1/perf-antes.json) · [48 medições finais](evidencias-reteste-778e23f1/perf06.json) · [Comparação integral](evidencias-reteste-778e23f1/completude.jsonl)

## Coexistência e encerramento

**Cliente histórico — REPROVADO para a mensagem de salvamento.** Na mesa sintética aderente, o frontend 1.4.8 recebeu HTTP 409 em duas tentativas, retornou falha e exibiu “Salvo automaticamente”. A escrita obsoleta foi recusada. Depois da releitura, uma edição legítima recebeu 204. A candidata apresentou “Salvamento na mesa não confirmado”. A mesa sem adesão foi coberta em PostgreSQL. A repetição desse caso em duas janelas nativas ficou **NÃO EXECUTADA**. Uma futura adesão de mesas reais depende de decisão sobre a coexistência e atualização coordenada. [Coexistência nativa](evidencias-reteste-778e23f1/mixed06.log)

**Laboratório — encerramento confirmado.** Antes e depois do ensaio, o inventário externo foi idêntico por identificador e nome para 2 contêineres, 4 redes e 45 volumes. A consulta final encontrou zero recursos com a etiqueta do ensaio e zero contêineres externos em execução. A inspeção encontrou zero processos do aplicativo de teste. Foram removidos os dez perfis WebView2 e sete diretórios temporários identificados dos testes de navegador. O executável oficial instalado tem versão 1.4.8, 15.064.576 bytes e SHA-256 `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`, igual ao registrado na publicação. [Inventário inicial](evidencias-reteste-778e23f1/initial.json) · [Inventário final](evidencias-reteste-778e23f1/final.json) · [Perfis e processos](evidencias-reteste-778e23f1/perfis-final.json) · [Executável instalado](evidencias-reteste-778e23f1/instalacao-oficial.json)

**Docker Desktop — parada não confirmada.** O daemon estava indisponível no início. Após a remoção do laboratório, o comando normal de parada atingiu o limite de 60 segundos. A fotografia imediatamente posterior registrou quatro processos de interface Docker Desktop e dois de backend. O log do comando também indica processos auxiliares. A tentativa terminou com código 1. O WSL e os processos globais foram preservados. [Estado após a parada](evidencias-reteste-778e23f1/encerramento.json) · [Retorno do Docker Desktop](evidencias-reteste-778e23f1/docker-parada.log)

O reteste foi local. Produção e Homologação ficaram fora da operação. A COM-21 depende de decisão posterior e a publicação continua bloqueada.
