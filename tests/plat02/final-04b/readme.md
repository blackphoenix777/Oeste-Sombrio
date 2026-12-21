# PLAT-02 · FINAL-04B · Diagnóstico offline de 20–21/12/2026

**INCONCLUSIVO para a atualização instalada. Não avançar à FINAL-04C.**

A base 623f0241b0eaafd89dca3c59b935a1ba15bbe2f1 inclui a implementação d342143. Índice e árvore limpos na entrada. Os hashes do blob e do arquivo de evidências da FINAL-04A conferem. As 196 entradas da compilação têm o mesmo agregado da rodada anterior. O [registro sanitizado](evidence.json) inclui resultados por camada, fontes, processos de teste, tempos, memória livre, inventários e hashes.

## Bloqueio anterior à geração

O Windows Sandbox não estava disponível pelo executável padrão e a consulta local de Hyper-V não confirmou uma VM utilizável. A alternativa avaliada foi a instalação paralela por usuário, sem elevação. A cache do Tauri contém NSIS 3.11. O hash SHA-1 do NSIS.exe difere do valor que a CLI 2.12.4 exige para 3.13. Os dois valores estão em preflight. A DLL nsis_tauri_utils 0.5.3 confere. Procura dirigida por nome nas caches de ferramentas, temporários, pastas de desenvolvimento e locais usuais de ferramentas não identificou outra cópia qualificada. Não se fez inventário geral de programas. A FINAL-04A removeu sua cópia. A CLI tentaria obter o pacote novamente. Nenhuma chamada de build ou bundle, geração de chaves, abertura de canal ou execução de instalador foi feita.

Para retomar, disponibilizar offline nsis-3.13.zip com SHA-256 ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8. Revalidar o ZIP, NSIS.exe e a DLL e preparar cache privada. A referência do ZIP é a distribuição oficial tauri-apps da FINAL-04A. O teste local não faz downloads. Não substituir a cache pessoal.

## Identidades e riscos

O inventário do processo restrito não via o HKCU do titular. O inventário retido em evidence.json foi executado com token comum do titular. O script recusa token elevado. Conferiu apenas chaves nomeadas, valor Run específico, versão do WebView2, metadados das raízes e presença dos alvos e processos em questão. Não leu comandos de desinstalação, conteúdos de atalhos, perfis, fichas ou executáveis pessoais. Para chaves MSI de GUID desconhecido não houve varredura. A seleção efetiva de manutenção exige conferência posterior.

| Recurso | Pessoal antes e depois | A e B planejadas | QA antes e depois |
|---|---|---|---|
| Produto e fabricante | Dark West Character Sheet, stefano | OesteQA7818dd568509 para ambos | Chaves ausentes |
| Processo e instalação | DarkWest.exe fechado, caminho registrado distinto | LocalAppData/OesteQA7818dd568509 com OesteQA7818dd568509.exe e uninstall.exe | Diretório ausente, zero processos |
| Registro 64/32 | HKCU 1.4.9 coerente, sem WindowsInstaller ativo, HKLM ausente | Software/fabricante/produto e Uninstall/produto por usuário | Quatro visões livres |
| Desktop e Programas | Ambos os atalhos presentes, Run ausente | Atalhos com o nome exclusivo, sem autoinício | Atalhos, grupo e Run ausentes |
| Perfil e IPC | com.stefano.darkwest, conteúdo não acessado | local.qa.os4b-7818dd568509 idêntico em A e B | Local e Roaming ausentes |
| Versões | Configuração fonte 1.4.10 preservada | 1.4.11 e 1.4.12 sintéticas | Sem pacotes |

As raízes verificadas correspondiam aos caminhos locais usuais, sem reparse points nos ancestrais. Isso não certifica toda sincronização de terceiros. Antes de permitir atalhos conferir sincronização e alvos reais. Não foram criados atalhos. A referência proposta para uma próxima rodada deve usar novo ID.

A análise usa a string do template e as macros incorporadas ao módulo MSVC conferido por SHA-256. Em currentUser, RequestExecutionLevel é user. O template restaura o diretório por MANUPRODUCTKEY, lê o nome anterior do binário e pode remover o antigo. A procura WiX confronta o nome e o fabricante e pode executar um desinstalador encontrado no Registro. No modo /UPDATE a migração WiX precede a continuação sem desinstalação. O Restart Manager registra o caminho do executável e pode forçar encerramento. Exigir que nenhum processo alheio detenha o arquivo. O template considera atalhos anteriores inclusive para retargeting. O desinstalador pode excluir Run do produto e, com exclusão de dados, as árvores do identificador. Nunca selecionar essa opção. Conferir o resíduo da chave do fabricante após desinstalar. A configuração atual não declara associações, deep links, instaladores auxiliares, recursos externos ou hooks personalizados. Exigir inspeção do .nsi efetivamente gerado, das duas cargas e do modo WebView2 sem instalação antes de qualquer uso.

Em lib.rs, instance.lock e allow_boot usam LOCALAPPDATA/identificador. update_receipt e channel_install usam app_local_data_dir e update-expected.txt. A pasta characters depende de app_data_dir em Roaming. O Tauri 2.12.5 define o diretório Windows de WebView pelo app_local_data_dir quando não há substituição. A origem do frontend deve continuar a do pacote. O IPC da janela main guarda uma oferta por recurso. O plugin 2.14.1 grava um instalador temporário em diretório aleatório prefixado com nome e versão, usa /P /UPDATE /R /ARGS e encaminha o marcador rotativo de abertura. Inventariar esses temporários no supervisor externo. Não houve teste de janela ou IPC nativo.

## Adaptações e limites

A FINAL-04A mudou o identificador e título, mantendo nomes oficiais de produto e binário. Repetir esse arranjo numa instalação arriscaria colisão. Nesta rodada apenas a função pura classify foi compilada com identidades sintéticas, preservando suas condições. As provas sintéticas não substituem inspect do processo instalado. O script permanente, release.cjs, verify-release.rs, update_origin.rs e update_http.rs têm nomes ou destinos fixos. Uma cópia futura precisa alinhar identidade, fabricante, executável, nomes dos ativos e origens locais exatas em todos os pontos, mantendo a barreira de envio. Não se gravou uma configuração de distribuição de QA.

O frontend referencia Supabase e o transporte Rust aceita o canal oficial. O ensaio anterior da FINAL-03C.1 usa origem de desenvolvimento, classificador com dados sintéticos e testemunha inerte. Nenhuma dessas substituições serve à prova instalada. Antes de abrir A inclusive por /R, controlar a saída do WebView2, prover respostas locais sintéticas e restringir o cliente da cópia a HTTPS de loopback com confiança efêmera local ao cliente. Não desativar validação de certificado, nome ou assinatura. Não foram testados TLS, entrega, backup real, instalação assistida ou reabertura.

## Prova de componentes e reprodução

Em diretório exclusivo com marcador owner igual ao nome, preparar clean com cópias de package.json e package-lock.json. Usar processo sem credenciais, cache privada contendo os tarballs locais conferidos por SHA-512 contra o lock, e npm ci --offline --ignore-scripts --no-audit --no-fund em clean. Foram instalados 13 pacotes nessa cópia. Cargo metadata --format-version 1 --offline --locked --filter-platform x86_64-pc-windows-msvc retornou 317 pacotes em cópia com cache privada, CARGO_NET_OFFLINE=true e CARGO_BUILD_JOBS=2. Não compilou o produto.

A partir da raiz, com Windows x64, PowerShell 7, Node 24 e Rust MSVC estável, usar nomes inéditos. Os comandos abaixo são de diagnóstico. A validação de pré-requisito exige nsisMatches e utilsMatch verdadeiros. A saída zero do diagnóstico só atesta que a medição terminou.

```powershell
$t = 'tests/plat02/final-04b'
$id = 'os4b-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$lab = Join-Path $env:LOCALAPPDATA "Temp\$id"
New-Item -ItemType Directory $lab | Out-Null
Set-Content "$lab/owner" $id -NoNewline
# Preparar clean conforme o parágrafo anterior
& "$t/inventory.ps1" $id
node "$t/preflight.cjs" $lab
if ($LASTEXITCODE) { throw 'preflight' }
node "$t/profile.cjs" $lab
if ($LASTEXITCODE) { throw 'profile' }
& "$t/inventory.ps1" $id
```

profile.cjs mantém a amostragem no supervisor e lança cada processo em Worker. Carrega os módulos JS do produto em contexto Node sem fetch. Simula DOM, eventos de transferência, armazenamento do navegador, comandos de arquivos e RPC. Exercita o manipulador de teclado do painel extraído de mesaScreen.js, as funções de persistência e a barreira do atualizador. O perfil sintético inclui a largura de 420 pixels, uma ficha independente, outra vinculada com autoria e um rascunho por autor, mesa, ficha e criação. Nenhum servidor recria esses dados. Não houve inspeção visual num WebView.

Após o segundo processo encerrar, o supervisor verificou os três hashes, preservou a árvore original em diretório irmão e restaurou a cópia no caminho livre. A releitura ocorreu em processo novo. O original e o backup mantiveram os hashes até o fim da prova. A etapa de edição posterior altera só a ficha independente e o armazenamento lógico.

A movimentação gerou a referência pelo fluxo normal de stash.js. O adaptador simulou perda de resposta. Outro ator não consultou o recibo e não conseguiu sobrescrever a ficha vinculada. O recibo divergente manteve a referência e o correspondente permitiu a conciliação pela autora. O executor não removeu a referência diretamente. Houve uma movimentação e duas consultas simuladas. Gravação em curso e falha de persistência foram recusadas. Após conciliação, beginHandoff bloqueou uma gravação local. Nenhuma chamada a channel_install ocorreu. Essas verificações cobrem decisões de componentes, sem provar o efeito de uma transação no servidor ou a integração instalada.

Conferir após a execução o inventário, encerramento dos processos e a identidade, o pai, o marcador e a ausência de links da pasta exclusiva antes de descartá-la. Não versionar perfis sintéticos, caches ou binários. Não extrapolar a prova para clientes históricos, MSI, portáteis, distribuição oficial ou outro computador.
