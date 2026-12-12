# COM-19 · Confirmação dividida do ataque

**COM-19 IMPLEMENTADA — VALIDAÇÃO PENDENTE** · 06/12/2026

O atacante continua confirmando o ataque pelo fluxo da COM-18. Na mesa aderente, um acerto aparece na fila do defensor, que escolhe uma posição intacta e confirma um ponto de ferimento. Uma posição já consumida continua elegível. O registro original mantém as faces, o total, a classificação, os custos e a interrupção de mira. A confirmação tem seu próprio recibo. A integração foi inspecionada no código. Os testes de execução estão **NÃO EXECUTADOS**.

## O que os participantes veem

| Resultado original | Situação na mesa | Ação disponível |
| --- | --- | --- |
| Falha ou falha crítica | Sem ferimento, classificação original visível | Consultar o resultado |
| Acerto | Aguardando o defensor | Escolher uma posição e confirmar |
| Acerto com escolha impedida | Motivo no contexto autorizado, como token removido, vitalidade ambígua ou ausência de posição intacta | Atualizar a leitura. Uma versão obsoleta exige nova escolha |
| Acerto com recibo | Ferimento confirmado | Consultar a situação |
| Acerto crítico | As mesmas etapas para o ponto convencional. A consequência específica continua pendente de decisão, inclusive após o ferimento | Confirmar somente o ponto convencional |

O painel lateral de Chat e Fichas mostra o número de ferimentos a confirmar. A lista identifica cada resolução pelo UUID e pela data e permite escolher qualquer pendência. O defensor vê o nome do atacante quando o token atual está visível para ele. As posições usam a apresentação de câmaras da mesa e a validação de escolha do motor de vitalidade. Fechar o diálogo descarta a seleção local. O atacante acompanha o estado pelo resultado e pelo histórico da mesa.

A fila deriva dos resultados persistidos e dos respectivos recibos. A consulta independe da rodada, do turno, do mapa atualmente aberto e de combate ativo. O UUID e o mapa originais continuam identificando o token. A remoção do token ou da instância conserva a resolução. Um participante que perdeu o vínculo pode perder a leitura. O Xerife que realizou o ataque pode ver a indisponibilidade do vínculo de um jogador, sem receber as posições da ficha.

## Contrato e autorização

A proposta depende das versões consolidadas dos contratos COM-16, XER e COM-18A. A instalação cria uma tabela de adesão vazia no schema privado existente. A leitura em mesa sem adesão retorna a funcionalidade inativa. [Proposta COM-19](02-proposta-confirmacao.sql) · [Contrato individual e de cena](../com16-fadiga-dano/02-proposta-6b-individual.sql) · [Contrato da instância](../com17-selecao-atacante-alvo/02-proposta-fadiga-instancia.sql) · [Resolução COM-18A](../com18-resolucao-ataque/02-proposta-resolucao-ataque.sql)

| Defensor | Quem pode confirmar | Estado e operação usados |
| --- | --- | --- |
| Personagem jogador | Titular autenticado, membro da mesa, com ficha e token correspondentes. Uma transferência posterior exige também vínculo explícito da ficha com a mesa e titularidade concordante no token | Versão da ficha, posições físicas e operação `DANO` de `operar_6b_individual` |
| NPC, criatura ou Boss com 6B próprio | Xerife atual da mesa e instância identificada pelo token original | `aplicar_dano_instancia` recebe um ponto e um índice explícito. A capacidade vem da composição cadastrada |
| Entidade com 6B compartilhado | Xerife atual da mesa, com correspondência única de instância, mapa e token | Vida individual do token e ferimentos na cena. `salvar_cena_6b` recebe a cena lida sob bloqueio e a versão esperada |

A cena conserva o molde e as demais instâncias. A projeção histórica de barras recalculava todos os tokens de criatura a cada gravação. Para mesas aderentes, o trigger de cena pula instâncias inalteradas. Isso preserva, por exemplo, a barra de nove posições de um Boss quando outro NPC recebe um ferimento. A capacidade da entidade compartilhada e a contagem de feridas precisam concordar com o status do token. As marcas legadas ambíguas exigem conciliação. O 6B Aberto e o Secreto ficam fora da operação.

`listar_consequencias_ataque(p_mesa)` retorna as resoluções autorizadas, a situação do dano e o indicador independente do crítico. A vitalidade para escolha só integra a projeção do defensor. O recibo interno fica privado. O titular posterior só recebe os dados necessários às pendências que pode tratar e aos próprios atos.

`confirmar_consequencia_ataque(p_mesa, p_resolucao, p_confirmacao, p_origem, p_versao, p_posicao)` recebe a escolha e suas precondições. Identidade, alvo, quantidade de dano e classificação provêm do resultado COM-18 e do estado do banco. A resposta traz os identificadores confirmados e a versão resultante.

## Transação, concorrência e reconexão

1. A RPC verifica a sessão e o vínculo, bloqueia a mesa e revalida a participação. Confere adesão, resolução e controlador, depois fixa o token e o recurso usado pela operação.
2. A origem, a versão e a posição são conferidas sob bloqueio. Um pedido já confirmado e idêntico recupera o recibo autorizado. Um segundo pedido para a mesma resolução ou a reutilização divergente de UUID gera conflito.
3. O controlador aplica um ponto. A chave primária em `(mesa,resolucao)` limita cada ataque a um ferimento convencional. O UUID da confirmação é único. O recibo registra também o UUID interno da operação de vitalidade, autor, posição, origem, versões e horário.
4. A mesma chamada registra o recibo e incrementa a revisão em `mesa_combate_sinais`. Uma exceção deve reverter a unidade de trabalho. A confirmação da atomicidade e do comportamento sob disputa depende da execução dos ensaios.
5. O cliente grava o comando antes do envio, com escopo de usuário, papel e mesa. Após interrupção, relê a fila. Se o servidor já confirmou, reconcilia a resolução. Se o envio ainda exigir repetição, o botão de reconciliação utiliza o mesmo pedido e UUID. Respostas atrasadas de outra leitura ou sessão são descartadas. O recibo nunca substitui o estado atual da ficha.

O sinal contém a mesa e a revisão. Reconexão, abertura do diálogo e sinais relevantes levam à releitura autorizada. A interface apresenta conflitos de versão e preserva as demais pendências. Os registros privados ficam fora das publicações Realtime. As duas tabelas novas usam RLS e revogação de privilégios diretos. As RPCs públicas têm execução concedida a `authenticated`, verificam `auth.uid()` e usam `search_path` vazio. A exclusão da mesa ou da resolução remove os respectivos recibos por FK. Fechar o combate e retirar a mesa da adesão conservam o histórico. A instalação futura deve conferir o proprietário efetivo das funções privilegiadas e os grants sob os papéis reais. [Funções de banco](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)

## Arquivos do cliente

| Arquivo | Integração |
| --- | --- |
| [attackConsequence.js](../../dist/js/attackConsequence.js) | Leitura da fila, seleção, validação de posição, persistência do pedido, envio e reconciliação |
| [attackResolution.js](../../dist/js/attackResolution.js) | Estado da consequência junto ao resultado imutável, ciclo de entrada e saída da mesa |
| [index.html](../../dist/index.html) e [main.js](../../dist/js/main.js) | Painel, diálogo e carregamento do módulo |
| [mesaScreen.js](../../dist/js/mesaScreen.js), [mesaTokenStatus.js](../../dist/js/mesaTokenStatus.js) e [individual6B.js](../../dist/js/individual6B.js) | Atualizações de mapa, cena, instância, barra, ficha e conexão |

A seleção COM-17 continua local. A confirmação defensiva chama apenas a operação de consequência. A regra de esforço, a cascata de fadiga e os custos de ataque continuam nos respectivos motores. [COM-15 e COM-15A](../com15-esforco-corpo-a-corpo/01-implementacao-com15.md) · [COM-16](../com16-fadiga-dano/01-implementacao-com16.md) · [COM-17](../com17-selecao-atacante-alvo/01-implementacao-com17.md) · [Conclusão do BL-COM-03](../bl-com03-consolidacao/03-conclusao-validacao.md)

## Reações antecipadas e COM-20

A aprovação antecipada já debitada continua pendente no BL-COM-04. Para novas aprovações, o contrato proposto para `approve_early_reaction` precisa registrar uma intenção exclusiva, o Xerife aprovador, o combatente e seu token, o alvo autorizado quando aplicável, a mesa, o combate, a rodada e o recibo da reserva e do custo já confirmado. O produtor COM-18 precisará bloquear essa intenção e vincular uma única resolução na transação que persiste a rolagem. Ambas as direções exigem unicidade. O reenvio da intenção deverá recuperar essa mesma resolução. O custo registrado já satisfaz o débito daquela ação. Essa alteração do controlador histórico requer consolidação posterior. Autorizações antigas ambíguas continuam sem produzir novas rolagens ou reembolsos. [Complementação COM-18A](../com18-resolucao-ataque/03-complementacao-funcional.md)

A COM-20 poderá referenciar o UUID da resolução, o motivo atual de impedimento e o recibo da consequência, mantendo o histórico e a identidade dos responsáveis. A regra adicional de crítico depende do proprietário. A entrega atual encerra na escolha convencional pelo defensor. [Especificação COM-19](https://app.notion.com/p/4243320cd131808f833ed662f245af5e) · [Especificação COM-18](https://app.notion.com/p/4243320cd131804aa88ec9ed15232dec)

## Validação preparada

| Verificação | Cobertura preparada | Execução |
| --- | --- | --- |
| [Cliente](../../tests/com19-confirmacao-cliente.cjs) | Botões do diálogo em DOM simulado, posição ferida, fechamento e reabertura, várias pendências, escolha obsoleta, perda antes e depois do envio, recuperação com o mesmo UUID e resposta de leitura atrasada | **NÃO EXECUTADA** |
| [PostgreSQL 17](../../tests/com19-confirmacao-pg17.cjs) | Resultados COM-18 sintéticos persistidos, papéis distintos, consumo anterior à ferida, crítico e falhas, recibos, colisões, rollback após dano, sinal de revisão, titularidade, token removido ou remapeado, instâncias e clones, Boss com nove posições, mudança de fadiga e renovação | **NÃO EXECUTADA** |
| Mesmo arquivo com `--concorrencia` | Dois processos e duas sessões disputam a mesma resolução, resoluções distintas, fadiga ou renovação. Confere o vencedor, a versão e a repetição idempotente | **NÃO EXECUTADA** |
| Duas sessões nativas | Recepção efetiva do sinal, visibilidade, fechamento da ficha e do combate, reconexão, leitura da barra e convivência com o cliente público | **PENDENTE** |

Em futura execução autorizada, usar o laboratório descartável identificado pelo executor BL-COM-03, com os contratos COM-16, instância e COM-18A. O ensaio PostgreSQL padrão usa transação com rollback. O modo com duas conexões exige a proposta COM-19 instalada no laboratório e usa mesas sintéticas. As fixtures partem de resultados confirmados e isolam a consequência. O percurso desde uma rolagem real até a confirmação nas duas interfaces ainda precisa de ensaio integrado.

## Parecer e limites de publicação

No ensaio nativo futuro, abrir a mesma mesa sintética como atacante e defensor, produzir dois acertos COM-18 sobre o mesmo alvo e anotar os dois UUIDs. Fechar a ficha do defensor, reabrir a fila, ferir uma posição consumida no segundo ataque e verificar na outra sessão que o primeiro continua pendente. Encerrar o combate, reconectar e conferir que o primeiro ataque ainda admite escolha. Repetir com uma instância de 6B próprio e um clone que use o compartilhado, conferindo as duas barras e o saldo do Xerife. Registrar a revisão do sinal e o resultado das releituras em cada sessão.

A inspeção encontrou os três caminhos de confirmação conectados à interface e ao respectivo controlador de vitalidade. Permanecem pendentes a execução dos testes, a verificação dos privilégios efetivos, do Realtime e do rollback em PostgreSQL. A consulta recupera todo o histórico autorizado da mesa. Seu custo em mesas com muitos resultados ainda precisa ser medido. Antes de uma futura adesão de mesa com ataques históricos já tratados manualmente, conciliar esses ataques para evitar oferecer novamente uma consequência resolvida fora do protocolo.

A branch local é `feature/com15-com17-attack-preparation`, com HEAD em `6682356`. O projeto continua na versão **1.4.8**, com **28 arquivos de migração oficial**. A proposta está fora dessa sequência. O marcador, o script de build e o workflow conservam o bloqueio da candidata. Produção e Homologação permaneceram fora desta execução. A limitação visual do 1.4.8 ao receber HTTP 409 continua pendente para eventual coexistência. [Bloqueio de publicação](../com16-fadiga-dano/BLOQUEIO-PUBLICACAO)
