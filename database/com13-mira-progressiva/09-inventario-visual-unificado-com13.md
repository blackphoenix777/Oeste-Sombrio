# COM-13 — Pacote 11.3E — Inventário visual unificado

**24/11/2026 · Implementação local com revisão estática.** A M5 continua com validação operacional pendente e sem aplicação em Homologação.

## Interface

A arma é a linha principal do inventário. Com um vínculo bidirecional 1:1 reconhecido pela regra existente, o nome passa a ser, por exemplo, **Winchester — Luneta Aprimorada**. A linha tem o indicador **Luneta instalada** e abre os detalhes da arma, com uma seção que mostra a descrição, os atributos, a quantidade, o peso cadastrado e o volume da luneta. A representação é utilizada no inventário solto, na mochila, no alforje, no diálogo de transferência e na lista de armas equipadas.

Na ficha equipada, o nome da arma mantém a ação de rolamento pelo ID original. O botão **Detalhes** consulta o componente sem iniciar uma rolagem. A ficha em modo somente leitura também oferece a consulta. Uma instalação bem-sucedida abre os detalhes usando o ID da arma retornado pela RPC, inclusive se uma unidade foi individualizada a partir de uma pilha.

Lunetas desacopladas mantêm sua linha e a instalação explícita nos detalhes, sujeita às restrições anteriores. Vínculos incompletos ou com identidade ambígua não geram uma união visual. Um registro marcado como componente pode ser consultado, com as ações de componente bloqueadas. Nenhuma variante foi adicionada ao catálogo.

## Dados, volume e ações

- A projeção é construída a partir de `getScopeBindingSummaryForSheet` e relaciona os objetos já carregados. O `weaponId`, a identidade da luneta, `attachedWeaponId`, `installedScopeId`, quantidades e atributos continuam nos itens originais. `collectInventoryState`, a serialização de texto legado e a atualização da ficha da mesa continuam recebendo o inventário completo. M1–M5, o contrato de salvamento da M5 e o código público da 1.4.7 estão intactos.
- Peso cadastrado, volume e carga continuam nas duas instâncias. A etiqueta visual mostra o volume do conjunto quando as duas instâncias estão no mesmo local, reutilizando o cálculo existente. Ela não alimenta o cálculo de capacidade. Totais de mochila, alforje e sobrecarga usam os itens reais e contam cada instância segundo as regras existentes. Se um vínculo legado válido apontar para locais diferentes, cada volume continua no container registrado, e os detalhes mostram a localização da luneta quando diverge.
- A linha unificada permite consulta, equipar ou desequipar a arma solta e ações normais de ataque. Os controles de transferência instantânea e descarte ficam ausentes para a arma vinculada. Verificações nas ações também bloqueiam comandos antigos para mover ou remover o conjunto ou a luneta isolada. Equipar pela ficha não retira automaticamente uma arma vinculada de um container. A luneta instalada não oferece ação independente de equipar, aprimorar, transferir ou vender. O inventário atual não possui ação de venda a adaptar. Não há controles para escrever os campos de vínculo.

## Arquivos e inspeção

| Arquivo | Alteração |
| --- | --- |
| [inventoryUI.js](../../dist/js/inventoryUI.js) | Projeção do vínculo, nome e indicador, detalhes, reabertura após instalação e proteção das ações. |
| [style.css](../../dist/style.css) | Quebra do nome combinado em espaços estreitos e acesso ao botão de detalhes em ficha somente leitura. |
| [com13-progressive-aim-ui.cjs](../../tests/com13-progressive-aim-ui.cjs) | Atualização das expectativas de regressão para ocultação, IDs, detalhes, bloqueios e volume. |
| `09-inventario-visual-unificado-com13.md` | Relatório, verificações e pendências. |

A revisão estática acompanhou a filtragem de cada lista, a abertura do modal, a persistência, o cálculo em `volumeRules.js` e a elegibilidade em `aimRules.js`. A verificação de sintaxe analisou o módulo frontend e o arquivo de regressão sem executá-los. `git diff --check` conferiu os arquivos selecionados. O pacote tem um commit local, `feat(com13): unify bound scopes in inventory presentation`. Seu identificador é obtido com `git log -1 --format=%H -- database/com13-mira-progressiva/09-inventario-visual-unificado-com13.md`.

## Pendências

Tauri Dev teve zero inicializações. A suíte UI, regressões automatizadas, PostgreSQL/RLS, Docker, builds e instaladores não foram executados. A verificação visual em janela estreita e em ficha somente leitura, a interação no alforje e a coexistência de clientes ainda exigem execução autorizada. Inventários legados com referências incorretas requerem dados íntegros para aparecer como conjunto. A eventual criação de uma regra explícita de descarte ou transferência do conjunto pertence a outro gate.

Produção e Homologação ficaram sem conexões ou escritas. `main` e o tag `v1.4.7` permanecem intactos. O próximo gate deve incluir a validação operacional da M5 e a matriz legada em ambiente isolado.
