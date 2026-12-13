# 08 · COM-22A · Diagnóstico D em Produção

**D concluído em 13/12/2026. Nenhuma alteração foi realizada no banco.** O diagnóstico confirma o estado anterior a A, F e B. A publicação atual ainda inclui `public.fichas`. Não há autorização de implantação.

| Fase | Conformidade | Impedimentos | Parecer |
|---|---|---|---|
| D | Primário confirmado, leitura protegida, 35/35 migrações, catálogo conciliado | Nenhum para o diagnóstico. Limites de observação abaixo. | **Concluído** |
| A | Pré-condições de catálogo atendidas, nomes livres e sinais compatíveis | Exige autorização separada, conferência de vigência de D, validação dos novos vínculos e acompanhamento de contenção | **GO para solicitar implantação independente** |
| F | Seis contratos íntegros, privilégios e namespace compatíveis com a proposta | Não há prova de ausência de consumidores externos da RPC legada de convite | **NO-GO por enquanto. Manter F suspensa.** |
| B | Publicação anterior ao corte confirmada. Gatilhos de A ainda ausentes | Adoção não comprovada, 1.4.8 incompatível com o corte, limitações da 1.4.9, S19 e decisão do proprietário | **NO-GO imediato** |

## Destino, autorização e controles

O conector Supabase identificou **Oeste Sombrio**, projeto `jxxhdqoyblykqiiyptsp`, us-east-1, ACTIVE_HEALTHY, imagem 17.12.0.002. Referência e região iguais às de Produção nos relatórios 08, 12 e 13 da preparação 1.4.9. A listagem de branches não retornou uma entrada padrão utilizável. O vínculo com `production` foi conferido pelo identificador exato do projeto informado pelo proprietário, pelo destino da CLI registrado em 13 e pelas assinaturas do histórico e catálogo. O servidor respondeu PostgreSQL 17.12, banco `postgres`, primário, `pg_is_in_recovery() = false`. Sem consulta ao ambiente de Homologação.

- Branch `integration/plat03-com22a`. Revisão ensaiada `de4dd0a22c52477e0b24a428a81283d3e4274305`, árvore `c2fe73fb0b4325f94f94e94efc9b166e0ac19bd2`. Documentação `2335349a719c6b9ba5e8cfc09e2947bc397dffba`. Versão pública de referência 1.4.9. PLAT-03 no escopo NSIS, COM-22A com a ressalva de coexistência.
- Horários UTC. Pré-verificação às 18:56:40.718, histórico às 18:57:32.163. Amostras internas de D às 18:59:10.093695 e 18:59:10.158623, correspondentes a 15:59:10 em São Paulo. Conferência de representação de funções às 18:59:46.071. Os horários são de consultas, sem inferir a duração total por diferença entre as amostras.
- Cada lote foi enviado inteiro pelo conector ao projeto explícito. Sessão de gerenciamento `mgmt-api`, TLS, porta PostgreSQL 5432, backend do tipo `client backend`, usuário da sessão e efetivo `postgres`. Acesso de leitura ao histórico e catálogo confirmado. Sem URL do pool transacional compartilhado. Em D, o backend iniciou 15 ms antes da transação. A guarda exigiu sessão recém-aberta, intervalo inferior a dois segundos, identidade, TLS, porta, primário e modo de leitura. A exclusividade observada cobre o backend da transação. O conector não oferece inspeção da topologia interna do provedor.
- `BEGIN READ ONLY`, `REPEATABLE READ` em D, `search_path = pg_catalog`. Limites locais de espera por lock de 1.500 ms, comando de 12 s, ociosidade em transação de 12 s e transação de 25 s. `transaction_read_only = on` e `pg_current_xact_id_if_assigned() IS NULL` nas duas amostras de D. Fim por `COMMIT` de leitura. Nenhum SET ROLE, função de negócio, tabela de dados de usuário, log de jogadores ou teste de mutação.
- Revisei D integralmente e validei os arquivos abaixo antes da execução. A primeira montagem do resumo foi interrompida pelo analisador sintático com SQLSTATE 42601 antes de executar as consultas de D. A montagem em JavaScript interpretou o fim de uma expressão regular como substituição de texto. Corrigi somente a composição em memória, conferi os 19 SELECT originais e os controles e enviei o lote corrigido. Não houve erro de catálogo ou divergência de histórico. Os arquivos SQL permaneceram intactos.
- O lote de D mantém os SELECT originais e inclui os limites, a guarda e um SELECT final que consolida os resultados e complementa a leitura de metadados. SHA-256 do texto enviado em UTF-8/LF `8940b271794cd285a27cea9506d7d822976d7165e91260f72e672cc89d636237`. Os resumos abaixo são as evidências sanitizadas. Não gravei exportação bruta de catálogo, credenciais ou strings de conexão.

| Arquivo conferido | Bytes | SHA-256 |
|---|---:|---|
| [A](implantacao/20261213155349_com22a_a.sql) | 8999 | `2b8b1d335aa4b295b33fd6e8f6f26c002f337963653412b9285e3b85ede7b9e7` |
| [F](implantacao/20261213155355_com22a_f.sql) | 4174 | `304da8270a08bd41db124e3501242deaf093b8485aebf90f0fb57262c25aa5a1` |
| [B](implantacao/20261213155405_com22a_b.sql) | 2840 | `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560` |
| [D](implantacao/D.sql) | 4794 | `774a76a5678023e7ddca31b45d7e37f727e2a44dfefaa20f8fab9a7859175d1a` |

Somente D foi executado. A, F e B continuam fora do conjunto ativo. Não houve execução de arquivos de migração nem reparo de histórico.

## Histórico de migrações

35 versões em ordem, sete de 12/12/2026, última `20261212013825`. Nenhuma posição divergente de 13 ao comparar versão, nome, contagem de comandos e hash por migração. O SHA-256 agregado de versão, nome e array de comandos, calculado no servidor, foi `116dc05e72ba0cd3163e250268d727b12bbd828aa6fbb572f444cb54d71a69a6` na conferência e em D, igual à evidência pós-implantação. O conteúdo dos comandos não foi exportado. As posições 1–19 e 29–35 têm os mesmos prefixos nos arquivos e no destino. As nove exceções coincidem com a conciliação 08.

| Posição | Arquivo local | Produção |
|---:|---|---|
| 20 | 20261119120000 | 20261119145851 |
| 21 | 20261119170000 | 20261204235812 |
| 22 | 20261119200000 | 20261204235823 |
| 23 | 20261119203000 | 20261204235828 |
| 24 | 20261119210000 | 20261204235832 |
| 25 | 20261124200000 | 20261204235838 |
| 26 | 20261125120000 | 20261205000052 |
| 27 | 20261127120000 | 20261205000057 |
| 28 | 20261127180000 | 20261205000102 |

## Comparação estrutural

Comparação com o inventário de Produção do relatório 13 por nomes de esquema, tabela, coluna, políticas, assinaturas, definições e privilégios. Não comparei OIDs entre ambientes. Para os nomes renderizados pelo PostgreSQL, normalizei a qualificação explícita `public.`. O recorte inclui `fichas`, `mesas`, `membros_mesa` e `mesa_combate_sinais`.

| Objeto | Resultado |
|---|---|
| Relações e colunas | 4/4 tabelas e 34/34 colunas compatíveis em tipo, posição, nulabilidade e defaults. Todas de postgres com RLS ativa e sem FORCE RLS. |
| Restrições e políticas | 12/12 restrições das quatro relações e 12/12 políticas coincidentes. Dez restrições envolvem fichas contando referências de outras relações. |
| Gatilhos | 31/31 gatilhos de aplicação iguais e habilitados. O gatilho de cadastro em auth.users foi conferido à parte. |
| Dependências | 62 registros referentes a fichas e sinais, entre gatilhos, tipos, armazenamento interno, políticas, publicações, defaults e restrições. Não equivalem a 62 consumidores distintos. |
| Objetos privados | 66 entradas de pg_class em com13_integridade, 11 em xerife_6b e 2 em com14, contando também índices e outros tipos de relação. USAGE de authenticated em xerife_6b. Sem uso cliente de com13_integridade. |
| Funções | 227 rotinas, 136 SECURITY DEFINER. O agregado de definições renderizadas só com pg_catalog diferiu da referência. Com pg_catalog e public, comparação individual dos 227 registros por esquema, nome, hashes de definição e corpo, proprietário, SECURITY DEFINER, ACL, configuração e EXECUTE dos clientes sem divergência. A diferença de apresentação não caracteriza mudança de corpo. |
| Publicação | 10/10 relações, colunas e filtros iguais aos do inventário anterior. |

## A · Privilégios e sinais

`public.fichas` tem 10 colunas, sem ACL por coluna. Concessões diretas de postgres para postgres, anon, authenticated e service_role. Nenhuma concessão para PUBLIC na tabela. Sem opção de repasse explícita nas ACLs examinadas. Os privilégios de tabela não autorizam automaticamente a leitura de linhas protegidas por RLS.

| Papel | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
|---|---|---|
| anon | Todos | Todos |
| authenticated | Todos | Todos |
| service_role | Todos | Todos |
| PUBLIC | Sem grant de tabela | Sem grant de tabela |

Anon e authenticated têm INHERIT, sem SUPERUSER, BYPASSRLS ou CREATEROLE. A consulta de associação transitiva para anon, authenticated e service_role não identificou outro papel membro que pudessem herdar ou assumir. Não houve troca de papel. Em public, as ACLs padrão por criador para postgres e supabase_admin concedem aos três papéis de API os oito privilégios de tabela, EXECUTE de funções e leitura, escrita e uso de sequências. Isso requer atenção em objetos futuros. A trata os objetos previstos e não redefine os defaults globais.

As quatro políticas permissivas de fichas são para authenticated. Leitura pelo titular ou Xerife da mesa vinculada. Inserção com titular igual ao usuário autenticado. Atualização com verificação da titularidade antes e depois. Exclusão pelo titular. PK em id, FK do titular com cascata e FK da mesa com SET NULL. Entregas, equipamentos, operações e recibos preservam suas referências específicas. O direito à ficha própria e a autoridade da mesa continuam distintos.

Os 13 gatilhos não internos de fichas estão ativos, incluindo `trg_validar_acoplamento_luneta_ficha` que chama `com13_integridade.proteger_ficha()`. Permanecem as proteções de inventário, 6B, acoplamento, reuso e truncamento e os controles de combate, status e iniciativa. Nenhum nome com prefixo com22a nos objetos privados ou gatilhos previstos. A relação de sinais está protegida por RLS, com SELECT de authenticated para membro ou Xerife, e publica somente `mesa_id` e `revisao`, sem filtro.

A busca estrutural encontrou cinco produtores históricos de sinal, `sinalizar_mudanca_combate`, `resolver_ataque`, `confirmar_consequencia_ataque`, `intervir_ataque` e `sinalizar_operacao_mesa`, além do leitor `obter_combate_publico`. Em COM-20 o RETURNING da linha 218 pertence à operação anterior ao sinal da linha 219. Os contratos conferem com os ensaios de agrupamento por xid8 e NOWAIT dos relatórios 06 e 07. Nenhum ensaio de contenção em Produção. A validação de novos vínculos e a reação dos clientes a 55P03 e PT409 precisam de acompanhamento caso A seja autorizada. A mantém fichas na publicação.

## F · Funções históricas

Seis funções no esquema public, todas SECURITY DEFINER de postgres, uma assinatura por nome, sem sobrecarga. Os seis hashes de definição coincidem com a guarda de F e os corpos coincidem com o relatório 13. ACL ampla significa EXECUTE para PUBLIC, postgres, anon, authenticated e service_role. ACL restrita inclui postgres, authenticated e service_role. `search_path` vazio é uma configuração explícita, distinta da ausência de configuração própria.

| Assinatura | Retorno | search_path | EXECUTE |
|---|---|---|---|
| `handle_new_user()` | `trigger` | sem configuração própria | amplo |
| `rls_auto_enable()` | `event_trigger` | `pg_catalog` | amplo |
| `is_mestre_da_mesa(uuid)` | `boolean` | vazio | amplo |
| `iniciar_nova_sessao_mesa(uuid)` | `jsonb` | `public, pg_temp` | amplo |
| `entrar_na_mesa_por_codigo(text)` | `uuid` | vazio | restrito |
| `entrar_mesa_por_codigo(text)` | `jsonb` | vazio | amplo |

| Função | SHA-256 da definição | SHA-256 do corpo |
|---|---|---|
| `handle_new_user` | `8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b` | `39f3c3daf8ccc18c3485d045749c03f6ec1ab209f9d2775de38659dca8cd967b` |
| `rls_auto_enable` | `b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4` | `325ae266d9b166715ef5230ceaf7ff9d523e483cf5610dfb9779ab3f183f4af9` |
| `is_mestre_da_mesa` | `5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f` | `4037bf677092d2ab65cdd5d30538ade85acfb2303cdab23bdffeff87c3d5dc86` |
| `iniciar_nova_sessao_mesa` | `434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf` | `29b85b4a6ca848388421e1149aa254a412a81e42b618d161fac9835a5522ffe3` |
| `entrar_na_mesa_por_codigo` | `91045d0729bfd3e2406778ba75cf7bf9ee23b7fc046d00362993a5d1ec1ac37b` | `88230d5720064a49e72a19c5dbb31d833451ffaf84d4684cd607930d748688db` |
| `entrar_mesa_por_codigo` | `5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d` | `e30c4c8e21a519fce317d32feca9000f7d769676e2b3d746d800f4d5b42d1c4e` |

O namespace public pertence a `pg_database_owner`. A ACL concede CREATE ao dono e USAGE a PUBLIC e aos papéis da API. Os papéis com CREATE efetivo são pg_database_owner, postgres e supabase_admin. Anon, authenticated, authenticator e service_role não têm CREATE. Não há outro titular explícito de CREATE na ACL do namespace.

- `handle_new_user` permanece ligado a `on_auth_user_created` em auth.users, AFTER INSERT ativo. `rls_auto_enable` está ligado ao evento `ensure_rls`, ativo em ddl_command_end. Nenhum cadastro ou DDL foi provocado.
- Das 23 referências em pg_depend às seis funções, 21 são referências a `is_mestre_da_mesa` em 19 políticas distintas, inclusive em storage.objects. As outras duas são os gatilhos acima. Há políticas de membros dirigidas a PUBLIC. Preservar a validação de negativas para anônimos caso F seja liberada.
- `iniciar_nova_sessao_mesa` continua em uso no cliente integrado, `dist/js/mesaScreen.js`, linha 10473. F prevê ajustes do caminho de busca dela e de `handle_new_user`, preservando as assinaturas, os donos e os corpos.
- A consulta de dependências não encontrou referências ao convite legado. A busca textual nos corpos das rotinas dos quatro esquemas não encontrou chamada pelo nome legado. A busca local em `dist`, `src-tauri` e `supabase/functions` das revisões 1.4.8, 1.4.9 e de4dd0a não encontrou esse nome. Os três clientes usam a função com `na` em `dist/js/mesaScreen.js`, linhas 2662, 2788 e 2802, respectivamente. Não se pode inferir desuso externo de ausência de referências no catálogo ou no repositório.
- Sem novas métricas, logs ou inspeção de serviços externos. Chamadas por integrações, tarefas externas, SQL dinâmico ou clientes não inventariados continuam sem confirmação. **Manter F inteira suspensa** até confirmação dos responsáveis pelos consumidores e autorização própria. A RPC legada retorna jsonb. A atual retorna uuid e deve preservar seu contrato autenticado.

## B · Realtime e transição

`supabase_realtime` contém dez relações explícitas, sem publicação global de todas as tabelas ou do namespace public. INSERT, UPDATE, DELETE e TRUNCATE habilitados. `publish_via_partition_root` falso. Nenhum filtro de linha nas dez entradas. `public.fichas` está presente, com identidade de replicação DEFAULT (`d`) e índice primário válido `fichas_pkey` em `id`. As dez colunas publicadas são `id`, `usuario_id`, `mesa_id`, `nome_personagem`, `nivel`, `classe`, `raca`, `dados`, `created_at` e `updated_at`. Não houve leitura dos valores. A outra publicação, `supabase_realtime_messages_publication`, não inclui fichas.

Preservar as outras nove relações e suas colunas, filtros e flags. Entre parênteses consta a quantidade de colunas publicadas.

`eventos_mesa` (7), `itens_entregues_pendentes` (8), `mesa_6b_aberto` (5), `mesa_6b_instancia` (20), `mesa_combate_sinais` (2), `mesa_mapa_sinais` (4), `mesa_token_status` (10), `mesa_tokens` (14), `mesas` (17).

A migração B requer os gatilhos de A e as condições de corte. Hoje esses gatilhos não existem. Nenhuma tabela foi retirada e não houve reprodução da exposição por DELETE.

| Cliente | Dependência e limite comprovado anteriormente |
|---|---|
| 1.4.8 | Inscrição UPDATE direta em fichas, `mesaScreen.js` linha 3794. S19 registrou erro da extensão após B mesmo com indicador ativo. Não encerrar o suporte por inferência. |
| 1.4.9 | Usa sinais de mapa e combate. Não identifiquei inscrição direta em fichas nessa versão. A lista reagiu a A no ensaio prévio, com limitações no formulário, visualizador e salvamento concorrente. A compatibilidade estrutural não assegura sincronização integral. |
| Integrado | Depende dos sinais de A, leitura autorizada, validação de sessão e da extensão postgres_changes. O relatório 07 cobre o cliente nativo em laboratório. Nenhuma inferência de distribuição ou adoção. |

**DEC-08 preservada e DEC-09 vigente.** O risco histórico desta última continua limitado a UUID e metadados de DELETE em public.fichas. S19 permanece reprovado para coexistência irrestrita. S20 foi demonstrado em laboratório. Os riscos de DELETE de itens entregues pendentes e identificadores de mesas e sinais excluídos continuam separados desta decisão.

## Referências e encerramento

- [06 · Homologação integrada](06-homologacao-integrada.md), [07 · Consolidação e preparação](07-consolidacao-e-preparacao.md) e [D · Consultas revisadas](implantacao/D.sql).
- Na worktree local com15, `database/preparacao-149/`, consultei `08-conciliacao-historico-producao.md`, `12-implantacao-efetiva-producao.md`, `13-validacao-complementar-producao.md` e as evidências estruturais correspondentes. Comparações com `conciliacao-producao/evidencias/historico.sql` e `validacao-13-6bf48c/{destino.log,projeto.json,catalogo.json,inventario.sql}`.
- Referências técnicas para interpretar a sessão e o isolamento, [conexões do Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) e [transações no PostgreSQL 17](https://www.postgresql.org/docs/17/sql-set-transaction.html).

O parecer reflete a fotografia consultada. Não houve coleta de telemetria, acesso ao conteúdo de fichas, inventários, notas, dados pessoais ou credenciais, nem criação de recursos de teste. Não se iniciou janela de transição ou implantação. Banco, histórico, ACLs, RLS, Realtime, suporte às versões anteriores, aplicativo instalado e canal público permaneceram inalterados.
