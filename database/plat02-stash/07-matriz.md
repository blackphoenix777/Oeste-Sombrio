# PLAT-02 • Matriz funcional consolidada do Bloco C

A leitura é por contrato. Cada linha indica o alcance exercitado e a chave do [registro sanitizado](07-evidencias.json). Nomes de módulos SQL em registros têm o sufixo `-results`. “PG” indica uma sessão no PostgreSQL local com papéis de teste. “sem18” e “com18” identificam as duas configurações de mesa. As linhas reutilizam evidências comuns. Não somar as linhas de execução como se fossem casos distintos.

As definições de [03](03-homologacao-backend.md), [04](04-continuidade-inventario.md) e [06](06-continuidade-funcional.md) permanecem históricas. Aqui os resultados são posteriores à correção e limitados à base sintética. Os critérios B de operação cobrem o contrato funcional indicado. A comprovação de toda a visita de interface fica em S29 e nos critérios de integração. A classificação INCONCLUSIVO inclui controles positivos parciais. Não há aprovação por inspeção estática.

| Grupo | APROVADO | REPROVADO | INCONCLUSIVO | NÃO EXECUTADO |
|---|---:|---:|---:|---:|
| S | 27 | 0 | 3 | 0 |
| A2 | 19 | 0 | 1 | 0 |
| B | 18 | 0 | 8 | 0 |
| B2 | 13 | 0 | 5 | 0 |
| Total | 77 | 0 | 17 | 0 |

| ID | Critério | Resultado | Prova ou limite |
|---|---|---|---|
| S01 | Provisionamento | APROVADO | api, smoke · guarda de atestado, foto e adesão explícita |
| S02 | Liberação | APROVADO | api, rt · abertura com revisão |
| S03 | Bloqueio | APROVADO | api, race · bloqueio e ordem de chegada |
| S04 | Perfis e permissões | APROVADO | api · Auth, visitante, anônimo, membro, externo e Xerife |
| S05 | Depósito integral | APROVADO | api, ui · item integral |
| S06 | Retirada integral | APROVADO | api, ui · retorno e unicidade |
| S07 | Consulta bloqueada | APROVADO | api · acesso fechado |
| S08 | Última unidade | APROVADO | race · última unidade com sessões independentes |
| S09 | Simultaneidade | APROVADO | race · gravação e retirada paralelas |
| S10 | Repetição | APROVADO | api, flow3 · UUID, termos e repetição |
| S11 | Falha transacional | APROVADO | race, flow3 · reversões induzidas em transação |
| S12 | Resposta perdida | APROVADO | loss, flow3, interrupcao · antes e depois do commit |
| S13 | Atributos | APROVADO | flow3 · atributos, ida e volta |
| S14 | Munição | APROVADO | extra, six, aim · saldo, pilha, baixa e versão |
| S15 | Pilhas | APROVADO | extra, rider3 · divisão, fusão e conservação |
| S16 | Isolamento | APROVADO | extra, api · outra sala, autor e destino |
| S17 | Perda de autoridade | APROVADO | api, narr2, focus · ex-Xerife e removido |
| S18 | Reconexão | APROVADO | rt, sessoes · JWT renovado e socket novo |
| S19 | Sinais | APROVADO | rt, sessoes · revisão unitária e campos mínimos |
| S20 | Clientes antigos | INCONCLUSIVO | legacy · snapshots recusados e CAS atual aceito. Sem cobertura de todos os clientes antigos |
| S21 | Salvamento desatualizado | APROVADO | legacy, race, flow3 · conflito, foto obsoleta, UPSERT e saldo |
| S22 | Corrida de bloqueio | APROVADO | race · bloqueio antes e depois do movimento |
| S23 | COM-21 | APROVADO | legacy, flow3 · operações COM-21 e substitutos tradicionais, no recorte dos contratos |
| S24 | COM-22A | INCONCLUSIVO | base.guardas · F1/F2 divergiram na pré-história sintética |
| S25 | Combate | APROVADO | api, extra, reload2 · suspensão e reservas |
| S26 | Ciclo de acesso | APROVADO | api, extra · fim narrativo, bloqueio e retorno |
| S27 | Migração e exclusões | APROVADO | extra, sequencia · reversão, exclusão e desvinculação recusadas |
| S28 | Histórico | APROVADO | api, extra · autoridade, paginação e limites |
| S29 | Interface e persistência | INCONCLUSIVO | ui, persistencia · integração por módulos. Falta visita completa com sincronização da ficha |
| S30 | Contingência e regimes | APROVADO | flow3, api · pausa e proteções nos regimes do servidor |
| A2-01 | Compra sem COM-18 | APROVADO | flow3 · compra, desconto e preço |
| A2-02 | Fabricação sem COM-18 | APROVADO | flow3 · fabricação e desfechos |
| A2-03 | Consumo sem COM-18 | APROVADO | flow3 · consumo e saldo |
| A2-04 | Modificação sem COM-18 | APROVADO | flow3 · alteração e conservação da carga |
| A2-05 | Economia | APROVADO | flow3, money · centavos, meio dia e pagamento |
| A2-06 | Emissão e procedência | APROVADO | flow3, scope2 · aquisição e identidade |
| A2-07 | Autorização do Xerife | APROVADO | flow3, narr2 · troca e autoaprovação |
| A2-08 | Idempotência e recibos | APROVADO | flow3, focus · desfecho e repetição |
| A2-09 | Atomicidade | APROVADO | flow3, race · rollback por etapa e sinais |
| A2-10 | Escritores antigos | APROVADO | legacy, flow3 · rejeições de escrita direta |
| A2-11 | Ofertas e entregas | APROVADO | flow3 · ofertas e entregas nos dois regimes |
| A2-12 | Concorrência | APROVADO | flow3, race · disputas independentes |
| A2-13 | Mesas COM-18 | APROVADO | legacy, flow3 · RPCs históricas e recusa paralela |
| A2-14 | Sem provisionamento | APROVADO | flow3 · controles sem adesão |
| A2-15 | Avulsas | APROVADO | flow3, legacy · avulsa SQL |
| A2-16 | Pausa | APROVADO | api, flow3 · pausa com proteção |
| A2-17 | Confirmação online | APROVADO | sessoes, interrupcao · sessão real, perda e consulta |
| A2-18 | COM-22A | INCONCLUSIVO | S24 · depende da mesma pré-história |
| A2-19 | Contratos de integração | APROVADO | flow3, sessoes · assinaturas usadas por PostgREST e recibos |
| A2-20 | Base e candidatas | APROVADO | base, sequencia · integridade de arquivos e reversão das candidatas, sem atestar S24 |
| B01 | Painel coletivo | APROVADO | ui · diálogo e abas no Chrome |
| B02 | Consulta bloqueada | APROVADO | api, gm · estado e leitura restrita |
| B03 | Controle do Xerife | APROVADO | gm · bloquear e liberar como Xerife |
| B04 | Combate | APROVADO | api, extra · suspensão e fim do combate pelo servidor |
| B05 | Depósito e retirada | APROVADO | ui · duas mutações e releitura |
| B06 | Histórico | APROVADO | gm, api · histórico do Xerife e negativa de terceiros |
| B07 | Encerramento narrativo | APROVADO | gm, extra · encerramento narrativo |
| B08 | Autorizações | APROVADO | gm, narr2 · parecer vigente e negativas |
| B09 | Compras | APROVADO | flow3, sessoes · compra por RPC e releitura HTTP |
| B10 | Fabricação | APROVADO | flow3 · testes de ofício, falha e críticos |
| B11 | Consumo | APROVADO | flow3 · quantidade e esgotamento |
| B12 | Modificações | APROVADO | flow3 · alteração de atributo e versão |
| B13 | Munição e combate tradicional | INCONCLUSIVO | aim, loss, six, reload2 · falta disparo positivo na rota 6B individual sem COM-18 |
| B14 | Retirada, reposição, ofertas e entregas | APROVADO | flow3, legacy · ofertas, entregas, retirada e reposição |
| B15 | Precisão | APROVADO | ui, extra, flow3 · inteiro longo no decodificador, data literal e fração monetária |
| B16 | Idempotência e conciliação | APROVADO | interrupcao, revogacao, focus · reconsulta e arquivo por UUID |
| B17 | Offline | INCONCLUSIVO | ui · eventos de navegador simulados, sem ciclo de queda do sistema |
| B18 | Salvamentos | INCONCLUSIVO | persistencia, race · conflito real no servidor e cliente sintético em separado |
| B19 | PLAT-03 | APROVADO | revogacao, PLAT-03 · guardas em repouso antes e depois do comprovante |
| B20 | Realtime | INCONCLUSIVO | sessoes, rt · sinais e releitura reais, sem ciclo de tela completa conectado ao canal |
| B21 | Reconexão e concorrência | INCONCLUSIVO | race, sessoes · reconexão e concorrência em ensaios separados |
| B22 | Perda de autoridade | APROVADO | focus, revogacao · acesso perdido, registro preservado e arquivo explícito |
| B23 | Compatibilidade | INCONCLUSIVO | S20, six, legacy · formatos históricos e clientes integrais pendentes |
| B24 | COM-21 e COM-22A | INCONCLUSIVO | S24 · controle de catálogo não prova a história |
| B25 | Visual e acessibilidade | INCONCLUSIVO | ui · Escape e diálogo, sem cobertura visual e teclado completos |
| B26 | Migrações e versão | APROVADO | Git · 39 blobs oficiais preservados e versão inalterada |
| B2-01 | Recarga tradicional | APROVADO | six, reload2 · fora de combate nos dois regimes e custo em combate |
| B2-02 | Progresso entre turnos | APROVADO | reload2 · três turnos, saldo liberado ao final |
| B2-03 | Interrupção e abandono | APROVADO | inc, abandon · incapacidade e abandono sem restauração |
| B2-04 | Autoridade narrativa | APROVADO | narr2 · negativa ao titular e antigo Xerife, parcelas e repetição |
| B2-05 | Mira e disparo | APROVADO | aim, loss · intenção, geração, bônus e perda. Rolagem principal local fora do contrato |
| B2-06 | Ausência de dupla baixa | APROVADO | aim, six, loss · replay e recusa da rota paralela |
| B2-07 | Profissão tradicional | INCONCLUSIVO | focus, gm · pagamento reproduzido e nome, tipo e valor do modificador conferidos. Origem narrativa não demonstrável só pela ficha |
| B2-08 | Crédito e semana | APROVADO | money, focus · pareceres concorrentes, rollback e ordinal único |
| B2-09 | Autoaprovação vedada | APROVADO | focus, narr2, flow3 · sem parecer próprio |
| B2-10 | Saques e recompensas | APROVADO | focus, flow3 · saque, emissão, entrega e recompensa |
| B2-11 | Montarias | APROVADO | rider3 · sela, barda, alforjes, retomada após versão obsoleta |
| B2-12 | Capacidade de recipientes | INCONCLUSIVO | rider3 · limites exatos e excesso por RPC. Falta cruzar todos os escritores históricos |
| B2-13 | Linhagem de pilhas | APROVADO | rider3 · pedido de origem, derivado e soma |
| B2-14 | Acessórios e armas sem carga | APROVADO | scope2, focus · acoplamento, recusa e catálogo sem carga no recorte |
| B2-15 | Escritores históricos | INCONCLUSIVO | legacy, flow3 · pendências de S20 e B13 |
| B2-16 | Salvamentos e conciliação | INCONCLUSIVO | persistencia, revogacao · comprovante e barreira. Falta salvamento integral em duas visitas reais |
| B2-17 | Segurança e privilégios | INCONCLUSIVO | acl, S24 · privilégios locais, pré-história pendente |
| B2-18 | Base oficial | APROVADO | Git · árvore oficial inalterada |
