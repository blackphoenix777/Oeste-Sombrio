# FINAL-03B Tauri — retomada de 20/12/2026

Recomendação técnica de solicitar FINAL-03C para o fluxo local do Depósito. Sem autorização de execução.
Base e869511218302055ab3bcbce16214e113e6d3f5b, produto bc57706a59e5253ddf89fbcf359703e187a1d90b.
A evidência do Chrome sobre a disputa foi preservada, sem repetir a bateria.

## Ensaios

- 01-controle. Duas aberturas do mesmo executável com Worker e coleta assíncrona. Criação em 176 e 141 ms,
  intervalo máximo do relógio de 250 ms igual a 303 ms. Mínimo 3449 MiB. A primeira amostra ocorreu antes
  de iniciar o relógio, e o intervalo inicial até a segunda foi 8,654 s. Diálogo genérico e marcador persistente
  conferidos. Não contam como prova do domínio.
- 02-integrada. Uma montagem, das 15:12:10 às 15:14:44 UTC. Mesmo mapa 14, 45 posições, revisao.sql e
  guarda.sql nessa ordem. Mesmas fontes funcionais da referência em Chrome. As seis partes passaram na
  primeira tentativa. O arquivo principal contém o inventário e a série temporal. Os registros individuais
  foram gravados no encerramento de cada parte para preservar evidências em caso de interrupção.
- PostgreSQL 17.12 e PostgREST 14.18, somente por IDs verificados no Engine local 29.10.2. Rede interna,
  sem portas publicadas. A ponte usa os processos auxiliares do próprio contêiner PostgreSQL e listeners
  de loopback. Perfis e origem sintética 127.0.0.1:59140 estáveis. Tauri 2.12.5, WebView2 159.0.4402.72,
  produto 1.4.10. Binário b8c6067c5c1530b51376908534b52476d1b88f2458cc9d1055a9a3800ee3a60c.
- Cada amostra em samples contém UTC, MiB disponíveis, compromisso percentual, páginas/s, tempo de ping
  em ms ou nulo, início monotônico e duração do coletor em ms. Os pares de tempo em bridge, pulse e boots
  contêm UTC e ms monotônicos no processo Node. Admissão mínima 1564 MiB, três pings 9/7/4 ms, pico
  de compromisso 53% na admissão. Mínimo observado 796 MiB e pico de compromisso 59% na integração.
  Intervalo máximo 5834 ms na transição para a montagem. Sem OOM ou reinício. Pico de dois contêineres.

## Continuidade

A falha histórica dizia postgres sem PID. A atribuição retrospectiva à conexão de montagem ou à de
auditoria continua indeterminada. Nesta rodada o callback de ociosidade de lab.bind encerrou apenas
a conexão de controle 253 aos 25002 ms. O cliente registrou término 1 ms depois. A sondagem de leitura
a cada 4 s, com medições adicionais por abertura, gera tráfego. Os PIDs 239 (executor) e 344 (auditoria)
permaneceram os mesmos em todas as aberturas, inclusive T5. Sem reconexão. Houve 43 medições SQL
e o maior intervalo foi 4018 ms. O bloqueio anterior de aproximadamente 27 s não reapareceu.
Cada abertura também conferiu uma leitura PostgREST com uma linha contra a ficha lida em SQL.

| Parte | Controle | Resultado |
|---|---|---|
| 1 | T4 | APROVADO. Depósito e retirada de controle. No corte, uma confirmação, dois POSTs de entrada, dois encaminhamentos, um resultado visível. |
| 2 | T5 | APROVADO. Mesmo UUID em criações distintas, cancelamento e arquivo local por autor e criação. Processo 1360 saiu antes de 5028. Segunda intacta e edição Legitima salva. |
| 3 | T6 | APROVADO. A → B → A no processo 1332. Estoque comum acessível, ficha alheia recusada 403/42501 e recibo desconhecido para B. Rascunho de A preservado. |
| 4 | T2 | APROVADO. Cancelar depósito e retirada não criou movimentos nem recibos. Confirmações reais via UI Automation no WebView. |
| 4 | T3 | APROVADO. Jogador recebeu 403/42501, Xerife pela API. Bloqueio detectado antes do POST. Atualização manual depois da liberação e novo depósito. |
| 5 | T1 | APROVADO. Barra, Fichas, Escape e Enter, foco, seleção 0–18, modal único, 1280 × 820 e 800 × 601 a 96 dpi. Salvamento do nome sem movimento. |
| 6 | T7 | Modelo APROVADO, 201 e uma linha. Escrita auxiliar REPROVADA, 403/42501. Perfil preexistente inalterado. |

T4 usou a operação 6a961550-82bc-47e4-b7ae-9f061ad509b5. A conexão de entrada 4 já tinha atendido
23 pedidos. O primeiro POST recebeu 200 do serviço. SQL confirmou o recibo antes da destruição do socket,
sem cabeçalhos enviados ao WebView. Chegou outro POST idêntico na conexão 6 cerca de 11 ms depois.
A conexão de saída 4 atendeu ambos, usos 24 e 25. Os identificadores são independentes por trecho.
O observador de recursos viu uma chamada lógica para a intenção. A tela confirmou quantidade 1 sem nova
abertura. O replay separado pelo executor retornou o mesmo UUID. A revisão passou de 2 a 3 e permaneceu 3,
com uma unidade no depósito, zero nas fichas e um recibo para a operação. Não se identifica a camada
interna responsável pela repetição somente pelos registros de rede.

O formulário usa sessões sintéticas. As decisões de domínio passam pelo PostgREST. Em T7 o adaptador abre
o Bestiário, e a criação ocorre pelo controle da tela. O upsert de ensureUsuarioProfile em mesaScreen.js:2338
ignora a falha. A tentativa foi redundante para o perfil existente. Havia grant INSERT, RLS e zero políticas
aplicáveis a INSERT. Nenhuma correção de permissões foi feita. O ensaio não cobre cadastro, Auth real,
Realtime, atualização, instalação, caixa de diálogo Win32 independente, sigilo contra inspeção local
do perfil, nem compatibilidade hospedada.

## Conferência e reprodução

Na raiz, com Node 24, execute `node tests/plat02/final-03b-tauri/conferir.cjs` para conferir os arquivos
desta rodada e `node tests/plat02/final-03b-tauri/verificar.cjs` para validar a interrupção anterior.
O segundo usa os blobs da revisão de entrada para os executores históricos.

Somente em futura execução autorizada, com cache Cargo, pg 8.16.3 disponível em Node e PowerShell 7,
use identificadores de saída inéditos. Exemplo a partir da raiz, substituindo ID pelo valor impresso.

```powershell
$t = 'tests/plat02/final-03b-tauri'
node "$t/build.cjs" --dev-local
node "$t/smoke.cjs" ID 03-controle
# Após conferir isolamento, saída dos processos, endpoint e Desktop local estável
node "$t/lab.cjs" --tauri-local ID --review 04-integrada T4,T5,T6,T23,T1,T7
```

O argumento final admite recortes. T6 requer T5 na mesma base. O arquivo de decisão em TEMP usa
o nome RUN-review-N, com RUN de checkpoint.json e N igual ao número de partes tentadas. Retry só
após diagnóstico e conferência independente, sem repetir efeito incerto. Os limites, montagem
e descarte continuam os do relatório anterior. Para nova base use identidade e perfil inéditos.
Ao encerrar, verifique portas, PIDs, inventário e pasta do proprietário antes de remover o diretório
descartável. Na rodada registrada o inventário coincidiu por identidade, os dois contêineres anteriores
continuaram parados, portas 59140/61467/61468 livres, nenhuma instância QA restante, Desktop desligado
normalmente e pasta descartável ausente pelos caminhos longo e curto.
