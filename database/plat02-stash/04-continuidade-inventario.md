# PLAT-02 · Continuidade do inventário | Bloco A2

14 de dezembro de 2026 · Ensaio final às 13h47 de Brasília · Versão pública preservada em 1.4.10

**PLAT-02 — BLOCO A2 HOMOLOGADO COM PENDÊNCIAS, GO CONDICIONADO.**

As quatro operações pessoais passaram em PostgreSQL 17.12 sem adesão à COM-18. O servidor também aceitou retirada, reposição, oferta e aceite. A nova camada não exige liberação do estoque coletivo. Na revisão testada, os clientes antigos continuam sem poder gravar inventário arbitrário.

**Alcance do parecer.** Os contratos permitem planejar a integração. Antes de considerar encerrada a homologação integrada, repetir o recorte de autenticação e sinais das duas RPCs com GoTrue e Realtime reais e resolver a reprodução histórica de S24. Antes de habilitar mesas, validar o cliente com versões completas de data, estados pendentes, troca de sessão e fração de dia. Não há autorização de implantação, ativação ou início da interface. S29 segue reservado. A política de exclusão de mesas continua pendente.

## Linha de base e rastreabilidade

| Referência | Identidade |
|---|---|
| Branch local | `feature/plat02-stash-backend` |
| Base oficial e main local | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| HEAD antes do trabalho | `ee5fa2bde583cb171e4dfafd09018310761ff17e` |
| Árvore de supabase/migrations | `58cebb071ae983dd8aec703192e025487041c472` |
| Implementação e adaptadores | `d47115b22156333bbf38a68a0b6208b1345a4111` |
| [A](migracoes-candidatas/A-stash-coletivo.sql) | 48.755 bytes · `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` |
| [A2](migracoes-candidatas/A2-inventario-pessoal.sql) | 32.407 bytes · `2635bd6a7c33811d8a311cb75047cb58533b6b94381ff3a4e0627591a472d4c8` |

O commit documental é identificável por `git log -1 -- database/plat02-stash/04-continuidade-inventario.md`. O [manifesto](04-manifesto-sha256.tsv) cobre as candidatas, adaptadores, evidências, relatório e fontes oficiais pelos bytes dos blobs, excluindo seu próprio conteúdo. O [JSON](04-evidencias-inventario.json) distingue o inventário estrutural antes/depois, as recusas esperadas e 95 registros da execução final. Esses registros incluem grupos de asserções e respostas HTTP. Não representam 95 cenários independentes.

Foram reutilizados [01](01-auditoria-e-planejamento.md), [02](02-implementacao-bloco-a.md), [03](03-homologacao-backend.md), [evidências 03](03-evidencias-backend.json) e [manifesto 03](03-manifesto-sha256.tsv). O resultado histórico de 52 aprovações, 3 reprovações, 3 inconclusivos e 2 casos sem execução permanece registrado na sua revisão. As verificações atuais tratam os pontos afetados, sem somar execuções de escopos diferentes.

A revisão considerou as [mudanças do Supabase](https://supabase.com/changelog.md), a documentação de [funções PostgreSQL](https://supabase.com/docs/guides/database/functions) e de [proteção da API](https://supabase.com/docs/guides/api/securing-your-api). O controle de privilégios foi medido diretamente no clone.

## Falhas e correções

1. **S20, S23 e S30.** A proteção de procedência e a conferência da COM-21 impediam que a fotografia local criasse um item, reduzisse uma pilha ou alterasse atributos. O emissor histórico exigia COM-18. A2 acrescenta comandos pessoais no regime tradicional, com confirmação no banco, sem abrir a gravação livre. Os testes de compra, fabricação, consumo, alteração e contingência estão em [flow.cjs](../../tests/plat02/a2/flow.cjs).
2. **S21 e S23 com COM-18.** Um aceite real devolveu PT409 mesmo com a versão correta. A resposta da oferta perdia `originalAttrs: null` em `jsonb_strip_nulls`. A cláusula de aceite comparava o item completo. A2 altera de forma guardada a definição de `public.operar_equipamento` para guardar o item exato em novas ofertas de mesas provisionadas. A reserva de `plat02_disponivel` reconhece a forma antiga e a integral. A igualdade exigida no aceite continua estrita. Recibo antigo incompatível deve ser cancelado e reemitido após releitura. A regressão conservou o campo nulo, negou o depósito reservado e aceitou a transferência legítima.
3. **Cancelamento e conflito.** A resolução referencia a intenção original. Um índice único por mesa e intenção impede segundo desfecho. A reserva A2 barra alteração de equipamento com oferta válida. Os dois caminhos verificam cancelamento. O depósito após mudança da fotografia invalidou a oferta antiga. Uma tentativa de reutilizar autorização foi recusada.
4. **Ensaio de combate.** A guarda rejeitou a criação direta do estado. O adaptador passou a abrir e encerrar pelo controlador real `gerenciar_combate`. A compra recebeu COMBATE_ATIVO e voltou a funcionar após o encerramento.

## Contratos para o Bloco B

A2 usa `com13_integridade.equipamentos`, `movimentos_equipamento`, os mesmos IDs, o registro de controle do stash e a revisão da COM-22A. A ficha é a projeção. Nenhum segundo inventário, calendário ou livro de movimentações foi criado. A adesão continua explícita. Estar bloqueado ou em pausa não elimina a proteção nem autoriza acessar o estoque. Combate e reservas conservam seus impedimentos.

### Leitura e escrita comuns

- `public.plat02_inventario(p_mesa uuid, p_ficha uuid)` responde com `protegido`. Se verdadeiro, devolve `tradicional`, `atualizada`, itens pessoais com id, nome, versao e retirado, e intenções pendentes visíveis ao titular, destinatário ou Xerife vigente. Pendência não garante validade da versão. Revalidar sempre.
- `public.plat02_pessoal(p_mesa uuid, p_op uuid, p_ficha uuid, p_acao text, p_atualizada timestamptz, p_args jsonb)` recebe UUID estável por intenção e o instante literal lido no servidor. Não arredondar em Date nem fabricar data local. Usar a ficha do solicitante na decisão e a do destinatário no aceite. O servidor compara versões de ambas as pontas.
- A resposta contém op, situacao e campos pertinentes, como item, versao, restante, custo, dias, quantidade, saldo, revisaoDinheiro ou resultado. Só aplicar nova projeção após confirmação e releitura autorizada. Em caso de resposta tardia validar sessão, mesa, ficha e op. `pendente` não concede o equipamento. Um reenvio idêntico pode devolver o recibo inicial da intenção. Consultar o desfecho atual antes de repetir uma ação.
- A indisponibilidade de rede impede nova operação protegida. Guardar somente a referência para conciliar o que já foi enviado. Não criar fila offline. Usar `consultar` com o mesmo op e args vazio. `desconhecido` requer nova consulta, reenvio idêntico ou `encerrar` explícito pelo autor para vedar o pedido tardio. `resolvido` traz desfecho. `encerrar` não cancela uma intenção já registrada. Usar `cancelar` com um novo op nesses casos.
- PT409 exige releitura e conciliação, inclusive OCUPADO, reserva e foto antiga. 42501 requer rever conta, participação ou autoridade. 22023 rejeita parâmetros inválidos. 55000 exige verificar provisão, regime e catálogo. Não transformar falha de consulta em permissão para cair no fluxo antigo.
- Sem proteção, conservar os escritores anteriores. Com COM-18 protegida, usar as RPCs de COM-21, inclusive `adquirir_arma_catalogo`, `operar_oficio_mesa`, `operar_equipamento` e conciliação anterior. A2 admite consulta e cancelamento aplicável, mas recusa compra paralela. Fichas avulsas continuam fora do controle.

| Escritor e fluxo existente | Novo contrato na mesa tradicional provisionada | Confirmação |
|---|---|---|
| catalogModal.js, compra e criação locais | comprar com lista, modelo, quantidade inteira e destino opcional. O servidor pesquisa o catálogo, calcula o débito e emite o ID. | Automática, sem aceitar objeto, preço ou saldo informado. |
| cylinder.js, fabricarLocal | fabricar com lista, modelo, pericia e complementar opcional. | Intenção sem débito. Xerife confirma os requisitos, resultado e dificuldade. |
| inventoryUI.js, reduzir ou remover pilha | consumir com item, versao e quantidade positiva a debitar. | Automática, sem quantidade final do cliente. Zero não permite repor. |
| inventoryUI.js, melhorias | modificar com item, versao e alteracoes parciais de chaves existentes de attrs. | Decisão do Xerife com teste. Mantém ID e originalAttrs. Capacidade atualizada limita a carga existente, sem recarga. |
| Inventário, retirada pessoal e reposição | retirar ou repor com item e versao. | Mesma instância pessoal, sem crédito coletivo. |
| Oferta de personagem e aceite | oferecer com item, versao e destino UUID da ficha. aceitar ou cancelar com intencao. | Titular propõe, destinatário aceita, autor cancela. A oferta abrange a instância inteira. |
| Entregas do Xerife | Manter enviar_item_para_jogador com mesa, ficha, entrega, dados e quantidade. Projetar uma vez pela identidade da entrega e confirmar_entrega_item. | Guardas de A e COM-21 conferem origem e campos. Depósito só depois da confirmação. |
| Recompensa ou correção não determinística | ajuste com valor assinado, motivo e dias adicionais opcionais. | Exige parecer autorizado. Não constitui regra automática de remuneração. |
| Painel de decisões do Xerife | decidir com intencao, resultado, motivo. Em fabricação acrescentar ferramentas, receita, total e dificuldade. Em melhoria informar total e dificuldade. | Recusado encerra sem emissão. A autoridade é conferida na execução. |
| storage.js, salvamento e conciliação | Separar campos livres do estado protegido. Recarregar ficha, versões e recibos antes de salvar sobre estado alterado. | Nenhuma fotografia substitui comando. Consulta de sinal não substitui releitura. |

As apresentações visuais e descritivas fora do estado protegido continuam no editor. Identidade, preço, descrição de catálogo, volumes e campos de carga não são um patch livre de melhoria. A2 não cria comando para recarregar, editar o catálogo, equipar item reservado ou emitir cópia. As restrições de COM-21 e do combate permanecem. Aberturas com recursos não conciliados e itens sem origem devem ser resolvidas explicitamente antes de migrar, sem atribuição automática de saldo.

### Autorização e economia

O servidor grava solicitante, mesa, ficha, instante, parâmetros e intenção. O parecer usa outro UUID e aponta para uma única intenção, sem substituir os termos. O solicitante ainda deve ser titular e membro. O Xerife atual não pode aprovar a própria solicitação. Receitas, ferramentas, circunstâncias do teste e escolha narrativa são atestadas pelo Xerife. O servidor verifica formato, coerência, preço, custo, saldo, quantidade, estado e versões. Não verifica fisicamente a posse de materiais fora da representação do sistema.

Referências locais em [catalogModal.js](../../dist/js/catalogModal.js), [inventoryUI.js](../../dist/js/inventoryUI.js), [cylinder.js](../../dist/js/cylinder.js), [storage.js](../../dist/js/storage.js) e nas regras de [tempo livre](../../dist/data/regras/tempo_livre.json) e [equipamentos](../../dist/data/regras/itens_e_equipamentos.json).

| Regra anterior ou do livro | Resultado observado |
|---|---|
| Primeira compra elegível pela metade apenas na primeira unidade, fora de edição livre | 800 → 799,85 por duas unidades de 0,10. Segunda compra igual → 799,65. Repetição do primeiro UUID sem novo débito. |
| parseItemPrice e preços especiais do catálogo | Formas 50¢ – 5$, 1$ / 10g e X produziram 0,50, 1 e 0. A interpretação segue o primeiro valor do cliente. O catálogo continua sendo a fonte. |
| Fabricação local com material de metade do preço e 1 + piso(preço / 10) dias | Preço 3, material 1,50, um dia, saldo 798,15. Quatro unidades em alquimia ou uma em engenharia. Sem calendário COM-18. |
| Receita reduz a dificuldade em seis. Falha comum admite complemento, falha crítica perde materiais | Dificuldade 10 e total 5 aceitos com receita, recusados sem receita para sucesso. Falha comum sem complemento gastou 1,50 sem emissão, com complemento 3 por quatro unidades. Falha crítica gastou 1,50 sem emitir. |
| Opções críticas do livro sujeitas a parecer | Metade dos materiais deu 0,75. Metade do tempo deu 0,5 dia. O escritor local antigo usa parseInt para dias. O Bloco B deverá preservar a fração, sem arredondá-la silenciosamente. |
| Consumo, oferta, melhoria e recompensa | Sete para cinco unidades. A transferência preservou saldo do destinatário e identidade. Capacidade de jogo de 6 para 8 manteve carga 2. Recompensa autorizada de 3 levou o saldo a 801,15. |

A comparação usa fórmulas do código e exemplos medidos no servidor. O SQL usa numeric com arredondamento monetário. Não houve comparação exaustiva de arredondamento binário JavaScript em todas as combinações nem execução do aplicativo. O comando de fabricação mantém a regra de custo e tempo, deslocando a confirmação para a transação do parecer. O catálogo e a representação canônica da COM-21 delimitam os modelos aceitos.

## Validação e limites

### Ambiente e segurança

O Docker Desktop já estava em `stopping` no início. O pedido normal de início indicou que o Desktop já estava em execução. A API de contêineres continuou respondendo HTTP 500 na nova tentativa. Não houve encerramento forçado, reinício de WSL ou criação de contêiner, volume ou rede. O serviço permaneceu no estado inicial. A conferência de acesso ao Daybreak confirmou GitHub disponível. A ação de varredura integrada ali requer o repositório remoto e não alcançaria a revisão local. Nenhuma varredura remota foi lançada.

Usamos PostgreSQL portátil 17.12 Windows x64, SCRAM em 127.0.0.1:56492 e PostgREST portátil 16.8 em 127.0.0.1:56493 com libpq apenas no processo. Pacotes verificados e identificados no JSON. Node 24, pg 8.16.3, CLI Supabase 3.2.0. O [roteiro](../../tests/plat02/a2/LEIA-ME.md) descreve as condições de reprodução. Os testes usam contas, mesas, fichas, preços e equipamentos sintéticos derivados do catálogo real. Houve chamadas de rede HTTP reais com JWT sintético local. Não houve cadastro, login, refresh ou WebSocket nesta rodada.

O advisor de segurança retornou `No issues found` no destino local explícito. Os dois contratos novos precisam de SECURITY DEFINER para consultar e atualizar a custódia privada na mesma transação. O caminho de pesquisa está vazio e a função verifica o ator. Foram observadas sete RPCs PLAT-02 executáveis por authenticated, zero por anon e service_role. Nenhum desses três papéis tinha USAGE no esquema privado ou execução dos auxiliares. A consulta de papéis assumíveis não achou outro papel alcançável por SET ROLE nesse clone. Dez tentativas sob session authorization de anon e authenticated, cobrindo escrita direta nos três registros privados e troca para postgres ou service_role, receberam 42501. O contexto do PostgREST recebeu somente os papéis de cliente durante o ensaio HTTP.

O PostgREST devolveu 401 para anon e 403 para externo, membro sem titularidade e sessão com is_anonymous. Todos com 42501. Titular recebeu 200, inclusive na repetição idêntica. Um novo UUID sobre foto antiga recebeu 409 / PT409. Consumo, intenção de fabricação, decisão do Xerife e releitura do item passaram por HTTP. O [adaptador](../../tests/plat02/a2/rest.cjs) não usa serviço hospedado.

### Integridade e concorrência

O bloqueio do ator e da mesa precede controle, fichas em ordem de UUID, participantes e registro do item. As disputas usam NOWAIT onde há risco de ordem inversa. Compra contra salvamento, fabricação contra transferência, consumo contra depósito, modificação contra oferta, retirada contra modificação, autoridade, vínculo e adesão concorrentes produziram OCUPADO no segundo comando. Após o commit do consumo da última unidade não houve depósito. Após a mudança de regime a compra pessoal exigiu COM-21.

Em S11, interrupções diferidas no equipamento, recibo, sinal e ficha anularam a compra. Em cada caso foram comparados equipamentos, ficha, controle, movimentos e sinal completos da mesa. Em S12, a queda antes do commit devolveu desconhecido, depois do commit devolveu confirmado. O timeout 57014 reverteu a transação e permitiu reenvio idêntico. A consulta ao recibo não debitou novamente. Em S19 a revisão SQL foi de 8 para 9, com apenas mesa_id e revisao. A releitura do Xerife coincidiu com a do titular e o externo não viu a ficha.

### Preservação histórica e S24

Os arquivos oficiais 1–36 e 39 foram executados. A estrutura anterior à primeira migração foi sintetizada com o prefixo do ensaio 03. As tentativas das posições 37 e 38 foram revertidas na etapa 0 pelas guardas de handle_new_user e entrar_mesa_por_codigo. O adaptador reproduziu só os efeitos de ACL e search_path extraídos dos blocos originais. Não houve repair, substituição das fontes ou lançamento manual de histórico. O banco é um modelo parcial. As nove correspondências históricas das posições 20–28 não foram renomeadas ou regravadas.

| Unidade oficial | SHA-256 |
|---|---|
| F1 | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` |
| F2 | `3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5` |

[13](../com22a-privacidade-privilegios/13-revisao-f1-f2.md), [14](../com22a-privacidade-privilegios/14-homologacao-f1-f2.md) e os registros sanitizados recuperam contratos e hashes. Não forneceram todas as definições originais de `handle_new_user()`, `rls_auto_enable()`, `is_mestre_da_mesa(uuid)`, `iniciar_nova_sessao_mesa(uuid)` e `entrar_mesa_por_codigo(text)`. A função atual de convite vem da trilha oficial. Uma captura estrutural de Produção dependeria de outra autorização. Não houve acesso a backups ou bancos reais.

A comparação exata do recorte local antes e após A2 deu `b116544fb945ab9edb1b31a8fa9c4d8d1889ff22346b8f551797ab53eaae43cb` nas duas leituras. O digest é interno ao clone. Inclui configuração e ACL de fichas, quatro políticas, oito gatilhos, três funções privadas da COM-22A, seis públicas com quinze concessões, ACLs das duas funções adaptadas e publicação. As nove relações continuaram publicadas, sem public.fichas. DEC-08 e o tratamento da DEC-09 foram preservados. S24 é uma limitação de reprodução histórica. Nenhuma regressão de segurança foi observada nesse recorte.

### Atualização da matriz anterior

| Cenários | Resultado no recorte atual |
|---|---|
| S01–S03, S05–S07, S26 e S28 | Reutilizados os resultados de 03 nos caminhos intactos. Provisionamento, bloqueio, liberação, movimentação e retomada presentes também no fluxo A2. |
| S04, S16, S17 e S27 | APROVADO nas verificações afetadas de ACL, sessão anônima, mesa alheia, revogação e vínculo. Exclusão definitiva de mesa sem mudança. |
| S08–S15 e S22 | APROVADO nas disputas, conservação, versão, idempotência, rollback, atributos e carga ensaiados. Reutilizadas as demais variações de pilhas de 03. |
| S18 e S19 | APROVADO para conciliação SQL e sinal agrupado com releitura. INCONCLUSIVO para Auth e Realtime da revisão A2. A prova anterior continua válida para a revisão de 03. |
| S20 | APROVADO nos dois regimes para contratos de backend e negativas dos escritores incompatíveis. Clientes instalados não ensaiados. |
| S21 e S25 | APROVADO no recorte de fotos antigas, entrega, oferta, item equipado e combate aberto pelo controlador. |
| S23 | APROVADO nos dois regimes, inclusive melhoria, fabricação, consumo, emissão e transferências. |
| S24 | INCONCLUSIVO nos dois regimes pela pré-história parcial. |
| S29 | NÃO EXECUTADO nos dois regimes. Interface futura. |
| S30 | APROVADO no servidor nos dois regimes. Controle sem stash, avulsa, pausa, retorno, adesão e conciliação exercitados. |

## Matriz de aceitação

| ID | Critério | Cenários | Resultado | Evidência |
|---|---|---|---|---|
| A2-01 | Compra sem COM-18 | S20, S23 | APROVADO | 0,15 e 0,20. Preço injetado, catálogo inexistente e insuficiência negados. |
| A2-02 | Fabricação sem COM-18 | S23 | APROVADO | Alquimia, engenharia, ferramentas, receita, falha, complemento e críticos. |
| A2-03 | Consumo sem COM-18 | S08, S15, S23 | APROVADO | 7 → 5 e última unidade. Excesso, reposição de consumido e item coletivo recusados. |
| A2-04 | Modificação sem COM-18 | S13, S14, S23 | APROVADO | Atributo confirmado, original preservado e campo de identidade recusado. |
| A2-05 | Economia | S10, S23, S30 | APROVADO | Amostras de preços, dias, materiais, saldo, recompensa e desconto após adesão. Limite de precisão abaixo. |
| A2-06 | Emissão e procedência | S05, S06, S10, S23 | APROVADO | Emissão única por intenção, aceite sem emissão e entrega repetida sem cópia. |
| A2-07 | Autorização do Xerife | S04, S17, S23 | APROVADO | Ex-Xerife, autoaprovação inclusive do mestre, parecer repetido e foto alterada recusados. |
| A2-08 | Idempotência e recibos | S10, S12 | APROVADO | Consulta, reenvio, conflito, timeout, encerramento e pedido tardio. |
| A2-09 | Atomicidade | S11, S19 | APROVADO | Quatro interrupções diferidas. Comparações completas por mesa. |
| A2-10 | Escritores antigos | S20, S21, S27 | APROVADO | UPDATE, INSERT, UPSERT, vínculo, campos protegidos, saldo e desconto. |
| A2-11 | Ofertas e entregas | S21, S23, S25 | APROVADO | Cancelamento nos dois regimes, aceite com nulo, oferta vencida e reserva. |
| A2-12 | Concorrência | S08, S09, S22 | APROVADO | Oito disputas com segunda sessão, seguidas de commit ou rollback. |
| A2-13 | Mesas COM-18 | S20, S23, S30 | APROVADO | RPCs históricas, fabricação concluída e recusa do caminho econômico alternativo. |
| A2-14 | Sem provisionamento | S20, S30 | APROVADO | Escrita tradicional ou compra COM-21, conforme a adesão. |
| A2-15 | Avulsas | S30 | APROVADO | INSERT e UPDATE de ficha sem mesa no banco. Sem execução nativa. |
| A2-16 | Pausa | S03, S07, S30 | APROVADO | Compra aceita, omissão de inventário negada e retomada. |
| A2-17 | Confirmação online | S12, S18, S30 | APROVADO | Contrato de servidor e HTTP. Perda de resposta reproduzida na conexão SQL. |
| A2-18 | COM-22A | S19, S24 | INCONCLUSIVO | Catálogo local preservado. Faltam equivalência histórica e prova do canal nesta revisão. |
| A2-19 | Contratos de integração | S20, S23, S29 | APROVADO | Assinaturas, parâmetros, erros e conciliação documentados. Sem UI. |
| A2-20 | Base e candidatas | S01, S24, S27 | APROVADO | 39 blobs, candidata A íntegra e A2 separada, sem timestamp. |

**19 aprovados e 1 inconclusivo** no escopo de servidor. A2-17 comprova a exigência de confirmação no backend. Verificar o comportamento offline da interface continua a cargo de S29.

## Limpeza e sequência futura

O processo HTTP foi encerrado e os papéis temporários removidos do autenticador. O clone foi descartado. Antes da parada, o banco base tinha zero usuários sintéticos, zero clones e zero outras sessões de cliente. O PID, o diretório e o executável do PostgreSQL foram conferidos. pg_ctl concluiu a parada smart. As duas portas ficaram sem ouvintes e o diretório privado em F foi removido com os pacotes e segredos. O diretório de trabalho temporário em C foi usado apenas para os adaptadores e a preparação das evidências. Nenhum dado ou perfil do aplicativo oficial foi utilizado.

**Ordem futura sob nova autorização.** Reproduzir as 39 unidades com a estrutura histórica legítima e a conciliação já existente, verificar as precondições de A e os trechos de COM-21 usados nas substituições guardadas. Aplicar A antes de A2. Conferir novamente ACLs, Auth, sinais e versões nos dois regimes. Só depois avaliar a criação das unidades operacionais por CLI e o provisionamento explícito com inventário e economia conciliados. As propostas não têm timestamps definitivos. As 39 migrações, a main e a versão pública permanecem sem alterações.
