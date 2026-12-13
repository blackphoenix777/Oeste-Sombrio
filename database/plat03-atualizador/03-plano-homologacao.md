# PLAT-03 · Bateria única de homologação Windows

**U01 a U20 estão NÃO EXECUTADOS.** O servidor e os comandos abaixo são preparação para outro ambiente e outra autorização. Nenhuma chave, assinatura, compilação ou instalação foi produzida nesta execução. Não executar no computador do proprietário.

## Ambiente controlado

1. Preparar Windows x64 descartável com WebView2, usuário comum sintético e instantâneos independentes para NSIS e MSI. Registrar versão do SO, WebView, SID pseudonimizado, integridade do processo e diretório escolhido. Bloquear saída para GitHub, Supabase de Produção e demais serviços externos no ensaio. Disponibilizar dependências travadas e instaladores de pré-requisitos previamente no laboratório. Não reutilizar perfil, sessão, chave ou ficha real.
2. Criar cópias descartáveis dos fontes. A usa o código de `08a41c5` com versão 1.4.9. B e C usam o mesmo código PLAT-03 com versões **exclusivas do ensaio** 1.4.10 e 1.4.11. Registrar revisões e hashes das cópias. Substituir apenas nas cópias a configuração Supabase por projeto local fictício, com conta, mesa e ficha sintéticas já preparadas, para exercitar autenticação e salvamentos. Conferir ausência do projeto real. Não executar migrações em Produção.
3. Fora do repositório, criar diretório protegido e definir `PLAT03_LAB` com caminho absoluto. Gerar com o signer da CLI travada um par descartável, por exemplo `npm run signer:generate -- -w "$env:PLAT03_LAB/lab.key"`. Usar senha interativa, guardar a privada só no ambiente de build e fornecer ao servidor apenas `lab.key.pub`. Disponibilizar `loopback.crt` e `loopback.key` em PEM, emitidos para o IP 127.0.0.1 por CA confiável apenas na máquina descartável. Validar a cadeia pelo cliente. Em caso de recusa, corrigir a cadeia sem desativar TLS, hostname ou assinatura.
4. No diretório da cópia PLAT-03, gerar os três arquivos de sobreposição. O script recusa a chave pública histórica, impõe versões e endpoint de laboratório e evita sobrescrever arquivos. Confirmar produto Oeste PLAT03 Lab, binário OestePLAT03Lab, identificador `com.stefano.plat03lab`, chave de teste e somente `https://127.0.0.1:18493/latest.json` na configuração efetiva de **cada** build. Garantir o mesmo identificador e diretório ao longo da cadeia.

```powershell
node tests/plat03/lab.cjs config 1.4.9
node tests/plat03/lab.cjs config 1.4.10
node tests/plat03/lab.cjs config 1.4.11
```

5. No construtor isolado e autorizado, fornecer `TAURI_SIGNING_PRIVATE_KEY` e sua senha pelo mecanismo de segredos efêmeros. Seguir o [guia de assinatura Tauri](https://v2.tauri.app/plugin/updater/). Em cada cópia correspondente, executar `npm run tauri -- build --config "$env:PLAT03_LAB/<versão>.json" --bundles nsis,msi` substituindo o marcador. Conferir o número real no executável e instalador, e a identidade nos metadados dos dois formatos. Manter originais e hashes. Não usar o pipeline de release pública.
6. Copiar para a pasta do servidor os pacotes NSIS e MSI de B e C e os respectivos arquivos de assinatura, com os nomes `1.4.10.exe`, `1.4.10.exe.sig`, `1.4.10.msi`, `1.4.10.msi.sig` e equivalentes 1.4.11. Renomear cópias sem alterar bytes. Confirmar SHA-256 de cada cópia. O script confere a estrutura e o ID da chave, e a verificação criptográfica permanece com o updater. O manifesto referencia os pacotes assinados e carrega as assinaturas Base64. Não há uma assinatura separada do JSON no protocolo usado.
7. Executar uma instância do servidor por cenário. Exemplo para B atualizar para C, `node tests/plat03/lab.cjs serve 1.4.11 slow`. Registrar o JSON recebido, o SHA-256 impresso, os hashes dos pacotes e horários de GET. As únicas rotas são o manifesto e os dois pacotes no loopback. `none` devolve HTTP 204. `normal` oferece bytes com total. `unknown` omite Content-Length. `slow` limita a vazão. `cut` corta a resposta. `timeout` suspende a transferência além do limite. `invalid` troca um byte em memória mantendo a assinatura original. Reiniciar apenas o servidor de laboratório para trocar o cenário. Nenhum desses tempos é usado pelo indicador do cliente.
8. Instalar B por NSIS no instantâneo de referência. Preparar uma avulsa com inventário e saldo conhecidos, uma vinculada, notas e preferências em ambiente sintético. Registrar hashes dos JSON estáveis e uma projeção sem campos voláteis do estado esperado. Capturar a identidade, caminho, perfil e versão antes de aceitar a oferta. Usar instantâneos restauráveis para os casos destrutivos. Iniciar separadamente A para U19 e B por MSI para U18.

## Matriz e critérios de aceite

| ID | Ação | Evidência exigida |
|---|---|---|
| U01 | Consultar com `none` e repetir com manifesto da própria versão | Sem oferta nem GET de pacote. Consulta manual mostra versão atualizada. Silenciosa discreta |
| U02 | Recusar oferta com botão e, em outra tentativa, Escape | Zero downloads ou processos de instalação. Menu utilizável |
| U03 | B para C, `normal` | Ordem dos estados, bytes finais iguais ao arquivo e 100% sem anúncio de instalação concluída |
| U04 | `slow`, mover e minimizar janela, restaurar, tentar Alt+F4, X, recarga e Escape | PID vivo, interface responsiva, evolução por bytes, sem saída ou instalador antecipado |
| U05 | `unknown` | Quantidade crescente, barra indeterminada, sem total ou percentual inventado. Verificação obrigatória |
| U06 | `cut`, `timeout` e servidor indisponível em consulta manual | Interrupção, prazo ou falha de rede visível. Sem instalador, cliente ainda aberto |
| U07 | `invalid`, guardar hash da cópia alterada e conferir original | Recusa criptográfica inclusive após o último byte. Zero instaladores e sem sucesso antecipado |
| U08 | Repetir cliques de consulta, aceite e tentativa enquanto há requisição | Uma consulta efetiva por tentativa, um GET de pacote e no máximo um instalador. Nenhum evento atrasado altera a tentativa seguinte |
| U09 | Atrasar resposta de gravação no serviço sintético após voltar à Home. Criar também duas gravações sobrepostas | Nenhum instalador enquanto houver escrita. Liberar em ordem inversa para o mesmo destino e exigir nova gravação confirmada. Conferir o conteúdo persistido. Repetir sem resposta por mais de 30 s e exigir bloqueio |
| U10 | Simular quota cheia, falha de arquivo, resposta sem linha, conflito de cena e marcador pendente em instantâneos separados | Bloqueio mesmo com pacote válido. Corrigir e confirmar o mesmo destino antes de tentar. Transporte ambíguo bloqueia a sessão |
| U11 | No Windows de teste, aplicar regra restritiva de execução ao instalador temporário de laboratório para provocar recusa de partida. Verificar retorno real de ShellExecuteW | Janela restaurada, mesmo PID, erro acionável, nenhum segundo instalador. Se o bloqueio ocorrer depois da partida, classificar em U12 |
| U12 | Em instantâneo, provocar falha posterior à partida com destino de teste sem permissão de escrita ou cancelar se a UI permitir. Repetir impedindo apenas a abertura final da versão nova | Registrar código e mensagens do instalador. Sem alegação de sucesso, loop ou downgrade. Após a falha, conferir manualmente a versão e orientação. Falha de reabertura não pode contar em U14 |
| U13 | B por NSIS para C sem intervenção após aceite | Instalação real concluída, versão registrada e executável previstos, mesmo caminho, escopo por usuário e nenhum reboot |
| U14 | Observar U13 sem abrir atalho | Após conclusão das gravações do instalador, nova janela utilizável de C. Registrar criação de processo, árvore de origem ou agente de lançamento, SID, versão nativa, hash e horário. Uma abertura manual reprova a automação |
| U15 | Comparar perfil antes e depois. Abrir avulsa e vinculada sintéticas. Repetir com e sem “Lembre-me” | Mesmos arquivos ou estado semântico justificado, saldo, inventário, recursos, preferências e perfil. Sessão persistida quando autorizada. Nenhuma promoção de sessão temporária |
| U16 | Tentar nova abertura enquanto B baixa e após C abrir. Registrar processos continuamente, incluindo a transição | No máximo uma instância funcional do programa e uma instalação. Distinguir subprocessos WebView, msiexec e o processo transitório que recusa a segunda instância. Ausência de ciclo |
| U17 | Após U06 ou falha de gravação corrigida, mudar para `normal` e aceitar de novo | Nova consulta, novo aceite, bytes reiniciados, nenhum recurso antigo usado. Em erro de partida, exercitar a restauração da janela antes de nova tentativa |
| U18 | B MSI para C MSI, em instantâneo próprio | GET do MSI, versão, UpgradeCode e diretório conservados conforme o upgrade, uma abertura no SID correto, sem elevação do programa nem reinício. Registrar UAC do instalador. Seleção de NSIS invalida a prova MSI |
| U19 | A instalada por NSIS com `serve 1.4.10 normal` | A usa seu diálogo antigo. Verificar B instalada, aberta e dados preservados. A é uma reconstrução isolada da revisão pública, sem equivalência binária declarada com o artefato público |
| U20 | A partir da B recebida em U19, oferecer `serve 1.4.11 normal` e usar o botão da Home | Modal PLAT-03 real, validação, salvamento, saída, instalação e abertura de C na mesma cadeia. Aplicar U13–U16 |

## Registro e decisão

Para cada caso registrar horário UTC, build de origem, alvo, modo, estado observado, PIDs, versão, códigos de saída, contagem de requisições, evidência sanitizada e resultado APROVADO, REPROVADO, INCONCLUSIVO ou NÃO EXECUTADO. Não coletar tokens, argumentos privados, credenciais, conteúdo de fichas ou perfis. Comparar a ordem temporal de transferência, confirmação de gravações, entrega ao instalador, conclusão, criação do novo processo e primeira janela utilizável. Usar logs do instalador e eventos de criação de processo do Windows. Para MSI distinguir o término da ação InstallFinalize do encerramento de todos os processos de serviço.

Uma simulação de callbacks, a disponibilidade do JSON, uma mensagem de “nova versão aberta” ou o retorno de ShellExecuteW isoladamente não comprova U13–U20. Se uma proteção do laboratório impedir observar o resultado, registrar como inconclusivo. Preservar evidência sanitizada e restaurar só o instantâneo descartável. Encerrar o servidor, retirar a confiança da CA dentro do laboratório e descartar segredos temporários ao finalizar. Não promover esses pacotes ao canal público.
