# PLAT-02 · Homologação focalizada do Bloco A

14/12/2026 · Horários de Brasília · Branch local `feature/plat02-stash-backend`

**PLAT-02 — BACKEND NÃO HOMOLOGADO, NO-GO PARA O BLOCO B.**

## Decisão

O stash transferiu itens nos dois regimes. **Sem COM-18, o provisionamento impediu quatro gravações legítimas que a mesa de controle aceitou.** Compra, fabricação, consumo e edição de atributo perderam o caminho local de persistência. O controle de localização pessoal, a edição de nota e a entrega autorizada continuaram funcionando. Liberar o frontend nessas condições faria o jogador perder operações de inventário. O requisito é atender aos dois regimes.

Também não foi possível comprovar equivalência integral com a pré-história das funções da COM-22A sem importar o backup proibido. A reprodução local dos efeitos e o ensaio de preservação estão discriminados abaixo. Os contratos ficam **provisórios**. Não há indicação para implantar, habilitar mesas ou iniciar o Bloco B.

[Dados sanitizados](03-evidencias-backend.json) · [Manifesto SHA-256](03-manifesto-sha256.tsv) · [Reprodução](../../tests/plat02/LEIA-ME.md) · [Candidata](migracoes-candidatas/A-stash-coletivo.sql) · [Planejamento](01-auditoria-e-planejamento.md) · [Implementação inicial](02-implementacao-bloco-a.md)

## Revisões e ambiente

| Referência | Identidade |
|---|---|
| Base oficial | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| Árvore preservada de 39 migrações | `58cebb071ae983dd8aec703192e025487041c472` |
| Fonte original e registro anterior | `3dbb830e4032bcbb36c6dcc6fb3b1a4effbfaaff` e `d7ed73b0fddc192759e1341090728da458a1f4c9` |
| Original, 48.227 bytes | `77f273d99ecc4a23ca4037a23af4adacddb6aab8f7f298af4cbf4faac98dd118` |
| Revisão ensaiada e auxiliares | `d65e4ff6a6cc6c0f2c655d942a67fffd0aa669fe` |
| Final, 48.755 bytes | `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` |

O arquivo da revisão inicial é recuperável no mesmo caminho no commit 3dbb830. O commit documental ab93ae1b6d10a1dccc84a0b4a7a23830cf41519e registra as evidências. A revisão de integridade fixa LF inclusive no próprio arquivo de atributos. O manifesto abrange relatório, evidências, candidata, referências e auxiliares, excluindo a si próprio.

Docker Desktop inicialmente parado. Na leitura inicial do Windows havia 1.462.348 KiB físicos livres de 8.273.864 KiB e cerca de 25 GB livres em C. Docker Engine 29.1.3, PostgreSQL 17.12, WAL lógico, Auth 2.199.0, PostgREST 14.18, Realtime 2.177.1, Node 24.12.0 e pg 8.16.3. Dois ciclos sucessivos de um laboratório, diagnóstico e reprodução limpa. Imagens locais sem pull, rede exclusiva `plat02-b1697378`, credenciais aleatórias por ciclo, banco em tmpfs e portas vinculadas apenas a 127.0.0.1. Banco 56381, Auth 56382, REST 56383 e Realtime 56384. Uma ponte efêmera de loopback forneceu o Host do tenant ao WebSocket. Não houve vínculo com projeto hospedado. A rede Docker não foi configurada para impedir toda saída. As conexões do ensaio foram locais.

O banco inicial subiu às 11h29. A descoberta de wal2json pelo caminho de pg_config não correspondia ao empacotamento Nix. Um slot lógico temporário confirmou carregamento real nos dois ciclos. Na preparação foram corrigidos o segredo obrigatório de métricas do Realtime e o grupo padrão do GoTrue que inicialmente produzia role vazia. Também foram ajustados o formato de catálogos em array, o escape do bloco de falha induzida e os limites de transação do reconstrutor. Uma escrita direta de combate foi negada pelo controlador histórico. Os ensaios usaram `gerenciar_combate` com token de teste. Não houve desativação de guardas.

## Base e limites de equivalência

Foram utilizados os 39 arquivos oficiais, sem renomear, editar ou registrar migrações manualmente. A pré-história foi construída com tabelas de aplicação sintéticas e estrutura mínima de Storage para suas políticas. Auth, PostgREST e Realtime foram serviços reais. Não se utilizou serviço de arquivos Storage, binário desktop ou base restaurada.

As posições 1–36 e 39 executaram suas fontes. Os registros [14](../com22a-privacidade-privilegios/14-homologacao-f1-f2.md) e [13](../com22a-privacidade-privilegios/13-revisao-f1-f2.md) explicam a origem dos contratos históricos e das políticas. As cinco funções prévias de convite legado, cadastro, RLS automática, autoridade e início de sessão têm implementações sintéticas neste laboratório. O convite atual vem da migração oficial. No ciclo final foram reproduzidas 21 dependências em 19 políticas, incluindo três de Storage, e o evento administrativo ensure_rls.

**Limitação nas posições 37–38.** A F1 recusou o hash da definição de handle_new_user e a F2 recusou o de entrar_mesa_por_codigo. Cada tentativa foi desfeita até o savepoint. Para modelar o estado posterior, o preparador aplicou separadamente apenas os comandos de search_path e revogação extraídos dos arquivos. Nenhum arquivo histórico foi alterado ou marcado como aplicado. No diagnóstico anterior, também faltava o evento DDL, reproduzido no segundo ciclo. Não houve ajuste de privilégios para fazer o stash passar. A candidata PLAT-02 executou integralmente, com as próprias guardas, nos dois ciclos. Não há prova de replay integral das 39 unidades em ambiente idêntico ao gerenciado.

## Aplicação, catálogo e transformação

Em cada ciclo, uma exceção antes do COMMIT da candidata reverteu o DDL. A captura de funções, ACL, políticas, gatilhos e publicações voltou à inicial e o controle não existia. A fonte íntegra foi aplicada em seguida. As pré-condições privadas foram exercitadas. A integração com o registro atômico da CLI permanece futura.

Em `verificar_origem_ficha()`, as âncoras começam nos deslocamentos 1904 e 5538 do corpo original em caracteres, base zero, linhas 19 e 63. O verificador montou o resultado esperado por fatias do corpo anterior e comparou o corpo inteiro e o DDL completo com o catálogo posterior. A comparação incluiu OID no mesmo cluster, dono, assinatura, SECURITY DEFINER, configuração, ACL e dependências nas duas direções. Nenhum campo divergiu do esperado. O trecho econômico ficou no ramo COM-18. A partir da trava de mesa o mesmo trecho de procedência atende também ao controle provisionado.

| Conteúdo | SHA-256 |
|---|---|
| Corpo anterior | `b739449cffdc24960a00fd0c6d8ce0bf46c751905547a729c52672861405055d` |
| Corpo posterior | `13ee946d2c71dfc366ca1c2cdc29d338c5aa800b8c55cf8f7164506fb1bfef14` |
| DDL anterior | `c58a7064b21da5a96eae29b3b4c1324e5996a39c370e221df26de3b7c0c728ea` |
| DDL posterior | `3d96a71d83a75cdd84dae9f59d120704567bafd694b5f9c97d8adee7098942ab` |
| Intervalo econômico intacto | `6856ff58ec16d00d19b40d5d9b885048eb5f4d10c76b1cb5e821d44f71a0bc10` |
| Procedência a partir da segunda âncora | `2207dda1a016347cdac58d68fb0ad873dc2bd728ca06af4c5bf2de76deb43dc1` |

## Falhas e correções

1. **Itens sem carga.** Na original, o item corpo a corpo e a pilha de munição receberam PT409 EQUIPAMENTO_INDISPONIVEL em ambos os regimes. O catálogo agrupa listas sem carga em armas. A função `plat02_disponivel` passou a admitir a ausência de ambos os campos somente em armas_corpo_a_corpo, municoes e municoes_alquimicas, sem capacidade numérica nos atributos, sem carregador automático e sem contagem positiva. Um par incompleto continua inválido. Nenhum contador foi fabricado. O normalizador de `dist/js/inventoryUI.js` pode preencher valores ao reserializar uma representação antiga. Essa interação visual continua sem prova.
2. **Oferta vigente.** A COM-21 grava a resposta removendo chaves JSON nulas. Comparar o objeto pessoal bruto, com originalAttrs nulo, permitiu depósito durante uma oferta pendente. A guarda passou a comparar a mesma projeção sem nulos da resposta, mantendo os dois timestamps e a versão. Após correção o depósito foi negado. Depois de uma edição válida que invalidou a oferta, o depósito passou e o aceite antigo foi recusado. O objeto armazenado no equipamento não é reduzido por essa comparação.
3. **Provisionamento.** O verificador PL/pgSQL acusou inicialização implícita de JSONB e variável sem leitura. Foram usados cast explícito e PERFORM para existência. Não restaram diagnósticos nas funções novas. Persiste um aviso na inicialização histórica de `anteriores` em verificar_origem_ficha, fora da mudança autorizada.

Repetiram-se primeiro os casos atingidos. A aplicação limpa validou o arquivo integrado e a regressão de provisionamento, disponibilidade, concorrência, entrega, sinais e salvamentos. Dois ajustes do ensaio importam para a interpretação. O Realtime podia entregar revisão anterior logo após a inscrição, por isso revisões anteriores foram guardadas à parte e comparadas à leitura do servidor. No teste de SET ROLE foi necessário mudar a autorização da sessão para o papel de cliente porque somente mudar o papel corrente deixava a autoridade original da conexão administrativa.

## Inventário e impedimento de liberação

O ensaio deriva objetos de `dist/data/equip/catalog-index.json` e das respectivas listas. As amostras representam as estruturas do catálogo e da ficha, com IDs sintéticos. Em cada regime dez idas e voltas completas mantiveram 34 unidades ativas no conjunto, incluindo outras fichas. A comparação integral após retorno verificou ID, atributos, originais, melhoria, carga, capacidade, contagem, quantidade e localização pessoal. Houve uma recusa separada para equipado, carga parcial fracionada, recarga, reserva de reação e registro de instância. Os casos de reserva e vínculo usaram estados privados sintéticos, sem reproduzir as operações completas de combate.

No fracionamento de sete unidades, duas seguiram para novo ID e as cinco restantes foram fundidas nele. No retorno ocorreu divisão e fusão até recompor sete. A pilha de dez munições passou por quatro no coletivo e seis pessoais, voltando a dez. Foram rejeitados 0, -1, fração, excesso sobre a origem, inteiro fora do limite, versão de destino vencida e fusão incompatível. Os registros de operação permitem seguir os IDs técnicos. Os testes não autenticam procedência de bens reais.

| Operação observada | Controle sem COM-18 e sem stash | Sem COM-18 provisionada | Com COM-18 provisionada |
|---|---|---|---|
| Compra | Foto local aceita | Recusada por ausência de emissão | Compra oficial por RPC confirmada |
| Fabricação | Foto local aceita | Recusada por ausência de emissão | Parametrização, início, passagem de tempo e conclusão com sucesso |
| Consumo | Redução local aceita | Recusada por divergência | Consumo de pilha confirmado |
| Atributo | Alteração local aceita | Recusada por divergência | Melhoria autorizada pelo Xerife confirmada |
| Localização pessoal | Aceita | Aceita | Caminhos pessoais específicos avaliados pela COM-21 |
| Entrega do Xerife | Fora do controle específico | Uma entrada mesmo com repetição | Uma entrada mesmo com repetição |
| Retirar, repor, oferta, aceite | RPCs dependem do regime histórico | RPCs específicas continuam indisponíveis, sem prova de substituto local completo | Retirada, reposição e transferência entre personagens confirmadas |

No controle com COM-18 não provisionado houve reconhecimento pelo Xerife. Fichas avulsas aceitaram inserção e gravação de inventário. Ambas as mesas sem provisionamento aceitaram edição legítima e recusaram liberar stash. O provisionamento de teste fez atestação sintética inclusive para medir incompatibilidades. Isso não comprova a inexistência de fonte anterior ou a homologação de escritores reais.

A causa está na combinação de `verificar_origem_ficha`, `proteger_municao_confirmada` e conferência da projeção com o registro privado. Sem adesão, o catálogo e a fabricação podem enviar apenas o resultado local, conforme `dist/js/catalogModal.js` e `dist/js/cylinder.js`. O servidor não recebe uma prova de emissão que diferencie essa operação de uma recriação por outro ID. As RPCs históricas de compra, ofício e `operar_equipamento` devolvem 55000 sem adesão. Abrir a aceitação de JSON arbitrário recriaria o risco de duplicação. Ativar COM-18 ou impor sua economia também contrariaria a decisão 09.

**Decisão necessária antes de avançar.** Definir quem pode confirmar a origem, preço, custo e transformação de itens no regime local e qual o contrato de transição para clientes antigos. Recomenda-se separar a confirmação da operação pessoal da adesão ao combate, mantendo a política econômica desse regime. Até essa definição e novo ensaio de continuidade, manter as mesas sem ativação. Não foi introduzida regra econômica ou narrativa.

## Matriz de homologação

A matriz abrange a camada de servidor. S20 separa segurança de gravação de compatibilidade completa. S24 distingue preservação no clone de equivalência histórica. Nenhum resultado constitui homologação de interface.

| ID | Cenário | Com COM-18 | Sem COM-18 | Evidência e limite |
|---|---|---|---|---|
| S01 | Provisionamento | APROVADO | APROVADO | Novo e existente, estoque vazio bloqueado, atestação e fotografia recusadas, segunda conexão 55P03. Duplicidade de ID em ficha exercitada no controle sem adesão. |
| S02 | Liberação | APROVADO | APROVADO | Somente Xerife atual. Repetição recuperou a confirmação da versão 2. |
| S03 | Bloqueio | APROVADO | APROVADO | As duas direções negadas. Versão anterior recusada após liberação. |
| S04 | Perfis e permissões | APROVADO | APROVADO | Cinco RPCs, testes HTTP de perfis, ACL, acesso privado e SET ROLE. |
| S05 | Depósito integral | APROVADO | APROVADO | Débito pessoal e crédito coletivo na mesma identidade. |
| S06 | Retirada integral | APROVADO | APROVADO | Ficha própria, recusa de ficha alheia, retorno integral e controle do Xerife titular. |
| S07 | Consulta bloqueada | APROVADO | APROVADO | Xerife e dois membros leem uma unidade. Nenhum deles consegue retirar. |
| S08 | Última unidade | APROVADO | APROVADO | Um vencedor, conflito sob trava e insuficiência após releitura pelo perdedor. |
| S09 | Simultaneidade | APROVADO | APROVADO | Depósitos e retiradas distintos serializados, segunda operação confirmada após liberação da trava. |
| S10 | Repetição | APROVADO | APROVADO | Mesmo UUID e termos devolvem recibo. Outro ator e mudança de quantidade recusados. |
| S11 | Falha transacional | APROVADO | APROVADO | Sete interrupções por regime, inclusive após a projeção e na validação diferida. CLI futura excluída. |
| S12 | Resposta perdida | APROVADO | APROVADO | Socket interrompido antes e depois do commit. Consulta não encerra, fechamento explícito impede pedido tardio. |
| S13 | Atributos | APROVADO | APROVADO | Dez comparações completas de ida e volta por regime, incluindo objeto modificado. |
| S14 | Munição | APROVADO | APROVADO | Carga parcial e completa, contador, capacidade e representações sem carga. Fração incompatível negada. |
| S15 | Pilhas | APROVADO | APROVADO | Divisão, fusão, fonte esgotada, versão de destino, limites de inteiro e incompatibilidade. |
| S16 | Isolamento | APROVADO | APROVADO | Mesa alheia, participante externo, ficha de outra sala real do ensaio e titular inválido. |
| S17 | Perda de autoridade | APROVADO | APROVADO | Ex-Xerife sem histórico, comando e recibo de acesso. Removido sem acesso às cinco funções. |
| S18 | Reconexão | APROVADO | APROVADO | Refresh de Auth, nova conexão e releitura. Reinício de programa e troca visual de conta adiados. |
| S19 | Sinais | APROVADO | APROVADO | Canal e extensão confirmados, revisão nova única e releitura, sem dados pessoais no payload. |
| S20 | Clientes antigos | INCONCLUSIVO | REPROVADO | Requisições antigas inseguras barradas nos dois. Sem adesão há gravações comuns perdidas. Com adesão não se comprovou toda a serialização histórica. |
| S21 | Salvamento desatualizado | APROVADO | APROVADO | Fotografia, alteração de ID, texto legado, INSERT, UPSERT, entrega repetida e recibo antigo. Edição de nota aceita. Oferta antiga ensaiada com adesão. |
| S22 | Corrida de bloqueio | APROVADO | APROVADO | Duas ordens de bloqueio. Combate, mapa, Xerife e remoção em transações concorrentes abortadas. Save concorrente confirmado. |
| S23 | COM-21 | APROVADO | REPROVADO | Operações reconhecidas com adesão passaram. Sem adesão, quatro gravações legítimas do controle foram recusadas após provisionar. |
| S24 | COM-22A | INCONCLUSIVO | INCONCLUSIVO | Catálogo e efeitos locais preservados. Cinco funções pré-históricas substituídas por contratos sintéticos. F1 e F2 não passaram integralmente nas guardas. |
| S25 | Combate | APROVADO | APROVADO | Controlador real, consulta disponível, recarga, reação reservada, equipado e instância recusados. Sem homologação geral do motor. |
| S26 | Ciclo de acesso | APROVADO | APROVADO | Mapa efetivo, mesmo mapa, troca de Xerife, comando de encerramento inclusive durante combate e renovação técnica. |
| S27 | Migração e exclusões | APROVADO | APROVADO | Rollback e aplicação da proposta. Veto de exclusão de mesa inclusive vazia, ficha com bens ou apenas histórico, troca de dono e desvinculação. |
| S28 | Histórico | APROVADO | APROVADO | 28 registros empatados por regime, página de 3, autorização, recibos mínimos e painel anterior. |
| S29 | Interface e persistência | NÃO EXECUTADO | NÃO EXECUTADO | Interface inexistente. Persistência de servidor coberta nos demais cenários. |
| S30 | Contingência e regimes | APROVADO | REPROVADO | Pausa e retorno bloqueado preservam bens. Adesão posterior não remove a guarda. Continuidade operacional sem adesão reprovada. |

## Concorrência, falhas e persistência

Os ensaios combinaram conexões PostgreSQL independentes sob papel authenticated e identidade da sessão sintética com requisições PostgREST. Os horários do JSON são leituras do relógio do servidor imediatamente após a confirmação observada, em UTC. São marcadores de ordem, sem pretensão de medir a gravação física do WAL.

- Na disputa sem COM-18, o vencedor confirmou a última unidade às 11h45min41s083348. O concorrente recebeu OCUPADO durante a transação e ESTOQUE_INSUFICIENTE após releitura. A retirada de outro item confirmou às 11h45min41s134805. Com COM-18, a mesma sequência produziu os marcadores 11h45min44s840467 e 11h45min44s873981.
- Movimento concorrente a um bloqueio ainda aberto recebeu conflito. Com o bloqueio confirmado, a resposta passou a ACESSO_BLOQUEADO. Na ordem inversa o bloqueio encontrou a trava do movimento. O salvamento concorrente aguardou até o limite local e houve negativa de versão antiga após outro save confirmado. Mapa, Xerife, participação e início de combate foram disputados com a primeira transação aberta e depois abortada. As respectivas mudanças confirmadas foram verificadas separadamente.
- Sete gatilhos de falha temporários, instalados e retirados individualmente, abortaram recibo, origem, destino, ficha, revisão, sinal e efeito diferido. A impressão SHA-256 do conjunto de equipamentos, fichas, movimentos, controle, revisão e marca de transação coincidiu antes e após cada falha. Os hashes de cada regime estão em `grupos.race`, nos registros de sete fotografias iguais. A prova não cobre sequências, logs físicos ou histórico da CLI.
- Queda do socket antes do commit desfez a operação. A consulta retornou desconhecido, o encerramento explícito gravou o marcador e o pedido tardio foi negado. Na queda posterior ao commit, a reconciliação recuperou confirmado. A prova pós-commit descartou a resposta de uma transação SQL já executada, sem simular perda real de internet. `reconciliar_equipamento` usa a trava do ator mesmo sem COM-18. Consultar duas vezes não encerrou a intenção.
- A proteção de saída recusou inclusive a ficha do Xerife que já tinha depositado todo o inventário e mantinha histórico, e a mesa provisionada vazia. A saída direta de COM-18 com equipamentos foi vetada pela COM-21. Na outra mesa a adesão explícita posterior preservou o bloqueio. A pausa técnica não apagou bens e a retomada permaneceu bloqueada. Arquivamento, redistribuição e encerramento definitivo continuam sem política nova.

## Segurança, sincronização e camadas

O [changelog](https://supabase.com/changelog.md), a [mudança de privilégios da API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), as [orientações de funções](https://supabase.com/docs/guides/database/functions) e a documentação de [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) orientaram a verificação separada de execução, RLS, autorização e canal.

As cinco funções públicas tiveram chamadas reais pelo PostgREST. Somente authenticated tem EXECUTE entre os papéis de cliente. A verificação de privilégios efetivos e papéis assumíveis não encontrou via para os auxiliares privados. Com autorização de sessão anon e authenticated, as três escritas privadas e as duas tentativas de SET ROLE por papel deram 42501. A API recusou o esquema privado com PGRST106. As cinco RPCs devolveram 401 ao anônimo sem login e 403 ao login anônimo, externo e removido, com código 42501. Xerife não movimentou ficha de terceiro. O ex-Xerife perdeu acesso ao histórico, ao recibo de liberação anterior e ao comando de acesso. Os testes de painel e reconciliação antigos não exibiram o histórico completo.

O advisor de segurança Supabase CLI 3.2.0 retornou “No issues found” com destino explícito 127.0.0.1:56381. Esse resultado não garante a segurança de regras de negócio. O verificador `plpgsql_check` cobriu as funções PL/pgSQL candidatas e a função de origem. As guardas de papel e a evidência de execução são separadas dessa análise.

Antes e depois da candidata foram comparados integralmente os seis contratos públicos locais, as quatro políticas e a ACL da tabela de fichas, os oito gatilhos e três funções de A e as nove relações publicadas. Quinze concessões diretas, os dois caminhos protegidos e a restrição do convite antigo permaneceram no clone. A DEC-08 foi exercitada pela recusa de retitulação. A DEC-09 permanece encerrada no recorte histórico, sem republicar fichas ou introduzir DELETE como sinal. O laboratório não revalida a privacidade de todos os eventos do serviço gerenciado.

Em cada regime, a inscrição real obteve resposta de adesão e confirmação da extensão postgres_changes. O sinal de acesso elevou a revisão de 8 para 9 e o depósito de 9 para 10, cada qual uma vez na janela observada. Após renovar Auth e abrir outro canal, a releitura encontrou o item. O registro novo continha exclusivamente mesa_id e revisao. No caso com COM-18 chegou também a revisão 8, anterior ao comando. Foi separada da contagem de revisões novas. A janela adicional de observação foi 450 ms. Não é garantia de entrega única em qualquer rede.

A camada de API reproduziu formas de gravação integral por ID da 1.4.8, escrita condicional da 1.4.9 e releitura, edição atual e fotografia obsoleta da 1.4.10. O filtro antigo não encontrou linha. Um filtro atual permitiu editar nota. O modelo de dados apresentou a incompatibilidade documentada em S23. O cliente não foi executado. Normalização completa, rascunhos, atualização visual e persistência do estado local permanecem sem homologação.

## Contratos observados para integração futura

As assinaturas da [seção 5 do relatório 02](02-implementacao-bloco-a.md#5-contratos-públicos-para-o-bloco-b) foram mantidas. Todas retornam JSONB e usam identidade autenticada e autoridade vigente. As mudanças são internas. **Não congelar os contratos como definitivos** até resolver S23 e repetir os controles afetados.

| RPC e parâmetros | Resultado observado e uso |
|---|---|
| `plat02_ler_stash(p_mesa uuid, p_ficha uuid = null)` | Indisponibilidade técnica devolve habilitado falso. Caso contrário inclui liberado, combate, acessoEfetivo, xerife, versaoAcesso, revisaoEstoque, estoque e, para ficha própria, pessoais e fichaAtualizada. A lista coletiva inclui ID, nome, quantidade, versão, grupo, lista, melhoria, munição e capacidade. |
| `plat02_acesso(p_mesa uuid, p_op uuid, p_acao text, p_versao bigint)` | Xerife. liberar, bloquear ou encerrar_sessao_narrativa. Retorna op, situacao, versaoAcesso, liberado e revisaoEstoque. Encerramento explícito durante combate impede reabertura ao terminar. Não há produtor de interface nesta etapa. |
| `plat02_movimentar(p_mesa uuid, p_op uuid, p_direcao text, p_ficha uuid, p_item text, p_quantidade integer, p_versao_item bigint, p_versao_acesso bigint, p_ficha_atualizada timestamptz, p_fundir text = null, p_versao_destino bigint = null)` | depositar ou retirar. Fusão requer os dois argumentos finais. Retorna op, situacao, versaoAcesso, revisaoEstoque, destino e quantidade. Foto com 123456 microssegundos truncada para milissegundos foi rejeitada. Conservar a string original e a precisão das versões. |
| `plat02_historico(p_mesa uuid, p_limite integer = 30, p_antes timestamptz = null, p_antes_op uuid = null)` | Xerife vigente. Lista de op, instante, responsavel, evento, acesso e estoque. Ordem decrescente por instante e UUID. Limite de 1 a 100 e cursor exclusivo completo. Empates foram induzidos apenas nos registros sintéticos do ensaio. |
| `plat02_recibo(p_mesa uuid, p_op uuid, p_encerrar boolean = false)` | Somente o próprio resultado com autoridade vigente. confirmado, desconhecido ou encerrado. Verdadeiro pode gravar marcador terminal. Não reaproveitar um UUID com novos termos nem enfileirar movimento offline. |

Usar 42501 para invalidar o contexto de autoridade e 55000 para indisponibilidade de regime ou função. Em PT409 distinguir ACESSO_BLOQUEADO, COMBATE_ATIVO, ESTOQUE_INSUFICIENTE, ESTADO_DESATUALIZADO, EQUIPAMENTO_INDISPONIVEL, PILHA_INCOMPATIVEL, OPERACAO_INCOMPATIVEL e OCUPADO. O código 55P03 pode sair dos auxiliares históricos. Reconsultar o estado e o recibo se a resposta for incerta. Não repetir às cegas. Formatos, cursores ou limites inválidos podem retornar 22023, 22P02 ou 22003. Os comandos executados não cobrem todas as combinações de exceções históricas.

## Limpeza e limites da entrega

Os dois ciclos tiveram seus quatro contêineres identificados por nome, rede e rótulo, parados e removidos com seus recursos temporários. O banco final continha 30 usuários e perfis sintéticos, 19 mesas, 47 fichas e zero sessões Auth antes do descarte. O banco em memória, as redes e as credenciais foram removidos. Não houve volume de dados persistente do laboratório. A listagem final tinha os mesmos dois contêineres preexistentes parados, as quatro redes originais e 45 volumes, sem recursos rotulados da suíte. Não houve limpeza global ou encerramento forçado de processos do proprietário.

O Docker Desktop estava parado antes do ensaio. Duas solicitações normais de parada excederam os prazos de 100 e 110 segundos. A última leitura da CLI indicou `stopping`, com processos do Desktop ainda presentes. O retorno integral ao estado inicial não está confirmado. Isso é separado da remoção verificada do laboratório.

Nenhuma consulta a Produção ou Homologação remota, importação de backups ou contas reais, execução do aplicativo, instalação, compilação, nova migração oficial, push, merge ou publicação. A versão 1.4.10 e as decisões anteriores permanecem preservadas. Os textos do relatório 02 que descrevem homologação ainda não executada referem-se à revisão inicial. Esta entrega registra o resultado posterior.

**PLAT-02 — BACKEND NÃO HOMOLOGADO, NO-GO PARA O BLOCO B.**
