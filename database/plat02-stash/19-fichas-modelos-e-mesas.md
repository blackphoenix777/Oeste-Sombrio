# 19 · Diagnóstico de fichas, modelos e relações

Os pontos de entrada foram localizados em homeScreen.js, mesaScreen.js, storage.js, mesaNotes.js e mesaMaps.js, no inventário de 16 e nas candidatas de 17 e 18. Uma tentativa no cliente antigo não demonstra autorização. A revisão usa também o efeito efetivo de RLS, o papel, as versões e os gatilhos herdados. A matriz 19-diagnostico-e-rastreabilidade.tsv indexa as 68 linhas originais e as 57 assinaturas separadamente. A linha de uma API indica o subcaso de referência mais próximo, inclusive quando a invocação individual ainda não tinha par em 18.

| Família e entrada anterior | Autoridade e efeito | Conflito e equivalência pretendida | Prova necessária |
|---|---|---|---|
| Fichas e Home, INSERT e UPDATE | Titular exato. Ficha e dados narrativos com atualização de nome e timestamp | criar_ficha e editar_ficha. Omissão preserva, nulo opcional permanece e remover exige lista disjunta. Sem mesclar uma foto do cliente | Leitura autorizada e externa, escrita concorrente, perda de resposta e selo |
| Perícias e progressão | Titular no mesmo escopo. Booleans por face e segunda ocorrência | progressao e guardas RET-01 com resumo da linha e trava | Recalcular as faces, conferir 10→9, indicação ausente em documento antigo e preservação nos demais campos |
| Modelos personalizados | Titular do objeto sem mesa. Homônimo de jogador não identifica a linha | criar_ficha, r1_modelo, editar_ficha e excluir_ficha. CAS da ficha, id e tipo. Manter o restante do documento | Edição autorizada com outro homônimo, tipo errado, papel errado e revisão antiga |
| Mesa e convite | Criação pelo autenticado, edição pelo mestre e entrada do convidado com código | criar_mesa, r1_mesa e cmd_entrar_na_mesa_por_codigo. Preservar código, participantes e mapas. Não expor edição de mestre | Recusar participante, recurso trocado, convite inválido e contexto anterior |
| Participantes e vínculos | Titular vincula ou desvincula jogador. Mestre ou próprio membro retira participação, exceto mestre | vinculo e retirar_membro sob trava. Revisão de autoridade e sinal mínimo derivados | Disputa com escrita de evento, retirada e reentrada com visita antiga |
| NPCs e cena | Mestre sobre coleção da própria mesa | entidade edita por mesaNpcId ou instanceId, exige versão de cena e usa salvar_cena_6b. Sem substituir coleção pelo cliente | Inclusão, alteração e remoção com recusa do jogador. Conteúdo de instância de combate reservado a R2 |
| Tokens | Mestre inclui, apaga e define visibilidade. Dono elegível movimenta | token com UUID, mapa e timestamp. cmd_definir_visibilidade_token conforme função histórica | Token de jogador, movimento e CAS. Recusa de visibilidade pelo participante |
| Mapas | Mestre e slot da mesa | cmd_gerenciar_mapas para mapa. Protocolo separado para os bytes. Regras de mapa ativo e sinais permanecem no banco | Adição e controle de acesso. Confirmar o mapa por UUID antes de escrever o vínculo |
| Notas | Somente mestre, árvore notas_mestre | r1_nota resolve UUID, pai e tipo. Revisão original de notas e revisão da mesa antes da alteração. Exclusão explícita de pasta inclui sua subárvore | Irmãos homônimos, edição concorrente, pai indevido e remoção com confirmação |
| Eventos e sessão narrativa | Participante registra mensagem autorizada. Início da sessão pelo mestre | registrar_evento e cmd_iniciar_nova_sessao_mesa. Efeitos derivados e sorteios permanecem no contrato original | Recusa de terceiro, escopo de leitura e replay do início sem repetir os efeitos |
| Perfil | Cadastro derivado de GoTrue. Somente o titular altera o nome de exibição | r1_perfil distingue nome, username e e-mail. Não expõe upsert nem alteração de identidade | Leitura independente do registro completo antes e depois, outro titular e revisão vencida |

## Dependências

A sincronização de orçamento, estado de dano, status numérico, equipamentos e entregas depende de R2. Não se aceitam números de combate fornecidos livremente. Descoberta de todos os contratos, revisão completa de outras passagens e rehomologação conjunta dependem de R3. A consulta de fotografia e os comandos novos se restringem a R1.


## Resultado por componente

As linhas da tabela indicam requisitos de equivalência. A matriz operacional de 19 separa os resultados novos dos históricos. Antes da correção, a alteração de nível de modelo retornou 22023 e o DML em mesa e perfil retornou 42501. A lista de campos de edição narrativa não autorizava nível, e a fronteira não oferecia as intenções de perfil e mesa necessárias. As notas exigiam identificação também no caminho de pastas. Acrescentaram-se intenções específicas em 09, sem abrir DML ao cliente.

Depois da instalação, a série dominio19 contém 44 registros. Foram conferidos o perfil, homônimos de tipos distintos, nome e nível de modelo, nome e descrição de mesa, notas aninhadas, preservação de irmão, corrida de CAS e retirada de membro concorrente. A progressão de medicina de zero até dez preservou o selo após voltar para nove. Uma resposta HTTP 200 de edição foi descartada pelo proxy e o reenvio com UUID original não mudou o resumo das relações monitoradas. A ausência de mutação em todos os sistemas externos não é inferível desse resumo.

Os pares de operações de 18 para vínculo, desvínculo, NPCs, cena, token, mapa e sessões foram executados antes das candidatas R1. Não se estende essa aprovação à fronteira posterior.
