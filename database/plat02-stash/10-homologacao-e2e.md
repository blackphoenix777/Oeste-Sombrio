# PLAT-02 · 10 · Homologação integrada E2E-01

15/12/2026 · horário de Brasília · execução local, exclusivamente sintética.

**E2E-01 — GO no recorte funcional.** Os oito critérios prioritários passaram nas condições descritas. A [matriz consolidada](10-matriz.md) registra 90 aprovações e quatro resultados inconclusivos em 94 critérios. Nenhum reprovado ou não executado na classificação consolidada.

**Encerramento integral da PLAT-02 — NO-GO.** HIST-01 permanece aberto. Não há liberação de implantação, ativação, merge ou publicação.

## Identidade e alcance

- Branch `feature/plat02-stash-backend`, worktree `plat02-stash-backend/Oeste-Sombrio`.
- RET-01 `3cdc919ecd56055e50080dc5853a8bd7760c5b18`. Entrada documental `2b376df8303cc77ef42126a6564e98e05232322c`. As 95 entradas do manifesto 09 conferiram nos blobs e no checkout, considerando a convenção de fim de linha. SHA-256 do manifesto `99220daafef32ac891c8eb00cc16bb6f2d20e46e4281ee8c49e635c8dd895575`.
- Main de referência `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`. Árvore oficial `58cebb071ae983dd8aec703192e025487041c472` com 39 migrações. Versão pública 1.4.10. Correção local em `d83387f4fbb6d4e0b07b16b1a5aaeb38ce5c7d6c`.
- Os relatórios, matrizes, inventários, manifestos, evidências e roteiros 07, 08 e 09 orientaram o recorte. As 82 aprovações anteriores permanecem no alcance original. DEC-PLAT02-01 a 15 e RET-01 preservados. O débito de munição e mira permanece transacional. As rolagens principais de ataque e dano são locais.

## Laboratório

Docker Desktop, contexto desktop-linux pelo pipe local, Engine 29.1.3. A listagem comum tinha dois contêineres parados. O terceiro contabilizado pelo Engine apareceu no inventário detalhado como serviço de depuração do próprio Docker Desktop, imagem `docker/desktop-docker-debug-service:0.0.45`. Nenhum deles foi usado.

Uma rede de teste rotulada `plat02e2e-8b25b915`. Serviços locais iniciados em sequência com imagens já disponíveis, limite de 1,5 CPU por contêiner, portas publicadas só em 127.0.0.1.

| Serviço | Versão | Porta | Limite em MiB |
|---|---|---:|---:|
| PostgreSQL Supabase | 17.12.0.000 | 56381 | 640 |
| Auth | 2.199.0 | 56382 | 120 |
| PostgREST | 14.18 | 56383 | 120 |
| Realtime | 2.177.1 | 56384 | 360 |

O proxy local em 56999 serviu a aplicação, substituiu a configuração de conexão apenas em memória e encaminhou HTTP e WebSocket para o laboratório. O cliente utilizou tokens de contas criadas por Auth. As sessões de navegador usaram contextos independentes, política de origem local e bloqueio de destinos externos. O proxy interrompeu conexões e reteve respostas nos cenários de falha. O conteúdo de sucesso veio dos serviços reais.

O host tinha cerca de 8 GiB. Na preparação havia 870008 KiB físicos e 5469208 KiB virtuais disponíveis. Compilação offline limitada a um trabalho. Durante a compilação a leitura física chegou a 215772 KiB. O avanço dos ensaios aguardou recuperação para 1932404 KiB e nova leitura de 2135772 KiB. As visitas simultâneas ficaram restritas ao necessário. O limiar preventivo de abertura dos lotes de navegador foi de 750000 KiB livres.

A preparação sintética reaproveitou o procedimento anterior, inclusive wal2json e a separação das guardas históricas. As tentativas com F1 e F2 ficaram contidas por savepoints. Os efeitos auxiliares de ACL não demonstram equivalência histórica. Sem repair ou registros artificiais. As candidatas A, A2, B, B2, C e RET-01 foram ensaiadas com rollback e aplicação no laboratório. Nove relações publicadas e quatro políticas de fichas. O ensaio de RET-01 preservou o resumo dos contratos e não detectou EXECUTE dos três papéis verificados nos helpers privados. Nenhum acesso a Produção, backup real ou Homologação remota.

## Observações e critérios de aceitação

Os nomes em código remetem aos registros em [10-evidencias.json](10-evidencias.json). O roteiro usa cliques no login e nos painéis e chama controladores reais para navegação, gravação e manipulação das fichas. As visitas web ocorreram no Chrome. O ensaio Tauri é identificado separadamente.

- **T01 · Visitas** — `first`. Duas contas com JWT próprio entraram na mesma mesa. O titular carregou a ficha vinculada e consultou o depósito bloqueado. O Xerife liberou, bloqueou e liberou novamente. Uma unidade saiu de uma pilha de sete. A interface do Xerife mostrou a entrada e a retirada. O total de 31 foi preservado. Após a volta à mesa, seis unidades continuavam na origem, a unidade retirada ficou separada e não havia marcador pendente. O primeiro coletor de quadros não decodificava o envelope em vetor. Os controles posteriores de T03/T04 cobrem essa medição.
- **T02 · Concorrência** — `cas`. Duas sessões do titular e uma do Xerife. Uma resposta de leitura foi retida enquanto a outra sessão gravava. A gravação vencida retornou falso. O nome vencedor permaneceu no banco e o rascunho permaneceu no DOM e no armazenamento local. Após conciliação explícita houve nova gravação e depósito. A tentativa de restaurar o inventário anterior recebeu PT409. O caso foi repetido após a correção. O ensaio complementar `stale` confirmou a preservação do saldo de 799,80 após uma compra que partiu de 800,00.
- **T03 · Queda e retorno** — `second`. Corte dos sockets e bloqueio dos encaminhamentos ao backend. As duas telas entraram em reconexão. Nenhum movimento ou novo marcador, sete unidades na origem e rascunho local. Reabertura do transporte, dois JWT renovados e quatro upgrades acumulados. Releitura do painel após reconexão, confirmação do rascunho no banco e um único movimento. O painel pôde exigir Atualizar ou nova abertura.
- **T04 · Privacidade** — `pares`, `second` e `rev`. O assinante autorizado e o externo confirmaram a inscrição e a extensão. Para a mesma operação, só o autorizado recebeu a revisão, inclusive após renovação. Repetição do pedido sem novo incremento. A RPC privada negou o externo. Nas interfaces, sinais de ambas as sessões contiveram apenas mesa_id e revisao. Os conteúdos vieram da releitura. Revogação real de vínculo, nova verificação de acesso, saída da visita, troca de conta e liberação tardia de uma resposta anterior sem reabrir a mesa. Alcance limitado aos eventos e janelas ensaiados.
- **T05 · Incerteza** — `fault`, `rev`, `absent` e `work`. Antes do envio ao PostgREST, interrupção seguida de consulta desconhecida e encerramento explícito ou repetição da mesma intenção. Depois da resposta 200, descarte antes de chegar ao navegador e recuperação por recibo. O transporte fez de duas a cinco tentativas por falha induzida, com um só UUID por intenção. A repetição não criou segunda baixa. Os pedidos de ofício passaram de pendentes a resolvidos. Na revogação com resposta em trânsito, outra conta não pôde arquivar a referência. O próprio autor recebeu apenas op e situacao e confirmou o arquivamento. A barreira PLAT-03 voltou a permitir a atualização. Sem comprovante, a referência e o bloqueio permaneceram, inclusive fora da mesa. Após restabelecer o vínculo sintético, foi possível consultar e encerrar a ausência no servidor. Nenhum marcador foi excluído para forçar o resultado.
- **T06 · RET-01** — `ret`, `work`, `extra`. Nível 5 com um d12, Profissão em 8 → 9 → 10 → 9, semanas 1, 2, 3 e fração de 0,5 dia. Segundo d12 e selo persistiram após sair e voltar no nível 10. A fotografia sem selo e sem a segunda face recebeu PT409. O teste do Xerife autenticado criou e alterou o molde remoto, a lista de NPCs e a cena. O par de d12 chegou à seleção de combate e à reação passiva. Conferência posterior da edição em banco. Em outra mesa, Profissão e fabricação foram submetidas pelos controladores e decididas pelo Xerife na interface. Uma semana remunerada e um dia de fabricação adicional. Os deltas em centavos são específicos do ensaio.

- **T07 · Tauri** — `native` e `roundtrip`. Cargo offline com lock preservado e um trabalho, perfil dev, 27 min 58 s. Binário local `app.exe` SHA-256 `9bfec87b698aa75d6fd08790150d0eff796962304388d348a53d6e98711b8768`, identificador `com.stefano.plat02e2e8b25b915`. WebView2 e arquivos separados, frontend do checkout servido no loopback, verificação do atualizador dirigida apenas ao loopback, sem pacote ou instalador. Dois pares de execuções reais, quatro saídas normais com código zero. Entre os processos o controlador gravou e recuperou a ficha física com dois d12 e o rascunho. O documento plano antigo com um d12 foi interpretado como nível 5. Tentativa de substituir a ficha dupla por essa representação foi recusada. A nova cópia abriu no nível 10. A mesma aplicação conseguiu entrar na mesa e carregar a ficha vinculada correta de nível 8.

  Importação e exportação foram verificadas pelo contrato JSON, IPC nativo e cópia física para fora e de volta à pasta de personagens. Não há fluxo gráfico separado de importação/exportação de fichas identificado no recorte. Arquivo intermediário com 6.800 bytes e SHA-256 `c6eba62daa17b122c264150fb454ee610ac3ecbb15ced7ab5db83016ffb96a69`, idêntico byte a byte na reentrada. Depois de abrir e salvar, a comparação de `data` detectou normalização de texto vazio para "0" em `chamber-0` até `chamber-5` e em `originalChambers`. Nenhum outro campo de dados mudou. O ensaio comprova a preservação das faces e a leitura do formato histórico. Não comprova igualdade binária após regravação.

- **T08 · Compatibilidade** — `pre`, `partial`, `regimes`, `old`, `first`. Base anterior com leitura de ficha e mesa e RPC ausente PGRST202. A isolada permitiu leitura, recusou a foto antiga com PT409 e não tinha a RPC de inventário. As provas dessas duas fases foram por API. Com as seis candidatas ocorreram visitas com e sem 6B, COM-18, ausência de provisionamento e pausa com proteção. O frontend web da tag local v1.4.10, revisão `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, abriu a ficha sem mostrar o segundo slot e recebeu 409 por divergência de equipamento ao salvar. O nome antigo, os nove registros, o selo e a multiplicidade foram preservados. A prova isolada de remoção do selo está em T06. Os controles de serializadores de 1.4.8–1.4.10 permanecem nos relatórios anteriores. Não houve reinstalação dessas versões.

## Defeito e recuperação

**E2E-D01 · Corrigido.** Em uma ficha esparsa, o formulário materializava marcações, listas vazias e valores iniciais, convertia os valores originais de números em texto e incluía o modo de edição. Mesmo ao mudar apenas o nome, a escrita conflitou com a guarda do 6B individual em mesa tradicional e COM-18. HTTP 409, mensagem “Mesa aderiu ao protocolo do 6B”. O mesmo ensaio salvou normalmente na mesa sem provisionamento e na pausa sem 6B.

A correção em `dist/js/mesaScreen.js`, função `savePlayerInVisit`, mantém a projeção remota dos campos de cilindro no salvamento geral quando há protocolo confirmado na mesa, ficha de jogador e câmaras originais. Preserva o CAS e as operações especializadas. A guarda SQL permaneceu intacta. Após a correção, as quatro visitas salvaram o nome. O resultado de `campos_cilindro` antes e depois foi idêntico nos dois regimes afetados. Tentativa independente de alteração direta recebeu PT409. Regressões de CAS e retreino repetidas. O controle `stale` confirmou que o campo livre de uma fotografia antiga pôde ser gravado sem desfazer compra, depósito, saldo ou carga. A tentativa direta de restaurar saldo e a de alterar carga foram recusadas separadamente com PT409. [Inventário de escritores](10-escritores.md).

**Ajustes do ensaio.** O bloqueio de DNS passou a excluir o endereço numérico de loopback. O observador passou a interpretar também quadros em vetor. A interrupção foi mantida durante as retentativas do transporte. Os testes distinguiram a consulta de recibo pessoal da coletiva, aguardaram a releitura do painel e o encerramento da visita anterior antes de reutilizar a porta do proxy. As execuções de diagnóstico que pararam nesses pontos não contam como aprovações.

**Recuperação para o usuário.** Na recusa por incompatibilidade, manter o rascunho, usar cliente compatível, reler a ficha e reaplicar campos livres após revisão. Não converter inventário ambíguo nem descartar selos. Em caso de incerteza, consultar o mesmo UUID. Sem acesso e sem comprovante, manter a barreira até conciliação autorizada.

## Pendência HIST-01

S24, A2-18, B24 e B2-17 continuam **INCONCLUSIVOS**. Faltam definições e privilégios de origem suficientes para reproduzir a pré-história legítima das guardas F1/F2. Os relatórios 08 e 09 registram o limite. Uma nova fonte estrutural legítima e autorização própria para sua obtenção seriam necessárias. A preparação auxiliar não encerra essa dependência.

## Encerramento do laboratório

Serviços iniciados entre 10h40 e 10h42. Último par de execuções nativas concluído por volta das 11h06. Antes da parada, os quatro serviços estavam em execução sem OOM ou reinícios registrados. Encerramento normal com espera sem limite de força. Remoção restrita aos contêineres verificados pelo nome, rótulo, montagens e rede, seus volumes descartáveis e a rede da execução. Às 11h08, comparação por identificadores com o inventário anterior confirmou dois contêineres visíveis, quatro redes, 45 volumes e dez referências de imagens listadas, além da preservação do serviço interno.

Às 11h09, nenhum ouvinte nas cinco portas do laboratório. Processo nativo e perfil WebView2 encerrados. Remoção conferida do diretório temporário, credenciais sintéticas e das duas pastas específicas de dados e logs do identificador de teste. O banco sintético foi descartado com o laboratório. Nenhuma remoção global, restauração ou alteração da instalação oficial.

## Rastreabilidade

- Roteiros locais em [tests/plat02/e2e](../../tests/plat02/e2e/README.md), commit `11003aa0791881ccf6a56071c6282add25467c58`. O relatório e as evidências pertencem ao commit documental seguinte, identificável por `git log -1 -- database/plat02-stash/10-homologacao-e2e.md`.
- [Manifesto SHA-256](10-manifesto-sha256.tsv) calculado sobre os blobs Git, sem autorreferência. Preserva a lista de referência do manifesto 09, recalcula os hashes da revisão local e inclui o próprio 09, os novos roteiros e os documentos 10.
- [Evidências sanitizadas](10-evidencias.json) com horários em UTC, imagens, leituras de memória, resumos dos ensaios, controles pareados, incidente e limpeza. Os hashes individuais identificam os registros de origem anteriores à consolidação. A validação do pacote entregue usa o manifesto 10.
