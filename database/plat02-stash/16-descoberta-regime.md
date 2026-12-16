# DEP-03A.2 • Descoberta segura do regime

## Fato e causa delimitada

Em [stashRpc.js](../../dist/js/stashRpc.js) 63–71, a ausência reconhecida combina HTTP 404, PGRST202 e referência à função. Em [stash.js](../../dist/js/stash.js) 83–123, readMode tenta ler_stash, depois inventario se faltar a primeira e não houver marca conhecida. Duas ausências e releitura da mesa com cargo coincidente levam a unprotected. Isso confirma acesso à mesa, mas não a versão do catálogo. Em suspend e requireMode há também reaproveitamento de unprotected offline. A marca local impede parte das regressões apenas naquele perfil.

Em [DEP-03](15-matriz-compatibilidade.md), duas ausências **induzidas** no 45 protegido produziram unprotected em perfil novo. A lista divergente recebeu PT409. A releitura revelou traditional com nove itens. Com marca prévia, nova dupla resultou em unknown. A reprodução mostra a ambiguidade da inferência. Não mede a frequência real de atraso. O 39 não fornece a prova positiva exigida abaixo.

## Contrato proposto de fotografia

Consulta autenticada, sem efeitos, sem cache compartilhado, em um único snapshot consistente do serviço autorizado. Requisição com identificadores exatos da mesa e, quando aplicável, ficha, protocolos compreendidos e correlação efêmera da visita. Identidade resolvida pelo servidor. A resposta deve coincidir com a sessão verificada e o recurso solicitado. Não aceitar versão sugerida como evidência. Recursos sem mesa usam escopo explícito de titular, nunca uma mesa fictícia.

| Dimensão obrigatória | Domínio e regra |
|---|---|
| Serviço | Identidade esperada do ambiente, revisão do contrato, geração de implantação, época monotônica e fase fechada, conciliação ou escrita mediada. Catálogo tradicional confirmado, transição ou completo confirmado pelo operador e pelo serviço sob controle de integridade |
| Suporte | Conjunto fechado de capacidades efetivamente disponíveis, versões de protocolo e formato RET, controle de escrita e conciliação. O conjunto precisa ser compatível com a fase e com a revisão verificada |
| Contexto | Referência do ator, geração de sessão, correlação, mesa, papel, ficha própria ou ausência legítima, revisão de autoridade e de regime. Uma resposta de acesso negado não informa existência ou dados privados |
| Custódia | Sem linha de controle, ou linha presente com habilitado, liberado, versão de acesso e revisão de estoque. Distinguir ausência confirmada de dado omitido. Linha presente implica proteção mesmo vazia ou em pausa |
| Protocolos independentes | 6B individual ativo ou inativo, adesão COM-18 e seu estado de automação, regras pessoais aplicáveis, estado de combate e validade da fonte. Tradicional no retorno de stash designa o caminho pessoal protegido sem COM-18 |
| Frescor | Revisões e datas literais, validade curta limitada pela sessão, identificador de leitura e correlação. Sem autorização transferível ou persistente. Uma geração desconhecida ou regressiva exige revalidação |

Uma base antiga só recebe o rótulo **tradicional confirmado** por inventário positivo confiável do serviço de transição, vinculado ao destino e à época. Sem esse recurso, o cliente novo conectado ao 39 observa **desconhecido**. Um 45 sem o novo contrato também é desconhecido para escrita mediada. O número de migrações, a existência isolada de B e a resposta de um endpoint não provam que o conjunto esteja pronto. Um serviço intermediário só pode atestar estado observado em fonte autoritativa. Sem coerência com o banco, reter.

## Estados e transições do cliente proposto

Estado composto por disponibilidade do serviço, custódia e protocolos independentes. O seletor de tela deriva das três dimensões. A coluna de escrita pressupõe fase aberta, validação transacional completa e nenhuma incerteza correlata.

| Estado | Entrada comprovada | Comportamento |
|---|---|---|
| Fora ou sem autoridade | Sem visita, logout, sessão inválida ou acesso revogado | Fechar contexto privado. Só fluxos locais legítimos, login, atualização segura e comprovante mínimo do próprio autor autenticado quando cabível |
| Descobrindo | Entrada ou revalidação com nova geração local | Bloquear autosave e efeitos remotos até resposta válida |
| Desconhecido | Falha, silêncio, contrato parcial ou contraditório, offline | Congelar gravação e cálculo dependente. Oferecer diagnóstico e nova consulta |
| Tradicional confirmado | Prova positiva da base anterior | Nenhum formato novo compartilhado. Cliente de transição em consulta segura. Não usar escrita livre |
| Em transição ou contido | Prefixo, manutenção ou fase fechada | Sem comandos de domínio. Apenas funções auxiliares explicitamente disponíveis na fase |
| Atualizado sem provisão | Conjunto íntegro e ausência explícita da linha | Edição mediada pessoal segundo regime, RET sempre. Sem operação de stash |
| Atualizado individual | Linha habilitada e acesso bloqueado, com ou sem 6B individual | Proteção pessoal, consulta dos itens e quantidades por participante, histórico reservado, controle pelo Xerife. Sem trânsito coletivo |
| Atualizado coletivo | Linha habilitada e liberação vigente | Além do pessoal, movimento só com ficha própria elegível, sem combate e com versões atuais. Combate suspende o movimento mesmo com liberação persistida |
| Pausa coletiva | Linha presente e desabilitada | Mesmo escritor pessoal protegido segundo protocolo, sem transferência ou liberação. Preservar histórico autorizado e custódia. Retomada administrativa bloqueada |

“Individual” descreve aqui o uso pessoal sem trânsito coletivo. Na fixture individual da DEP-03 há 6B sem COM-18. O protocolo individual de 6B pode coexistir com outros estados. Bloqueio, pausa, ausência de provisão e suspensão por combate têm motivos distintos. Não atribuir automaticamente COM-18 ao coletivo.

1. Fora → descobrindo após autenticação conferida e vínculo da visita. Descobrindo → estado comprovado só com todos os campos, revisão, tipos, identidade e projeções consistentes. Checar ficha do jogador antes de habilitar editor, inclusive após alternar de COM-18 para outra mesa. Xerife sem ficha não recebe poderes de titular.
2. Qualquer estado ativo → desconhecido imediatamente ao expirar, perder conexão, receber PGRST202 simples ou duplo, 5xx, timeout, resposta incompleta, sinal de alteração, conflito de revisão ou mudança de fase. Falha de autorização → fora e remover dados privados da tela. Um conflito de campo também conserva o rascunho isolado. Descartar respostas de gerações antigas, inclusive sucesso.
3. Desconhecido → descobrindo por reconexão ou ação explícita. Repetir apenas leituras com espera crescente limitada. Nova sessão ou renovação, troca de conta, de papel, de ficha, de mesa ou de mapa, reabertura e reconexão Realtime exigem nova correlação, reinscrição e releitura. Descartar cache positivo, inclusive unprotected. Chave de cache separa serviço, época, sessão, ator, mesa, ficha e visita. Uma marca anterior só aumenta cautela.
4. Controle ausente após proteção conhecida, habilitação sem linha, acesso liberado em pausa, atores divergentes, versões retrocedendo ou respostas de regimes distintos → desconhecido e incidente. Reler da origem e exigir esclarecimento se persistir. Nunca apagar marca para escolher o regime. Em pausa → habilitado bloqueado só com nova conferência. Mudanças legítimas de mapa dos jogadores, Xerife ou encerramento narrativo → releitura do bloqueio. Reconexão sozinha não muda a liberação no servidor.
5. Pedido admitido na UI → nova verificação no banco, sob trava, de fase, sessão, autoridade, protocolo, regime, CAS e intenção. Mudança entre consulta e envio recusa o efeito. Sessões pré-corte podem conservar leitura autorizada, mas precisam de novo vínculo de escrita na época atual. Refresh do mesmo contexto antigo não basta.

## Disponibilidade mínima

No desconhecido oferecer autenticação, saída segura com rascunho preservado, nova descoberta, ajuda, consulta pura por ID autorizada de forma independente, exportação fiel do que for legitimamente acessível e verificação do atualizador. Permitir edição de cópia genuinamente avulsa compatível e isolada. Proibir gravação de vinculada, envio de fila, presença mutante, provisão, entrega automática, economia, transferência, decisões, rolagens com efeito, regravação de modelo e fallback para inventário livre. Comprovante do autor usa contrato separado. Encerrar ausência exige confirmação independente de que o serviço de conciliação está operacional e autorizado. Sem ela, guardar referência. A instalação continua sujeita à [barreira](16-continuidade-ret01-plat03.md).
