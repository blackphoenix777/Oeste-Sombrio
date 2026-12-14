# PLAT-02 | Stash coletivo da mesa

**Auditoria focalizada e planejamento técnico · 14/12/2026 · Para decisão do proprietário**

Referência local de [blackphoenix777/Oeste-Sombrio](https://github.com/blackphoenix777/Oeste-Sombrio/tree/8a82f38fddc10b550ce53809fe8339ae7e0f6c51), branch `main`, commit `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`, versão 1.4.10. Os 39 arquivos oficiais permanecem intactos. A comparação de `dist` e `src-tauri` com a tag 1.4.10 não mostrou diferenças.

Solicita-se ao proprietário aprovar ou ajustar as oito escolhas da seção 7 e a estratégia para mesas sem COM-18 antes de autorizar código. Este documento não define uma versão, uma migração ou uma janela de implantação.

## 1. Diagnóstico focalizado

**Não foi identificado um stash coletivo operacional na base oficial.** A busca nos arquivos versionados por stash, depósito, estoque, inventário compartilhado e equivalentes, seguida da leitura dos caminhos de entrada, movimentação, retirada, salvamento e sincronização, encontrou inventários pessoais, transferências entre fichas, entregas, itens retirados e modelos compartilhados. Nenhum deles oferece um estoque único movimentável por todos os membros da mesa. A existência de itens fora dessas fontes permanece desconhecida.

| Pergunta | O que ocorre na versão publicada |
|---|---|
| Onde e como se carrega o estoque coletivo? | Não foi localizado repositório, campo de mesa, componente de tela ou RPC de carga desse estoque. Há carga do inventário da ficha e consulta de itens retirados por ficha. |
| Quem consulta, insere, retira ou edita? | Não há autorização de stash identificada. O titular atua na própria ficha. O Xerife lê fichas vinculadas e dispõe de operações específicas. Um jogador não recebe, por participar, acesso geral ao inventário alheio. |
| Onde está o comando parecido? | No painel de equipamentos, “Retirar do inventário” e “Repor” atuam no mesmo vínculo de ficha. O registro retirado conserva a referência à ficha. A oferta só transfere após aceite do destinatário especificado. |
| Há escrita direta? | Sim, em `fichas.dados`, além das RPCs especializadas. Não foi encontrada tabela de stash gravável pelo cliente. O catálogo “Criados” compartilha modelos entre fichas, sem saldo por mesa. |
| Como sincroniza e recupera falhas? | Há sinal por revisão, releitura, conciliação de operações de equipamento e reprocessamento de entregas. Não existe protocolo de recuperação de um depósito coletivo identificado. |

O requisito aprovado é **um único estoque por mesa**, separado da carga pessoal. O Xerife atual controla as movimentações dos participantes. A permissão representa presença narrativa e não exige localização automática. Nenhum mapa, personagem ou usuário ganha um estoque independente.

## 2. Evidências e arquitetura atual

As linhas são da revisão acima, salvo indicação de tag. Os nomes JS abaixo são relativos a [dist/js](../../dist/js/), os SQL a [supabase/migrations](../../supabase/migrations/). **M21** designa [20261212013825_com21_consolidacao.sql](../../supabase/migrations/20261212013825_com21_consolidacao.sql) e **A** designa [20261213155349_com22a_a.sql](../../supabase/migrations/20261213155349_com22a_a.sql). A leitura das definições ativas prevalece sobre as propostas históricas.

### 2.1 Cliente, estado e persistência

| Camada | Local e função | Responsabilidade observada |
|---|---|---|
| Frontend e estado | `app.js:1`, `mesaScreen.js:31–56,2361–2368,2818–2821,4334–4340` | Namespace OS, `activeMesaState`, mesa, usuário, papel, ficha e modo de edição. `readAccessibleMesa` usa `listar_mesas_acessiveis` e prevê leitura da mesa. `calculateIsMestre` compara `mestre_id` ao usuário. É estado de apresentação. |
| UI da mesa | `dist/index.html:184–198,265–308`, `mesaScreen.js:4274–4285,4440–4443` | Barra superior, ferramentas do Mestre, Equipamentos, Chat e Fichas. Não há controle coletivo ali. |
| UI da ficha | `dist/index.html:786–875,1596–1609`, `equipment.js:6–46`, `inventoryUI.js:1066–1140,1579,1706–1731,1984–2078` | Áreas de texto, apresentação, barras, seletor de quantidade, renderização e modal de transferência entre recipientes pessoais. |
| Estado e identidade | `inventoryUI.js:101,168–169,2354–2397,2599–2625,3028–3058,3151–3167` | `OS.inventoryItems`, `uid`, `addInventoryItem`, `normalizeSavedItems`, `collectInventoryState`, `applyInventoryState`. Pode gerar ID local para item novo, ausente ou repetido e migrar texto antigo. Não usar essa normalização para corrigir custódia remota. |
| Motor de regras | `rules/volumeRules.js:22–57,125–213,286–393,400–420`, `inventoryUI.js:1401–1556,2264–2327` | Localização, capacidade, sobrecarga, compatibilidade de pilhas, `transferItemStack` e `moveInventoryItem`. Destinos pessoais são solto, mochila e alforje. Vínculos, animais e equipamento podem limitar movimentos. |
| Equipamento e recursos | `inventoryUI.js:211–226,718–804,2225–2261,2406–2451,2871,3077–3131,3399`, `individual6B.js:95–122` | Munição, uso, remoção, equipar, acoplamento de luneta, melhorias e recarga. `moveRegisteredStack` consulta versões e usa RPC. `gerenciar_acoplamento_luneta_ficha` e `recarregar_arma_ficha` têm contratos próprios. |
| Catálogo e criação | `equipCatalog.js:53–124`, `gameData.js:147–227`, `catalogModal.js:506–533,585–652,686`, `cylinder.js:3268–3297,3366–3518` | Catálogo em `dist/data/equip`, modelos de `itens_criados.json`, criação local, compra, pedido de saque, entrega e oficina. `addToInventory` distingue o protocolo remoto da inclusão local. Modelo criado pelo usuário não prova aquisição na mesa. |
| Transferência e entregas | `attackReview.js:71–135,193,228–269`, `mesaDeliveries.js:9–62`, `mesaScreen.js:4570–4573` | Painel de equipamento, reconhecimento, oferta, aceite, consumo, retirada e reposição. Entregas do Mestre têm destinatário, fila, confirmação e nova consulta a cada oito segundos na visita. |
| Persistência pessoal e Tauri | `storage.js:376,966–1029,1133`, `characterManager.js:31–45,92–103`, `src-tauri/src/lib.rs:123–193,239–242` | Coleta de dados, cache local, salvamento agendado, arquivos de personagens e comandos nativos de leitura e gravação. Nenhum arbitramento compartilhado identificado no Rust. |
| Persistência remota | `homeScreen.js:334–348,584–615`, `mesaScreen.js:2639–2650,4321–4332,4763–4869,5067–5088,7186–7192,9369–9372,9560–9603` | Inserção e atualização de fichas, alteração de vínculo, outros escritores de dados completos, fila da visita e editor do Mestre. `saveActiveGmEditedSheet` exclui `player-readonly`. `onSheetSavedHook` separa os contextos e recusa na Home a via de salvamento vinculada ali identificada. |
| Sessão e segurança de gravação | `authSession.js:70–87`, `supabaseClient.js:30`, `updateSafety.js:8–27,41–72,108` | Eventos de autenticação inclusive renovação, observação de requisições e barreira da PLAT-03. Apenas leituras verificadas entram na lista de exceções. Uma reconciliação que escreve é mutação. |
| Realtime | `mesaScreen.js:3752–3889,3911–4015,7982–8004`, `individual6B.js:41–100` | Canal por visita e geração, invalidação de autoridade, reconexão, leituras agrupadas, lista e ficha aberta, `applyOwnMesaSnapshot` e `refreshOwnInventoryReceipt`. O cliente observa sinais e relê dados autorizados. |

### 2.2 Servidor, segurança e contratos

| Evidência | Contrato relevante |
|---|---|
| `20261124200000_com13_aim_legacy_save_integrity.sql:37–42,61` e M21:5–19 | `com13_integridade.inventario` lê o array `dados.inventoryItems` ou retorna array vazio. `usuario_na_mesa` e `bloquear_ator_combate` validam identidade e participação. O segundo bloqueia a mesa sem esperar e, para não mestre, confere o vínculo com bloqueio compartilhado. |
| `20261110105257_shared_turn_tracker.sql:3–15` | `public.mesa_combate_sinais(mesa_id,revisao)`, RLS `combate_sinais_select_membros`. SELECT autenticado limitado a mestre ou membro. |
| `20261111151557_gm_tools_inbox_notes_token_status.sql:6–68,185`, `20261111164149_gm_tools_preserve_legacy_inventory.sql:1–19` | `itens_entregues_pendentes` guarda destinatário, ficha, item, quantidade e entrega. `entregas_leitura` permite Mestre ou destinatário. `enviar_item_para_jogador` e `confirmar_entrega_item` tratam escritas. `preservar_recibos_inventario` pode recolocar item antigo se o novo JSON omitir recibos. |
| M21:195–217 | Registro privado `com13_integridade.equipamentos`, chave (mesa, arma textual), ficha anulável com ON DELETE SET NULL, versão, estado JSON, carregador automático e retirado. `movimentos_equipamento` guarda mesa, op UUID, ator, pedido, resposta, instante e transação. PK (mesa, op, ator), índice único (mesa, op) para ações diferentes de encerrado. RLS e revogações diretas inclusive de service_role. |
| M21:219–350 | `operar_equipamento` exige adesão em `mesas_com18`, valida ação, titular, autoridade, oferta, destinatário, situação e versão. `reconhecer` exige Xerife, fotografia, motivo e identidade não ambígua. Não há ação de stash nessa lista. |
| M21:354–459,497–567,1085–1124,1227–1327 | `com21_municao_confirmada` e `com21_origem_ficha` protegem omissões, identidade, projeção, saldos e origem em ramos distintos. `proteger_transicao_protocolo` considera equipamentos na saída de adesão. `estado_automacao` e `alterar_automacao` administram outro domínio. |
| M21:1141–1218 | `painel_equipamento` consulta ficha própria ou do Xerife autorizado a lê-la, oferece versões, ofertas, recarga, retirados da ficha e histórico limitado. Com operação consulta o recibo do autor. `reconciliar_equipamento` valida o ator e pode **gravar** encerramento se o pedido não consta sob o bloqueio. |
| M21:1479,2125–2202,2204–2217,2262–2423 | `item_catalogo`, `item_emitido`, `preco_catalogo`, sobrecargas de `adquirir_arma_catalogo`, `com21_autorizar_entrega` e `operar_oficio_mesa`. Compra e fabricação emitem identidade quando criam produto. Saque depende de autorização. Desconto, saldo, revisão monetária e recibo pertencem a esses fluxos. |
| M21:805–931,936–942,958–1078,1330–1343,2655–2670,2749 e `20261212013814_com20_reacao_paga.sql:62–72,132–133` | `recargas_em_combate`, `armas_instancia`, `operar_recarga_instancia`, `continuar_recarga`, `abandonar_recarga`, `operar_reliquia`, `entregar_reliquia_ficha` e `intencoes_reacao`. Não confundir vínculo de instância ou reserva de ação com item livre. Ver também `attackPreparation.js:161–183` e `attackResolution.js:3–17,123–166`. |
| M21:2430–2446 e A:32–49,54–75,81–131 | `com22_sinal_equipamento` chama `sinalizar_operacao_mesa` condicionado à COM-18. A verifica vínculos, agrupa revisão por transação e sinaliza mudanças de fichas, membros e Xerife, inclusive por gatilhos diferidos. |
| [Evidência histórica de políticas](../com22a-privacidade-privilegios/evidencias-526dfb.json#L153), [auditoria COM-22A](../com22a-privacidade-privilegios/01-auditoria-focalizada.md#L50), A:27–49 | `Criar ficha própria`, `Deletar apenas ficha própria`, `Editar apenas ficha própria` e `Jogadores leem suas fichas`. Titular escreve a própria ficha. Leitura também pelo Xerife da mesa. A valida vínculo. Um removido ainda pode ser titular da ficha e não ter mais acesso à mesa. |
| `20261214025821_com22a_f1.sql:134–139`, `20261214025824_com22a_f2.sql:84–85`, `20261214112618_com22a_b.sql:29–37` | Manter caminhos protegidos de cadastro e início de sessão, EXECUTE mínimo das seis funções, convite atual UUID `entrar_na_mesa_por_codigo`, legado JSONB restrito `entrar_mesa_por_codigo` e exclusão de fichas da publicação direta. |

### 2.3 Fluxos que precisam coexistir

1. **Ficha.** A visita identifica mesa e papel. A releitura própria aplica uma fotografia apenas no contexto corrente. O formulário trabalha em `OS.inventoryItems`. A representação salva inclui `id, name, qty, group, listId, equipped, storageLocation, upgraded, originalAttrs, attrs` e, conforme o item, slots, vínculos de mira, `ammoCurrent, ammoMax, autoReloadCount`. O texto de inventário é uma projeção ou entrada legada. Em M21:211–216 a projeção comparada é menor que o objeto completo. Não reconstruir o item somente por essa projeção.
2. **Troca de recipiente.** `inventoryUI.js:2320–2326` usa `moveRegisteredStack` no caminho de resolução ativo do jogador, com painel, versões, UUID persistido, `mover_pilha` e releitura. O outro ramo usa o motor local e salvamento da ficha. Nenhum muda o estoque da mesa.
3. **Transferência real entre fichas.** Oferta por titular ou Xerife e aceite do destinatário. M21:237–264,329–336 confere membros, papel atual, fotografias e versões, troca `equipamentos.ficha` e grava os dois arrays. Já `retirar/repor` em M21:265–269,321–328 alterna disponibilidade na mesma ficha. M21:1176 também exige quantidade positiva para mostrar retirados.
4. **Entrega.** O Mestre envia um item a um destinatário. `processMesaDeliveries` consulta pendências e usa INSERT filtrado como aviso. Aplica o ID da entrega, salva `receivedDeliveryIds` com o item e só depois confirma. Em falha mantém a pendência, informa e volta a consultar. Essa sequência não debita um depósito e não oferece atomicidade entre dois estoques.
5. **Falhas e rascunhos.** `savePlayerInVisit` aguarda criação pendente, compara a base com o remoto por campo e condiciona UPDATE a identidade, vínculo e `updated_at`. Conflito conserva o rascunho. `finishPlayerVisit` segura a saída em gravação problemática. `sync` evita aplicar resposta atrasada durante edição, entrega ou escrita e tenta reconectar. São proteções úteis, insuficientes para coordenar dois clientes sem uma decisão transacional no banco.

## 3. Riscos que condicionam a implementação

| Prioridade | Condição documentada | Exigência para liberar |
|---|---|---|
| Crítica | `ficha` pode virar NULL por exclusão. `retirado` também representa retirada individual ou pilha esgotada. | Custódia coletiva explícita e mutuamente exclusiva. Nunca importar por NULL, nome, texto, semelhança ou flag de retirada. |
| Crítica | M21:235,1166,1245,2434 condiciona operação, economia, origem e sinal à adesão. A checagem posterior de itens já registrados em M21:380–396 também precisa ser respeitada. | Provar a proteção em cada modalidade antes de habilitar. Não presumir adesão de nenhuma mesa, ativar combate ou aceitar o cliente local como emissor de origem. |
| Crítica | O titular grava JSON amplo por mais de um caminho. `updated_at` pode vir do cliente. A normalização local pode trocar IDs. | Invariantes no servidor tanto para UPDATE quanto INSERT, upsert, desvinculação, exclusão e retorno de cópia antiga. Recusar restauração de estado sem movimento válido. |
| Alta | Uma lista antiga pode omitir `receivedDeliveryIds`. Um recibo de entrega preservado pelo gatilho pode recompor um item. | Manter recibos intactos, verificar o estado final após todos os gatilhos e impedir reemissão da mesma entrega. |
| Alta | Saldo e primeiro desconto podem depender da existência de itens (M21:1256–1277,2170–2183). | Não permitir que esvaziar a ficha reabra desconto ou que uma retirada seja contabilizada como compra. Resolver o caso de primeira aquisição sem flag antes de liberar, respeitando COM-21. |
| Alta | O painel e a conciliação de equipamentos conhecem recibos de várias ações. Uma nova ação pode aparecer em projeções antigas. | Resposta mínima, escopo por ator, conferência da autoridade atual e revisão das leituras de recibos existentes. |
| Alta | Remoção, troca de Xerife, reconexão e duas telas abertas invalidam permissões ou fotografias. | Revalidar no servidor, descartar respostas tardias e limpar o estoque exibido se perder acesso. |
| Alta | Reservas e consumos podem depender do turno, da ficha, do equipamento ou de uma instância. | Não prometer disponibilidade porque a UI mostra saldo. Validar vínculos e operações em andamento sob os mesmos bloqueios. |

## 4. Arquitetura recomendada, sujeita a aprovação

### 4.1 Estruturas mínimas

**Usar a mesma mesa e o mesmo registro de equipamentos.** A chave continua `(mesa, arma)`. Apesar do nome da coluna, M21 também registra produtos e pilhas. A identidade textual aceita IDs históricos. Não transformar todo ID em UUID. Um UUID de operação identifica a intenção, independentemente da identidade material.

| Elemento proposto | Conteúdo e justificativa |
|---|---|
| Uma linha privada de controle por mesa, nome de trabalho `com13_integridade.stash_controle` | PK/FK da mesa, liberação, versão da autorização e revisão do estoque. A versão de autorização avança a cada transição efetiva, inclusive em bloquear e reabrir. A revisão do estoque avança uma vez por transferência. Ausência de configuração torna a funcionalidade indisponível até provisionamento deliberado. Não representa escolha do estado inicial. |
| Custódia explícita em `equipamentos` | Proposta de indicador privado `em_stash`, inicialmente falso para tudo que já existe. Verdadeiro exige ficha nula, item ativo, quantidade positiva e nenhuma segunda localização. Falso conserva as situações históricas, incluindo órfãos e retirados. Validar correspondência entre linha e array ao fim da transação. Índice parcial por mesa e identidade para listar estoque se o volume justificar. |
| Recibos de `movimentos_equipamento` | Novos tipos explícitos para mudança de acesso, depósito e retirada. Usar pedido canônico e resposta mínima, com versões e referências de linhagem. Sem cópia integral da ficha, credenciais ou campos livres desnecessários. A visão opcional de histórico é projeção autorizada do mesmo registro. |
| Proteção da fotografia pessoal | Reutilizar a versão da linha, guardas de origem, comparação do estado vigente e testemunho de movimento na transação. Para transferências propor uma revisão de custódia reservada por ficha, controlada pelo servidor em `dados`, se a validação por projeção não cobrir os demais campos. Não usar `versao6B` ou `revisaoDinheiro` como contador de estoque. |

**Alternativas examinadas.** Um campo em `public.mesas` evita uma tabela, mas exige provar proteção em todos os updates e projeções da mesa, inclusive edição pelo Mestre e visibilidade no canal. Alterar as colunas publicadas contrariaria o escopo. `mesas_com18` governa adesão e drenagem. `mesa_combate_sinais` é observável e muda por outros motivos. Nenhuma oferece uma fronteira adequada para a permissão. Duplicar itens numa tabela de estoque criaria duas autoridades para o mesmo ID. Usar ficha fictícia violaria as premissas de titularidade. O modelo proposto acrescenta controle de acesso independente e uma nova localização ao registro já existente.

**Mesas sem COM-18.** Recomenda-se separar a proteção de custódia da adesão ao combate. Avaliar extrair verificações comuns e habilitar no servidor o conjunto necessário a toda mesa com stash, preservando os caminhos atuais nas demais. Isso exige controlar também produtores de inventário, inclusão por importação, recebimento, compra, consumo e fabricação. Não basta passar a gravar em `equipamentos` ou aceitar só IDs conhecidos, pois uma cópia local regenerada poderia parecer outro produto. Sem uma origem demonstrável, manter o item na ficha para conciliação explícita. Não retirar as restrições atuais de `operar_equipamento`, nem cadastrar a mesa em COM-18 como atalho.

Uma alternativa inicial é limitar a disponibilidade a mesas com proteção integral previamente comprovada. Isso exclui as demais e requer decisão explícita de alcance. Para atender todas as mesas, recomendo tornar a proteção independente e comprovar ambos os regimes. Se isso exigir mudanças amplas no motor ou na economia, submeter a ampliação antes de implementar. Até lá, sem liberação em mesa incompatível.

### 4.2 Contratos de RPC propostos

Nomes ilustrativos. Sem DDL ou SQL executável. A identidade vem da sessão. Todos os métodos validam mesa e acesso corrente. Não receber ator, papel confiável, preço, saldo, atributos ou inventário substituto.

| Operação | Entrada mínima | Resultado e limite |
|---|---|---|
| `ler_stash` | mesa, revisão conhecida opcional | Estado, versão de acesso, revisão do estoque, capacidades efetivas. Só incluir linhas autorizadas com identidade, versão, quantidade e atributos permitidos. Revalidar antes de retornar “sem mudança”. Distinguir vazio de oculto. |
| `definir_acesso_stash` | mesa, UUID de operação, versão esperada de acesso, valor desejado | Somente Xerife atual. Definir o valor explícito evita inversão por repetição. Retornar estado confirmado e versão. Mesma situação sem mudança não gera segunda transição. |
| `movimentar_stash` | mesa, UUID de operação, direção, ficha, ID textual, quantidade, versão da origem, versão de acesso, referência de fotografia da ficha, destino pessoal e eventual ID/versão de fusão | Uma única transação. Recibo com operação, direção, quantidade efetivada, IDs envolvidos, versões resultantes e revisão. A versão geral serve à releitura. Usar versões por linha para não recusar movimentos independentes sem necessidade. |
| Conciliação de operação | mesa e UUID do próprio ator | Reutilizar o modo recibo de `painel_equipamento` para leitura e `reconciliar_equipamento` somente após comprovar o contrato de encerramento para as novas ações. Revalidar a sessão e a autoridade para revelar detalhes. Prever projeção própria mínima se o contrato atual não comportar a consulta. |
| `listar_movimentos_stash` opcional | mesa, cursor e limite | Apenas se DEC-PLAT02-03 aprovada. Paginação e campos mínimos, sem acesso genérico a pedidos ou respostas anteriores. |

Erros de negócio sugeridos para a interface incluem bloqueado, indisponível, estoque alterado, item comprometido, origem pendente e ficha desatualizada. Mapear recusa de autorização sem indicar a existência de item de outra mesa. Distinguir erros estruturados do servidor, conflito de versão, contenção transitória e falha de transporte. A confirmação exige resposta definitiva de uma transação concluída ou recibo reconciliado.

### 4.3 Transação, conservação e ordem dos bloqueios

1. No cliente, estabilizar a visita e aguardar gravações, entregas, compras e operações pertinentes. Se houver erro ou resultado desconhecido, preservar rascunho e conciliar. Persistir a intenção mínima com UUID antes da requisição. Não debitar nem creditar listas locais de forma definitiva.
2. No servidor, validar sessão, direção, parâmetros e participação inicial. Usar a ordem de `bloquear_ator_combate` em M21:5–18. Mesa por ID com exclusão mútua, depois vínculo do ator quando exigido. Revalidar `mestre_id` e participação dentro da seção protegida. Ler e bloquear a linha de controle da mesma mesa. A mudança de acesso adquire o mesmo bloqueio de mesa.
3. Conferir operação anterior por mesa, autor e UUID **antes** de exigir as versões já consumidas. Autoridade para receber o recibo continua obrigatória. Um bloqueio posterior não desfaz um sucesso anterior. Uma nova tentativa material verifica liberação atual e versão da autorização, inclusive se já houve reabertura.
4. Bloquear a ficha canônica na mesa e confirmar `usuario_id = auth.uid()` na via pessoal. Nenhuma transferência troca titular da ficha. Validar fotografia e vínculo real. Não inferir da presença de token ou do JSON. Para múltiplas linhas, fichas por ID, equipamentos de origem e eventual fusão por chave ordenada, depois dependências pertinentes em ordem estável. Respeitar a ordem das RPCs que já detêm a mesa. Nos caminhos inversos, como salvamento começando pela ficha, manter aquisição sem espera e abortar o conflito. Evitar esperas por interface ou rede dentro da transação.
5. Conferir versão, localização, item único, procedência, quantidade inteira positiva, limite, capacidade e ausência de estouro na soma. Usar o estado completo da origem confiável. Conferir equipamento em uso, dependências de recipiente, luneta e acoplamentos, oferta, intenção de reação, reserva, ação ainda não resolvida, recarga, portador especial e instância. Não soltar vínculos, gastar ações, cancelar recargas ou mover em nome de outro usuário implicitamente. Em situação sem regra aprovada, não executar a transferência.
6. **No depósito**, conferir linha ativa da ficha e uma ocorrência correspondente no array. Debitar exatamente a fração ou retirar a linha inteira. Transferir custódia para o estoque da mesma mesa. **Na retirada**, exigir linha coletiva livre, debitar a fração ou a linha inteira e vincular à ficha do solicitante. Atualizar o array no recipiente pessoal confirmado, sem equipar implicitamente. Usar apenas diferenças sobre a fotografia bloqueada. Revalidar capacidade no servidor antes da retirada.
7. Gravar custódia e versões na ordem exigida pelos gatilhos, atualizar só os campos pertinentes da ficha, preservar recibos e recursos financeiros. Registrar o movimento, a revisão e o sinal na mesma transação. Se uma guarda exigir o recibo corrente, criá-lo antes do UPDATE da ficha, como no fluxo de compra. Conferir o resultado **após** as funções que reescrevem JSON e nas restrições diferidas. Qualquer divergência desfaz tudo, inclusive recibo e sinal.
8. Após confirmação, reler estoque e ficha. Uma falha nessa releitura indica dados em atualização, sem desfazer a confirmação ou oferecer uma segunda retirada.

**Conservação por linhagem.** Antes e depois, quantidade pessoal de todos os portadores mais quantidade coletiva é constante para uma transferência. Contar cada unidade uma vez, sem somar o registro de procedência à sua projeção na ficha. Preservar atributos, modificações, capacidade, munição corrente, contadores e metadados de origem. Remover apenas estado transitório autorizado, como apresentação de última rolagem, conforme precedente em M21:333. Sem mudanças de dinheiro, descontos, recargas ou titularidade.

| Situação | Resultado necessário |
|---|---|
| Linha inteira sem fusão | Mesmo ID e origem, uma única localização, versão incrementada. |
| Divisão autorizada | O restante conserva o ID. Identidade técnica nova somente para a fração, vinculada no recibo à origem, quantidade e versão. Não é nova aquisição. Se um campo indivisível, como carga parcial, não puder ser alocado sem cópia, recusar a divisão e permitir avaliar a linha inteira. |
| União de pilhas | Comparar todas as características relevantes no servidor conforme M21:295–306 e `volumeRules.js:286–303`. Usar a condição segura comum. Não fundir só pelo nome. Travar e versionar destino, conservar o ID do destino e registrar contribuições das origens. Fonte esgotada fica indisponível para reposição. |
| Estado inconsistente | Sem correção silenciosa. Bloquear o item e encaminhar para conciliação. Um item sem ficha pode ser órfão. Um item com quantidade zero não é saldo coletivo. |

### 4.4 Concorrência e recuperação de resposta

| Disputa | Ordem e resultado esperado |
|---|---|
| Dois jogadores querem a última unidade | A primeira transação confirmada consome a unidade. A outra obtém conflito transitório se o bloqueio ainda está ocupado. Após a conclusão, relê sob autorização e recebe indisponibilidade se não resta saldo. Se a primeira abortar, a unidade continua disponível. Ambos atualizam pelo sinal e releitura. |
| Duas operações sobre a mesma pilha | Comparar versão após bloqueio, debitar no máximo o saldo e recusar a intenção antiga. Não reduzir automaticamente a quantidade escolhida. |
| Depósitos ou retiradas de itens diferentes | Serializar por mesa inicialmente para coexistir com COM-21. É um custo de contenção aceito na proposta. Após releitura, operações independentes continuam possíveis. Mesas distintas usam locks distintos. |
| Bloqueio e movimento | Vence a primeira operação que obtém a proteção da mesa e confirma. Bloqueio confirmado primeiro impede o movimento. Movimento confirmado primeiro permanece válido. A UI não anuncia bloqueio até a confirmação. O conflito de lock não equivale a saldo esgotado. |
| Salvamento concorrente ou cliente antigo | Usar escrita condicional e guarda final no banco. Recusar cópia que ressuscita, omite, duplica, altera versão protegida ou muda custódia. Se só outros campos mudaram, reaplicar apenas as alterações independentes do rascunho sobre o inventário atual com confirmação apropriada. Nunca reaplicar automaticamente o array velho. |
| Duplo clique, queda ou encerramento do app | Uma intenção persistida por usuário, mesa, ficha e UUID. Desabilitar o botão durante o envio. Voltar à conciliação na mesma conta, inclusive após reinício. Não criar nova intenção para resolver uma resposta perdida. |

**Idempotência.** Comparar o pedido normalizado completo, incluindo direção, quantidades e versões, com o recibo privado. Mesmo UUID e mesmo pedido confirmado retornam o resultado anterior sem executar novo movimento. Outro ator ou pedido divergente não recebe o recibo alheio. Respeitar a unicidade parcial de M21:205–206, as colisões com `transicoes_automacao` e o encerramento do próprio ator. A existência de um registro encerrado não é sucesso.

- **Rejeitada** quando há erro definitivo sem commit ou encerramento confirmado para o autor. Depois de corrigir e reler, uma intenção nova recebe outro UUID.
- **Confirmada** quando há recibo persistido. Não repetir mesmo se a tela ainda estiver carregando. Limpar a pendência local só depois de reconciliar o resultado e a fotografia corrente.
- **Desconhecida** em caso de timeout, resposta truncada ou consulta ainda sem recibo. Uma consulta vazia pode anteceder a chegada do comando. Manter pendência e permitir verificar. Na conciliação exclusiva, se o comando venceu, devolver o recibo. Se o encerramento venceu, impedir a execução tardia do mesmo UUID. Se houver contenção ou perda de autoridade, manter a incerteza sem revelar dados ou reenviar às cegas. Registrar apenas metadados mínimos locais, sem ficha, segredo ou token.

## 5. Autorização, RLS e privacidade

Matriz **proposta**, considerando configuração válida, sessão autenticada e nenhuma operação incompatível. “Própria” exige também participação atual, ficha vinculada à mesma mesa e acesso liberado. “Condicional” remete às decisões em aberto. Não há papel especial concedido por dado editável da ficha, nome, código da mesa ou identificador fornecido pela interface.

| Papel | Estado | Estoque | Liberar | Bloquear | Depositar | Retirar | Histórico de mesa | Escrita direta no estoque |
|---|---|---|---|---|---|---|---|---|
| Xerife atual | Sim | Sim | Sim | Sim | Condicional 04 | Condicional 04 | Condicional 03 | Não |
| Jogador participante sem ficha válida | Sim | Livre ou 01 | Não | Não | Não | Não | Não | Não |
| Participante titular da ficha | Sim | Livre ou 01 | Não | Não | Própria | Própria | Não | Não |
| Titular sem participação atual | Não | Não | Não | Não | Não | Não | Não | Não |
| Ex-Xerife ainda participante | Como jogador | Como jogador | Não | Não | Própria | Própria | Não | Não |
| Ex-Xerife sem vínculo, removido ou externo | Não | Não | Não | Não | Não | Não | Não | Não |
| Anon ou sessão inválida | Não | Não | Não | Não | Não | Não | Não | Não |
| Serviço administrativo | Sem nova concessão | Sem nova concessão | Não como cliente | Não como cliente | Não | Não | Sem nova concessão | Nenhuma nova permissão |
| Proprietário do banco e operação privilegiada | Conforme privilégio técnico | Conforme privilégio técnico | Fora do fluxo de jogo | Fora do fluxo de jogo | Fora do fluxo de jogo | Fora do fluxo de jogo | Acesso administrativo controlado | Capacidade técnica preexistente, fora do app |

“Livre ou 01” significa visível durante liberação e dependente da DEC-PLAT02-01 durante bloqueio. O recibo mínimo da própria operação é separado da consulta do histórico. Mudança de cargo não mantém direitos antigos. Conferir também contas anônimas do Auth se habilitadas, pois podem assumir o papel authenticated. Aplicar o requisito de identidade legítima além do nome do papel.

- **DEC-08.** Toda transferência altera a custódia do equipamento. Nunca altera `fichas.usuario_id`, atribui ficha a outra conta ou concede UPDATE genérico ao Xerife.
- **Fronteira do servidor.** Manter estruturas internas em esquema não exposto, com RLS defensiva e ACL sem DML para clientes. Preferir entrada pública invocadora e operação interna restrita com privilégio mínimo quando a escrita privada exigir. Se o invocador precisar de USAGE/EXECUTE interno, limitar às funções exatas, validar de novo no núcleo e comprovar que o esquema não é exposto. Não conceder acesso de tabela para facilitar o wrapper. Definir proprietário mínimo, `search_path` vazio e nomes qualificados. Restringir EXECUTE de PUBLIC, anon e concessões diretas ou herdadas desnecessárias na mesma transação. Não confiar em RLS implicitamente dentro de função privilegiada.
- **Controle contra gravação obsoleta.** Validar o estado de custódia em todos os escritores, inclusive caminhos não aderentes, edição local importada e `ON CONFLICT`. Nenhum campo livre do JSON autoriza criar origem. Rejeitar uma cópia que reintroduza item em stash, inclusive por restauração de recibo. Impedir que exclusão ou desvinculação converta um ativo pessoal em coletivo. Separar o destino de itens de ficha excluída da exclusão deliberada da própria mesa. Preservar as regras de cascata e restringir qualquer mudança destrutiva até decisão de ciclo de vida.
- **COM-22A.** Preservar quatro políticas de fichas, privilégios mínimos, oito gatilhos e três funções privadas de A, seis contratos públicos e quinze concessões do conjunto F. Não alterar caminho de Auth, convites, publicação, filtros, replica identity ou tipos de evento. Não usar a chave de serviço no cliente.

### Fundamentação atual consultada em 14/12/2026

A [mudança de exposição da Data API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) e o [guia de proteção da API](https://supabase.com/docs/guides/api/securing-your-api) justificam conferir grants e RLS separadamente, sem inferir configurações de um projeto hospedado. Ver [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) e [funções do banco](https://supabase.com/docs/guides/database/functions) para seleção de papéis, verificações por linha, contexto de execução e proteção do caminho de resolução. A ordem proposta segue [bloqueios explícitos do PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html) e o padrão observado na COM-21.

O [changelog do Supabase](https://supabase.com/changelog.md) inclui [Replay para Broadcast](https://supabase.com/changelog/realtime-replay-ga). Esse recurso não fornece recibo de transação nem garante recomposição de Postgres Changes. A [documentação de Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) registra a limitação de RLS em DELETE. Manter a notificação por revisão evita depender da exposição de linhas privadas excluídas.

## 6. Sincronização e experiência

### 6.1 Reutilização de sinais

O [relatório 17, linhas 113–122](../com22a-privacidade-privilegios/17-implantacao-b.md#L113) documenta nove relações preservadas na publicação. São `eventos_mesa`, `itens_entregues_pendentes`, `mesa_6b_aberto`, `mesa_6b_instancia`, `mesa_combate_sinais`, `mesa_mapa_sinais`, `mesa_token_status`, `mesa_tokens` e `mesas`. Manter `public.fichas` fora da publicação direta. Nenhuma adição é necessária na proposta.

1. Reutilizar `mesa_combate_sinais` com `mesa_id` e `revisao` apenas. Evitar um canal adicional ou o uso de mapa para transportar estoque. O sinal não inclui nomes, fichas, autor, IDs de item, quantidades, motivo ou direção. Escutar INSERT e UPDATE filtrados pela mesa. Nunca sinalizar com DELETE privado.
2. A gravação da ficha passa pelos gatilhos de A. O recibo pode sinalizar por M21 quando há adesão. Para transição de acesso sem alteração de ficha e para o caminho sem adesão, garantir sinal explícito no servidor dentro da mesma transação, usando o agrupamento de A. Verificar **um avanço por transação material** mesmo quando vários produtores atuam. Não atribuir uma transferência a cada sinal. Outras operações também geram revisões. O encerramento técnico de UUID pode gerar aviso adicional pelo mecanismo atual, sem alterar saldo ou revisão própria do stash.
3. Integrar ao `sync` existente. Reler estado na entrada, sinal, retorno de foco, mudança de papel, renovação e reconexão. Reler linhas quando o painel estiver aberto e autorizado. Descartar resposta de outra visita, usuário, mesa ou geração. Coalescer rajadas, registrar nova leitura se o sinal chegar durante a anterior e não regredir revisões. Preservar a sondagem de segurança de 30 segundos do cliente atual. O aviso acelera a convergência, o servidor decide.
4. Atualizar inventário próprio, lista do Mestre e ficha em consulta sem aplicar fotografia sobre formulário sujo. Respeitar `_inventoryRead`, tarefas de entrega, escritas e controles da PLAT-03. Aproveitar a leitura de ficha pela mesa e usar `ler_6b_individual` somente onde o protocolo permitir. Não exigir avanço de `versao6B` para reconhecer uma mudança de estoque.
5. Em troca de Xerife ou remoção, reavaliar permissões em cada RPC. Invalidar a visita antiga e esconder informações cujo acesso acabou. Reconexão, token renovado e reinício não concedem acesso por memória. Em mudança de mapa ou fim de sessão reler a decisão persistida e aplicar apenas a política aprovada em 05. Separar encerramento narrativo de logout.

A DEC-09 segue encerrada somente para UUID e metadados de DELETE de fichas. Os riscos históricos das demais relações, inclusive entregas e chaves de sinais apagados, continuam separados.

### 6.2 Interface sugerida

| Superfície | Proposta |
|---|---|
| Mesa de todos | Acesso “Stash” com indicador textual em `dist/index.html:191–198`, na área comum, fora do contêiner exclusivo do Mestre. Abrir o mesmo painel para os dois papéis. Em largura reduzida, preservar acesso pelo teclado e evitar encobrir o turno. |
| Xerife | Junto de Equipamentos em `mesa-topbar-gm-tools`, mostrar “Liberar Stash” ou “Bloquear Stash” conforme confirmação. Apresentar estado, estoque e histórico se aprovado. Desabilitar a troca durante o envio, sem antecipar o resultado. |
| Jogador | No painel, distinguir “Minha ficha” de “Estoque da mesa”. Atalho na aba Equipamentos, ao lado das ações de inventário. Selecionar item, quantidade e destino. Confirmar direção, nome, quantidade e recipiente. Não oferecer depósito a partir de ficha alheia, de cena ou avulsa. |
| Estados e conflitos | “Consultando acesso…”, “Bloqueado pelo Xerife”, “Liberado”, “Estoque vazio”, “Sem conexão”, “Verificando operação…” e “Outra pessoa retirou a última unidade”. Mostrar “Atualizar” ou “Verificar operação” conforme o caso. Uma leitura negada nunca aparece como estoque vazio. |

Usar o padrão de `dist/style.css:1778–1791,2706,4609,5710–5717,5932–5949`, botões e listas atuais. Reutilizar a apresentação de itens e quantidade de `inventoryUI.js`, sem acoplar o painel à mutação dos recipientes pessoais. Rótulos acessíveis, foco inicial e devolvido ao botão, navegação por teclado, contraste e estado por texto além de cor. Anunciar resultados com região viva. Escape fecha a apresentação sem cancelar uma transação já enviada. A intenção pendente sobrevive ao fechamento. Tratar nomes e detalhes como texto e não exibir campos privados do JSON.

## 7. Decisões do proprietário

**Todas as alternativas abaixo permanecem pendentes.** As recomendações permitem avaliar custo e efeito. Não representam comportamento aprovado.

| Decisão | Alternativas, vantagens e custos | Recomendação para aprovação |
|---|---|---|
| DEC-PLAT02-01 · Consultar bloqueado | Estoque visível permite planejamento, mas expõe conteúdo fora do local narrativo. Oculto restringe informação e exige nova leitura na abertura. | Mostrar somente o estado aos jogadores enquanto bloqueado. Xerife vê o estoque. Descartar cópias visuais antigas na mudança. |
| DEC-PLAT02-02 · Estado inicial | Aberto reduz uma ação inicial, mas pode liberar sem presença narrativa. Bloqueado exige ação consciente. Mesas existentes podem precisar de conciliação. | Novas mesas bloqueadas. Existentes indisponíveis durante conferência e bloqueadas após ativação autorizada, sem importação automática. |
| DEC-PLAT02-03 · Histórico | Só recibos reduz exposição. Histórico do Xerife ajuda a resolver disputas, mas requer retenção, acesso e privacidade definidos. | Oferecer ao Xerife vigente consulta paginada com responsável, item, quantidade, direção e horário do servidor. Aprovar prazo e tratamento de ex-membros antes de exibir. Não apagar a proteção de repetição ao ocultar histórico. |
| DEC-PLAT02-04 · Xerife bloqueado | Poder de movimentação excepcional agiliza administração, mas exige origem, destino, justificativa e trilha específica. Limite igual evita confusão de papéis. | Permitir consultar e mudar acesso. Sem movimentação excepcional bloqueado. Se o Xerife puder atuar como titular quando aberto, exigir os mesmos vínculos e ficha própria. Nunca usar ficha fictícia. |
| DEC-PLAT02-05 · Validade | Até bloqueio manual é simples, com risco de esquecimento. Bloqueio automático em transições aproxima a narrativa, mas exige identificar os eventos autoritativos e tratar concorrência. | Persistir em reconexão, renovação e reinício. Propor novo bloqueio na troca de Xerife, mudança efetiva de mapa dos jogadores e encerramento narrativo confirmado. Distinguir visualização de mapa pelo Mestre. Sem expiração ou temporizador definido nesta etapa. |
| DEC-PLAT02-06 · Combate | Permitir facilita logística, mas cria riscos de economia de ações, recargas, reservas e equipamento comprometido. Suspender simplifica integridade e limita escolhas táticas. | Suspender movimentação durante combate ativo até decidir custos e exceções. Fora dele, respeitar operações pendentes. Não criar custos de ação. |
| DEC-PLAT02-07 · Offline | Fila local favorece continuidade, mas pode executar intenção antiga em contexto diferente. Somente online exige conectividade e reduz ambiguidades. | Nenhum movimento ou troca de acesso offline. Preservar intenção já enviada para consulta posterior, sem fila de novas ordens ou repetição cega. |
| DEC-PLAT02-08 · Estoque existente | Começar vazio é simples se comprovada ausência de fonte anterior. Importar dados ambíguos pode duplicar ou apropriar itens de terceiros. Conciliação assistida custa mais, mas preserva origem. | Fazer levantamento autorizado antes da ativação. Se não houver fonte, iniciar vazio. Se houver, mapear IDs e quantidades por mesa, congelar apenas a fonte em migração, reconciliar e conferir totais. Casos ambíguos ficam isolados até decisão. Nunca converter automaticamente itens retirados, órfãos, modelos ou entregas. |

## 8. Clientes antigos e transição

Comparação estática das tags locais, com linhas relativas a `dist/js` na respectiva versão. Nenhuma das três tem uma chamada identificada para estoque coletivo, controle de acesso ou transferência de stash.

| Tag e revisão | Evidência | Consequência |
|---|---|---|
| 1.4.8 · `cc11a182` | `mesaScreen.js:3788–3794,4619–4651` escuta UPDATE de fichas e salva estado completo filtrado por ID. `inventoryUI.js:2146`, `catalogModal.js:600` e `mesaDeliveries.js:9` mostram operações pessoais e entregas. | Não conhece bloqueio e tem maior risco de fotografia antiga. Não depender da assinatura direta de fichas após B. |
| 1.4.9 · `08a41c59` | `mesaScreen.js:3924,3967,4686–4735` usa sinais, releitura e condição de atualização. `inventoryUI.js:2213–2245`, `attackReview.js:228`, `catalogModal.js:614,652` combinam RPCs e caminhos locais. | Há proteção adicional, mas nenhuma interpretação de custódia coletiva. A sincronização pode ficar incompleta e a condição do cliente não substitui a guarda do banco. |
| 1.4.10 · `b2dbc5a4` | `mesaScreen.js:3920–4015,4763–4869`, `homeScreen.js:584–615`, `inventoryUI.js:2320–2326` e `updateSafety.js:41–72`. | Melhor reconciliação de contexto e gravações. Ainda escreve a ficha e executa rotas de equipamento sem conhecer stash. |

**Limite da compatibilidade.** Um cliente antigo desconhece o estado bloqueado e continua a poder solicitar operações pessoais legítimas. Não há um depósito oficial anterior identificado que ele possa editar diretamente. Um novo contrato só será seguro se negar no servidor qualquer tentativa de usar a custódia coletiva por `repor`, reconhecimento, consumo, fusão, oferta antiga, entrega repetida, importação, edição em lote, RPC de recurso ou salvamento integral. Uma oferta antiga deve perder validade ao mudar a versão, inclusive após ida e volta do mesmo item. Verificar ausência de saídas indiretas no painel, nos recibos e nas leituras por titularidade. Não confiar no número de versão informado pelo cliente.

Não anunciar suporte integral, atualização obrigatória ou fim de suporte. O aviso prévio sobre a 1.4.10 não comprova adoção. A distribuição automática documentada para essa versão é exclusiva de NSIS. MSI e instalações desconhecidas não devem ser tratadas como atualizadas.

## 9. Plano de implementação, implantação e recuperação

Quatro blocos futuros, com autorização própria. Reutilizar o [encerramento da COM-22A](../com22a-privacidade-privilegios/18-encerramento-com22a.md), o [mapa de 39 unidades](../com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv) e as evidências de COM-21 e PLAT-03. Sem auditorias gerais repetidas.

| Bloco | Escopo futuro | Condição de saída |
|---|---|---|
| 1 · Autoridade e modelo | Resolver 01–08, escopo de adesão, requisitos de procedência e destino de casos históricos. Desenhar controle, custódia e permissões. Inventariar escritores e confirmar dependências antes de redigir migração. | Modelo de estados mutuamente exclusivos, contratos, ordem de locks e plano de conversão aprovados. |
| 2 · Transferências | Implementar no servidor o movimento atômico e recibos, limites de pilha, validações em todos os escritores e prevenção de reintrodução de item. | Conservação, reversão de falha, concorrência, autorização e gravação obsoleta comprovadas em ambiente descartável. |
| 3 · Sincronização e UI | Integrar nova leitura e comandos à visita existente, canal, fila de salvamento, barreira do atualizador e tela de equipamentos. | Atualização entre participantes, reconexão, acessibilidade e recuperação de resposta perdida comprovadas. |
| 4 · Homologação e preparação | Executar a matriz compartilhada, ensaiar transição e contingência, preparar documentação de distribuição. | Evidências sanitizadas, parecer para cada modo de mesa e autorização separada para qualquer implantação e publicação. |

**Sequência proposta para uma implantação futura.** Confirmar a linha de base então vigente, inclusive os nove timestamps conciliados. Fazer cópia protegida e ensaiar restauração isolada. Medir e classificar fontes anteriores sem registrar conteúdo privado. Aplicar apenas unidades novas e versionadas após aprovação. Primeiro disponibilizar as guardas em modo indisponível para movimentação. Validar as rotas históricas com clientes sintéticos. Preparar o cliente compatível. Só ativar por etapas depois de verificar procedência, autorização e conservação na mesa elegível. Disponibilidade técnica por mesa e liberação narrativa pelo Xerife são decisões distintas. Nenhuma alteração das 39 migrações ou da versão pública atual faz parte deste plano.

**Recuperação.** Antes do commit, reverter toda a transação. Se perder a resposta, determinar o desfecho por recibo e versões antes de repetir. Após commit com divergência, suspender novas movimentações no servidor mantendo os registros e leituras permitidas. Separar falha de exibição de falha de custódia. Conferir IDs, filiação das frações, saldos, revisões e movimentos posteriores. Preparar correção específica e auditável, condicionada às versões ainda válidas e à autorização. Nunca restaurar fotografia antiga sobre movimentos posteriores, apagar recibos de proteção, abrir ACLs, usar duas gravações avulsas, republicar fichas ou desativar Realtime. Reverter o cliente não autoriza remover as guardas do servidor. Não assumir recuperação independente de DPAPI, em outra máquina ou dentro de 60 minutos.

## 10. Matriz de homologação futura

**Todos os 30 cenários estão planejados e não executados.** Futuramente usar duas mesas independentes, dois titulares, Xerife, sucessor, removido, externo e anônimo, com clientes simultâneos e dados sintéticos. Incluir mesa com e sem adesão, estoques conhecidos e pilhas de última unidade. Registrar antes e depois por ID, quantidade, versões, vínculo, recibo, sinais e releitura, com dados sanitizados. Uma negativa deve deixar estoque, ficha e saldo intactos. Uma operação material confirmada deve produzir exatamente um efeito.

| ID | Cenário | Critério objetivo de aprovação futura |
|---|---|---|
| S01 | Provisionamento | Uma única posição coletiva por mesa, sem duplicidade no provisionamento concorrente. Estado e visibilidade conforme 01 e 02. |
| S02 | Liberar | Só Xerife atual confirma a abertura. Participantes observam a versão confirmada e o mesmo estoque. |
| S03 | Bloquear | Fechamento confirmado impede ambas as direções. Uma intenção anterior não atravessa novo ciclo de abertura. |
| S04 | Perfis e permissões | Exercitar toda a matriz, incluindo papéis herdados e chamadas diretas. Sem leitura ou escrita além da política aprovada. |
| S05 | Depósito integral | Sai da ficha e aparece uma vez no coletivo, com mesmo ID, mesma proveniência e versão posterior. |
| S06 | Retirada integral | Sai do coletivo e entra uma vez na ficha correta. Todos os observadores autorizados convergem. |
| S07 | Bloqueado | Depósito e retirada negados mesmo com tela antiga. Visão do estoque e eventual exceção do Mestre seguem 01 e 04. |
| S08 | Última unidade | Duas conexões concorrem. Uma confirmação, um saldo final zero, uma unidade pessoal e segundo usuário informado da indisponibilidade após releitura. |
| S09 | Simultaneidade | Depósitos conjuntos, retiradas distintas e fusões concorrentes conservam soma e versões. Conflitos explícitos são recuperáveis. |
| S10 | Pedido repetido | Duplo clique e reenvio idêntico produzem um recibo material. UUID divergente ou de outro ator não altera o resultado nem revela dados. |
| S11 | Falha transacional | Injetar em laboratório falha após cada escrita e no gatilho diferido. Nenhum saldo, recibo de sucesso, custódia ou sinal parcial. |
| S12 | Resposta perdida | Cortar conexão antes e depois do commit. Conciliar pedido confirmado e encerrado. Pedido tardio encerrado não executa. |
| S13 | Atributos | Comparar objeto completo antes e depois da ida e volta, incluindo melhorias, estado original e vínculos. Só diferenças operacionais aprovadas. |
| S14 | Munição | Saldo, capacidade, contadores e carregador conservados. Nenhuma recarga ou multiplicação de carga implícita ao dividir. |
| S15 | Pilhas | Dividir e fundir quando compatíveis. Rastrear todos os IDs. Recusar frações inválidas, limites excedidos e fusão incompatível. |
| S16 | Isolamento | Identificadores trocados entre duas mesas ou vínculo ausente não revelam existência nem movem itens. |
| S17 | Perda de autoridade | Remover membro e substituir Xerife durante a visita. Perder permissões antigas inclusive no histórico e nas ações pendentes. |
| S18 | Reconexão | Renovar sessão, trocar conta, reiniciar e reinscrever. Descartar respostas da visita anterior e reler sem repetição de movimento. |
| S19 | Sinais | Manter canais funcionais com controles positivos. Uma revisão agrupada por transação material, releitura própria e do Xerife. Sem payload privado. |
| S20 | Clientes antigos | Exercitar contratos reais de 1.4.8, 1.4.9 e 1.4.10. Sem restaurar item, duplicar, contornar bloqueio ou revelar estoque por RPC anterior. |
| S21 | Salvamento desatualizado | Depois da transferência enviar cópia antiga por UPDATE, upsert, Home e editor pertinente. Custódia confirmada permanece e rascunho recuperável. |
| S22 | Corrida de bloqueio | Ensaiar as duas ordens de confirmação e aborto do primeiro pedido. Resultado corresponde à ordem protegida pelo servidor. |
| S23 | COM-21 | Oferta, aceite, reconhecimento, reposição, consumo, entrega sem confirmação, compra, fabricação e desconto preservados. Sem nova emissão por movimentação. |
| S24 | COM-22A | Confirmar quatro políticas, oito gatilhos de A, três funções privadas, seis contratos, quinze concessões e nove relações intactos. Sem evento direto de ficha. |
| S25 | Combate | Validar 06 com equipamento usado, ação reservada, recarga, oportunidade, mira, instância e relíquia. Nenhum gasto ou cancelamento indevido. |
| S26 | Ciclo de acesso | Mudança de mapa do jogador, mera visualização pelo Mestre e fim de sessão seguem 05. Falha de conexão segue 07. |
| S27 | Migração e exclusões | Repetir conversão isolada sem nova emissão. Distinguir órfão, retirado e coletivo. Exclusão e desvinculação não fazem entrada automática. |
| S28 | Histórico e privacidade | Validar projeção, acesso, retenção e troca de responsável conforme 03. Idempotência preservada sem histórico visível. |
| S29 | UI e persistência | Teclado, foco, leitor de tela, tela estreita, dados em carregamento, entrega simultânea e atualização do app com operação pendente. Sem perda de rascunho. |
| S30 | Contingência e modos de adesão | Abertura negada sem proteção suficiente. Ensaiar suspensão, reconciliação e retorno controlado nos modos suportados, sem ativar combate. |

## 11. Limites e parecer técnico

A evidência vem da leitura estática do Git, dos relatórios antigos e da documentação pública. Não foram consultados bancos, dados reais, projetos hospedados ou logs privados. Os relatórios comprovam o alcance anterior, sem garantir ausência de alterações posteriores. A busca não exclui integrações externas, dados informais, campos livres ou recursos fora do repositório. Não há medição de latência, disputa entre sessões, incidência de itens antigos ou acesso efetivo atual. Nenhum cenário da PLAT-02 foi homologado.

**A proposta é tecnicamente viável com condições.** Recomendo aprovar o desenho de um estoque por mesa, custódia explícita no registro COM-21, operações atômicas, recibos e sinais por revisão. A implementação depende das oito decisões, do tratamento de mesas sem proteção integral e de autorização específica. Não há migração definitiva proposta nem autorização para implantação.

## Resumo executivo

O aplicativo já possui os componentes mais caros de reconstruir, incluindo procedência, versões, recibos e releitura autorizada. Falta um local coletivo reconhecido pelo servidor e uma permissão de movimentação governada pelo Xerife. O maior risco é permitir que um salvamento pessoal antigo reponha algo que já passou a outra pessoa.

A recomendação é conservar cada identidade durante a transferência, manter a soma das quantidades e decidir disputas dentro de uma transação por mesa. O próximo passo é o proprietário deliberar sobre as oito opções da seção 7 e sobre a cobertura das mesas sem COM-18. A entrega termina neste planejamento.
