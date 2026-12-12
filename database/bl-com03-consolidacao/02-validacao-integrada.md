# Validação integrada do BL-COM-03

**Parecer final em 06/12/2026 — BL-COM-03 VALIDADO PARCIALMENTE.**

O laboratório confirmou as regras de esforço e fadiga, a preparação local do ataque e a integridade da transação de ataque ordinário desarmado nos cenários ensaiados. Duas verificações importantes ficaram abertas. O cliente autorizado não recebeu a atualização de token esperada no ensaio Realtime, embora a gravação tenha persistido. O ensaio nativo com Xerife e jogador também atingiu o tempo limite antes de completar o fluxo nas duas janelas.

| Decisão | Parecer |
|---|---|
| Integridade transacional | Aprovada para o consumo individual e para o ataque ordinário desarmado ensaiado, incluindo débito único, recibo e reversão. A cobertura de ataques compostos é parcial. |
| Compatibilidade com a 1.4.8 | Parcial. A carga legada e o conflito de escrita foram exercitados. Falta observar a experiência completa de salvamento e a coexistência das duas versões com clientes reais. |
| Início da COM-18 | Adiado. A resolução precisa de um contrato para persistir e recuperar o resultado da rolagem. A sincronização e a preparação em duas sessões ainda exigem validação. |
| Publicação | Bloqueada. O arquivo de bloqueio, o script oficial e o workflow mantêm a restrição. A versão pública segue em 1.4.8. |

## Ambiente e limites

A candidata foi examinada na branch `feature/com15-com17-attack-preparation`, com base em `6682356`. O PostgreSQL 17.12 executou no Docker Desktop local, em rede interna, sem publicar porta do banco. A identificação usou o transporte local do Docker e a etiqueta `os.qa.bl03=bl03-6100dbd1`. A conexão SQL usou o socket do contêiner e o banco sintético `com16_teste`. O laboratório reconstruiu as 28 migrações históricas, conferidas com o manifesto, e carregou as duas propostas SQL separadamente. As migrações oficiais permaneceram intactas.

O ensaio utilizou Node 24.22.3, Chrome com transporte simulado, Tauri/WebView2 em perfis isolados e serviços locais GoTrue 2.199.0, PostgREST 14.18 e Realtime 2.177.1. Três contas sintéticas atenderam aos testes de autenticação e isolamento. O build nativo de desenvolvimento foi feito offline, com o atualizador desativado. A operação ficou restrita ao laboratório, sem acesso a Produção ou alteração em Homologação.

## Resultados por pacote

| Pacote | Resultado observado |
|---|---|
| COM-15 e COM-15A | Um valor do 6B concede apenas o bônus normal. De dois a seis valores, o esforço concede respectivamente 1d4, 1d6, 1d8, 1d10 e 1d12. Todos os valores investidos entram na soma normal. O dado adicional entra no ataque contra a Defesa, sem explosão ou dano direto à vida. A elegibilidade ficou restrita a personagens de jogadores em corpo a corpo. |
| COM-16 | Com rolagem 8, 7, 6, 5, 3, 2 e fadiga 3, os valores efetivos foram 5, 7, 6, 5, 3, 2. Defesa 18 e Iniciativa 10 foram confirmadas também pela Data API. Com 8, 6, 4, 3, 2, 1 e fadiga 10, a primeira posição recebeu um ferimento e o excedente reduziu a segunda a 4. A releitura preservou um único ferimento. Recuperar fadiga preservou a lesão até a cura. O dano convencional atingiu a posição escolhida pelo defensor. |
| Renovação e Turn Tracker | Na rolagem 6, 6, 5, 2, 2, 2, a fadiga reduziu o primeiro 6 para 5. Os três últimos valores deram Defesa 6. A próxima Iniciativa passou a 16, preservando a Iniciativa vigente de 18 e as quatro ações da rodada em curso. |
| COM-17 | Os testes de preparação cobriram atacante autorizado, alvo oculto ou de outra mesa, clones, modalidade, custo, recursos, esforço, mira e invalidação por mudança de contexto. A comparação do estado antes e depois da preparação e do cancelamento preservou os recursos. A seleção completa no mapa com dois clientes nativos e serviços reais permanece pendente. |

## PostgreSQL, concorrência e idempotência

Foram exercitadas as operações de consumo normal, consumo associado ao ataque, condição, ferimento, cura, renovação e distribuição para Defesa. Duas conexões independentes disputaram a mesma posição e apenas uma confirmou o consumo. As disputas entre consumo e fadiga e entre dano e renovação admitiram um vencedor e uma recusa concorrente. Uma escrita de cena com versão obsoleta foi recusada, preservando a alteração já confirmada. Os clones mantiveram estados independentes.

No ataque desarmado, uma posição e uma ação foram debitadas juntas. A repetição do mesmo identificador e conteúdo recuperou o recibo. A reutilização do identificador com conteúdo diferente gerou conflito. A reconciliação após perda simulada da resposta preservou o consumo único.

Seis falhas injetadas testaram a reversão da transação, antes e depois da reserva, após o débito, antes do recibo e antes e depois da escrita do consumo. Em cada caso, o estado da ficha, o saldo de ações e a contagem de recibos coincidiram com os valores anteriores à tentativa. [Extratos de execução](evidencias-validacao/execucao.txt)

**Ataques compostos.** Falta comprovar atomicidade conjunta para munição, mira ativa, reserva previamente confirmada, reação e oportunidade. O ensaio desarmado cobre somente os recursos que debitou.

**Resultado da rolagem.** O recibo permite reconciliar o consumo. A COM-18 deverá associar à operação um resultado persistido e devolver esse mesmo resultado após repetição ou reconexão. Gerar outra rolagem ao recuperar um recibo comprometeria a integridade do ataque.

## Segurança, registros legados e coexistência

O titular leu sua ficha pela Data API e o usuário externo recebeu recusa. As verificações SQL também recusaram identidade ou mesa indevidas. A execução autenticada das funções testadas e a restrição de leitura direta dos recibos privados foram confirmadas. A publicação Realtime do laboratório continha nove tabelas, incluindo as de tokens e sinais de mapa e combate. A tabela de fichas e os recibos privados estavam fora dessa publicação. Ficam pendentes a conferência final completa de proprietários, privilégios e atributos de catálogo, e o ciclo de transferência ou exclusão das fichas e respectivos recibos. [Funções no Supabase](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)

O ensaio de gravação legada conservou campos não protegidos e devolveu conflito PT409 para a escrita protegida obsoleta. A comparação histórica usou o código da base 6682356. O binário público original aponta para serviços remotos e ficou fora do ensaio local. Permanecem pendentes o comportamento visível do cliente antigo após recusa, a desativação controlada do protocolo e a coexistência em duas janelas com versões distintas.

## Regressões, falhas e correções

**29 suítes distintas passaram em execuções individuais**. A planilha registra 21 suítes JavaScript e sete suítes PostgreSQL históricas. A suíte PostgreSQL de integridade da COM-16 acrescenta a 29ª. O executor integrado carregou as propostas e avançou até a COM-05/06, onde falhou ao ler a rodada de um estado nulo. As suítes afetadas passaram individualmente após os ajustes. Ficou pendente uma execução integral consecutiva do procedimento único. Na comparação com a base 1.4.8, 13 de 18 suítes históricas passaram e cinco falharam naquela configuração de ensaio. [Resultados individuais](evidencias-validacao/suites.csv) · [Comparação histórica](evidencias-validacao/comparacao-148.txt) · [Suíte PostgreSQL da COM-16](../../tests/com16-integridade-pg17.cjs) · [Executor integrado](../../tests/validar-bl-com03.cjs)

A integração passou a consultar a ativação do protocolo por mesa. O cliente abre o fluxo legado somente quando recebe confirmação explícita de inatividade para aquela mesa. Erros e respostas desconhecidas preservam a proteção. Os ajustes de teste incluíram carregamento das regras e de módulos reais, transporte simulado do controlador de combate, espera da revisão de cena, repetição de recibos da XER-04 e normalização das quebras de linha na fixture SQL da COM-14.

**Realtime — falha observada.** O login das três identidades, a leitura autorizada e a gravação do token funcionaram. A assinatura foi reportada, mas a asserção que aguardava a nova coordenada no cliente autorizado falhou no último registro preservado. A causa permanece indeterminada. Falta demonstrar a entrega do evento, o isolamento entre assinantes e a recuperação após desconexão no mesmo fluxo real. [Registro Realtime](evidencias-validacao/execucao.txt)

**Interface nativa — cobertura parcial.** Houve 66 verificações aprovadas de mira no Tauri/WebView2 com transporte simulado. No ensaio com serviços reais, as duas janelas inicializaram e autenticaram. Somente a janela do Xerife registrou abertura da mesa e do Turn Tracker antes do tempo limite. A fixture do jogador foi complementada, mas falta uma execução concluída que demonstre ficha, seleção de alvo e cancelamento nas duas sessões. [Registro nativo e sondas](evidencias-validacao/execucao.txt) · [Scripts do ensaio](evidencias-validacao/sondas-do-ensaio.zip)

## Encerramento do laboratório

Os arquivos de teste, os extratos sanitizados e os resultados individuais foram preservados. A instalação pública foi preservada por isolamento do executável, do perfil e do atualizador durante o ensaio. Não houve comparação posterior por hash dos arquivos particulares.

**Encerramento dos recursos descartáveis — não confirmado.** A remoção dos recursos Docker identificados pela etiqueta do ensaio foi interrompida pelo usuário. A saída registra a interrupção, sem inventário posterior que permita afirmar quais contêineres, volumes ou redes foram removidos. O diretório local `.qa-bl03-6100dbd1` ainda existia na última inspeção. Os scripts nativos previam encerramento dos processos, mas falta confirmação final dos processos e do estado do Docker Desktop.

A revisão automática de aprovação recusou uma nova sondagem Docker/SQL/Realtime e uma nova execução Tauri/WebView2 por considerar insuficiente a autorização para essas chamadas. O parecer usa o último registro preservado. A pendência operacional é identificar, pela etiqueta exata do ensaio, os recursos descartáveis remanescentes e confirmar seu encerramento, preservando as evidências da falha e os recursos preexistentes.
