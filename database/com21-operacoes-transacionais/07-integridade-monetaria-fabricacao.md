# COM-21 — Integridade monetária e fabricação

**Execução de 11/12/2026.** Os modos de ofícios e origem ampliada passaram no laboratório. A concorrência verificada e as disputas ainda pendentes constam da matriz integrada. [Relatório e matriz de pendências](../bl-com05-validacao/01-validacao-integrada.md)

**Parecer de 9 de dezembro de 2026. COM-21 — NÚCLEO IMPLEMENTADO, VALIDAÇÃO PENDENTE.** A proposta local substitui o crédito por edição da ficha e a emissão de fabricação calculada pelo cliente por operações verificáveis no servidor. A inspeção dos caminhos tratados no parecer 06 permitiu iniciar o desenvolvimento local da COM-22. O BL-COM-05 e a distribuição permanecem bloqueados até a autorização e a validação correspondentes. [Parecer anterior](06-correcao-final-procedencia.md) · [Decisões do proprietário](https://app.notion.com/p/4243320cd13180648eb9e9d77367fb5b)

## DEC-06 — Dinheiro na ficha aderente

| Entrada | Autoridade e resultado persistido |
|---|---|
| Compra | O titular indica modelo, destino e quantidade. O servidor consulta o catálogo, calcula o desconto histórico de 50% na primeira unidade elegível, confere saldo e revisão e grava débito, item com UUID próprio, procedência e recibo na mesma transação. |
| Renda e materiais | O crédito pela semana trabalhada e o débito dos materiais procedem do processo de ofício e da regra autorizada. |
| Recompensa, dinheiro encontrado e correção | O Xerife atual informa o valor e a justificativa. Recompensas e achados exigem crédito positivo. Um ajuste pode debitar até o saldo disponível. O titular vê o movimento e o saldo na consulta da ficha. |
| Saque gratuito | O jogador solicita um modelo e uma quantidade. O Xerife autoriza a entrega àquela ficha. A aceitação reutiliza a entrega existente. O recibo terminal impede uma segunda emissão pela mesma autorização. |
| Importação | Um saldo informado na entrada de uma nova ficha aderente fica pendente de reconhecimento. O Xerife pode confirmar o valor de abertura uma vez. Fotografias antigas sem prova de origem exigem conciliação. |

A revisão anterior detectou que bastava reler a ficha para repor o dinheiro gasto. O gatilho de escrita agora exige correspondência entre mesa, ficha, titular, autor, transação, saldo anterior e resultante, desconto e revisão do recibo privado. O número de transação isolado é insuficiente. Um salvamento independente conserva os campos monetários confirmados. A suspensão do combate conserva a adesão que aciona essa proteção.

A sobrecarga de onze argumentos de `adquirir_arma_catalogo` acrescenta a revisão esperada. A de dez mantém o contrato anterior. O replay confere o pedido antes de aplicar as condições da próxima compra. A precisão é de centavos. A compra automática aceita preços unitários explícitos em dólares e centavos. Valores como `X`, faixas ou cotações por peso exigem definição da unidade ou entrega autorizada.

## Profissão e DEC-07 — Fabricação

A regra de Tempo Livre prevê um teste passivo de Profissão ao fim de uma semana. O resultado em dólares é o rendimento. O controle conectado registra o início e permite uma única conclusão, com piso zero conforme o aplicativo. O dado forçado do cliente fica fora da RPC. A base de regras consultada no repositório foi o texto estruturado de Tempo Livre e do sistema de testes. A worktree não forneceu uma edição paginada independente do livro para cotejo. [Tempo Livre](../../dist/data/regras/tempo_livre.json) · [Sistema de testes](../../dist/data/regras/sistema_de_testes.json)

Para fabricar, a ficha precisa dos parâmetros de Engenharia ou Alquimia e de acesso a oficina, laboratório ou kit. O Xerife pode registrar o contexto uma vez e revogá-lo. O servidor vincula os dados de perícia, modificadores confirmados, titular e requisitos ao processo. Uma receita conhecida reduz a dificuldade em seis. Se o acesso depende de um item da ficha, o registro reconhecido deve continuar presente. O jogador inicia e conclui atividades regulares sob os parâmetros vigentes. A data narrativa da mesa avança por operação autorizada e recuperável. A espera entre etapas não ocupa uma transação do banco.

| Etapa | Regra aplicada |
|---|---|
| Início | Insumos equivalem à metade do preço tabelado. O prazo é um dia mais um dia por dez dólares inteiros do preço. Um equipamento de $24 compromete $12 e três dias. |
| Teste | Ao alcançar o prazo, o servidor lê o cilindro, verifica a perícia e registra a rolagem passiva com o componente de dado existente. Um segundo pedido não abre novo teste para o processo avaliado. |
| Sucesso | Engenharia emite uma unidade. Alquimia emite quatro doses. O registro de equipamento vincula o UUID emitido, a quantidade e a ficha ao recibo do processo. |
| Sucesso crítico | O Xerife escolhe entre metade do custo dos materiais e metade do tempo. A escolha de tempo registra o início e o fim efetivos. Ao agendar a atividade imediatamente seguinte no mesmo dia narrativo previsto, a ficha pode aproveitar o intervalo liberado. A candidata vincula esse intervalo ao calendário da ficha. Essa interpretação do agendamento precisa de conferência no BL-COM-05. |
| Falha comum | O titular pode complementar os materiais em 50% do preço original para terminar com o mesmo resultado. |
| Falha crítica | O custo inicial permanece gasto e a atividade termina. Acidentes narrativos dependem do Xerife. |
| Exceção | O Xerife pode parametrizar um objeto específico, com preço, atributos, ferramentas, dificuldade e justificativa. O produto passa pelo mesmo teste, emissão e recibo. |

A unidade de exclusão de trabalho simultâneo é a ficha. O dia narrativo é comum à mesa. Os modificadores que dependem de julgamento são parâmetros confirmados pelo Xerife. A retirada de uma oficina externa exige revogar os parâmetros. Reparos e aprimoramentos seguem seus contratos próprios.

## Contratos, compatibilidade e limites

`operar_oficio_mesa(mesa, ficha, op, acao, revisao, args)` compartilha a ordem de bloqueio da mesa e da ficha com o catálogo. O ledger existente `com13_integridade.movimentos_equipamento` armazena o pedido e o resultado. O catálogo estruturado mantém 641 modelos e variantes em 26 listas. O item produzido entra no registro de equipamentos e fica sujeito às mesmas verificações de transferência, movimentação e consumo.

`painel_equipamento` apresenta saldo, revisão, atividades em curso e registros pertinentes. O cliente grava o UUID antes do envio. `reconciliar_equipamento` confere a autoridade e recupera o recibo ou encerra o UUID ainda sem efeito sob o bloqueio do produtor. Uma segunda falha conserva o marcador. A perda total do UUID requer consulta assistida. O histórico exibido é limitado e uma consulta vazia deixa o resultado incerto.

As funções privadas têm execução direta revogada. As RPCs privilegiadas usam caminho de busca vazio e verificam a identidade autenticada. A versão pública continua 1.4.8. Fichas avulsas e mesas nunca aderentes conservam seus fluxos locais. O cliente legado continua sujeito a recusa de escrita protegida. Os contratos do 6B e os quatro parâmetros da consulta de consequências foram preservados. [Funções do Supabase](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Changelog](https://supabase.com/changelog.md)

## Arquivos e validação

| Arquivos | Alteração |
|---|---|
| `database/com21-operacoes-transacionais/02-proposta-consolidacao.sql` | Produtores, gatilhos, consulta autorizada e recibos na sétima proposta. |
| `dist/js/catalogModal.js`, `dist/js/cylinder.js`, `dist/js/attackReview.js` | Compra, solicitação de saque, atividades e administração no painel existente. |
| `dist/js/individual6B.js`, `dist/js/storage.js` | Releitura da ficha e apresentação dos campos monetários confirmados. |
| `tests/com18-resolucao-pg17.cjs`, `tests/com21-integridade-pg17.cjs`, `tests/com21-recuperacao-cliente.cjs` | Ajuste de autorização da entrega, cenários transacionais e recuperação do canal. |
| Relatório principal e manifesto | Procedimento integrado, matriz de pendências e hashes dos arquivos. |

**Testes preparados e NÃO EXECUTADOS.** A suíte inclui replay, custo e desconto, tentativa de recompor saldo com revisão atual, ex-Xerife, saque, prazo, teste forçado pelo cliente, conclusão única, transferência do produto, falha entre complemento e emissão e concorrência. O procedimento discrimina os casos automatizados e os que ainda dependem das duas sessões nativas. A inspeção não comprova a instalação, o comportamento do PostgreSQL nem o transporte Realtime. [Procedimento e matriz](01-implementacao-com21.md) · [Manifesto](manifesto-sha256.tsv) · [Implementação inicial da COM-22](../com22-sincronizacao-privacidade/01-implementacao-com22.md)

## Complemento focalizado de 10/12/2026

A regra histórica de Tempo Livre já previa outra perícia a critério do Xerife. A função local de trabalho semanal usava somente Profissão. No fluxo conectado, o painel agora permite que o Xerife autorize, por exemplo, Sobrevivência para caçar ou Engenharia para reparos remunerados. A conclusão semanal usa a perícia autorizada e credita metade do resultado, com o piso zero já praticado pelo aplicativo. O crédito usa o mesmo UUID, revisão e recibo da renda de Profissão. A atividade de Engenharia remunerada distingue-se da fabricação pelo tipo de trabalho autorizado.

A redução de tempo pela metade no crítico é uma escolha do Xerife prevista na regra. O aproveitamento do intervalo na atividade imediatamente seguinte é uma **interpretação técnica da candidata**. A origem consta do recibo em `creditoDe`. Uma restrição de unicidade por mesa impede seu reaproveitamento, inclusive após cancelamento ou troca de titular. O início compromete no máximo o prazo da nova atividade. A conclusão terminal do mesmo processo impede novo rendimento.

[Tempo Livre](../../dist/data/regras/tempo_livre.json) · [Matriz e procedimento integrado](01-implementacao-com21.md)
