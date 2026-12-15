# DEP-02 • Contenção e recuperação

Medições de 15/12/2026, UTC, somente neste laboratório. A janela de Produção permanece sem duração definida. A estratégia C exige suspensão da escrita por toda a sequência, verificações, atualização coordenada e conciliação.

## Fila medida na posição 40

O [roteiro](../../tests/plat02/dep02/stress.cjs) inseriu uma mesa sintética, 3.000 registros de equipamentos retirados e 12.000 movimentos de compra antes de A. São dados para varredura de índice e bloqueio, sem pretensão de reproduzir distribuição, cardinalidade ou volume das mesas reais. Os testes funcionais usaram mesas e itens ativos separados na reconstrução limpa.

1. Uma conexão reteve uma escrita em item1. Outra iniciou a migração pela CLI às 19:46:30.176. Aos 809 ms detectamos o pedido de AccessExclusiveLock em equipamentos bloqueado pela primeira. Confirmamos o PID bloqueador por pg_blocking_pids.
2. Uma terceira conexão tentou atualizar item2. O pedido RowExclusiveLock entrou atrás do DDL. Um observador independente confirmou a fila. A escrita aguardou 2.973 ms, atingiu uma linha e foi revertida, assim como a primeira.
3. O lock_timeout original de 3 s interrompeu o DDL. A CLI saiu com 1 em 3.824 ms incluindo partida. Da identificação da fila ao retorno decorreram 3.011 ms. A liberação, as reversões e a leitura de controle consumiram mais 334 ms. Prefixo 39 idêntico, sem aplicação parcial. Nenhum timeout foi aumentado.

## Tempos por unidade

A duração é a chamada da CLI, sem simulação, pausas, auditorias ou reinício dos serviços. Duas sondas de evento delimitaram CREATE INDEX na recuperação com carga. A diferença de relógio inclui o custo das sondas. Valores em ms.

| Posição | Com carga | Limpa | Índices explicitamente criados, com carga |
|---|---:|---:|---|
| 40 | 877 | 888 | plat02_estoque 1,324 e plat02_historico 4,114 |
| 41 | 839 | 827 | plat02x_desfecho 4,135 |
| 42 | 866 | 908 | Nenhum. Resposta cortada na primeira série |
| 43 | 1362 | 1414 | plat02b_trabalho_pago 4,525 |
| 44 | 920 | 868 | Nenhum |
| 45 | 859 | 1025 | Nenhum |

As seis chamadas limpas somaram 5.930 ms. Os índices implícitos de restrições estão na duração da unidade. As amostras `prefixes` do [JSON](14-evidencias.json) registram CPU e memória após cada intervalo. Por exemplo, após A2 com carga, banco 159,4 MiB, REST 25,94, Auth 8,363, Realtime 187,7, Storage 82,98 e encaminhador 18,24 MiB. São amostras pontuais. Não houve OOM, reinício ou parada operacional observada. No ensaio de domínio api-c:race, em ambos os regimes, o concorrente pela última unidade encontrou ocupação e depois estoque insuficiente. A retirada distinta foi concluída e o total conferido.

## Resultados incertos

| Corte | Observação independente | Decisão |
|---|---|---|
| A antes do commit | Registro aguardando o lock consultivo exclusivo do teste após o DDL. Encerramento restrito ao backend bloqueado. CLI 1 em 1.406 ms. Retirada a sonda, leitura concluída em 533 ms desde o corte. Catálogo, dados e histórico idênticos a 39. | Só então executar A uma vez. |
| B depois do commit | Encaminhador TCP local em 56386 reteve a resposta INSERT 0 1 e cortou ao receber ReadyForQuery ocioso. CLI 1 em 866 ms. Em 456 ms desde o corte confirmamos 42, a versão, o prefixo anterior, os dados e alteração de cinco funções. | Não repetir B. Prosseguir em 43. Mesma impressão na sequência limpa. |

O primeiro ensaio interrompe a conexão no servidor. O segundo suprime a resposta real. Em qualquer perda, suspender novos envios, consultar via conexão independente, identificar o último prefixo, confrontar versão, comandos, catálogo e dados, preservar UUID e recibo. Ausência de resposta não autoriza reaplicar. Catálogo alterado sem histórico exige parada e contingência própria. Nunca supor reversão de unidades anteriores.

## Serviços e cache

Mantivemos uma leitura antiga aberta entre cada par de commits. A conexão antiga ainda observava i−1 quando a nova já confirmava i. Em 40 a RPC passou de 404/PGRST202 para 401/42501 sob anon. Também houve recarga explícita e releitura após cada pausa. O atraso de cache foi simulado em visita posterior por respostas de ausência, sem fabricar sucesso. Ver [análise de escritores](14-dep02-homologacao-migracoes.md).

Última operação de saúde em cada ciclo, GET / com HTTP 200. PostgREST 14.18 estava ativo. Parada normal por Docker com espera sem prazo de força e sinal padrão SIGTERM.

| Ciclo | Solicitação UTC | Saída UTC | Código |
|---|---|---|---:|
| Contraprova | 19:44:24.261 | 19:44:24.608 | 255 |
| Injeções | 19:48:01.500 | 19:48:01.641 | 255 |
| Limpo | 19:59:51.568 | 19:59:51.727 | 255 |

Os registros sanitizados em `shutdown[].obs.lines` retêm horários e categorias. Nos dois primeiros ciclos o filtro reteve “signal”. No último reteve “signal SIGTERM” às 19:59:51.627. O sintoma da HIST-02 reapareceu apenas em encerramento solicitado, após os testes e sem transação de aplicação pendente. Sem confirmação da causa interna do valor 255. Os demais contêineres retornaram zero. Uma saída equivalente em operação continua sendo motivo de interrupção.
