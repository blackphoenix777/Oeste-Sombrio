# FINAL-04E • Ensaio local do Depósito

Banco descartável, credenciais novas e contas sintéticas. A [prova sanitizada](evidence.json) descreve a última montagem e resume as anteriores. [Unidade lógica 46](../../../database/plat02-stash/final-04e/revisao-guarda.sql) fora da árvore oficial. O nome com data gerado pela CLI só identifica o ensaio.

## Fontes e limites

A base é a revisão 6ab10892c3c46da118ae0e736249215ae9804d5f. Reutilizamos o bootstrap de final-03a/base.cjs, o transporte e a supervisão de final-03a-2/lab.cjs, suas massas e requisições, a conferência de DEP-02 e os contratos qualificados em 04C. As adaptações estão somente nos executores desta pasta. Não há conexão hospedada, GoTrue, canais Realtime, serviço de arquivos, navegador ou instalador. O PostgREST verifica JWTs gerados no laboratório com os papéis das contas sintéticas.

Os 39 primeiros arquivos passaram pela CLI no host, em ordem, contra o PostgreSQL local preparado com as dependências históricas. Os nomes 20–28 vieram da coluna operacional do mapa 14. Conferir versão, nome e SHA-256 da representação PostgreSQL de cada lista de comandos. O agregado local esperado é 56b7e04751b4c3dc00dc96a7c473f05251ea3f49b9c2a394b9df2b4e3afdf029. A serialização do histórico hospedado é diferente. Ver [DEP-02](../../../database/plat02-stash/14-dep02-homologacao-migracoes.md).

As posições 40–45 usam os seis blobs LF do mapa com remoção exclusiva dos bytes de begin e commit externos e inversão pelos offsets. Cada plano deve conter somente o arquivo seguinte. O servidor HTTP só inicia depois da migração. Na posição 46 o primeiro fragmento contém 5.317 bytes, seguido por um LF extra, depois 3.022 bytes de guarda.sql a partir do deslocamento 5.318. Os hashes individuais e o resultado de 8.340 bytes estão em compound. O bloco das funções PL/pgSQL permanece intacto. A CLI controla a transação externa.

## Contraprovas e recuperação

1. Uma colisão controlada com o nome do gatilho de revisão interrompe a candidata exata no primeiro fragmento. A renomeação temporária é revertida antes de comparar com 45.
2. Uma cópia instrumentada levanta QA_BETWEEN_FRAGMENTS apenas quando a revisão e a versão anterior da RPC já existem e a proteção posterior ainda está ausente.
3. No registro, um gatilho temporário rejeita apenas a versão do ensaio quando reconhece o gatilho de revisão, os dois gatilhos adicionais e a substituição da RPC. Remover função, gatilho e esquema de instrumentação antes do positivo.

Uma conexão independente lê cada estado em transação de leitura repetível. Guardam-se hashes de catálogo, privilégios, registros de migração e dados. A comparação com o estado instrumentado precede a comparação limpa com a base 45. Na confirmação exigir 46 pares coincidentes e plano vazio, além dos três gatilhos ativos e dados iguais aos de 45.

A cópia lógica em formato custom foi gerada em 39 depois da criação dos dados. O destino novo os4e39 usa template0 no mesmo cluster descartável e compartilha papéis globais. Verificar SHA-256 do arquivo antes de restaurar. A restauração separa o evento ensure_rls do restante do índice de pg_restore para criá-lo sob o proprietário postgres. As duas etapas são sequenciais. Em caso de erro descartar o destino. Não há aproveitamento de restauração parcial. A comparação abrange os objetos e permissões selecionados em snapshot.cjs, tabelas dos esquemas da aplicação, Auth e Storage sintéticos e o diário completo. Não demonstra recuperação de papéis globais, arquivos externos ou do projeto hospedado.


## Resultados e incidentes

Os ensaios 1 e 2 revelaram um limite de inatividade de 25 s na ponte e crases na saída da listagem da CLI. O executor passou a tolerar 300 s de inatividade e remove somente as crases da listagem antes de comparar os pares. Na tentativa 3 o papel supabase_admin não podia criar o evento ensure_rls. Na 4 foi preciso corrigir a quebra de linha na separação do índice do arquivo. Na 5 o supervisor interrompeu o ensaio por três amostras de memória disponível abaixo de 768 MiB. O Desktop foi encerrado e iniciado normalmente após a limpeza, com nova admissão de memória. Nenhum estado interrompido foi reutilizado.

Na 6 houve 33 diferenças textuais no catálogo. A comparação por concessões ordenadas, expandindo os privilégios implícitos de relações e esquemas, eliminou 28. Considera beneficiário, concedente, privilégio e direito de concessão. Na 7 sobraram cinco diferenças. Na 8 o primeiro comparador das expressões falhou ao identificar parênteses aninhados. A versão final parte do fechamento do grupo interno e exige correspondência integral com a representação prevista. A regra só aceita a associação de três termos AND em uma restrição e de três termos OR em três gatilhos específicos, além da conversão de varchar para text aplicada aos elementos em vez do vetor na restrição de owner_type. Os dois catálogos brutos conservam hashes distintos. Nenhum objeto ou atributo divergente pode ser descartado pelo comparador.

A execução 9 passou em 66,809 s incluindo limpeza. Com a CLI 3.4.0, PostgreSQL 17.12 e PostgREST 14.18, houve uma entrada por aplicação, três rejeições atômicas em 45 e plano vazio em 46. A cópia de 1.356.024 bytes com 1.034 entradas levou 445 ms para gerar e 2.348 ms para restaurar em banco novo. Nenhuma diferença de dados, histórico ou permissões comparadas. O mínimo amostrado foi de 2.182 MiB disponíveis. O máximo de dois contêineres respeitou os limites de 640 e 120 MiB. Os inventários de cada tentativa coincidiram antes e depois. O identificador da rede padrão bridge mudou ao reiniciar o Desktop. Os conjuntos de contêineres, volumes e imagens se mantiveram.

As 15 verificações funcionais passaram. O verificador offline inicialmente esperava 14. Corrigimos a contagem pela lista nominal e verificamos os resultados da execução 9 sem alterar nenhum deles. Somente o hash do verificador mudou na coleta final. Jogador recebeu 403, Xerife recebeu 200, a unidade passou de 1/0/0 para 0/1/0 e 0/0/1, com dois movimentos e dois recibos apesar das repetições. A mesa de controle permaneceu igual durante o fluxo do Depósito. A conclusão permite preparar a FINAL-05. Antes de qualquer alteração hospedada, obter autorização própria, confirmar a referência e comprovar recuperação do banco real e dos arquivos de Storage.

SHA-256 da candidata em LF `1b04f981ac15753e0c1b84c363ad012b77e2e0393f47143de521960497001019`. SHA-256 da evidência em LF `e243c37527ac449f4dd78d2b3e3efd3562682a6d418dd2ccbeaf9510f41d347b`.


## Funcionamento

Depois do corte o administrador confere e provisiona somente a mesa alvo. O depósito nasce fechado. A conta do jogador é recusada e o Xerife consegue liberar. Pelo HTTP o item med é depositado por A, depois retirado por B. Repetimos cada pedido sem alterar o UUID ou os termos. Conferimos resposta idêntica, recibo do titular e uma linha de movimento por UUID em conexão SQL independente. A contagem de custódia confronta as projeções de A e B com uma linha única do registro autoritativo. O registro privado não é uma unidade adicional.

Comparar a mesa de controle antes da provisão e após as duas movimentações, incluindo membros, fichas, controle, equipamentos, movimentos e sinal. Só depois desta comparação a regressão RET-01 edita deliberadamente uma ficha sintética dessa mesa sem Depósito. A releitura confirma o segundo d12 e o selo após uma edição válida e uma tentativa antiga recusada. As duas chamadas concorrentes de NPC partem da mesma coleção. Somente uma deve vencer. Uma escrita direta posterior também é recusada. A recriação de uma ficha avulsa usa o mesmo UUID e outro instante de criação. O PATCH antigo com filtro de identidade deve afetar zero linhas e o atual, uma.

## Reprodução local em Windows

Verificação sem iniciar serviços, na raiz da worktree, com Node 24 e Git íntegro com os arquivos da FINAL-04E sobre a revisão informada.

    node tests/plat02/final-04e/verify.cjs

Para uma nova execução autorizada, usar PowerShell 7, a mesma base de fontes e um diretório privado novo em caminho absoluto, de nome os4e- seguido de doze dígitos hexadecimais. Criar owner com o nome do diretório sem quebra de linha. Conferir ausência de links e limitar acesso ao titular e SYSTEM. Criar tmp e plan vazios. Copiar os dez .cjs desta pasta para a raiz do diretório privado e conferir seus hashes LF. Usar o procedimento de verificação de cache de tests/plat02/dep02/prepare.ps1 sem executar aquele script. Verificar o SHA-512 do tarball de @supabase/cli-windows-x64 3.4.0 pela integridade do lock local e o SHA-256 do executável contra o campo exe da prova. Extrair somente package/bin/supabase.exe mantendo esse caminho. Preparar pg 8.16.3 nesse diretório com npm offline, ignore-scripts, no-audit e no-fund. Sem login ou vínculo. Não usar diretório de execução anterior.

Com Docker Desktop estável, os dois IDs locais de imagem de lab.cjs disponíveis, nenhum contêiner rodando e memória suficiente, executar a partir da raiz da worktree, com $lab apontando para a pasta privada.

    $env:TEMP = $env:TMP = "$lab/tmp"
    node "$lab/lab.cjs" $lab > "$lab/run1.json"
    if ($LASTEXITCODE) { throw 'Conferir evidências e limpeza antes de prosseguir' }
    node "$lab/collect.cjs" 1

O coletor gera na pasta privada o relatório e o arquivo de composição usado. Uma nova execução muda UUIDs, tempos e hashes que dependem dos dados sintéticos. Na rodada registrada cada reteste usou um novo cluster, rede e plan vazio na mesma pasta privada, com saídas numeradas. Em caso de erro conferir sempre o inventário e a identidade antes de uma nova ação. Ao terminar, verificar o descarte pelo supervisor, desligar o Desktop apenas se estava fechado e for seguro, remover exclusivamente a pasta privada conferida e preservar a cache.
