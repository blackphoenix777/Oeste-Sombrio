# 15 — Publicação oficial do Oeste Sombrio 1.4.9

**OESTE SOMBRIO 1.4.9 — PUBLICADA OFICIALMENTE**

Em 12/12/2026 às **20h56min11s de Brasília** (23:56:11 UTC), o GitHub publicou a [release v1.4.9](https://github.com/blackphoenix777/Oeste-Sombrio/releases/tag/v1.4.9), ID `479942011`, como versão estável mais recente. O [canal automático](https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json) entregou a versão 1.4.9. A conferência pública terminou às 20h56min38s. Os horários locais deste registro usam UTC−3.

Os **15 critérios de publicação foram aprovados**. O resultado comprova a disponibilidade e a integridade da distribuição. O ciclo automático completo entre clientes permanece pendente.

## Critérios

| Critério | Resultado | Evidência |
|---|---|---|
| Integridade da candidata | APROVADO | 295 caminhos conferidos no Git e em disco, 179 entradas de build, 75 entradas da candidata e 35 migrações |
| Consolidação do Git | APROVADO | Avanço direto da main a partir da base oficial. Push atômico sem força, com revisão do conjunto de arquivos |
| Commit publicado | APROVADO | [08a41c5](https://github.com/blackphoenix777/Oeste-Sombrio/commit/08a41c59e8e204c970d435bc16b8a535fe9ef7d0) tem como pai direto a candidata congelada |
| Tag v1.4.9 | APROVADO | Tag anotada nova. Referência Git e API apontaram para o mesmo commit |
| Liberação controlada da guarda | APROVADO | Remoção exclusiva do arquivo de bloqueio após autorização e verificações. Controles preservados |
| Integridade do NSIS | APROVADO | 5.662.983 bytes. Mesmo pacote do piloto manual |
| Integridade do MSI | APROVADO | 7.139.328 bytes. Validação estrutural e de distribuição. Sem instalação real |
| Assinaturas Tauri | APROVADO | Dois pacotes, comentários autenticados, controles negativos e nova verificação dos downloads |
| Release pública | APROVADO | Página HTTP 200, versão estável, mais recente, cinco arquivos distintos |
| latest.json | APROVADO | Canal HTTP 200, versão 1.4.9, notas, data, URLs e assinaturas conferidas |
| Downloads públicos | APROVADO | 5/5 arquivos da tag baixados sem autenticação com HTTP 200 |
| Correspondência dos hashes | APROVADO | Originais, metadados GitHub e arquivos baixados do rascunho e da publicação iguais |
| Preservação da versão 1.4.8 | APROVADO | Tag, commit, ID da release, três IDs de arquivos, nomes, tamanhos e hashes preservados |
| Preservação do banco | APROVADO | Nenhuma operação em Produção nesta janela. Conferência local dos manifestos |
| Preservação da DEC-09 | APROVADO | Alcance histórico mantido, sem alteração de public.fichas ou Realtime |

## Autorização e rastreabilidade

O proprietário autorizou expressamente a liberação da guarda, consolidação no Git, push, tag, release pública, atualização do canal e verificação dos downloads. Aceitou as ressalvas do piloto para esta publicação. A homologação de COM-15 a COM-24, a consolidação das operações transacionais, a validação complementar de Produção e o piloto manual fundamentaram a liberação.

Foram consultados os relatórios [01](01-preparacao-versao-149.md), [03](03-validacao-distribuicao.md), 06, 12, 13 e 14 da preparação. Os últimos quatro permaneceram no acervo local. O relatório 12 registra 28 migrações anteriores e sete aplicadas. O 13 registra 13/13 critérios aprovados e os quatro conjuntos de adesão vazios no corte. O 14 registra 14 aprovações, uma leitura remota inconclusiva e nenhuma reprovação. Não foram repetidos esses ensaios.

| Referência | Identidade verificada |
|---|---|
| Repositório | [blackphoenix777/Oeste-Sombrio](https://github.com/blackphoenix777/Oeste-Sombrio), público, ID 1454462930, branch padrão main |
| Origem local | `.worktrees/com15`, branch `feature/com15-com17-attack-preparation` |
| main anterior e pai da candidata | `668235697f21dff30572e97cf9dbe2d5ad5fc4e5` |
| [Candidata congelada](https://github.com/blackphoenix777/Oeste-Sombrio/commit/ddb7177d7c56fe71fb370ddcc66bef5df6debf54) | `ddb7177d7c56fe71fb370ddcc66bef5df6debf54` |
| Árvore congelada | `4605567d4f52eb8fe639042d6dc867adda306fd3` |
| Commit de distribuição | `08a41c59e8e204c970d435bc16b8a535fe9ef7d0` |
| Árvore da distribuição | `1f5212102ca8e404753a04a9dee32183a6f0004e` |
| Objeto da tag anotada v1.4.9 | `4ffdd03c96f7c7eca7c623aa3c4c6c66a8c6258c` |

A candidata já continha as alterações aprovadas em 124 caminhos. A revisão dos arquivos e dos alertas de privacidade identificou dados sintéticos de testes, identificadores de laboratório e nomes de recursos gráficos. Não foram acrescentados dados de usuários, credenciais, perfis, artefatos de laboratório, backups, dependências locais ou evidências privadas. O registro de publicação é documental e posterior à tag.

Às 20h50min58s, a consulta autenticada identificou a 1.4.8 como mais recente, sem rascunho ou release 1.4.9 e sem execução ativa. Às 20h52, foram reconferidos os dados, a ausência da tag e a viabilidade do avanço da main com push de simulação.

**Guarda.** Às 20h54min28s, o [único delta em relação à candidata](https://github.com/blackphoenix777/Oeste-Sombrio/compare/ddb7177d7c56fe71fb370ddcc66bef5df6debf54...08a41c59e8e204c970d435bc16b8a535fe9ef7d0) foi a retirada de `database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO`, SHA-256 `724be9f25e4966f2026d07bffbc137ecf0f7c5b86c797eaa63e8b2bace429022`. O [workflow](../../.github/workflows/release.yml) exige workflow_dispatch antes e depois da consolidação. O workflow e o [script local](../../scripts/build-release.ps1) mantêm a verificação para novas guardas. Nenhum deles foi acionado. A publicação seguiu o procedimento controlado de rascunho pela API do GitHub, com os pacotes já assinados. Zero execuções de Actions encontradas para o commit de distribuição.

O push atômico da main e da tag terminou às 20h54min52s. A verificação remota confirmou a identidade da tag, a ancestralidade e o destino. Não houve reescrita de histórico, substituição de tags, nova compilação, instalação ou alteração funcional.

## Manifestos de origem

| Referência | SHA-256 |
|---|---|
| [Mapa da candidata](correspondencia-piloto.tsv) | `e2a89f0a62f4aef2ed5db7a97159c31e9a17417855c794aadaee30746008b1ff` |
| [Entradas do build](evidencias/entradas-build.tsv) | `206fd84e157ece38507adbad758afa42c1334594508a02ca848eab52fb7acb71` |
| [Manifesto de 75 entradas](../com21-operacoes-transacionais/manifesto-sha256.tsv) | `09d8bf8a9377bbea0b87ca7289e401cd0c9c864a7ce23fa25339a8842fc3894c` |
| [Índice das 98 evidências](manifesto-evidencias-sha256.tsv) | `0d23c6bac25025b65d820f7c822cca70d2578e2d2ebb680587f56ff7bcbef610` |
| [Índice dos seis artefatos locais](manifesto-artefatos-sha256.tsv) | `deb51c311216b188fb523d32c135b3fbc092df82bdc685535f8e43a44208a8e1` |
| Manifesto de conciliação local das 35 migrações do relatório 12 | `2a604314765b3c7845712df1789bc9d5375be4137eb33fb134bb7543569cbd1e` |

Para reproduzir a verificação dos manifestos originais, usar a candidata congelada, na qual a guarda ainda existe. Os 35 blobs SQL e os arquivos conciliados em LF coincidiram com os hashes registrados. A conferência não executou SQL.

## Distribuição e downloads

Entre 20h55min01s e 20h55min56s foram criados o rascunho e seus cinco anexos, com releitura dos bytes. O primeiro controle de URL reteve a promoção porque o GitHub usa um caminho temporário untagged enquanto a release é rascunho. Após conferir sua associação ao mesmo ID, à tag e à revisão, os cinco arquivos foram baixados por ID com HTTP 200. Nenhum arquivo foi substituído. O manifesto sempre usou os endereços definitivos. A promoção ocorreu apenas depois das conferências.

Às 20h56min11s a release passou a pública e mais recente. Das 20h56min28s às 20h56min38s, a página, o canal e os cinco links definitivos abaixo foram verificados sem autenticação. O GitHub retornou os mesmos cinco IDs, sem nomes repetidos ou divergências.

| Arquivo da release | ID | Bytes | SHA-256 |
|---|---:|---:|---|
| [Dark.West.Character.Sheet_1.4.9_x64-setup.exe](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.9/Dark.West.Character.Sheet_1.4.9_x64-setup.exe) | 872274020 | 5.662.983 | `7654a6b4efbc9aa5d28266fbaadee7940baa15cb8bbc71606cae7a88adf20515` |
| [Assinatura NSIS](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.9/Dark.West.Character.Sheet_1.4.9_x64-setup.exe.sig) | 872274098 | 440 | `6ddbbee54aea95c61b0a1da26b8598fc6ef3cc5c88a955fa8abd603d3cb7bd01` |
| [Dark.West.Character.Sheet_1.4.9_x64_en-US.msi](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.9/Dark.West.Character.Sheet_1.4.9_x64_en-US.msi) | 872274138 | 7.139.328 | `9162c6947946d897166355442e28cbc6fe34b8f04eb58fd93dd061457c5244fa` |
| [Assinatura MSI](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.9/Dark.West.Character.Sheet_1.4.9_x64_en-US.msi.sig) | 872274238 | 440 | `4e6296d942ac4495b4f86c5dfbb43460ddf3474b3c3ebf559d1474d5c4fea530` |
| [latest.json fixado na 1.4.9](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.9/latest.json) | 872274286 | 3.931 | `09d3a0f730af539334ba716487e67d1ea5e2f4473f3eebdd8663ede009c8f5ed` |

Para ambos os instaladores, a verificação Tauri usou a chave pública da 1.4.8, Ed25519 com pré-hash BLAKE2b-512 e comentário autenticado. A mutação de um byte em memória foi rejeitada. O EXE standalone de 15.117.824 bytes, SHA-256 `5ccb348989ea35d7183b5a9aabdc11bb96e954f2b14e3b7db903e14c15ef8c4c`, permaneceu local. O manifesto proposto da preparação também permaneceu local.

### Canal automático

O manifesto final foi preparado com `pub_date` de `2026-12-12T23:53:50.889Z`, antes do envio ao rascunho. A hora de publicação efetiva registrada pelo GitHub foi `2026-12-12T23:56:11Z`. O endpoint histórico e a chave de verificação foram mantidos. O canal e o link fixo retornaram os mesmos 3.931 bytes. A versão, as notas, os endereços e as assinaturas incorporadas foram comparados diretamente com a distribuição.

| Entrada Windows x64 | Pacote |
|---|---|
| `windows-x86_64` | NSIS por padrão, conforme a preparação |
| `windows-x86_64-nsis` | NSIS para clientes identificados como NSIS |
| `windows-x86_64-msi` | MSI para clientes identificados como MSI |

O plugin Tauri 2.14.1 das duas revisões prevê a consulta por tipo de pacote e a alternativa genérica. As três entradas reutilizam os dois pacotes assinados. Não existem outros sistemas ou arquiteturas anunciados. As notas publicadas partiram das [notas preparadas](notas-de-lancamento.md) e explicam que as automações dependem de adesão controlada por mesa.

## Histórico, banco e ressalvas aceitas

A [release 1.4.8](https://github.com/blackphoenix777/Oeste-Sombrio/releases/tag/v1.4.8), ID `469870520`, conservou a tag anotada `b3ce328114998c462a775aec9148902c7db13f25` e o commit `cc11a182e1e154d9a8141c094dae6c1abf3593b4`. A comparação antes e depois pela API conservou os IDs 834527360, 834527438 e 834527473, com os respectivos nomes, tamanhos e hashes do instalador, da assinatura e do manifesto. O SHA-256 do manifesto histórico continua `7fdf79e56366366c53391f3b6611b9d204e27a232eb6ceb98a8876da54d78d59`.

Nenhuma operação de banco, alteração de esquema, RLS, grants, publicação Realtime, correção de public.fichas ou ativação de mesas foi realizada. **A DEC-09 continua limitada ao risco histórico de exposição de UUID e metadados dos eventos DELETE de public.fichas.**

O proprietário aceitou para esta publicação os limites abaixo.

- O piloto cobriu a atualização manual pelo NSIS. A atualização automática completa da 1.4.8 para a 1.4.9, incluindo troca do executável e reinício, continua sem comprovação e permanece registrada para PLAT-03.
- A leitura remota completa de mesa e ficha pela instalação nativa 1.4.9 não foi ensaiada. Pode persistir uma cópia transitória do formulário descartável no WebView.
- Ambos os instaladores têm assinatura Tauri válida e não possuem Authenticode. O MSI teve validação estrutural, sem instalação real nesta versão.
- Recuperação independente de DPAPI, restauração em outra máquina e RTO de 60 minutos permanecem sem comprovação.

A distribuição terminou sem falha material e sem necessidade de contingência. A instalação do proprietário não foi alterada nesta janela. A autorização termina com a entrega deste registro.
