# PLAT-02 • Escritores após B2

Revisão estática de `6b488a757b42dd92057321d73c091bfc618d5009`. Substitui a classificação de [05](05-escritores.md) nesta revisão. Caminhos relativos a `dist/js`. Integrado indica encaminhamento identificado no código. Homologação funcional **NÃO EXECUTADA**.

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
| catalogModal.js • addToInventory | Saque e item criado | T | saque de modelo e quantidade sem ID prévio, parecer de outro ator. Para criação especial, entrega autorizada. Instância existente requer transferência | Pessoal e ID da entrega | Emissão livre substituída por contrato autorizado |
| catalogModal.js • addToInventory | Compra e pedido de saque aderentes | C | adquirir_arma_catalogo e operar_oficio_mesa | Equipamento | Integrado |
| catalogModal.js • addToInventory e inventoryUI.js • addInventoryItem | Inclusão, desconto e pilha locais | L | Mantidos conforme adesão, inclusão manual bloqueada no protegido e no regime incerto | Local | Preservado por estar fora do regime protegido |
| cylinder.js • craftCatalogItem, oficiarNaMesa | fabricarLocal debitava e emitia | T | fabricar seguido de decidir. Complemento escolhido antes do envio | Pessoal | Integrado |
| cylinder.js • workProfession, oficiarNaMesa | trabalharLocal creditava e avançava semana | T | profissao com ordinal seguinte, decidir com parecer independente e contexto conferido. Servidor rola, registra, paga e incrementa a revisão no mesmo comando | Pessoal e semana única por personagem | Integrado para perfil reconhecido |
| cylinder.js • oficiarNaMesa e attackReview.js • controlesEquipamento | Trabalho, fabricação e conclusão parametrizados | C | operar_oficio_mesa e painel_equipamento | Equipamento | Integrado |
| cylinder.js • fabricarLocal, trabalharLocal, addDowntime | Saldo, quantidade e tempo livres | L tradicional ou avulsa | Mantidos, dias aceitam frações | Local | Preservado por estar fora do regime protegido |
| inventoryUI.js • removeInventoryItem e stashPanel.js • inventory | Remoção livre de pilha | T | consumir por quantidade, confirmação da pilha inteira no atalho de remoção | Pessoal | Integrado |
| inventoryUI.js • confirmUpgradeItem, runUpgradeItemTest | Teste e modificação locais | T | modificar com diferenças em attrs. O teste local não concede o item alterado | Pessoal | Integrado |
| inventoryUI.js • moveInventoryItem | Arraste ou movimento parcial | T | mover verifica versão, disponibilidade e capacidade. Divisão conserva atributos, pai, versão, quantidades e UUID derivado | Pessoal | Integrado |
| inventoryUI.js • moveRegisteredStack | mover_pilha com opção de fusão e fallback de item sem versão | C | operar_equipamento, sem fallback local sob proteção | Equipamento | Integrado |
| inventoryUI.js • toggleEquip | Alterava equipped, equipamento solto e montaria | P | equipar ou desequipar, unidade de montaria isolada, slot vago e alforje vazio na troca | Pessoal | Integrado |
| inventoryUI.js • toggleEquip, moveInventoryItem | Substituição de montaria | P | Em T separar unidade solta com mover. Em C usar mover_pilha elegível para outro recipiente. Esvaziar, desequipar, conferir nova unidade e só então equipar | Pessoal por etapa ou Equipamento para divisão em C | Substituição em etapas. Formato ambíguo requer conciliação |
| inventoryUI.js • installScopeOnWeapon | Vínculo exclusivo de luneta | P | gerenciar_acoplamento_luneta_ficha e guarda de mudança de metadados. Vínculo reconhecido pode ser usado. Desacoplamento e transferência implícitos recusados | ID de instalação e foto, reler após falha | Restrição legítima COM-13. Sem conversão de acessórios desconhecidos |
| inventoryUI.js • executeConfirmedWeaponRoll | Baixa local sem protocolo individual | T sem 6B ativo | disparar valida versão, disponibilidade, modalidade e contexto. O ramo confirmedShot evita nova baixa | Pessoal e ataque igual a op | Integrado para o débito |
| inventoryUI.js • executeConfirmedWeaponRoll | Consumo de mira ativa | T sem 6B ativo | Mesmo disparar consome a geração e registra o dado e a elevação do servidor. Replay ou consulta sem rolar localmente | Pessoal, último recibo por ficha | Integrado para mira e munição. Rolagem local separada |
| individual6B.js • consumeForIndividualAttack, commandIndividual6B | COM-16, COM-21, recibo e turno | P com 6B | operar_6b_individual, sem novo débito local, combate automatizado mantém o controlador específico | Cilindro | Integrado |
| inventoryUI.js • renderFichaEquippedItems e individual6B.js • reloadSheetCartridge | Recarga aderente, inclusive por cartucho | C | recarregar_arma_ficha, custos e interrupções históricos | Cilindro | Integrado |
| inventoryUI.js • renderFichaEquippedItems, individual6B.js • reloadSheetCartridge | Recarga tradicional | T com ou sem 6B | recarregar com versão e contexto. Livre, orçamento ou parecer independente. Abandono não devolve custo | Pessoal, UUID da recarga e avanço esperado | Integrado para modelos reconhecidos |
| inventoryUI.js • renderFichaEquippedItems | Recarga local pela regra do item | Avulsa | Guardas históricas de avulsa e edição | Local | Preservado por estar fora do regime protegido |
| stashPanel.js • inventory, requests | Sem painel tradicional de custódia pessoal | T | retirar, repor, oferecer, aceitar, cancelar. Consumo a zero não equivale a retirada | Pessoal | Integrado |
| attackReview.js • controlesEquipamento, submit | Painel COM-21, retirada, consumo, reposição, reconhecimento, oferta, aceite e melhoria excepcional | C | operar_equipamento. Releitura do titular, cancelamento da oferta pelo painel B | Equipamento e Pessoal no cancelamento | Integrado |
| mesaDeliveries.js • sendCatalogItemToPlayer e catalogModal.js • addToInventory | Emissão do Xerife | P | enviar_item_para_jogador e guarda de A | UUID de entrega por termos em memória, conferir emissão antes de reemitir, falha genérica retém barreira | Integrado |
| mesaDeliveries.js • processMesaDeliveries | Incluir, gravar e depois confirmar entrega | P | receber por ID, origem COM-21 e confirmar_entrega_item na mesma transação candidata | Pessoal | Integrado |
| stashPanel.js • inventory, decide | Exceção financeira e parecer | T | ajuste justificado para recompensa monetária. decidir para ajuste, saque, profissão, fabricação e modificação | Pessoal, motivo e autorização de terceiro | Integrado |
| storage.js • collectState, applyState, saveToStorage e mesaScreen.js • savePlayerInVisit | Foto integral e merge | P | Projeção protegida remota, preservar campos livres e não fundir duas semanas concorrentes de mesmo ordinal em T | Ficha e controle do contador SQL | Integrado. Retreino tem contador compartilhado |
| individual6B.js • display, applyOwnMesaSnapshot e mesaScreen.js • applyStashSnapshot | Reutilização de campos locais durante releitura | P | Releitura de titular sem restaurar campos protegidos locais | Ficha, sem limpar identificador se falhar aplicação | Integrado |
| updateSafety.js • observeFetch, assertSafe | Barreira PLAT-03 | P | Estado do autor é leitura. UUID incerto ou ação ativa ainda bloqueia instalação | Marcador até prova e conciliação | Integrado |
| stashPanel.js • requests, stash.js • personalAction | Progresso e abandono | T | continuar_recarga pelo titular com orçamento ou atestar_recarga pelo Xerife independente. abandonar pelo titular | Pessoal com nova op por parcela e vínculo à primeira. Releitura se mudou o turno | Integrado |
| stash.js • track, finish, reconcileAfterRevocation | Resposta perdida e perda de vínculo | P, autor autenticado | Estado próprio limitado a op e situação. Arquivo local separado após comprovante e ciência | UUID original sem reenvio. Ausência preserva bloqueio | Parcial sem registro consultável |
| inventoryUI.js • normalizeSavedItems, collectInventoryState, ensureWeaponAmmoInitialized | Ausência de carga na projeção | P e leitura histórica | Preserva par explícito e omite os contadores nas listas reconhecidas sem capacidade | Ficha, emissão validada na origem | Integrado para formatos inequívocos |
| Candidata B2 • plat02b_ficha, plat02b_carga | Escrita direta, consumo, compra, entrega, depósito, retirada, troca, divisão, aceite ou reposição | P | Recontar volumes na projeção final. Conferir identidade, capacidade, posição e versões das rotas A, A2, B e COM-21 | Mesma transação da escrita. Conflito exige releitura | Integrado no texto, histórico heterogêneo a ensaiar |

## Limites da classificação

O Xerife com ficha elegível mantém ações pessoais determinísticas, inclusive recarga admitida pelo orçamento. O painel não oferece autorização própria. A limitação sobre pareceres próprios foi decidida pela DEC-PLAT02-14. O cadastro de cargos fica intacto.

O movimento de equipamento vinculado não remove a luneta. Em formato não reconhecido, conservar o par e conferir a instalação e a custódia antes de novo pedido. Não existe conversão geral de acessórios. A ausência de registro após perda de acesso continua impedindo encerramento pelo cliente. O [plano integrado](06-contratos-e-homologacao.md) cobre esses limites.
