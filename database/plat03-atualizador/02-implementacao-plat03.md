# PLAT-03 · Implementação

**PLAT-03 — IMPLEMENTADA E AGUARDANDO HOMOLOGAÇÃO**

Este registro descreve o código local. Não houve compilação, execução de testes, abertura do programa, instalação, geração de chaves ou pacotes, alteração de Produção ou publicação. A versão instalada e os artefatos públicos da 1.4.9 foram preservados. A árvore de trabalho permanece sem commit de implementação.

## Responsabilidades

| Arquivo | Funções e alteração |
|---|---|
| `dist/js/main.js` | `start` centraliza o boot depois de `OS.init` |
| `dist/js/updater.js` | `OS.startUpdater` reconcilia a versão. `OS.checkForUpdates`, `exclusive`, `machine`, `attempt`, `download` e `failure` controlam a tentativa e as falhas |
| `dist/js/updatePlugin.js` | `updaterBridge` usa o binding global oficial ou a mesma API via IPC e Channel. Libera metadados e bytes |
| `dist/js/updateDialog.js` | `createUpdateDialog`, `render`, `progress` e `close` cuidam do foco, aceite, progresso e mensagens |
| `dist/style.css` | Seletores restritos a `#os-update`, usando papel, tinta, bordas, botões e fontes existentes |
| `dist/js/updateSafety.js` | `observeSave`, `sheetKey`, `cacheResult`, `observeFetch`, `atRest`, `confirmSaves` e `assertSafe` acompanham operações e impedem instalação insegura |
| `dist/js/storage.js` | `scheduleSave` e `saveToStorage` distinguem timer, cache, arquivo e hook. `uploadCharacterPortraitFile` acompanha o upload até o fim |
| `dist/js/characterManager.js` | `invokeTauri` acompanha gravação e remoção de arquivos por destino |
| `dist/js/homeScreen.js` | `createNewCharacter` registra o resultado da associação inicial pela linha devolvida |
| `dist/js/mesaScreen.js` | `onSheetSavedHook` explicita o resultado. `saveActiveGmEditedSheet` e `saveMesaNpcsRemote` propagam falhas. `leaveMesaScreen` aguarda a gravação ativa e preserva o mapa para salvar alterações pendentes. `flushMesaSceneRemoteSave` acompanha a promessa de `flushScene`. `invalidateMesaAuthority` invalida o timer cancelado |
| `dist/js/mesaNotes.js` e `dist/js/mesaDeliveries.js` | `hasPendingMesaNotes` detecta edição, erro ou conflito. `processMesaDeliveries` libera o erro após nova passagem bem-sucedida |
| `dist/js/authSession.js` e `dist/js/supabaseClient.js` | `clearAuthSession` zera a referência do timer cancelado. `getSupabaseClient` observa o transporte de operações em curso |
| `src-tauri/capabilities/default.json` | Mantém core e permite check, download e install separados. A operação combinada sai das permissões |
| `src-tauri/src/lib.rs` | `run` registra a interdição de fechamento, `update_window_guard`, `update_receipt` e `instance_lock` |
| `tests/com15-melee-effort.cjs` | Inclui o novo import transitivo da tela de mesa na cópia de módulos. As asserções permanecem iguais |
| `tests/plat03/lab.cjs` | Prepara configuração separada e serve a matriz HTTPS local sob demanda em laboratório |
| `database/plat03-atualizador/` | Auditoria, este registro, plano U01–U20 e índice SHA-256 dos arquivos de trabalho. O índice exclui a si próprio |

## Sequência observável

1. Em repouso (`idle`), a consulta manual ou silenciosa entra em `checking`. A silenciosa mantém o agendamento anterior de três segundos e não interrompe edição ativa. Sem atualização, `current` só aparece em consulta manual.
2. `available` exibe versões e notas como texto. Recusa ou Escape encerra a tentativa e libera recursos. Só um aceite habilita o bloqueio nativo e `downloading`. O diálogo modal deixa o restante da janela inerte. Durante a transferência, Escape, F5, Ctrl+R e fechamento normal não iniciam uma instalação parcial.
3. A interface recebe tempo de pintura antes da transferência. O primeiro bloco informa o total opcional. A soma de blocos válidos alimenta o indicador HTML e a porcentagem inteira arredondada para baixo. Sem total, a barra fica indeterminada e mostra apenas bytes recebidos. O desenho é agrupado por quadro. Nenhum relógio incrementa o progresso.
4. `Finished` abre `verifying`. A tentativa exige dados não vazios, eventos coerentes, igualdade com o tamanho conhecido e resolução de `download` após verificação criptográfica. Se a resposta IPC chegar primeiro, a espera pelo último evento expira em cinco segundos e falha. Consulta e transferência usam limites nativos de 30 e 600 segundos. Callbacks encerrados perdem efeito.
5. `saving` aguarda o conjunto de promessas, inclusive novas ações registradas durante a espera. Trinta segundos sem confirmação causam recusa. `ready` grava a versão esperada, sincroniza o arquivo e refaz a conferência imediatamente antes de `installing`. Falha antes da transferência de controle descarta os recursos e permite nova consulta com novo aceite.
6. `install({ restartAfterInstall: true })` entrega o pacote ao Tauri. O plugin revalida a assinatura e o instalador é o único responsável pela reabertura. Não há chamada a exit, relaunch, reinicialização do Windows ou segundo executor. A opção já é suportada pela [versão instalada do updater](https://v2.tauri.app/release/updater/v2.11.0/).
7. `awaitingRestart` atravessa processos pelo arquivo local `update-expected.txt`, contendo apenas a versão. O antigo processo normalmente termina dentro de `install`. Se a chamada retornar inesperadamente, a interface evita afirmar sucesso. Na próxima inicialização, o programa consome o registro uma vez e compara `app.getVersion()` com o alvo. Apenas a coincidência na interface nova abre `reopened`. Versão divergente entra em `failed`, com orientação e sem consulta automática nessa inicialização.

O controlador compartilha a operação em curso entre cliques. A máquina é descartada ao concluir, recusar ou fechar o erro. O bloqueio de arquivo da [biblioteca padrão do Rust](https://doc.rust-lang.org/stable/std/fs/struct.File.html#method.try_lock) permanece até o término do processo, por identificador e perfil Windows. Um lançamento concorrente sai antes de criar outra janela. O arquivo pode permanecer no disco, pois a exclusividade depende do handle aberto.

## Dados, erros e limites

- A oferta só prossegue na Home ou no login, fora de edição, autenticação ativa, mesa e outros modais. Movimentações durante a consulta invalidam uma oferta que encontre a interface ocupada. Em edição, salvar e voltar ao menu é o caminho previsto.
- O cache e os arquivos são acompanhados separadamente. Confirmações antigas não apagam falhas novas. A resposta remota precisa confirmar a ficha esperada quando há escrita. Uma consulta sem linha para ficha avulsa sem vínculo pode dispensar sincronização. O atualizador não reenfileira mutações nem altera regras de combate.
- O bloqueio considera os timers, vínculos, notas, entregas, trocas de cena, tokens, conflitos, marcadores locais de operações e consumo de mira. Lê os nomes dos marcadores sem exportar dados. A observação de transporte acompanha requisições mutáveis do cliente Supabase e descarta o fluxo auxiliar sem interpretar o conteúdo. Autenticação não tem corpo duplicado. Uma incerteza de transporte sem destino identificável bloqueia esta sessão por precaução. É preciso conferir a operação antes de fechar. Algumas RPCs de consulta usam POST e podem gerar esse bloqueio conservador.
- Falhas conhecidas de gravação exigem confirmação posterior no destino. Uma promessa vencida não é cancelada nem transformada em sucesso. A proteção em memória não substitui reconciliação de uma queda anterior. Os marcadores existentes são mantidos. Nem preferências, nem credenciais, nem o perfil WebView são migrados. A sessão segue a escolha de “Lembre-me”.
- Erro de assinatura, pacote incompleto, rede ou partida do instalador mantém o cliente em condição de apresentar erro. Após falha de partida, o comando Rust solicita mostrar, restaurar e focar a janela que o Tauri pode ter ocultado. A recuperação dessa janela ainda exige U11.
- Após sair, o processo antigo não observa cancelamento, erro final ou ausência total de reabertura. Há orientação antecipada para aguardar o instalador e conferir a versão pelo atalho em caso de falha. Uma execução posterior da versão correta comprova a versão aberta, mas a origem automática exige a evidência de U14. Não há watchdog, repetição automática, restauração ou downgrade. O bloqueio de instância não cobre o intervalo sem processo durante a instalação.
- NSIS e MSI usam as rotas descritas na [auditoria](01-auditoria-atualizador.md). O MSI pode exigir os privilégios da instalação por máquina. A implementação não solicita elevação adicional. SID, diretório, reabertura única e comportamento do instalador seguem pendentes de prova.
- Nenhum pacote, endpoint, versão de distribuição, chave ou dependência foi alterado. O cliente 1.4.9 usará o fluxo antigo ao receber a primeira versão corrigida. O modal só rege a atualização iniciada por um cliente que já contém PLAT-03.
- A DEC-09 permanece limitada ao risco histórico de exposição de UUID e metadados em DELETE de `public.fichas`. Não houve alterações de banco, RLS, grants, Realtime ou automações. Nenhum outro bloco foi iniciado.

A [bateria de homologação](03-plano-homologacao.md) é a próxima etapa técnica, dependente de autorização separada.
