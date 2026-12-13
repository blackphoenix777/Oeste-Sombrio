# 09 · Implantação exclusiva da fase A em Produção

**COM-22A — FASE A IMPLANTADA E VALIDADA EM PRODUÇÃO**

**GO para solicitar a preparação da próxima release.** A validação cobre os 15 critérios desta fase. Publicação, F e B continuam fora desta autorização. A versão pública permanece 1.4.9.

13/12/2026 · Horários de Brasília (UTC−3). Os horários das [evidências sanitizadas](09-evidencias-fase-a.json) estão em UTC. [Manifesto desta execução](09-manifesto-sha256.tsv).

## Destino e escopo

- Supabase Oeste Sombrio, projeto `jxxhdqoyblykqiiyptsp`, branch `production`, us-east-1, ACTIVE_HEALTHY, servidor primário PostgreSQL 17.12 (170012, plataforma 17.12.0.002). A CLI e o conector confirmaram a identidade. D usou uma sessão nova via TLS, `postgres`, leitura repetível e sem XID atribuído.
- Worktree `integration/plat03-com22a`. Base ensaiada `de4dd0a22c52477e0b24a428a81283d3e4274305`, árvore `c2fe73fb0b4325f94f94e94efc9b166e0ac19bd2`. HEAD documental `2335349a719c6b9ba5e8cfc09e2947bc397dffba`. Contratos de `v1.4.9` no commit `08a41c59e8e204c970d435bc16b8a535fe9ef7d0`.
- Consultei [06](06-homologacao-integrada.md), [07](07-consolidacao-e-preparacao.md), [08](08-diagnostico-producao.md) e os relatórios `08-conciliacao-historico-producao.md`, `12-implantacao-efetiva-producao.md` e `13-validacao-complementar-producao.md` em `database/preparacao-149` da worktree com15. Reutilizei a conciliação e as provas negativas de laboratório. Nenhum ensaio destrutivo de privilégios em Produção.
- A autorização expressa do proprietário cobre exclusivamente A, o backup e a validação focalizada. O marcador de sessão cumpre a guarda técnica. As consultas e a aplicação usaram destino explícito. O conector serviu para o catálogo. Para controlar a versão numérica do histórico e manter a captura protegida localmente, usei a CLI.

## Ponto de recuperação

Captura nova `prod-pre-com22a-20261213-8b371c` em `%LOCALAPPDATA%\OesteSombrio\backups` na unidade C e na raiz de F. Criação exclusiva, ACL restrita ao usuário e SYSTEM, DPAPI CurrentUser. Nenhum backup anterior foi substituído. Os nomes dos objetos do Storage e o conteúdo de usuários permanecem protegidos.

| Verificação | Resultado |
|---|---|
| Consulta única somente leitura, TLS, 16h17min21s | 75 tabelas, 21 grupos de catálogo, 159 fragmentos, 2.859.772 bytes. Inclui Auth persistente, histórico, estrutura da aplicação, políticas, papéis, ACLs, funções, gatilhos, dependências e publicações. |
| SHA-256 do documento decifrado | `b67f784aaab02218949bb9d06576f761306769443426c02e9c2fe977dc64d380` |
| Storage | 6 objetos, 3.514.462 bytes. Tamanho, tipo, ETag e conteúdo conferidos. Os 75 resumos permaneceram iguais às 16h17min32s e novamente às 16h22min04s. |
| C e F | Banco, seis binários e manifesto interno por unidade. Releitura, decifragem e SHA-256 dos 16 arquivos. Hashes individuais no JSON. |
| Apoio local | Em cada cópia, `recuperacao/manifesto-sha256.tsv` cobre os oito arquivos protegidos e oito arquivos auxiliares de restauração. SHA-256 idêntico `23b9a3991b2ff5994dd0e9d7a695ccdb53845be3e0d7d460dc50940bbdd6ce4b`. |
| Recuperação isolada | PostgreSQL Supabase 17.12.0.000, rede interna exclusiva, sem portas expostas, socket local, área temporária em memória. Todas as 75 tabelas e 359 linhas recuperadas, zero diferenças de conteúdo. Seis binários reconstituídos e verificados contra os metadados e hashes. O SQL original de A passou no clone com os oito gatilhos. |

O teste cobre recuperação lógica proporcional a A. Não mede RTO, recuperação independente de DPAPI, outra máquina ou reconstrução de todos os serviços gerenciados. Os binários foram recuperados em área isolada, sem reenvio ao serviço. A [documentação de backups](https://supabase.com/docs/guides/platform/backups) distingue o banco dos arquivos do Storage.

## Controle da implantação e histórico

Consultei o [guia de migrações](https://supabase.com/docs/guides/deployment/database-migrations), a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push), o [changelog](https://supabase.com/changelog.md) e a ajuda local da CLI Supabase 3.4.0. A atomicidade foi verificada com a ferramenta utilizada.

1. A [fonte A](implantacao/20261213155349_com22a_a.sql) permaneceu intacta. 8.999 bytes, 156 LF, nenhum CR, SHA-256 `2b8b1d335aa4b295b33fd6e8f6f26c002f337963653412b9285e3b85ede7b9e7`. O [diagnóstico D](implantacao/D.sql) consta do manifesto.
2. Em uma cópia temporária para a CLI substituí apenas o `begin;` externo por `set local com22a.fase='A-revisada';` e retirei o `commit;` externo e a linha vazia final. A CLI forneceu a transação de aplicação e registro. A transformação inversa reproduziu integralmente a fonte. Unidade executada com 9.019 bytes, SHA-256 `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f`. Guardas, `lock_timeout` de 3 s, `statement_timeout` de 30 s, `search_path`, DDL e validações preservados.
3. Em outro PostgreSQL 17 descartável, só com estrutura sintética em loopback, uma restrição de ensaio rejeitou a gravação do histórico pela CLI com `23514`. Restaram a única versão inicial, zero gatilhos A e o privilégio anterior de anon. Removida a restrição local de ensaio, a CLI gravou 25 comandos e criou oito gatilhos. SHA-256 de `to_jsonb(statements)::text` em UTF-8, igual ao de Produção, `d1ba726d3518acc2f6ebde0ec63e75a0caf2abab16d73bb72f8241e91a5cecab`.
4. Área temporária com 35 arquivos anteriores verificados pelo manifesto conciliado `2a604314765b3c7845712df1789bc9d5375be4137eb33fb134bb7543569cbd1e` e somente A pendente. Nas posições 20–28, mantive os identificadores remotos `20261119145851`, `20261204235812`, `20261204235823`, `20261204235828`, `20261204235832`, `20261204235838`, `20261205000052`, `20261205000057` e `20261205000102`, na ordem conciliada. Nenhum reparo, inserção manual, reaplicação, seed, sincronização de Vault ou carga de papéis.
5. D inicial às 16h14min03s e repetição às 16h21min55s. Só variaram metadados de sessão e tempo. Três vínculos preexistentes, zero incompatíveis, zero nomes ocupados, zero bloqueios relevantes detidos ou em espera nas leituras. Conferidos os hashes, os gatilhos existentes, as quatro políticas, os privilégios, as funções e a publicação. Dois planejamentos idênticos indicaram apenas A.
6. Uma aplicação em Produção de **16h22min08,191s até 16h22min12,171s**, saída 0. A CLI confirmou o projeto e uma migração. Primeira confirmação independente às 16h22min18s. Não houve repetição.

```text
supabase db push --dry-run --skip-vault --remote=jxxhdqoyblykqiiyptsp --workdir "$area" --agent no
supabase db push --skip-vault --remote=jxxhdqoyblykqiiyptsp --workdir "$area" --agent no --yes
```

O histórico passou de 35 para 36 registros com `20261213155349 / com22a_a`. SHA-256 agregado sobre versão, nome e comandos em ordem de versão das 35 anteriores, antes e depois, `116dc05e72ba0cd3163e250268d727b12bbd828aa6fbb572f444cb54d71a69a6`. Conjunto final de 36 registros `ccb3b242252ac9dc8bff8736038d5fefc5fa974b88f00a383407992d0dc2c08b`.

## Privilégios e estrutura

Na tabela `public.fichas`, o conjunto completo abaixo corresponde a SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER e MAINTAIN.

| Papel | Antes | Depois |
|---|---|---|
| anon | Oito | Nenhum |
| authenticated | Oito | SELECT, INSERT, UPDATE e DELETE |
| PUBLIC | Nenhum | Nenhum |
| service_role | Oito | Oito |
| postgres, proprietário | Oito | Oito |

O catálogo confirmou zero ACLs por coluna nas dez colunas, zero opções de concessão aos clientes, nenhum outro papel assumível por eles, ausência de privilégio residual herdado, RLS ativa e as quatro políticas originais. Os 24 registros de privilégios padrão, os papéis e os vínculos entre papéis permaneceram iguais.

- O catálogo capturado passou de 255 para 258 rotinas, de 70 para 78 gatilhos e de 37 para 37 políticas. Nenhuma rotina ou gatilho anterior foi removido ou redefinido. No recorte de D, 227 → 230 rotinas e 136 → 139 definidoras.
- Em `com13_integridade`, `com22a_identidade()` valida a titularidade de novos vínculos, `com22a_sinal()` encaminha sinais diferidos e `com22a_agrupar()` controla a revisão por mesa e transação. As três pertencem a postgres, com SECURITY DEFINER, search_path vazio e execução restrita ao proprietário.
- `com22a_ultima_revisao` tem RLS, proprietário postgres, ACL exclusiva do proprietário, duas colunas, chave primária e chave estrangeira validada com exclusão em cascata a partir de `mesa_combate_sinais`. Sem acesso direto pelos clientes. Crescimento de um índice e sete restrições, incluindo os cinco gatilhos de restrição.
- Em `fichas` foram criados `com22a_identidade`, `com22a_ficha_vinculo` e `com22a_ficha_edicao`. Em `membros_mesa`, `com22a_membro` e `com22a_membro_edicao`. Em `mesas`, `com22a_xerife`. Em `mesa_combate_sinais`, `com22a_primeira_revisao` e `com22a_agrupar_revisao`. Os oito estavam habilitados, com dependências conferidas. Hashes das definições de funções e gatilhos, ACLs e metadados iguais aos do clone com a fonte original.

## Bateria focalizada

Três contas sintéticas com marcador exclusivo ausente na pré-consulta. Provisão e limpeza administrativas, sessões individuais de jogo por Auth e PostgREST como authenticated. Os testes exercitaram os contratos de `mesaScreen.js` e `mesaDeliveries.js` da tag pública. A gravação em lote foi uma verificação complementar do agrupamento. Não houve acesso à instalação do proprietário.

| ID | Resultado | Evidência |
|---|---|---|
| A01 | APROVADO | 36 versões. As 35 anteriores mantiveram a impressão agregada. Nome, versão e 25 comandos de A conferidos. |
| A02 | APROVADO | Removidas oito permissões de anon e quatro de authenticated. CRUD efetivo, sem delegação. |
| A03 | APROVADO | Proprietário, políticas e RLS de fichas preservados. A tabela privada também tem RLS. |
| A04 | APROVADO | O titular entrou pelo código e criou duas fichas vinculadas na mesma requisição. |
| A05 | APROVADO | Edição confirmada pela resposta e por releitura independente. |
| A06 | APROVADO | O Xerife listou duas fichas e conferiu o conteúdo sintético alterado. |
| A07 | APROVADO | Terceiro leu e alterou zero linhas, sem visibilidade do sinal. Tentativa de criar vínculo indevido recusada com HTTP 403 e SQLSTATE 42501. Nenhum avanço da revisão. |
| A08 | APROVADO | Desvinculação retirou visibilidade do Xerife. Revinculação aceita e confirmada. |
| A09 | APROVADO | Revisões 1 e 2 nos vínculos dos membros, 3 na criação, 4 na edição, 5 e 6 na desvinculação e no retorno, 7 na persistência do recibo. |
| A10 | APROVADO | Duas fichas na mesma transação fizeram a revisão passar de 2 para 3. As operações seguintes avançaram uma unidade cada no escopo observado. |
| A11 | APROVADO | Envio repetido com o mesmo identificador produziu uma entrega. Item, quantidade, saldo e único recibo persistiram antes da confirmação. `gerenciar_combate` iniciou e encerrou a sessão sintética, com releitura pelo membro e revisões históricas 8 e 9. |
| A12 | APROVADO | Dez relações de jogo preservadas, incluindo fichas, e ambas as publicações mantidas. |
| A13 | APROVADO | Compatibilidade funcional nos contratos ensaiados da 1.4.9 para entrada, lista, edição, salvamento, entrega, combate e sinais. Alcance limitado às chamadas descritas. |
| A14 | APROVADO | Zero recursos sintéticos remanescentes nas verificações de Produção. |
| A15 | APROVADO | Catálogo após a aplicação e após a limpeza coincidentes no recorte de D, exceto horários e idade de sessão. Diferenças com o backup explicadas abaixo. |

## Integridade, erros e limpeza

- Validação funcional entre 16h24min34s e 16h24min39s. Saída global das três sessões, seguida da conferência de zero sessões e zero refresh tokens ativos. Isso não prova invalidação retroativa de JWT antes de expirar. Limpeza por marcadores, IDs e titularidade entre 16h25min04s e 16h25min06s. Removidos o token de cena, duas fichas, a mesa e as três contas. As dependências foram verificadas após as cascatas.
- Às 16h25min29s, zero contas, perfis, identidades, sessões, vínculos, fichas, mesas, tokens, entregas, sinais e marcas da execução. Às 16h25min31s, dos 75 resumos de dados anteriores, só o histórico de migrações mudou. Equipamentos, recibos, inventários, fichas, saldos, dados de Storage e demais relações preexistentes conferiram. A única variação da sequência de Auth foi o avanço de `last_value` em três posições pelos logins. Não se tentou recuá-la.
- Nenhum 55P03, PT409, erro inesperado de autorização, falha de confirmação ou duplicação de revisão observado. A negativa 42501 era prevista. O 23514 ocorreu apenas no ensaio local de reversão. As leituras de bloqueios são pontuais. Não houve carga, contenção provocada, telemetria adicional nem repetição de S01–S20, COM-24 ou U01–U20.
- Contêineres e rede temporários removidos. O inventário de contêineres, volumes e redes voltou aos valores iniciais. Os arquivos de trabalho foram removidos. O encerramento normal do Docker Desktop excedeu o prazo e o último estado observado foi `stopping`. O Windows ainda mantinha em uso a pasta vazia `.qa-a-8b371c`. Nenhum processo foi forçado. As duas cópias protegidas e o material de recuperação permanecem disponíveis.
- Não houve restauração ou reversão em Produção. Em caso de regressão posterior, preservar o estado atual, conferir versão e dependências, reproduzir em clone e submeter uma correção específica à autorização. Evitar restauração sobre dados novos ou recomposição indiscriminada dos privilégios antigos.

## Realtime, decisões e limites

`supabase_realtime` manteve `mesas`, `fichas`, `eventos_mesa`, `mesa_tokens`, `mesa_combate_sinais`, `mesa_mapa_sinais`, `itens_entregues_pendentes`, `mesa_token_status`, `mesa_6b_aberto` e `mesa_6b_instancia`. Colunas, filtros, dez identidades de réplica padrão e eventos INSERT, UPDATE, DELETE e TRUNCATE preservados. `supabase_realtime_messages_publication` manteve sua configuração e a entrada `realtime.messages`. A primeira comparação de identidades incluiu essa 11ª entrada, externa aos esquemas do backup. A conferência separada confirmou identidade padrão atual para ela, sem comparação histórica direta desse atributo. A bateria mediu a produção e releitura de sinais no banco. Não mediu entrega pelo WebSocket ou o comportamento da interface nativa sob concorrência.

**DEC-08 preservada. DEC-09 vigente** exclusivamente para a exposição histórica de UUID e metadados de eventos DELETE de `public.fichas`. Não se presume que a 1.4.9 tenha o tratamento de conflitos do cliente integrado. S19 continua sendo uma limitação para coexistência irrestrita. Os riscos de DELETE de itens pendentes e identificadores de mesas e sinais continuam separados.

**F suspensa.** `entrar_mesa_por_codigo`, `entrar_na_mesa_por_codigo`, `handle_new_user`, `iniciar_nova_sessao_mesa`, `is_mestre_da_mesa` e `rls_auto_enable` mantiveram contratos, definições e permissões. O uso externo da primeira RPC segue sem esclarecimento. Nenhuma revogação parcial.

**B em NO-GO.** Não se iniciou a janela de transição. A retirada de fichas depende de distribuição, adoção, decisão sobre clientes antigos, autorização específica e validação posterior. O próximo passo admissível é solicitar a preparação da release. Não houve publicação, push, merge, tag, compilação, instalação, alteração do canal, ativação de automações ou intervenção no projeto remoto de Homologação.
