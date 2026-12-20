# PLAT-02 · FINAL-03B integrada

## Escopo e reprodução

Entrada `a6ad6cdef923a06f188360ce818ff59c41647ed3`. Correção local `603d62bff2e723ef4bb15265d06d5eb65c66bb72`.
O acesso novo é irmão do tablist e fica oculto fora de Fichas. Os dois botões usam open em stash.js. A autoridade, o carregamento, o aviso e a ação pertencem ao mesmo painel.

Reexecutar somente com autorização para laboratório descartável. Na raiz da worktree Windows, usar Node 24 com pg 8.16.3 e playwright-core já instalados e resolvíveis em NODE_PATH, PowerShell 7 e Chrome instalado. Sem instalar pacotes. A reprodução integrada requer endpoint local desktop-linux estável, contêineres alheios parados, conferência prévia das políticas de reinício e cache das duas imagens fixadas em lab.cjs. Nenhum contato com destino externo.

- `node tests/plat02/final-03a-2/check.cjs` exercita a regressão leve.
- `node tests/plat02/final-03b/layout.cjs depois` mede coordenadas com dados simulados e gera recortes. Executar em cópia descartável para não sobrescrever os PNGs. O modo `antes` exige os arquivos de produto da entrada. A evidência histórica foi colhida antes da edição.
- `node tests/plat02/final-03b/lab.cjs --local-final-03b` emite um JSON sanitizado em stdout. Redirecionar para nome inédito nesta pasta. O executor não altera o Desktop. Se iniciado especificamente para o teste, encerrar normalmente só após verificar inventário, recursos e propriedade.
- `node tests/plat02/final-03b/verificar.cjs ARQUIVO.json` confronta a execução com os fontes atuais, a série anterior e os registros das telas. A verificação de raw requer os mesmos finais de linha locais.

## Fronteiras

lab.cjs e cases.cjs derivam da FINAL-03A.2. O primeiro conserva admissão, monitoração, ponte interna sem portas Docker publicadas e limpeza por identidade. A ligação administrativa do preparo termina após o mapa para evitar expiração ociosa. A base de final-03a/base.cjs confere dependências estruturais, 45 posições e hashes. Depois entram revisao.sql e guarda.sql, nessa ordem, e a auditoria confirma cinco gatilhos, RLS e a exclusão de fichas da publicação.

chrome.cjs serve os ativos de dist por interceptação local, com CSP, WebSocket e destinos externos bloqueados. Substitui apenas a configuração de destino e a inicialização de Auth e atualizador no laboratório. A prova integrada usa o SDK e os wrappers de fetch do produto, com sessão e JWTs sintéticos, sem canal Realtime. Abre a mesa e o Bestiário pelos pontos de entrada do produto. Os cliques nos acessos são por coordenadas. Não houve teste do login, navegação até a mesa, atualização em tempo real, WebView, Tauri ou Storage.

integrada.cjs separa os contextos de jogador A (p), jogador B (b) e Xerife (gm). Ações de acesso usam botões reais. A preparação técnica inclui provisão, pausa e mapa. Início e fim do combate, negativas extras e recriação da ficha usam API de aplicação. Releitura no painel é explícita. O processo do Chrome fecha e reabre com a mesma pasta sintética e origem em F. A cópia local é conferida pelo conteúdo e pela identidade armazenada. Não há painel novo de restauração.

relay.cjs só encaminha chamadas REST autenticadas pelo laboratório para o PostgREST em loopback. Registra método, rota, ator sintético, tempo, código, operação e revisões aplicáveis sem headers ou corpos. A barreira C exige dois atores e intervalos sobrepostos. Para D, uma consulta SQL independente comprova a operação antes do corte do socket, sem entregar o sucesso. Conexões de cliente são individuais para impedir reuso de socket ocioso. Uma repetição após corte gera falha e não é encaminhada. A mesma técnica corta a resposta de criação do modelo após 201, com conferência SQL antes da exclusão.

Em sql, vector é a posição da unidade no registro de custódia, na ordem A, depósito e B. projection é a conferência adicional nas duas fichas. ops contém também operações de controle, de modo que a contagem de transferências usa o delta e o UUID. Os cenários usam mesas independentes. Não há soma entre o registro de custódia e a projeção.

## Incidentes preservados

Cada número abaixo corresponde a um JSON em ensaio-N.json. São resumos estruturados do executor, sem dumps, URLs com parâmetros, credenciais ou dados de usuários reais. Os intermediários registram o roteiro vigente em cada tentativa. Os fontes versionados são os finais.

1. Admissão recusada, 1402–1460 MiB livres. Zero contêineres criados. Nova admissão integral após estabilização.
2. Monitor suspendeu a comunicação em C. Removidas duas conexões sem uso da versão anterior.
3. O diagnóstico adicional identificou o encerramento da conexão de montagem supabase_admin. Correção local no ciclo de vida dessa conexão. Dois jogadores e Xerife passam a usar contextos diferentes no mesmo processo de Chrome.
4. Dois POSTs concorrentes, 409 e 200. A auditoria confirmou uma unidade em B. A leitura imediata da tela do perdedor falhou durante a atualização. O teste final aguarda o texto de estoque vazio e exige a conferência pessoal dos dois jogadores.
5. A primeira perda de resposta registrou dois POSTs no intermediário com o mesmo UUID e confirmação. Não houve prova de incerteza visível nessa tentativa. O executor ainda não contava chamadas na origem e não se pode atribuir a repetição a uma camada determinada. A prova de corte final exige um único POST observado dos dois lados, resposta de sucesso do serviço, auditoria antes do corte, falha de rede no navegador e recuperação pelo recibo. Não generalizar para todos os transportes persistentes.
6. Os cenários chegaram ao fim, mas o controle global detectou recusas do intermediário. O perfil auxiliar de ensureUsuarioProfile ainda não era aceito pelo adaptador. A versão seguinte permite apenas POST do titular sintético esperado com conflito em id, campos limitados e duplicatas ignoradas.
7. O POST auxiliar efetivamente chegou ao serviço e a hipótese de sucesso 2xx foi reprovada. As três respostas foram 403/42501. Separou-se o limite desta fixture da prova de criação dos modelos. Nenhuma política foi relaxada.

### Perfil

Em tests/plat02/baseline.cjs, a tabela usuarios é criada na linha 14 e recebe RLS na linha 25, sem política INSERT. final-03a/base.cjs usa essas definições e recupera o gatilho histórico. Na referência de produto, dist/js/mesaScreen.js em ensureUsuarioProfile tenta inserir com ignoreDuplicates e segue com o UID. A prova final exige que o perfil preexistente seja único, criado na montagem e idêntico antes e depois. O 403 continua uma recusa de escrita. O caso de cadastro e atualização de perfil não está homologado. A aceitação dos modelos exige INSERT real de uma linha em fichas, conferência de identidade e ausência após exclusão e nova tentativa.

## Execução final

Ensaio 8, final03b-4d37bd759c97e540. Oito controles aprovados no Chrome com 432 pedidos do navegador ao intermediário. Verificação independente com verificar.cjs concluída. Verificações leves da FINAL-03A.2, 37 de 37. A evidência integrada anterior de 54 casos inclui rebase, intervalo e edição posterior em avulsa e tradicional. Os três módulos de ficha mantêm os hashes da entrada. A reprodução de F nesta etapa é de mesa tradicional.

| Controle | Resultado e evidência |
|---|---|
| Acesso | APROVADO. 1280, 1390 e 1920 por 900. Fichas interceptava o centro do botão antigo. Após a correção o alvo novo recebe o clique, o original continua ativo em Chat. Enter, retorno do foco, uma instância, nove leituras de abertura em três ciclos e zero movimentos. |
| A | APROVADO. Sem provisão e pausa são distintos. Durante a pausa o item pessoal aparece com Consumir disponível e Depositar bloqueado. Xerife liberou e bloqueou na interface. Jogador sem botão recebeu 403 pela API. Painel desatualizado releu a mesa e não enviou o movimento. Nova liberação permitiu uso. |
| B | APROVADO. Cancelamento sem efeito. Posição de med passou de [1,0,0] a [0,1,0] e [0,0,1]. Depósito 0d2ccfbb-1705-424a-a0a9-4e96a38fa464, retirada b2d1f09a-c706-4a48-87d9-9fbe7475655f. Segunda mesa intacta. |
| C | APROVADO. B venceu. A recebeu 409 PT409 e aviso de mesa ocupada. Pedidos distintos com chamadas sobrepostas e dois retornos do serviço. Só o vencedor obteve a unidade e o recibo. |
| D | APROVADO no transporte isolado descrito. Operação c240859c-0177-4dd1-98f6-e2d6e0907fcd, uma confirmação, corte antes da entrega, ERR_EMPTY_RESPONSE, estado desconhecido, consulta automática ao reabrir e nenhum segundo envio. |
| E | APROVADO. Combate pela API do Xerife, com A na iniciativa. Suspensão efetiva apesar da liberação. Botões inativos. Depósito de A e retirada de B recusados pela API com 409 COMBATE_ATIVO, sem alteração. B retirou após encerramento. |
| F | APROVADO no recorte de fichas e modelos. Arquivo de conflito preservado após mudança do processo 1764 para 9256. Conta B em contexto independente, sem rascunho de A. Seleção e conteúdo preservados ao fechar o depósito. Nova criação editável. Dois modelos distintos receberam 201, um com corte real, exclusão e tentativa de reconciliação sem recriação. Gravação auxiliar do perfil recusada, conforme limite acima. |
| G | APROVADO. Dois PATCH de uma linha separados por 160,66 ms no intermediário, três revisões distintas e igualdade dos documentos no SQL. Otimização possível. |

### Recursos

Pico de dois contêineres. Mínimo de 849 MiB e compromisso máximo de 61% no ensaio final. Mínimo de 774 MiB em todas as tentativas. Desktop inicialmente desligado, iniciado normalmente e encerrado sem força. Dois contêineres preexistentes parados, quatro redes, 45 volumes e 12 imagens preservados. Impressão do inventário idêntica em todas as entradas e saídas. Nenhum listener nas 23 alocações de portas, perfil próprio remanescente, processo do Desktop ou pipe do Engine no encerramento.

Parecer favorável apenas à verificação específica do Tauri, sujeita a autorização. Reexaminar conexões reutilizadas, persistência, foco e diálogos no cliente nativo. Sem liberação de piloto ou produção.
