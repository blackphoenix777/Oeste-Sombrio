# BL-COM-03 — Integridade e consolidação

**BL-COM-03 PARCIAL — INTEGRIDADE PENDENTE**

Entrega local em 05/12/2026, na branch `feature/com15-com17-attack-preparation`, com base em `6682356`. A candidata continua na versão 1.4.8 com publicação bloqueada. A classificação considera as limitações funcionais descritas abaixo, além dos testes **NÃO EXECUTADOS**.

| Entrega | Estado desta revisão |
| --- | --- |
| COM-15 e COM-15A | O bônus normal soma todos os valores investidos. Em corpo a corpo de personagem de jogador, o primeiro valor serve ao ataque e cada valor adicional avança de 1d4 a 1d12, sem explosão. O dado participa da comparação com a Defesa. |
| COM-16 | Consumo, escolha de Defesa, fadiga, ferimento, cura e renovação da ficha têm comandos de cliente e SQL para revisão. Há reconciliação de respostas incertas. O 6B próprio de instância conserva o controlador XER-06. |
| COM-17 | A preparação permanece local. Selecionar, visualizar, invalidar ou cancelar não chama a RPC de confirmação. O cliente observa a versão do recurso. |
| Integração do bloco | Código preparado para banco local descartável. Persistência de resultados de ataque, fluxos compostos e ensaio de coexistência ainda limitam a distribuição. |

## Contrato e autoridade

| Campo ou estado | Persistência e uso |
| --- | --- |
| `originalChambers`, `resultados_originais` | Resultados de origem. A renovação normal é sorteada no servidor e a resposta pode ser recuperada. |
| `chamber-N`, `resultados` | Projeção efetiva persistida para os clientes. A distribuição utiliza os valores após as penalidades. |
| `consumedChambers`, `consumidos` | Consumo explícito. Pode coexistir com ferimento na mesma posição. |
| `damagedChambers`, `bloqueados` | Posições feridas. O dano convencional registra a escolha do defensor. A aplicação efetiva de fadiga determina a posição que chega a zero e transfere o excedente. |
| `fatigueZeroedChambers`, `zerados_fadiga` | Indisponibilidade temporária. A recuperação de fadiga conserva os ferimentos. |
| `usedChambers`, `usados` | União derivada, mantida para compatibilidade. A reconciliação examina também ferimentos, consumo, zeros e marcas. |
| Condição Fatigado, `fadiga`, `fatigueAbsorbed6B`, `fadiga_absorvida` | Grau atual e parcela já aplicada a ferimentos nesta rolagem. A renovação reinicia a parcela absorvida. |
| `defenseIndices6B`, `hasPerformedInitialReload` | Distribuição física e indicação de primeira carga. A Iniciativa confirmada entra pelo contrato de próxima rodada do Turn Tracker. |
| `versao6B`, `versao`, `versao_cena_6b` | Revisões separadas de ficha, instância e cena. O orçamento de ações permanece no estado de combate. |

## Operações implementadas

A ficha continua sendo a fonte do saldo. A RPC `operar_6b_individual` verifica o usuário autenticado, a titularidade, o vínculo, a modalidade persistida e a revisão esperada. Para ficha sem `mesa_id`, exige token de jogador do titular e recusa vínculo por tokens em mesas distintas. A tabela privada de adesão controla a ativação por mesa. O ensaio prevê zero mesas habilitadas após instalar as propostas.

- **Consumo e ataque ordinário.** `CONSUMO` atende o gasto fora do combate. `ATAQUE` confere mesa, mapa, token, turno, rodada, revisão de combate e ação, seleção e arma. A mesma transação chama o corpo do controlador histórico para reservar e confirmar, grava o 6B e registra o recibo. No ataque à distância contemplado, a munição do item e a recarga automática seguem na escrita da mesma ficha. Um erro posterior desfaz as alterações. Em mesas aderentes, a entrada histórica recusa o débito ordinário isolado do jogador.
- **Vitalidade.** `DANO` e `CURA` recebem as posições do defensor. `CONDICAO` trata aplicação, redução e recuperação de Fatigado, Envenenado e Doente. Somente a fadiga cria ferimentos pela cascata. `RENOVAR` confere esgotamento, rola a composição persistida e considera os buffs identificados de próxima rolagem. `DEFESA` valida três posições distintas.
- **Instâncias.** O SQL revisa inicialização, rolagem, consumo, dano, cura, fadiga e renovação. Vincula repetição a ator, operação, versão e parâmetros. Preserva a separação entre clones. Em mesas sem adesão, o SQL conserva os corpos das funções XER-06 instaladas e lhes dá entradas privadas. A candidata exige confirmação do contrato antes da mutação de uma instância conectada.
- **Cena compartilhada.** O salvamento compara a revisão lida antes de aceitar a cena. Para o ferimento de uma criatura sem 6B próprio, o popup prepara a mudança em cópia e aguarda confirmação vinculada a mesa, mapa, token e instância. Os dados do molde e o saldo Aberto ou Secreto do Xerife não são a fonte de vitalidade. Um espelho incompatível é preservado para conciliação.
- **Reconexão.** O cliente guarda o UUID e os parâmetros antes do envio. O titular pode consultar o recibo por ficha e operação. A resposta de recuperação vem acompanhada da projeção atual. Um pedido incerto é reemitido com a mesma identidade quando necessário. O cliente não autoriza uma nova rolagem a partir de replay. A reconciliação de uma instância usa a operação original e a releitura XER.

A ordem do ataque ordinário é mesa, token, ficha e recibo. O controlador aninhado reutiliza o lock da mesa. As verificações de integridade históricas que partem de token ou ficha e alcançam a mesa usam `NOWAIT`. Uma disputa pode devolver conflito ou indisponibilidade do lock. O cliente deve reler o estado. A ordem foi inspecionada no código e ainda precisa do ensaio entre sessões.

## Integração no aplicativo

| Arquivos | Pontos de integração |
| --- | --- |
| [individual6B.js](../../dist/js/individual6B.js), [main.js](../../dist/js/main.js) | Comandos, diário local por usuário/mesa/ficha, consulta de recibo, reconciliação e aplicação da resposta. |
| [cylinder.js](../../dist/js/cylinder.js), [dice.js](../../dist/js/dice.js), [modal.js](../../dist/js/modal.js) | Consumo do cilindro, perícias, dano e cura, condições, renovação e distribuição da Defesa. A ficha avulsa conserva o motor local. |
| [inventoryUI.js](../../dist/js/inventoryUI.js), [meleeEffort.js](../../dist/js/meleeEffort.js) | Confirmação histórica de arma, verificação da seleção e uso dos valores recebidos da operação. A prévia do esforço continua determinística. |
| [mesaScreen.js](../../dist/js/mesaScreen.js), [storage.js](../../dist/js/storage.js) | Popups, salvamento com comparação da ficha lida, projeções Realtime, revisão do cilindro, CAS de cena e comandos de instância. |
| [own6BRules.js](../../dist/js/rules/own6BRules.js) | Repetição de um identificador local exige parâmetros compatíveis. O ledger local tem retenção limitada e o servidor preserva os recibos de operações remotas. |

O cliente solicita confirmação explícita ao servidor para uma ficha conectada. Indisponibilidade do protocolo aparece como erro. A arma do popup do jogador utiliza o fluxo da ficha. Cenas e fichas usam controles de concorrência próprios. [SQL individual e cena](../com16-fadiga-dano/02-proposta-6b-individual.sql) · [SQL de instâncias](../com17-selecao-atacante-alvo/02-proposta-fadiga-instancia.sql)

## Coexistência, segurança e ciclo de vida

1. **Preparar a implantação.** Revisar as duas propostas e ensaiar sobre uma cópia descartável com os 28 contratos históricos. Verificar no catálogo GRANTs, políticas, proprietários, ordem dos triggers e privilégios efetivos. As propostas utilizam exclusivamente schemas existentes.
2. **Avaliar as fichas da mesa antes da adesão.** A primeira operação concilia a decomposição legada quando existe evidência suficiente. Consumo sobreposto a marcas sem origem, parcela de fadiga desconhecida ou projeção divergente exigem tratamento específico. Uma ficha avulsa continua local. A leitura não cria ferimentos retroativos.
3. **Ativar por mesa com os participantes coordenados.** Somente um operador autorizado pode inscrever a mesa. Na fase inativa, o cliente público conserva os caminhos históricos. Na fase ativa, uma gravação protegida incompatível recebe erro explícito. A aplicação 1.4.8 pode continuar exibindo uma alteração local apesar da recusa no servidor. O ensaio com os dois clientes é condição de liberação.
4. **Preservar edições ordinárias.** A candidata compara os campos alterados com a base lida e usa `updated_at` na escrita da ficha. Campos desconhecidos do documento remoto são preservados nesse caminho. Transferência legítima continua sujeita às políticas preexistentes e ao bloqueio durante combate. Exclusão legítima da ficha remove seus recibos por FK. O novo titular não pode consultar o recibo privado do antigo ator.
5. **Tratar falhas após ativação.** Preservar os recibos e as revisões. Desabilitar a adesão depois das primeiras escritas exige conciliação dos dois formatos. O bloqueio de publicação continua no arquivo [BLOQUEIO-PUBLICACAO](../com16-fadiga-dano/BLOQUEIO-PUBLICACAO), no script oficial e no workflow.

As tabelas privadas têm RLS e privilégios diretos revogados. As RPCs públicas novas têm assinatura explícita, autorização, `search_path` vazio e execução restrita ao papel autenticado. O controlador e os auxiliares internos não ganham acesso público. A consulta de recibo verifica o usuário atual e o vínculo com a mesa. Não foram acrescentadas publicações Realtime nem consultas ao 6B Secreto. A inspeção de fontes não comprova os privilégios efetivos do banco instalado. [Funções no Supabase](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [Changelog](https://supabase.com/changelog.md)

## Procedimento único de validação

**NÃO EXECUTADO.** Em uma execução futura autorizada, disponibilizar PostgreSQL 17 descartável em `127.0.0.1:5432/com16_teste`, com Auth, papéis, as 28 migrações e os pré-requisitos das suítes de interface. A partir da raiz do worktree, executar `node tests/validar-bl-com03.cjs`. O procedimento confere o destino, instala as duas propostas nesse banco, cria fixtures e chama as suítes existentes. Começar com nova cópia descartável para repetir o procedimento. [Procedimento integrado](../../tests/validar-bl-com03.cjs)

| Verificação preparada | Evidência a produzir |
| --- | --- |
| COM-15/15A e COM-17 | Progressão, elegibilidade, valores selecionados, visibilidade, clones, cancelamento e comparação do estado antes e depois da prévia. |
| COM-16 e protocolo cliente | Fadiga efetiva, renovação, ferimento permanente, dano convencional e perda da resposta após commit, com reconciliação do mesmo UUID. |
| PostgreSQL com duas sessões | Disputa pela mesma posição, consumo contra fadiga, dano contra renovação, parâmetros divergentes, versão obsoleta, isolamento e leitura do recibo pelo titular. |
| Rollback e coexistência | Falhas injetadas após débito e após escrita da ficha, preservação do orçamento e dos recibos, recusa de save obsoleto e preservação de campo particular. |
| Cena e XER-06 | Conflito de versão da cena, recusa de outro usuário, clones com fadiga distinta e reprocessamento idempotente. |

## Pendências e limites da entrega

- O ataque ordinário tem o débito conjunto descrito acima. Ataques com mira ativa ou reserva prévia exigem o fluxo específico. O cliente recusa combinações sem contrato conjunto. Reações, oportunidades e efeitos narrativos continuam sob seus controladores. A integração completa desses custos ainda está pendente.
- A rolagem histórica da arma e os efeitos posteriores ocorrem no cliente após o débito. Se a resposta se perder nessa janela, o recibo comprova apenas o consumo. A COM-18 precisará associar o resultado, os dados rolados, o alvo e os efeitos ao mesmo identificador persistido e recuperá-los sem novo sorteio.
- A reconciliação de fichas ou instâncias ambíguas precisa de decisão sobre aqueles registros. Rolagens forçadas e modalidades sem classificação inequívoca permanecem impedidas no caminho conectado. O ensaio precisa cobrir efeitos especiais da renovação, condições compostas, modificadores e salvamentos em duas sessões.
- O salvamento de cena usa revisão da cena inteira. Edições independentes de clones podem entrar em conflito. A operação preserva a versão confirmada e pode exigir que o Xerife reaplique a edição local. Não houve homologação do fluxo de troca de mapa, entrada e saída da mesa com gravações pendentes.
- Permanecem necessárias validação SQL/cliente, revisão de segurança em catálogo e confirmação de coexistência com o binário 1.4.8. Não houve execução de testes, build, SQL no jogo, migração remota, merge, push, tag ou publicação.

Decisões de regras e escopo consultadas no planejamento e nas especificações do bloco. [Planejamento](https://app.notion.com/p/4243320cd13180c1b8a3e6dfdacf48b2) · [COM-15](https://app.notion.com/p/4243320cd131804b950beb5dd2f0b21e) · [COM-16](https://app.notion.com/p/4243320cd13180679709c0739f587bea) · [COM-17](https://app.notion.com/p/4243320cd13180cc9bd3c34ca86a7e29)
