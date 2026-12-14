# PLAT-02 • Contratos de integração e plano do Bloco C

Referência de implementação `e2a5328`. Estado de todos os ensaios desta revisão **NÃO EXECUTADO**. Este documento não inicia o Bloco C.

## Contratos usados pelo cliente

`stashRpc.js` centraliza os nomes e a composição de parâmetros. Todas as RPCs de depósito usam `p_mesa uuid`. As mutações e consultas individuais de recibo usam `p_op uuid`. O usuário vem da sessão. Não há parâmetro para atribuir autoridade.

| Função | Outros parâmetros, além dos comuns | Resposta consumida |
|---|---|---|
| plat02_ler_stash | p_ficha uuid ou null | habilitado, protegido e xerife. Com proteção, tradicional e combate. Habilitado, liberado, acessoEfetivo, versaoAcesso, revisaoEstoque, estoque, pessoais e fichaAtualizada |
| plat02_acesso | p_acao text, p_versao bigint | op, situacao, versaoAcesso. Ações liberar, bloquear e encerrar_sessao_narrativa |
| plat02_movimentar | p_direcao text, p_ficha uuid, p_item text, p_quantidade integer, p_versao_item bigint, p_versao_acesso bigint, p_ficha_atualizada timestamptz, p_fundir text e p_versao_destino bigint nulos | op, situacao, versaoAcesso, revisaoEstoque, destino, quantidade. Direção depositar ou retirar |
| plat02_historico | p_limite integer = 20 no cliente, p_antes timestamptz e p_antes_op uuid ambos nulos ou o último par literal | Vetor decrescente com op, instante, responsavel, evento, acesso e estoque. Somente Xerife vigente |
| plat02_recibo | p_encerrar boolean, falso na consulta | Recibo do autor, desconhecido ou encerrado |
| plat02_inventario | p_ficha uuid | protegido e, havendo proteção, tradicional, atualizada, itens, pendentes e ofertasEmitidas. Titular ou Xerife |
| plat02_pessoal | p_ficha uuid, p_acao text, p_atualizada timestamptz, p_args jsonb | op e situacao. Conforme ação, item, versao, restante, resultado, custo, dias, quantidade, saldo, revisaoDinheiro ou desfecho |

`p_atualizada` vem de `plat02_inventario`. A consulta e o encerramento pessoais passam null e objeto vazio. O vínculo com a foto da intenção permanece no servidor. O cursor conserva o texto de microssegundos. `sameTime` normaliza somente para comparação. A UI formata o instante para leitura humana. `inventoryResponse` preserva inteiros longos fora de strings antes da desserialização do cliente nas sete rotas e em `painel_equipamento`. Versões de item em JSON podem chegar como decimal textual ou número seguro. O adaptador não é um conversor global dos campos numéricos de fichas legadas.

### Comandos pessoais

| Ação | Campos de p_args | Regra |
|---|---|---|
| comprar | lista, modelo, quantidade, destino | Tradicional. Servidor deriva item, desconto e saldo |
| fabricar | lista, modelo, pericia, complementar | Alquimia ou engenharia. Complemento facultativo. Aguarda parecer |
| modificar | item, versao, alteracoes | Diferenças de atributos existentes, verificadas pelo servidor. Preserva originalAttrs, identidade e limite da carga |
| ajuste | valor, motivo | Até duas casas, não zero. Sem parâmetro de dias |
| decidir | intencao, resultado, motivo | Recusa por recusado. Ajuste por autorizado. Melhoria por sucesso com total e dificuldade. Fabricação requer também ferramentas e receita booleanas, resultado sucesso, critico_tempo, critico_materiais, falha ou falha_critica |
| consumir | item, versao, quantidade | Débito positivo, sem saldo proposto |
| retirar, repor | item, versao | Guarda pessoal reversível da instância, distinta da transferência coletiva |
| oferecer | item, versao, destino | UUID da ficha do destinatário. Reserva da versão, sem entrega antecipada |
| aceitar, cancelar | intencao | Desfecho único. Cancelar inclui a oferta vigente da COM-21 pelo autor |
| consultar, encerrar | Nenhum | Mesmo p_op. Consultar não encerra. Encerrar só cria a barreira de ausência |
| receber | entrega | ID emitido pelo Xerife. Confere titular, mesa, ficha, item e recibo, projeta e confirma na mesma transação |
| mover | item, versao, quantidade, destino | Tradicional. solto, mochila ou alforge, sem fusão implícita ou divisão de equipamento carregado |
| equipar, desequipar | item, versao | Ambos os regimes protegidos. Item solto, sem reserva e compatível. Montaria reconhecida exige unidade isolada |
| disparar | item, versao, modalidade | Tradicional sem 6B ativo, modalidade arma_curta ou arma_longa. Servidor valida categoria e reduz uma carga. Não recarrega |

O servidor conserva as regras de A e A2 para os termos de exceção. O Xerife dá parecer sobre o pedido original e não determina preço ou item substituto. A fabricação mostra custo, dias e unidades do recibo como previsão enquanto pendente. O resultado final vem da decisão e da consulta do autor. Para o catálogo, A2 trata `50¢ - 5$` como 0,50, `1$ / 10g` como 1 e `X` como zero. O desconto de meia unidade depende da primeira compra elegível, sem edição livre. Valores monetários efetivos são calculados em numeric no servidor.

### Diferenças introduzidas por B

Aplicação futura em ordem A, A2 e [B](migracoes-candidatas/B-integracao.sql), fora da trilha oficial. O complemento se limita a cinco definições. Exige PostgreSQL 17, titular postgres, pré-condições de A, funções privilegiadas e trechos reconhecíveis uma única vez. Mantém assinaturas e privilégios. A alteração deve falhar se as âncoras divergirem. A revisão é textual, sem garantia de compilação SQL.

| Função | Motivo e diferença | Decisões |
|---|---|---|
| public.plat02_ler_stash | habilitado falso sozinho não distingue pausa e falta de provisão. Acrescenta regime, proteção, cargo e atributos do estoque | 01, 02, 06, 09 |
| public.plat02_inventario | Faltavam identificação do solicitante para o Xerife, nome e ofertas COM-21 emitidas ainda canceláveis | 03, 10, 11 |
| public.painel_equipamento | Não listar para aceite uma oferta que A2 já marcou resolvida. O filtro usa a resolução registrada, mantendo a igualdade exigida no aceite | 09, 11 |
| public.plat02_pessoal | Aceitar versão decimal sem truncamento. Projetar entrega, uso e posição sem escrita livre. Permitir receber, equipar, desequipar e cancelar sob COM-18. Preservar ausência do campo de desconto nessa adesão. No tradicional acrescentar mover e disparar | 06, 07, 09–11 |
| com13_integridade.plat02_ficha | O comparador histórico ignora posição e uso. Ao alterar esses campos de um mesmo ID verificar o registro de custódia e, em T, comando correspondente na transação | 09, 11 |

Em combate, a exceção à recusa geral de A2 se limita a disparar, consumir, equipar, desequipar, cancelar e receber. São rotas pessoais preexistentes ou de encerramento de pedido. Mantêm as verificações próprias de protocolo, reserva, origem e vínculo. Permanecem suspensas transferências coletivas e operações pessoais incompatíveis. A compra mantém a negativa de A2 já observada no relatório 04. A ausência de um comando de recarga tradicional e a combinação de mira ativa com débito sem 6B não foram resolvidas por uma autorização genérica.

## Plano integrado reservado para C

Usar [S01–S30](03-homologacao-backend.md) e [A2-01–A2-20](04-continuidade-inventario.md) como índice único. Reutilizar evidência válida para trechos intocados. Repetir os limites afetados em duas mesas sintéticas, com e sem COM-18, uma avulsa e controles sem provisão. Separar titular, destinatário, Xerife, ex-Xerife e externo. Isolar as credenciais sintéticas. Registrar versão, resultado observado, HTTP, SQLSTATE, contagens e hashes sanitizados.

| Cenários a estender | Ensaio após autorização | Evidência exigida |
|---|---|---|
| S01, S27, A2-20 | Reconstruir linha de base isolada. Aplicar A, A2, B. Testar divergência de âncora em clone e conferir ACL | Reversão integral em divergência, apenas cinco definições previstas no caso válido, nenhuma adesão automática |
| S03–S07, S17, A2-06/07/16 | Bloqueio inicial, liberação, encerramento narrativo, combate, troca de mapa, pausa e troca de Xerife com tela aberta | Estoque legível no bloqueio, transferências negadas, saída de histórico e solicitações de terceiros ao perder cargo |
| S08–S15, S22, A2-08/09/12 | Disputar última unidade e mesma intenção. Perder resposta antes e depois do commit. Consultar, repetir termos, encerrar ausência e entregar tarde | Um efeito ou nenhum, sem duplicação. Após PT409 reler e exigir nova escolha. Reinício conserva só referência |
| S18, A2-17 | GoTrue real, queda, retorno, troca de conta, renovação e revogação entre envio e resposta | Nenhum pedido novo offline, nenhuma projeção tardia em outra conta, sessão ou ficha |
| S19, A2-09/18 | Realtime real com confirmação da extensão, perda de canal, agrupamento, contingência, nova inscrição e leitura negada | Uma revisão agrupada, dados vindos de releituras autorizadas. Sem inventário no sinal ou publicação de fichas |
| S20, S23, A2-01–07/10/13 | Exercitar escritores do inventário, save atrasado e mudanças de posição avulsas por cliente antigo. Verificar compra, profissão, consumo, parecer e rejeição | Sem alteração protegida livre. Conferir preços compostos, centavos, meia unidade de desconto, 0,5 + 0,5 dia, recarga histórica e saldo no retorno |
| S20, S23, S29 | Ensaiar uso e retirada de montaria, recipiente cheio, luneta, pilha, ataque com e sem 6B, combate e cartuchos | Sem segunda baixa, troca de slot indevida ou recarga implícita. Evidenciar separadamente débito confirmado e rolagem interrompida, manter pendência onde faltar regra |
| S21, S25, A2-06/11 | Oferta antiga com nulo, cancelar, reemitir e aceitar, entrega repetida, concorrência entre ACK e leitura | Reserva íntegra, cancelada fora do painel, mesmo ID, nenhuma cópia. Falha do ACK não mantém projeção parcial |
| S24, A2-18 | Recuperar pré-história estrutural legítima suficiente para F1 e F2, sem substituir as guardas. Conferir A e F, RLS, privilégios, nove relações e sinais | Sem equivalência comprovada, manter INCONCLUSIVO, mesmo se o catálogo sintético não variar |
| S29, A2-19 | Teclado, Escape, foco, alto contraste, textos longos e filtros de autoridade. Paginar com instantes no mesmo milissegundo, UUIDs distintos e versão 9007199254740993 | Cursor retorna o texto exato, página sem perdas, versão decimal íntegra na rede. Atualizador bloqueado enquanto há UUID incerto |
| S30, A2-13–17 | Avulsa, backend antigo, implantação parcial, indisponibilidade, registro de proteção anterior, pausa e COM-18 | Dupla ausência identificada e vínculo confirmado para contingência antiga. 401, 403, timeout ou erro parcial jamais habilitam gravação antiga |

Os demais casos das matrizes originais permanecem como controles de regressão. Registrar separadamente lacunas de infraestrutura, falhas do produto e decisões em aberto. Não usar credenciais, fichas ou projetos reais para completar esta etapa.
