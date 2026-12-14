# Oeste Sombrio • PLAT-02 • Bloco B

14 de dezembro de 2026 · Implementação local e revisão estática

**PLAT-02 — BLOCO B IMPLEMENTADO COM PENDÊNCIAS.**

O cliente ganhou o painel de depósito, os fluxos pessoais protegidos e a conciliação de pedidos. Há limitações no combate tradicional e na profissão. A homologação funcional desta revisão permanece **NÃO EXECUTADA**. O material não está liberado para Produção.

[Inventário dos escritores](05-escritores.md) · [Contratos e plano integrado](05-contratos-e-homologacao.md) · [Manifesto SHA-256](05-manifesto-sha256.tsv) · [Complemento SQL](migracoes-candidatas/B-integracao.sql)

## Base e integridade

A worktree `plat02-stash-backend/Oeste-Sombrio` iniciou limpa em `feature/plat02-stash-backend`. Identidades locais resolvidas antes das edições e preservadas na trilha Git.

| Referência | Identificador |
|---|---|
| main, versão pública de referência 1.4.10 | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| Árvore de supabase/migrations antes e após a implementação, 39 migrações | `58cebb071ae983dd8aec703192e025487041c472` |
| Implementação A2 | `d47115b22156333bbf38a68a0b6208b1345a4111` |
| Base documental | `9389b64908da70f286345eddfb033453ba119bdb` |
| Implementação B | `e2a532837e4bdca2b0db6b8279809c36bfa021e0` |
| Árvore da implementação B | `c5ffc85b81a0870cda206081e8c3173f2dceaa54` |

O commit documental é o que introduz este relatório e o manifesto, identificado por `git log -1 --diff-filter=A -- database/plat02-stash/05-implementacao-bloco-b.md`. O manifesto cobre os arquivos da implementação, as duas fontes e os três documentos desta entrega por bytes dos blobs Git, sem autorreferência. Em checkouts Windows, arquivos de dist podem ter CRLF no disco e LF no índice.

| Candidata em migracoes-candidatas | Bytes | SHA-256 |
|---|---:|---|
| A-stash-coletivo.sql | 48755 | `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` |
| A2-inventario-pessoal.sql | 32407 | `2635bd6a7c33811d8a311cb75047cb58533b6b94381ff3a4e0627591a472d4c8` |
| B-integracao.sql | 14510 | `63a8c8a25ccb9d52776cb7c4598f22e22d61704b5d30d2244cf12dde5da71eb1` |

As duas primeiras candidatas permanecem idênticas às referências. B é um complemento separado, sem timestamp operacional, após A2. Não houve SQL executado, teste, script de validação, aplicativo, Docker, acesso a banco, ativação, compilação, instalação, push, merge ou publicação. A referência da versão pública foi preservada localmente, sem inspeção do canal remoto.

## Arquitetura e integração

| Arquivo alterado | Responsabilidade |
|---|---|
| dist/index.html, dist/stash.css e dist/js/main.js | Acesso na barra da mesa, diálogo nativo, folha de estilo restrita ao painel, importação do controlador e entrada de dias fracionários |
| dist/js/stashPanel.js | Abas, cartões, formulários, confirmações, paginação, foco, estado de leitura e mensagens acessíveis |
| dist/js/stash.js | Contexto da visita, descoberta do regime, controle de concorrência, redação dos pedidos, leitura autorizada, aplicação de respostas e conciliação |
| dist/js/stashRpc.js e supabaseClient.js | Sete contratos, serialização de versões, respostas e tradução de erros |
| dist/js/mesaScreen.js e authSession.js | Integração com a visita, invalidação de autoridade, sinais, leituras, saída e salvamento |
| dist/js/catalogModal.js, cylinder.js e inventoryUI.js | Aquisição, ofício, precisão, uso, deslocamento, consumo, equipamento, alteração e disparo |
| dist/js/attackReview.js, individual6B.js e mesaDeliveries.js | Continuidade dos contratos históricos, entregas e proteção das projeções da ficha |
| dist/js/storage.js e updateSafety.js | Releitura de dias e saldo, barreira de escritas da PLAT-03 |
| database/plat02-stash/migracoes-candidatas/B-integracao.sql | Complemento das cinco definições descritas no documento de contratos, sem novo privilégio, publicação ou tabela |

O servidor conserva a custódia. A interface trabalha com projeções descartáveis da sessão, da mesa e da ficha. `plat02_ler_stash` diferencia regime sem provisão, pausa protegida e acesso habilitado. A falta simultânea das duas RPCs de leitura, com HTTP 404 e PGRST202 nominativo, requer confirmação independente do acesso à mesa e ausência de proteção previamente conhecida. A ausência de uma única função, erro de rede ou negativa de autorização não permite retornar ao escritor antigo. A prova de proteção é conservadora por usuário e mesa. Se o backend perder os contratos, é necessária conciliação antes de aceitar uma desproteção.

O jogador consulta o estoque mesmo durante bloqueio narrativo ou combate. A tela apresenta quantidades, atributos disponíveis, carga, melhorias, pedidos e desfechos. Depósito e retirada usam `plat02_movimentar`. A operação não emite ID de equipamento no navegador. O Xerife controla `plat02_acesso` e confirma o encerramento narrativo na aba Depósito. Sair da conta ou reconectar não encerra a sessão narrativa. O histórico exclusivo usa `plat02_historico` em páginas de 20. O servidor revalida o cargo. O painel usa as fichas de jogador já listadas para o Xerife e consulta as respectivas intenções enquanto aberto.

`plat02_inventario` devolve versões e intenções. `plat02_pessoal` recebe comandos, decisões e consultas individuais. As decisões recebem identificador da intenção e parecer, sem substituição dos termos de origem. Não há autoaprovação. A tela de ajuste envia somente valor e motivo, corrigindo a descrição divergente de 04. O custo, o saldo e os dias da fabricação são confirmados pelo servidor. A2 permite meio dia, agora preservado também na soma e na leitura.

`plat02_recibo` consulta ações coletivas pelo UUID. A referência mínima é registrada antes da chamada. O pedido exato para repetição voluntária permanece em memória na visita. Após descarte do contexto, restam consulta e encerramento explícito da ausência. Um pedido aguardando parecer já tem desfecho de envio conhecido e pode ser acompanhado separadamente. Respostas incertas nunca disparam uma nova transferência automaticamente. Uma recusa inequívoca do primeiro envio libera a referência. Em PT409 a rotina pede nova leitura. A interface não restaura itens e saldo localmente.

## Sincronização, salvamento e combate

A integração reutiliza o canal, o agrupamento de revisões, o controle de geração, a reconexão e a contingência da COM-22A em `subscribeMesaRealtimeChannel`. O controlador recebe a indicação de releitura após adesão e confirmação da extensão, ou por sondagem de contingência. O sinal de `mesa_combate_sinais` não contém o inventário. A revisão não propõe mudança nas nove relações, em RLS, nas permissões dos clientes ou na exclusão de `public.fichas` da publicação. DEC-08 e a correção da DEC-09 da COM-22A permanecem preservadas no escopo estático.

Antes do envio, a visita do jogador precisa confirmar a gravação em espera. A mesclagem conserva a projeção remota de inventário, recebimentos, desconto, dinheiro e, no regime tradicional, dias. O tratamento de campos livres preserva a comparação com a base e a detecção de conflito. Uma leitura após envio não pode substituir outra ficha nem atravessar uma escrita pendente. O atualizador considera a operação em curso e os identificadores de resultado incerto, inclusive após reinício. A perda definitiva do acesso à mesa com uma referência incerta pode exigir conciliação assistida. Não foi adicionado descarte automático desse bloqueio.

A suspensão coletiva de combate não é aplicada indiscriminadamente a todo uso pessoal. O complemento delimita as exceções, conserva as reservas e separa 6B individual, COM-18 e débito tradicional. A recarga conectada de `recarregar_arma_ficha` exige COM-18 na migração COM-21. O botão de recarga local em `renderFichaEquippedItems` exige ficha avulsa. Não foi derivada uma regra de mesa dessa ação local. O novo débito tradicional não simula recarga nem define custos de turno. A combinação com mira ativa sem 6B ainda não dispõe de confirmação conjunta e fica bloqueada.

## Matriz de aceitação estática

IMPLEMENTADO indica presença do caminho no código. PARCIAL identifica uma limitação conhecida. Nenhuma linha equivale a aprovação funcional.

| ID | Critério | Estado | Evidência ou limite |
|---|---|---|---|
| B01 | Painel coletivo | IMPLEMENTADO | Barra da mesa, diálogo e estoque |
| B02 | Consulta bloqueada | IMPLEMENTADO | Consulta independente de acessoEfetivo |
| B03 | Controle do Xerife | IMPLEMENTADO | Cargo corrente em leitura e RPC privilegiada |
| B04 | Combate | IMPLEMENTADO | Suspensão coletiva e exceções pessoais específicas |
| B05 | Depósito e retirada | IMPLEMENTADO | Quantidade e versões, mutação única e releitura |
| B06 | Histórico | IMPLEMENTADO | Cursor instante e UUID, acesso exclusivo |
| B07 | Encerramento narrativo | IMPLEMENTADO | Ação separada com confirmação |
| B08 | Autorizações | IMPLEMENTADO | Parecer sobre intenção imutável, sem aprovação própria |
| B09 | Compras | IMPLEMENTADO | Referência de catálogo, saldo confirmado e COM-21 |
| B10 | Fabricação | IMPLEMENTADO | Perícia, complemento, requisitos, decisão e resultado |
| B11 | Consumo | IMPLEMENTADO | Quantidade positiva e versão, guardas de custódia |
| B12 | Modificações | IMPLEMENTADO | Diferenças de atributos e autorização, sem editor irrestrito |
| B13 | Munição e combate tradicional | PARCIAL | Recarga sem regra, mira ativa sem comando conjunto, débito e rolagem local separados |
| B14 | Retirada, reposição, ofertas e entregas | IMPLEMENTADO | Custódia pessoal, cancelamento, aceite e confirmação de recebimento |
| B15 | Precisão | IMPLEMENTADO | Dias fracionários, foto literal e inteiros longos nas RPCs integradas |
| B16 | Idempotência e conciliação | IMPLEMENTADO | Registro prévio do UUID, consulta, repetição explícita e encerramento |
| B17 | Offline | IMPLEMENTADO | Sem projeção otimista protegida ou fila de transferência |
| B18 | Salvamentos | IMPLEMENTADO | Barreira da visita, mesclagem e aplicação condicionada |
| B19 | PLAT-03 | IMPLEMENTADO | Referências incertas impedem instalação |
| B20 | Realtime | IMPLEMENTADO | Sinal e releitura no controlador existente |
| B21 | Reconexão e concorrência | IMPLEMENTADO | Controle de contexto, releituras serializadas e revalidação |
| B22 | Perda de autoridade | IMPLEMENTADO | Invalidação de visita, limpeza do diálogo e verificação do servidor |
| B23 | Compatibilidade | PARCIAL | Profissão tradicional, mira e troca composta de montaria com limitações |
| B24 | COM-21 e COM-22A | PARCIAL | Guardas preservadas no texto, S24 ainda inconclusivo |
| B25 | Visual e acessibilidade | IMPLEMENTADO | Diálogo nativo, foco, status e CSS local. Inspeção visual pendente |
| B26 | Migrações e versão | IMPLEMENTADO | Árvore oficial inalterada e nenhum artefato de distribuição modificado |

## Decisões e limites para a próxima etapa

1. Definir se haverá recarga de mesa tradicional sem COM-18 e como comprovar custo, turno e efeito. Resolver a confirmação conjunta de mira e débito. Não emitir crédito, carga ou bônus por suposição.
2. Definir como comprovar rendimento e semana de profissão em T. O ajuste assinado não substitui essa regra. Caso o Xerife precise autorizar exceção em ficha própria, falta decidir outro autorizador legítimo.
3. Em C, priorizar transições de identidade, persistência, estados incertos, pressão de leituras por ficha do Xerife, diferenças de capacidade e precisão, COM-21 e COM-22A. A política definitiva de exclusão de mesas permanece pendente.
4. S24 continua INCONCLUSIVO pela pré-história incompleta e guardas das posições 37 e 38 do clone de 04. Auth e Realtime reais da revisão A2 não foram executados. Docker Desktop constava como `stopping` no último relatório, sem nova sondagem. Daybreak não teve acesso a estes commits exclusivamente locais. A interface ainda não foi homologada.

## Referências reutilizadas

[Planejamento](01-auditoria-e-planejamento.md), [A](02-implementacao-bloco-a.md), [S01–S30](03-homologacao-backend.md), [A2 e matriz](04-continuidade-inventario.md), [evidências](04-evidencias-inventario.json) e [manifesto A2](04-manifesto-sha256.tsv). Foram considerados também os contratos da [COM-21](../com21-operacoes-transacionais/07-integridade-monetaria-fabricacao.md), a [sincronização COM-22A](../com22a-privacidade-privilegios/03-implementacao-com22a.md) e a [barreira PLAT-03](../plat03-atualizador/02-implementacao-plat03.md).

A revisão dos contratos de cliente consultou as referências oficiais do Supabase para [eventos de autenticação](https://supabase.com/docs/reference/javascript/auth-onauthstatechange), [invocação de RPC](https://supabase.com/docs/reference/javascript/rpc), [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) e [changelog](https://supabase.com/changelog.md). Os parâmetros de negócio são os das candidatas locais.
