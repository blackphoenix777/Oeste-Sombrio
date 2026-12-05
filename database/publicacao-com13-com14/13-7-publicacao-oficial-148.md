# Oeste Sombrio 1.4.8 — publicação oficial de COM-13 e COM-14

**PUBLICAÇÃO 1.4.8 CONCLUÍDA COM SUCESSO**

Em **4 de dezembro de 2026, às 21h09min36s de Brasília** (5 de dezembro, 00:09:36 UTC), o GitHub disponibilizou a 1.4.8 como release oficial. Produção recebeu e validou as oito migrações. O cliente público 1.4.7 baixou e instalou a atualização pelo plugin Tauri. A 1.4.8 instalada abriu em WebView2 e os 588 arquivos preexistentes do perfil local conservaram seus hashes. [Release oficial](https://github.com/blackphoenix777/Oeste-Sombrio/releases/tag/v1.4.8) · [Manifesto público do atualizador](https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json)

## Estado de partida e janela

O endpoint público entregava a 1.4.7. A tag anterior aponta ao commit `d038aec073a8b02c23c32aac55ea8db78f486520`. A `main` oficial estava em `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, com um relatório de publicação a mais que a tag. A candidata local `feature/com13-progressive-aim` estava no commit homologado `9a1086664d047562f94b58c89ea431751aaa69b6`, 17 commits à frente da `main`. O remoto não anunciava a branch candidata. A consulta autenticada encontrou a release oficial 1.4.7 e zero releases ou rascunhos 1.4.8. A consulta Git encontrou zero tags 1.4.8.

O checkout original continha uma marca de modificação em `src-tauri/Cargo.toml` sem diferença textual no Git, além de documentos, evidências e estado local da CLI fora do índice. O build e o merge usaram um clone separado. Antes do versionamento, os 233 arquivos do manifesto coincidiram com os SHA-256 Git. As 28 migrações coincidiram tanto com os hashes Git no clone quanto com os hashes da cópia local no diretório original. A revisão reaproveitou a reconciliação histórica de 20 migrações, 84 hashes e 74 corpos de funções registrada no 13.2A. [Insumos homologados](manifesto-arquivos.tsv) · [Manifesto das migrações](manifesto-migracoes.tsv)

O plano de controle confirmou Produção `jxxhdqoyblykqiiyptsp` em PostgreSQL 17.11 e Homologação `igyupxczhczidfgtjiws` em 17.12, ambos saudáveis. O proprietário confirmou a suspensão das gravações de clientes, Xerifes e integrações, inclusive no Storage. A leitura encontrou seis mesas, 12 fichas, zero tokens, zero combates ativos ou malformados e quatro objetos. As verificações retornaram zero relações órfãs de fichas, membros e tokens, zero fichas vinculadas sem membro, zero entregas pendentes, transações preparadas, locks escritores relevantes ou esperas impeditivas. Os schemas e as rotinas candidatas estavam ausentes. As gravações foram liberadas ao proprietário após a validação integral do esquema e antes da distribuição.

## Ponto de recuperação

O conjunto **`prod-148-20261204-8db41c9c66`** foi criado em diretórios novos com ACL restrita ao proprietário e a SYSTEM, em C (disco físico 0) e F (disco físico 1). O procedimento do 13.3 fez a captura relacional em uma consulta MVCC por TLS, em transação somente leitura. O snapshot `2652:2652:` é de **04/12 às 23:33:15.349567 UTC**. O cliente reconstituiu 73 fragmentos e conferiu o comprimento e o SHA-256 calculado pelo servidor. A conferência posterior ao download do Storage terminou às **23:33:52.964365 UTC**.

O backup contém 53 tabelas e 325 linhas, inclusive 11 usuários e 11 identidades de Auth, os schemas da aplicação e dos serviços e o histórico de migrações. O catálogo cobre donos, ACLs, papéis, sequências, RLS, políticas, funções, triggers, constraints, índices e publicações. Os quatro objetos de Storage somaram 2.539.448 bytes. Os GETs autenticados confirmaram tamanho, tipo e ETag, e os quatro ETags simples coincidiram com o MD5 dos conteúdos. O manifesto privado associa os arquivos cifrados aos objetos originais.

As duas mídias passaram na releitura DPAPI CurrentUser e na comparação dos SHA-256. As 53 tabelas e o catálogo coincidiram com a referência restaurada no 13.3. Às **23:56:51.638237 UTC**, a recaptura anterior a M1 confirmou novamente os dados, o catálogo, a integridade das mídias e as 20 entradas históricas. O backup anterior foi preservado.

| Arquivo cifrado | Bytes | SHA-256 em C e F |
|---|---:|---|
| db.dpapi | 1.301.862 | `c2b930178d68e1815e73c0b2190979a9fae1c9a615746d78356f032f741f254e` |
| manifest.dpapi | 2.422 | `050dc2a18245c9d017093859beb56ffb8f91f2e6ae33e963bd41b894b479025c` |
| kit.dpapi | 18.182 | `ad5bc7043e41e5addaeddfa5c7764b420a2c80643c831a42f4aff944959f922d` |
| kit-servicos.dpapi | 28.118 | `8f86761e5ba6004bd12018113e1d57b68599601d48f7a930d6f688e1f5af456b` |
| object-001.dpapi | 49.526 | `e60ed7dc0a87fd567bcb37dce9e29854b223e6f0a94d586395a1a8bb6fc153b8` |
| object-002.dpapi | 2.305.974 | `45406cee13d30965b0e6c21ab69092e93f0ee1562c0c183267f09b9871e3284c` |
| object-003.dpapi | 50.246 | `7cce5cbc33a4d01684ed97ca1a8bbdf4e446cd4a6dc44e4b20fbba18ca512df3` |
| object-004.dpapi | 134.598 | `033ac1ae9f3dfb64d2eff685ae5210d26e719a20ce78b8055341aea6023209cc` |

## Resultado individual das migrações

Cada arquivo passou na conferência de SHA-256 imediatamente antes da chamada individual a `apply_migration` no projeto de Produção. Cada passo exigiu histórico anterior correto, ausência da migração por nome, zero combates ativos e zero esperas de lock. Antes do passo seguinte, foram verificados o incremento do histórico, o hash normalizado do SQL registrado, os corpos criados e os objetos e controles pertinentes à etapa. A pausa abrangeu toda a sequência, inclusive a transição M4–M5.

| Etapa | Versão do arquivo | ID gerenciado em Produção | Resultado |
|---|---|---|---|
| M1 · mira progressiva | `20261119170000` | `20261204235812` | Aplicada e validada |
| M2 · integridade da mira | `20261119200000` | `20261204235823` | Aplicada e validada |
| M3 · classificação de armas | `20261119203000` | `20261204235828` | Aplicada e validada |
| M4 · vínculo arma–luneta | `20261119210000` | `20261204235832` | Aplicada e validada |
| M5 · salvamento legado | `20261124200000` | `20261204235838` | Aplicada e validada |
| M6 · integridade da ficha em combate | `20261125120000` | `20261205000052` | Aplicada e validada |
| COM-14 · persistência e interrupção | `20261127120000` | `20261205000057` | Aplicada e validada |
| COM-14 · adaptador de conflitos | `20261127180000` | `20261205000102` | Aplicada e validada |

## Validação de Produção e segurança

| Verificação | Resultado |
|---|---|
| Histórico e dados | 28 migrações. As contagens e os hashes das 53 tabelas preexistentes coincidiram com o backup, comparando no ledger as 20 linhas originais. |
| RPCs | As 60 assinaturas da referência existiam e coincidiram em dono, modo de segurança, configuração de `search_path` e EXECUTE efetivo para anon, authenticated e service_role na comparação entre ambientes. Com `search_path=pg_catalog`, Homologação reproduziu 60/60 hashes históricos de DDL, e Produção reproduziu 56/60. Os corpos de `calcular_orcamento_inicial_combate`, `gerenciar_acao_combate`, `item_combate` e `sinalizar_mudanca_combate` coincidiram na comparação por tokens com literais preservados, reproduzindo a diferença textual documentada no 13.3. |
| Triggers, índices e Realtime | 28 triggers iguais no escopo comparado, três triggers COM-14 ativos, seis ocorrências habilitadas das proteções M6 de ordem, reuso, TRUNCATE e token. Treze índices equivalentes. A publicação de aplicação continha as dez relações esperadas. |
| Constraints e RLS | 22 constraints e 16 políticas comparadas. A CHECK histórica de `mesa_tokens.owner_type` preservou a definição do backup e os mesmos dois valores aceitos em Homologação. Na política UPDATE de ficha própria, Produção manteve o WITH CHECK explícito do backup. Em Homologação o USING fornece o mesmo predicado efetivo. As demais definições comparadas coincidiram. |
| Schemas privados | RLS, uso dos schemas, leitura das tabelas e permissões das rotinas foram conferidos. Zero tabelas privadas publicadas no Realtime, zero privilégios de leitura dos recibos ou execução das funções privadas para anon e authenticated. O acesso anônimo com perfil `com14` recebeu HTTP 406 / PGRST106. |
| Integridade da mira | Zero vínculos inconsistentes, recibos incompletos, autorizações transitórias ou recibos de interrupção na conferência de saída. O cálculo puro em Produção retornou d4 e d12 para a progressão convencional e d6 e d12 para a progressão com luneta. |
| Advisor | Seis tabelas com RLS e sem políticas, incluindo as tabelas privadas protegidas. Permanecem os avisos sobre `handle_new_user`, pg_net em public, cinco definidoras executáveis por anon, 23 por authenticated e proteção de senhas comprometidas. As permissões das RPCs da versão coincidiram com a referência. O trabalho histórico de revisão de grants continua separado desta publicação. |

As validações remotas usaram leituras e agregados. Nenhuma conta, mesa ou ficha de teste foi criada em Produção. Homologação foi consultada somente para comparação. [Referência de Homologação](referencia-homologacao.json) · [Consultas de pré-verificação](pre-verificacao.sql) · [Consultas de integridade final](integridade-final.sql)

## Build, Git e artefatos

O versionamento mudou em `package.json`, `package-lock.json`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` e `src-tauri/tauri.conf.json`. As alterações nos lockfiles correspondem à versão do aplicativo. O checkout isolado instalou as dependências fixadas pelo npm e executou o build Rust com acesso à rede do Cargo desativado. O script oficial `scripts/build-release.ps1 -SkipPublish` gerou os bundles e assinaturas antes de M1. A distribuição pública segue o formato NSIS usado pela 1.4.7. A varredura de 112 arquivos distribuídos, fontes nativos e configuração encontrou zero credenciais administrativas reconhecíveis ou referências a Homologação. A verificação de sintaxe passou nos 46 módulos JS testados.

| Referência | Identificador |
|---|---|
| Commit de versionamento e referências técnicas | `25edf2bfb19a18ccfbff9b6e05a32d6f8fb0e0d4` |
| Merge em main e alvo da release | `cc11a182e1e154d9a8141c094dae6c1abf3593b4` |
| Árvore idêntica da preparação e do merge | `2e18e4d093834ef1f71c3514144d62c1c8c8ff35` |
| Objeto da tag anotada v1.4.8 | `b3ce328114998c462a775aec9148902c7db13f25` |
| Release GitHub | `469870520`, título **Oeste Sombrio — Versão 1.4.8**, pública, latest, estável |

A main e a tag foram enviadas em push atômico. Os três anexos foram baixados do rascunho e verificados antes da publicação. Depois da publicação, os downloads anônimos reproduziram os mesmos SHA-256. [Commit da distribuição](https://github.com/blackphoenix777/Oeste-Sombrio/commit/cc11a182e1e154d9a8141c094dae6c1abf3593b4)

| Arquivo público | ID GitHub | Bytes | SHA-256 |
|---|---:|---:|---|
| Dark.West.Character.Sheet_1.4.8_x64-setup.exe | 834527360 | 5.608.622 | `127bda5226d1f11d60c5d362b4fae8b133904ad22f0bc986bcdff203b2840a08` |
| Dark.West.Character.Sheet_1.4.8_x64-setup.exe.sig | 834527438 | 440 | `1ff60448f9946ca1e2f6410b00a90283472cbc1aa53fca1969d10e1b478a1db6` |
| latest.json | 834527473 | 890 | `7fdf79e56366366c53391f3b6611b9d204e27a232eb6ceb98a8876da54d78d59` |

O manifesto retornou 1.4.8, plataforma `windows-x86_64`, URL da tag e assinatura idêntica ao arquivo .sig. A chave pública embarcada na tag 1.4.7, ID `F08EB962D585140A`, validou o conteúdo e o comentário autenticado Minisign. Um byte alterado em memória invalidou a assinatura. A chave foi preservada. O NSIS apresentou Authenticode `NotSigned`, com possibilidade de aviso do Windows SmartScreen. [Instalador oficial](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.8/Dark.West.Character.Sheet_1.4.8_x64-setup.exe) · [Assinatura do atualizador](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.8/Dark.West.Character.Sheet_1.4.8_x64-setup.exe.sig)

O executável extraído do NSIS tem 15.064.576 bytes, arquitetura PE AMD64, produto Dark West Character Sheet e versões de arquivo e produto 1.4.8. Seu SHA-256 é `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`. A comparação inicial com o executável anterior ao empacotamento apontou três bytes distintos. Eles são a marca de bundle que o Tauri altera de `UNK` para `NSS`, conforme o log de build. Reproduzida essa substituição em memória, o hash do arquivo completo coincidiu com o do executável extraído.

## Testes e atualização de ponta a ponta

| Escopo | Evidência |
|---|---|
| Mira, luneta, vínculo, cancelamento e Turn Tracker | Regras puras e auditoria SQL passaram. Em Chrome com transporte de teste, **66/66** verificações passaram, incluindo investimento de ações, limites, seleção da arma vinculada, salvamento dos componentes, gasto idempotente, preservação de munição, reconexão, interrupção pelo Xerife e apresentação do conflito 40001. |
| Xerife 6B | **32/32** verificações da suíte de combate de instâncias passaram em loopback, incluindo consumo único, persistência de estado de combate, releitura após 409 e tratamento distinto de timeout. |
| Inicialização do produto | O executável extraído e a versão instalada abriram em perfis WebView2 temporários. A ponte nativa retornou 1.4.8, o formulário de login ficou visível e os módulos de mira e Turn Tracker carregados tiveram hashes iguais aos do checkout. |
| Compatibilidade histórica | O catálogo de Produção manteve as RPCs legadas. O ensaio 13.3 no clone demonstrou salvamento legado com vínculo preservado, persistência entre rodadas, concorrência, entrega Realtime entre duas sessões e preservação dos 26 recibos de interrupção no rollback. As 66 verificações anteriores em WebView2 e o login sintético nos serviços isolados são evidências históricas. A execução atual não fez login com conta de jogador nem repetiu uma partida completa em Produção. |
| Atualização real | A instalação registrada do computador estava em 1.4.6. Após backup DPAPI e conferência de **588 arquivos** dos perfis Local e Roaming, o instalador público verificado estabeleceu a 1.4.7. Em perfil WebView2 temporário, o plugin Tauri dessa instalação consultou o canal público, encontrou 1.4.8, baixou, verificou e instalou o NSIS. A 1.4.8 instalada reproduziu o SHA-256 do executável da release e foi reaberta. A leitura inicial durante a substituição do binário encontrou o lock do NSIS. A leitura concluída após a instalação confirmou o hash. |
| Preservação local | Releitura dos **588 arquivos originais**, zero ausentes e zero hashes divergentes. SHA-256 do backup cifrado de perfil `c78b0f5b57aceaf7e6c7c748a944513d76adc6e1e6e89579aca4d21cf2249732`. |

## Verificação pública e riscos residuais

Após a publicação, Auth e Data API responderam HTTP 200, e o Realtime aceitou uma inscrição anônima sem envio de mensagens à mesa. Entre **00:09:36 e 00:12:50 UTC de 05/12**, os logs consultados mostraram dois HTTP 200 e um 406 esperado da tentativa de selecionar o schema privado. Nesse intervalo apareceram um evento informativo de Auth, três informativos de Realtime e um registro PostgreSQL de nível LOG. Não foram observados HTTP 5xx, chamadas RPC com falha ou HTTP 409 nesse recorte. O 409 deliberado de conflito de versão foi exercitado em teste sintético. A observação não mede adoção ou funcionamento em todos os computadores dos jogadores.

O proprietário adiou três provas: execução integral do binário público 1.4.7 em VM isolada, abertura do backup real por chave portátil independente de DPAPI e comprovação do RTO integrado de 60 minutos. **As três permanecem pendentes.** A prova local de atualização cobre o mecanismo de distribuição. A recuperação das duas mídias reais ainda depende do perfil Windows. O Docker Desktop não ficou pronto dentro do prazo da tentativa de partida, e não houve nova restauração Docker nesta operação. Abertura DPAPI, hashes, catálogo e equivalência com os dados restaurados no 13.3 foram comprovados.

Nenhum rollback de Produção foi necessário. Em incidente posterior, preservar os recibos M5/COM-14 e reconciliar gravações legítimas desde a reabertura antes de considerar restauração. A reversão de M6 exige contenção das escritas. Retirar o manifesto novo não provoca downgrade automático dos clientes já atualizados. Para o acompanhamento posterior, observar especialmente falhas de atualização, HTTP 5xx, erros de RPC e desconexões de Realtime nas primeiras mesas com a 1.4.8. A operação encerrou sem agendamento e sem iniciar a COM-15.
