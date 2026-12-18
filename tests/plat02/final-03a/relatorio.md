# PLAT-02 · FINAL-03A

Ensaio local de compatibilidade estrutural. Não autoriza piloto nem implantação.

| Revisão | SHA |
| --- | --- |
| Base | 42f5c8730dd568da5c71fc890def0c6b820783fc |
| Produto e contrato | 9f62ca3782e573a89dfc478353f9930998225443 |
| Testes e revisão fixada | c1309c46b6b2de9a60c52cb629e750b8af41894d |
| Referência HIST-02 | 9a2b600a688b8b5c767605546a31b344ccc904b4 |
| Referência DEP-02 | ec11e15e00d4ece4f172ffb0f7365145a20d1a38 |

Na branch feature/plat02-stash-backend havia 13 arquivos alterados, dois novos e o teste ignorado, sem alterações no índice. Os 16 conteúdos foram conferidos e preservados, com LF no Git e sete CRLF na worktree. O executor FINAL-02 passou 34/34 com API simulada, incluindo regime ausente, contraditório e atrasado. Sintaxe e diff conferidos.

## Reprodução em outra rodada autorizada

Na raiz da worktree, Windows com Node 24, módulo pg 8.16.3 disponível ao Node do host e pwsh 7 no PATH. Sem instalar dependências. Os dois primeiros comandos são offline. O terceiro requer Docker Desktop Linux já estável com as duas imagens locais verificadas e todos os contêineres anteriores parados. A opção `--sql-only` encerra após o recorte SQL.

```powershell
node tests/plat02/final-03a/base.cjs
node tests/plat02/final-03a/http.cjs
node tests/plat02/final-03a/lab.cjs
```

O teste isolado de http.cjs injeta transporte simulado no cliente distribuído. Confirmou PATCH, UUID, microssegundos e lista vazia no envio. O teste integrado usa o mesmo cliente em VM, com a rota local traduzida para a raiz do PostgREST. WebSocket proibido. A origem simulada de Windows é http://tauri.localhost. Não há WebView.

O executor usa apenas o pipe do Docker Desktop Linux. Exige que Image ID, digest no RepoDigests e Descriptor.digest coincidam com os valores históricos nesta cache. Cria por ID sem operação de pull. A rede é interna. Portas efêmeras no host são ligadas somente a 127.0.0.1 e encaminhadas via exec no PostgreSQL para os IPs verificados. Não há terceiro contêiner. A chave de assinatura e as senhas são efêmeras. Os limites de 640 e 120 MiB são configurações. O inventário cobre IDs e estados, portas publicadas, redes, volumes e imagens. Os arquivos não guardam logs de serviços nem segredos.

A pré-história usa a estrutura de baseline, as cinco definições recuperadas por hash e as ACLs de HIST-02, incluindo ensure_rls. Storage é apenas estrutural. A imagem forneceu auth.users, auth.uid e a publicação. A montagem passa por 39 originais e A, A2, B, B2, C e RET-01, verificando comprimentos, hashes e reversibilidade das remoções de begin e commit no mapa 14. Aplicação SQL direta com pg, uma transação por posição 36–45. Sem CLI, repair ou histórico fabricado.

## Ocorrências

- A primeira janela de partida caiu a 627 MiB. A seguinte sustentou pelo menos 2531 MiB. Duas sondagens do Engine expiraram durante a partida antes da estabilização.
- A primeira criação pediu binding em loopback, mas o bridge interno não efetivou a publicação. A mesma asserção interrompeu a limpeza e o Engine recusou remover a rede ocupada com HTTP 403. Uma inspeção independente confirmou execução, ID, imagem, rede e rótulos. O PostgreSQL foi parado normalmente e removido, depois a rede. Inventário idêntico. O novo executor dispensa publicação no Docker.
- O segundo clone chegou ao fim do mapa e à fotografia 45. A prova de controle parou na asserção de papel, UID e ausência de bypass em cases.cjs, antes do UPDATE. A adaptação posterior de base.cjs confere o corpo de auth.uid e aplica o contrato histórico de tests/com13-pg17-validation.cjs somente se encontrar a variante de claim individual. A correção inicial continha uma interpolação indevida no delimitador SQL, detectada por node --check e corrigida antes da execução.
- Uma chamada ficou bloqueada pela revisão automática sem créditos. Depois houve um timeout de pré-teste sem criação, seguido por inventário íntegro. Duas janelas ficaram abaixo dos 1536 MiB. Todas as medições e estados estão em evidencia.json. Os números de linha em falhas antigas correspondem à versão usada na tentativa.

## Provas reais em final03a-0966c050d4fe4fef

A admissão sustentou 2528 MiB ou mais. PostgreSQL 17.12 e PostgREST 14.18 ficaram ativos juntos. O mínimo medido neste clone foi 2146 MiB. Não houve OOM nem reinício. O servidor de banco tinha o contrato antigo de auth.uid. Foi necessário o adaptador histórico de claims.

O controle na base 45 gravou lista vazia sem revisão dentro de transação revertida. A impressão do catálogo, ACLs, gatilhos, políticas, publicação, dados de fichas e mesas, movimentos e presença de histórico coincidiu após rollback e após a remoção explícita do trigger e das duas funções, em clone sem outros escritores. Instalação confirmada somou duas funções invoker e um trigger após os nove anteriores. Sem diferença nos demais recortes. Fichas fora da publicação direta, RLS em fichas e mesas. A função de NPC permite authenticated e service_role, sem anon. O trigger não concede EXECUTE direto à aplicação.

- A passou via writeSheet real. No preflight, OPTIONS 200, origem *, PATCH e x-plat02-revision permitidos. PATCH 200 com uma ficha confirmada e lista vazia. O pedido seguinte sem revisão foi recusado. As variantes ausente, null sobre carimbo existente, formato, data inválida e UUID divergente deram PT409.
- B e C passaram via HTTP na mesa sem provisão. Aquisição sintética com saldo e segundo d12, revisão equivalente em UTC−03, gravação obsoleta recusada e posterior edição aceita. Troca do selo recusada. Após consumo por PATCH, a fotografia antiga falhou e uma reposição intencional com carimbo atual funcionou.
- Duas sessões da mesma conta disputaram uma ficha. Dois acessos do Xerife disputaram a coleção. Em ambas as provas SQL a segunda sessão aguardou a primeira, conforme pg_blocking_pids. Um efeito confirmado, outra transação PT409. As negativas de terceiros em fichas deram 200 com zero linhas ou 401, sem efeito. Na RPC de NPCs, 409 ou 401.
- NPCs homônimos, preservação de irmão, coleção vazia e recriação passaram pela RPC. Omitir p_depois retornou 404/PGRST202, enviar null resultou em 400/22023 e comparar com anterior null contra array deu 409. São controles distintos.
- A leitura do stash devolveu HTTP 404. A tentativa subsequente de liberar sem uma versão válida devolveu PGRST202. O executor tentou acessar pessoais[0] sem validar a descoberta. Livre, bloqueado e liberado desse clone são inconclusivos. A correção exige resposta válida e só em PGRST202 recarrega o cache local uma vez para reler. O autorizador de A usa auth.jwt(). A montagem corrigida verifica sua existência e, se ausente, aplica o corpo de tests/plat02/a2/base.cjs. Não se atribui o primeiro 404 a uma causa exclusiva sem o SQLSTATE original.

## Reprodução mínima da perda em NPCs

Em http.cjs, npc-legado começa com dois NPCs de mesmo nome, cada um com UUID próprio. O Xerife acrescenta um item ao segundo e muda seu nome pela função public.plat02_gravar_npcs_se_iguais. Outro editor ainda detém a coleção anterior. Ele renomeia apenas o primeiro. A RPC com p_antes antigo retorna 409 e preserva ambos. O mesmo corpo desejado em PATCH direto de mesas.npcs_mesa retorna 200, uma linha. Uma conexão SQL separada confirma que o segundo perdeu o item e o nome novo. O teste permanece reprovado.

O contrato em database/plat02-stash/final-02/revisao.sql protege apenas a RPC da coleção. Exigir comparação no servidor para todo escritor, inclusive a rota legada, ou tornar a coluna inacessível à escrita direta e autorizar uma única operação de comparação com validação do Xerife. Revogar UPDATE na coluna isoladamente pode ser insuficiente se houver UPDATE de tabela. A função atual é invoker e depende do privilégio de UPDATE. Preservar RLS, outros campos de mesas e o comportamento de exclusão legítima. Repetir a prova com ambos os caminhos e a corrida antes de avançar.

## Recorte adicional autorizado em final03a-b6e767c2daba707f

A opção `--pending` evita a repetição do bloco HTTP de fichas tradicionais e NPCs. A admissão sustentou pelo menos 2331 MiB. Mínimo de 2036 MiB durante o clone. O catálogo mostrou que a imagem não fornecia auth.jwt(). Com a dependência histórica incluída, as funções foram descobertas sem recarga. O executor conferiu as assinaturas e os papéis. O controle SQL, as reversões e as duas corridas de revisão voltaram a passar.

| Prova | Resultado e efeito |
| --- | --- |
| Avulsa e revisão anterior nula | APROVADO. PATCH 200 e uma linha por caso. Lista vazia persistida e novo carimbo na ficha com null. |
| Exclusão e recriação | REPROVADO para conservação universal. Em mesa sem provisão, titular esvaziou a ficha, DELETE 200 com uma linha, ausência confirmada, INSERT 201 com o mesmo UUID e dados antigos, um item reapareceu. |
| Entrega | APROVADO. Envio, PATCH, confirmação 204 e repetição do envio. Um exemplar na ficha. |
| 6B e cilindro | APROVADO. Operação CONSUMO via RPC, versão 1, posição 5 usada, inventário igual e carimbo avançou. Reposição pelo PATCH recebeu PT409. |
| Descoberta | APROVADO. Livre, protegida bloqueada, liberada e pausada. |
| Pausa | APROVADO. Compra acrescentou pilha de duas unidades e debitou 0,20. O PATCH da foto pré-compra recebeu 409. Consumo de uma unidade reteve uma, sem novo débito. |
| Recibo | APROVADO. O cliente recebeu e descartou o corpo da resposta. Sem queda real de conexão. Consulta pelo UUID, repetição idêntica, termos divergentes PT409, um registro, zero itens pessoais e uma unidade em estoque. Saldo preservado e carimbo avançou. PATCH anterior recusado. |
| Última unidade | APROVADO. Dois jogadores, transação vencedora ainda aberta, NOWAIT convertido em PT409 OCUPADO. Recibos 1 e 0, fichas 1 e 0, estoque 0, registro de equipamentos total 1. |
| Combate | INCONCLUSIVO. O UPDATE de preparação de combate_ativo recebeu 42501 na linha 277 anterior de http.cjs. A movimentação durante combate não foi executada. O teste foi corrigido para usar gerenciar_combate como Xerife. Apenas sintaxe e teste offline após a correção, sem outro laboratório autorizado. |

A reposição com DELETE e INSERT está fora da cobertura do trigger BEFORE UPDATE plat02_revisao_ficha. Para impedir a reutilização indevida, definir uma política de recriação, preservar os identificadores retirados e exigir criação controlada com identidade nova ou restauração validada. Não confundir com o PATCH obsoleto recusado. A validação não prova como a interface oferece essas operações.

## Encerramento e decisão

Cada criação foi conciliada com o inventário de admissão correspondente. Permaneceram dois contêineres anteriores parados, quatro redes, 45 volumes e 12 imagens, nenhuma porta publicada. A assinatura global mudou entre o pré-teste expirado e a medição seguinte. A rede padrão bridge tem criação às 16h02min48s UTC nesse intervalo. Não há prova de que seja a única diferença de IDs. Não restou rótulo da rodada nas redes e nos contêineres. Sem volumes novos. Todas as 12 portas de teste livres após o encerramento. Docker Desktop stop normal retornou zero, a consulta de status expirou. Processos do Desktop e do backend ausentes, pipe ausente. Nenhuma ação forçada.

Manter FINAL-03B suspensa. Corrigir os dois caminhos de perda ou reposição, repetir os controles negativos e completar a prova de combate. As falhas de infraestrutura e as tentativas intermediárias constam de evidencia.json. As listas de efeitos HTTP registram status e SQLSTATE ou quantidade de linhas quando disponíveis. Os testes conferem dados sintéticos por uma conexão separada e não persistem corpos, senhas ou JWTs. A validação não cobre gateway, WebView, CLI, login ou eventos reais.
