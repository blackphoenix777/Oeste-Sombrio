# FINAL-03B Tauri — execução interrompida em T1

**Não avançar para FINAL-03C.** Entrada bc57706a59e5253ddf89fbcf359703e187a1d90b,
correção 603d62bff2e723ef4bb15265d06d5eb65c66bb72. Nenhuma alteração de produto ou SQL.
O verificador histórico de final-03b/ensaio-8.json confirma oito controles em Chrome
e 432 requisições. C já demonstrou dois concorrentes e uma unidade em B. Não o repetimos.
O ensaio-5 anterior viu dois POSTs com um UUID. A prova final anterior limitou o
reencaminhamento. Nenhum desses resultados demonstra o transporte no WebView2.

## Evidências desta execução

- ensaio.json — primeira admissão, mínimo 1238 MiB, encerrada sem criar rede ou contêiner.
- ensaio-2.json — nova janela completa de 12 amostras, 1993 MiB ou mais, compromisso
  até 50%, três respostas do Engine de 4 ms. Dois recursos ativos no pico. PostgreSQL
  17.12 e PostgREST 14.18 verificados por digest. Montagem única de 45 posições
  pelo prepare de final-03a/base.cjs, seguida de revisao.sql e guarda.sql. Cinco
  gatilhos habilitados, RLS em mesas e fichas e fichas fora da publicação. O Xerife
  sintético liberou pela API (200), com conferência de liberado em SQL em suite.gm.
  Não houve autenticação do jogador nem pedido de movimentação no WebView.
- Às 04:50:32.191 e 04:50:59.271 UTC de 20/12/2026 há duas amostras consecutivas
  separadas por 27,080 s. A ponte de lab.bind fecha conexões ociosas em 25 s.
  O cliente postgres sinalizou fim de conexão. O monitor interrompeu a prova no
  início do login. Mínimo observado de 1248 MiB e máximo de 54% no ensaio admitido.
  Existe uma lacuna de observação durante a abertura. Sem reinício ou OOM registrado.
  A espera síncrona por CreateProcess no loop da ponte é a explicação mais provável.
  A conexão específica que terminou e a causa externa da demora não foram identificadas.
- Controle posterior controle.json — native.createApp passou a iniciar o executável
  em Worker. lab.sample passou a aguardar o PowerShell de forma assíncrona. Não se
  aumentou o tempo ocioso. smoke.cjs exercitou apenas o primeiro ajuste, sem banco.
  Tempos de criação de 27099 e 26829 ms. Intervalo máximo do relógio de 250 ms
  observado no executor de 479 ms. O Worker e o monitor assíncrono ainda precisam
  ser testados com a ponte ocupada e o banco real. O arquivo probe.mjs ganhou
  qa-marker após a interrupção. Os dois registros mantêm os hashes efetivamente servidos.
- Mesmo binário SHA-256 1d6a128d504db9246b37a383f85ee3b2f8aeac1a132b3c607695af54c5839204,
  Tauri 2.12.5, produto 1.4.10, WebView2 159.0.4402.55. Origem 127.0.0.1:63803.
  O marcador independente no localStorage da origem voltou em outro processo
  (8744 → 2748, ambos saída zero). Houve clique confiável no campo de login e
  Cancelar/OK reais do window.confirm via UI Automation. Não é diálogo Win32 do jogo.
  Área de 1280 × 820 a 96 dpi, reduzida para 800 × 601. Diagnóstico inicial sem
  conexão de depuração disponível, seguido de correção de alvo e sintaxe do auxiliar
  de janela. Não se usou Chrome nem uma instância instalada.
- Inventários antes/depois idênticos (2 contêineres preexistentes parados, 4 redes,
  45 volumes, 12 imagens). Portas 51901, 51902 e 63803 livres, processos próprios
  ausentes, Desktop encerrado normalmente. A primeira remoção pelo caminho curto
  TEMP não resolveu o diretório. O caminho longo da mesma pasta foi verificado por
  dono e hash e removido. Sem resíduos nos dois caminhos.

| Prova | Estado | Limite |
|---|---|---|
| T1 | INCONCLUSIVO | Janela abriu. Interrupção antes da entrada na mesa e dos dois acessos. |
| T2 | NÃO EXECUTADO | Confirm genérico não demonstra depósito ou retirada. |
| T3 | INCONCLUSIVO | Só a liberação preparatória pela API e conferência SQL. |
| T4 | NÃO EXECUTADO | Nenhum corte, repetição nem recibo da operação sob teste. |
| T5 | NÃO EXECUTADO | Marcador sem ficha comprova somente o perfil. |
| T6 | NÃO EXECUTADO | Não houve troca no mesmo WebView. |
| T7 | NÃO EXECUTADO | Apenas inspeção e evidência anterior de Chrome. |

Em dist/js/mesaScreen.js, ensureUsuarioProfile (2338) aguarda upsert com
ignoreDuplicates e ignora o erro retornado e exceções. createMesa (2747),
joinMesaByCode (2800) e saveCustomNpcToSupabase (5182) o chamam. No cenário
histórico com perfil existente, a tentativa redundante resultou em 403/42501
e a criação do modelo funcionou. A recusa pode ficar invisível, sem vínculo
direto com a movimentação. Nenhuma permissão alterada.

## Reprodução futura sob autorização própria

1. Na raiz com os mesmos bytes, Windows, Node 24, pg 8.16.3 já resolvível,
   PowerShell 7, WebView2 e cache Cargo local, executar
   `node tests/plat02/final-03b-tauri/build.cjs --dev-local` antes do Desktop.
   Conservar o identificador os3bt impresso. Cópia isolada, Cargo offline locked
   com dois trabalhos, identificador novo e appDirectoriesOverride para rust.
   Diretórios wv, local e rust separados. Nenhum empacotamento. Não reutilizar
   identidade ou executável pessoal. Rodar smoke.cjs com esse ID como argumento
   antes do banco e conferir os dois encerramentos e o intervalo do relógio.
2. Verificar Desktop local, endpoint desktop-linux por named pipe, inventário,
   ausência de ativos e risco de reinício. Com Desktop estável, executar uma vez
   `node tests/plat02/final-03b-tauri/lab.cjs --tauri-local ID --review`
   substituindo ID pelo identificador, salvando stdout UTF-8 em arquivo novo.
   Não sobrescrever as evidências. O Engine cria por ID local em rede Internal
   sem portas publicadas, limites de 640/120 MiB. A ponte usa exec do próprio
   PostgreSQL e dois listeners de loopback. O laboratório não oferece pull.
3. cases monta fixtures. run prepara JWTs e ações auxiliares HTTP. server serve
   os bytes reais com adaptações de supabaseConfig, updater sem atualização ou
   Realtime e qa-native para observação/entrada. Auth local sintético. Sem
   validação de login hospedado. window.ps1 limita a entrada à janela e ao
   WebView do processo. suite contém T1, T23, T4, T5, T6 e T7. T4 separa
   down/up, auditoria antes do corte, repetição espontânea e replay do executor.
   T6 confere separação de uso no aplicativo, não isolamento criptográfico
   do localStorage. Esses caminhos ainda requerem validação integrada.
4. Se houver falha de asserção com laboratório íntegro, examinar checkpoint.json
   na raiz descartável. Apenas após conciliar efeitos e corrigir o executor, criar
   review-N (N = número de tentativas gravadas) com retry para nova fixture
   ou next para seguir. Prazo de 180 s, até quatro tentativas por grupo.
   Perda de conexão ou isolamento interrompe a montagem. Não repetir às cegas.
5. Conferir saída, todos os efeitos, inventários e portas. Encerrar normalmente
   o Desktop se iniciado para a prova e seguro. Remover apenas a raiz TEMP
   comprovada por owner, identidade, hash e ausência de processos ou links.
   `node tests/plat02/final-03b-tauri/verificar.cjs` verifica os registros desta
   interrupção. Não certifica uma execução futura nem os sete controles.
