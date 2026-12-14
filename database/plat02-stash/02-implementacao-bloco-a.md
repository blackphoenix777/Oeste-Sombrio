# PLAT-02 · Bloco A · Backend do stash coletivo

14 de dezembro de 2026 · Versão pública preservada em 1.4.10 · Homologação **NÃO EXECUTADA**

## 1. Resumo executivo

A [candidata SQL](migracoes-candidatas/A-stash-coletivo.sql) estende o registro de equipamentos da COM-21. Um participante pode consultar o estoque bloqueado. Apenas o Xerife vigente administra a liberação e consulta o histórico. Para movimentar, inclusive como Xerife, é necessária uma ficha própria elegível, uma liberação vigente e combate inativo. O servidor confere a origem e a projeção pessoal mesmo nas mesas provisionadas sem COM-18.

A implementação é local. Não há mesa habilitada por esta entrega. A revisão cobriu texto, dependências e diferenças no Git. Nenhum SQL, script de validação, teste, contêiner, aplicativo, compilação ou operação de banco foi executado. Não houve publicação, envio ao remoto ou alteração do cliente. O parecer trata da presença dos mecanismos no código. A execução em laboratório ainda precisa demonstrar que eles funcionam em conjunto.

## 2. Identidade e arquivos

| Referência | Valor |
|---|---|
| Branch dedicada | `feature/plat02-stash-backend` |
| Worktree | `~/.codex/worktrees/plat02-stash-backend/Oeste-Sombrio` |
| Base e pai direto | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| Commit de implementação | `3dbb830e4032bcbb36c6dcc6fb3b1a4effbfaaff` |
| Árvore desse commit | `21dd952a3639e91ebefc3e64f615ce4006ff2212` |
| Árvore Git de `supabase/migrations` na base e implementação | `58cebb071ae983dd8aec703192e025487041c472` |

O relatório fica em commit documental posterior para referenciar a revisão exata da candidata. Todos os arquivos adicionados ficam em `database/plat02-stash/`.

| Arquivo | Finalidade | Bytes | SHA-256 |
|---|---|---:|---|
| [01-auditoria-e-planejamento.md](01-auditoria-e-planejamento.md) | Cópia da referência local, preservando o original e suas recomendações históricas | 56944 | `c7e41994a5cf5e15479c1a37065a20ccd48820ef566750dd9b8cebf7cc516153` |
| [migracoes-candidatas/A-stash-coletivo.sql](migracoes-candidatas/A-stash-coletivo.sql) | Única proposta, sem versão operacional | 48227 | `77f273d99ecc4a23ca4037a23af4adacddb6aab8f7f298af4cbf4faac98dd118` |
| `.gitattributes` | Preserva LF nos documentos e na candidata deste diretório | 56 | Controle local de texto |
| `02-implementacao-bloco-a.md` | Contratos, revisão e plano futuro | — | Identificado pelo commit documental |

A referência do relatório 01 para as versões antigas foi reutilizada. Em caso de divergência prevalecem as decisões DEC-PLAT02-01 a 09 desta etapa. As 39 migrações permanecem byte a byte na árvore original, inclusive as posições conciliadas 20–28.

## 3. Ordem, dependências e efeitos pretendidos

A candidata pressupõe PostgreSQL 17, os auxiliares históricos da COM-13 a COM-20, a [consolidação COM-21](../../supabase/migrations/20261212013825_com21_consolidacao.sql) na posição 35 e COM-22A completa, na ordem A, F1, F2 e B de `20261214112618`. Não há arquivo novo na sequência oficial. Uma etapa futura deverá gerar a unidade pela CLI, compatibilizar a fronteira transacional com o histórico e comprovar rollback conjunto. Não usar diretamente esta proposta como migração ativa.

A transação candidata exige `postgres`, caminho local `pg_catalog`, limite de espera de três segundos para locks, prefixo de funções livre e ausência de colisão com a ação de recibo. Confere a função de procedência, nove relações em `supabase_realtime`, ausência de fichas nas publicações e o formato do sinal de combate. São guardas focalizadas. A identidade completa das nove relações deverá ser comparada na homologação.

| Objeto | Alteração e justificativa |
|---|---|
| `com13_integridade.stash_controle` | Uma linha por mesa, chave primária e FK com `RESTRICT`. RLS, sem acesso direto de clientes. Reúne disponibilidade, liberação, versão de acesso, revisão do estoque e referência única à conferência administrativa. Esse estado independe de haver itens. |
| `com13_integridade.equipamentos` | Mantém a chave histórica `(mesa,arma)`, com ID textual. Acrescenta `em_stash` falso por padrão, restrição de exclusividade e índice parcial. O coletivo exige ficha nula, item ativo, ID coerente e quantidade positiva. Ausência de ficha, sozinha, não indica custódia coletiva. |
| `com13_integridade.movimentos_equipamento` | Mantém operação, autor, transação, pedido, resposta e instante. Acrescenta índice parcial por mesa, instante e operação. A ação `plat02_stash` guarda o evento em `pedido.stash`. O painel antigo filtra pela ficha na raiz e não deve listar estes eventos. |
| `verificar_origem_ficha()` | A proposta usa a definição do catálogo e duas âncoras únicas e ordenadas para separar a guarda econômica do trecho compartilhado de procedência. Falha se as âncoras divergirem. Mantém o mesmo ponto de chamada. Conferir o corpo completo contra a base antes de aplicar, pois as âncoras não são um hash da função. |
| Gatilhos | `plat02_saida` e `zz_plat02_projecao` em fichas, `plat02_entrega` nas entregas, `plat02_custodia` no registro privado e `plat02_transicao` em mesas. Protegem também escritas que não passam pelas novas RPCs. |
| Funções | Cinco RPCs de escopo restrito. Auxiliares de quantidade, conferência, autoridade, combate, disponibilidade de item, sinal, registro, administração e gatilhos ficam no esquema privado. |

A criação não chama o provisionamento. Não cria equipamentos em massa, segundo livro de estoque, tabela de histórico paralela ou canal próprio. Não altera a publicação, a identidade de réplica, os privilégios de fichas ou as regras de combate.

## 4. Autoridade e transições

`plat02_autorizar` requer identidade de Auth, rejeita sessão marcada como anônima e lê `mesas.mestre_id` e `membros_mesa`. O cargo não vem de metadados editáveis. Escritas também usam a trava de ator da COM-21. A nova autoridade vale para a próxima operação. Ex-Xerife que continue membro conserva apenas os direitos de participante.

| Ação | Xerife vigente | Participante | Externo, removido ou anônimo |
|---|---|---|---|
| Ver estoque habilitado, inclusive bloqueado ou em combate | Sim | Sim | Não |
| Ver histórico e mudanças de acesso | Sim | Não | Não |
| Liberar, bloquear ou confirmar encerramento narrativo | Sim | Não | Não |
| Depositar ou retirar quando liberado | Ficha própria elegível | Ficha própria elegível | Não |
| Transferir durante bloqueio ou combate | Não | Não | Não |
| Conciliar uma operação | Própria, com autoridade atual | Própria, com vínculo atual | Não |
| Gravar armazenamento privado ou provisionar | Não | Não | Não |

Sem linha, a funcionalidade está ausente. Na primeira habilitação, começa bloqueada, com versão de acesso 1 e revisão de estoque 0. Pausa técnica preserva a linha e as guardas. O servidor calcula o acesso a partir da habilitação, liberação e estado de `mesas.combate_ativo`. Ausência de combate ou indicador booleano falso permitem prosseguir. Formato incerto suspende movimentos.

| Evento | Consequência prevista |
|---|---|
| Liberar ou bloquear | Grava a escolha, avança a versão de acesso e registra o autor. Sem exceção de movimentação pelo Xerife. |
| Troca efetiva de `mapa_ativo_jogadores_id` ou `mestre_id` | Fecha e avança a versão na transação da mesa. Troca simultânea fica no mesmo evento. |
| Entrar ou sair de combate | Avança a versão e conserva a escolha narrativa, salvo outra transição de fechamento. Exige releitura ao sair. |
| Fim narrativo confirmado | A ação explícita `encerrar_sessao_narrativa` fecha o acesso. Não foi localizado produtor confiável que a emita hoje. A integração futura precisa de confirmação do Xerife. |
| Renovação de Auth, reinício, reconexão, navegação local do Xerife ou início de sessão | Não há expiração, temporizador ou fechamento por esses eventos. A RPC de início de sessão não sinaliza fim narrativo. |

## 5. Contratos públicos para o Bloco B

As funções abaixo retornam JSONB. Parâmetros sem padrão são obrigatórios. Os identificadores são da mesa atual e a identidade vem da sessão. A futura interface deve preservar precisão de versões e timestamps, invalidar respostas de contextos anteriores e reler após sinal, confirmação ou conflito.

### Leitura

- `plat02_ler_stash(p_mesa uuid, p_ficha uuid = null)` retorna somente `habilitado=false` quando ausente ou pausado, após autorizar. Quando disponível retorna `habilitado, liberado, combate, acessoEfetivo, xerife, versaoAcesso, revisaoEstoque, estoque, pessoais, fichaAtualizada`. Cada linha do estoque inclui `id, nome, quantidade, versao, grupo, lista, melhorado, municao, capacidade`, em ordem de ID. A ficha opcional deve ser própria e vinculada. Habilita a lista pessoal de ID e versão e o valor de `updated_at`. Sem ficha, esses campos pessoais são nulos. A leitura não garante que um item esteja livre para transferência.
- `plat02_historico(p_mesa uuid, p_limite integer = 30, p_antes timestamptz = null, p_antes_op uuid = null)` retorna uma lista de `op, instante, responsavel, evento, acesso, estoque` para o Xerife atual, inclusive durante pausa se houver controle. Limite 1–100. O cursor é o par da última linha, com ordem decrescente e fronteira exclusiva. Os eventos incluem ação, personagem quando aplicável, IDs, nome, quantidade, versões, direção e linhagem para transferências. O servidor usa `clock_timestamp()`. Eventos internos sem identidade Auth usam UUID zero reservado no registro, apresentado como responsável nulo. Não há expurgo automático.

### Escrita e conciliação

- `plat02_acesso(p_mesa uuid, p_op uuid, p_acao text, p_versao bigint)` aceita `liberar`, `bloquear` ou `encerrar_sessao_narrativa`. A versão é a de acesso lida. Retorna `op, situacao, versaoAcesso, liberado, revisaoEstoque`.
- `plat02_movimentar(p_mesa uuid, p_op uuid, p_direcao text, p_ficha uuid, p_item text, p_quantidade integer, p_versao_item bigint, p_versao_acesso bigint, p_ficha_atualizada timestamptz, p_fundir text = null, p_versao_destino bigint = null)` aceita `depositar` ou `retirar`. Fusão exige ID e versão do alvo juntos. Usar a fotografia exata da ficha, sem arredondar para milissegundos. Retorna `op, situacao, versaoAcesso, revisaoEstoque, destino, quantidade`. A revisão do estoque serve para releitura. A concorrência é conferida por item, destino, ficha e versão de acesso.
- `plat02_recibo(p_mesa uuid, p_op uuid, p_encerrar boolean = false)` revalida autor, mesa, papel exigido e ficha pertinente. Retorna o recibo confirmado, `desconhecido` ou `encerrado`. A opção explícita de encerramento pode gravar um marcador terminal via `reconciliar_equipamento` se o pedido ainda estiver ausente. É uma decisão de escrita. Não usá-la como mera sondagem.

### Resultado e erro

| Resultado | Conduta do consumidor |
|---|---|
| `situacao=confirmado` | Aplicar o recibo apenas ao pedido correspondente e reler projeções atuais. Um recibo repetido descreve o resultado original. |
| `42501` ou `SEM_AUTORIZACAO` | Invalidar a visita e remover dados cuja visualização dependia da autoridade anterior. Não supor que a ficha ou mesa existe. |
| `55000 / NAO_HABILITADO` | Desativar comandos. A leitura normal pode devolver somente a indisponibilidade técnica. |
| `PT409 / ACESSO_BLOQUEADO` ou `COMBATE_ATIVO` | Conservar a consulta e suspender ambas as direções. |
| `PT409 / ESTOQUE_INSUFICIENTE`, `ESTADO_DESATUALIZADO` ou `EQUIPAMENTO_INDISPONIVEL` | Reler ficha, item e acesso. Solicitar nova decisão se os termos mudaram. |
| `PT409 / OPERACAO_INCOMPATIVEL` | Não reaproveitar UUID com outros termos. Resolver primeiro a intenção original. |
| `PT409 / PILHA_INCOMPATIVEL`, `DESCONTO_NAO_CONCILIADO`, divergência de custódia ou projeção | Não fabricar saldo, recriar item ou sobrescrever inventário. Conciliar a origem. |
| `22023`, erros de formato ou restrição | Corrigir o pedido ou os dados de origem. Não repetir automaticamente. |
| `55P03`, `OCUPADO`, aborto por concorrência | Descartar a fotografia e reler. Erros dos auxiliares históricos podem manter a mensagem original. |
| Conexão perdida ou resposta ambígua | Manter a intenção original como desconhecida. Consultar o recibo online antes de decidir. Ausência momentânea não comprova rejeição. |

O código distingue erro devolvido pelo servidor de resultado desconhecido pelo cliente. Não há fila offline, garantia de entrega pela rede nem persistência local nova nesta etapa.

## 6. Concorrência, idempotência e conservação

1. Validar formato e quantidades. Em comandos de cliente, `bloquear_ator_combate` obtém a mesa para atualização e, quando aplicável, a participação em modo compartilhado, com `NOWAIT`. Revalidar o papel na mesa travada. A mudança do mapa, combate ou Xerife passa pela mesma linha.
2. Na movimentação, travar controle e ficha própria. Consultar recibo antes de comparar versões já consumidas. Conferir habilitação, combate, liberação, versão de acesso, fotografia e elegibilidade. A ficha precisa ser do tipo jogador, sem edição livre e vinculada à mesa. O Xerife não recebe ficha fictícia.
3. Travar somente os equipamentos envolvidos na mesa, no coletivo ou na ficha do autor, em ordem de ID. Conferir projeção, lado de origem, versões, disponibilidade, quantidade e eventual destino. Uma operação concorrente pode receber conflito de lock antes de conhecer o estoque final.
4. Registrar evento e recibo na transação, solicitar o sinal agrupado, atualizar custódia e projeção pessoal e avançar a revisão do estoque. O gatilho privado exige prova do mesmo ator, transação, direção, ID e versão final ao atravessar a custódia coletiva. O retorno da ficha precisa coincidir com a alteração limitada a `inventoryItems` nos dados. O servidor atualiza também `updated_at`. Qualquer erro invalida o conjunto.
5. As leituras usam uma fotografia autorizada. Escritores antigos que já detêm a ficha consultam a trava de mesa sem esperar em ordem inversa. A revisão das ordens no texto não exclui contenção em índices, FKs ou outros gatilhos. Medir com conexões independentes.

**Ordem dos resultados.** Quem confirmar primeiro a última unidade deixa o saldo coletivo esgotado. Após releitura, o outro deve receber indisponibilidade. Dois depósitos ou retiradas podem conflitar mesmo para itens distintos da mesma mesa. Um bloqueio confirmado primeiro impede nova movimentação. Uma transferência confirmada primeiro permanece válida. Combate, mudança do mapa e troca do Xerife invalidam versões anteriores. Remoção de membro disputa a participação travada. Um salvamento concorrente disputa a ficha e precisa continuar compatível com a projeção vigente.

**Recibos.** A chave histórica é `(mesa,op,ator)`, com unicidade de `(mesa,op)` para as ações materiais. Gerar um UUID por intenção. O registro rejeita colisões inclusive com transições de automação. A repetição do autor autorizado compara o pedido estruturado, incluindo versões, quantidade, destino e fotografia em UTC. Uma confirmação anterior devolve o recibo sem movimentar novamente. Um erro transacional não grava sucesso. Para desistir de uma operação ambígua, aguardar confirmação ou encerramento terminal antes de criar outra intenção. O histórico paginado é uma apresentação separada da consulta do próprio recibo.

**Identidade e pilhas.** Uma transferência integral sem fusão muda a localização da própria linha e avança a versão. A parte fracionada ganha um UUID técnico somente se precisar de linha própria. O registro guarda origem, destino, quantidade transferida, restante e versões. Na fusão a fonte esgotada fica retirada com quantidade zero. Só é possível somar pilhas compatíveis, com destino explicitamente versionado. Quantidade omitida na representação histórica corresponde a uma unidade. Zero, fração inválida, excesso e estouro são recusados. A soma de origem e destino deve ser invariável.

**Atributos e estados especiais.** O destino pessoal inicial é `solto`. O servidor altera localização e condição de equipado, preserva modificações, atributos originais, capacidade, carga e contadores. Descarta somente dados transitórios da última rolagem, como no aceite da COM-21. Divisão e fusão recusam carregador automático ou carga parcial. O fluxo recusa itens equipados, animais, metadados de luneta, vínculos de instância, formato não reconhecido, oferta ainda válida, entrega pendente do item, recarga pendente ou intenções de reação pertinentes. Também verifica situações não encerradas da COM-20 e transação pendente de luneta. Suspende transferências durante combate, sem gastar ou cancelar ações. Fabricação ainda sem emissão não fornece item movimentável. Melhorias e emissões concorrentes precisam respeitar a mesma autoridade e versão. Reservas sem representação segura precisam ser resolvidas antes da habilitação.

A movimentação não cria compra, salário, desconto, recarga, recompensa ou efeito de profissão. Se a transição entre inventário vazio e preenchido mudaria a interpretação de desconto histórico sem marcador booleano explícito, recusa a operação até conciliação.

## 7. Escritores, COM-18 e compatibilidade

A COM-21 condiciona à adesão, entre outros pontos, a procedência em `verificar_origem_ficha`, o acesso a operações de equipamento, a compra de catálogo e operações de ofício. O painel também informa o regime econômico. A separação é localizada na [migração 35](../../supabase/migrations/20261212013825_com21_consolidacao.sql#L1245), por transformação futura da função no catálogo. O arquivo histórico continua intacto.

| Regime | Comportamento previsto |
|---|---|
| Avulsa ou mesa nunca provisionada | Preserva os desvios e proteções históricos conforme vínculo e adesão. Não insere marca de disponibilidade por abrir ou salvar. |
| Provisionada com COM-18 | Mantém o ramo de saldo, desconto e abertura, as RPCs de economia e as validações de procedência da COM-21. Acrescenta a conferência final e a proteção coletiva. |
| Provisionada sem COM-18 | Pula o trecho econômico das linhas 1246–1288 e compartilha a validação de inventário a partir da linha 1289. O controle privado basta para manter a guarda. Não insere adesão, habilita compra automatizada ou transforma combate. |
| Pausada ou com mudança de regime | O controle permanece. Pausa nega novos movimentos e não elimina recibos. A saída da automação pode continuar vedada pela própria COM-21 se houver equipamentos. Não foi criada liberação administrativa dessa trava. |

| Caminho | Defesa prevista |
|---|---|
| INSERT, UPDATE, UPSERT e salvamento integral | `com21_origem_ficha` confere procedência. `com21_municao_confirmada` continua conferindo alterações autorizadas. `zz_plat02_projecao` confere a linha resultante, inclusive na via de conflito. Cada ID pessoal ativo deve existir uma única vez na ficha certa e corresponder à projeção de `estado_equipamento`. |
| Fotografia antiga, ID trocado, omissão, carga ou quantidade alterada | ID coletivo não pertence à ficha. ID novo sem emissão reconhecida falha. ID repetido, item ativo ausente ou característica protegida divergente falham. O campo de localização do cliente não dá autoridade. Formatos antigos ambíguos exigem conciliação. |
| Compras, fabricação, melhorias e edição livre | Permanecem os emissores legítimos do regime existente. Em mesa provisionada, criar ou alterar item protegido exclusivamente por JSON local é incompatível. Recusar o salvamento integral conflitante preserva a custódia. A interface futura deve preservar o rascunho para conciliação. |
| Entrega pendente | `plat02_entrega` serializa emissão e confere Xerife, destinatário, ficha e colisão. A procedência da COM-21 exige correspondência com a entrega pendente e suas características. A entrega não vira automaticamente estoque. |
| Oferta, aceite, retirada pessoal, reposição e consumo | Continuam no circuito próprio da COM-21 e dependem da identidade e estado reconhecidos. A linha coletiva não é uma retirada pessoal. Uma antiga oferta não pode substituir a versão atual. |
| Exclusão, recriação, mudança de vínculo ou titular | `plat02_saida` impede saída com equipamentos, inventário, operações ou registros pertinentes, inclusive históricos. A guarda de projeção protege ID e titular. Não há conversão posterior por mera recriação. |
| Exclusão de mesa, pausa e remoção de jogador | A FK impede excluir mesa provisionada, inclusive vazia, até haver regra aprovada de encerramento. Remoção de jogador retira autoridade sem distribuir bens. As guardas podem impedir uma cascata destrutiva. Pausar não apaga o controle. |
| Administração | Sem RPC excepcional do Xerife para gerar ou deslocar item alheio. As guardas cobrem os caminhos normais de escrita. Um administrador capaz de alterar o esquema ou desativar gatilhos está fora do modelo de confiança de clientes. |

A revisão reaproveita a análise de versões do [relatório 01](01-auditoria-e-planejamento.md). A 1.4.8 salva fotografias integrais e depende de sinal direto de fichas já retirado. A 1.4.9 usa sinais e condições de atualização, com caminhos locais de catálogo e inventário. A 1.4.10 reforça releitura e preservação de gravações em Home e mesa. Nenhuma conhece a nova custódia. Consultas existentes e salvamentos sem divergência continuam sujeitos às regras anteriores. Nas mesas provisionadas, os três clientes deverão receber negativa diante de fotografias incompatíveis, mesmo que não saibam apresentá-la. Não há bloqueio global por versão. A coexistência por regime precisa ser comprovada antes de habilitar qualquer mesa.

## 8. Privilégios e sincronização

A orientação foi conferida no [changelog Supabase](https://supabase.com/changelog.md), inclusive a [mudança nos privilégios da Data API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically). A candidata explicita os privilégios em vez de depender dos padrões do projeto. A distinção entre alcance da API e acesso às linhas segue os guias de [segurança da API](https://supabase.com/docs/guides/api/securing-your-api) e [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

As cinco funções expostas usam `SECURITY DEFINER` para ler a estrutura privada ou executar o conjunto indivisível sem conceder acesso direto às tabelas. Leitura de estoque projeta campos, histórico exige Xerife, recibo limita o autor, acesso exige Xerife e movimentação exige titular. As funções têm `search_path=''` e referências qualificadas aos objetos de aplicação, conforme as [orientações sobre funções](https://supabase.com/docs/guides/database/functions). As rotinas administrativas privadas usam direitos do invocador e exigem `postgres`. Gatilhos privilegiados não têm execução direta concedida a clientes.

A transação retira privilégios padrão das funções novas e concede apenas as cinco assinaturas a `authenticated`. A verificação final examina dono, ACL, repasse, privilégios efetivos e caminhos por `SET ROLE` de anon e authenticated, incluindo acesso ao esquema privado, tabelas e colunas e criação em public. Bloqueia configuração incompatível. Confirmar em laboratório as permissões reais, a exposição de esquemas e os retornos dos caminhos históricos de recibo e painel.

A DEC-08 é preservada pelo desenho de custódia sem troca de `usuario_id` ou ampliação de UPDATE. A proposta reutiliza `mesa_combate_sinais(mesa_id,revisao)` e `com22a_ultima_revisao` para agrupar alterações na mesma transação. O consumidor futuro deve reler com autorização, inclusive se perder avisos. Nenhum inventário ou evento privado entra no sinal. A proposta não republica `public.fichas` nem depende de DELETE, mantendo o escopo encerrado da DEC-09. A [documentação de Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) descreve as limitações dos eventos de exclusão. As nove relações, os produtores da fase A e os contratos das fases F1 e F2 precisam de comparação posterior no catálogo.

## 9. Ativação progressiva futura

1. Sob autorização própria, reproduzir a base isolada, conferir a função original e os gatilhos, homologar a unidade e os cenários abaixo. Antes de qualquer ativação real, confirmar backup recuperável e a procedência dos dados. Não há autorização de implantação nesta entrega.
2. Selecionar uma mesa por vez, sem escritores concorrentes durante a primeira conferência. Verificar regime de COM-18, todos os clientes e integrações com capacidade de gravar, titulares, IDs, tokens, operações pendentes, estoque anterior e dados legados. Se houver outra fonte legítima, suspender a habilitação e decidir sua conciliação. Não atribuir origem automaticamente.
3. `com13_integridade.plat02_provisionar(sala uuid, conferencia_id uuid, revisado jsonb, com18_conferida boolean, sem_fonte_anterior boolean, escritores_homologados boolean)` exige atestação administrativa e chama `plat02_precondicoes()`. O pacote privado usa cada UUID de ficha como chave e o objeto com `titular` e `itens` como valor. Para mesa nova sem fichas, o pacote é um objeto vazio. Comparar a fotografia exata sob travas da mesa, membros, fichas e equipamentos. Não persistir essa fotografia em relatório.
4. Conferir vínculos, rejeitar ambiguidades e conflitos, reconhecer na ficha original somente IDs verificados ainda sem registro e registrar a referência da conferência. Nenhum retirado, órfão, modelo, entrega ou item pessoal é levado ao coletivo. O estoque começa vazio e bloqueado. Revalidar contagens, identidades e saldo antes da primeira liberação.
5. Para conter um problema, usar em etapa autorizada `com13_integridade.plat02_disponibilidade(sala uuid, ativar boolean, conferencia_id uuid, revisao bigint, com18_conferida boolean, compatibilidade_confirmada boolean)`. A revisão esperada é a versão de acesso. Pausar preserva o histórico e bens. Retomar requer nova conferência e continua bloqueado. Reavaliar linhas esgotadas por fusão pelo registro da linhagem. Não remover as guardas para aceitar uma fotografia antiga.

A afirmação de inexistência de fonte anterior e a homologação dos escritores exigem evidência administrativa externa. Os booleanos são atestações privadas. A função não descobre sozinha integrações desconhecidas ou fontes fora da base. A falta de evidência impede a ativação.

## 10. Matriz de aceitação estática

**Homologação A01–A24 · NÃO EXECUTADA.** A classificação indica o que está escrito na candidata para este bloco. Não certifica compilação de PL/pgSQL, aplicação de DDL ou comportamento observado.

| ID | Critério | Situação | Evidência de implementação |
|---|---|---|---|
| A01 | Um stash por mesa | IMPLEMENTADO | PK de controle e conferência serializada |
| A02 | Estado inicial bloqueado | IMPLEMENTADO | Padrão falso e provisionamento sem liberação |
| A03 | Consulta durante bloqueio | IMPLEMENTADO | Leitura separada do acesso efetivo |
| A04 | Autoridade exclusiva do Xerife | IMPLEMENTADO | Papel atual para acesso e histórico, sem exceção pessoal |
| A05 | Transições narrativas | IMPLEMENTADO | Gatilho de mapa e Xerife, bloqueio manual e contrato explícito de fim. Emissão futura pelo cliente ainda necessária |
| A06 | Suspensão durante combate | IMPLEMENTADO | Estado da mesa, invalidação de versão e preservação da liberação |
| A07 | Exclusivamente online | IMPLEMENTADO | Comando autenticado no servidor e conciliação por UUID |
| A08 | Custódia explícita | IMPLEMENTADO | Coluna, restrição de localização e gatilho privado |
| A09 | Identidade e procedência | IMPLEMENTADO | Chave histórica, ID integral e linhagem de frações e fusões |
| A10 | Atributos e munições | IMPLEMENTADO | Validação de estado e negativa de representações inseguras |
| A11 | Conservação de quantidades | IMPLEMENTADO | Débito, resto, destino e fonte esgotada |
| A12 | Atomicidade | IMPLEMENTADO | RPC única para as duas direções, recibo, projeção e sinal na transação |
| A13 | Concorrência e saldo | IMPLEMENTADO | Travas, versões, limite da origem e negativa de excesso |
| A14 | Idempotência e recibos | IMPLEMENTADO | Comparação do pedido, recuperação e encerramento terminal |
| A15 | Fotografias antigas | IMPLEMENTADO | Procedência e conferência final bidirecional do inventário |
| A16 | Escritores legados | IMPLEMENTADO | Guardas em fichas, entregas e equipamentos. Negativa conservadora para emissão sem prova |
| A17 | Independência da COM-18 | IMPLEMENTADO | Controle persistente e trecho compartilhado sem adesão econômica |
| A18 | Isolamento entre mesas | IMPLEMENTADO | Autoridade vigente e escopo por mesa, ficha, item e operação |
| A19 | Histórico restrito | IMPLEMENTADO | Projeção do Xerife, cursor duplo, retenção privada |
| A20 | COM-21 | IMPLEMENTADO | Preserva registro, mecanismos de origem, estado, moeda e recibos |
| A21 | COM-22A | IMPLEMENTADO | Sinal mínimo agrupado e publicação mantida |
| A22 | DEC-08 e DEC-09 | IMPLEMENTADO | Sem troca de titularidade ou publicação direta de fichas |
| A23 | Contratos para frontend | IMPLEMENTADO | Cinco assinaturas, erros, cursores, revisões e conciliação |
| A24 | Candidata e base | IMPLEMENTADO | Arquivo sem timestamp fora da árvore oficial idêntica à base |

## 11. Homologação futura compartilhada

**S01–S30 · NÃO EXECUTADA.** Reutilizar os IDs do relatório 01, sem nova bateria paralela. Usar dados sintéticos, duas mesas, conexões independentes e autoridades distintas. Priorizar S01, S08, S12, S17, S21, S22, S26, S27 e S30 nos dois regimes de COM-18. Registrar ordem dos commits, quantidades antes e depois, versões, recibos, estados de conexão, erros reais e leituras autorizadas. Não registrar conteúdo privado. S29 e os passos de interface dependem do cliente posterior.

| ID | Cenário | Expectativa atualizada |
|---|---|---|
| S01 | Provisionamento | Concorrer com duas conferências em mesa nova e existente. Um controle bloqueado, estoque vazio visível, sem duplicar IDs. Recusar atestação ou fotografia insuficiente. |
| S02 | Liberar | Somente Xerife atual. Mesma versão e estoque na releitura dos membros. |
| S03 | Bloquear | Negar ambos os sentidos e invalidar pedido de um ciclo anterior, mesmo após reabrir. |
| S04 | Perfis e permissões | Conferir matriz, Auth anônimo, papéis herdados, SET ROLE, esquemas, colunas, gatilhos e chamadas diretas. |
| S05 | Depósito integral | Mesma identidade em uma única posição, versão posterior, origem preservada e nenhum crédito. |
| S06 | Retirada integral | Mesma identidade na ficha própria, solta e sem reposição de carga. Negar destino alheio inclusive para Xerife. |
| S07 | Bloqueado | Participantes e Xerife veem itens e quantidades. Nenhum movimenta. Externo e removido não consultam. |
| S08 | Última unidade | Uma confirmação entre dois jogadores. Após releitura, zero no coletivo e uma unidade pessoal. Distinguir lock de insuficiência. |
| S09 | Simultaneidade | Disputar depósitos, retiradas e fusões. Conferir conservação, versões e conflitos recuperáveis. |
| S10 | Pedido repetido | Reenviar o mesmo UUID e termos. Obter um recibo material. Negar troca de termos ou ator sem revelar a resposta alheia. |
| S11 | Falha transacional | Futuro laboratório deve interromper cada estágio e a confirmação diferida. Nenhuma escrita ou revisão parcial. Conferir atomicidade da unidade operacional futura. |
| S12 | Resposta perdida | Interromper antes e após commit. Consultar, encerrar ausente, recusar pedido tardio e recuperar confirmação sem duplicar. |
| S13 | Atributos | Ida e volta com modificações e atributos originais. Comparar todos os campos e admitir somente diferenças operacionais descritas. |
| S14 | Munição | Conferir carga parcial em transferência inteira, capacidade, contadores e carregador. Negar fracionamento inseguro. |
| S15 | Pilhas | Dividir, fundir, esgotar e rastrear origem e destino. Rejeitar negativos, decimais, excesso, estouro e incompatibilidade. |
| S16 | Isolamento | Trocar IDs de mesa, titular, ficha, item e destino. Verificar ausência de vazamento ou transferência cruzada. |
| S17 | Perda de autoridade | Remover membro e trocar Xerife durante operações, inclusive histórico, repetição e recibo. Verificar negativa e conservação de bens. |
| S18 | Reconexão | Renovar Auth, trocar conta, reiniciar e reinscrever. Preservar liberação, descartar respostas antigas e reler sem repetir. |
| S19 | Sinais | Controle positivo de canal, revisão agrupada por transação material, nova leitura de membro e Xerife. Sem inventário no aviso. |
| S20 | Clientes antigos | Exercitar 1.4.8, 1.4.9 e 1.4.10, incluindo painel e conciliação antigos. Preservar gravações compatíveis e negar emissão local sem prova. |
| S21 | Salvamento desatualizado | Reenviar item depositado por ID original, alterado e formato antigo em UPDATE, INSERT, UPSERT, Home e editor. Concorrer com save e conferir rascunho. |
| S22 | Corrida de bloqueio | Alternar qual operação confirma primeiro e abortar a primeira em outra rodada. Repetir com combate, mapa, remoção e troca de Xerife. |
| S23 | COM-21 | Exercitar oferta, aceite, reconhecimento, retirada, reposição, consumo, entrega repetida, compra, fabricação, melhoria e desconto sem emissão dupla. |
| S24 | COM-22A | Comparar quatro políticas, oito gatilhos de A, três funções privadas de A, seis contratos, quinze concessões e nove relações. Sem evento direto de fichas. |
| S25 | Combate | Manter consulta. Negar operações durante combate e estados pendentes de ataque, reserva, recarga, reação, mira, instância e relíquia. Sem custo extra. Ao terminar, exigir liberação ainda vigente. |
| S26 | Ciclo de acesso | Fechar por mapa efetivo, troca de Xerife e fim explícito. Preservar por consulta do Xerife, início de sessão, renovação e reconexão. |
| S27 | Migração e exclusões | Repetir provisionamento e testar órfãos, retirados, ativo pessoal e estoque. Recusar exclusão, desvínculo e recriação destrutivos, inclusive durante pausa. |
| S28 | Histórico e privacidade | Conferir cursor sob empates, autor, relógio, direção, quantidade, acesso e troca de Xerife. Preservar recibos sem expor o histórico ao jogador. |
| S29 | UI e persistência | Após implementação do cliente, verificar teclado, foco, leitor de tela, tela estreita, carregamento, entrega concomitante, atualização com intenção pendente e rascunho. |
| S30 | Contingência e regimes | Pausar e retomar bloqueado após conferência. Testar com e sem COM-18, mudança de regime permitida ou vetada, guarda persistente e ausência de adesão automática. |

## 12. Limitações e parecer

- O encerramento narrativo tem contrato de servidor. A confirmação na interface e sua emissão ainda não existem. Não inferir o evento de sessões técnicas.
- Não foi conferida a existência de estoque real anterior. É necessária decisão de conciliação se aparecer fonte legítima ou registro sem origem demonstrável.
- Até existir política aprovada de arquivamento, a proteção é conservadora inclusive para mesa provisionada vazia e ficha com histórico. Não redistribuir bens de participante removido.
- Se uma mesa exigir compra, fabricação ou edição antiga exclusivamente por fotografia, manter a mesa sem habilitação até haver caminho compatível comprovado. O custo de recusas legítimas, a interação com gatilhos e a contenção por mesa ainda precisam ser medidos.
- A revisão não executou nem analisou o SQL com o servidor. A futura homologação precisa verificar compilação das funções, DDL, ACLs reais, correspondência das âncoras, contratos PostgREST, disputa de locks, efeitos dos gatilhos, rollback, sinais e controles positivos. Não existe evidência funcional nova nesta etapa.

**PLAT-02 — BLOCO A IMPLEMENTADO, AGUARDANDO HOMOLOGAÇÃO.**

O parecer é restrito ao backend candidato local. Sem liberação para Produção, ativação de mesa ou início do Bloco B.
