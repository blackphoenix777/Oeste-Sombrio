# BL-COM-03 — conclusão da validação integrada

**06/12/2026 · BL-COM-03 VALIDADO PARCIALMENTE**

A candidata passou pelo fluxo completo de preparação e cancelamento em duas janelas, pela entrega real de eventos e pelo executor consecutivo em base limpa. O impedimento para distribuir a candidata é concreto. No ensaio misto, o cliente histórico 1.4.8 exibiu **“Salvo automaticamente”** após o banco recusar a gravação protegida com HTTP 409. O banco preservou a revisão confirmada. O jogador que usa o cliente antigo pode encerrar a ficha acreditando que salvou sua edição.

| Parecer | Decisão |
|---|---|
| Funcional | **Parcial.** Fluxo nativo, Realtime, sincronização do 6B e executor da candidata aprovados nos cenários abaixo. A coexistência falhou no aviso ao usuário da 1.4.8. |
| Integridade transacional | **Aprovada no escopo ensaiado.** O ataque ordinário desarmado debita uma ação e consome a posição uma única vez. A disputa entre sessões, o replay e os seis rollbacks passaram novamente. |
| Início da COM-18 | **Tecnicamente viável para desenvolvimento isolado**, mediante decisão do proprietário. A execução de um ataque composto ainda requer contrato para os recursos envolvidos e persistência do resultado aleatório. Esta entrega encerra a validação, sem iniciar a COM-18. |
| Publicação | **Bloqueada.** A ativação em mesas com clientes 1.4.8 depende de uma decisão de implantação que trate a falsa confirmação. O arquivo de bloqueio, o script oficial e o workflow continuam vigentes. |

## Laboratório anterior

O inventário da etiqueta `os.qa.bl03=bl03-6100dbd1` encontrou seis contêineres parados, uma rede interna e um volume anônimo de dados. O volume tinha a mesma data de criação do PostgreSQL, era anônimo e aparecia anexado exclusivamente a esse contêiner. O inventário de processos por caminho do ensaio retornou zero. Os seis contêineres, a rede e o volume identificado foram removidos. A segunda consulta confirmou zero recursos e a ausência do volume por seu identificador original. Os relatórios e logs anteriores foram preservados.

## Realtime

Foram isoladas duas falhas. No laboratório reconstruído, o servidor aceitou inscrições, mas o leitor de WAL esgotou as tentativas com a mensagem `library "wal2json" may not be used as an output plugin`. O slot do serviço de mensagens com `pgoutput` estava ativo, o que por si só não comprovava o funcionamento de Postgres Changes. O banco usava replicação lógica, a publicação do jogo incluía `mesa_tokens` e a identidade de réplica era a padrão, suficiente para testar as novas coordenadas de um UPDATE. A fixture também exigiu o papel autenticado das três contas e a preparação do schema e dos papéis internos esperados pelo tenant.

O reparo ficou no PostgreSQL descartável. A lista de plugins conservou `pgoutput` e `test_decoding` e passou a incluir `wal2json` como entrada separada. Após recarregar a configuração e reiniciar o serviço, o mesmo filtro por mesa, schema, tabela e operação entregou **um evento ao Xerife, um ao jogador e zero ao usuário externo**. A coordenada da notificação coincidiu com a devolvida pelo UPDATE confirmado. Depois de retirar a assinatura, uma alteração posterior foi recuperada por leitura autorizada. A causa do bloqueio do leitor foi observada na reprodução desta rodada. Os extratos da rodada anterior, isoladamente, não identificavam essa causa. [Documentação de Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)

No aplicativo, o canal da mesa solicitava também alterações de `public.fichas`, ausente da publicação. O servidor enviou uma mensagem de sistema recusando essa vinculação. A atualização periódica chegava a mover o token na tela enquanto a verificação específica do sinal expirava. A correção em `OS.subscribeMesaRealtimeChannel` retirou a vinculação inválida. O canal continuou recebendo `mesa_mapa_sinais` e o jogador passou a aplicar a projeção autorizada do mapa após o sinal. Na nova execução, a sonda observou a chamada originada pelo sinal, a coordenada no DOM e a invalidação da preparação. O catálogo do jogo continuou com as mesmas nove tabelas publicadas.

## Duas janelas Tauri/WebView2

O build de desenvolvimento foi compilado offline. As janelas usaram perfis distintos e serviços de autenticação, Data API e Realtime do laboratório. O atualizador ficou desativado. A fixture anterior, sem perícia ou inventário, satisfazia o critério de ficha em branco. Foi reutilizada uma ficha sintética com perícia, vínculo ao jogador, token, mapa e combate. A sonda passou a aguardar a sessão do aplicativo e a reutilizar uma conexão de transporte local. Esses ajustes permitiram concluir a abertura da mesa. A contribuição isolada de cada um para o timeout histórico permanece indeterminada.

| Sessão | Evidência aprovada |
|---|---|
| Xerife | Autenticação, mesa, mapa e Turn Tracker. Seleção de entidade autorizada, movimento com HTTP 200 e manutenção da coordenada após entrega controlada de payload com timestamp anterior. |
| Jogador | Autenticação, mesma mesa, ficha própria visível, mapa e Turn Tracker. Atacante próprio e alvo visível distintos, modalidade desarmada, prévia válida e bônus do 6B positivo. A comparação da ficha persistida, revisão e orçamento confirmou que cancelar preservou os recursos. |
| Duas sessões | Uma segunda prévia foi invalidada pelo movimento do alvo. O jogador recebeu o sinal, exibiu a coordenada confirmada e restabeleceu o canal com a posição correta. |

A primeira tentativa de movimento foi recusada sem diagnóstico conclusivo. A repetição instrumentada confirmou autorização e HTTP 200. A asserção de prévia válida também recusou corretamente um alvo deixado fora de alcance por um teste anterior. O ensaio final começou em posições adjacentes. [Extratos da execução](evidencias-validacao/conclusao-03.txt)

## Ficha, coexistência e correções na candidata

O teste misto abriu o código histórico de `6682356` e a candidata em janelas isoladas sobre a mesma ficha sintética. Primeiro, uma edição legítima no cliente histórico persistiu. Após uma alteração concorrente do 6B, duas tentativas obsoletas devolveram HTTP 409. A função histórica de salvamento informou falha ao chamador, mas o indicador da interface anunciou sucesso. Uma releitura explícita seguida de edição legítima voltou a persistir com HTTP 204. O executável público original não foi aberto. A prova de coexistência cobre o código histórico servido no shell de teste.

A mesma experiência revelou que a candidata conservava o 6B antigo após outra sessão confirmar a nova revisão. A atualização periódica relia mapa e combate sem reler o 6B do titular. A falha foi reproduzida por timeout antes da correção.

| Arquivo e função | Correção e prova |
|---|---|
| `dist/js/individual6B.js` · `refreshIndividual6BProtocol` | Na atualização da mesa, a candidata relê o 6B pela RPC do titular quando o protocolo está ativo. Confere o contexto, a requisição, a ficha, as operações em curso e a revisão antes de aplicar os dados. O teste misto observou a revisão confirmada na ficha aberta. |
| `dist/js/mesaScreen.js` · `refreshMesaStageAndTokens`, `subscribeMesaRealtimeChannel`, `onSheetSavedHook` | Integra a releitura ao ciclo existente, conserva o canal com as tabelas publicadas e devolve ao chamador o resultado do salvamento da ficha do jogador. As sondas de mapa e ficha passaram em WebView2. |
| `dist/js/storage.js` · `saveToStorage` | O indicador da ficha conectada aguarda a resposta do salvamento atual. Na colisão de edição real, a candidata exibiu **“Salvamento na mesa não confirmado”** e o valor previamente gravado no servidor foi preservado. |

A rodada não modificou as regras de esforço, fadiga, dano ou ataque, nem as propostas SQL do jogo. O comportamento da interface histórica segue sendo uma pendência de distribuição.

## Executor consecutivo e comparação histórica

O procedimento oficial rodou sem intervenção entre suas sete suítes. Houve uma execução em base limpa antes das correções e outra, também concluída com código zero, em PostgreSQL 17.12 independente após as correções. Cada base recebeu as 28 migrações históricas e as duas propostas locais. A COM-05/06 concluiu suas 28 verificações. A suíte transacional confirmou consumo concorrente, idempotência, conflito de revisão, fadiga contra consumo, dano contra renovação e reversão de ficha, ação e recibo nos seis pontos de falha. As sete suítes pertencem ao conjunto de 29 já aprovado individualmente. As duas passagens são reexecuções. [Executor integrado](../../tests/validar-bl-com03.cjs) · [Validação anterior](02-validacao-integrada.md)

| Suíte histórica | Resultado da investigação sobre a base 1.4.8 |
|---|---|
| COM-05/06 | Rodada nula. O transporte simulado esperava `gerenciar_combate`; o cliente histórico chamava `gerenciar_combate_cliente`. Aceitar o nome real na fixture fez as 28 verificações passarem. |
| COM-07/08 | A asserção B0 falhava com o estado produzido pelo mesmo transporte desatualizado. Apenas o ajuste de nome na fixture foi suficiente para as 23 verificações passarem. |
| COM-09/12 | Rodada nula pelo mesmo desencontro de contrato. As 31 verificações passaram com o ajuste na fixture. |
| Turn Tracker | A chamada esperada com participantes não foi registrada pelo transporte simulado. Ao aceitar a RPC do cliente histórico, as 28 verificações passaram. |
| Xerife 6B UI | O registro anterior continha uma captura e resultado vazio. A repetição sem alterar a fixture passou nas 39 verificações. A causa da ocorrência anterior é indeterminada. |

As quatro primeiras falhas são incompatibilidades comprovadas do teste com o contrato histórico. A comparação de controle manteve o código do produto em 1.4.8 e preservou as asserções. [Resultados históricos originais](evidencias-validacao/comparacao-148.txt) · [Resultados desta rodada](evidencias-validacao/conclusao-03.txt)

## Segurança e ciclo de vida

No catálogo sintético, as seis RPCs inspecionadas pertenciam a `postgres` e tinham `search_path` vazio. Cinco eram `SECURITY DEFINER`; a entrada de fadiga da instância era `SECURITY INVOKER`. A primeira versão da sonda exigia definer de todas as funções e foi corrigida para refletir o contrato. As seis permitiam execução autenticada e recusavam execução anônima. O catálogo confirmou RLS nas tabelas privadas de adesão e recibos e ausência de SELECT efetivo para os dois papéis de cliente. As políticas de fichas, tokens, status e sinais, os vínculos entre papéis e os privilégios efetivos foram registrados. Os clientes do ensaio e o papel do PostgREST não possuíam superusuário ou bypass de RLS. [Catálogo e políticas](evidencias-validacao/conclusao-03.txt)

A sonda transacional exerceu o protocolo inativo e ativo, o conflito de escrita protegida, a conservação de um campo legítimo e a recusa de leitura do recibo por outro membro da mesma mesa. A substituição direta do titular foi recusada pelo contrato histórico M5 mesmo fora de combate. Não foi encontrado um fluxo autorizado para transferir a mesma identidade de ficha. A privacidade de um sucessor após uma transferência legítima permanece sem prova. A exclusão legítima pelo titular eliminou os recibos em cascata. Após desativar a adesão de uma mesa que já tinha escritas, a proteção continuou recusando a reposição obsoleta das posições. A retirada da adesão exige reconciliação para devolver a edição protegida ao cliente antigo.

## Limitações e encerramento

A atomicidade comprovada cobre o ataque ordinário desarmado. Permanecem fora dessa prova munição, mira ativa, reservas anteriores, reações e oportunidades. A persistência de um único resultado aleatório recuperável pertence à futura resolução. O público continua na 1.4.8. A execução não acessou Produção nem Homologação e não alterou as 28 migrações oficiais, a release ou o atualizador.

O inventário final retornou **zero contêineres, zero redes e zero volumes** para cada uma das três etiquetas: laboratório anterior `bl03-6100dbd1`, ensaio de serviços `bl03-086e5af7` e segunda base limpa `bl03-1c284df8`. O inventário externo à remoção desta rodada conservou os mesmos dois contêineres, quatro redes e 45 volumes. A consulta por caminhos dos ensaios e capturas encontrou zero processos nativos associados. Foram removidos 18 perfis WebView2 descartáveis. As cópias de trabalho do ensaio, os logs e as sondas de reprodução foram conservados para investigação da coexistência.

A parada normal do **Docker Desktop** foi solicitada depois de confirmar zero contêineres em execução. O status administrativo passou a `stopping`, mas o comando terminou com código 1 e `context deadline exceeded`, indicando processos do Docker Desktop e WSL ainda ativos. O encerramento dos recursos etiquetados está confirmado pelo inventário. A parada completa do aplicativo Docker Desktop permanece pendente. Os processos compartilhados foram preservados.

A instalação pública registrada no Windows identifica a versão **1.4.8**. Seu executável e a carga preservada do instalador oficial produziram o mesmo SHA-256, `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`. A verificação foi feita por leitura dos arquivos.

[Extratos e contagens](evidencias-validacao/conclusao-03.txt) · [Scripts das sondas locais](evidencias-validacao/sondas-conclusao-03.zip) · [Relatório da publicação 1.4.8](../publicacao-com13-com14/13-7-publicacao-oficial-148.md)

