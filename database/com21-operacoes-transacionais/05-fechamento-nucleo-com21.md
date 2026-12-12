# Fechamento focalizado do núcleo COM-21

**Parecer de 09/12/2026 — COM-21 PARCIAL — PENDÊNCIA FUNCIONAL OU TÉCNICA.** A COM-22 permanece bloqueada por uma falha de procedência em equipamento ordinário. A conclusão vem da inspeção do código. Nenhuma etapa foi validada em execução.

## A. Integridade do núcleo suportado

| Contrato | Alteração local e alcance |
|---|---|
| Mira, reações e orçamento | Os produtores privados consultam e gravam o ledger de orçamento sob o bloqueio da mesa. A chave identifica mesa, combate, combatente e operação. O recibo registra produtor, ator, impressão do pedido, versão e resumo. Replay verifica a autoridade atual. Um pedido divergente encontra conflito; uma prova confirmada sem detalhe retorna PT410. A interrupção já dispõe de chave durável em `com14.interrupcoes`. A proposta exige combate aderente encerrado na instalação para delimitar o início da cobertura. |
| Suspensão | Os controladores históricos de mira, orçamento e reação consultam o modo no servidor. A drenagem admite resolução de compromissos existentes. Avanço e encerramento aguardam a conciliação de oportunidades e solicitações abertas. O gatilho da mesa rejeita alteração do combate suspenso mesmo por outro escritor privilegiado. Leituras e conciliação de equipamento continuam disponíveis. |
| Reconciliação | `reconciliar_equipamento` e os produtores bloqueiam a mesma mesa. O autor recupera os campos autorizados do recibo ou encerra o UUID para impedir sua aplicação tardia. O cliente grava primeiro o marcador e o conserva em nova falha. O clique de conciliação termina após a resposta. Sem UUID, o painel oferece histórico autorizado. Consulta vazia ou ambígua mantém o resultado incerto. |
| Procedência | A transferência altera a titularidade e as duas fichas na mesma transação. A origem rejeita a volta do ID transferido. Para pistolas, revólveres, escopetas, rifles e espingardas de repetição, novas entradas passam pela emissão do catálogo, pela entrega compatível ou pelo reconhecimento. O primeiro disparo consulta a mesa do recibo inclusive quando a ficha está ligada pelo token. Retirada e reposição preservam a identidade registrada. |
| Recarga | A continuação compara o token ativo e a rodada. A linha identifica mesa, combate, token e operação, e só recebe nova parcela em rodada posterior à registrada. A chave do débito inclui a operação e a parcela. Mudar apenas o índice da ordem não cria outra parcela. Permanecem as regras de munição zero, custo por cartucho ou integral, abandono e incapacidade. Dano isolado não cancela o compromisso. |
| Aprimoramentos | No editor inspecionado, perícia, dificuldade e valores finais envolvem escolhas. Não se identificou melhoria comum com teste, custos e efeito integralmente parametrizados. A exceção autorizada de aumento de capacidade preserva munição e identidade. As regras de fabricação não fornecem os parâmetros ausentes. |

### Falha material de procedência

Uma foice reconhecida pode ser oferecida pelo titular e aceita pelo destinatário em `operar_equipamento`. O destino passa a deter o ID original. Entretanto, `verificar_origem_ficha` exige prova para IDs novos apenas nas cinco famílias de armas de fogo indicadas acima. Um salvamento comum pode introduzir na origem outra entrada em `armas_corpo_a_corpo` com as mesmas características e novo ID. O destino conserva a original.

O critério de fechamento exige rejeitar essa entrada e aceitar uma segunda foice realmente adquirida. Isso requer vincular as entradas futuras das classes transferíveis aos respectivos produtores de aquisição, entrega ou reconhecimento. Nome e igualdade de atributos não permitem decidir a origem. O caso de aceitação está preparado na suíte existente com `--origem-ampliada`.

### Limitações históricas e de compatibilidade

Recibos perdidos e identidades antigas sem vínculo verificável exigem conciliação. O reconhecimento pelo Xerife documenta o estado observado. Uma ficha vinculada apenas pelo token pode exigir regularização para usar o controlador de reconhecimento que localiza a ficha pela mesa. O débito do catálogo integra a transação da aquisição; a ficha ainda dispõe de edição histórica do dinheiro fora dessa operação.

## B. Modalidades especiais

Em *Os Quatro Juízes Malditos*, os **Revólveres de Brasa**, de Morgan, o Cowboy Ossudo, possuem munição inesgotável. A **Baioneta Maculada**, de Silas, o Espadachim Incansável, recupera munição alguns segundos após o disparo. A referência fornecida não fixa um intervalo numérico. A avaliação de identidades canônicas e modalidades fica para a COM-23. Nomes editáveis não ativam esses efeitos. Câmaras e modificações com regras incompletas continuam fora da recarga automática. Nenhuma dessas pendências especiais determina o bloqueio da COM-22. [Decisões aprovadas](https://app.notion.com/p/4243320cd13180648eb9e9d77367fb5b)

## C. Validação prática

**Testes preparados — NÃO EXECUTADOS.** As suítes receberam casos de mira após encerramento, reação sem projeção transitória, registro mínimo sem detalhe, encerramento repetido do UUID, entrega tardia e restauração da arma transferida. O procedimento único conserva as regressões BL-COM-03/04 e descreve os ensaios em duas sessões, inclusive os critérios futuros de reconexão e privacidade. Os resultados históricos não comprovam esta candidata. [Procedimento BL-COM-05](01-implementacao-com21.md)

## Arquivos e contratos

| Arquivos modificados | Conteúdo |
|---|---|
| `database/com21-operacoes-transacionais/02-proposta-consolidacao.sql` | Estágio 7, controladores, recibos, catálogo e proteções de escrita. |
| `dist/js/attackReview.js`, `dist/js/catalogModal.js`, `dist/js/individual6B.js` | Painel de conciliação, aquisição com UUID e releitura autorizada da ficha. |
| `tests/com18-resolucao-pg17.cjs`, `tests/com21-integridade-pg17.cjs` | Fixtures e casos do núcleo. |
| `01-implementacao-com21.md`, `05-fechamento-nucleo-com21.md`, `manifesto-sha256.tsv` nesta pasta | Procedimento, matriz de pendências e hashes. |

A worktree permanece na branch indicada e na base 6682356. O manifesto relaciona sete propostas fora das 28 migrações oficiais. A versão pública continua 1.4.8. Foram preservados o 6B Aberto e Secreto e a assinatura de quatro argumentos de `listar_consequencias_ataque`. A proposta não inclui tabelas privadas em publicações. ACLs efetivas, segurança das projeções e concorrência aguardam o laboratório. [Funções do Supabase](https://supabase.com/docs/guides/database/functions) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [Changelog](https://supabase.com/changelog)

**Distribuição bloqueada.** COM-22 e COM-23 não iniciadas. A execução do BL-COM-05 depende de autorização específica. [Manifesto SHA-256](manifesto-sha256.tsv)
