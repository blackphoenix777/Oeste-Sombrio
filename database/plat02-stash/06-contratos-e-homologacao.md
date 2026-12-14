# PLAT-02 • Contratos B2 e homologação integrada do Bloco C

Referência `6b488a757b42dd92057321d73c091bfc618d5009`. Homologação funcional **NÃO EXECUTADA**. Esta revisão incorpora [05](05-contratos-e-homologacao.md) e substitui suas limitações onde o contrato mudou.

## Contratos usados pelo cliente

As RPCs usam `p_mesa uuid`. As mutações e as consultas de recibo usam `p_op uuid`. A identidade vem da sessão. `stashRpc.js` concentra as chamadas da visita. A consulta mínima após revogação usa a conta autenticada na tela inicial.

| Função | Outros parâmetros, além dos comuns | Resposta consumida |
|---|---|---|
| plat02_ler_stash | p_ficha uuid ou null | habilitado, protegido e xerife. Com proteção, tradicional e combate. Habilitado, liberado, acessoEfetivo, versaoAcesso, revisaoEstoque, estoque, pessoais e fichaAtualizada |
| plat02_acesso | p_acao text, p_versao bigint | op, situacao, versaoAcesso. Ações liberar, bloquear e encerrar_sessao_narrativa |
| plat02_movimentar | p_direcao text, p_ficha uuid, p_item text, p_quantidade integer, p_versao_item bigint, p_versao_acesso bigint, p_ficha_atualizada timestamptz, p_fundir text e p_versao_destino bigint nulos | op, situacao, versaoAcesso, revisaoEstoque, destino, quantidade. Direção depositar ou retirar |
| plat02_historico | p_limite integer = 20 no cliente, p_antes timestamptz e p_antes_op uuid ambos nulos ou o último par literal | Vetor decrescente com op, instante, responsavel, evento, acesso e estoque. Somente Xerife vigente |
| plat02_recibo | p_encerrar boolean, falso na consulta | Recibo do autor, desconhecido ou encerrado |
| plat02_inventario | p_ficha uuid | protegido e, havendo proteção, tradicional, atualizada, itens, pendentes ofertasEmitidas, contexto, semana e recarga. Solicitações de Profissão incluem bonus. Titular ou Xerife |
| plat02_pessoal | p_ficha uuid, p_acao text, p_atualizada timestamptz, p_args jsonb | op e situacao. Conforme ação, item, versao, restante, resultado, custo, dias, quantidade, saldo, revisaoDinheiro ou desfecho |
| plat02_estado_autor | Apenas mesa e op | Somente op e situacao. Sem linha consultável, desconhecido |

`p_atualizada` vem de `plat02_inventario`. A consulta e o encerramento pessoais passam null e objeto vazio. O vínculo com a foto da intenção permanece no servidor. O cursor conserva o texto de microssegundos. `sameTime` normaliza somente para comparação. A UI formata o instante para leitura humana. `inventoryResponse` preserva inteiros longos fora de strings antes da desserialização do cliente nas rotas plat02_* e em `painel_equipamento`. Versões de item em JSON podem chegar como decimal textual ou número seguro. O adaptador não é um conversor global dos campos numéricos de fichas legadas.

### Comandos pessoais

| Ação | Campos de p_args | Regra |
|---|---|---|
| comprar | lista, modelo, quantidade, destino | Tradicional. Servidor deriva item, desconto e saldo |
| fabricar | lista, modelo, pericia, complementar | Alquimia ou engenharia. Complemento facultativo. Aguarda parecer |
| modificar | item, versao, alteracoes | Diferenças de atributos existentes, verificadas pelo servidor. Preserva originalAttrs, identidade e limite da carga |
| ajuste | valor, motivo | Até duas casas, não zero. Sem parâmetro de dias |
| decidir | intencao, resultado, motivo | Recusa por recusado. Ajuste, saque e Profissão por autorizado. Profissão exige ainda bonusConferidos igual à lista da ficha. Recusa dispensa os modificadores. Melhoria por sucesso com total e dificuldade. Fabricação requer também ferramentas e receita booleanas, resultado sucesso, critico_tempo, critico_materiais, falha ou falha_critica |
| consumir | item, versao, quantidade | Débito positivo, sem saldo proposto |
| retirar, repor | item, versao | Guarda pessoal reversível da instância, distinta da transferência coletiva |
| oferecer | item, versao, destino | UUID da ficha do destinatário. Reserva da versão, sem entrega antecipada |
| aceitar, cancelar | intencao | Desfecho único. Cancelar inclui a oferta vigente da COM-21 pelo autor |
| consultar, encerrar | Nenhum | Mesmo p_op. Consultar não encerra. Encerrar só cria a barreira de ausência |
| receber | entrega | ID emitido pelo Xerife. Confere titular, mesa, ficha, item e recibo, projeta e confirma na mesma transação |
| mover | item, versao, quantidade, destino | Tradicional. solto, mochila ou alforge, sem fusão implícita ou divisão de equipamento carregado |
| equipar, desequipar | item, versao | Ambos os regimes protegidos. Item solto, sem reserva e compatível. Montaria reconhecida exige unidade isolada |
| disparar | item, versao, modalidade, contexto, linhaDeVisao | Tradicional sem 6B individual, arma_curta ou arma_longa. Contexto exato, uma carga, sem recarga. Mira ativa exige confirmação de visada, vínculo, geração e consumo pelo servidor |
| recarregar | item, versao, modalidade, contexto | Titular, modelo reconhecido e carga incompleta. Fora do combate resolve diretamente. Em combate valida turno e registra progresso |
| continuar_recarga | intencao, pagas, contexto | Titular retoma a reserva com orçamento. O servidor mede a parcela |
| atestar_recarga | intencao, pagas, contexto, acoes | Xerife vigente distinto do titular. Parcela positiva limitada ao restante em rota narrativa |
| abandonar | intencao | Titular identifica a reserva, que fica abandonada sem estorno |
| profissao | semana | Próximo ordinal decimal. O parecer confirma trabalho e modificadores da fotografia. Sem valor de pagamento fornecido |
| saque | lista, modelo, quantidade | Novo item do catálogo. Não aceita UUID de instância. O pedido não credita saldo nem cria estoque |

O servidor conserva as regras de A e A2 para os termos de exceção. O Xerife dá parecer sobre o pedido original e não determina preço ou item substituto. A fabricação mostra custo, dias e unidades do recibo como previsão enquanto pendente. O resultado final vem da decisão e da consulta do autor. Para o catálogo, A2 trata `50¢ - 5$` como 0,50, `1$ / 10g` como 1 e `X` como zero. O desconto de meia unidade depende da primeira compra elegível, sem edição livre. Valores monetários efetivos são calculados em numeric no servidor.

## Estados e efeitos

- `contexto` é vazio fora do combate. Dentro dele contém combate, versao, rodada, token, acao e mira obtidos de `plat02_inventario`. O servidor refaz a comparação sob trava. A modalidade e a linha de visão não autorizam equipamento ou bônus.
- O recibo de disparo identifica `ataque = op`, versão resultante, saldoCarga e, quando aplicável, dado, faces, geração, elevação e totalBonus em `mira`. Só a resposta original, aplicada à mesma ficha na mesma visita, pode disparar a rolagem local. O último UUID fica em Solicitações para consulta. Nova baixa requer novo pedido e versão vigente. Se a rolagem não ocorreu após o débito, consultar o recibo e conciliar o resultado com o Xerife sem repetir a ação.
- Na recarga, `confirmado` significa que a parcela foi registrada. `recarga` identifica a intenção inicial, `pagas`, `total`, `emCurso` e `rota` descrevem o progresso. A consulta pode devolver estadoRecarga atualizado. SaldoCarga é o do envio. Continuar não reenvia uma parcela antiga. Cada parcela usa nova op e a contagem anterior. A permanência da reserva bloqueia usos incompatíveis.
- Em Profissão e saque, `pendente` confirma somente o pedido. A decisão possui outra op e referencia intencao. `resolvido` inclui desfecho, inclusive se recusado. Em Profissão o recibo inclui semana, teste, rendimento, saldo e revisão. `cancelado` confirma cancelamento. Uma rejeição explícita do primeiro envio não é uma confirmação. PT409 exige atualização. Uma rejeição a uma repetição não resolve a incerteza inicial.
- `desconhecido` mantém o marcador, inclusive após timeout. Só se repete por decisão explícita, mesmos termos, UUID e visita. `encerrado` impede aceitação tardia pelo protocolo existente. Na perda de acesso, a tela inicial só consulta o registro da própria conta, sem retornar termos, ficha, saldo, estoque, cargo ou histórico. Pedido recebido como pendente não comprova decisão posterior. Arquivamento exige resposta compatível e ciência explícita. Sem prova, manter o bloqueio da PLAT-03. Não usar exclusão manual de chave nem simular encerramento.

## Plano único para autorização posterior

Manter a numeração de [03](03-homologacao-backend.md) e [04](04-continuidade-inventario.md). Aplicar os acréscimos abaixo aos casos de [05](05-contratos-e-homologacao.md). Reutilizar evidências dos controles intocados. Cenários ainda sem execução nesta revisão.

| Casos existentes | Extensão focalizada e evidência exigida |
|---|---|
| S01, S27, A2-20 | Ambiente sintético isolado, base legítima, A → A2 → B → B2. Conferir versões, hashes, donos e ACLs. Divergência de âncora no clone deve reverter a candidata inteira. Conferir ausência de adesão automática e de dados de usuários reais |
| S02–S07, S16, S22, S26, S28, A2-06/07/11/16 | Duas mesas e pausa. Disputar bloqueio, entrega, retirada, oferta e aceite. Verificar papel atual, histórico restrito, IDs e ausência de cópias. Trocar Xerife entre pedido e decisão. Recusar autoaprovação e confirmar operação determinística própria |
| S08–S15, S23, S25, A2-03/04/08/09/12/13 | Arma convencional, último disparo, parcial, troca de turno, conclusão, cartucho, carregador, abandono, dano simples e incapacidade. Sem ação gratuita, estorno ou duplicação. Repetir com orçamento e com parcelas narrativas. Bloquear RPC sem parecer, parcela repetida, excesso, mudança de rota, equipamento reservado e versão antiga |
| S09–S14, S23, S25, S29, A2-08/09/12/19 | Disparar com e sem mira e luneta. Cruzar consumo direto e pedido pessoal. Perder resposta antes e depois do commit. Conferir uma baixa, uma geração, mesmo UUID e nenhuma nova rolagem na consulta. Separar o resultado local, 6B individual e COM-18 |
| S10–S13, S17, S21, A2-01/02/05/06/07/12 | Profissão treinada e não treinada, bônus fixo e dados, centavos, semana concorrente, retreino, 0,5 + 0,5 dia, pedido expirado, dois pareceres e falha após crédito no clone. Comparar ordinal, saldo, projeção e recibo. Saque novo, transferência, entrega e recompensa monetária separados |
| S05/06/13–15/20/21/23, A2-01–04/10/11 | Exatamente cheio e excesso por uma unidade em cada escritor, inclusive RPC direta. Conferir mochila, cavalo, sela, barda, alforje ocupado, troca, divisão e conservação de quantidades. Verificar arma sem carga, melhoria sem reabastecer, pares vinculados, formatos ambíguos e falha de ACK |
| S17–S19, S21, S29, A2-08/12/17/19 | Auth e Realtime reais isolados, confirmação da extensão, sinal mínimo positivo, releitura autorizada agrupada, reconexão, renovação e logout. Perder acesso com resposta em trânsito. Outra conta, operação ausente e UUID alheio não obtêm dados nem liberam atualização. Comprovante próprio só permite arquivar a referência correspondente |
| S20, S29, S30, A2-10/13–16/19 | Avulsa, tradicional com e sem 6B, COM-18, pausa, backend anterior e implantação parcial. Verificar rascunho, teclado, foco, painéis, recusa sem perda, resposta tardia, microssegundos e bigint 9007199254740993. Sem fallback por timeout |
| S24, A2-18 | Manter INCONCLUSIVO até reprodução histórica legítima. Verificar F1 e F2 sem alterar guardas, nove relações, RLS e privilégios. Sem repair, marcação fictícia, cópia real ou acesso a Produção. Captura estrutural exige autorização própria |

Registrar por cenário a revisão, regime, perfis sintéticos, SQLSTATE, HTTP, contagem de efeitos, identidades correlacionadas, estado das conexões e evidência sanitizada. Ausência de evento sem controle positivo não comprova privacidade. Limpar somente os recursos sintéticos identificados. Nenhuma etapa deste plano foi iniciada.
