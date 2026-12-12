# COM-16 — Fadiga, dano e integridade do 6B

**05/12/2026 · Motor de regras e controles do defensor — COM-16 IMPLEMENTADA — VALIDAÇÃO PENDENTE.**

**Integridade transacional do 6B individual — COM-16 PARCIAL — PENDÊNCIA FUNCIONAL OU TÉCNICA.** Há SQL para revisão do consumo e do débito conjunto de um ataque normal. O cliente ainda utiliza o fluxo separado. A candidata está bloqueada para publicação no script oficial e no workflow de release. Todos os testes desta entrega estão **NÃO EXECUTADOS**.

Branch local `feature/com15-com17-attack-preparation`, base `6682356`, versão 1.4.8. A entrega inclui as alterações locais anteriores da COM-15A no mesmo worktree. As mudanças desta etapa são descritas abaixo. A revisão usou a especificação COM-16, o relatório COM-15A, os contratos XER, o código e as migrações versionadas. O livro integral não foi localizado entre as referências consultadas. A regra de esforço esclarecida pelo proprietário em 05/12 continua exclusiva de personagens jogadores em corpo a corpo. [Especificação COM-16](https://app.notion.com/p/4243320cd13180679709c0739f587bea) · [Relatório COM-15/15A](../com15-esforco-corpo-a-corpo/01-implementacao-com15.md) · [Base publicada](../publicacao-com13-com14/13-7-publicacao-oficial-148.md)

## Operações de jogo

| Operação | Entrada e efeito |
|---|---|
| Consumo normal | O seletor de ataque fornece posições disponíveis. A ficha registra as posições gastas em `consumedChambers`. A projeção legada `usedChambers` reúne consumo, feridas e zeros por fadiga. Um gasto mantém a posição fisicamente intacta. |
| Aplicação de fadiga | A partir dos resultados brutos, a cascata desconta primeiro do maior valor positivo elegível. Empate favorece o primeiro índice, na ordem do tambor. Se o valor chega a zero e sobra penalidade, passa ao próximo maior. Feridas são excluídas. Exemplo: em 4, 8, 8 e uma posição ferida, dez níveis produzem 4, 0, 6 e 0. A segunda posição recebe uma ferida por fadiga e perde um ponto de vida. A recuperação de fadiga preserva essa ferida. |
| Aplicação de dano | Cada ponto bloqueia uma posição intacta escolhida pelo defensor. Uma posição gasta ou zerada também pode receber uma ferida. A validação rejeita índices repetidos, inválidos e já feridos. Quando faltam posições, a escolha abrange todas as intactas restantes, como em XER-06. O último bloqueio esgota a vitalidade. |
| Renovação | Reinicia o consumo nas modalidades que admitem nova rolagem. Mantém as feridas e aplica a fadiga prevista pelo contrato. O cilindro individual bloqueia a renovação quando todas as posições estão feridas. Na instância, continuam vigentes a exigência de esgotamento e as regras de XER-06. |
| Recuperação de dano | Libera a posição ferida indicada. O consumo anterior continua registrado. A ficha recalcula a disponibilidade com a fadiga atual. A instância segue o contrato XER, que zera o resultado bruto ferido e permite obter novo valor em uma rolagem posterior. |
| Recuperação de fadiga | A redução do grau recalcula o resultado efetivo a partir dos brutos. Uma posição pode voltar a ter valor enquanto outra continua indisponível por gasto ou ferida. Defesa e Iniciativa usam os resultados efetivos da distribuição. Os resultados brutos permitem reconstruir a penalidade da rolagem. |

A prévia e a validação das posições são determinísticas. Atributos, dados de esforço, dano da arma, críticos e escolha de alvo não participam do cálculo de vitalidade. A condição Confuso guarda sua pendência na própria condição quando exige autodano. Cancelar a escolha permite retomá-la sem repetir o d4.

## Arquivos e contratos

| Camada | Alteração |
|---|---|
| Regras | `applyFatigueTo6BRoll` implementa a cascata. `cumulativeSheetPenalty` reúne os graus de Fatigado, Envenenado e Doente da ficha. `applyFatigueCascadeToInstanceRoll` conserva o formato de saída XER. `eligibleDamageIndices`, `validateDamageChoice`, `consumedSheetIndices` e `changeSheetWound` calculam elegibilidade, consumo e transição de ferida. O contrato de instância reutiliza a validação do defensor. [Fadiga](../../dist/js/rules/fatigueRules.js) · [Vitalidade](../../dist/js/rules/vitalityRules.js) · [Instâncias](../../dist/js/rules/own6BRules.js) · [Exportações](../../dist/js/rules/index.js) |
| Cilindro e ficha | `apply6BDamage(points, indices)` exige escolha explícita. `heal6BDamage(index)` cuida da recuperação. `syncFatigueZeroVisuals`, carga, confirmação da Defesa, renovação e salvamento distinguem as três causas de indisponibilidade. As listas explícitas de consumo e zeros acompanham os campos legados. [Cilindro](../../dist/js/cylinder.js) · [Serialização](../../dist/js/storage.js) |
| Mesa | `refreshSheetFatigue`, `applyEntityWound` e os controles de posição integram fichas e cartões. O modal de escolha XER também atende à pendência de Confuso. Ações de ferida na instância própria exigem versão e resposta da RPC. `syncInstanceDataFromOwn6BState` verifica a identidade da instância e da mesa. [Mesa e controles](../../dist/js/mesaScreen.js) |
| Distribuição | O script local verifica o bloqueio antes do caminho de publicação, inclusive com `-SkipBuild`. O workflow verifica o mesmo arquivo antes de instalar ferramentas e criar o rascunho. [Bloqueio](BLOQUEIO-PUBLICACAO) · [Script](../../scripts/build-release.ps1) · [Workflow](../../.github/workflows/release.yml) |

## Modalidades e autoridade atual

| Entidade | Fonte e autorização |
|---|---|
| Personagem jogador | O titular escolhe a ferida da ficha. O cartão do Xerife não permite escolher a posição de outro jogador. A ficha local continua utilizável. A proteção entre clientes conectados ainda depende da integração descrita abaixo. |
| NPC humano, Veterano, Criatura marcada ou desmarcada, monstro, Miniboss ou Boss com 6B próprio | O estado da instância identifica mesa e instância. O Xerife aplica fadiga e recupera feridas. O defensor autorizado pelo token pode escolher dano pelo modal de instância. Usam-se as RPCs de dano, cura e ajuste de fadiga de XER-06. Os resultados persistidos alimentam a projeção. |
| Entidade que rola pelo 6B Aberto ou Secreto | O ferimento pertence à entidade da cena. Quando não há composição pessoal disponível, o cartão procura a capacidade de vitalidade do status do próprio token na mesa e no mapa ativos. Sem capacidade identificável, a escolha fica indisponível. O caminho de ferida modifica a lista da entidade, sem ler o saldo secreto ou consumir o recurso compartilhado. |
| Clone e molde | O identificador da instância diferencia dois clones. O comando de dano de cena recebe esse identificador. O molde só participa dos fluxos existentes de edição da própria ficha de catálogo. |

O clique repetido com a mesma seleção é recusado por posição já ferida ou fotografia obsoleta. Para a instância própria, a RPC mantém o controle de versão e o recibo XER. A persistência da cena sem 6B próprio segue o salvamento de cena preexistente. Dois editores de uma mesma cena ainda exigem verificação concorrente específica. O bloqueio de publicação abrange essa candidata.

## Proposta de autoridade do 6B individual

O controlador `gerenciar_acao_combate` já autoriza o token e calcula o custo da ação. Os recibos XER identificam cilindros de Xerife ou de instância. Os recibos COM-13/14 têm semântica específica de mira. A proposta conserva `fichas.dados` como saldo e acrescenta **uma tabela privada de recibos** no schema existente `com13_integridade`. Nenhum schema adicional é proposto. O arquivo está fora de `supabase/migrations`. Não foi aplicado. [SQL para revisão](02-proposta-6b-individual.sql)

1. A ficha precisa de adesão administrativa explícita em versão zero, depois de reconciliar a origem de cada posição e a classificação de jogador. Nesta proposta só entram fichas de seis posições com titular e mesa explícitos. Ficha antiga ambígua, ficha avulsa e ficha com vínculo implícito por token ficam fora da adesão. O SQL não inscreve ninguém.
2. O comando recebe mesa, ficha, versão esperada, UUID da operação, tipo e posições. O ataque também exige combate, token, rodada e versão do estado de ação. A ordem de bloqueio do comando é mesa, ficha e, no ataque, token. O servidor confirma `auth.uid()`, vínculo na mesa, titularidade e relação entre token e ficha.
3. A RPC valida as listas persistidas e lê os valores efetivos da ficha bloqueada. O recibo vincula ficha, ator, versão, UUID e pedido. A mesma chamada recupera o resultado confirmado depois de uma resposta perdida. Versão obsoleta, posição indisponível e conteúdo diferente com o mesmo UUID geram conflito.
4. Em combate, a proposta admite apenas o caminho de ataque conjunto. Ele reserva e confirma `atacar` pelo controlador existente e grava o consumo e o recibo na mesma transação. Um erro posterior ao débito deve desfazer também a reserva e o débito. O escopo deste SQL é o ataque normal. Reações e resolução completa dependem de contratos posteriores.
5. A tabela prevê RLS e revogação de privilégios de API. As funções privilegiadas têm `search_path` vazio e objetos qualificados. O arquivo revoga inclusive a execução da nova RPC para os papéis da API. A ativação futura requer revisão explícita dos grants, dos owners, dos triggers concorrentes e da ausência da tabela nas publicações Realtime. [Funções no Supabase](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

### Saves legados e compatibilidade 1.4.8

Os pontos de escrita identificados incluem o cadastro e atualização pela tela inicial, `saveActivePlayerMesaSheet`, `updatePlayerSheetStats`, `saveCustomNpcToSupabase`, `onSheetSavedHook`, desvinculação ao excluir mesa e saves disparados após importação ou entrega de inventário. Há ainda operações SQL que atualizam partes do JSON, como o acoplamento de luneta. Um controle exclusivo do novo botão deixaria esses escritores fora da proteção. [Tela inicial](../../dist/js/homeScreen.js) · [Salvamento](../../dist/js/storage.js) · [Escritores da mesa](../../dist/js/mesaScreen.js) · [Entregas](../../dist/js/mesaDeliveries.js)

O trigger proposto atua na linha inscrita, inclusive em `UPDATE` decorrente de upsert. Um save antigo recebe de volta os campos protegidos da linha atual. O trigger preserva os dados novos de outros campos, como notas, e recompõe o conjunto de condições para reter as que influenciam o 6B. O recibo privado autoriza uma única escrita exata pela RPC na mesma transação. A referência da tabela de recibos impede apagar e recriar a mesma ficha inscrita. Uma mudança de titular ou mesa inscrita precisa de transição própria.

O cliente público 1.4.8 não conhece esse protocolo. Em uma ficha inscrita, ele poderia mostrar localmente uma mudança que o trigger descartou. A inscrição também congelaria edições de composição e buffs protegidos até existirem comandos próprios. Por isso, adesão, ativação e grants ficam pendentes de um caminho de compatibilidade testado. O aplicativo deve mostrar conflito ou exigir sincronização, preservar o UUID de um pedido ainda incerto, reconciliar o recibo depois da reconexão e só revelar o resultado após confirmação.

### Pendências impeditivas de distribuição

- Integrar a RPC aos pontos de consumo conectados da ficha e à confirmação da ação. Atualmente, atacar no cliente ainda pode consumir o tambor e falhar no débito, ou vice-versa. Os caminhos históricos de ação também continuam acessíveis.
- Completar as mutações de fadiga, dano, recuperação e renovação para fichas inscritas sob a mesma versão. A proposta rejeita essas operações. Definir quem solicita dano e como o titular confirma a posição sem conceder a terceiros escrita em sua ficha. A confirmação dividida permanece no escopo da COM-19.
- Reconciliar dados legados e saves simultâneos, inclusive edição de buffs, condições, inventário e mudança de mesa. Definir o ciclo de vida dos recibos e a remoção ou transferência legítima de ficha inscrita. Exercitar a ordem de locks também contra os fluxos históricos que chegam primeiro à linha de ficha.
- Verificar que uma resposta antiga não substitui estado mais recente no cliente. Validar a integração das RPCs e a persistência da cena com duas sessões. Só então revisar a remoção do bloqueio da candidata.

## Ensaios preparados e evidência pendente

**NÃO EXECUTADOS em 05/12/2026.** A autorização desta execução abrangeu inspeção e edição. A revisão do diff é estática. Nenhum aplicativo, build, suíte, Docker ou ambiente remoto do jogo foi iniciado ou acessado para validar a entrega.

| Ensaio | Evidência a obter quando houver autorização |
|---|---|
| Regras puras | Maior valor, cascata, empate, zeros, feridos, dados mistos, perda da última posição, escolha repetida, gasto seguido de ferida e cura, renovação, recuperação de fadiga, Boss e clone, versões obsoletas entre fadiga e consumo ou entre dano e renovação. [Testes de vitalidade](../../tests/com16-vitalidade.cjs) |
| Ficha e interface | Ferida em tambor gasto, cura, save/load, outro jogador, clone, entidade que usa recurso compartilhado, cancelamento e retomada do autodano de Confuso. [Testes de interface](../../tests/gm-tools-ui.cjs) |
| Instância própria | Escolha explícita, falta de confirmação, retomada com RPC simulada e isolamento do segundo Boss. [Regressão XER-06](../../tests/xerife-6b-xer06-instance-combat.cjs) |
| PostgreSQL 17 | Duas conexões gastam a mesma posição, repetição com o mesmo UUID e com pedido alterado, membro alheio e mesa incorreta, save antigo preservando a nota e as feridas, resposta perdida e falha induzida após débito. Os tipos ainda ausentes devem ser recusados. O ensaio requer banco descartável local `com16_teste`, esquema equivalente a 1.4.8 e a proposta carregada. Cria fixtures próprias e usa concessão de execução apenas nesse banco. [Teste transacional](../../tests/com16-integridade-pg17.cjs) |
| Regressões relacionadas existentes | Esforço COM-15A, mira progressiva, Turn Tracker, orçamento de ações, 6B compartilhado e persistência de instâncias. [Esforço](../../tests/com15-melee-effort.cjs) · [Mira](../../tests/com13-progressive-aim-ui.cjs) · [Turn Tracker](../../tests/turn-tracker-ui.cjs) · [Orçamento](../../tests/com05-com06-initiative-budget.cjs) · [Xerife](../../tests/xerife-6b-ui.cjs) · [Instâncias](../../tests/xerife-6b-xer05-instance-persistence.cjs) |

O ensaio positivo de disputa no PostgreSQL entre fadiga e consumo, e entre dano e renovação da ficha individual, depende das quatro transições ainda ausentes. A projeção pura e a recusa desses tipos no SQL de revisão cobrem casos distintos. A futura resolução poderá reutilizar a escolha validada e o recibo autoritativo. Esta execução termina na COM-16.

## Correção do proprietário em 05/12/2026

A interpretação anterior tratava o zero por fadiga como temporário e usava valores brutos para Defesa e Iniciativa. A decisão de 05/12 substitui ambas. A transição registra quanto da fadiga desta rolagem já produziu ferimento. Reabrir a ficha, renderizar um cartão e receber uma projeção não confirmam dano. A doença e o envenenamento continuam compondo a penalidade sem conceder automaticamente o ferimento específico da fadiga. A sincronização da instância exige a revisão SQL preparada fora das migrações. Testes desta correção NÃO EXECUTADOS. [Implementação e limites](../com17-selecao-atacante-alvo/01-implementacao-com17.md)
