# PLAT-02 • Inventário dos escritores do Bloco B

Revisão estática de `e2a5328`. Caminhos relativos a `dist/js`. As classificações descrevem o encaminhamento no código. Homologação funcional NÃO EXECUTADA.

**Regimes** — T indica mesa tradicional provisionada, C indica mesa provisionada com COM-18, P inclui ambas, mesmo em pausa técnica. L abrange avulsa e mesa sem provisionamento confirmado, respeitando a adesão independente à COM-18. A ficha vinculada fora de visita autorizada não conta como avulsa.

**Leitura da coluna de controle** — Cada código abaixo especifica, nesta ordem, versão, conflito e resultado desconhecido.

| Controle | Versão e identidade | Conflito | Resultado desconhecido |
|---|---|---|---|
| Acesso | UUID e versão de acesso | Reconsultar estado e cargo | Recibo coletivo pelo UUID |
| Coletivo | Acesso, item, foto literal da ficha e UUID | PT409 ou ocupação levam a releitura, sem cópia local | Consultar, repetir termos idênticos na visita ou encerrar ausência |
| Pessoal | UUID e foto literal, versão decimal se há item, intenção original se há decisão | Conferir versão e reler ao divergir, cancelar e reemitir pedido vencido | Referência local, consulta pessoal, repetição explícita ou encerramento se ausente |
| Equipamento | UUID da COM-21, versão do item, revisão econômica ou versão da ficha conforme a RPC | Recusa mantém conciliação pelo painel, sem emitir cópia | Marcador `oeste.equipamento` e fluxo histórico de conciliação |
| Cilindro | Versão 6B, operação e referências do turno quando aplicável | PT409 relê o cilindro | UUID do 6B e recibo individual |
| Ficha | Visita, titular, ID, base e comparação de `updated_at` | Conflito em campo livre mantém rascunho, protegido vem do servidor | Falha de salvamento conserva bloqueio da visita e da atualização |
| Local | Estado local ou protocolo anterior do regime | Validações de capacidade e salvamento anteriores | Sem fila PLAT-02, incerteza remota segue a barreira de origem |

## Rotas de escrita

| Arquivo e função | Fluxo anterior | Regime | Encaminhamento atual | Controle | Situação |
|---|---|---|---|---|---|
| stash.js • actions.access | Sem controle na tela | P, Xerife | plat02_acesso, inclusive encerramento narrativo confirmado | Acesso | Integrado |
| stash.js • actions.move | Sem transferência coletiva | P | plat02_movimentar, pilha inteira ou parte, destino sem fusão implícita | Coletivo | Integrado |
| stash.js • send, reconcile, finish | Sem referência PLAT-02 | P | plat02_recibo ou plat02_pessoal conforme origem, consulta separada de encerramento | Coletivo ou Pessoal | Integrado |
| catalogModal.js • addToInventory | Compra local, alteração de saldo e emissão do item | T | comprar a partir de lista e modelo, quantidade e destino | Pessoal | Integrado |
| catalogModal.js • addToInventory | Saque local e item criado | T | Sem emissão livre, entrega do Xerife para item autorizado | Pessoal na recepção | Bloqueado por incompatibilidade |
| catalogModal.js • addToInventory | Compra e pedido de saque aderentes | C | adquirir_arma_catalogo e operar_oficio_mesa | Equipamento | Integrado |
| catalogModal.js • addToInventory e inventoryUI.js • addInventoryItem | Inclusão, desconto e pilha locais | L | Mantidos conforme adesão, inclusão manual bloqueada no protegido e no regime incerto | Local | Preservado por estar fora do regime protegido |
| cylinder.js • craftCatalogItem, oficiarNaMesa | fabricarLocal debitava e emitia | T | fabricar seguido de decidir. Complemento escolhido antes do envio | Pessoal | Integrado |
| cylinder.js • workProfession, oficiarNaMesa | trabalharLocal creditava e acumulava semana | T | Sem crédito automático sem regra de comprovação. Ajuste individual não produz semana | Sem versão para esse efeito, bloqueio antes do envio | Pendente de decisão |
| cylinder.js • oficiarNaMesa e attackReview.js • controlesEquipamento | Trabalho, fabricação e conclusão parametrizados | C | operar_oficio_mesa e painel_equipamento | Equipamento | Integrado |
| cylinder.js • fabricarLocal, trabalharLocal, addDowntime | Saldo, quantidade e tempo livres | L tradicional ou avulsa | Mantidos, dias aceitam frações | Local | Preservado por estar fora do regime protegido |
| inventoryUI.js • removeInventoryItem e stashPanel.js • inventory | Remoção livre de pilha | T | consumir por quantidade, confirmação da pilha inteira no atalho de remoção | Pessoal | Integrado |
| inventoryUI.js • confirmUpgradeItem, runUpgradeItemTest | Teste e modificação locais | T | modificar com diferenças em attrs. O teste local não concede o item alterado | Pessoal | Integrado |
| inventoryUI.js • moveInventoryItem | transferItemStack local | T | mover para recipiente, quantidade e identidade de origem, divisão no servidor | Pessoal | Integrado |
| inventoryUI.js • moveRegisteredStack | mover_pilha com opção de fusão e fallback de item sem versão | C | operar_equipamento, sem fallback local sob proteção | Equipamento | Integrado |
| inventoryUI.js • toggleEquip | Alterava equipped, equipamento solto e montaria | P | equipar ou desequipar, unidade de montaria isolada, slot vago e alforje vazio na troca | Pessoal | Integrado |
| inventoryUI.js • toggleEquip, moveInventoryItem | Separação e substituição de montaria em um clique | P | Separar uma unidade e desequipar a anterior explicitamente. Representações não reconhecidas não são convertidas | Pessoal para cada etapa, sem operação composta | Bloqueado por incompatibilidade |
| inventoryUI.js • installScopeOnWeapon | Instalação específica online | P | gerenciar_acoplamento_luneta_ficha preservado. Transferência, consumo e mudança de uso com vínculo não conciliável continuam vedados | ID da instalação e comparação da ficha e do inventário, em falha conferir no servidor antes de repetir | Integrado |
| inventoryUI.js • executeConfirmedWeaponRoll | Débito local sem protocolo individual | T sem 6B ativo | disparar para equipamento válido, uma unidade após confirmação. Consumo das câmaras e rolagem locais separados | Pessoal, sem rolar se incerto | Integrado |
| inventoryUI.js • executeConfirmedWeaponRoll | Consumo específico de mira ativa | T sem 6B individual | Sem combinação autoritativa de mira com o novo débito. Bloqueado antes do envio | Nenhum UUID novo, conferir vínculo e protocolo | Pendente de implementação |
| individual6B.js • consumeForIndividualAttack, commandIndividual6B | COM-16, COM-21, recibo e turno | P com 6B | operar_6b_individual, sem novo débito local, combate automatizado mantém o controlador específico | Cilindro | Integrado |
| inventoryUI.js • renderFichaEquippedItems e individual6B.js • reloadSheetCartridge | Recarga aderente, inclusive por cartucho | C | recarregar_arma_ficha, custos e interrupções históricos | Cilindro | Integrado |
| Mesmas funções | Sem recarga de mesa confirmável fora da COM-18 | T | Sem comando aprovado. A rota avulsa continua exclusiva | Bloqueio prévio, sem escrita ou reenvio | Pendente de decisão |
| inventoryUI.js • renderFichaEquippedItems | Recarga local pela regra do item | Avulsa | Guardas históricas de avulsa e edição | Local | Preservado por estar fora do regime protegido |
| stashPanel.js • inventory, requests | Sem painel tradicional de custódia pessoal | T | retirar, repor, oferecer, aceitar, cancelar. Consumo a zero não equivale a retirada | Pessoal | Integrado |
| attackReview.js • controlesEquipamento, submit | Painel COM-21, retirada, consumo, reposição, reconhecimento, oferta, aceite e melhoria excepcional | C | operar_equipamento. Releitura do titular, cancelamento da oferta pelo painel B | Equipamento e Pessoal no cancelamento | Integrado |
| mesaDeliveries.js • sendCatalogItemToPlayer e catalogModal.js • addToInventory | Emissão do Xerife | P | enviar_item_para_jogador e guarda de A | UUID de entrega por termos em memória, conferir emissão antes de reemitir, falha genérica retém barreira | Integrado |
| mesaDeliveries.js • processMesaDeliveries | Incluir, gravar e depois confirmar entrega | P | receber por ID, origem COM-21 e confirmar_entrega_item na mesma transação candidata | Pessoal | Integrado |
| stashPanel.js • inventory, decide | Alteração de dinheiro por edição ou decisão | T | ajuste com valor e motivo, decidir para ajuste, modificação ou fabricação | Pessoal | Integrado |
| storage.js • collectState, applyState, saveToStorage e mesaScreen.js • savePlayerInVisit | Foto integral e merge | P | Preservar estado protegido remoto na mesclagem dos campos livres e aguardar escrita anterior | Ficha | Integrado |
| individual6B.js • display, applyOwnMesaSnapshot e mesaScreen.js • applyStashSnapshot | Reutilização de campos locais durante releitura | P | Releitura de titular sem restaurar campos protegidos locais | Ficha, sem limpar identificador se falhar aplicação | Integrado |
| updateSafety.js • observeFetch, assertSafe | Barreira genérica da PLAT-03 | P | Leitura estável separada, bloqueio por operação ativa e identificador incerto | Marcador por UUID até reconciliação, sem concluir por timeout | Integrado |

O catálogo, as entregas e as ações de equipamentos mantêm suas rotas históricas nos regimes sem adesão correspondente. Um escritor antigo que tente persistir estado protegido continua sujeito às guardas do banco. Os controles do painel não substituem essas guardas.

A ficha própria do Xerife, quando identificável na lista de jogadores, não ganha aprovador alternativo. Falta decidir quem poderia autorizar uma exceção própria. O tratamento autoritativo de volume em todos os formatos de recipiente e a continuidade de itens com acessórios complexos exigem verificação específica em C. Não se atribui a um comando de débito de munição a atomicidade da rolagem local completa.
