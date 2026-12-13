# 10 · Preparação local da release 1.4.10

**VERSÃO 1.4.10 — PREPARADA E APTA A SOLICITAR PUBLICAÇÃO**

13/12/2026 · Windows x64 · Horários locais de Brasília (UTC−3). As [evidências técnicas](10-evidencias-1410.json) usam UTC. [Manifesto SHA-256](10-manifesto-sha256.tsv) · [Notas para os usuários](10-notas-1410.md).

**Parecer NSIS** — Apto a solicitar autorização de distribuição no escopo NSIS, com decisão explícita sobre o canal compartilhado.

**Parecer MSI** — Preparação estrutural e criptográfica aprovada. **U18 — NÃO EXECUTADO, ADIADO POR AUTORIZAÇÃO EXPRESSA.** O histórico não comprova o ciclo MSI de atualização, instalação e reabertura. Não há autorização de distribuição desse pacote.

## Revisão congelada e escopo

| Referência local | Identidade |
|---|---|
| Branch | `release/1.4.10` em worktree independente |
| Código integrado ensaiado | `de4dd0a22c52477e0b24a428a81283d3e4274305` |
| Árvore ensaiada | `c2fe73fb0b4325f94f94e94efc9b166e0ac19bd2` |
| Base documental da integração | `2335349a719c6b9ba5e8cfc09e2947bc397dffba` |
| Commit usado no build | `98a677749c00011fedbbbc58798530ce04a290eb` |
| Árvore do build | `3bcc156f573a5908b345cd76780f26da9797644c` |
| Referência histórica local | `v1.4.9`, commit `08a41c59e8e204c970d435bc16b8a535fe9ef7d0` |

O congelamento separa o commit do build dos registros de verificação posteriores. Na preparação entraram 15 arquivos. Cinco arquivos de versão receberam seis substituições, em `package.json`, `package-lock.json` (duas), `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` e `src-tauri/tauri.conf.json`. A interface consulta `tauri.app.getVersion()`. Os outros dez arquivos abrangem dois controles de finais de linha, a unidade A, quatro registros dos relatórios 08 e 09 e a matriz, o procedimento e as notas do bloco 10.

As worktrees originais permaneceram intactas. Os manifestos de PLAT-03 (29 entradas) e COM-22A (12) foram verificados nas respectivas revisões de origem, aceitando a representação LF/CRLF documentada. O manifesto de 09 foi verificado em cinco entradas. O Git não mostrou alterações entre a revisão ensaiada e a de compilação em `dist`, fontes Rust, capacidades, recursos, testes, scripts ou workflows. Os dois locks preservam as dependências.

Foram reutilizados [PLAT-03 04](../plat03-atualizador/04-homologacao-integrada.md) e [05](../plat03-atualizador/05-fechamento-focalizado.md) com 19 aprovações, [COM-22A 06](06-homologacao-integrada.md) com 19 aprovações e S19 reprovado para coexistência irrestrita após B, [07](07-consolidacao-e-preparacao.md) com 14 aprovações e I14 dispensado, [D](08-diagnostico-producao.md) e [implantação A](09-implantacao-fase-a.md) com 15 aprovações e [evidências](09-evidencias-fase-a.json). Consultados também os relatórios 01, 02, 03, 06, 14 e 15 da preparação 1.4.9 na worktree com15. Os seis arquivos da distribuição anterior conferiram com o manifesto local.

## Instalação e ambiente

Intel Core i5-7400, quatro processadores lógicos. Primeira amostra com 83% de CPU, 8.273.864 KiB de RAM visível, 824.168 KiB livres e 6.482.640 KiB de memória virtual disponível. Paginação de 9.892 MiB com 1.718 MiB em uso. Livres 12.735.131.648 bytes em C e 68.045.516.800 em F. Compilação serial para limitar o consumo de memória.

O Docker Desktop permaneceu em `stopping` durante as verificações inicial e final. O relatório 09 registrou a remoção dos recursos de laboratório e a igualdade do inventário inicial e final. A pasta `.qa-a-8b371c` foi identificada pela localização e pela criação na execução anterior. A pasta estava vazia, porém o Windows ainda mantinha o diretório em uso. Foi preservada. Não houve encerramento forçado. A validação de banco foi independente do Docker.

A instalação por usuário continua referenciada por `HKCU` e `%USERPROFILE%\Nova pasta\Dark West Character Sheet\DarkWest.exe`, sem execução do programa. SHA-256 esperado e observado `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. As verificações locais de 16h58min47s e 17h22min52s confirmaram o mesmo estado, sem processos do aplicativo ou do WebView oficial detectados. Não foi necessário renovar as cópias. O conjunto `cliente-149-plat03-fba70c` está protegido por ACL e DPAPI CurrentUser em C e F. Conferidos SHA-256, leitura, decifragem e correspondência de 644 itens por cópia, SID, tipos e valores do registro, duas entradas de instalação, 718 em Local e nove em Roaming, incluindo diretórios. Manifesto de cada unidade `f1d402303a8e6bf95ddaea070f8e30efee0eafa47621220406d3077e384291ae`. Nenhuma restauração ou alteração da instalação.

## Histórico e PostgreSQL isolado

[Mapa das 36 migrações](10-migracoes-1410.tsv) · [Conciliação operacional](10-conciliacao-1410.md). As 35 anteriores coincidem byte a byte com os objetos Git da 1.4.9 e com o manifesto conciliado em LF. O checkout mantém os finais de linha da integração. As posições 20–28 têm nove nomes conciliados na área temporária. A numeração original do repositório permanece intacta.

| Unidade | Bytes ou comandos | SHA-256 |
|---|---:|---|
| [Fonte homologada](implantacao/20261213155349_com22a_a.sql) | 8.999 bytes | `2b8b1d335aa4b295b33fd6e8f6f26c002f337963653412b9285e3b85ede7b9e7` |
| [Unidade ativa](../../supabase/migrations/20261213155349_com22a_a.sql) | 9.019 bytes | `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f` |
| `20261213155349 / com22a_a` na CLI local e em 09 | 25 comandos | `d1ba726d3518acc2f6ebde0ec63e75a0caf2abab16d73bb72f8241e91a5cecab` |
| 35 anteriores em 09 | 35 registros | `116dc05e72ba0cd3163e250268d727b12bbd828aa6fbb572f444cb54d71a69a6` |
| Histórico de Produção segundo 09 | 36 registros | `ccb3b242252ac9dc8bff8736038d5fefc5fa974b88f00a383407992d0dc2c08b` |

A transformação foi revertida em memória até reproduzir todos os bytes originais. A unidade ativa usa o marcador local `A-revisada` e a transação da CLI. Os agregados de Produção são evidência histórica. Não houve conexão a nenhum projeto remoto nem reaplicação de A em Produção.

Consultei o [changelog](https://supabase.com/changelog.md), a [mudança de destino na CLI v3](https://supabase.com/changelog/supabase-cli-v3), a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push), o [fluxo local](https://supabase.com/docs/guides/local-development/cli-workflows) e a ajuda instalada. CLI 3.4.0 com `db push`, `--skip-vault`, área temporária independente e URL PostgreSQL explícita restrita a 127.0.0.1. A opção `--remote=<url>` dessa versão também aceita uma URL personalizada local. Nenhum vínculo com projeto hospedado.

PostgreSQL portátil 17.12 x64, SCRAM, porta exclusiva de loopback e WAL lógico. O pacote de laboratório `@embedded-postgres/windows-x64@17.12.0-beta.19` foi conferido pelo SHA-512 do registro e tem SHA-256 `7abb702ed3b9b82fe2807e48938f53638ee61f91f9f79454895c28b9205b956a`. Cliente `pg@8.16.3` temporário, fora do aplicativo. O initdb recusou o acento no caminho inicial. Usei uma pasta protegida de F. O servidor encerrou normalmente e o diretório foi removido após conferir PID, executável, diretório e porta.

Os dois bancos nasceram de `template0` com o esquema pré-histórico e os contratos sintéticos de Auth, Storage e papéis. A primeira montagem reproduziu apenas nove relações antes de A porque o roteiro da 1.4.9 omitira a publicação inicial de fichas. Recuperei a instrução preexistente do esquema-base exclusivamente no preparo do laboratório. Reiniciei a comparação com dois bancos novos, sem alterar os 36 arquivos.

- Um caminho passou pelas 36 unidades. O outro aplicou 35, verificou a recusa P0001 sem marcador, confirmou reversão explícita de A pela igualdade do catálogo e recebeu só a posição 36 pela CLI. As três aplicações da CLI retornaram 0. A lista dos 35 registros locais anteriores permaneceu idêntica.
- Doze grupos equivalentes, com hashes no JSON. Incluem 122 relações, 314 colunas, 79 índices, 151 restrições, 275 rotinas, 67 gatilhos, 37 políticas e 336 entradas de privilégios. As dez relações publicadas, inclusive fichas, permaneceram idênticas antes e depois de A.
- Três funções privadas de A, oito gatilhos habilitados, RLS nas duas tabelas verificadas e quatro políticas de fichas. Nenhum privilégio de tabela para anon. CRUD sem delegação para authenticated. Escopo estrutural sintético, sem repetir a homologação de clientes ou o transporte Realtime.

## Compilação e artefatos

Windows `x86_64-pc-windows-msvc`, Node 24.12.0, rustc e Cargo 1.95.0, CLI Tauri 2.11.2, Tauri 2.12.5, tauri-build 2.7.4, plugin updater Rust e JS 2.14.1, plugin log 2.8.0. O [inventário de dependências](10-dependencias-1410.tsv) registra as 280 resoluções Cargo de compilação e as versões diretas npm. A [lista das 182 entradas](10-entradas-1410.tsv) contém tamanhos e SHA-256 antes e depois. A comparação com o Git admitiu apenas a representação de fim de linha da worktree. Na cópia de build, a CLI converteu 26 CRLF de Cargo.toml em LF. O conteúdo normalizado confere com o blob. O original no repositório permaneceu intacto.

A primeira coleta de entradas parou antes do compilador por causa da representação escapada do nome de uma pasta acentuada. Usei `core.quotepath=false` apenas na listagem e montei outra cópia limpa. Sem arquivos de laboratório, perfis ou chaves na entrada. Chave privada preexistente referenciada pelo ambiente local do Tauri. Sem execução da parte de publicação do script de distribuição.

```powershell
$env:CARGO_NET_OFFLINE = 'true'
$env:CARGO_BUILD_JOBS = '1'
$env:CI = 'true'
node $tauri build --ci -- --offline --locked
```

De 17h00min04,700s a 17h22min04,379s. Perfil Rust otimizado em 21min29s. Processo total de 1.319,679 segundos, saída 0. Único aviso de compilação observado sobre depreciação de `STATIC_VCRUNTIME`, também presente na preparação anterior. Nenhuma mudança de dependências.

Os arquivos ficam em `artefatos-1410/` junto deste relatório, excluídos do Git. Os espaços nos nomes de pacotes e assinaturas foram convertidos em pontos nas cópias para distribuição. Todos os bytes conferiram com os originais.

| Artefato local | Bytes | SHA-256 |
|---|---:|---|
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64-setup.exe) | 5.665.991 | `167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469` |
| [Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64-setup.exe.sig) | 444 | `f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82` |
| [Dark.West.Character.Sheet_1.4.10_x64_en-US.msi](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64_en-US.msi) | 7.143.424 | `98278ba1cd64651bd31fdd2468e4ccd8b1f38bc0e113773e1d1881ca68295bfb` |
| [Dark.West.Character.Sheet_1.4.10_x64_en-US.msi.sig](artefatos-1410/Dark.West.Character.Sheet_1.4.10_x64_en-US.msi.sig) | 444 | `8e28fb35b08faadb1cd5d73c9a55fda2b3ef4cbc34b3bda1e7c0ed12df90166f` |
| [DarkWest.exe](artefatos-1410/DarkWest.exe) | 15.102.976 | `42b4df89d85ad2fe247e0bd77f7be366656947ea1de27bc068690037e1ccd1f2` |
| [latest.json](artefatos-1410/latest.json) | 3.307 | `305cff5f595bddb951b7988d692da3acd67c3ee00b7d2050cd177af52dac4e4b` |

- NSIS gerado para `currentUser`, `x64`, `com.stefano.darkwest`, fabricante `stefano`, produto `Dark West Character Sheet`, binário `DarkWest` e versão 1.4.10.0 nos recursos de versão. Identidade e definição de diretório preservadas. A instalação em diretório personalizado não foi repetida.
- MSI lido pelo Windows Installer em modo somente leitura, versão 1.4.10, modelo `x64;0`, ALLUSERS 1, UpgradeCode histórico `{E2AE139A-B0AB-5D80-BEC7-933E27E2141A}` e novo ProductCode `{B8B08837-9B42-41AB-AA7F-B1F2BB36231F}`.
- 7-Zip testou os contêineres e extraiu os executáveis sem executar os pacotes. Ambos PE x64, versão 1.4.10. Comparação integral com o avulso após recompor em memória apenas os três bytes do marcador a partir do deslocamento 12.208.440. `UNK` muda para `NSS` no NSIS (SHA-256 `12c5f386e841b55b4941a6b37bf1ff304366196527a6ddaa9a2217809f04f7ce`) ou `MSI` no MSI (`7237212620235289a8e80c8370d4be576ddd89257d2e3848a5908d8ee3a1b1d9`).
- Assinaturas Tauri geradas pela cadeia oficial. Validados identificador da chave histórica da tag 1.4.9, Ed25519 sobre BLAKE2b-512 dos bytes finais e os comentários autenticados. A troca de um bit em cada cópia em memória fez a verificação falhar. Os originais foram verificados de novo. Sem Authenticode. Os avisos do Windows continuam possíveis.

## Manifesto e decisão de distribuição

[latest.json local](artefatos-1410/latest.json) com `pub_date` de preparação `2026-12-13T20:22:19.724Z`. As URLs futuras usam `https://github.com/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.10/` e os nomes acima. As três entradas repetem o formato da publicação 1.4.9, com assinaturas iguais aos respectivos arquivos. Mantidos a chave pública e o endpoint `https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json`. Nenhuma consulta ao canal público nesta etapa.

| Chave | Destino proposto |
|---|---|
| `windows-x86_64` | NSIS |
| `windows-x86_64-nsis` | NSIS |
| `windows-x86_64-msi` | MSI, sujeito à decisão pendente |

**Não publicar o rascunho sem resolver a oferta MSI.** A alternativa recomendada é adiar a distribuição MSI e comprovar uma forma de oferecer apenas NSIS sem redirecionar clientes MSI para o pacote genérico. A leitura do código travado de `tauri-plugin-updater` 2.14.1, também usado pela 1.4.9, confirmou a busca por `{os}-{arch}-{installer}` seguida da chave genérica `{os}-{arch}`. Remover somente a entrada MSI deixaria o NSIS genérico como alternativa. Uma possibilidade para ensaio posterior é restringir a oferta à chave NSIS específica, avaliando também o impacto nos clientes sem identificação do instalador. Outra opção é homologar U18 em ambiente isolado antes de solicitar uma oferta conjunta. Nenhum dos instaladores foi executado. A data e o conjunto de plataformas deverão ser revistos sob autorização própria antes da distribuição.

A transição 1.4.9 → 1.4.10 começa pelo atualizador antigo. O novo modal e o progresso pertencem às atualizações iniciadas a partir da 1.4.10. Não houve prova de atualização binária pública nesta preparação. A manutenção do código e do empacotamento permitiu reutilizar a evidência NSIS do laboratório, sem declarar equivalência binária.

## Matriz final

| ID | Resultado | Evidência |
|---|---|---|
| R01 | APROVADO | Revisão e árvore ensaiadas conferidas, sem mudança funcional. |
| R02 | APROVADO | Seis substituições de versão, locks, API de versão, recursos PE e metadados dos pacotes. |
| R03 | APROVADO | 35 blobs históricos preservados, nove identificadores conciliados e somente A acrescentada. |
| R04 | APROVADO | Instalação limpa e atualização 35 → 36 equivalentes em 12 grupos de catálogo. |
| R05 | APROVADO | Unidade A reversível, guarda negativa, rollback local e hash dos 25 comandos igual a 09. |
| R06 | APROVADO | Configuração Tauri completa igual à referência exceto versão. Identificação de ambos os instaladores conferida. |
| R07 | APROVADO | Build oficial candidato bloqueado, offline e otimizado para Windows x64, saída 0. |
| R08 | APROVADO | Estrutura NSIS, modo por usuário, extração e PE x64 conferidos. |
| R09 | APROVADO | Estrutura MSI e executável conferidos. U18 segue adiado. |
| R10 | APROVADO | Dois pacotes e comentários autenticados com a chave pública histórica. |
| R11 | APROVADO | Duas mutações em memória recusadas. |
| R12 | APROVADO | Versão, notas, data local, três chaves, arquivos, URLs futuras e assinaturas conferidos. Oferta MSI pendente de decisão. |
| R13 | APROVADO | Nenhuma mudança funcional. `node tests/plat03/safety.cjs` aprovou pendências, confirmações invertidas, retentativa, leitura sem bloqueio persistente, rejeição NOWAIT e bloqueio de escrita desconhecida. |
| R14 | APROVADO | Dupla conferência da instalação oficial, perfil e cópias C e F, sem divergências. |
| R15 | APROVADO | Commit e árvore identificados, seis arquivos locais conferidos, inventários e manifesto de integridade. |

**Limites da decisão.** O resultado autoriza solicitar uma decisão do proprietário. F permanece suspensa e B em NO-GO. DEC-08 preservada. DEC-09 vigente quanto à exposição histórica de UUID e metadados de DELETE em `public.fichas`. Não há janela de transição, presunção de adoção ou fim de suporte. A 1.4.9 permanece a referência pública. Nenhuma publicação, alteração remota, instalação, push, merge, tag ou início de outro bloco.
