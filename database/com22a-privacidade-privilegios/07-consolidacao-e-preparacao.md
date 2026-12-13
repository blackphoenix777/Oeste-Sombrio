# 07 · Consolidação local da PLAT-03 e COM-22A

13/12/2026 · branch `integration/plat03-com22a` · ambiente Windows do proprietário. Horários dos registros técnicos em UTC.

## Origem e custódia

| Referência | Commit | Árvore |
|---|---|---|
| Base comum | `4d06e0281d3aacbbbd592df13e23c294f922583b` | `c89df07515e91c7ec6e9fd26a0bbc221a5e54852` |
| feature/plat03-updater-progress-relaunch | `4ed46273daea89226bbba7e16e501847ef2f4d07` | `4a3c9a67eb929d6978399e9e170d418c601558e0` |
| feature/com22a-privacy-least-privilege | `9123a1c9f96afe7b9cfd30500799d3dc0526c550` | `82e4d80d6d1c3be9842675c2d5d718b396b07dec` |
| Integração ensaiada | `de4dd0a22c52477e0b24a428a81283d3e4274305` | `c2fe73fb0b4325f94f94e94efc9b166e0ac19bd2` |

A tag local v1.4.9 aponta para `08a41c59e8e204c970d435bc16b8a535fe9ef7d0`. Cada commit de origem inclui somente o manifesto e os arquivos relacionados. A terceira worktree partiu da base comum, avançou até PLAT-03 e incorporou COM-22A por merge local. A gravação posterior deste relatório fica fora da árvore ensaiada. O checkout de trabalho anterior e a edição alheia em Cargo.toml ficaram intactos.

| Manifesto original | Tamanhos e SHA-256 na worktree de origem | SHA-256 do TSV |
|---|---|---|
| database/plat03-atualizador/manifesto-sha256.tsv | 29/29 | `8aeffe9529d325f6f60efde58ced5341e3e486f1777136203ded20a609d3ed3c` |
| database/com22a-privacidade-privilegios/manifesto-sha256.tsv | 12/12 | `17702a2000456c76ff56a01e2bf96b971b527201150190ff1276e8ee57dc35d9` |

Os TSV descrevem as revisões originais. O Git local converte fins de linha. Para os documentos na terceira worktree, conferi a igualdade textual e recuperei os bytes originais antes de separar a proposta. Os arquivos SQL preparados usam LF. As linhas vazias finais sinalizadas por `git diff --check` em A e F são os separadores originais entre seções.

## Integração de código

Comparação em três vias com a base comum. Sete regiões em conflito. A pasta `dist/js/` concentra as seguintes escolhas.

- `homeScreen.js`, três regiões em `createNewCharacter`. Uma única criação pendente, confirmação do arquivo local, observação da promessa de vínculo, verificação de visita, identidade, titularidade, mesa e linha devolvida. A atualização de ficha em branco confere o updated_at original.
- `mesaScreen.js`, duas regiões em `invalidateMesaAuthority` e `onSheetSavedHook`. Cancelamento do debounce e descarte da criação da visita antiga. A gravação pela Home exige titular, vínculo nulo e retorno do ID esperado. Na mesa, `finishPlayerVisit` protege saída e troca. `saveActivePlayerMesaSheet` serializa gravações da visita. Uma recusa interrompe a sequência. `savePlayerInVisit` relê o estado permitido, compara os campos e usa a versão lida na escrita. Ausência de linha, 55P03 e PT409 mantêm o rascunho. O botão Salvar permite nova tentativa com releitura. Resultado desconhecido impede repetição na visita. O indicador de conexão depende da inscrição, da extensão postgres_changes e da releitura autorizada.
- `storage.js`, duas regiões em `saveToStorage` e `scheduleSave`. Preservados bloqueio durante renderização, chave de destino, confirmação assíncrona, proteção de visita e ficha e descarte de respostas atrasadas. O debounce suspende novas tentativas após falha.
- `mesaDeliveries.js` confere a visita antes do reconhecimento e suspende novas mutações enquanto há falha de salvamento. `updateSafety.js` distingue uma recusa explícita do PostgREST de uma falha de transporte também em HTTP 5xx. A confirmação da gravação continua dependendo da operação de negócio.
- `inventoryUI.js` é comum aos dois trabalhos. Mantida a base confirmada separada do inventário de exibição. `individual6B.js` traz da COM-22A a releitura do titular e a conciliação por recibo. `authSession.js`, `characterManager.js`, `main.js`, `mesaNotes.js` e `supabaseClient.js` conservam a PLAT-03. Sem inscrição direta do cliente em fichas.
- `updater.js`, `updateDialog.js`, `updatePlugin.js`, `dist/style.css`, permissões, Rust e configuração do Tauri preservados. Não há alteração na transferência, assinatura, instalação, exclusividade do perfil, recibo de atualização ou reabertura. `tests/plat03/persistence.cjs` e `tests/plat03/safety.cjs` ampliam os casos de conflito, entrega e barreira.

## Unidades independentes e diagnóstico

Arquivos em [implantacao](implantacao/), todos fora de `supabase/migrations`. Não há sequência de implantação automática. A versão instalada da CLI Supabase era 3.4.0. Consultei `migration --help`, `migration new --help` e `migration list --help`. Em diretório descartável sem vínculo executei `init` e três `migration new`. A CLI reconheceu os três prefixos como locais em `migration list` contra PostgreSQL em 127.0.0.1:18715. A opção `--db-url` usada nessa versão gerou aviso de descontinuação para a v4. O alvo foi exclusivamente o laboratório. A coluna remota dessa comparação veio de uma tabela sintética de 35 versões. Nenhuma informação foi lida nos servidores oficiais.

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| [A](implantacao/20261213155349_com22a_a.sql) | 8999 | `2b8b1d335aa4b295b33fd6e8f6f26c002f337963653412b9285e3b85ede7b9e7` |
| [F](implantacao/20261213155355_com22a_f.sql) | 4174 | `304da8270a08bd41db124e3501242deaf093b8485aebf90f0fb57262c25aa5a1` |
| [B](implantacao/20261213155405_com22a_b.sql) | 2840 | `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560` |
| [D](implantacao/D.sql) | 4794 | `774a76a5678023e7ddca31b45d7e37f727e2a44dfefaa20f8fab9a7859175d1a` |

O SHA-256 de [02](02-proposta-migracao.sql) antes da separação e do prefixo original de D concatenado com A, F, B após a separação é `bdd33ee5d266fbefd95a16401e37c6edc102f37348e2e46862c195c8997f7d5a`. Os limites são os comentários `-- A.`, `-- F.` e `-- B.` no início de linha. Cada unidade preserva transação, verificações, timeouts e exigência do marcador de sessão `com22a.fase`. Nenhuma define sua própria autorização. O D independente amplia somente a leitura. Não deve ser usado no lugar do prefixo original para reconstruir o hash.

### Conferência futura de D

1. Com nova autorização, conferir identidade do destino, privilégios de leitura de catálogo e versão 17. Usar conexão exclusiva sem pool transacional, parada no primeiro erro e [D.sql](implantacao/D.sql) em transação somente leitura. Desconectar em caso de falha. Guardar a saída de catálogo em local protegido. Não anexar registros de usuário, segredos ou definições privadas ao relatório público.
2. Conferir as 35 versões, inclusive o mapeamento abaixo, com a conciliação 08 da preparação 1.4.9. Se houver divergência, parar. Não renomear arquivos oficiais, reaplicar histórico ou efetuar reparo. As execuções locais por fase usaram conexão nova, marcador de laboratório específico e SQL com parada em erro. Sem registro artificial de A/F/B como aplicadas no histórico oficial. Uma implantação futura deve definir antes o procedimento autorizado de registro da nova versão no histórico.
3. Comparar RLS, políticas, herança e SET ROLE, ACL efetiva inclusive colunas e defaults, donos, CREATE no public, objetos privados, dependências, triggers, eventos, hashes e sobrecargas, flags, filtros e colunas publicadas com 01, 02 e 06. Investigar objetos novos ou inesperados. Comparar D imediatamente antes e depois de cada fase.
4. Inventariar consumidores fora do catálogo com responsáveis, código dos clientes suportados, integrações, tarefas e métricas autorizadas. Verificar o cadastro via `handle_new_user`, DDL via `rls_auto_enable`, políticas e RPCs com `is_mestre_da_mesa`, nova sessão do Xerife e convites. O convite atual `entrar_na_mesa_por_codigo` difere do legado `entrar_mesa_por_codigo`. Sem confirmação de ausência de dependentes legítimos do legado, manter F inteira suspensa. Ausência de dependências em pg_depend é insuficiente.

| Posição | Local congelado | Histórico conciliado |
|---:|---|---|
|20|20261119120000|20261119145851|
|21|20261119170000|20261204235812|
|22|20261119200000|20261204235823|
|23|20261119203000|20261204235828|
|24|20261119210000|20261204235832|
|25|20261124200000|20261204235838|
|26|20261125120000|20261205000052|
|27|20261127120000|20261205000057|
|28|20261127180000|20261205000102|

## Ambiente, validação nativa e limites da prova

Core i5-7400, quatro processadores lógicos, amostra inicial de CPU 87%. RAM visível 8.273.864 KiB e livre 2.171.848 KiB. Memória virtual livre 7.760.960 KiB. Paginação 888 de 7.936 MiB. Espaço inicial aproximado de 10,5 GB em C e 68 GB em F. Para limitar consumo usei dois jobs de compilação e serviços com limites de memória. Com o Docker ativo observei RAM livre inclusive abaixo de 400 MiB. Nenhum programa particular foi encerrado.

Dois processos Tauri com WebView2, Cargo em release offline com lockfile e otimização zero. Produto, executável, chave descartável, endpoints de loopback e perfis próprios `com.stefano.int871ad2t` e `com.stefano.int871ad2x`. O valor mostrado no laboratório foi 1.4.10. Os binários foram executados diretamente e não são equivalentes binários de instaladores públicos. A configuração oficial ficou fora das cópias de ensaio. O controlador do ensaio forneceu entradas sintéticas, iniciou ações do cliente, reteve respostas e leu o DOM. Na criação substituiu prompt e seleção inicial de perícias por entradas determinadas. Login por Auth do SDK no WebView. Formulário, lista, visualizador e persistência são os módulos reais. A evidência é de instrumentação da interface, sem inspeção visual manual.

PostgreSQL 17.12 em tmpfs, Auth 2.199.0, PostgREST 14.18, Realtime 2.177.1 e cliente auxiliar com o SDK do projeto. Rede Docker interna, sem publicar portas dos contêineres. Ponte temporária apenas em loopback. Catálogo estrutural local pré-1.4.9 lido em memória após validar a cópia protegida, complementado pelo SQL estrutural das sete alterações locais em base vazia. Nenhuma linha real carregada. Nove contas sintéticas. Duas mesas usadas pelos clientes. A contagem da publicação inclui uma relação de controle adicional criada apenas na base descartável.

| Papel | Primeira rodada com A, F e B · SHA-256 | Reteste após ajuste · SHA-256 |
|---|---|---|
| Titular T | `c539863d45541ab8ba123d2aa2d07923105231a34a75b942e36f936236718c1e` | `7890326941b72f23bb9d3033905ea67ac83d361d75fe53c23a34da044b655fdc` |
| Xerife X | `663415978e8bf1e7979c4ea51aea02fde2a32313b77c7b7eb045ff7c1df93400` | `6ae485c01ab50e5a302acf96f8448839c0dd0ce7a914f3b84a177233af633197` |

Na primeira rodada, os processos 5688 e 7384 responderam com janelas OesteIntegrationT e OesteIntegrationX. Após a pausa, conferi os backups novamente e renovei os contextos sintéticos. [Amostras do cliente](evidencias-integracao-871ad2.json) em UTC, somente dados artificiais. SHA-256 `ce2ec9e96315af6b92d2d20aeec5335edeb0b55ccbbab1cb0c31f54151930e77`. Foram preservadas 108 amostras. A coluna action indica o comando do ensaio. O campo `visible` mede o campo do nome, `active` mede a tela da mesa e `status` registra o atributo do indicador, inclusive quando oculto. Os valores de saldo e nomes pertencem exclusivamente às fichas de teste.

### Ajustes e reteste

O primeiro merge foi `dd74e9d89fd845d2e73973942f845925f574e8d5`, árvore `c212097ba0033835bf877746e05d5b7694900b69`. Um espelho local com horário posterior, mesmo vazio e igual à cena remota, provocou `flushMesaSceneRemoteSave` antes de existir mapa ativo. A função recusou a gravação. Na volta ao menu do Xerife, `atRest` era verdadeiro, mas `confirmSaves` retornava `Unconfirmed save`. Reproduzido inclusive sem abrir o visualizador. O ajuste em `openMesa` e `restoreMesaSceneState` aguarda o mapa, compara os conteúdos e evita iniciar uma gravação só para mudar de mesa. Preserva a espera por escritas efetivas, conflitos e debounce. `invalidateMesaAuthority` e `leaveMesaScreen` agora também limpam o indicador oculto. Acrescentado caso de espelho idêntico ao teste de persistência. A revisão final foi retestada no estágio A+F+B. A fase A isolada foi exercitada antes desta correção. Não houve reversão de fase para repetir casos sem mudança no contrato de banco.

## Matriz de regressão focalizada

| ID | Resultado | Evidência |
|---|---|---|
| I01 | APROVADO | 29 + 12 arquivos de origem. Dois pais no merge. A árvore das 35 migrações é `bdaf95c75f17b8bf6a4eac8f4ad5d155afd4b5d6` na base e na revisão ensaiada. |
| I02 | APROVADO | Às 16:02:37 UTC o retorno de criação foi retido. Promessa de vínculo pendente e nenhum ID antecipado. Depois da liberação, ID, arquivo nativo e releitura remota confirmados. |
| I03 | APROVADO | Evento input, debounce registrado, confirmação e leitura de EditA às 16:02:55. Xerife atualizado às 16:02:58. Edição também após F e B. |
| I04 | APROVADO | Troca para a segunda mesa, formulário SalaDois com um item e retorno à primeira com dois itens. Repetida após B e no reteste. |
| I05 | APROVADO | Resposta real da mesa 1 retida até abrir a mesa 2 e descartada. A revogação de membro limpou mesa, ficha, formulário e inventário após a releitura. Não é instantânea. |
| I06 | APROVADO | Entrega feita pelo Xerife. Após dois processamentos, de um para dois itens, um recibo, saldo 42. Nova entrada e releitura sem duplicação. Conflito de inventário também no teste automatizado. |
| I07 | APROVADO | Bloqueio concorrente da linha de sinal em outra conexão PostgreSQL produziu 55P03/HTTP 500. Gatilho sintético transitório em fichas produziu PT409/HTTP 409. Em ambos, saída recusada, rascunho visível, servidor inalterado, dois itens e saldo 42. Nova tentativa explícita confirmada após liberação. |
| I08 | APROVADO após correção | `tests/plat03/safety.cjs` e `persistence.cjs` passaram. Cobrem criação em curso, recibo, cache, conclusão invertida, retorno sem linha, falhas, escritas desconhecidas e consulta estável. No WebView a perda da resposta bloqueou a instalação mesmo após voltar ao menu. O reteste limpo do Xerife liberou a barreira às 18:36:05. |
| I09 | APROVADO | Só A. EditA e alteração concorrente ParallelA refletidas no nome do titular, cartão da lista e visualizador somente leitura do Xerife. Entrega e conflitos no mesmo ambiente. |
| I10 | APROVADO | A+F+B. PhaseB e ParallelB refletidos em todos os destinos às 18:31:14–20 UTC, inclusive nos canais já abertos. Reentrada com dados persistidos. |
| I11 | APROVADO | INSERT, UPDATE e DELETE de controle confirmados. Zero eventos de fichas após B. Transporte e sinais ativos, conforme detalhado abaixo. |
| I12 | APROVADO após correção | Remoção do canal nos dois clientes. Estado reconectando, outro canal e nova leitura. Teste de indisponibilidade da extensão com inscrição auxiliar inválida produziu `error` com indicador `reconnecting`, seguido de `live` em canal recuperado. |
| I13 | APROVADO | Lembre-me falso em T e verdadeiro em X, arquivo local, inventário, saldo e preferências sintéticas. Conferência protegida da instalação original descrita abaixo. |
| I14 | NÃO EXECUTADO nesta rodada | Reutilizados 04 e 05 da PLAT-03, incluindo U12, U14, U16 e U20. Sem mudança no ciclo de instalação NSIS e reabertura. A fronteira alterada foi exercitada em I08. U18 MSI segue adiado. Nenhuma nova prova binária ou do atualizador da 1.4.9. |
| I15 | APROVADO | Recomposição exata da proposta. CLI e execução individual de A, F e B no PG17. D executado somente em laboratório antes e após cada etapa. |

### Evidência complementar

- D retornou 628 linhas antes das fixtures, 647 após A, 647 após F e 644 após B, no formato de saída do psql. F conferiu os seis hashes integrais originais. O SHA-256 agregado de OIDs, proprietários e corpos das seis funções permaneceu `322d04d9ef90543a2664376a76ea8f0f526d12b73bbd78db99a5993f81eb0486` nas duas leituras desse laboratório. As ACLs e search paths previstos mudaram. PhaseF foi salvo pelo titular e exibido pelo Xerife. A verificação de consumidores externos continua condicionante.
- Com A e F, 11 relações publicadas incluindo o controle. Antes de B, o controle de ficha mostrou INSERT e UPDATE ao Xerife, e DELETE com ID inclusive a observadores autenticados sem acesso de leitura. Depois de B, 10 relações, nenhuma fichas. Nas inscrições anteriores e nas novas, os seis papéis T, X, J, E, Y e anônimo receberam o INSERT de transporte por canal próprio e esquema amplo. Sinais com mesa e revisão chegaram a T, X e J. Não apareceu evento de fichas em nenhum coletor, inclusive após as alterações nativas seguintes. Nos novos canais exclusivos de fichas o socket estava conectado e SUBSCRIBED, porém a extensão sem confirmação. Antes do corte o canal anônimo filtrado também não confirmou a extensão. A prova não depende desses canais isolados.
- Às 18:32:02 uma única requisição PATCH foi aceita pelo servidor. O ensaio descartou a resposta antes de entregá-la ao SDK. O formulário manteve DraftAfterLoss enquanto o servidor e o Xerife mostravam LostResponse. A saída normal foi recusada. A barreira devolveu `Unknown transport` dentro e fora da mesa. Não houve repetição automática. A revogação de autoridade tem prioridade sobre a exibição do rascunho. A aplicação não promete recuperação automática de texto ainda não persistido.
- Em A+F uma remoção de participação por 2,5 segundos não limpou a tela antes de restaurar a participação. Com a revogação mantida, aos 34 segundos a tela já estava limpa. O canal pode perder acesso ao próprio sinal de revogação. Existe uma releitura de guarda a cada 30 s, sujeita a rede e agendamento. Não há garantia de prazo máximo. A perda de acesso ao cliente não foi tratada como revogação global de Auth.

- No reteste final, processos X 3480 e T 17688. Houve contenção de arquivo na cópia do segundo executável de teste, resolvida conferindo o identificador e repetindo somente a cópia local do produto compilado. Hash da cópia igual ao da saída do Cargo. A edição Reteste chegou ao visualizador às 18:37:28. A troca com resposta atrasada preservou as duas fichas. A extensão recusada às 18:37:35 deixou o indicador em reconexão até a recuperação. Às 18:38:32–33, após nova revogação do titular e saída do Xerife, os dois perfis estavam fora da mesa em `idle` e `confirmSaves` retornou sem erro. Na saída voluntária do Xerife, o último formulário permaneceu no DOM oculto. Não foi testada eliminação forense de conteúdo do WebView.

## Proteção e encerramento

Executável oficial `DarkWest.exe` versão 1.4.9 no diretório por usuário registrado, identidade `com.stefano.darkwest`. SHA-256 `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. Sem processo do aplicativo oficial ou WebView desse perfil nas verificações. Nenhum salvamento em execução observado. Não abri o cliente para inspecionar rascunhos privados.

As duas cópias `cliente-149-plat03-fba70c`, em `%LOCALAPPDATA%\OesteSombrio\backups` e `F:\`, passaram antes dos ensaios, na retomada e ao final. Em cada uma, ACL protegida, 644 blocos com tamanho, hash e leitura DPAPI no mesmo usuário, 729 entradas cotejadas com instalação, Local e Roaming, tipos e valores de registro verificados. Zero divergência. Manifesto SHA-256 `f1d402303a8e6bf95ddaea070f8e30efee0eafa47621220406d3077e384291ae` e índice decifrado `4d44846e011052a0a5210d2b261a777b06e9ce9ac39eb85fa82908f50d96be1a`. Sem renovação necessária, substituição ou restauração. As cópias anteriores foram preservadas.

Sessões sintéticas encerradas e banco em memória descartado. Clientes fechados normalmente, ponte local encerrada, cinco contêineres e rede removidos após conferir etiquetas e associação. Perfis exclusivos, compilação, cópia da CLI e par de chaves descartáveis removidos por caminhos verificados. Sem instalação de certificado, instalador ou alteração de proteção do sistema. Somente registros sanitizados foram preservados na integração.

## Estratégia futura e limites

1. Solicitar autorização exclusiva para D em Produção. Confrontar a leitura com os contratos e o histórico antes de qualquer decisão de escrita.
2. Submeter A a autorização própria. Validar privilégios, vínculos, emissão de uma revisão por mesa e transação, contenção NOWAIT, sinais e preservação da publicação original. A não encerra a DEC-09.
3. Submeter F separadamente após inventário de consumidores, inclusive legado, corpos, hashes, proprietários, dependências e confiança no public. Revalidar cadastro, DDL, políticas, sessão e convites.
4. Validar os clientes existentes com o canal legado presente. Reutilizar a matriz S19 de 06 e investigar quaisquer desvios.
5. Só com autorização futura, preparar e publicar o cliente integrado. 1.4.10 é uma sugestão. A numeração do laboratório não reserva versão. O cliente 1.4.9 ainda usa o atualizador antigo na primeira transição.
6. Medir adoção efetiva com dados autorizados. A publicação não comprova adoção. Nenhuma janela automática de 14 dias foi iniciada.
7. Obter decisão explícita do proprietário sobre suporte às versões antigas. S19 permanece reprovado para coexistência irrestrita. Nenhum bloqueio remoto foi introduzido.
8. Exigir nova autorização específica de B. **NO-GO para corte imediato.**
9. Só depois, retirar exclusivamente `public.fichas` da publicação, comparar as demais relações, colunas e flags e repetir os controles positivos com canais existentes e novos.
10. Reavaliar a DEC-09 no destino. Permanece vigente e limitada à exposição histórica de UUID e metadados no DELETE de `public.fichas`. DEC-08 preservada. Tratar em decisões separadas o DELETE de `itens_entregues_pendentes`, os identificadores de mesas excluídas e os dos sinais excluídos.

Nenhum acesso aos bancos remotos, push, tag, merge na main ou publicação. Canal público e instalação oficial intactos. Nenhuma implantação está autorizada por este relatório.

## Decisão

**PLAT-03 + COM-22A — CONSOLIDADAS E APTAS À PREPARAÇÃO DE IMPLANTAÇÃO**

14 aprovações e um caso condicional dispensado nesta rodada. **GO para solicitar o diagnóstico D somente leitura em Produção.** A execução de D exige nova autorização. A e F dependem das condições acima. B e publicação continuam sem autorização.
