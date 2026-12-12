# COM-24 — Fechamento focalizado de B7 e compatibilidade entre mapas

**11/12/2026 · B7 APROVADO · Compatibilidade histórica APROVADA no escopo ensaiado · COM-24 HOMOLOGADA · GO técnico para preparar a próxima versão pública.**

O combate `f007169d-89ca-4c16-ae2b-db0b3745d928` reuniu os 15 participantes, os três impedimentos e a confirmação após a reconexão. Os 15 balanços fecharam sem diferença material. O ensaio entre mapas usou uma segunda consequência desse mesmo combate **depois** de registrar o balanço de B7. A mesa nunca aderente serviu de controle de gravação, sem combate.

A aprovação do BL-COM-05 e dos casos B1–B6, B8–B10 e C1–C6 foi preservada. Este relatório resolve as duas pendências do [relatório 02](02-validacao-integrada-com24.md) conforme a [matriz original](01-preparacao-com24.md). As conclusões históricas continuam registradas nas respectivas datas.

## Candidata e isolamento

- Worktree `.worktrees/com15`, branch `feature/com15-com17-attack-preparation`, base `668235697f21dff30572e97cf9dbe2d5ad5fc4e5`. A candidata inclui arquivos locais identificados pelo manifesto. Conferidos os 51 hashes de entrada e os 342 arquivos dos conjuntos anteriores (88 + 110 + 144). [Conferência inicial](evidencias-b724fd39/preflight.json)
- Laboratório `bl03-b724fd39`, rede interna, PostgreSQL 17.12, Auth, PostgREST, Realtime, proxy WebSocket e três contas sintéticas. A instalação partiu da base descartável com as 28 migrações oficiais. As sete propostas entraram na ordem do manifesto. [Base](evidencias-b724fd39/base-2.log) · [Propostas](evidencias-b724fd39/instalar-2.log)
- Build de depuração offline com lockfile, Tauri/WebView2, identificador exclusivo e proxy em loopback. SHA-256 do executável `5cf1cea0b5d09741f3a0e19e155a516e01b8bbdfe8ad8a0fd11f759298a46045`. O frontend servido também identifica o teste. O proxy forneceu a chave anônima local em tempo de execução. [Configuração](evidencias-b724fd39/config.json) · [177 entradas](evidencias-b724fd39/entradas.tsv) · [Compilação](evidencias-b724fd39/build.log) · [Hash](evidencias-b724fd39/build.json)

## B7 — Uma partida, três rodadas

Mesa `3da869d9-f32b-445f-bdf6-55ce4dfafe4b`. A Mina recebeu inicialmente 14 participantes. A entrada tardia de H8 trouxe o total a 15. O token de W1 no Pátio apontava para a mesma instância e ficou fora da ordem. W2 possuía outra identidade. O [elenco](evidencias-b724fd39/elenco.json) relaciona contas, fichas, instâncias, mapas e tokens. A [fotografia anterior à abertura](evidencias-b724fd39/estado-0.json) mantém fichas, condições, dados da cena, equipamento, tokens e conjuntos separados.

As operações até a última fotografia usaram as RPCs locais sob o papel autenticado do ator indicado. O Xerife executou a aprovação de J2, o reconhecimento do equipamento de J1 e a gestão dos turnos. O diário identifica o participante afetado. O encerramento e a confirmação usaram três sessões nativas simultâneas, conduzidas por instrumentação local. O registro de cada sessão inclui a confirmação de Postgres Changes. O Xerife viu os 15 orçamentos. Cada jogador viu a ordem e o orçamento da própria ficha. A conferência privada usou a projeção de cada titular. [Sessões nativas](evidencias-b724fd39/nativo-1.log)

O [diário integral](evidencias-b724fd39/diario-integral.jsonl) contém 62 etapas. Nas primeiras 59, `antes` e `depois` referenciam arquivos `estado-N.json`. Cada tupla de orçamento registra participante, limite, gastos, reservas e versão. A versão do combate e a revisão declarada pela RPC têm campos próprios. Quando a função não expõe UUID ou revisão, a origem do identificador fica marcada como correlação do diário e a revisão indisponível fica nula. Os 16 recibos de orçamento foram associados individualmente às operações. As três etapas finais apontam para as fotografias de banco correspondentes. [Diário de coleta](evidencias-b724fd39/diario.jsonl) · [Verificador](evidencias-b724fd39/roteiros/balanco.cjs)

| Etapas | Compromisso e recusa | Resolução comprovada |
|---|---|---|
| 3–6 | X autorizou a intenção de J2. O encerramento retornou PT409 na etapa 5. | O ataque consumiu os índices 0 e 1 do 6B. A única ação já estava paga. A versão de combate permaneceu em 4 na resolução. |
| 7–13 | Após o disparo de J1 com o último cartucho, uma reserva impediu o fim na etapa 10, com PT409. | Cancelar liberou uma ação. Outra reserva, de movimento, foi confirmada uma vez. |
| 14–30 | Com uma ação disponível J1 pagou a primeira parcela. O encerramento retornou PT409 na etapa 15. | A munição ficou em zero até a segunda parcela no turno de J1 em R2. O compromisso `50fed17f-fd80-4c8f-883e-2e88d4fff433` terminou com 2/2 e oito cartuchos. |
| 43, 46 e 59 | W1 falhou na R2. Os orçamentos foram renovados na R3. | W1 acertou J1 na R3. O atacante confirmou a resolução e a vitalidade de J1 permaneceu intacta até a escolha. |

Os três PT409 conservaram as fotografias anteriores. O verificador comparou os recursos após cada operação e distinguiu as renovações nas etapas 30 e 46. A versão do combate passou de 26 para 29 na primeira virada, com a segunda parcela. A segunda virada passou de 45 para 46.

### Encerramento e reconexão

A [última fotografia ativa](evidencias-b724fd39/pre-fim.json) registrou versão 60 na rodada 3. A [pendência](evidencias-b724fd39/pendencia.json) tinha UUID `d4aa30aa-9d66-46c0-891b-b6f7d66b5f15`, revisão 0 e defensor J1. O encerramento pelo Xerife devolveu revisão 63 e combate nulo. A comparação [antes](evidencias-b724fd39/banco-antes.json) e [após o fim](evidencias-b724fd39/banco-fim.json) mostrou remoção apenas do estado operacional.

Após logout HTTP 204 e novo login, J1 reencontrou a mesma pendência. A confirmação `8c261b05-be5a-486f-809e-6acc8ecd67d9` feriu a posição 0 e elevou a versão de 3 para 4. A iniciativa da ficha e do token passou de 10 para 2 e a defesa permaneceu em 10. A [primeira aplicação](evidencias-b724fd39/banco-uma.json) e o [replay](evidencias-b724fd39/banco-replay.json) foram idênticos. O histórico do Xerife manteve o acerto. Permaneceram quatro resoluções, 16 recibos de orçamento e um registro de ferimento. [Recibos antes](evidencias-b724fd39/recibos-antes.json) · [Após confirmação](evidencias-b724fd39/recibos-uma.json) · [Após replay](evidencias-b724fd39/recibos-replay.json)

### Balanço dos 15 participantes

Todos começaram sem ferimentos e sem reservas. A coluna de vida informa a capacidade individual. Limites e gastos seguem R1/R2/R3. O saldo é o último disponível no combate, esperado/observado. A coluna final conta diferenças. O [balanço por identidade](evidencias-b724fd39/balanco.tsv) e o [detalhamento JSON](evidencias-b724fd39/balanco.json) apresentam os recursos iniciais, os esperados e os observados. A capacidade foi conferida com os dados originais da cena e o resumo autoritativo das instâncias. A aferição posterior de status já inclui o ferimento adicional de W1 no ensaio entre mapas.

| ID | Vida | Limites | Gastos | Reservas finais | Saldo | Operações e estado de B7 | Δ |
|---|---:|---|---|---:|---|---|---:|
| J1 | 6 | 3/3/3 | 3/1/0 | 0 | 3/3 | Procedência, disparo, reserva cancelada, movimento, recarga, confirmação e replay. posição 0 ferida, 6B 0 usado, munição 1→8 | 0 |
| J2 | 6 | 3/3/3 | 1/0/0 | 0 | 3/3 | Reação antecipada e ataque. intacto, 6B 0 e 1 usados | 0 |
| H1 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H2 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H3 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H4 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H5 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H6 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H7 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| H8 | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Entrada tardia na R1. intacto, sem consumo | 0 |
| V | 1 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, sem consumo | 0 |
| B | 4 | 1/1/1 | 0/0/0 | 0 | 1/1 | Sem alteração de recursos. intacto, 6B próprio preservado | 0 |
| G | 4 | 2/2/2 | 0/0/0 | 0 | 2/2 | Sem alteração de recursos. intacto, sem consumo | 0 |
| W1 | 1 | 3/3/3 | 0/1/1 | 0 | 2/2 | Dois ataques naturais. intacto em B7, uma ação em R2 e outra em R3 | 0 |
| W2 | 1 | 3/3/3 | 0/0/0 | 0 | 3/3 | Sem alteração de recursos. intacto, sem consumo | 0 |

J1 e J2 começaram com [8,7,6,5,3,2]. Os valores finais de J1 foram [0,7,6,5,3,2]. J2 conservou os valores originais, com dois índices consumidos. O conjunto individual de B permaneceu [5,6,4,3]. O Aberto [4,1,1,1,1,1] e o Secreto [2,3,4,5,6,1] permaneceram separados, na versão 1, sem consumo. Os valores são sintéticos e a leitura conjunta foi reservada ao Xerife. Nenhum débito do conjunto foi atribuído individualmente aos NPCs. Fadiga, condições e usos de habilidades não tiveram alteração. H1–H8, V, B, G e W2 não tiveram consumo nem perda de vitalidade. Os dois acertos contra W1 ainda aguardavam decisão de consequência ao fechar B7. [Verificação final](evidencias-b724fd39/balanco-3.log)

## Compatibilidade histórica de gravação entre mapas

**Aprovada para o contrato de cena exercitado.** Foram extraídos 109 arquivos de `dist` da tag local `v1.4.8`, commit `cc11a182e1e154d9a8141c094dae6c1abf3593b4`. A configuração Supabase foi substituída pela configuração de laboratório. Dois perfis Tauri executaram os frontends histórico e atual no mesmo tipo de executável de teste. O roteiro injetado no WebView histórico montou o estado local do Xerife a partir de uma leitura real e chamou a função original `OS.flushMesaSceneRemoteSave`. O alcance é a coexistência das escritas e leituras nesse fluxo. A instalação pública foi conferida em disco, sem executá-la. [Hashes das fontes](evidencias-b724fd39/historico.tsv) · [Adesão das mesas](evidencias-b724fd39/controle.log) · [Duas sessões de compatibilidade](evidencias-b724fd39/compat-1.log)

| Verificação | Evidência |
|---|---|
| Nunca aderente | A mesa de controle tinha três tokens para duas instâncias. O salvamento 1.4.8 retornou verdadeiro e a releitura confirmou versão 1, posição 0 de W1 ferida e W2 intacto. |
| Aderente, operação da candidata | X confirmou o acerto de J1 `883c3327-a847-4672-adbe-c9eba86a8b73` contra W1. O fluxo COM-19 passou por `gravar_cena_6b`. A versão da cena passou de 0 para 1. |
| Mina → Pátio → Mina | A leitura em cada mapa devolveu o mesmo UUID de W1 e ferida [0]. W2 manteve UUID distinto e nenhuma ferida. A versão permaneceu 1. |
| Conflito e isolamento | A candidata recebeu HTTP 409 / PT409 ao tentar gravar a versão 0. Incluir W2 na atualização de W1 a partir do Pátio, onde W2 não tem token, retornou HTTP 403 / 42501. |
| Escritas históricas na mesa aderente | A tentativa com a fotografia anterior e a alteração de W2 receberam HTTP 409. A função histórica retornou falso em ambas. As releituras conservaram a cena. |
| Replay da candidata | A confirmação `8aa044c2-678b-4d61-8063-dabcba53bc0a` devolveu o mesmo recibo. Há um único recibo de cena e um ferimento de W1, refletido nos dois tokens. O registro anterior de J1 continuou distinto. |

[Estado após compatibilidade](evidencias-b724fd39/banco-compat.json) · [Recibos de cena](evidencias-b724fd39/recibos-cena.json) · [Status dos 16 tokens](evidencias-b724fd39/status-final.json) · [Histórico completo](evidencias-b724fd39/recibos-compat.json)

## Ocorrências e limites da execução

- Na inicialização, o socket do PostgreSQL ainda não estava pronto. A instalação prosseguiu após `pg_isready`. A primeira criação da mesa recebeu 23503 por ausência dos usuários sintéticos no banco do jogo. O preparo vinculou as três identidades locais antes da abertura.
- A primeira passagem do diário recebeu o PT409 de intenção no campo de erro do canal persistente. O coletor passou a ler esse campo. A tentativa de tiro antes do reconhecimento da procedência também recebeu PT409. X reconheceu o item pelo contrato existente antes do disparo. Essas tentativas recusadas estão nos registros brutos, fora das 62 etapas conciliadas. Não foi recuperado o UUID da tentativa recusada de tiro. A mesma partida prosseguiu sem reinício. [Primeira passagem](evidencias-b724fd39/jornada-1.log) · [Segunda](evidencias-b724fd39/jornada-2.log) · [Continuação](evidencias-b724fd39/jornada-3.log)
- A primeira extração histórica encontrou nomes com acentos escapados pelo Git. A repetição usou `core.quotepath=false` somente naquele comando. A primeira comparação de resultados não recompunha os metadados da RPC. O verificador passou a conferir também o estado confirmado, o UUID e o horário do registro. A verificação final incluiu a correspondência individual de todos os recibos. [Comparação inicial](evidencias-b724fd39/balanco-1.log) · [Execuções e códigos](evidencias-b724fd39/execucoes.tsv) · [Roteiros](evidencias-b724fd39/roteiros/)
- Não houve alteração de produto, SQL, frontend distribuído, atualizador ou regras. As correções foram restritas à condução e à coleta de evidência. Não se repetiram as suítes gerais. Os horários dos registros estão em UTC, correspondentes à noite de 11/12 em São Paulo.

## Encerramento

Foram removidos os cinco contêineres, a rede interna e o volume etiquetados, os dois diretórios exclusivos de AppData e a raiz temporária com cinco perfis e o build. Restaram zero processos do laboratório. Os inventários gerais passaram de 215 para 213 processos. Os dois contêineres, quatro redes e 45 volumes externos conservaram suas identidades. A versão pública 1.4.8 manteve o SHA-256 `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`. [Antes](evidencias-b724fd39/docker-inicial.json) · [Depois](evidencias-b724fd39/docker-final.json) · [Comparação](evidencias-b724fd39/limpeza-docker.log) · [Instalação e processos](evidencias-b724fd39/limpeza-perfis-publica.json) · [Remoção local](evidencias-b724fd39/limpeza-workspace.json)

Não há pendência material nos dois critérios de fechamento. A autorização local termina nesta entrega. O **GO técnico** limita-se à preparação futura. A distribuição permanece bloqueada. Não se iniciou a preparação da versão nem a COM-25.

[Manifesto do fechamento](evidencias-b724fd39/manifesto-sha256.tsv) · [Manifesto da candidata](../com21-operacoes-transacionais/manifesto-sha256.tsv)
