# PLAT-03 · Homologação integrada do atualizador

Ensaio de 13/12/2026 no Windows do proprietário. Horários em Brasília (UTC−03), exceto registros com Z, em UTC. A execução foi pausada às 05h28 a pedido do proprietário e retomada após nova conferência das cópias. A homologação diz respeito à revisão local da branch `feature/plat03-updater-progress-relaunch`, base `4d06e0281d3aacbbbd592df13e23c294f922583b`. A identificação exata do código em teste consta no [manifesto SHA-256](manifesto-sha256.tsv). A matriz deste relatório atualiza o estado inicial do plano 03.

## Ambiente e proteção

Windows 10 Pro, i5-7400 com quatro processadores lógicos, 8.273.864 KiB de RAM, Node 24.12.0, Rust 1.95.0 e CLI Tauri 2.11.2. Última inicialização em 12/12 às 21h27. Sem VM ou novo laboratório Docker.

| Medição | CPU | RAM livre (KiB) | Paginação usada (MiB) | C livre (bytes) | F livre (bytes) |
|---|---:|---:|---:|---:|---:|
| Preparação | 5% | 3.949.936 | 805 de 7.936 | 11.015.835.648 | 68.149.391.360 |
| Retomada | 30% | 3.553.840 | 702 | 10.666.991.616 | 65.487.925.248 |

Cliente oficial fechado, sem processo para gravar dados. A referência é `com.stefano.darkwest`, versão 1.4.9 por usuário, em `%USERPROFILE%\Nova pasta\Dark West Character Sheet`. SHA-256 de `DarkWest.exe` igual a `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. Inventário de dois arquivos de instalação, oito em Roaming e 632 em Local, incluindo WebView. Registro HKCU do produto em Software/stefano e na chave Uninstall, com identidade do usuário.

Duas novas cópias protegidas por DPAPI CurrentUser e ACL de usuário e SYSTEM, em `%LOCALAPPDATA%\OesteSombrio\backups\cliente-149-plat03-fba70c` e `F:\cliente-149-plat03-fba70c`. Cada manifesto cobre 644 arquivos cifrados, incluindo índice e registro. Validação por tamanho, hash, leitura e decifragem de cada item. A comparação com a origem abrange pastas, horários de modificação, hashes e valores do registro. Correspondência às 01h40, 03h54 e 10h26.

- SHA-256 de cada manifesto de backup — `f1d402303a8e6bf95ddaea070f8e30efee0eafa47621220406d3077e384291ae`.
- SHA-256 do índice decifrado — `4d44846e011052a0a5210d2b261a777b06e9ce9ac39eb85fa82908f50d96be1a`.

## Isolamento e artefatos descartáveis

A foi reconstruída da tag v1.4.9, `08a41c59e8e204c970d435bc16b8a535fe9ef7d0`, com o atualizador anterior. Sem equivalência binária com a distribuição pública. B e C usaram a mesma implementação local após as correções, conferida por hash nas cópias de compilação. Os números 1.4.10 e 1.4.11 são exclusivos do ensaio.

Produto `Oeste PLAT03 Lab`, binário `OestePLAT03Lab.exe`, instalação NSIS por usuário em `%LOCALAPPDATA%\Oeste PLAT03 Lab`. As chaves HKCU são exclusivas do produto. Perfis Local e Roaming de `com.stefano.plat03lab`, conta sintética e WebView2 instrumentado por porta efêmera local. Serviço sintético em `http://127.0.0.1:18494` e canal de teste em `https://127.0.0.1:18493/latest.json`, com par de assinatura descartável. A cópia privada de tauri-plugin-updater 2.14.1 usou apenas a âncora TLS de loopback nos dois clientes HTTP e conexão direta sem proxy. Após a pausa, o certificado expirado foi renovado com a mesma chave e identidade. Nenhum certificado adicionado ao Windows. TLS e assinatura Tauri permaneceram ativos.

As compilações usam configuração própria de laboratório e hooks NSIS de observação, cancelamento e ampliação da janela entre processos. Os hooks não iniciam o aplicativo. O perfil de compilação de laboratório de B e C tem otimização reduzida. Nenhuma medição de tempo representa desempenho da distribuição pública.

| Arquivo de laboratório | Bytes | SHA-256 |
|---|---:|---|
| A NSIS | 5706150 | `98346ad6585e15258b3df3f2f642f2507dbcdeb54ae55795f8e0fa0529342219` |
| A NSIS .sig | 428 | `e2749d840b277df7db2eea3cc37098c2311b6b3eca50d0535863ce9ad3032772` |
| A MSI | 7151616 | `458a119e46ac6e04b1465d0b68b29655325040132055f99c1f6cf246851b7964` |
| A MSI .sig | 428 | `2c8f3e1f43454672f0cdc8180ef984970be6d2d4291ae17792d47be1a4a078a4` |
| B NSIS | 6189013 | `b1bbf0c9f4a7d1665c298cf857ab4176b7ae5fea20bf69881bb6c1695ab5a5fb` |
| B NSIS .sig | 432 | `f0e0fe81e6b9460345e31d681f7607e5672228eaf459cfc9b7079e64ee5f9d07` |
| B MSI | 7983104 | `ddd71cf7611ed2412af57a5049cd31b0ce005b429fc9f19edeb11fc664e6edd7` |
| B MSI .sig | 432 | `9f17df8a9108bab25372e9603e0c1ba9864ac52def37f7260f1662d53695b25a` |
| C NSIS | 6191390 | `84edc033ffec0f2bbaf123e5707cb446cedb1cedc2f2cfa708d3fba0244265ed` |
| C NSIS .sig | 432 | `4317a8b46c812aca70b113b0b82bf066d0dabedff7ed317cce4c0d3ee31ca5bf` |
| C MSI | 7983104 | `73ef3bc4b76ce395694219e77683b00195dc831d641ed51a2e8da7a789eb33cd` |
| C MSI .sig | 432 | `aac488469ba243e1995f8608474f77c455b462b9a55fed984a48f0cff7519c0c` |
| Imagem inválida assinada para U11 | 842 | `92276688f9e044504dd10dd6ea2c0d50f96f6b66c4ab3367274d0e26a3479e2c` |
| Imagem inválida .sig | 396 | `bf7b78fd6aa167dacfa213c691c7984025eacfdd7c9d937fdb526139fbb2621b` |

### Cadeia A → B

Instalação NSIS inicial de A às 05h21. SHA-256 do executável A — `7d14a4cd22b7441741553bf74baa06a2e81eaa8fe17686b0cd3ebfce0533a9ee`. Às 05h24min35,846 o processo 1900 recebeu aceite no diálogo antigo. Transferência de B encerrada às 05h24min38,037. Instalador 14980, saída observada de A às 05h25min06,076, hooks de instalação às 05h25min06,466 e 05h25min08,584. B foi criada às 05h25min08,736, PID 2736, pai 14980, com WebView acessível às 05h25min39,229. SHA-256 do executável B — `95b8cf4f235b79769f4652e309138f92b27a4003e40fb268179a4d1bd37bcb55`.

Na cadeia histórica apareceram também PIDs transitórios 11776, 9568 e 4612. Houve sobreposição de janelas com A, sem atribuição segura desses processos. Essa passagem não comprova exclusividade do cliente antigo. O perfil de A era novo, sem ficha prévia com conteúdo para comparar. Antes da pausa houve fechamentos, um deles manual informado pelo proprietário. Os demais não foram atribuídos a falha do atualizador. A retomada usou a mesma instalação B recebida de A.

### Correções e regressões focalizadas

| Causa e alteração | Evidência após a correção |
|---|---|
| Uma consulta RPC somente leitura com erro contaminava toda a sessão. `dist/js/updateSafety.js`, `observeFetch`, reconhece uma lista restrita de RPCs STABLE na origem configurada. Resultado indeterminado de escrita continua bloqueante. | `tests/plat03/safety.cjs` passou nos três grupos, incluindo HTTP 503 local, conclusão em ordem inversa, recusa e nova confirmação do mesmo destino. Uma escrita sem relação não desbloqueia resultado desconhecido. |
| A renderização podia substituir a referência de inventário usada para conciliar alterações. `dist/js/inventoryUI.js` e `dist/js/mesaScreen.js` preservam a referência em `OS.sheetSaveBaseline` por objeto para `OS.saveActivePlayerMesaSheet`. | Inventário e saldo após entrega, proteção contra duplicação, preservação de conflito remoto e ausência de confirmação sem linha atualizada. |
| A saída da mesa podia invalidar o contexto com gravação pendente. `OS.leaveMesaScreen` em `mesaScreen.js` aguarda a confirmação antes de desmontar o contexto. | Saída com gravação pendente, notas, cena e troca de mapa. |
| O bloqueio de instância terminava com o processo antigo. `src-tauri/src/lib.rs`, `allow_boot`, `update_receipt` e `run` correlacionam versão e argumento do instalador antes do WebView. `dist/js/updateDialog.js` orienta a aguardar pelo menos 90 s antes da recuperação manual. | Ver U12, U14 e U16. O recibo sozinho não estabelece a origem do processo. |

`tests/plat03/persistence.cjs` passou nas 13 verificações com dados sintéticos, incluindo ficha vinculada, gravação pelo Xerife, retrato com serviço simulado, entrega antes da confirmação, inventário e saldo, notas, cena e invalidação do contexto. O teste recebeu a operação de ordenação que faltava no serviço simulado. Em `tests/multiple-maps-ui.cjs` a simulação de assinatura, sessão e RPC foi alinhada ao contrato atual após travar na etapa 20. As 27 etapas passaram.

Também passaram `auth-session.cjs`, `scene-read.cjs`, `token-initiative.cjs` (11 grupos), `com15-melee-effort.cjs`, `mesa-p0-interactions.cjs` (33 verificações), `xerife-6b-xer05-instance-persistence.cjs` (10 verificações) e `mesa-6b.cjs`. As provas de mesa e tokens usam serviços sintéticos. Não houve nova homologação COM-24.

O teste de esforço corpo a corpo incluiu `updateSafety.js` entre os arquivos copiados para a execução isolada. Nenhuma alteração no motor de combate.

## Evidência nativa após a retomada

O [registro sanitizado de eventos](evidencias-fba70c.tsv) reúne observações do servidor, do WebView do laboratório e do monitor de processos. O horário da coluna UTC corresponde à observação. Nos registros PRE e POST, vale o horário interno de modificação do arquivo pelo instalador. A primeira leitura do monitor após reinício pode repetir o último par existente. Contadores de GET recomeçam a cada inicialização do servidor. O monitor consulta o Windows aproximadamente a cada 60 ms e usa handles para acompanhar processos. Horários de saída iguais a 1601 são inválidos e foram desconsiderados. O recebimento de um último bloco não foi usado como prova de assinatura ou de instalação.

- Às 10h35, a sessão temporária do PID 11588 não foi recuperada pelo PID 14460 após fechamento normal. Na segunda autenticação, a opção de persistência foi marcada. A ficha avulsa de teste incluiu três unidades de um item e saldo de 123,45.
- Às 10h35min22, dez consultas e dez acionamentos do aceite produziram uma única transferência no modo de corte. O corte em 3.095.700 de 6.191.390 bytes levou ao erro de pacote incompleto. A nova tentativa consultou o manifesto novamente e respondeu à ausência de versão.
- Às 10h35min25, o pacote alterado em um bit, SHA-256 `3dec37319d5dc3bd4d50c46d4b500f01d8db4ee33999db412fe61554e8ff71fa`, chegou a 100% e foi recusado por assinatura. Nenhuma instalação nessa tentativa.
- U11 usou uma imagem de formato inválido com assinatura de laboratório válida, preservando as políticas do Windows. O aviso nativo de incompatibilidade ficou aberto além do limite de 45 segundos da sonda. Depois de dispensar o aviso, às 10h38min24 o aplicativo exibiu a falha de partida. O mesmo PID 14460 permaneceu responsivo, abriu e salvou a avulsa, releu inventário e saldo, listou mesas no serviço sintético e consultou novamente o canal às 10h38min33.
- Às 10h38min39,982 o servidor deixou de enviar dados após 61.914 bytes. O modal registrou 1%. O fechamento normal solicitado ao Windows foi impedido e o segundo processo 1808 saiu. A janela original permaneceu responsiva.

Às 10h48min39,968 o servidor observou o encerramento após 600 segundos. O cliente mostrou erro de download interrompido ou incompleto. Não houve indicação textual específica de timeout. Às 10h49min04, uma consulta manual com fechamento da conexão antes da resposta gerou erro de consulta e a oferta seguinte foi recusada por Escape.

| Prova no executável B | Resultado observado |
|---|---|
| Quota simulada às 10h49min06 e bloqueio exclusivo de um arquivo de ensaio pelo Windows às 10h49min09 | Ambos impediram a instalação. Após liberar o arquivo, houve gravação e leitura confirmadas no mesmo destino. |
| Marcador de operação e conflito de cena | Bloqueios às 10h49min11 e 10h50min16, respectivamente. |
| Dois POSTs concorrentes para o mesmo destino sintético | Confirmação mais recente às 10h49min12,498 e anterior às 10h49min15,894. Barreira mantida até reconciliação confirmada às 10h49min16,068. |
| Resposta após 37 segundos | Escrita iniciada às 10h49min16,209. A janela de 30 s da barreira expirou às 10h49min48,523 após o download. A confirmação chegou às 10h49min53,220. Não houve instalação tardia automática. |
| Sem Content-Length | Às 10h50, 61.914 e depois 866.796 bytes recebidos, sem total, valor determinado ou porcentagem. Transferência de 6.191.390 bytes. |
| Rede lenta | Das 10h50min17,946 às 10h50min40,192. 61.914 bytes a 1%, 371.484 a 6%, 3.095.700 a 50% e 6.191.390 a 100%. F5, Escape e pedido de fechamento não interromperam a janela. A negação de salvamento ao fim dos dois perfis de rede impediu a instalação. |

### Cancelamento e recuperação de B

Às 10h50min45,460 houve aceite da oferta em B. O NSIS recebeu a instrução de cancelar no hook anterior à substituição. PIDs 3040 e 4080 devolveram 1602. O processo 14460 saiu com código 0 às 10h50min50,242. Último instalador encerrado às 10h50min50,816, sem novo POST de instalação. A versão registrada e o hash de B permaneceram iguais. Uma tentativa antecipada de abertura, PID 13748, saiu com código 0 antes da interface.

Depois de 90 segundos, o PID 12620 apresentou a confirmação de abertura da versão instalada. O operador de teste confirmou somente após verificar a saída dos instaladores. Às 10h52min56 o aplicativo relatou divergência entre a versão esperada e a instalada. A sessão, o vínculo e as duas fichas foram recuperados. Essa abertura manual pertence ao teste de cancelamento. Não houve abertura manual para iniciar C.

## Prova decisiva B → C por NSIS

O acionamento usou o botão da Home e o aceite do modal real em B. A escrita sintética foi registrada na barreira do aplicativo. O servidor gravou e releu o resultado antes de devolver a confirmação. O instalador recebeu o pacote por meio do plugin Tauri. O manifesto normal de C teve SHA-256 `3b34bce67df8420f55d37b60e19d91676283a3300a672ab6d86cb158df165d10`.

| Horário local | Evidência |
|---|---|
| 10:53:11,919 | Aceite no PID 12620. Início do POST sintético às 11,930 e do único GET do NSIS às 11,993 no minuto 53. |
| 10:53:12,176 a 10:53:14,278 | O modal evoluiu de 619.140 bytes (10%) para 3.095.700 (50%) e 5.572.260 (90%). |
| 10:53:14,485 | Último byte registrado no cliente, 6.191.390 de 6.191.390. Início da indicação de verificação. |
| 10:53:14,528 | Estado de confirmação de salvamento, alcançado depois do retorno bem-sucedido de `download()` e da verificação de assinatura pelo plugin. É um limite superior para o término da verificação. |
| 10:53:17,444 a 10:53:17,515 | Serviço confirmou a escrita. Cliente recebeu às 17,463, preparou a instalação às 17,467 e iniciou a entrega ao instalador às 17,515. |
| 10:53:17,904 | Windows criou o instalador 11936. |
| 10:53:18,184 | Primeira amostra sem B, saída 0. WebView desconectado às 18,199. |
| 10:53:18,502 | Hook PRE. O ensaio acrescentou 3,5 s nesse ponto para explorar a janela de substituição. |
| 10:53:19,200 a 10:53:19,282 | A tentativa automática de concorrência usou somente B após verificar versão e hash. PID 9072 saiu sem janela e sem consumir o recibo. |
| 10:53:24,130 | Hook POST após gravar a instalação. O NSIS gerado chama `RunAsUser` na rotina de sucesso, com os argumentos do atualizador. |
| 10:53:24,311 | Criação automática de C, PID 9940, pai 11936, mesmo SID e argumento de reabertura presente. |
| 10:53:25,634 a 10:53:51,986 | Também existiu o PID 9176, de mesmo pai, com janela transitória e saída 0. Não apareceu janela simultânea do PID 9940 nas amostras. |
| 10:53:52,269 | Saída 0 do NSIS. Seu processo permaneceu vivo após o fim das gravações e a criação dos filhos. |
| 10:53:52,683 a 10:53:55,462 | Janela definitiva do PID 9940, DOM carregado às 55,105 e primeira verificação positiva de interface utilizável com versão nativa 1.4.11, Home e mensagem de reabertura. |
| 10:53:55,684 a 10:53:56,002 | Releitura das duas fichas, preferências e sessão, consulta ao atualizador e logout sintético. |

O processo final respondeu no mesmo diretório e SID de B, com registro 1.4.11. SHA-256 do executável instalado por NSIS — `3ff15d4acd0ea28ac626f5b1ea43491ee9164a6973d679d1557f2c7fe49fa7a7`. O standalone da compilação tinha outro SHA-256, `0ac07ceabde9b121e00ddcac8ee962bff541f6d39c13ff4c8f7241278c903c67`. A comparação do caminho do PID 9940 inicialmente não retornou correspondência e foi positiva com a janela definitiva. O monitor não iniciou C. Uma segunda tentativa explícita, PID 8160, foi feita apenas após a validação da abertura automática e o logout, às 10h56. Saiu com código 0 e manteve o PID 9940.

As duas fichas mantiveram exatamente os hashes anteriores à atualização, após a gravação de recuperação de U11. A avulsa teve SHA-256 `4954aa43e18d49e001d934074841b9446feed40d462a548eaa7ebb7ce83e60fb` e a vinculada `3a8aefc4fe85e872786f0678513e5ead51ecf44700e4822c3b7805315a3b8c76`. Foram verificados saldo, quantidade, identificador da mesa sintética, largura de painel, preferência de sessão e autenticação restaurada. A leitura da vinculada usou o arquivo local e a lista de mesas sintética. A gravação remota vinculada foi exercitada em regressão separada.

### Limite da prova de instância única

O teste de abertura prematura de B e as tentativas com B ou C já ativas foram barrados. O monitor encontrou dois processos filhos do instalador no período da reabertura, com janelas sucessivas. O backend registrou consultas às 10h53min31 e 10h53min55. Os registros de Aplicativo, Sistema e AppModel-Runtime consultados nesse intervalo não forneceram atribuição adicional. Não foi comprovado acesso simultâneo ao perfil, nem determinada a razão da execução transitória. Não há base para atribuí-la a um produto de segurança. Para encerrar U16 é necessário correlacionar as criações de processo e o acesso ao perfil em Windows isolado, sem desativar proteções. Não foi observado ciclo de reinício ou segundo GET de instalação na passagem decisiva.

## Matriz U01–U20

| ID | Resultado | Evidência e alcance |
|---|---|---|
| U01 | APROVADO | Manifesto 204, indicação de versão atual em B e C. |
| U02 | APROVADO | Recusa pelo botão e por Escape, sem GET do pacote. |
| U03 | APROVADO | 6.191.390 bytes reais até 100%, verificação e barreira antes da instalação. |
| U04 | APROVADO | Rede lenta, avanço coerente, processo responsivo, fechamento bloqueado, F5 e Escape. Não houve ensaio manual separado de mover e minimizar a janela. |
| U05 | APROVADO | Transferência indeterminada com bytes crescentes e sem percentual. |
| U06 | APROVADO | Corte, espera real de 600 s e falha de consulta. Cliente continuou aberto. |
| U07 | APROVADO | Pacote adulterado recusado pela assinatura depois da transferência completa. |
| U08 | APROVADO | Cliques repetidos, uma transferência, sem nova instalação concorrente por clique. |
| U09 | APROVADO | Escrita pendente, ordem inversa, reconciliação, resposta tardia e espera real no fluxo decisivo. |
| U10 | APROVADO | Quota, arquivo em uso, conflito, marcador, ausência de linha e transporte desconhecido bloquearam a entrega nos testes correspondentes. |
| U11 | APROVADO | Falha real de partida, mesmo PID, navegação, gravação, serviço e novas tentativas funcionais. |
| U12 | INCONCLUSIVO | Cancelamento real 1602 e recuperação manual de B comprovados. Ficou pendente o subcaso do plano 03 que impede apenas a abertura de C após instalar com sucesso. Exige outra instalação isolada com controle específico de lançamento. |
| U13 | APROVADO | NSIS saiu com 0 e instalou 1.4.11 no mesmo caminho por usuário. |
| U14 | APROVADO | C aberta automaticamente pelo instalador, versão e janela utilizável verificadas antes de qualquer tentativa manual de C. |
| U15 | APROVADO | Hash idêntico das duas fichas, vínculo local, inventário, saldo, configuração e preferência de sessão respeitados. |
| U16 | INCONCLUSIVO | Tentativas de concorrência recusadas, inclusive na troca. Dois PIDs com janelas sucessivas deixam pendente a atribuição do transitório. |
| U17 | APROVADO | Reconsulta após corte, novas transferências após falhas de gravação e de partida e atualização bem-sucedida após cancelamento. |
| U18 | NÃO EXECUTADO | MSI por máquina sem Windows descartável com isolamento adequado. Inspeção estrutural apenas. |
| U19 | APROVADO | Reconstrução A por NSIS com diálogo antigo recebeu B, que iniciou automaticamente. Limites de dados e processos descritos acima. |
| U20 | APROVADO | A própria B recebida em U19 iniciou pelo modal o ciclo real até C utilizável. |

Os MSI têm `ALLUSERS=1`, ProductCodes distintos e UpgradeCode comum `{E40AF980-EFC5-536C-812C-DB658906E152}`. A ação LaunchApplication está condicionada a `AUTOLAUNCHAPP AND NOT Installed`, na sequência 6601 após InstallFinalize 6600. Isso não comprova seleção do pacote, elevação, instalação ou reabertura no Windows. A instalação por máquina ultrapassaria o isolamento por usuário deste ensaio.

## Preservação e limpeza

Às 10h56min50 o processo 9940 saiu normalmente, com código 0 e sem WebView de laboratório restante. Às 10h57min31 a instalação oficial ainda correspondia aos dois backups. O logout fictício foi registrado e os serviços de loopback e o monitor foram encerrados. O desinstalador do produto de laboratório devolveu 0. Foram removidos os dois perfis exclusivos, o registro residual verificado do produto, quatro diretórios temporários do updater e a pasta privada de compilação e testes, incluindo chaves, certificado e perfis sintéticos. Os caminhos de instalação, registro e perfis de laboratório foram verificados ausentes às 11h01min12. A inicialização do Windows permaneceu em 12/12 às 21h27min00,500.

Às 11h01min38, após a limpeza, o índice do estado oficial foi novamente idêntico ao índice inicial. Cada cópia em C e F passou nos 644 itens, inclusive decifragem. Versão final do proprietário **1.4.9**, mesmo executável, identificador, caminho, registro, fichas, configurações e perfil. Nenhuma restauração. Backups anteriores e novos preservados. A comprovação de leitura está limitada ao usuário e máquina atuais.

Sem publicação, push, merge, tag, alteração de canal, chave pública, Produção, banco, RLS, Realtime ou automações. DEC-09 preservada, restrita ao risco histórico de UUID e metadados nos eventos DELETE de `public.fichas`.

## Decisão

**PLAT-03 — HOMOLOGADA PARCIALMENTE**

17 cenários aprovados, dois inconclusivos, um não executado e nenhum reprovado. O ciclo NSIS e a reabertura automática foram demonstrados no laboratório. **NO-GO para encerrar a PLAT-03 e avançar ao próximo bloco.** Permanecem a falha isolada de reabertura, a identificação do processo transitório e a atualização MSI em ambiente apropriado. Nenhuma versão de laboratório foi promovida.
