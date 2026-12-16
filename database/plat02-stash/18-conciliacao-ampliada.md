# 18 · Conciliação e recuperação

| Entrada | Semântica | Prova e limites |
|---|---|---|
| comprovante | Lê op e situação no livro novo por autor e mesa, inclusive sem contexto completo. Um terceiro recebe desconhecido | Confirmação após edição, terceiro, UUID ausente, rollback e corte ensaiados. Revogado com operação própria anterior ainda sem prova específica em DB2 |
| consultar | Repete a autorização corrente e chama db1api.consultar. Coletivo sem ficha, pessoal com ficha | Terminal coletivo e compra pessoal. A resposta pessoal repetida inclui repetido verdadeiro. A comparação exige os demais campos e o hash do estado intactos |
| prova_historica | Consulta mínima nos livros de equipamento, 6B ou painel por autor. Considera transição de automação e encerramento | Equipamento encerrado e livro inválido exercitados. Não homologada para todos os livros, autores e desfechos |
| terminal | Confirmação explícita, época em conciliação, licença, vínculo, trava e um dos cinco reconciliadores fixos | Coletivo exercitado duas vezes, confirmação ausente e fase errada recusadas. 6B, painel, pessoal e equipamento sem bateria completa |
| escritor | Mesma operação e mesmos termos sob licença retornam resposta armazenada. Divergência resulta em PT409 quando passa pelas validações anteriores | Replay de edição, movimento, compras, sessão, rolagem e ataque. Não é um reconciliador puro |

A passagem por transação combina o xid8, ator, operação, comando, escopo e argumentos no livro privado. O comprovante e os efeitos são gravados no mesmo commit. Uma tentativa antes de commit foi revertida. O teste conferiu igualdade do estado e situação desconhecida. Uma escrita já admitida atravessou a drenagem, teve comprovante e ficou inacessível para novas escritas com a época antiga. Os testes de perda de transporte antes e depois do commit na fundação são evidência separada. Não foram repetidos para cada contrato novo.

Um resultado desconhecido preserva a dúvida. Pendente não autoriza repetição com outro UUID. Um marcador de metadados não comprova existência física. Uma leitura de comprovante não chama a ação econômica. Se o recibo não for suficiente para determinar o efeito, preservar a operação e bloquear avanço. PLAT-03 e seu validador histórico continuam independentes. Nenhum salto de versão foi executado.

## Pendências de B03 estendido

O retorno do livro novo é a resposta da execução original e pode preceder uma decisão posterior sobre oferta ou pedido. A projeção histórica precisa ser confrontada com o desfecho vigente. Falta provar equivalência de todos os UUIDs internos, tratamento de reentrada com cargo restaurado, divergência de família nos terminais e conflitos entre os livros. O terminal pode encontrar recibo prévio pelo UUID e devolver apenas a situação. Não há prova de rejeição universal por termos nessa rota. A consulta pessoal completa restringe o contexto ao titular. Não está demonstrado o fluxo equivalente de decisão do Xerife sobre ficha alheia. Essas diferenças impedem homologação global.
