# Matriz operacional · complementação R1

Linha anterior mantida em 18-matriz-operacional.md. As 68 classificações de subcasos DB2 e as 57 entradas estão em 19-diagnostico-e-rastreabilidade.tsv. As contagens de resultados emitidos pelos testes não são contagens de aprovações. O quadro abaixo classifica o requisito completo de cada controle R1. Os detalhes limitam o alcance das provas.

| Controle | DB2 | Resultado | Evidência e lacuna |
|---|---|---|---|
| R1.1 | 1, 13, 14 | REPROVADO | Referências e linha 45 conferidas. A disponibilidade do runtime não se sustentou durante a execução |
| R1.2 | 1–14 | APROVADO | 125 linhas classificadas e cotejadas. Lacunas focais reproduzidas antes das correções |
| R1.3 | 2, 9, 13 | INCONCLUSIVO | Medicina e nome com perda de resposta verificados. Faltou repetir todas as perícias e regimes com as novas barreiras |
| R1.4 | 3, 9 | INCONCLUSIVO | Pares de modelo, mesa e notas. Demais contratos de relação sem reensaio integral na fronteira final |
| R1.5 | 4, 9, 11 | INCONCLUSIVO | Sessões e perfil em dominio. Cadastro e expiração na linha anterior. Não esgotadas alterações de identidade e revogações |
| R1.6 | 4, 9, 14 | REPROVADO | Mesmo slot e extensão ainda bloqueiam substituição de mapa. Cadeia nova sem prova física |
| R1.7 | 10 | REPROVADO | Declaração de objetos limitada ao catálogo, sem comprovar o serviço. Verificação de contexto parcial |
| R1.8 | 9, 11 | INCONCLUSIVO | Catálogo de instalação, 80 assinaturas e negativas de domínio. Falta auditoria de fim, trajetos de arquivos e verificação completa por papel |
| R1.9 | 9, 12 | INCONCLUSIVO | Retirada, reentrada e sinal mínimo exercitados. Faltaram combinações de sessão, serviço e papel |
| R1.10 | 13, 14 | INCONCLUSIVO | Execução por componentes interrompida. Ensaios consolidados e regressão final não executados |

## Subcasos depois da instalação

| Caso | Resultado | Constatação |
|---|---|---|
| R1.3a | APROVADO | Ficha vinculada nova, medicina de 0 a 10, segundo d12, nome e história preservados, selo em 10→9 |
| R1.3b | APROVADO | Tentativa de alterar vetor recusada, duplicata sem primeiro dado rejeitada pelo leitor, confirmação perdida e repetição sem segunda escrita |
| R1.3c | NÃO EXECUTADO | Corrida de edição nas 21 perícias e regimes de regimes.txt |
| R1.4a | APROVADO | Modelo homônimo, jogador intacto, mesa por UUID, mestre preservado, recusa de terceiros e de CAS antigo |
| R1.4b | APROVADO | Pastas e filhos homônimos, pai incorreto, disputa entre edições e remoção explícita |
| R1.4c | NÃO EXECUTADO | A11 de visibilidade e regressão completa de NPCs, cena, mapas, tokens e sessão |
| R1.5a | APROVADO | Sessão antiga renovada sem licença, atual renovada com escrita, logout, perfil próprio e troca de conta |
| R1.5b | NÃO EXECUTADO | Matriz de expiração e revogação em cada comando novo |
| R1.7a | APROVADO | Alteração isolada de campos assinados e fotografia truncada recusadas |
| R1.7b | NÃO EXECUTADO | Mudança real de geração, serviço antigo, cache fora de ordem e degradação do catálogo |
| R1.8a | APROVADO | Delta de instalação, assinaturas antigas, RLS e colunas no alcance do auditor |
| R1.8b | NÃO EXECUTADO | Auditoria de fim e regressões após arquivos |
| R1.9a | APROVADO | Conflito com retirada sob trava, evento negado, zero sinais para removido, um para vigente, contexto antigo rejeitado após reentrada |
| R1.10a | NÃO EXECUTADO | Segunda execução em clone limpo |

## Storage na fronteira nova

O cenário de objetos foi iniciado três vezes. Nenhuma execução chegou à primeira reserva confirmada. As operações de 18 executadas antes de 08 não contam como provas S01–S15. A classificação abaixo refere-se à execução dinâmica.

| ID | Operação | Resultado |
|---|---|---|
| S01 | Envio | NÃO EXECUTADO |
| S02 | Consulta autorizada | NÃO EXECUTADO |
| S03 | Terceiro | NÃO EXECUTADO |
| S04 | Substituição válida | NÃO EXECUTADO |
| S05 | Substituição concorrente | NÃO EXECUTADO |
| S06 | Corte no corpo do envio | NÃO EXECUTADO |
| S07 | Envio antes do vínculo | NÃO EXECUTADO |
| S08 | Confirmação e repetição | NÃO EXECUTADO |
| S09 | Revisão antiga | NÃO EXECUTADO |
| S10 | Revogação durante operação | NÃO EXECUTADO |
| S11 | Exclusão legítima | NÃO EXECUTADO |
| S12 | Exclusão indevida | NÃO EXECUTADO |
| S13 | Órfão identificado | NÃO EXECUTADO |
| S14 | Proteção de referenciado | NÃO EXECUTADO |
| S15 | Reinício com pendência | NÃO EXECUTADO |
