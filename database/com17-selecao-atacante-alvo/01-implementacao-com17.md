# COM-17 — Seleção de atacante e alvo

Entrega local de 05/12/2026 na branch `feature/com15-com17-attack-preparation`, baseada em `6682356`. A versão pública de referência é 1.4.8.

| Frente | Situação |
| --- | --- |
| Correções COM-16 | Implementadas no cliente. A paridade do 6B próprio de instância depende de revisão e validação da proposta SQL. |
| Seleção e prévia | **COM-17 IMPLEMENTADA — VALIDAÇÃO PENDENTE** |
| Integridade transacional | Parcial. As propostas para fichas e instâncias precisam de revisão. A execução de um ataque ainda exige um contrato autoritativo. |
| BL-COM-03 | Validação pendente. Testes preparados e **NÃO EXECUTADOS**, conforme autorização desta execução. |

## Correções da COM-16

A decisão do proprietário de 05/12/2026 determina a Defesa e a Iniciativa pelos resultados efetivos. Para a rolagem 8, 7, 6, 5, 3, 2 com fadiga 3, escolher as três primeiras posições dá Defesa 18 e Iniciativa 10. A escolha identifica posições físicas e conserva a rolagem original. A renovação utiliza o contrato de Iniciativa para a próxima rodada. As modalidades fixas continuam sob as regras operacionais vigentes.

Uma posição zerada pela aplicação efetiva de fadiga recebe um ferimento de um ponto de vida. O excedente segue para o maior valor elegível. Para 8, 6, 4, 3, 2, 1 com fadiga 10, a primeira posição fica ferida e a segunda vale 4. O estado guarda quanto da penalidade já produziu ferimentos naquela rolagem. A recuperação de fadiga preserva a posição ferida. A projeção visual e o carregamento leem o estado confirmado. Veneno e doença conservam suas próprias consequências.

| Arquivos | Responsabilidade |
| --- | --- |
| `dist/js/rules/fatigueRules.js`, `initiativeRules.js` | `projectFatigueTransition` e `distributeEffective6B` separam projeção, ferimentos novos e distribuição. `resolveIndividual6BInitiative` usa a distribuição efetiva. |
| `dist/js/cylinder.js`, `modal.js`, `storage.js` | Rolagem, escolha das posições de Defesa e persistência de `defenseIndices6B` e `fatigueAbsorbed6B`. |
| `dist/js/mesaScreen.js`, `rules/own6BRules.js` | Integração da regra às fichas, popups e comandos de 6B próprio, inclusive ajuste de fadiga e renovação. |
| `dist/data/regras/regras_combate.json` | Regra apresentada no aplicativo. |
| Propostas SQL da COM-16 e desta entrega | Proteção dos campos de fichas individuais e representação da fadiga já absorvida pelo 6B próprio de instância. Propostas fora das migrações oficiais. |

Na proposta de instâncias, inicializar com uma rolagem legada e fadiga positiva exige conciliar a parcela já absorvida. Uma instância existente é lida antes dessa proteção. A recuperação de fichas legadas depende dos dados efetivamente gravados. Na ausência de marca histórica que comprove a causa de um zero, carregar a ficha não deve criar novos ferimentos retroativos. A compatibilidade dos registros legados e das propostas SQL requer validação dedicada. [Relatório COM-16](../com16-fadiga-dano/01-implementacao-com16.md) · [Proposta individual](../com16-fadiga-dano/02-proposta-6b-individual.sql) · [Proposta para instâncias](02-proposta-fadiga-instancia.sql)

## Preparação na mesa

1. Selecione o combatente no mapa ou no Turn Tracker. Na barra contextual, use **Preparar ataque**.
2. Escolha a modalidade e, quando aplicável, a arma equipada ou o ataque fixo identificado na ficha. Armas com mais de uma modalidade apresentam opções distintas.
3. Escolha o alvo entre os tokens visíveis do combate no mapa atual. O controle utiliza o identificador do token e o da entidade para distinguir instâncias, inclusive clones.
4. Marque as posições disponíveis do 6B e confira o custo, os bônus e os impedimentos. A prévia permanece local até cancelamento ou invalidação.

`dist/js/attackPreparation.js` reúne o contexto em `attackContext` e deriva o resultado em `prepareAttack`. `dist/js/attackPreparationUI.js` mantém apenas as escolhas transitórias em `createAttackPreparation`. `dist/js/turnTracker.js` monta o controle na barra e disponibiliza `OS.getPreparedAttackPreview()` para leitura do contexto revalidado. `mesaScreen.js` , `mesaTokenStatus.js` e `mesaXerife6B.js` notificam mudanças da mesa e dos recursos.

A prévia contém mesa, mapa, combate, rodada, turno visível, token e entidade do atacante e do alvo, modalidade, arma, dados de perícia e arma conhecidos, modificadores identificáveis, ações, origem e posições do 6B, soma, esforço, mira, munição, distância, versões disponíveis e motivos de impedimento. Abrir, alterar e cancelar usam somente estado local. A interface não oferece confirmação de ataque.

## Contratos e limites

- O controle parte do token selecionado e da projeção de combate vigente. O acesso à ficha do atacante depende de titularidade e vínculo. O Xerife pode preparar ataques de suas instâncias. A lista de alvos usa apenas tokens visíveis na mesma mesa, mapa e ordem de combate. A prévia omite Defesa privada e dados internos do alvo.
- O orçamento da barra fornece custo, disponibilidade e impedimentos. Oportunidades utilizam a autorização associada ao token-alvo. A aprovação de uma reação que o fluxo vigente já efetivou não autoriza um segundo ataque.
- As origens contempladas são ficha individual, 6B próprio de instância e 6B Aberto. A preparação não busca o 6B Secreto. Posições usadas, bloqueadas ou zeradas ficam indisponíveis.
- A seleção alimenta o cálculo da COM-15A. Todos os valores somam ao bônus normal. Somente valores após o primeiro concedem esforço a um personagem de jogador em corpo a corpo, até 1d12 sem explosão. A mira usa o estado das COM-13/14 e seus vínculos de arma, modalidade, alvo e luneta.
- A distância usa a grade de 1,5 m do mapa. Um alcance expresso em metros e quadrículas com medidas divergentes também exige avaliação do Xerife. O alcance desconhecido fica pendente de avaliação do Xerife. Cobertura, obstáculos e linha de visão permanecem sob decisão de mesa. A seleção conservadora exclui o próprio combatente e pares da mesma categoria de proprietário sem contrato de hostilidade. Categorias distintas, por si sós, também não comprovam hostilidade.
- Ataques fixos precisam de vínculo com uma modalidade da ficha. Habilidades especiais identificadas sem contrato ficam pendentes. Nenhum resultado especial é inferido pelo nome de arma ou habilidade.

## Invalidação e segurança

O controle refaz a leitura ao editar e ao consultar a prévia. Compara mesa, mapa, combate, rodada, turno visível, versões, autorização, alvos, posições, opções e recursos relevantes. Mudanças observadas pelo mapa, barra ou Realtime descartam a preparação incompatível e informam o motivo. Perda da conexão invalida a preparação. Cancelar elimina a seleção transitória.

A COM-18 precisará reler o estado autoritativo, conferir identidade e visibilidade, ações e reação, validar as versões e garantir idempotência antes de qualquer débito ou rolagem. A prévia local não é uma credencial. A integridade entre ficha individual, 6B e orçamento de ação continua pendente. O bloqueio da candidata permanece no script de publicação e no workflow GitHub. Não houve alteração remota nem ativação das RPCs propostas.

## Verificações preparadas

| Arquivo em `tests/` | Cobertura preparada | Execução |
| --- | --- | --- |
| `com17-attack-preparation.cjs` | Titularidade, visibilidade, mesa e tokens distintos, modos de ataque, recursos, esforço, mira, munição, distância, oportunidades, invalidação e cancelamento. Compara o estado de entrada antes e depois da preparação. | **NÃO EXECUTADO** |
| `com16-vitalidade.cjs` | Valores efetivos, distribuição, fadiga em cascata, ferimento permanente, recuperação e reprocessamento. | **NÃO EXECUTADO** |
| `xerife-6b-xer06-instance-combat.cjs` | Regressão dos contratos de 6B próprio e das consequências da fadiga por instância. | **NÃO EXECUTADO** |

Faltam a execução autorizada das suítes, a verificação da interface com duas sessões e a validação local das propostas transacionais e dos dados legados. Não houve build, execução do aplicativo, homologação ou publicação.

Referências de planejamento e decisões vigentes em 05/12/2026. [Planejamento do bloco](https://app.notion.com/p/4243320cd13180c1b8a3e6dfdacf48b2) · [COM-16](https://app.notion.com/p/4243320cd13180679709c0739f587bea) · [COM-17](https://app.notion.com/p/4243320cd13180cc9bd3c34ca86a7e29) · [Relatório COM-15 e COM-15A](../com15-esforco-corpo-a-corpo/01-implementacao-com15.md)
