# COM-23 — Monstros e habilidades especiais

**Decisão e execução de 11/12/2026.** As relíquias são únicas por mesa, concedidas exclusivamente pelo Xerife na operação de procedência. Há dois exemplares de Morgan e uma Baioneta de Silas. O Xerife configura segundos inteiros positivos na concessão da Baioneta. O histórico abaixo antecede essa decisão. Os testes de emissão, ataque, transferência, clonagem e concorrência produziram evidência de banco. O encerramento nativo permanece pendente. [Relatório e matriz de pendências](../bl-com05-validacao/01-validacao-integrada.md)

**BL-COM-05 — IMPLEMENTAÇÃO CONSOLIDADA, VALIDAÇÃO PENDENTE.** Parecer de 10 de dezembro de 2026 sobre a candidata local da branch `feature/com15-com17-attack-preparation`. O aceite funcional da COM-23 exige evidências de execução. Versão pública 1.4.8. Publicação bloqueada. [COM-23](https://app.notion.com/p/4243320cd13180a0990beff72aba3480) · [Procedimento integrado e matriz](../com21-operacoes-transacionais/01-implementacao-com21.md)

## Identidade, turno e vitalidade

| Entidade | Identidade e uso |
|---|---|
| Molde | ID do bestiário ou da ficha particular. A cópia mantida em `npcs_mesa` possui `mesaNpcId` próprio. O catálogo oficial identifica a espécie pelos IDs de arquivo. |
| Criatura criada | `addCreatureToScene` copia os dados em profundidade e gera `instanceId`. O molde guardado na mesa continua editável separadamente. A candidata guarda a referência canônica na criação. Para uma instância anterior, a proposta consulta o molde de mesa correspondente quando presente. |
| Token e mapa | `mesa_tokens.id` identifica a representação. A chave da criatura é `(mesa_id, owner_ref)`. O mesmo `owner_ref` em outro mapa representa a mesma criatura. Criar outra criatura a partir do molde gera outro UUID. A leitura de um mapa mantém as instâncias dos demais mapas. |
| Participação | O turno identifica combate, mapa, rodada e token. Cada participante tem `action_state` próprio. O controlador histórico consulta as ações fixas do monstro, o modo de criatura do NPC ou o modo de ficha completa do humano/Veterano. O valor fixo, quando aplicável, vem da ficha. |
| Autoridade | O Xerife atual conduz as ações da criatura. A titularidade de um token defensor habilita apenas as operações já autorizadas para esse papel. As leituras de habilidades, intervalos e armas sobrenaturais verificam o Xerife no servidor. |

Reservas e compromissos entram no cálculo do saldo. A RPC histórica abre e confirma a reserva em uma transação curta. O avanço de turno continua usando as regras existentes de rodada, encerramento e iniciativa. O replay de uso consulta o recibo antes de avaliar o orçamento atual.

O 6B Aberto pode fornecer valores a várias criaturas. A vida, as condições, a fadiga, a munição e os usos continuam identificados pela instância. Na confirmação convencional da COM-19, o 6B próprio usa a cardinalidade dos dados da instância. A vida de cena usa o total real do token conferido com a ficha. O conjunto Secreto conserva a leitura exclusiva do Xerife. O esforço de jogador continua restrito ao personagem elegível. [Confirmação e vitalidade](../com19-confirmacao-dividida/02-proposta-confirmacao.sql)

## Ataques e particularidades defensivas

A preparação conserva ataque selecionado, modalidade, perícia, expressão do dano e seus modificadores. O Verme tem Mordida d8 + d6 + 1 e Agarrão d6 + d6. Ambos reutilizam a resolução corporal da COM-18. O Esbarrão da Gosma usa d10 + d8. Lançamento é um arremesso cuja ficha não dá alcance numérico. O Xerife resolve esse caso. O preparo de outro ataque fixo à distância exige alcance expresso na linha da ficha. O ataque corporal de fogo de Jeb também fica com o Xerife devido ao efeito indicado na linha. Ataques com arma dos Inebriados e de Jeb precisam do equipamento correspondente para disparo automatizado. A composição fixa da ficha acompanha o ataque, com o alcance e a munição verificados no item. A descrição de equipamento, sozinha, não comprova munição.

O atalho de ataque da instância no combate aderente conduz ao preparo do Turn Tracker. A rolagem confirmada registra o ataque. A confirmação posterior preserva a consequência convencional da COM-19. O dado da arma compõe o teste. O efeito próprio de uma habilidade tem registro separado.

A ficha privada conserva defesa, modificador de resistência, perícias, imunidades e texto condicional. O Verme tem defesa 12, resistência +6 e +8 para Atletismo. A Gosma tem defesa 18 e 20 contra dano perfurante explicitamente identificado. O resolvedor verifica tipos declarados em `tipo_dano` ou `tipoDano`. Um efeito identificado como imune pede adjudicação. Propriedades de munição, fraquezas ou tipos ambíguos exigem conferência do Xerife. Um resultado de resistência pertence ao alvo que o produziu. [Verme do Carvão](../../dist/data/bestiario/verme_do_carvao.json) · [Gosma Eterna](../../dist/data/bestiario/gosma_eterna.json)

## Habilidades existentes

| Ficha e habilidade | Comportamento e limite da integração |
|---|---|
| Verme — Quebrar Objeto | Ativa, duas ações. O Xerife identifica o objeto ao qual o Verme está preso e confirma o uso. O servidor aceita alvo do tipo objeto, cobra duas ações e registra a declaração. A destruição ocorre na narrativa. Nenhum ferimento é produzido. |
| Verme — Consumir Carvão | Ativa e condicional à presença de Carvão Eterno, atestada pelo Xerife. Uma ação. O servidor sorteia e grava 1d4 turnos de defesa +5 e 1d4 horas de recuperação separadamente. Cada uso registra os dados uma vez. |
| Verme — Carcaça Fumegante | Reativa ao golpe mortal, com duração de um minuto. Contato, dano especial e fumaça por resfriamento dependem de fatos da cena adjudicados pelo Xerife. |
| Gosma — Onda de Dejetos | Ativa de área, duas ações. O Xerife delimita o cone de 6 m. O servidor confere cada token no mapa e a ausência de duplicatas. O recibo vincula os tokens às entidades originais. A resistência de Acrobacia contra DB +3 é registrada individualmente. Dano especial de 1d4 e redução à metade, mínimo 1, permanecem sob resolução do Xerife. |
| Cão — Salto das Sombras | Ativa, duas ações, uma vez por dia. O Xerife confirma a sombra. O servidor confere o alvo e o mínimo de 30 m com a métrica do mapa. A colocação na sombra é narrativa. |
| Cão — Mordida Sombria | Ativa, com resistência, acerto especial e recuperação de um minuto. O ganho de vitalidade acima do máximo e o vínculo com a sombra exigem adjudicação. |
| Inebriados — Ataque Aprimorado | Modifica Garras com uma ação extra, efeito condicionado ao acerto e recuperação de 1d4 turnos. A ação adicional, o veneno ou doença e o contador ficam juntos na resolução narrativa. |
| Jeb — Coberto de Fuligem e Cano Fumegante | O primeiro é reativo, com adjacência, resistência e cegueira. O segundo depende de disparo precedente. A imunidade passiva a fogo permanece na ficha. O Xerife adjudica o gatilho e o alcance da fuligem e o aprimoramento temporário. |

A automação exige espécie identificada e regra correspondente na ficha. Textos alterados ou personalizados ficam disponíveis para leitura e resolução narrativa. Para os intervalos registrados, o painel informa instância, UUID de uso, início, quantidade e unidade. A passagem do tempo ficcional é atestada pelo Xerife em uma segunda operação com justificativa. Intervalo já encerrado rejeita nova baixa. A recuperação persiste entre combates e mapas. O relógio do cliente não libera reutilização. [Cão das Sombras](../../dist/data/bestiario/cao_das_sombras.json) · [Inebriados](../../dist/data/bestiario/inebriados.json) · [Jebediah Cale](../../dist/data/bestiario/jebediah_jeb_cale.json)

## DEC-01 e armas dos Juízes

A busca no catálogo local não identificou modelos inequívocos das duas relíquias. Propõem-se os identificadores `morgan_revolveres_brasa` e `silas_baioneta_maculada`. A vinculação ocupa o registro privado da arma reconhecida, com mesa, UUID da instância e ID da arma. Os campos de procedência são privativos do servidor. O reconhecimento normal e a edição de nome não concedem a propriedade. A instalação proposta deixa os vínculos vazios.

Para cada revólver de Morgan corretamente vinculado, o disparo preserva as ações, o 6B e os demais custos aplicáveis. O recibo informa custo zero de munição. Para Silas, o servidor só agenda o retorno do projétil se houver vínculo e intervalo positivo legitimamente definido. A leitura calcula os projéteis vencidos pelo horário do banco e o disparo seguinte materializa o saldo na mesma transação. O número exato de segundos continua em aberto. [Antecedente DEC-01](../com21-operacoes-transacionais/05-fechamento-nucleo-com21.md)

## Operações, interface e evidência

`painel_habilidades_criatura` lê a instância, o turno, o saldo, as habilidades elegíveis e os intervalos. `operar_habilidade_criatura` valida a autoridade atual, o pedido, o alvo e as versões de cena, combate e ação. Reutiliza o bloqueio de mesa da COM-21, o orçamento histórico e `movimentos_equipamento`. O UUID persistido antes do envio passa por `reconciliar_equipamento` após perda de resposta. O recibo conserva a prova enquanto existir a mesa, inclusive após o encerramento do combate. Os sinais existentes transportam somente revisão. [Sétima proposta](../com21-operacoes-transacionais/02-proposta-consolidacao.sql)

No Turn Tracker, **Habilidades da criatura** abre a instância no painel do Xerife. O painel exibe os ataques da ficha, os dados confirmados do servidor e a pendência de cada alvo. A escolha humana ocorre entre transações. Os casos pendentes de geometria, resistência especial ou identificação de equipamento podem ser conduzidos narrativamente.

**Testes preparados e NÃO EXECUTADOS.** O procedimento integrado identifica os cenários PG17, simulações de cliente, ensaios nas duas sessões nativas e os casos condicionados a decisão. O manifesto comprova os bytes locais da candidata. A instalação das propostas, comportamento sob concorrência e privacidade no transporte real ainda dependem de validação. [Matriz e procedimento](../com21-operacoes-transacionais/01-implementacao-com21.md) · [Manifesto SHA-256](../com21-operacoes-transacionais/manifesto-sha256.tsv)

## Reteste focalizado de 11/12/2026

O Xerife pode conceder um exemplar a uma arma reconhecida da ficha e transferir um exemplar de uma instância para a ficha selecionada no painel de equipamentos. A RPC `entregar_reliquia_ficha` exige mesa ativa, autoridade atual, ficha, titular, fotografia temporal, versão da origem e UUID. A transferência move a mesma identidade para o inventário COM-21 e conserva exemplar, munição e vencimentos. A confirmação usa o registro de movimentos existente. A fila da Baioneta usa segundos inteiros positivos e o relógio do PostgreSQL. A preparação e a resolução COM-18 consultam o vínculo da arma para determinar o custo de munição. Em duas janelas, o ensaio da Gosma distinguiu duas representações em mapas diferentes de um clone com UUID próprio e contabilizou uma resistência sem encerrar a outra. [Relatório e limites](../bl-com05-validacao/02-reteste-focalizado.md)
