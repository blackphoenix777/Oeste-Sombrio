# Reprodução local da DEP-03B.1

Na raiz da worktree indicada pelo relatório, `node tests/plat02/dep03b1/validate.cjs` verifica a entrega com Git e Node, sem banco ou rede. Usa blobs LF no manifesto e normaliza CRLF ao conferir o checkout. Exige a revisão entregue, com os mesmos caminhos e referências.

## Ensaio independente em máquina isolada

O roteiro consolida em ordem os passos executados separadamente. Não foi feito um segundo ciclo integral com o orquestrador. O ciclo reproduzível já contém os ajustes da primeira execução. Não force a repetição das falhas transitórias nem acrescente épocas para imitar o diário.

1. Usar PowerShell 7 no Windows, Git, Node 24, pg 8.16.3 e playwright-core 1.62.1 já disponíveis nos caminhos de `context.ps1`, Chrome local, disco F livre para a pasta exclusiva, CLI em cache conforme `../dep02/prepare.ps1`, Docker Desktop local com imagens de `clean.state` no JSON. Conferir antes o manifesto, branch e árvores. Reservar loopback 56381–56386 e 56999. Não fornecer URL, token ou projeto remoto.
2. Em processo dedicado executar `pwsh -NoProfile -File tests/plat02/dep03b1/run.ps1`. O script depende dos fontes versionados HIST-02, DEP-02, DEP-03, E2E e RET. A via `suite.cjs build` apenas monta arquivos de teste e lê a tag local sem configuração do serviço. A substituição de npm em `start.ps1` exige o módulo existente. Nenhuma instalação ou compilação de produto.
3. O roteiro para em erro. Não avançar com prefixos abertos, hash divergente ou resultado incerto. Reler estado, diário e efeitos no clone antes de qualquer ação. O encerramento normal exige fase fechada, objetos zerados, IDs identificados e redes próprias. Nunca aplicar limpeza global. Não publicar logs brutos, arquivos ocultos ou catálogos com corpos de funções.
4. Conferir `out17.json` e `inventory17.tsv` em `F:\plat02db1-74d9a1`. Os UUIDs, datas, sequências de repetição, durações e hashes de dados sintéticos variam. `pack17.cjs` valida o mapa e só reúne os resultados permitidos. A evidência entregue ainda inclui verificações externas do host, repetição, PLAT-03 e parecer. O roteiro não sobrescreve o arquivo entregue.
5. Depois de conferir, executar da raiz `pwsh -NoProfile -File tests/plat02/dep03b1/discard.ps1` para excluir somente o diretório temporário identificado. Verificar inventário Docker e retornar o aplicativo ao estado anterior se foi iniciado para a bateria.

A credencial do pool é uma fronteira de confiança. Os testes de conexão com claims sintéticas são exclusivos do operador de teste. Os únicos pontos de entrada do cenário final são as quatro funções expostas pelo perfil db1api. Serviços internos continuam responsáveis por seus próprios metadados.
