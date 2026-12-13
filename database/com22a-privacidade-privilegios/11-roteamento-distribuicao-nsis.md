# 11 · Roteamento da distribuição exclusiva NSIS da 1.4.10

**VERSÃO 1.4.10 — DISTRIBUIÇÃO EXCLUSIVA NSIS APTA A SOLICITAR PUBLICAÇÃO**

**GO técnico para solicitar autorização somente para NSIS.** A versão anterior do manifesto encaminhava MSI para NSIS quando faltava a chave específica do MSI. A variante com apenas `windows-x86_64-nsis` eliminou essa seleção. Uma instalação sem plataforma compatível pode mostrar erro ao verificar manualmente. Isso precisa ser considerado no atendimento aos usuários.

13/12/2026 · Branch local `release/1.4.10` · [Preparação 10](10-preparacao-release-1410.md) · [Evidências de roteamento](11-evidencias-roteamento.json) · [Manifesto SHA-256](11-manifesto-sha256.tsv) · [Notas atualizadas](11-notas-1410-nsis.md).

## Conjunto reservado para eventual publicação

Usar exclusivamente o subdiretório [nsis-exclusivo](artefatos-1410/nsis-exclusivo/). O [latest.json original](artefatos-1410/latest.json) da pasta superior é o controle histórico de três entradas. Ele não deve ser enviado para esta distribuição. As notas também integram o campo `notes` do manifesto restrito.

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe](artefatos-1410/nsis-exclusivo/Dark.West.Character.Sheet_1.4.10_x64-setup.exe) | 5.665.991 | `167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469` |
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig](artefatos-1410/nsis-exclusivo/Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig) | 444 | `f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82` |
| [latest.json](artefatos-1410/nsis-exclusivo/latest.json) | 2.457 | `544b5ea7575604d05e38922e913763cca780434b71839bb1cc071bf2ff3587cb` |
| [notas-de-lancamento.md](artefatos-1410/nsis-exclusivo/notas-de-lancamento.md) | 1.696 | `04d251ddcca0d5f05cb42decf995e8a707d244e480d2d7bc796900bed0800241` |

O único destino é [a URL futura do instalador NSIS](https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/Dark.West.Character.Sheet_1.4.10_x64-setup.exe). O conteúdo de `signature` corresponde ao arquivo NSIS `.sig`. Nenhuma chave genérica ou MSI. A versão continua 1.4.10. O campo `pub_date` conserva o valor de preparação `2026-12-13T20:22:19.724Z`. Atualizar a data efetiva e recalcular o SHA-256 do JSON somente na publicação autorizada. Os instaladores e as assinaturas não precisam de alteração para essa mudança de data.

As notas anteriores foram preservadas e receberam um parágrafo sobre disponibilidade NSIS, ausência de atualização automática MSI e casos sem identificação. Usuários MSI devem aguardar orientação específica. Não há instrução de instalar NSIS por cima de MSI nem encerramento de suporte. A passagem 1.4.9 → 1.4.10 continua usando o atualizador antigo. O modal novo aparece em atualizações iniciadas a partir da 1.4.10.

## Revisões, dependências e seleção

| Cliente | Commit local | Updater JS / Rust | Tauri / tauri-utils |
|---|---|---|---|
| 1.4.8 | `cc11a182e1e154d9a8141c094dae6c1abf3593b4` | 2.14.1 / 2.14.1 | 2.12.5 / 2.10.2 |
| 1.4.9 | `08a41c59e8e204c970d435bc16b8a535fe9ef7d0` | 2.14.1 / 2.14.1 | 2.12.5 / 2.10.2 |
| 1.4.10 | `98a677749c00011fedbbbc58798530ce04a290eb` | 2.14.1 / 2.14.1 | 2.12.5 / 2.10.2 |

A árvore da compilação é `3bcc156f573a5908b345cd76780f26da9797644c`. O registro 10 está em `22a5bdbb00357ec045e2402d1e83488115c9428d`. O ensaio reutiliza R01–R15 e verifica os 21 itens do manifesto 10 antes e depois. O código do produto, os locks, a configuração e os artefatos originais permaneceram intactos.

Consultei a [documentação oficial do updater](https://v2.tauri.app/plugin/updater/) para o formato estático e o conteúdo da assinatura, e a [API JavaScript](https://v2.tauri.app/reference/javascript/updater/) para o contrato de `check()`. A ordem de busca abaixo foi conferida nos fontes das versões travadas e testada diretamente. SHA-256 dos arquivos de dependência conferidos contra os três Cargo.lock antes de extrair os módulos locais.

- `tauri-utils 2.10.2/src/platform.rs`, linhas 357–377. O campo interno `__TAURI_BUNDLE_TYPE_VAR_` seguido de `NSS` ou `MSI` identifica o instalador. No Windows, o marcador `UNK` e um campo sem identificador reconhecível produzem `None`. O reconhecimento depende do campo no binário. O registro do Windows não foi usado para decidir a rota.
- `tauri-plugin-updater 2.14.1/src/updater.rs`, linhas 533–663, 688–772 e 1871 em diante. Os três clientes usam o construtor padrão, sem alvo personalizado ou comparador próprio. O plugin compara as versões antes de buscar o pacote. Versão igual ou inferior retorna `Ok(None)`. Para uma versão mais nova, o seletor procura URL e assinatura de `windows-x86_64-{instalador}` e depois de `windows-x86_64`. Sem identificação, tenta apenas a genérica. A ausência de correspondência retorna `Err(TargetsNotFound(...))`. O arquivo `error.rs` serializa o erro como texto.
- Os controles positivos vieram da cópia integral do manifesto 10. O controle M03 removeu apenas a chave MSI. A URL e a assinatura efetivamente selecionadas em M03 foram as do NSIS genérico. A nova variante retira também a chave genérica. A chave NSIS específica é autossuficiente para clientes reconhecidos.

## Prova executável

Executado no Windows x64, de 17h40min56s a 17h41min02s de Brasília. Um programa Rust descartável incluiu os módulos originais `updater.rs`, `config.rs` e `error.rs` da crate 2.14.1, compilados com as opções do plugin e ligados a 20 dependências locais com versões conferidas. Não houve recompilação do aplicativo. O programa forneceu o contexto de execução, a versão atual e o endpoint local. Não reimplementou os critérios de versão ou de seleção.

Quatro cópias do executável de ensaio reproduziram o campo NSIS, MSI, UNK ou em branco. O preenchimento em branco testou ausência de identificação reconhecível, sem presumir um quarto tipo de instalador. O teste confirmou diretamente `Some(Nsis)`, `Some(Msi)`, `None` e `None`. Nenhum executável oficial foi editado. O relatório 10 comprova separadamente a presença dos marcadores nos pacotes da 1.4.10.

- O método real `Updater::check()` fez 36 GETs de metadados em servidor HTTPS exclusivo de 127.0.0.1, sem proxy, com certificado temporário confiado apenas pelo cliente de ensaio e redirecionamentos desabilitados. O servidor retornou o JSON diretamente. Para cada caso, `restore_update()` sobre os mesmos bytes produziu a mesma seleção, ausência ou erro. Os 36 pedidos corresponderam, na ordem, aos manifestos esperados. Nenhuma chamada de download ou instalação, nenhuma solicitação de pacote ou redirecionamento no ensaio.
- O conjunto incluiu 21 consultas M01–M07 com os três clientes, sete controles adicionais com metadados sintéticos superiores para o cliente 1.4.10 e oito verificações M08–M09. Foram 12 seleções, 15 retornos sem atualização e nove erros de plataforma. Os controles superiores usaram 1.4.11, endereços `example.invalid` e metadados fictícios, sem acesso aos endereços ou validação de um pacote futuro. Eles distinguem a escolha de plataforma da recusa antecipada de uma versão igual. Não representam uma nova release.
- Para as oito seleções com pacotes reais, `Update::verify` verificou os bytes locais já disponíveis e recusou uma mutação em memória. Uma segunda verificação independente validou as duas assinaturas Ed25519 sobre BLAKE2b-512 e os comentários autenticados com a chave histórica da 1.4.9. As cópias adulteradas foram rejeitadas. Nenhuma chave privada oficial foi usada.

## Matriz M01–M12

| ID | Resultado | Observação |
|---|---|---|
| M01 | APROVADO | NSIS com controle completo selecionou NSIS. O controle superior com URLs distintas confirmou a prioridade da chave específica. |
| M02 | APROVADO | MSI com controle completo selecionou MSI. |
| M03 | APROVADO | Fallback reproduzido. MSI sem chave MSI recebeu NSIS pela genérica. **Essa configuração foi descartada.** |
| M04 | APROVADO | NSIS 1.4.8 e 1.4.9 receberam a URL e a assinatura corretas do JSON restrito. |
| M05 | APROVADO | MSI sem chave própria ou genérica retornou TargetsNotFound, sem pacote. |
| M06 | APROVADO | UNK procurou apenas a chave genérica ausente. Nenhum pacote. |
| M07 | APROVADO | Campo sem identificação resultou em None para o tipo e TargetsNotFound para a oferta superior. |
| M08 | APROVADO | Cliente 1.4.10 diante da versão 1.4.10 obteve Ok(None) nos quatro contextos, inclusive sem chave compatível. |
| M09 | APROVADO | Versão sintética instalada 1.4.11 diante da 1.4.10 obteve Ok(None) nos quatro contextos. |
| M10 | APROVADO | JSON restrito, assinatura da plataforma e verificação criptográfica dos bytes locais conferidos. |
| M11 | APROVADO | Seis arquivos originais intactos. Os hashes anterior e posterior estão no JSON de evidências. |
| M12 | APROVADO | Registro HKCU, versão, caminho, tamanho, horário do arquivo e SHA-256 do executável 1.4.9 preservados. Nenhuma execução da instalação oficial. |

Em M01–M07 a seleção indicada vale para uma oferta superior à versão instalada. O cliente 1.4.10 diante dos manifestos reais da própria versão encerrou a consulta antes da seleção. O controle adicional superior repetiu os sete resultados de roteamento para essa versão.

## O que aparece para MSI e clientes sem identificação

Os módulos JavaScript originais das três revisões foram executados em Node com DOM e IPC isolados. O IPC recebeu os resultados reais da matriz Rust. As 24 chamadas automáticas e manuais emitiram apenas a operação `plugin:updater|check`. Não houve download, instalação ou interação com perfis reais.

- 1.4.8 e 1.4.9, com a oferta restrita superior. A verificação automática fica silenciosa na interface. A manual solicita um aviso de erro com o prefixo “Falha ao checar atualizações” e a mensagem em inglês indicando as chaves ausentes. Em MSI a lista é `windows-x86_64-msi` e `windows-x86_64`. Em UNK ou sem identificação é apenas `windows-x86_64`.
- 1.4.10 com oferta superior de controle. A automática fica silenciosa. A manual entra em falha com “Não foi possível consultar a versão disponível. Verifique sua conexão.” e oferece “Tentar novamente”. Essa mensagem pode sugerir um problema de rede mesmo quando a causa é a ausência de plataforma. Repetir a consulta ao mesmo manifesto não cria compatibilidade.
- 1.4.10 com a própria versão. A automática fica silenciosa e a manual informa que a versão é a mais recente. Esse é o retorno de igualdade, distinto da falha por plataforma ausente.

A prova cobre a biblioteca e a lógica dos controladores. Não comprova renderização no WebView nativo, instalação, reabertura, entrega pelo GitHub ou comportamento de redirecionamentos externos. Não foi realizado U18. A identificação corresponde ao marcador efetivo do binário, sem inferir o estado de instalações alteradas externamente.

## Preservação e adoção

| Controle local preservado | Bytes | SHA-256 |
|---|---:|---|
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64-setup.exe) | 5.665.991 | `167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469` |
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig) | 444 | `f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82` |
| [Dark.West.Character.Sheet_1.4.10_x64_en-US.msi](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64_en-US.msi) | 7.143.424 | `98278ba1cd64651bd31fdd2468e4ccd8b1f38bc0e113773e1d1881ca68295bfb` |
| [Dark.West.Character.Sheet_1.4.10_x64_en-US.msi.sig](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64_en-US.msi.sig) | 444 | `8e28fb35b08faadb1cd5d73c9a55fda2b3ef4cbc34b3bda1e7c0ed12df90166f` |
| [DarkWest.exe](artefatos-1410/DarkWest.exe) | 15.102.976 | `42b4df89d85ad2fe247e0bd77f7be366656947ea1de27bc068690037e1ccd1f2` |
| [latest.json](artefatos-1410/latest.json) | 3.307 | `305cff5f595bddb951b7988d692da3acd67c3ee00b7d2050cd177af52dac4e4b` |

Instalação 1.4.9 verificada às 17h36min18s e 17h41min25s. SHA-256 `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. O processo oficial estava fechado nas duas leituras. O escopo de M12 limita-se à instalação e aos metadados do registro. Não se abriu perfil, ficha, sessão ou credencial real.

A cobertura automática não é universal. Na futura avaliação de adoção, separar NSIS reconhecido, MSI, UNK, ausência de identificação e versões antigas. Silêncio na consulta ou ausência de download não demonstra adoção. A fase A permanece implantada conforme 09. A fase F continua suspensa e a fase B em NO-GO imediato. DEC-08 e DEC-09 vigentes. S19 permanece reprovado para coexistência irrestrita. Nenhuma janela de transição foi iniciada.

Somente documentação e evidências são destinadas ao commit local. Os artefatos ficam fora do Git. Não houve publicação, push, merge, criação de tag, alteração do canal, consulta aos bancos remotos ou execução da instalação oficial.
