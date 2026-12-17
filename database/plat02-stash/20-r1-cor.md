# PLAT-02 · DEP-03B.2-R1-COR · Revisão estática de 17/12/2026

**NO-GO.** Complemento experimental B04 em feature/plat02-stash-backend. A série 19 continua com R1.2 aprovado, R1.1, R1.6 e R1.7 reprovados e os seis demais inconclusivos. S01–S15 sem execução na fronteira nova. O replay histórico continua nulo. Nenhuma medição, recibo, banco ou instalação foi criado para esta revisão. Infraestrutura e homologação exigem autorizações distintas.

Base b0fe2424a95b55a7d1c3be98090b0ea11252986b. Manifesto 19 em bytes Git 5a985b6d083b2bc219ad95bbc3139f442ecba57f3dc5771b95812e59fcc55ba7. Os 28 registros fecham por commit, tamanho, identidade na base e SHA-256. Os quatro SQL fecham com componente.installed19.hashes. As séries históricas permanecem nas revisões próprias, inclusive erros. O índice 20-rastreabilidade.tsv complementa 19-diagnostico-e-rastreabilidade.tsv por origem. A coluna de prova indica a família futura, sem afirmar que cada ligação já tem teste completo. Permanecem 68 subcasos e 57 entradas, 28 pares anteriores e 29 sem par. Nada transferido para a fronteira COR.

## Conflito material de mapa

Em supabase/migrations/20261110184126_multiple_maps_private_storage.sql, validar_mapas_mesa (22, 38–40), gerenciar_mapas (169, 196) e as políticas restritivas de slots (222–226) vinculam mesa e slot ao nome físico. O caminho legado mapa.ext não constitui um segundo espaço livre por versão. Em experimentais-dep03b2/06-objetos.sql, objeto deriva slot_N.ext e validar_objeto (32–57) exige esse vínculo e rejeita UPDATE. dist/js/mesaMaps.js (28–30, 78, 165–180) usa storage_path ou URL, baixa o caminho e escreve no slot com upsert. Trocar só o sufixo de cache não cria outro objeto. O Storage privado conserva sua política de leitura. Em dist/js/storage.js (191–244) o retrato usa pasta do titular e URL pública. Não foi tornada privada a leitura pública histórica.

Dois PNG no mesmo slot apontam à mesma chave. Nenhum identificador aleatório por versão cabe nessa regra de mapa. 14-intencoes.sql recusa MESMO_SLOT_SEM_CHAVE_COMPATIVEL com PT409 antes de reservar. **mapa.S04 precisa ter sucesso e permanece bloqueado**. A variante GIF testa uma transição distinta. Uma evolução coordenada do formato, validação, políticas e leitores precisa de decisão própria. Até lá o código só admite chave de mapa compatível livre, sem garantia de unicidade perpétua após baixa. Não há upsert, troca artificial de formato, segundo slot, objeto temporário fora de política ou remoção antecipada. Para retratos a chave aleatória do servidor mantém a pasta do titular. Mudança em extensão igual deve funcionar ali e ainda exige prova.

## Revisão por problema

Arquivos SQL em database/plat02-stash/experimentais-dep03b2-r1-cor e testes em tests/plat02/dep03b2-r1-cor.

| Problema | Arquivo e símbolo | Alteração | Exigência futura e risco |
|---|---|---|---|
| R1.6 identidade e legado | 13-identidade.sql, chave, links, origem, referido e guardar_links | Canonização, cotejo de dono, bucket, UUID e versão. Percurso recursivo de fichas e mesas, inclusive NPC e cena | S04.legado, S04.compartilhado, S14 e corrida. Referências de outro sistema ou formato ambíguo impedem coleta segura |
| Troca sem perda | 14-intencoes.sql, r1_preparar, r1_vincular, exigir_medida | Reserva, versão anterior, revisão textual, atestado e CAS. apontar de 10 só dentro da transação final | S01–05, S07–09 e S15. Testar troca concorrente e referência intocada até o commit |
| Retirada e expiração | 14-intencoes.sql, r1_retirar, r1_retomar e renovar_retirada. 15-fronteira.sql, baixa, drenar, atestar_ausencia | Separação entre ticket, metadados, drenagem e ausência. Prazo renovável sobre o mesmo ticket, com novo recibo de comando | S06, S10–15. Sem garantia independente de drenagem ou de layout, permanece incerto |
| Bilhete e corrida com revogação | 15-fronteira.sql, autoridade_fisica, selar_bilhete, guardar_storage, entrada_arquivo | Prova de vínculo e revisões no consumo, inclusive A50. Mantém validar_objeto de 06 e reserva de 10 | S03, S09, S10, S12 e regressão de 18. Mudança lateral pode exigir novo diagnóstico |
| R1.7 catálogo e disponibilidade | 12-capacidades.sql, catalogo, capacidade, publicar_sinal, r1_descobrir, vigente, licenca e abrir. 15-fronteira.sql, estado | Contrato 2. Dependências seladas e sinais independentes sob trava. Habilitação sempre revalidada | D.*, pares e mudança efetiva de geração. Não há sonda qualificada instalada |
| Resposta perdida | transporte.cjs lost, cliente.cjs loss e dominio-cor.txt | Descarte no servidor intermediário e consulta por UUID com outra testemunha | S08 e variantes. Uma desconexão comum não demonstra commit |
| Evidência insuficiente | validar.cjs check e validate, adversarios.cjs, cenarios.cjs afterLock | Cotejo por operação, caso, execução, geração e fonte. Exige estado após desbloqueio | Rejeitar ausência, duplicidade, divergência, prova vazia, descarte incompleto e execução parcial. A independência dos produtores ainda requer auditoria |

## Adendo cronológico

Em tests/plat02/dep03b1/corte.txt, prepare precede o início do cronômetro. As linhas 41–58 medem a contenção anterior à posição 40. Os 14.684 ms de quarentena.elapsed correspondem a essa contenção. A duração do cadastro bem-sucedido é desconhecida. Retifica a atribuição em 19-evidencias.json e 19-riscos-e-pendencias.md sem editar esses arquivos. Em 17/12 UTC, fechado na época 29 desde 03h27min34s727, registro de limpeza às 03h39min48s419, parada registrada do banco às 03h50min17s310 e comparação de inventário confirmada às **03h53min23s489**. Isso não qualifica a recuperação do Desktop. Segundo a retificação do DIAG pelo proprietário, a tabela soma 11 inspeções demoradas e oito PIDs solicitantes distintos. Não se demonstrou causa das falhas iniciais nem detecção de malware.

## Limite do parecer

Inspeção de fontes e diffs, conferência de blobs, node --check dos nove módulos e das duas composições por concatenação independente, parser PowerShell do coletor e revisão lexical manual do SQL. Sem parser PostgreSQL local adequado identificado. Não se validaram resolução de nomes, execução PL/pgSQL, DDL, grants efetivos, ordenação real de gatilhos, RLS, desempenho, políticas de Storage ou nenhum fluxo funcional. Sem alterações nas decisões 01–15, P1–P7, F1/F2, B01–B03, mapa 14, RET-01, COM-18/21/22A ou PLAT-03. A continuidade dessas garantias depende das regressões. Sem autorização para R1-INFRA, R1-HOM, R2, R3, outras etapas ou produção.
