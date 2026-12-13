# PLAT-03 · Fechamento focalizado de U12 e U16

13/12/2026 · Windows 10 Pro · Horários de Brasília (UTC−03). Os horários do [registro sanitizado](evidencias-12a16c.tsv) estão em UTC.

**PLAT-03 — HOMOLOGADA NO ESCOPO NSIS, COM RESSALVA MSI AUTORIZADA**

**GO técnico para encerrar a PLAT-03 e solicitar o início da COM-22A.**

U16 e U12 passaram no escopo ensaiado. Foram preservados os 17 resultados anteriores. O total consolidado é de 19 aprovações, zero reprovações, zero inconclusivos e um cenário adiado. Esta decisão substitui o NO-GO do [relatório 04](04-homologacao-integrada.md) para NSIS. O proprietário adiou o MSI. Nenhum outro bloco foi iniciado.

## Base, proteção e isolamento

- Worktree `.worktrees/plat03`, branch `feature/plat03-updater-progress-relaunch`, base `4d06e0281d3aacbbbd592df13e23c294f922583b`. As alterações locais da PLAT-03 são identificadas pelo [manifesto SHA-256](manifesto-sha256.tsv). O manifesto anterior foi verificado antes de compilar. Não houve mudança no código distribuível nem em dependências do projeto.
- Intel Core i5-7400, CPU inicial de 14%, 8.273.864 KiB de RAM, 1.607.264 KiB livres, paginação de 875 em 7.936 MiB. Espaço livre inicial em C e F de 10.612.580.352 e 68.048.281.600 bytes. Compilação com dois trabalhos simultâneos. Os serviços foram abertos após a compilação.
- Antes do ensaio, nenhum processo oficial ou WebView associado ao perfil oficial estava ativo. As duas cópias de `cliente-149-plat03-fba70c` em `%LOCALAPPDATA%\OesteSombrio\backups` e na raiz de F foram reutilizadas. ACL protegida, SHA-256, tamanho e decifragem DPAPI CurrentUser dos 644 itens de cada cópia conferidos. Registro e todas as entradas do estado atual idênticos às 11:09:57. Não houve necessidade de renovar ou restaurar cópias.
- Só foram compiladas B (1.4.10) e C (1.4.11), com a mesma fonte instrumentada, Tauri 2.12.5, updater 2.14.1 e NSIS x64 por usuário. Identificador `com.stefano.plat03lab`, produto `Oeste PLAT03 Lab`, executável `%LOCALAPPDATA%\Oeste PLAT03 Lab\OestePLAT03Lab.exe`. Mesmas pastas de perfil Local e Roaming exclusivas nas três passagens. Autenticação, mesa, fichas e saldos sintéticos.
- Chave Tauri temporária e HTTPS em `https://127.0.0.1:18493/latest.json`. Clientes HTTP da cópia privada do plugin restritos à âncora TLS do ensaio e sem proxy. Backend em loopback na porta 18494 e telemetria na 18495. Sem modificação das proteções do Windows, do repositório de certificados ou do canal oficial.

## U16 · APROVADO

### Controle positivo sem hooks de atraso ou cancelamento

| Horário | Observação |
|---|---|
| 11:21:45 a 11:22:16 | B, PID 4504, criou duas fichas. A primeira tentativa de conferir o salvamento ainda encontrou a barreira ativa. A releitura confirmou ambas e a barreira liberou antes de qualquer aceite. |
| 11:22:30,612 | Aceite na Home. Um GET de 6.578.558 bytes. |
| 11:22:33,108 a 11:22:33,284 | Último byte, verificação, retorno bem-sucedido do plugin, confirmação de salvamentos e recibo gravado às 11:22:33,263. |
| 11:22:33,500 a 11:22:33,592 | NSIS 9500, pai 4504. B saiu com 0. |
| 11:22:35,336 a 11:22:36,614 | O instalador criou C, PID 14184, com argumento de atualização correlacionado. NSIS saiu com 0. C adquiriu o bloqueio do perfil, abriu a janela e consumiu o recibo uma vez. WebView raiz 15972. |
| 11:23:01 a 11:23:06 | Home de C utilizável, sessão e dados íntegros, nova consulta 204. A tentativa adicional 1440 recebeu `lock-denied` e saiu antes da janela. O PID original continuou ativo. |

Uma única criação de cliente C foi observada nessa atualização. Não houve abertura manual para iniciar C. A confirmação veio da relação pai-filho, da versão nativa, do caminho, do SID, do hash, do argumento reconhecido, da janela e de operações de leitura bem-sucedidas.

### Identificação do transitório

O registro anterior não permite reconstruir a identidade exata do PID 9176 depois de seu encerramento. O mesmo padrão de dois PIDs, mesmo pai, duas janelas sucessivas e duração de cerca de 26 s reapareceu **na abertura de B pelo lançador de teste, sem NSIS em execução**. Isso permitiu observar o fenômeno separadamente da troca de versão.

| Evidência | Transitório 15656 | Definitivo 15640 |
|---|---|---|
| Pai e imagem | 1280, B, mesmo caminho e SHA-256 | 1280, B, mesmo caminho e SHA-256 depois de liberado o lançamento |
| Criação pelo Windows | 11:26:12,863 | 11:26:12,259 |
| Entrada em Rust | 11:26:13,357 | 11:26:39,058 |
| Identidade do arquivo de bloqueio | `f484798b-000a00000015377f` | `f484798b-00df000000030a52` |
| Arquivo de controle criado pelo processo | `000d000000153781`, ausente na pasta observada | `0008000000153986`, presente na pasta observada |
| Registro Rust em disco no host | Ausente. Eventos recebidos por loopback | Presente e correlacionado com os eventos por loopback |
| WebView raiz | 14760 | 6820 |
| Encerramento observado | 11:26:38,935, código 0 | 11:26:50,298, código 0 ao entregar ao NSIS |

O transitório executou o próprio aplicativo em uma visão separada dos arquivos. Criou janela e WebView, leu estado e fez consultas ao backend sintético. Não era apenas um subprocesso de renderização. O identificador de arquivo do bloqueio difere daquele observado continuamente pelo host. A criação do arquivo de controle foi confirmada de dentro do processo e não apareceu no perfil persistente. Os eventos independentes concordam com isolamento das gravações. Não houve salvamento de ficha, consumo de recibo, GET de pacote ou partida de instalador pelo transitório.

O PID definitivo já existia, mas sua primeira instrução instrumentada em Rust ocorreu cerca de 123 ms após a saída observada do transitório. Houve uma amostra com as duas raízes WebView às 11:26:39,732, depois do encerramento do primeiro aplicativo. Às 11:26:43,257 restava apenas a raiz do definitivo. Não houve duas interfaces funcionais simultâneas. O componente externo responsável por criar esse contexto não foi identificado. Não se atribui o comportamento a um fornecedor, nem se extrapola a identidade do processo histórico. A aprovação se baseia na separação observada e na exclusividade do perfil persistente.

### Concorrência durante a substituição

Foi necessária uma passagem adicional porque o controle normal não reproduziu a disputa na troca dos arquivos. Apenas nesta variante o NSIS aguardou 3,5 s no ponto de pré-instalação. O teste tentou abrir exclusivamente o executável B depois de verificar versão e hash.

- B 15640 gravou o recibo às 11:26:49,980. O instalador 16044 surgiu às 11:26:50,217 e entrou no intervalo às 11:26:50,471.
- Às 11:26:50,791 o PID 7296 entrou em Rust, leu o recibo e recebeu `early-refused` às 11:26:50,803. Não houve aquisição do bloqueio, inicialização do perfil de jogo, WebView, janela ou consumo do recibo. O processo foi breve demais para obter por amostragem um código de saída independente.
- C 11840, filha do NSIS, nasceu às 11:26:55,396. O instalador saiu com 0. C reconheceu o argumento, adquiriu o bloqueio persistente e consumiu o recibo às 11:26:56,833. O teste confirmou versão, sessão, dados e nova consulta às 11:27:06. Um único GET, um instalador, nenhuma abertura prematura ou reinicialização repetida.

O monitor de processos amostrou janelas a cada 45 ms aproximadamente. A consulta de caminho, SID, hash, processo pai e raiz do WebView teve intervalo maior. Os eventos de Rust completaram a observação de processos curtos. O lançamento do cliente registra a presença do argumento de atualização, sem seu valor. O retorno de `Start-Process` pode ocorrer depois da criação do PID. Os horários de criação na tabela vêm do Windows. A liberação do bloqueio foi verificada pela saída do processo, nova aquisição do mesmo arquivo e testes de disponibilidade com o cliente parado. A sonda de DOM foi inserida duas vezes na cópia temporária durante o preparo. Registros `webview-dom` repetidos no mesmo PID foram agrupados por janela e raiz WebView.

## U12 · APROVADO

A prova de cancelamento com código 1602 e a recuperação de B foram aproveitadas do relatório 04. Esta execução isolou a falha de lançamento após instalar C.

A variante descartável de NSIS usou o mesmo executável C extraído do controle positivo. Na rotina de sucesso, uma marca de diagnóstico precedeu a chamada final de `RunAsUser` com destino deliberadamente inexistente `PL03-absent.exe`, dentro da pasta do laboratório. Nenhuma permissão global foi alterada. Não houve atraso de concorrência nessa variante.

| Horário | Evidência |
|---|---|
| 11:28:09,830 | Aceite em B 5616. Um GET de 6.593.664 bytes. |
| 11:28:12,150 a 11:28:12,330 | Transferência concluída, verificação pelo plugin, confirmação de salvamentos, recibo gravado e entrega. |
| 11:28:12,549 a 11:28:14,199 | Instalador 13140, pai 5616. B saiu com 0. A marca na rotina de sucesso foi gravada às 11:28:14,155. NSIS saiu com 0. |
| 11:28:19 a 11:29:39 | Registro e executável de C corretos. Recibo pendente, bloqueio disponível, nenhum processo de C ou janela, nenhuma nova instalação ou retorno automático a B. |
| 11:29:46,849 | Após confirmar ausência do instalador e transcorridos mais de 90 s desde o recibo, abertura **manual** de C 14548, sem argumento de atualização. |
| 11:29:46,880 a 11:29:59,094 | A janela “Atualização pendente” orientou a confirmar o término do instalador antes de abrir a versão instalada. Após confirmação manual, C adquiriu o bloqueio, abriu a janela e consumiu o recibo uma vez. |
| 11:30:06 | C mostrou “A nova versão está aberta.” A tela descreveu o estado atual sem afirmar abertura automática. Sessão restaurada com “Lembre-me”, duas fichas lidas, preferência de painel, vínculo, saldo e inventário conferidos. Navegação e consulta manual ao atualizador com 204. Logout sintético registrado. |

O cenário comprovou a recuperação manual de uma instalação íntegra. O processo anterior já havia encerrado quando o lançamento falhou. Não houve recuperação automática, downgrade ou reinício do Windows.

## Integridade das três passagens

O Tauri inclui informação do tipo de pacote durante o empacotamento. O arquivo solto no diretório de compilação não correspondia ao executável instalado pelo NSIS. A primeira preparação da variante de falha com o arquivo solto foi excluída do ensaio antes da oferta. O executável foi extraído do NSIS de controle, conferido contra a instalação e usado nas duas variantes. Os dois pacotes foram novamente extraídos e conferidos antes da assinatura de laboratório. Em todos os casos o SHA-256 da instalação registrada coincidiu com o executável de controle.

| Artefato | Bytes | SHA-256 |
|---|---:|---|
| NSIS B | 6591314 | `c94e9b89ee74dc421a2599481f759448f5aebd4aa0e28eae9b4839a75a0f5a9d` |
| Assinatura B | 432 | `daafda0ad70ddba72d2edd4b092888a70acc28f06721f3bf3776e6a357f4211f` |
| NSIS C normal | 6578558 | `29f6240632f9ca4bc6dc864086976d14829c1b9e5195bf19c9184c7fd735873b` |
| Assinatura C normal | 432 | `86daa9a4fc9cc2dffbfd71c6a4094f1c74a031209ba786654fb666829e5bbd3a` |
| NSIS C com intervalo | 6594602 | `7aa99eb722841ef93f37467e950c886cbb596d5fd990379cb30f2028b86beb5c` |
| Assinatura C com intervalo | 392 | `b7ebd624c6233d1e1e9effd71694d4cc3835e0634169ae0b6550b119160aedc9` |
| NSIS C com falha de abertura | 6593664 | `ac887a4876d2d7d2aa44e9f279bf446245d608b0a84d6eb29f07f5be4b14e117` |
| Assinatura C com falha | 392 | `e807d5bf748c8cec505dad1721b142603fdcd8dd87e4eafc6f620796562816fb` |
| Executável B instalado | — | `f6b1ec948c502ff1f26c65ecd298487f1e251a81c224b5a53dc889263f1ac062` |
| Executável C instalado | 23272960 | `73a4af89bca8b8f8894417bb382c3f3056358e3eade33b2570a38e08140bf7d9` |
| Avulsa sintética | — | `b80969d96935966b66f2abb65484c179e7a670abf88d474c699dd7579e27e19d` |
| Vinculada sintética | — | `127e875cea3090677e1dba0e5635ebc65e7c102a4171d7e49fb7d1a84ea33702` |

As versões laboratoriais não são propostas de versões públicas. C foi desinstalada normalmente entre as passagens, mantendo o perfil sintético, e B foi instalada de novo apenas para preparar a próxima condição. No servidor, os dois primeiros pacotes usaram a mesma URL local em momentos distintos. Nos registros, o evento `U16 gap 3500 active`, o horário e os hashes distinguem os dois GETs em modo `normal`. O terceiro usou `missing`. Os três manifestos estão identificados por SHA-256 na coluna de eventos.

## Correções, retestes e alcance

Não houve falha confirmada no código da PLAT-03 que exigisse correção. Nenhuma versão funcional foi substituída no projeto. As únicas adaptações foram restritas ao laboratório, para observar `run`, `allow_boot`, `instance_lock`, `update_receipt`, janela, WebView e operações de arquivo, além das duas condições experimentais do NSIS. O controle positivo validou o fluxo de atualização sem os hooks artificiais. Nenhum componente de combate ou persistência foi alterado. A cadeia A → B e os demais casos foram preservados do relatório 04.

## Matriz consolidada

| Caso | Resultado | Evidência |
|---|---|---|
| U01 | APROVADO | Sem atualização, relatório 04 e nova consulta em C |
| U02 | APROVADO | Recusa, relatório 04 |
| U03 | APROVADO | Download normal, relatório 04 e controle positivo |
| U04 | APROVADO | Rede lenta, relatório 04 |
| U05 | APROVADO | Tamanho indeterminado, relatório 04 |
| U06 | APROVADO | Corte, timeout e indisponibilidade, relatório 04 |
| U07 | APROVADO | Assinatura inválida recusada, relatório 04 |
| U08 | APROVADO | Cliques repetidos, relatório 04 |
| U09 | APROVADO | Operações pendentes e ordem de confirmação, relatório 04 |
| U10 | APROVADO | Falha de salvamento, relatório 04 |
| U11 | APROVADO | Falha de partida do instalador, relatório 04 |
| U12 | APROVADO | Cancelamento no relatório 04 e falha exclusiva de reabertura com recuperação manual neste ensaio |
| U13 | APROVADO | NSIS, relatório 04 e três passagens nesta execução |
| U14 | APROVADO | Reabertura automática no relatório 04 e nos dois controles positivos de U16 |
| U15 | APROVADO | Perfil, sessão e dados no relatório 04 e nas três passagens |
| U16 | APROVADO | Exclusividade funcional do perfil, tentativa concorrente e diagnóstico do transitório neste ensaio |
| U17 | APROVADO | Nova tentativa, relatório 04 |
| U18 | NÃO EXECUTADO | Adiado pelo proprietário |
| U19 | APROVADO | Cliente histórico A → B, relatório 04 |
| U20 | APROVADO | B → C pelo modal, relatório 04 e controle positivo |

**U18 — NÃO EXECUTADO, ADIADO POR DECISÃO EXPRESSA DO PROPRIETÁRIO.**

Falta ambiente descartável adequado para o MSI por máquina. Nenhum MSI foi executado ou homologado nesta etapa. O suporte e as plataformas oficiais foram preservados.

## Limpeza e comparação final

C foi fechada normalmente às 11:30:29. Às 11:30:41 a desinstalação NSIS retornou 0. Serviços e monitor encerrados às 11:30:57. Foram conferidos e removidos os três diretórios de atualização temporários, a área privada de compilação, as chaves descartáveis, os perfis sintéticos, as chaves de registro residuais e os scripts de trabalho. Às 11:31:35 a instalação do laboratório, os perfis e o registro correspondente estavam ausentes. A inicialização do Windows permaneceu em 12/12/2026 às 21:27:00.

Às 11:32:24, a comparação final confirmou a versão oficial **1.4.9**, identificador `com.stefano.darkwest`, local `%USERPROFILE%\Nova pasta\Dark West Character Sheet`, executável `DarkWest.exe` com SHA-256 `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`, mesmo registro e usuário. Duas entradas na instalação, 718 em Local e nove em Roaming, incluindo pastas. Mesmos arquivos, fichas, configurações, WebView, tamanhos, hashes e horários de modificação de arquivos. Os 644 itens em cada unidade foram novamente verificados e decifrados. SHA-256 dos manifestos de backup `f1d402303a8e6bf95ddaea070f8e30efee0eafa47621220406d3077e384291ae`. Índice decifrado `4d44846e011052a0a5210d2b261a777b06e9ce9ac39eb85fa82908f50d96be1a`. Nenhuma restauração ou exclusão de backups.

O registro preservado contém 893 eventos sanitizados. `rust-disk` e `events` podem registrar a mesma ação por vias independentes. Os hashes do registro e do relatório constam no manifesto atualizado. Não houve publicação, push, merge, tag, mudança em Produção, alteração das chaves ou do endpoint oficial. A DEC-09 permanece restrita ao risco histórico de exposição de UUID e metadados em DELETE de `public.fichas`.
