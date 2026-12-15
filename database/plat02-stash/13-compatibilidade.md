# DEP-01 • Compatibilidade e transição de formatos

**Não há evidência de convivência irrestrita de escritores antigos e novos.** A recomendação é exigir cliente compatível para retomar escrita compartilhada depois do corte. Trata-se de uma condição operacional proposta ao proprietário. Não existe aqui uma atualização compulsória implementada.

## Leitura da matriz

Atual significa as 39 migrações de referência com COM-22A encerrada. Completo significa as 39 mais as seis candidatas na ordem homologada. Futuro significa o código congelado, sem versão comercial definida. Cada classificação vale apenas para a operação especificada. “Prova” identifica execução anterior, “análise” descreve comportamento esperado pelo código e “lacuna” exige ensaio futuro. COMPATÍVEL COM RESTRIÇÕES não autoriza coexistência geral.

| Cliente | Backend e regime | Operação | Classificação | Fundamento e limite |
|---|---|---|---|---|
| 1.4.10 | Atual, tradicional, 6B ou COM-18 | Contratos existentes, sem PLAT-02 | COMPATÍVEL COM RESTRIÇÕES | Referência histórica da distribuição e COM-22A. Cliente sem estoque coletivo nem segundo slot. Não houve nova execução do instalado contra a base de 39. |
| 1.4.10 | Completo, sem provisionamento, qualquer regime | Leitura e gravação de representação histórica simples | COMPATÍVEL COM RESTRIÇÕES | RET-T08 preservou um d12 nos serializadores. Não prova todos os escritores nem toda edição de campo livre. |
| 1.4.10 | Completo, sem provisionamento | Usar perícia dupla em jogo, cálculo e evolução | INCOMPATÍVEL | O renderizador antigo não representa a segunda ocorrência. A validação de servidor não corrige o cálculo local. |
| 1.4.10 | Completo, com ou sem provisionamento | Substituir foto de ficha marcada omitindo segundo slot ou selo | RECUSA SEGURA | RET-T06/T08 e T06 demonstram a proteção no servidor. Pode impedir até o salvamento de uma nota. |
| 1.4.10 | Completo, mesa constituída, ficha marcada | Alterar apenas nome ou texto com mescla que mantenha o vetor | NÃO COMPROVADA | O resultado depende da rota, da base e das projeções de equipamento e 6B. Ensaiar em cada regime. |
| 1.4.10 | Completo, provisionado tradicional com ou sem 6B | Operar estoque e inventário pelo fluxo novo | INCOMPATÍVEL | Faltam painel, intenções e reconciliação. Não se presume que todo comando pessoal antigo falhe. |
| 1.4.10 | Completo, provisionado | Salvamento específico de equipamento divergente | RECUSA SEGURA | T08 com frontend web da tag. HTTP 409, nome e nove registros preservados. A causa desse 409 foi equipamento, não o selo. |
| 1.4.10 | Completo, COM-18 provisionada | Continuidade total de compra, oferta, ofício e mira pelo binário antigo | NÃO COMPROVADA | A existência da RPC não prova o contrato de escrita e a representação esperada. |
| 1.4.10 | Completo, pausa | Voltar ao inventário livre | INCOMPATÍVEL | A linha de controle persiste. Pausa mantém custódia e proteções. |
| Futuro | Atual, tradicional, 6B ou COM-18 | Visita e salvamento completos | NÃO COMPROVADA | T08 provou ausência de RPC por API. A descoberta no cliente tem condições adicionais e o backend não protege RET-01. |
| Futuro | Prefixo de uma a cinco candidatas | Uso durante aplicação parcial | NÃO COMPROVADA | A isolada recusou foto divergente e faltava inventário. Desde B pode existir resposta de formato válido sem B2, C ou RET-01. Não expor nenhum prefixo. |
| Futuro | Completo, sem provisionamento | Ficha vinculada e nome, sem estoque | COMPATÍVEL COM RESTRIÇÕES | T08 e correção D01. Preservar o escritor do regime anterior, com RET-01 ativo. |
| Futuro | Completo, tradicional provisionado sem 6B | Consulta, liberação, depósito, retirada e compra pessoal | COMPATÍVEL | T01, T02, HIST-02 com2112 e controles protegidos. Exige conexão, acesso e ficha elegível. |
| Futuro | Completo, tradicional com 6B | Salvamento de nome e projeção do cilindro | COMPATÍVEL COM RESTRIÇÕES | T08 após D01, S20 e B13. O protocolo do 6B permanece independente. |
| Futuro | Completo, COM-18 | Operações pessoais COM-21, oferta, custódia e salvamento | COMPATÍVEL COM RESTRIÇÕES | HIST-02 e T08. Respeitar reservas, vínculo e suspensão coletiva em combate. |
| Futuro | Completo, pausa | Campo livre e proteção pessoal | COMPATÍVEL COM RESTRIÇÕES | T08 e 10-escritores. Sem transferência coletiva. Não interpretar a pausa como desprovisionamento. |
| Mistos | Completo, mesma mesa, com ou sem provisão | Edição concorrente irrestrita | INCOMPATÍVEL | Escritor sem 2d12, divergência de projeção e ausência de fluxo pessoal compatível. Nenhum protocolo de negociação de versão foi demonstrado. |
| Mistos | Completo, mesma mesa | Consulta sem interação com dados novos | NÃO COMPROVADA | Mesmo um leitor pode acionar salvamento ou interpretar dados incorretamente. Não prometer modo somente leitura. |
| Futuro | Avulso, sem backend | Arquivo histórico simples e novo, rascunho, saída e reentrada | COMPATÍVEL COM RESTRIÇÕES | RET-T03 e T07 no WebView de desenvolvimento. Não cobrem o futuro instalador nem igualdade byte a byte após salvar. |
| 1.4.10 ou anterior | Avulso novo, inclusive retorno de versão | Abrir, editar e sobrescrever 2d12 | INCOMPATÍVEL | O servidor não intercepta arquivo local. Pode haver perda silenciosa. |

Referências de execução em [RET-01](09-retreino-representacao.md), [E2E-01](10-homologacao-e2e.md), [escritores](10-escritores.md) e [HIST-02](12-hist02-homologacao-historica.md). T08 usou o frontend web histórico em laboratório. Os controles de 1.4.8 e 1.4.9 por serializadores não certificam esses instaladores. A base auxiliar dos ensaios anteriores não substitui a reconstrução histórica em DEP-02.

## RET-01 é transversal

1. Um d12 antigo permanece nível 5. Um escalar d12 inequívoco pode ser lido. Não há prova para inferir um segundo dado perdido no passado. Não corrigir automaticamente por soma, nome ou nível presumido.
2. O nível 10 requer os booleanos verdadeiros de `-d12` e `-d12-2`, sem face adicional, e selo UUID v4 `-ret01`. A retirada conserva o selo e o segundo campo falso. Nova aquisição exige nova ocorrência. O selo não confere autoridade. Em uma ficha já marcada, até um nível abaixo de 10 pode rejeitar um escritor que omita o selo.
3. Em RET01-pericias.sql, ret01_guardar cobre INSERT e alteração de dados das fichas sem condicionar à linha do stash. Em mesas, compara data em npcs_mesa por mesaNpcId e em cena_ativa por instanceId. Listas reordenadas, remoções, IDs ausentes ou repetidos, remoção seguida de recriação e mudanças de forma do contêiner precisam de ensaios específicos. A função compara itens presentes na lista nova e não estabelece por si só garantia universal de identidade, de exclusão ou de autorização.
4. A tag v1.4.10 em mesaScreen.js, savePlayerInVisit, parte do instantâneo e mescla sobre a releitura por campo com CAS. Pode conservar chaves desconhecidas. Isso não ensina a interface a representar o par. Uma alteração em face conhecida pode gerar vetor contraditório. Substituições integrais por outros escritores podem omitir os dois campos. Por isso separar alteração de nome em ficha simples, em ficha marcada e em ficha esparsa com projeção de 6B ou equipamento.
5. No cliente congelado, storage.js coleta o selo e valida a hidratação. skill-progression.js valida o vetor, characterManager.js relê o original e utiliza Web Locks se disponíveis. mesaScreen.js compara o vetor e selo, preserva o literal de updated_at e o cilindro confirmado no ramo corrigido. O conflito de duas sessões de T02 reteve o rascunho. Não prometer mescla automática entre formatos.
6. T06 cobriu molde, NPC e cena com o cliente novo. T07 exercitou JSON, IPC Tauri e cópia física de ida e volta. O arquivo intermediário de 6.800 bytes coincidiu na reentrada. Após salvar houve normalização de campos vazios do cilindro. A prova não cobre um importador gráfico independente nem uma volta ao binário público. Preservar o original de cada avulsa, arquivo exportado e rascunho antes da conversão. Trabalhar em cópia e reabrir pelo mesmo cliente compatível. Documentos ambíguos ficam isolados para conciliação.
7. O servidor antigo não possui essas guardas. Uma gravação antecipada pelo cliente novo pode deixar dados que outro cliente antigo apaga. Ao voltar de versão, isolar os documentos novos inclusive NPCs, cenas e rascunhos, mesmo sem estoque provisionado. Não abrir o original no cliente velho para verificar compatibilidade.

## Descoberta do regime e decisão de corte

Em stash.js, readMode só aceita o caminho antigo se ler_stash e inventario falharem ambos com 404/PGRST202 identificando a função, não existir marca local de proteção e a releitura da mesa confirmar acesso e cargo. Erro de rede, negativa de permissão, uma única ausência, contrato incompleto ou proteção já conhecida impedem essa conclusão. Dois erros de cache ainda podem se parecer com servidor antigo em perfil novo. Conferir catálogo, propagação do cache e chamadas reais antes de liberar a visita. Não usar esse comportamento como detector de migração concluída.

Recomenda-se janela coordenada com clientes fechados e escrita suspensa até comprovar compatibilidade. Atualização obrigatória para escritores é requisito de retomada a deliberar, não recurso presente. Participantes ausentes, integrações, dispositivos secundários, MSI e instalações desconhecidas contam como cobertura não demonstrada. Se não for possível garantir contenção e retorno seguro, bloquear o corte e pedir decisão sobre um mecanismo específico. Não iniciar adesão como solução para o RET-01.
