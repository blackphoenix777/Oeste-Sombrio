# PLAT-02 · Matriz consolidada HIST-02

A [matriz 10](10-matriz.md) mantém a classificação de entrada. As 90 aprovações anteriores conservam as respectivas evidências e limites, inclusive os controles T01–T08 do [E2E-01](10-homologacao-e2e.md). A [HIST-02](12-hist02-homologacao-historica.md) substitui a classificação de S24, A2-18, B24 e B2-17 pelas [provas locais](12-evidencias.json) indicadas abaixo. A contagem é cumulativa.

| Recorte | APROVADO | REPROVADO | INCONCLUSIVO | NÃO EXECUTADO |
|---|---:|---:|---:|---:|
| S | 30 | 0 | 0 | 0 |
| A2 | 20 | 0 | 0 | 0 |
| B | 26 | 0 | 0 | 0 |
| B2 | 18 | 0 | 0 | 0 |
| Total | 94 | 0 | 0 | 0 |

| ID | Critério | Resultado | Evidência e alcance |
|---|---|---|---|
| S01 | Provisionamento | APROVADO | 07 · api, smoke · guarda de atestado, foto e adesão explícita |
| S02 | Liberação | APROVADO | 07 · api, rt · abertura com revisão |
| S03 | Bloqueio | APROVADO | 07 · api, race · bloqueio e ordem de chegada |
| S04 | Perfis e permissões | APROVADO | 07 · api · Auth, visitante, anônimo, membro, externo e Xerife |
| S05 | Depósito integral | APROVADO | 07 · api, ui · item integral |
| S06 | Retirada integral | APROVADO | 07 · api, ui · retorno e unicidade |
| S07 | Consulta bloqueada | APROVADO | 07 · api · acesso fechado |
| S08 | Última unidade | APROVADO | 07 · race · última unidade com sessões independentes |
| S09 | Simultaneidade | APROVADO | 07 · race · gravação e retirada paralelas |
| S10 | Repetição | APROVADO | 07 · api, flow3 · UUID, termos e repetição |
| S11 | Falha transacional | APROVADO | 07 · race, flow3 · reversões induzidas em transação |
| S12 | Resposta perdida | APROVADO | 07 · loss, flow3, interrupcao · antes e depois do commit |
| S13 | Atributos | APROVADO | 07 · flow3 · atributos, ida e volta |
| S14 | Munição | APROVADO | 07 · extra, six, aim · saldo, pilha, baixa e versão |
| S15 | Pilhas | APROVADO | 07 · extra, rider3 · divisão, fusão e conservação |
| S16 | Isolamento | APROVADO | 07 · extra, api · outra sala, autor e destino |
| S17 | Perda de autoridade | APROVADO | 07 · api, narr2, focus · ex-Xerife e removido |
| S18 | Reconexão | APROVADO | 07 · rt, sessoes · JWT renovado e socket novo |
| S19 | Sinais | APROVADO | 07 · rt, sessoes · revisão unitária e campos mínimos |
| S20 | Clientes antigos | APROVADO | hist e ccvis · serializadores das dez tags, gravação atual, recusa de foto antiga, carga e formato ambíguo no banco local. Controle focal adicional em RET-T05–T09 |
| S21 | Salvamento desatualizado | APROVADO | 07 · legacy, race, flow3 · conflito, foto obsoleta, UPSERT e saldo |
| S22 | Corrida de bloqueio | APROVADO | 07 · race · bloqueio antes e depois do movimento |
| S23 | COM-21 | APROVADO | 07 · legacy, flow3 · operações COM-21 e substitutos tradicionais, no recorte dos contratos |
| S24 | COM-22A | APROVADO | HIST-02 · security12, objects12, real · F1 e F2 originais, cadastro, sessão, Storage e sinais |
| S25 | Combate | APROVADO | 07 · api, extra, reload2 · suspensão e reservas |
| S26 | Ciclo de acesso | APROVADO | 07 · api, extra · fim narrativo, bloqueio e retorno |
| S27 | Migração e exclusões | APROVADO | 07 · extra, sequencia · reversão, exclusão e desvinculação recusadas |
| S28 | Histórico | APROVADO | 07 · api, extra · autoridade, paginação e limites |
| S29 | Interface e persistência | APROVADO | T01, T06, T07 · visitas autenticadas e persistência física |
| S30 | Contingência e regimes | APROVADO | 07 · flow3, api · pausa e proteções nos regimes do servidor. Controle focal adicional em RET-T05–T09 |
| A2-01 | Compra sem COM-18 | APROVADO | 07 · flow3 · compra, desconto e preço |
| A2-02 | Fabricação sem COM-18 | APROVADO | 07 · flow3 · fabricação e desfechos |
| A2-03 | Consumo sem COM-18 | APROVADO | 07 · flow3 · consumo e saldo |
| A2-04 | Modificação sem COM-18 | APROVADO | 07 · flow3 · alteração e conservação da carga |
| A2-05 | Economia | APROVADO | 07 · flow3, money · centavos, meio dia e pagamento |
| A2-06 | Emissão e procedência | APROVADO | 07 · flow3, scope2 · aquisição e identidade |
| A2-07 | Autorização do Xerife | APROVADO | 07 · flow3, narr2 · troca e autoaprovação |
| A2-08 | Idempotência e recibos | APROVADO | 07 · flow3, focus · desfecho e repetição |
| A2-09 | Atomicidade | APROVADO | 07 · flow3, race · rollback por etapa e sinais |
| A2-10 | Escritores antigos | APROVADO | 07 · legacy, flow3 · rejeições de escrita direta |
| A2-11 | Ofertas e entregas | APROVADO | 07 · flow3 · ofertas e entregas nos dois regimes |
| A2-12 | Concorrência | APROVADO | 07 · flow3, race · disputas independentes |
| A2-13 | Mesas COM-18 | APROVADO | 07 · legacy, flow3 · RPCs históricas e recusa paralela |
| A2-14 | Sem provisionamento | APROVADO | 07 · flow3 · controles sem adesão |
| A2-15 | Avulsas | APROVADO | 07 · flow3, legacy · avulsa SQL |
| A2-16 | Pausa | APROVADO | 07 · api, flow3 · pausa com proteção. Controle focal adicional em RET-T05–T09 |
| A2-17 | Confirmação online | APROVADO | 07 · sessoes, interrupcao · sessão real, perda e consulta |
| A2-18 | COM-22A | APROVADO | HIST-02 · privacy12, boundary12 · titularidade, isolamento de mesa, troca de Xerife e remoção |
| A2-19 | Contratos de integração | APROVADO | 07 · flow3, sessoes · assinaturas usadas por PostgREST e recibos |
| A2-20 | Base e candidatas | APROVADO | 07 · base, sequencia · integridade de arquivos e reversão das candidatas, sem atestar S24 |
| B01 | Painel coletivo | APROVADO | 07 · ui · diálogo e abas no Chrome |
| B02 | Consulta bloqueada | APROVADO | 07 · api, gm · estado e leitura restrita |
| B03 | Controle do Xerife | APROVADO | 07 · gm · bloquear e liberar como Xerife |
| B04 | Combate | APROVADO | 07 · api, extra · suspensão e fim do combate pelo servidor |
| B05 | Depósito e retirada | APROVADO | 07 · ui · duas mutações e releitura |
| B06 | Histórico | APROVADO | 07 · gm, api · histórico do Xerife e negativa de terceiros |
| B07 | Encerramento narrativo | APROVADO | 07 · gm, extra · encerramento narrativo |
| B08 | Autorizações | APROVADO | 07 · gm, narr2 · parecer vigente e negativas |
| B09 | Compras | APROVADO | 07 · flow3, sessoes · compra por RPC e releitura HTTP |
| B10 | Fabricação | APROVADO | 07 · flow3 · testes de ofício, falha e críticos |
| B11 | Consumo | APROVADO | 07 · flow3 · quantidade e esgotamento |
| B12 | Modificações | APROVADO | 07 · flow3 · alteração de atributo e versão |
| B13 | Munição e combate tradicional | APROVADO | positivo · CONSUMO e ATAQUE com 6B e sem COM-18, saldo 2 → 1, recibo, replay e rota paralela recusada. Complementa aim e loss de C. Controle focal adicional em RET-T05–T09 |
| B14 | Retirada, reposição, ofertas e entregas | APROVADO | 07 · flow3, legacy · ofertas, entregas, retirada e reposição |
| B15 | Precisão | APROVADO | 07 · ui, extra, flow3 · inteiro longo no decodificador, data literal e fração monetária |
| B16 | Idempotência e conciliação | APROVADO | 07 · interrupcao, revogacao, focus · reconsulta e arquivo por UUID |
| B17 | Offline | APROVADO | T03 · interrupção real, sem movimento otimista |
| B18 | Salvamentos | APROVADO | T02, T06 · CAS, rascunho, releitura e proteção da projeção |
| B19 | PLAT-03 | APROVADO | 07 · revogacao, PLAT-03 · guardas em repouso antes e depois do comprovante |
| B20 | Realtime | APROVADO | T01, T03 e T04 · dois clientes e par de controle externo |
| B21 | Reconexão e concorrência | APROVADO | T02–T04 · concorrência, retorno e renovação do JWT |
| B22 | Perda de autoridade | APROVADO | 07 · focus, revogacao · acesso perdido, registro preservado e arquivo explícito |
| B23 | Compatibilidade | APROVADO | T08 · regimes e cliente 1.4.10. Negativa segura do escritor incompatível |
| B24 | COM-21 e COM-22A | APROVADO | HIST-02 · com2112, security12 · custódia, compra, oferta, recibos e regimes |
| B25 | Visual e acessibilidade | APROVADO | ccvis · foco, teclado, Escape, nomes, estado anunciado e inspeção visual em duas larguras. Recorte do diálogo |
| B26 | Migrações e versão | APROVADO | 07 · Git · 39 blobs oficiais preservados e versão inalterada |
| B2-01 | Recarga tradicional | APROVADO | 07 · six, reload2 · fora de combate nos dois regimes e custo em combate |
| B2-02 | Progresso entre turnos | APROVADO | 07 · reload2 · três turnos, saldo liberado ao final |
| B2-03 | Interrupção e abandono | APROVADO | 07 · inc, abandon · incapacidade e abandono sem restauração |
| B2-04 | Autoridade narrativa | APROVADO | 07 · narr2 · negativa ao titular e antigo Xerife, parcelas e repetição |
| B2-05 | Mira e disparo | APROVADO | 07 · aim, loss · intenção, geração, bônus e perda. Rolagem principal local fora do contrato. Controle focal adicional em RET-T05–T09 |
| B2-06 | Ausência de dupla baixa | APROVADO | 07 · aim, six, loss · replay e recusa da rota paralela. Controle focal adicional em RET-T05–T09 |
| B2-07 | Profissão tradicional | APROVADO | RET-T01–T09 · dois d12 persistidos, retreino nos dois sentidos, dias preservados, 11 níveis pagos, rejeições e parecer único. Ver prof3, money, browser09 e server09 |
| B2-08 | Crédito e semana | APROVADO | 07 · money, focus · pareceres concorrentes, rollback e ordinal único. Controle focal adicional em RET-T05–T09 |
| B2-09 | Autoaprovação vedada | APROVADO | 07 · focus, narr2, flow3 · sem parecer próprio |
| B2-10 | Saques e recompensas | APROVADO | 07 · focus, flow3 · saque, emissão, entrega e recompensa |
| B2-11 | Montarias | APROVADO | 07 · rider3 · sela, barda, alforjes, retomada após versão obsoleta |
| B2-12 | Capacidade de recipientes | APROVADO | cap3, mount · projeção cheia, excesso, conservação, fusão e COM-21 no recorte do inventário 08 |
| B2-13 | Linhagem de pilhas | APROVADO | 07 · rider3 · pedido de origem, derivado e soma |
| B2-14 | Acessórios e armas sem carga | APROVADO | 07 · scope2, focus · acoplamento, recusa e catálogo sem carga no recorte |
| B2-15 | Escritores históricos | APROVADO | T06–T08 · controladores, histórico e regressão D01 |
| B2-16 | Salvamentos e conciliação | APROVADO | T02, T03 e T05 · UUID, troca de conta e barreira PLAT-03 |
| B2-17 | Segurança e privilégios | APROVADO | HIST-02 · security12, privacy12, boundary12, rev e absent · ACLs, segredo de recibos e acesso revogado |
| B2-18 | Base oficial | APROVADO | 07 · Git · árvore oficial inalterada |
