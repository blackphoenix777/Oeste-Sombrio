# 12 · Publicação oficial do Oeste Sombrio 1.4.10

**OESTE SOMBRIO 1.4.10 — PUBLICAÇÃO OFICIAL NSIS CONCLUÍDA E VALIDADA**

Em **13/12/2026 às 17h57min21s de Brasília** (`2026-12-13T20:57:21Z`), o GitHub publicou a [release estável v1.4.10](https://github.com/blackphoenix777/Oeste-Sombrio/releases/tag/v1.4.10), ID `480800279`, com o título “Oeste Sombrio 1.4.10”. O [canal histórico](https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json) entregou o mesmo manifesto da versão. Foram verificados os quatro anexos públicos. A autorização do proprietário abrangeu a promoção da revisão e a distribuição NSIS.

**Quem está na 1.4.9 utilizará o atualizador anterior para receber a 1.4.10.** A janela de progresso estará disponível nas atualizações iniciadas a partir da 1.4.10. Instalações MSI ou de tipo indeterminado não recebem esta oferta automática. Usuários MSI devem aguardar orientação específica.

## Revisão e controles prévios

Repositório público [blackphoenix777/Oeste-Sombrio](https://github.com/blackphoenix777/Oeste-Sombrio), ID `1454462930`. Autenticação e permissão de escrita confirmadas. Remotos de leitura e envio coincidentes. A worktree `release/1.4.10` estava limpa.

| Marco | Identificador Git |
|---|---|
| Tag anterior v1.4.9, commit | `08a41c59e8e204c970d435bc16b8a535fe9ef7d0` |
| main inicial, ancestral da distribuição | `4d06e0281d3aacbbbd592df13e23c294f922583b` |
| [Compilação](https://github.com/blackphoenix777/Oeste-Sombrio/commit/98a677749c00011fedbbbc58798530ce04a290eb) | `98a677749c00011fedbbbc58798530ce04a290eb` |
| Árvore da compilação | `3bcc156f573a5908b345cd76780f26da9797644c` |
| Evidências de preparação | `22a5bdbb00357ec045e2402d1e83488115c9428d` |
| [Distribuição, main local e remota e destino da tag](https://github.com/blackphoenix777/Oeste-Sombrio/commit/b2dbc5a477c01cb8d430b6358686b8b4e7700048) | `b2dbc5a477c01cb8d430b6358686b8b4e7700048` |
| Árvore publicada | `37ebe9fe256581e68876236ecb4b747aa75663da` |
| Objeto da tag anotada v1.4.10 | `e1ab1ba86f4542935aa1d3b4ea2f377afb84fa34` |

A verificação reutilizou os relatórios [07](07-consolidacao-e-preparacao.md), [09](09-implantacao-fase-a.md), [10](10-preparacao-release-1410.md) e [11](11-roteamento-distribuicao-nsis.md), os manifestos [10](10-manifesto-sha256.tsv) e [11](11-manifesto-sha256.tsv), a [evidência de roteamento](11-evidencias-roteamento.json) e as [notas aprovadas](11-notas-1410-nsis.md). Nenhuma homologação foi repetida.

- O diff completo e as adições no histórico de oito commits abrangeram 70 arquivos. A revisão dos alertas identificou ícones iOS, identificadores técnicos de MSI e sessão sintética de teste. Não foram identificados segredos, perfis, dados pessoais de jogadores, backups, binários, laboratórios descartáveis ou evidências privadas no envio.
- As [182 entradas](10-entradas-1410.tsv) conferiram em bytes e hashes com a origem e a representação de build. A comparação com os blobs admitiu LF/CRLF conforme documentado, inclusive a conversão de Cargo.toml na cópia de compilação. Os nove arquivos posteriores ao build são documentação e evidências 10 e 11. As fontes, dependências e configurações da compilação permaneceram intactas. O identificador `com.stefano.darkwest`, a chave pública e o endpoint coincidem com v1.4.9.
- As [36 migrações](10-migracoes-1410.tsv) conferiram por nome, posição, bytes e SHA-256 dos blobs. Frente à v1.4.9, as primeiras 35 permanecem idênticas. A única inclusão ativa, `20261213155349_com22a_a.sql`, tem 9.019 bytes e SHA-256 `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f`. A já estava aplicada. F e B continuam fora da pasta ativa.
- A API confirmou um único workflow, `.github/workflows/release.yml`, com o mesmo blob da revisão inspecionada e acionamento exclusivo por `workflow_dispatch`. Nenhum disparo por push, tag ou release. Zero webhooks, deployments ou verificações de integração na main. As sete execuções anteriores estavam encerradas e a contagem permaneceu em sete após a publicação. Nenhum dispatch foi solicitado.
- A última versão era v1.4.9, ID `479942011`. O canal respondia 302 → 302 → 200, SHA-256 `09d3a0f730af539334ba716487e67d1ea5e2f4473f3eebdd8663ede009c8f5ed`. Nenhuma tag, release ou rascunho v1.4.10 existia. Após simulação e nova consulta, o push atômico avançou main por fast-forward e criou a tag às 20:55:47 UTC. Sem força, substituição ou reescrita.

## Rascunho e publicação

O rascunho foi confirmado às 20:56:15 UTC. O texto da release coincide com o arquivo de notas. Os quatro arquivos vieram exclusivamente de `artefatos-1410/nsis-exclusivo/`. Foram conferidas as entradas documentais e de código dos manifestos anteriores e as quatro entradas exclusivas do 11. O manifesto da pasta superior não foi utilizado. Não houve compilação ou nova assinatura.

A checagem inicial de URLs pausou ao encontrar o endereço temporário `untagged-…` do rascunho. Confirmados o ID, a tag e o destino, a validação usou os IDs autenticados dos anexos. Nenhum arquivo foi substituído. Os quatro downloads autenticados retornaram 302 → 200 e corresponderam byte a byte ao lote final antes da publicação, às 20:57:20.773 UTC. A publicação ocorreu por alteração do próprio rascunho para estável mais recente.

O candidato de 2.457 bytes, SHA-256 `544b5ea7575604d05e38922e913763cca780434b71839bb1cc071bf2ff3587cb`, foi preservado. Só `pub_date` mudou de `2026-12-13T20:22:19.724Z` para `2026-12-13T20:57:17.801Z` na geração do manifesto definitivo. O GitHub registrou `published_at` 3,199 segundos depois, após o envio e a conferência obrigatória. A comparação byte a byte descontando a data e a comparação dos objetos JSON confirmaram a identidade dos demais campos.

O [manifesto definitivo](12-latest-publicado.json) contém `1.4.10` e somente `windows-x86_64-nsis`. Não há fallback genérico ou MSI. A URL aponta diretamente ao instalador abaixo. O campo `signature` é idêntico ao conteúdo integral do .sig. A verificação independente conferiu o identificador da chave, a assinatura Ed25519 do resumo BLAKE2b-512 e a assinatura do comentário autenticado, com a chave pública oficial do Tauri, na origem, no rascunho e no download público.

## Integridade e acesso público

| Anexo | ID | Bytes | SHA-256 |
|---|---:|---:|---|
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/Dark.West.Character.Sheet_1.4.10_x64-setup.exe) | 876367543 | 5665991 | 167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469 |
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig) | 876367649 | 444 | f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82 |
| [latest.json](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/latest.json) | 876371097 | 2457 | eb2dd17992af881e34da5633467ca1c6842e695e98420c37617542b85271ffc1 |
| [notas-de-lancamento.md](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/notas-de-lancamento.md) | 876367687 | 1696 | 04d251ddcca0d5f05cb42decf995e8a707d244e480d2d7bc796900bed0800241 |

[Manifesto SHA-256 da distribuição](12-distribuicao-sha256.tsv) · [Evidência sanitizada](12-evidencias-publicacao.json) · [Manifesto de integridade do registro](12-manifesto-sha256.tsv)

A verificação final ocorreu entre 20:57:56.452 e 20:57:59.485 UTC, em diretório temporário independente. A página retornou HTTP 200. Cada URL direta retornou 302 → 200. O canal histórico retornou 302 → 302 → 200, passando por `/releases/download/v1.4.10/latest.json`. Os downloads terminaram em `release-assets.githubusercontent.com` por HTTPS. A releitura dos quatro arquivos e do manifesto via latest confirmou os tamanhos e hashes acima.

A página e os downloads foram acessados sem autenticação. A API anônima retornou 403 por esgotamento de cota ao consultar a branch. Os metadados de main, tag, release e histórico foram confirmados pela API autenticada e as referências foram reconferidas por Git. As tags v1.4.1 a v1.4.9 mantiveram os mesmos objetos e destinos. Os nove registros anteriores, incluindo um rascunho histórico, conservaram IDs, datas de publicação, estados, hashes dos textos e os 29 anexos com IDs, nomes, tamanhos, estados e digests informados pelo GitHub. Os MSI históricos continuam disponíveis. A comparação histórica não exigiu baixar de novo os 29 arquivos.

## Matriz final

| ID | Critério | Resultado | Evidência |
|---|---|---|---|
| P01 | Identidade do repositório | APROVADO | ID, remoto, main e autorização de escrita |
| P02 | Revisão aprovada | APROVADO | 182 entradas e nove diferenças documentais |
| P03 | Main sem reescrita | APROVADO | Avanço atômico de 4d06e02 a b2dbc5a |
| P04 | Migrações | APROVADO | 35 intactas e somente A na posição 36 |
| P05 | Tag v1.4.10 | APROVADO | Objeto anotado aponta a b2dbc5a |
| P06 | NSIS original | APROVADO | 5.665.991 bytes e hash aprovado |
| P07 | Assinatura Tauri | APROVADO | Pacote e comentário verificados |
| P08 | Notas | APROVADO | Corpo e anexo coincidem com o aprovado |
| P09 | Manifesto NSIS | APROVADO | Uma plataforma e assinatura exata |
| P10 | Nenhum MSI nesta release | APROVADO | Lista exata de quatro anexos |
| P11 | Release pública | APROVADO | HTTP 200, estável, sem pré-release |
| P12 | Endpoint latest | APROVADO | Mesmo JSON da v1.4.10 |
| P13 | Downloads públicos | APROVADO | 4/4 relidos e verificados |
| P14 | Instalação oficial preservada | APROVADO | Somente transferência e leitura de arquivos isolados. Nenhum instalador ou aplicativo executado |
| P15 | Produção e decisões | APROVADO | Sem operação de banco ou implantação. Controles de automação conferidos |

P14 e P15 registram o escopo das operações realizadas. Não houve teste da instalação do proprietário, consulta a Produção ou Homologação remota, mudança de RLS, Realtime, migrações remotas, grants ou reparo de histórico. Nenhum aplicativo foi atualizado por esta execução.

## Limitações preservadas

A publicação não comprova adoção, instalação nativa dos artefatos públicos, nem o ciclo automático de cada cliente. A homologação da PLAT-03 permanece restrita a NSIS. U18 MSI segue adiada. Persistem a ausência de Authenticode, a janela de atualização visual após revogação de autoridade e os limites de recuperação independente de DPAPI. Não se comprovou restauração em outra máquina ou RTO de 60 minutos.

F segue suspensa e B em NO-GO. DEC-08 preservada. DEC-09 vigente no risco histórico de exposição de UUID e metadados dos eventos DELETE de `public.fichas`. Não se iniciou janela de transição, fim de suporte ou novo bloco de desenvolvimento. Este registro posterior à publicação permanece local e não altera o commit da tag.
