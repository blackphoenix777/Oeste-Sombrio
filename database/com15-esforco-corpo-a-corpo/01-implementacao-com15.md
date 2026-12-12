# COM-15 e COM-15A — Esforço no combate corpo a corpo

**COM-15 IMPLEMENTADA — VALIDAÇÃO PENDENTE**

Em **05/12/2026**, o proprietário definiu que o esforço pertence exclusivamente aos personagens dos jogadores em ataques corpo a corpo. A primeira câmara cobre o ataque normal. Cada câmara adicional concede um de esforço. Todos os valores entram uma vez na soma normal do 6B. Esta é a regra vigente no código, no resumo de regras do aplicativo e nos critérios de aceite da tarefa. [Especificação COM-15 no Notion](https://app.notion.com/p/4243320cd131804b950beb5dd2f0b21e) · [Regras distribuídas com a candidata](../../dist/data/regras/regras_combate.json)

## Progressão e resolução

| Valores investidos | Valores de esforço | Dado adicional ao ataque |
|---:|---:|---|
| 1 | 0 | Nenhum |
| 2 | 1 | 1d4 |
| 3 | 2 | 1d6 |
| 4 | 3 | 1d8 |
| 5 | 4 | 1d10 |
| 6 | 5 | 1d12 |

Uma prévia vazia mostra zero e a ficha exige ao menos um valor para confirmar. O motor limita o dado a 1d12. Com os valores 2 e 5, por exemplo, o bônus normal é +7 e há um valor de esforço. Se o d4 mostrar 4, o 6B e o esforço somam +11 ao total comparado à Defesa. A rolagem termina nesse 4. O custo de Atacar continua em uma ação. O dano à vida é de um ponto. O esforço não aplica ferimentos nem bloqueia posições do tambor.

## Abrangência e integração

| Atacante e modalidade | Comportamento |
|---|---|
| Personagem jogador, desarmado ou com arma branca em corpo a corpo | A ficha e o pop-up da mesa aplicam a tabela. A classificação do personagem também vale quando o Xerife usa o pop-up autorizado. |
| Personagem jogador, ataque à distância | Usa o fluxo normal da modalidade, inclusive para arma que também admite uso corpo a corpo. |
| NPC humano ou Veterano | Gasta o 6B normalmente sem dado de esforço, inclusive em ficha completa com Criatura desativado. |
| Criatura, monstro de bestiário, Miniboss ou Boss | Usa seu ataque habitual. Tamanho, composição, origem do 6B e checkbox Criatura não concedem esforço. |

- **Motor.** `calculateMeleeEffort` calcula os valores adicionais, o estágio e o dado. `previewMeleeSelection` valida as posições e calcula a soma normal. Uma seleção elegível inclui a prévia do esforço. `rollMeleeEffort` usa o gerador de dado simples uma única vez quando há dado adicional. [Regras de esforço](../../dist/js/rules/effortRules.js) · [Gerador de dados](../../dist/js/rules/diceRules.js)
- **Ficha e interface.** O próprio seletor do ataque mostra os valores, o bônus normal, a quantidade de valores de esforço e o dado correspondente. `sheetMeleeSelection` lê o estado disponível. `applyCylinderBonuses` compara a seleção exibida com a atual antes da confirmação. Cancelar descarta a prévia. `executeConfirmedWeaponRoll` soma a rolagem de esforço ao total do ataque e mantém o componente da arma separado. [Adaptador da ficha](../../dist/js/meleeEffort.js) · [Seletor](../../dist/js/modal.js) · [Confirmação](../../dist/js/dice.js) · [Ataque da ficha](../../dist/js/inventoryUI.js)
- **Mesa e 6B.** `rollCreatureEntityAttack` distingue o personagem jogador da entidade em cena e conserva a validação e o débito do recurso nos fluxos de NPC já integrados. O 6B Aberto continua a usar versão. O 6B próprio da instância conectada continua a exigir o recibo de consumo. A seleção de esforço do jogador lê somente a ficha individual. [Ataques da mesa](../../dist/js/mesaScreen.js) · [6B do Xerife](../../dist/js/mesaXerife6B.js)
- **Ações.** A barra contextual identifica quem pode usar esforço. O custo provém do contrato de Atacar. A futura resolução pode usar o componente `effortRoll.total` do resultado ao comparar o ataque à Defesa. [Catálogo de ações](../../dist/js/rules/reactionRules.js) · [Turn Tracker](../../dist/js/turnTracker.js)

## Concorrência da ficha individual

A revisão identificou três autoridades distintas na versão 1.4.8.

| Mecanismo existente | Garantia e limite para a COM-15A |
|---|---|
| `consumeCylinderChambers` e salvamento da ficha | Marcam as posições usadas no cliente. A prévia detecta mudanças locais nos valores, indisponibilidade, contexto e seleção. O salvamento remoto do pop-up atualiza `fichas.dados` por ID. Dois clientes com a mesma cópia inicial podem ambos revelar um resultado antes que um deles observe o gasto do outro. |
| `consumir_6b_xerife` e `consumir_6b_instancia` | Validam o recurso correspondente no servidor. A instância oferece versão, identificação de operação e recibo. Nenhuma das duas operações consome uma posição de `fichas.dados` de jogador. |
| `gerenciar_acao_combate` | Serializa o estado da mesa e verifica token, versão da ação e identificador de operação. Seu contrato trata do orçamento de ações e não recebe as posições do 6B da ficha. O débito de ação e o gasto do tambor individual podem, portanto, ter resultados distintos em caso de conflito ou desconexão. |

As verificações locais impedem repetir uma confirmação já observada no mesmo cliente. A exclusão entre clientes da mesma ficha individual e a atomicidade conjunta com o débito da ação **não estão garantidas**. A revisão utilizou apenas código e SQL versionados. [Cilindro](../../dist/js/cylinder.js) · [Salvamento da ficha](../../dist/js/mesaScreen.js) · [RPC de ações](../../supabase/migrations/20261116210603_com05_com08_combat_state_and_actions.sql) · [RPC do Xerife](../../supabase/migrations/20261117151310_xerife_6b_foundation.sql) · [Contrato da instância](../../supabase/migrations/20261118153000_xerife_6b_instance_conflict_pt409.sql)

### Proposta mínima para revisão

Criar uma operação de consumo da ficha individual que receba mesa, ficha, versão esperada do tambor, identificador da operação e índices. Em uma transação, conferir vínculo com a mesa e autorização sobre a ficha, bloquear sua linha, verificar versão, dano, fadiga, disponibilidade e duplicatas e ler os valores do estado persistido. Gravar apenas o consumo, a nova versão e um recibo. A repetição do mesmo identificador e conteúdo recuperaria o recibo. Uma seleção concorrente ou um identificador reutilizado com conteúdo diferente retornaria conflito. O cliente só revelaria a rolagem depois da confirmação.

Os fluxos de renovação e salvamento da ficha precisam respeitar a versão para impedir que um salvamento legado ressuscite posições gastas. O teste de aceite é abrir a mesma ficha em duas sessões sintéticas e confirmar a mesma posição simultaneamente: apenas uma consome e revela o ataque. Repetir após reconexão deve recuperar o mesmo recibo. Para tornar o gasto de ação e do 6B indivisíveis, ambos precisam ser confirmados na mesma transação com o controlador de ações. A proposta aguarda revisão e não foi aplicada.

## Testes e pendências

**Testes preparados — NÃO EXECUTADOS.** Esta execução autorizou edição e inspeção local. [Suíte COM-15A](../../tests/com15-melee-effort.cjs)

| Cobertura preparada | Verificação |
|---|---|
| Progressão e tabela do aplicativo | Zero na prévia, um a seis valores, fronteiras, teto, valores iguais em posições diferentes e máximo do dado sem segunda rolagem |
| Ficha de jogador | Bônus de todas as câmaras, primeiro valor sem dado, ataque desarmado, faca em corpo a corpo e à distância, total final, componente da arma, custo da ação e mira |
| Integridade local | Cancelamento, seleção inválida ou repetida, posição indisponível, prévia obsoleta, ficha somente leitura e repetição da confirmação |
| Mesa e classificação | Pop-up de personagem jogador operado pelo Xerife, NPC em ficha completa, NPC Veterano com 6B próprio, grupos de criatura, monstro e Boss, débito normal e ausência de esforço |
| Contratos remotos simulados | Versão e consumo do 6B Aberto, recibo e repetição da instância, mudança de sessão, permissão e isolamento entre mesas |

Faltam a execução autorizada da suíte, a verificação visual no WebView2 e a regressão direcionada de 6B, Turn Tracker e mira. O cenário de disputa entre dois clientes da ficha individual exige a decisão de persistência descrita acima. A regra de jogo está definida.

## Histórico e escopo

A implementação inicial contou a primeira câmara como esforço e concedeu o dado a NPCs de ficha completa. O relatório original classificou a entrega como parcial. A decisão de 05/12/2026 substituiu essas interpretações e esclareceu o efeito no total comparado à Defesa. O livro integral estava indisponível na primeira execução. A decisão do proprietário encerra aquela pendência normativa.

Trabalho local na branch `feature/com15-com17-attack-preparation`, sobre `6682356`. A execução preservou a versão pública 1.4.8 e ficou restrita à COM-15A, sem migração, acesso aos ambientes do jogo, merge, push ou publicação. [Base da versão 1.4.8](../publicacao-com13-com14/13-7-publicacao-oficial-148.md)
