# B03 • Conciliação independente

## Garantia e escopo

O protótipo conserva o UUID de intenção, o autor autenticado, mesa, ficha quando aplicável, termos canônicos, revisões e comprovante originais. A fachada usa as rotinas existentes sob trava. A consulta não exige a licença para iniciar operação. Ela exige uma sessão autenticada real e usa a autoridade que o contrato admite no momento da consulta. A fase precisa ser íntegra e legível. Falha ou indisponibilidade preserva a incerteza.

| Entrada em db1api | Implementação fixa | Resultado permitido |
|---|---|---|
| consultar sem ficha | plat02_recibo com encerramento falso | Comprovante atual permitido ou desconhecido |
| consultar com ficha | plat02_pessoal com ação consultar | Estado do pedido, inclusive pendente, sem emitir parecer |
| minimo | plat02_estado_autor | Somente op e situacao para o autor, desconhecido para terceiro |
| encerrar | plat02_recibo com encerramento verdadeiro ou plat02_pessoal com ação encerrar | Sob conciliar, época exata e confirmar verdadeiro. Relê sob trava, preserva comprovante existente ou grava encerramento legítimo |
| depositar | plat02_movimentar com direção depositar | Só em mediado, licença atual e protocolo 1. Comando de domínio usado como testemunha de B02 |

A consulta é pura quanto aos dados persistentes. Pode adquirir travas necessárias à autoridade. A confirmação de uma operação já efetivada consiste em reler o resultado. Não há segundo envio de compra, baixa, fabricação, recarga, pagamento ou transferência na conciliação. Um parecer pendente continua pendente. A API não recebe ação econômica genérica nem expõe as rotinas históricas de comportamento misto. A separação foi experimentada nos livros coletivo e pessoal de PLAT-02. A cobertura dos demais reconciliadores permanece uma dependência futura.

## Resultados por ordem causal

1. **Interrupção sem envio.** Reservou-se um UUID em memória, sem chamar o produtor. A consulta devolveu desconhecido. Negativas sem confirmação, sem autoridade e em congelamento deixaram a intenção sem terminal. Na fase própria o encerramento retornou encerrado, repetição idêntica e releitura confirmada. O caminho pessoal também foi encerrado e relido.
2. **Terminal primeiro.** Uma transação manteve o terminal não confirmado em aberto. Uma chegada simultânea foi recusada pela fase. Após commit, nova consulta e repetição confirmaram o mesmo terminal. Na fase mediada, com licença válida, a chegada tardia para o mesmo UUID recebeu PT409.
3. **Queda após executar e antes de confirmar.** Uma conexão de teste chamou o depósito numa transação e perdeu o backend antes de COMMIT. A releitura indicou desconhecido, hash igual e quantidade 7. O terminal só foi gravado mais tarde em conciliar. A perda da conexão isoladamente não decidiu o resultado.
4. **Confirmação com resposta perdida.** O intermediário HTTP local encaminhou uma única vez e descartou a resposta real já recebida. A quantidade passou de 7 a 6. Consulta e replay autorizado devolveram objeto idêntico. Quantidade divergente no mesmo UUID recebeu PT409. O hash após a primeira confirmação permaneceu igual.
5. **Chegada primeiro.** Outra intenção com novas revisões ficou aberta, seguida pelo pedido de fechamento. O terminal concorrente recebeu 55P03. Após o commit e a drenagem, a fase conciliar devolveu exatamente o recibo original do segundo depósito, sem delta. Quantidade pessoal 5 e total 31. A disputa é serializada pela fase. Os dois tipos de escrita não são admitidos juntos.
6. **Troca e revogação.** Terceiro sem prova, pedido alheio recusado, tentativa de encerrar UUID alheio em conflito. A trava de consulta impediu alteração concorrente do vínculo com 55P03. Após retirada explícita do membro sintético, consulta completa e novo terminal recusados. O autor manteve apenas op e situacao para confirmado ou pendente. O ex-Xerife obteve a mesma projeção mínima para sua própria operação. A prova de outro usuário ficou desconhecida.

Para o primeiro depósito confirmado, a consulta encontrou um único movimento. O hash de domínio usa a contagem e o SHA-256 das linhas JSONB ordenadas de cada tabela comum em public e com13_integridade. Objetos de Storage, usuários Auth, passagens e estado de controle receberam verificações separadas. Nenhuma passagem ativa, selo RET-01 e segunda ocorrência intactos, dois depósitos independentes e soma conservada. O hash do domínio após a revogação coincide com o do refechamento final. Os identificadores de operações e o conteúdo da resposta são representados por hashes nas evidências. A igualdade integral foi verificada em memória.

## PLAT-03

Quando a linha de estado foi mantida indisponível, consultar falhou com 55P03. O cliente deve manter a referência e o bloqueio até obter resultado legítimo. A bateria web anterior ao bloco 02 confirmou a barreira na troca de conta e diante de ausência sem autoridade. O titular recuperou o mínimo permitido e o caso ausente exigiu recuperação de acesso e terminal. O ensaio isolado de updateSafety distinguiu NOWAIT de perda de transporte e manteve bloqueio para escrita desconhecida. Nada removeu marcadores manualmente nem habilitou oferta, atualização ou recuperação de instalador.

Provas em `runs.probe`, `runs.race`, `runs.audit17`, `runs.rev`, `runs.absent` e `host.plat03` das [evidências](17-evidencias.json). Ver também [fases](17-fases-e-sessoes.md) e [limites](17-riscos-e-pendencias.md).
