# PLAT-03 · Auditoria do atualizador

13 de dezembro de 2026 · Análise de fontes, dependências travadas e histórico. Nenhuma execução do aplicativo.

## Base confirmada

O repositório oficial é [blackphoenix777/Oeste-Sombrio](https://github.com/blackphoenix777/Oeste-Sombrio). A [tag v1.4.9](https://github.com/blackphoenix777/Oeste-Sombrio/releases/tag/v1.4.9) aponta para `08a41c59e8e204c970d435bc16b8a535fe9ef7d0`. A `main` consultada aponta para `4d06e0281d3aacbbbd592df13e23c294f922583b`, com o acréscimo do [relatório 15](../preparacao-149/15-publicacao-oficial-149.md). A implementação está na branch local `feature/plat03-updater-progress-relaunch`, em `.worktrees/plat03`, criada dessa main. Os demais diretórios de trabalho foram preservados.

## Por que parecia fechar antes da hora

Na 1.4.9, `main.js` programa uma verificação silenciosa três segundos após iniciar. `bindHomeEvents` em `homeScreen.js` permite consulta manual. Ambas chegam a `OS.checkForUpdates`. O antigo `window.confirm` desaparece no aceite. A chamada combinada `downloadAndInstall`, ou `plugin:updater|download_and_install` pelo IPC, continua sem modal. Os bytes vão ao console, com registros em intervalos de cerca de 20 pontos percentuais quando há total. A notificação depende de `OS.showToast`, sem implementação encontrada. O usuário fica sem uma indicação contínua de atividade.

O cliente ainda anunciava instalação em `Finished`. No código Rust efetivo, esse evento antecede a validação da assinatura. Na etapa de instalação, a preparação de saída do Tauri oculta a janela antes de `ShellExecuteW`. No caminho normal o processo termina e o alerta JavaScript posterior ao `await` é inalcançável. Se o Windows recusar a abertura, a janela pode já estar oculta. Essa sequência explica a percepção de desaparecimento e identifica uma falha de visibilidade na partida do instalador. A inspeção não encontrou chamada de saída durante a transferência. Determinar o instante de um encerramento relatado por um usuário exigiria uma captura real.

## Versões e contrato

| Componente | Evidência local |
|---|---|
| Tauri Rust | `src-tauri/Cargo.toml` declara 2.11.2 com resolução semver. `Cargo.lock` resolve 2.12.5. Rust mínimo 1.90 |
| Tauri JS / CLI | `package-lock.json` resolve API 2.12.4 e CLI 2.11.2 |
| Updater | JS e Rust 2.14.1. Frontend estático, `withGlobalTauri` ativo. Conferidos `api-iife.js`, `src/commands.rs`, `src/config.rs`, `src/lib.rs` e `src/updater.rs` do plugin travado |
| Process e log | Sem plugin process registrado e sem permissões de exit ou restart. O plugin log 2.8.0 só é registrado em debug |
| Permissões de origem | `core:default` e `updater:default` para a janela principal. Core cobre versão e fechamento de recursos |

A [API JavaScript](https://v2.tauri.app/reference/javascript/updater/) separa `check`, `download`, `install` e `close`. A [documentação do updater](https://v2.tauri.app/plugin/updater/) descreve o encerramento no Windows, a exigência de assinatura e as modalidades de instalação. A [versão 2.11.0](https://v2.tauri.app/release/updater/v2.11.0/) introduziu a opção de reabertura e o retorno de erro ao falhar a partida do instalador. A inspeção da 2.14.1 confirma `restartAfterInstall`, verdadeiro por padrão. Nenhuma atualização de dependência se justifica.

Em `commands.rs`, `Started` vem no primeiro bloco, com `contentLength` opcional. Cada `Progress` transporta `chunkLength`. Em `updater.rs`, `download` termina com a verificação do pacote, após `Finished`. Só então há um recurso de bytes disponível. `install` verifica novamente antes de extrair o pacote. No Windows, o hook `cleanup_before_exit` de Tauri 2.12.5 em `app.rs` limpa recursos e esconde janelas. `ShellExecuteW` com resultado até 32 devolve erro. O sucesso dessa chamada encerra o processo antigo e comprova apenas a partida do instalador.

## Distribuição preservada

`src-tauri/tauri.conf.json` mantém versão 1.4.9, `com.stefano.darkwest`, produto Dark West Character Sheet, binário DarkWest, janela 800 × 600, alvos `all`, `createUpdaterArtifacts` ativo e modo `passive`. O [endpoint oficial](https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json) e a chave pública permanecem intactos. SHA-256 dos bytes da chave após decodificar a camada Base64 externa, `72957651e029dc074a1009bfa3fcb78097201ba7fd17130548e2ce987b4c8c44`.

O manifesto registrado no relatório 15 usa `windows-x86_64-nsis` e `windows-x86_64-msi`, com NSIS também em `windows-x86_64`. O plugin procura primeiro o tipo do bundle e depois a plataforma genérica. Um executável avulso não comprova qual instalador um cliente instalado receberá.

| Caminho | Comportamento encontrado nos fontes e modelos da CLI |
|---|---|
| NSIS | Instalação por usuário no piloto histórico. `/P /UPDATE /R /ARGS` em modo passivo. A rotina final usa RunAsUser para iniciar o programa instalado. O piloto anterior foi manual |
| MSI | `msiexec /i`, `/passive`, `/promptrestart`, `AUTOLAUNCHAPP=True` e `LAUNCHAPPARGS`. WiX usa `LaunchApplication` após `InstallFinalize`, com impersonação e condição `AUTOLAUNCHAPP AND NOT Installed`. Verificar upgrade real, diretório e contexto. O MSI histórico era por máquina, com validação estrutural |

## Persistência e riscos

`scheduleSave` aplica debounce. `saveToStorage` grava o estado local, dispara `persistActiveCharacter` e associa o hook remoto a `_lastSheetSavePromise`. Um retorno síncrono verdadeiro ou a última promessa não cobre gravações anteriores. Arquivos de fichas, magias e itens passam por `invokeTauri`. A ficha vinculada do jogador compara versões e lê a linha gravada. O editor do Xerife tem uma fila própria. O salvamento pela Home podia terminar sem distinguir ausência de destino, erro ou atualização sem linha. Ao sair da mesa, `clearMesaMaps` apagava `activeMapId` antes de `flushMesaSceneRemoteSave`, que exige esse ID. Notas, retratos, vinculações, entregas, tokens, cenas e operações com marcadores de reconciliação exigem tratamento adicional.

O cliente Supabase usa armazenamento persistente ou de sessão conforme a preferência de login. Uma sessão temporária pode exigir novo login após o encerramento. A política de autenticação não deve ser ampliada em nome da atualização. Inventário e saldo fazem parte do estado da ficha. O atualizador não deve sintetizar uma gravação dessa ficha a partir de um formulário já oculto.
