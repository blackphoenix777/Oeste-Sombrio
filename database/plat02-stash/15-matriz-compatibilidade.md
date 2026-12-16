# DEP-03 • Compatibilidade de clientes e backend

## Método e classificação

Cada célula é uma execução do frontend estático daquela referência no Chrome, com dois contextos distintos, login do jogador e do mestre, visitas Realtime e API local. Os pacotes nativos são outra série de provas. O teste de nome lê o registro no servidor e não depende apenas do retorno da função. Uma escrita REST direta com as credenciais do autor sonda a remoção do segundo d12 e do selo juntos e outra sonda a substituição do inventário por lista vazia. São intervenções posteriores em fixtures descartáveis. Não atribuir essas sondagens ao clique do cliente.

Em [15-evidencias.json](15-evidencias.json), localizar `matrix[]` por `run` e `client` (a, b, c, candidate). `cases[]` distingue simple, marked e com18 sem provisão e, em 45, protected, individual e pause. A sala com COM-18 tem 6B. Em individual só 6B está ativo. A pausa é indisponibilidade coletiva em sala provisionada. `loaded/gm` conferem identidades, `state` registra a leitura em tela, `name` confirma o valor persistido, `second`, `seal` e `reduced` comparam RET, `inventory` e `delta` comparam a lista, `other` exige resultado vazio para um terceiro e `legacy/ inventoryWrite` são os dois escritores de diagnóstico. Para uma ficha sem selo, igualdade de campos ausentes não comprova RET. Os nomes foram modificados em visitas simultâneas, sem comprar ou movimentar por todos os binários históricos.

| Cliente | 39 | 45 |
|---|---|---|
| 1.4.8 | Incompatível com risco de perda ou corrupção | Incompatível com risco de perda ou corrupção |
| 1.4.9 | Inconclusiva | Inconclusiva |
| 1.4.10 | Incompatível com risco de perda ou corrupção | Incompatível com risco de perda ou corrupção |
| Candidato | Compatível com restrições comprovadas | Compatível com restrições comprovadas |

Classificação conservadora para coexistência. Nos legados que gravaram sem proteção há redução efetiva de RET em um caso ou diferença de representação de equipamentos. Risco inclui regravar uma representação não compreendida. O nome salvo pela 1.4.10 na marcada reteve a ocorrência invisível, o que não demonstra que o cliente saiba editá-la. O teste não demonstrou corrupção generalizada. A 1.4.9 falhou em salvar e não há prova de recusa segura pelo servidor. A candidata exige restrições de regime e de outros escritores, inclusive em 45.

## Resultados por combinação

Nas oito combinações houve inicialização, login novo, leitura da ficha simples do jogador, identificação do mestre e dois WebSockets. Em 33 das 36 visitas o ID da ficha coincidiu. Na 1.4.10/45, depois do caso COM-18, protected, individual e pause ficaram com loaded=false apesar do Realtime ativo. Não se comprovou a troca correta de ficha nessas visitas. Não atribuir ao servidor o insucesso do nome nesses três casos nem inferir segurança por recusa. As sondagens REST usam o ID da fixture correta, independentemente da tela. Em cada caso a conta externa não obteve a ficha consultada. Isso cobre uma fronteira COM-22A em cada célula. Não abrange todos os privilégios, Storage nem outras telas. O teste de COM-18 por célula verifica visita e gravação em mesa configurada com 6B, sem pressupor que cada versão reconheça o regime. Não é uma execução integral de combate. COM-21 por célula cobre a regravação do inventário e a tentativa REST divergente. Compras e custódia têm teste complementar por API. PLAT-03 por célula indica se assertSafe barrou a visita. As provas de atualização nativa constam em separado.

| Cliente/base | Nome na simples / marcada | Compartilhado e inventário | RET-01 | COM-18 | COM-21 | COM-22A | PLAT-03 |
|---|---|---|---|---|---|---|---|
| 1.4.8/39 | sim / sim | sem stash, lista divergente aceita | tela ignora, perdeu segunda ocorrência e selo | não salvou | sem proteção | terceiro sem linha | sem módulo |
| 1.4.9/39 | não / não | sem stash, gravação não confirmada | tela ignora, REST reduziu | não salvou | REST aceitou lista | terceiro sem linha | sem módulo |
| 1.4.10/39 | sim / sim | sem stash, 9 itens, com normalização | tela ignora, servidor reteve até a sonda REST | não salvou | lista aceita | terceiro sem linha | bloqueio |
| Candidato/39 | sim / sim | dupla ausência de RPC, unprotected | tela reconhece e preserva, REST reduziu | salvou | lista aceita | terceiro sem linha | bloqueio |
| 1.4.8/45 | sim / não | sem stash, nome não confirmado nas três protegidas | ignora, PT409 na redução | não salvou | protegida recusou lista | terceiro sem linha | sem módulo |
| 1.4.9/45 | não / não | sem stash, false em seis, sem erro HTTP registrado | ignora, PT409 via REST | não salvou | protegida recusou lista | terceiro sem linha | sem módulo |
| 1.4.10/45 | sim / sim | sem stash, ID divergente e nome ausente nas três protegidas | ignora, selo e segundo mantidos, PT409 via REST | não salvou | protegida recusou lista | terceiro sem linha | bloqueio |
| Candidato/45 | sim / sim | seis nomes confirmados, regime traditional nas protegidas inclusive pausa | reconhece, selo preservado, PT409 via REST | salvou | protegida recusou lista | terceiro sem linha | bloqueio |

Em 39, todas as tentativas REST de redução sobre marcada passaram. Em 45 todas receberam PT409, inclusive antes de provisão. Nas três protegidas por cliente em 45 a substituição da lista recebeu PT409. Nos demais casos, inclusive COM-18 sem provisão, a escrita direta da lista vazia foi aceita. Essa permissão em uma ficha própria fora da proteção não constitui, isoladamente, violação de RLS. Permite que um escritor incompatível descarte conteúdo. Não há veto geral de versão. Em 1.4.9 confirmamos false e ausência do novo nome em duas passagens em 39 e em 45, sem atribuir motivo não demonstrado.

## Retorno, descoberta e contenção

Cada cliente ganhou uma sessão adicional antes da janela. Depois da posição 45, a leitura com o token anterior passou em quatro casos. As três tags renovaram e releram. Na candidata o fluxo foi interrompido por 504 no login subsequente antes de gravar a primeira observação. Ao repetir, o refresh retornou 400. Não inferir renovação original bem-sucedida ou defeito de sessão. Houve nova autenticação válida. As sessões são do mesmo ator e a leitura e renovação são via API, não prova da restauração automática do perfil inteiro.

No 39 de laboratório, o candidato recebeu 404 tanto para plat02_ler_stash como para plat02_inventario em 18 chamadas de cada rota. Em 45, duas respostas PGRST202 induzidas fizeram o perfil sem histórico indicar unprotected sobre ficha protegida. A escrita de lista divergente foi recusada. Após releitura apareceu traditional com nove itens. No perfil conhecido, a segunda dupla de ausências deixou o regime unknown. Tratar como falha de descoberta, sem presumir segurança em casos não provisionados. Não houve visitas nos prefixos de migração. Os snapshots e o list/dry-run não autorizam tráfego. O controle de versões e o atendimento a quem não pode atualizar seguem pendentes. Definir primeiro um critério verificável de contenção de escrita incompatível que preserve atualização e consulta do recibo pelo autor. A estratégia C permanece condicionada. Não houve mudança de política, RLS ou contrato.
