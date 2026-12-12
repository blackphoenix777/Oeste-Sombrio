# COM-20 · Painel do Xerife e exceções narrativas

**COM-20 PARCIAL — PENDÊNCIA FUNCIONAL OU TÉCNICA** · revisão de 07/12/2026

O painel permite ao Xerife decidir o destino de uma consequência pendente. O defensor escolhe a posição ferida. Ambos os comandos conferem a mesma revisão no servidor. O laboratório anterior comprovou a concorrência e o débito único da reação paga. Encontrou também texto privado retido no perfil, ausência de entrega na sonda de sinais e timeout da fila de 50.000 pendências. Os resultados pertencem à revisão anterior. [Relatório e evidências do ensaio](05-validacao-integrada-bl-com04.md)

O BL-COM-04 está preparado para **reteste direcionado**. A causa da falha de entrega Realtime continua em aberto. A privacidade do perfil e o desempenho da nova fila exigem medição com a candidata revisada. **Testes desta revisão: NÃO EXECUTADOS.** [Procedimento único](04-validacao-integrada-bl-com04.md)

## Da mesa ao registro de auditoria

O controle fica ao lado das confirmações de ferimento na mesa. O Xerife pode buscar ataques por UUID do token, UUID do combate, rodada, situação, crítico ou presença de intervenção. Cada entrada identifica a resolução e permite consultar o resultado mecânico da COM-18, incluindo os componentes autorizados. O diálogo de defesa da COM-19 continua responsável pela escolha da posição.

| Decisão | Pré-condição autoritativa | Efeito |
| --- | --- | --- |
| Cancelar | Dano convencional pendente, suspenso ou em conciliação | Sai da fila. Conserva a rolagem, os custos e o histórico |
| Suspender | Dano pendente | Impede a confirmação até nova decisão |
| Corrigir e revalidar | Dano pendente ou suspenso | Abre nova revisão de um ponto convencional. Exige nova escolha do defensor |
| Reconhecer pendência histórica | Acerto anterior à adesão e sem recibo, com evidência registrada pelo Xerife | Habilita a confirmação convencional |
| Reconhecer tratamento anterior | Mesma situação histórica, com justificativa fundamentada | Encerra a conciliação sem produzir outro ferimento |
| Anotar exceção | Resolução existente da mesa | Registra a decisão narrativa, inclusive após confirmação ou cancelamento |

O formulário separa justificativa privada obrigatória e aviso opcional aos participantes autorizados. Texto livre permanece descritivo. O painel não oferece substituição de alvo ou posição ferida, edição de faces ou alteração da classificação. A política de reembolso continua em aberto. O histórico identifica o cancelamento e permite consultar os custos originais para avaliação separada de ações, reservas, 6B, munição, mira, interrupção e bônus de uso único. Nenhum desses recursos é compensado pelo cancelamento.

A classificação continua vindo da COM-18. Um acerto crítico exige explosão válida da perícia e margem de pelo menos dez. Uma falha crítica exige face inicial um e margem de falha de pelo menos dez. O ponto convencional de um acerto e a decisão narrativa adicional possuem estados independentes. A aplicação de efeitos mecânicos específicos dos críticos aguarda a definição do proprietário.

## Persistência, autorização e concorrência

A proposta usa o schema privado existente. O histórico de intervenções referencia o ataque por mesa e UUID. Cada evento registra operação, combate, rodada, Xerife, tipo, justificativa, aviso, estado anterior e vigente, revisões e horário do servidor. A exclusão legítima da mesa segue as FKs. O painel disponibiliza somente comandos de consulta e inclusão de eventos. [Proposta de intervenções](02-proposta-intervencoes.sql)

- **Autoridade.** A RPC `intervir_ataque` exige que `auth.uid()` corresponda ao `mestre_id` atual da mesa sob bloqueio. A resolução também precisa pertencer à mesma mesa. O replay passa por nova verificação de autoridade. O histórico integral de decisões usa a mesma verificação. Os jogadores recebem uma projeção autorizada com a situação e o aviso compartilhado.
- **Revisão.** O estado vigente é derivado do resultado original, do recibo COM-19 e do último evento. A confirmação convencional também avança a revisão. Um ferimento já confirmado só admite anotação. Impedimentos de escolha, como token removido, continuam derivados do vínculo e da vitalidade atuais.
- **Transação.** A ordem comum começa pela mesa e pela resolução, seguida do recibo e, no caminho de confirmação, do recurso do defensor. A intervenção confere a revisão esperada, grava o evento e incrementa o sinal de combate na mesma transação. Se a confirmação vencer a disputa, o recibo prevalece. Se a correção ou o cancelamento vencer, uma escolha com a revisão anterior recebe conflito.
- **Idempotência e armazenamento local.** O cliente grava apenas um marcador com a mesa, o usuário, o papel e o UUID da operação na chave. Ao carregar o módulo, substitui os conteúdos legados dessas chaves por um marcador, inclusive os de contas desconectadas. A justificativa e o aviso são enviados no comando original. O histórico completo exige autorização atual do servidor.
- **Resposta perdida.** A RPC `reconciliar_pedido_painel` bloqueia a mesma mesa que a intervenção e a aprovação da reação. Se o comando já foi aplicado, devolve o UUID e a confirmação. Caso contrário, registra o encerramento daquele UUID para o Xerife e a mesa. Uma entrega posterior do comando é recusada. A marca privada acompanha a exclusão legítima da mesa. Em disputa de lock ou nova perda de resposta, o cliente conserva o marcador para repetir a reconciliação. O replay do comando original continua conferindo seus argumentos.
- **Privacidade.** A proposta habilita RLS e revoga acesso direto às novas tabelas. Funções privilegiadas têm `search_path` vazio e nomes de relações qualificados. A role autenticada recebe execução somente nas entradas públicas pertinentes. As tabelas de intervenção, intenções e recibos ficam fora da publicação Realtime. A mensagem de sincronização usa a revisão da mesa e provoca releitura. Owners e grants efetivos ainda precisam ser conferidos no banco de laboratório. [Funções no Supabase](https://supabase.com/docs/guides/database/functions) · [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)

## Fila, histórico e adesão

A fila e o histórico usam cursores exclusivos de horário e UUID. O cliente solicita 25 itens e oferece navegação nos dois sentidos. A fila calcula o total autorizado e o número a confirmar antes de paginar. O cálculo de vitalidade para autorização é compartilhado pelas linhas da mesma mesa com as mesmas referências de ator, defensor, ficha, mapa, alvo e instância, dentro da leitura SQL. Uma view privada fornece a situação vigente para consulta individual e fila. O servidor projeta os detalhes da página pedida e preserva a entrada integral de um argumento para os chamadores anteriores. O histórico de intervenções usa a revisão como cursor. Seleções e recibos incertos continuam sujeitos à revalidação. O reteste deve comparar contagem, conteúdo, isolamento e tempo entre as duas entradas.

O canal da mesa agora trata a mensagem de sistema de recusa da assinatura, invalida a fila pela rotina existente e solicita reconexão. Uma resposta de join posterior no mesmo canal recusado não muda a interface para sincronizada. Ainda é necessário observar a entrega de um sinal real em duas sessões autorizadas e sua ausência no terceiro participante.

A adesão COM-20 começa vazia e depende da COM-19. Um trigger identifica as resoluções criadas **depois** da adesão. Para um acerto anterior, um recibo COM-19 comprova o ferimento. Um acerto sem recibo fica em conciliação. O Xerife registra a evidência antes de reconhecer um dano já tratado ou admitir uma pendência. Falhas, combinações incompatíveis de classificação e consequência, cancelamentos e suspensões têm situações próprias. A instalação não gera ferimentos retroativos.

Para a futura implantação, conferir as propostas revisadas, coordenar os clientes da mesa, conciliar o histórico e só então habilitar o fluxo de escrita compatível. A confirmação antiga sem revisão é recusada na mesa COM-20 quando tenta produzir uma nova mutação. A possibilidade de falsa indicação visual do cliente 1.4.8 após HTTP 409 continua relevante. A adesão de mesas reais exige validação e decisão posteriores.

## Reação antecipada já paga

O controle de aprovação do Turn Tracker passou a oferecer alvo e aprovação expressa como ataque. Uma reação genérica também pode seguir como reação sem ataque. Nas mesas aderentes, uma nova solicitação de ataque de oportunidade precisa do caminho vinculado para ser aprovada. A RPC verifica combatente, mapa, rodada, alvo, oportunidade, versões e Xerife, e chama o controlador histórico de `approve_early_reaction`. O débito e a intenção são gravados na mesma transação. [Proposta de reações pagas](03-proposta-reacao-paga.sql)

A intenção identifica controlador autorizado, aprovador, token, entidade, alvo e sua instância, mesa, mapa, combate, rodada, solicitação, reserva confirmada e custo. A preparação mostra a opção de reação já paga para o atacante autorizado. O núcleo existente da COM-18 verifica o ledger, compromete a intenção e produz a rolagem original e os demais custos do ataque. Neste caminho, a ação já paga satisfaz o débito. As chaves únicas da intenção, da reserva, da solicitação e da resolução, junto da FK diferida, asseguram que a confirmação da autorização e a gravação do resultado ocorram na mesma transação.

A aprovação exige a fase admitida pelo controlador histórico. A resolução exige o combate e a rodada originais e a solicitação aprovada ainda presente. Uma aprovação histórica sem intenção exclusiva permanece sem autorização para uma nova rolagem. Reenvios usam o mesmo pedido e as mesmas versões originais para recuperar o recibo. O contrato preserva a regra existente de expiração e os limites de modalidades, equipamento e visibilidade da COM-18A.

## Cobertura acrescentada nesta revisão

As suítes de cliente verificam a redução de marcadores antigos de outra conta, a recuperação pelo UUID após troca de papel e a navegação entre páginas com contagem integral. A suíte PostgreSQL prepara entrega tardia após encerramento do UUID, corrida de reconciliação contra intervenção, aprovação recuperada, paginação com empates e falha crítica que conserva a pendência narrativa. A fixture de COM-19 cria um registro histórico com titular anterior. A de COM-20 usa o controlador de encerramento do combate e define a iniciativa depois de salvar a cena. Todos esses testes estão **NÃO EXECUTADOS** nesta revisão. [Cliente COM-19](../../tests/com19-confirmacao-cliente.cjs) · [Cliente COM-20](../../tests/com20-painel-cliente.cjs) · [PostgreSQL COM-19](../../tests/com19-confirmacao-pg17.cjs) · [PostgreSQL COM-20](../../tests/com20-intervencoes-pg17.cjs)

Para a futura adesão, usar clientes coordenados e fechar instâncias antigas da candidata que ainda gravam o corpo do comando no perfil. A verificação do histórico, das permissões efetivas e da última pendência deve ocorrer com as propostas revisadas instaladas apenas no laboratório autorizado.

## Arquivos de integração

| Camada | Arquivos e responsabilidade |
| --- | --- |
| Mesa e Turn Tracker | [index.html](../../dist/index.html), [main.js](../../dist/js/main.js), [attackReview.js](../../dist/js/attackReview.js) e [turnTracker.js](../../dist/js/turnTracker.js) — diálogo, filtros, histórico, decisão justificada, aprovação vinculada e reconciliação |
| Preparação e resolução | [attackPreparation.js](../../dist/js/attackPreparation.js), [attackPreparationUI.js](../../dist/js/attackPreparationUI.js), [attackResolution.js](../../dist/js/attackResolution.js) e [proposta COM-18A revisada](../com18-resolucao-ataque/02-proposta-resolucao-ataque.sql) — escolha da intenção, verificação no núcleo e exibição do estado vigente |
| Defesa | [attackConsequence.js](../../dist/js/attackConsequence.js) e [proposta COM-19 revisada](../com19-confirmacao-dividida/02-proposta-confirmacao.sql) — projeção reutilizável por resolução, invalidação por revisão e releitura por UUID |
| Testes | [Painel em memória](../../tests/com20-painel-cliente.cjs) e [PostgreSQL 17](../../tests/com20-intervencoes-pg17.cjs). A suíte COM-19 exporta sua fixture sintética para reutilização. A asserção de texto do cliente COM-18 acompanha a mensagem vigente da confirmação dividida |

## Matriz consolidada de pendências do BL-COM-04

| Frente | Implementação disponível | Evidência ou decisão pendente |
| --- | --- | --- |
| COM-18 / COM-18A | Resultado persistido, custos, ordinários e vínculos suportados | Regressão das modalidades de jogador e Xerife, mira, componentes e custos no banco e nas interfaces |
| Reação antecipada | O ledger anterior registrou um débito. A revisão acrescenta reconciliação da aprovação pelo UUID | Repetir aprovação em duas sessões, respostas perdidas antes e depois do commit, recibo histórico e expiração dentro da rodada |
| COM-19 | Três fontes de vitalidade e revisão da consequência. A fixture de titularidade representa um recibo histórico com vínculos atuais | Reexecutar a suíte integral e a navegação entre páginas durante uma alteração |
| COM-20 | Auditoria, marcadores locais reduzidos e reconciliação sem reenvio de texto | Verificar migração dos marcadores, logout, transferência, grants e corrida de reconciliação na proposta revisada |
| Realtime | O cliente reconhece falha de assinatura e solicita releitura na reconexão | Diagnosticar a entrega no tenant descartável e medir sinais reais em duas sessões. A releitura manual já convergiu no ensaio anterior |
| Fila, histórico e adesão | Contagens e projeções paginadas da fila. O histórico paginado anterior respondeu em 58 ms com 50 mil resoluções | A fila anterior excedeu 120 s. Repetir 220, 1.000, 10.000 e 50.000 com planos, privacidade e acesso à última página |
| Compatibilidade 1.4.8 | O laboratório reproduziu a falsa confirmação visual do cliente histórico após 409 | Coordenar os participantes antes de habilitar futuramente qualquer mesa |
| Críticos e compensações | Classificação preservada, anotação e custos consultáveis | Proprietário define efeitos especiais e política de compensação. O ensaio atual deve comprovar ausência de efeito automático |
| Publicação | Bloqueio local presente | Homologação integrada efetiva, decisão expressa do proprietário e operação de publicação separada |

**Todos os testes preparados nesta etapa estão NÃO EXECUTADOS.** A cobertura de cliente usa transporte simulado. A cobertura PostgreSQL prepara papéis distintos, paginação com empates, confirmação contra correção/cancelamento, duas intervenções concorrentes, rollback no sinal e reações pagas. A entrega inclui o percurso futuro em duas sessões nativas. Nenhuma evidência de execução anterior do BL-COM-03 foi contabilizada como aprovação do BL-COM-04. [Validação anterior do BL-COM-03](../bl-com03-consolidacao/03-conclusao-validacao.md) · [Especificação COM-20](https://app.notion.com/p/4243320cd131804b813be9b1ae6930f5) · [Planejamento oficial](https://app.notion.com/p/4243320cd13180c1b8a3e6dfdacf48b2)

A inspeção local confirmou a branch `feature/com15-com17-attack-preparation`, o HEAD histórico `6682356`, a versão **1.4.8**, as **28 migrações oficiais** e o marcador de bloqueio da publicação. As propostas da COM-20 estão fora das migrações oficiais. Produção e Homologação ficaram fora desta execução. [Bloqueio de publicação](../com16-fadiga-dano/BLOQUEIO-PUBLICACAO)
