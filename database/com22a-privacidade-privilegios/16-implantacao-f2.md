# COM-22A | Implantação oficial da F2

**COM-22A — F2 IMPLANTADA E VALIDADA EM PRODUÇÃO**

**Fase F integralmente concluída.** Em 14/12/2026, das 07h59min32s às 07h59min38s de Brasília (UTC−3), a CLI aplicou uma única migração ao projeto `jxxhdqoyblykqiiyptsp`. A F2 retirou EXECUTE de PUBLIC, anon e authenticated somente em `public.entrar_mesa_por_codigo(text)`. O acesso administrativo permaneceu. O ensaio pelo PostgREST confirmou o bloqueio dos clientes e o funcionamento da entrada atual com uma única participação e um único sinal de revisão.

[Resultados sanitizados](16-evidencias-f2.json) · [Mapa conciliado de 38 entradas](16-migracoes-f2.tsv) · [Manifesto SHA-256](16-manifesto-sha256.tsv)

## Autorização e dependências

O proprietário autorizou a alternativa de revogação controlada e aceitou expressamente o risco de consumidores externos desconhecidos. Essa decisão resolve a pendência dos relatórios 13 a 15. O recorte de código continua na revisão publicada `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, versão 1.4.10. As versões examinadas de 1.4.1 a 1.4.10 chamam `entrar_na_mesa_por_codigo` com retorno UUID. Essa evidência foi reutilizada. Não houve execução de binários.

O consumidor histórico `tests/rls-table-isolation.sql` permaneceu intacto, inclusive o hash. Não surgiu nova dependência operacional nas alterações locais, no catálogo de dependências ou na busca focalizada pelo nome da RPC legada em outras rotinas SQL. A guarda da unidade também conferiu a ausência de dependências registradas antes e depois. Não houve consulta a logs privados. Integrações não inventariadas que contavam com JSONB podem receber erro de permissão. Caso apareça um consumidor legítimo, identificar o contrato e preparar correção específica com nova autorização. A função permanece disponível aos administradores. Nenhum redirecionamento ou concessão ampla foi criado.

Foram consultados [13](13-revisao-f1-f2.md), [14](14-homologacao-f1-f2.md), [15](15-implantacao-f1.md), seus JSONs, o mapa 15 e os manifestos 14 e 15. As 12 e 16 entradas dos respectivos manifestos foram verificadas por tamanho e SHA-256. Reutilizadas a homologação F01–F12 e a validação da F1, com novas verificações limitadas à F2 e às invariantes pertinentes. Consultados o [changelog](https://supabase.com/changelog.md), a [mudança de destino da CLI v3](https://supabase.com/changelog/supabase-cli-v3), a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push), [migrações](https://supabase.com/docs/guides/deployment/database-migrations), [funções](https://supabase.com/docs/guides/database/functions) e [backups](https://supabase.com/docs/guides/platform/backups).

## Matriz de verificação

| ID | Critério | Resultado | Evidência |
|---|---|---|---|
| PF2-01 | Identidade do destino | APROVADO | Projeto autorizado, primário, TLS, PostgreSQL 17.12 e postgres |
| PF2-02 | Pré-condições e dependências | APROVADO | Seis contratos pós-F1, 23 dependências conhecidas e zero referências novas à RPC legada |
| PF2-03 | Backup protegido | APROVADO | C e F, ACL restrita, 16 leituras com decifração, manifestos idênticos |
| PF2-04 | Recuperação focalizada | APROVADO | 76 relações, 361 linhas, seis binários, zero diferenças de dados no clone |
| PF2-05 | Histórico inicial de 37 entradas | APROVADO | Hash esperado, nove timestamps conciliados, A e F1 preservadas |
| PF2-06 | Dry-run exclusivo F2 | APROVADO | Lista com 37 pares e apenas a versão 20261214025824 pendente |
| PF2-07 | Aplicação transacional | APROVADO | CLI homologada, uma aplicação e saída 0 |
| PF2-08 | Histórico final de 38 entradas | APROVADO | 38 pares, prefixo intacto, F2 única e cinco comandos com SHA-256 homologado |
| PF2-09 | Revogação correta | APROVADO | 18 → 15, apenas três concessões removidas, sem rotas indiretas para clientes |
| PF2-10 | Função legada preservada | APROVADO | Mesmo OID em Produção, definição, corpo, argumentos, retorno JSONB, dono e caminho |
| PF2-11 | Função atual operacional | APROVADO | UUID correto, normalização, identidade confirmada e reentrada sem duplicidade |
| PF2-12 | Negativas sem efeitos indevidos | APROVADO | 401 e 403, SQLSTATE 42501 em ambos, nenhum vínculo ou incremento |
| PF2-13 | A e F1 preservadas | APROVADO | Quatro políticas, oito gatilhos, três funções privadas, caminhos e ACLs preservados |
| PF2-14 | Realtime preservado | APROVADO | Dez relações e configuração idêntica, recebida uma atualização de revisão |
| PF2-15 | Limpeza e integridade dos dados | APROVADO | Dois logouts, recursos removidos, 14 contagens zeradas e 75 hashes inalterados. Diferiu apenas o histórico |

## Destino e cronologia

Oeste Sombrio, us-east-1, ACTIVE_HEALTHY, plataforma 17.12.0.002. CLI 3.4.0 e ajuda instalada conferidas para listagem, consulta, aplicação e acesso administrativo necessário ao ensaio. Área operacional isolada e `--remote=jxxhdqoyblykqiiyptsp` explícito. Leituras do catálogo em sessões dedicadas `REPEATABLE READ READ ONLY` com banco, usuário e identidade de sessão `postgres`. TLS ativo e primário fora de recuperação. Captura via papel `supabase_read_only_user`. Conector Supabase também confirmou o projeto e, por leitura independente após o commit, o primário, TLS, histórico e privilégios das RPCs. Zero DDL concorrente incompatível e zero trava AccessExclusive de terceiros observadas nos cortes.

| UTC em 14/12/2026 | Evento |
|---|---|
| 10:51:32.097 | Linha de base pós-F1 |
| 10:53:00.441 a 10:53:52.407 | Captura e releitura de consistência após Storage |
| 10:55:35.251 | Conferência do clone |
| 10:55:39.262 | Lista e simulação de aplicação |
| 10:57:32.604 | Inventário local conferido após remover o clone |
| 10:59:10.893 e 10:59:34.937 | Pré-condições e corte imediatamente anterior ao envio, relógio do servidor |
| 10:59:32.826 a 10:59:38.544 | Processo de aplicação, relógio do cliente |
| 10:59:43.038 e 11:00:16.700 | Duas leituras pós-commit |
| 11:00:19.769 | Lista final 38/38 |
| 11:00:28.394 a 11:00:53.791 | Ensaio funcional e logouts |
| 11:01:20.210 | Limpeza dos recursos remotos |
| 11:01:36.157 e 11:01:41.215 | Comparação dos dados e catálogo final |

Os relógios do cliente e do servidor apresentam pequena diferença. A confirmação do corte ocorreu antes de iniciar o processo na sequência de execução. O intervalo da CLI não determina o instante exato do COMMIT.

## Backup e recuperação

Pasta nova `prod-pre-f2-20261214-762acf18` em `%LOCALAPPDATA%\OesteSombrio\backups` na unidade C e na raiz de F. DPAPI CurrentUser, ACL restrita ao usuário e SYSTEM, gravação exclusiva, cópias anteriores preservadas. A captura em consulta única incluiu estrutura, dados, Auth, metadados do Storage, ACLs, papéis, funções, dependências, políticas, publicações e histórico. A definição da view foi arquivada adicionalmente. Os seis objetos foram lidos via TLS, cotejados por tamanho, tipo, ETag e MD5 e protegidos com hashes SHA-256 individuais. As 76 relações voltaram a apresentar os mesmos hashes após a coleta.

| Material | SHA-256 |
|---|---|
| Banco, 2.874.090 bytes antes da proteção | `84296c7019de2b857adca46f0ede51e2a339971871fc7c45ef2d051431a84e50` |
| `db.dpapi` | `e2aed0f3f9a60d4361a1debd539942b91cd408a1a98afcb1783ba0747377dd6f` |
| Manifesto interno decifrado | `61c1f29fe7944bfdb10bb06445cb3fb117c029f39bc448c2d359a78c255a8ff8` |
| `manifest.dpapi` | `36937d229ad01a208a9a7f17b2ac082c49c240b88c6d73adb267916c6c9dcf68` |
| `recuperacao/manifesto-sha256.tsv` em ambas as unidades | `0b254bad93028e14805a428bd39532edb6b773a83a1afbda7885ad7280044cae` |

Cada cópia tem oito arquivos protegidos e oito auxiliares de recuperação no manifesto externo. As 16 decifrações foram verificadas. O clone utilizou a cópia de C e o mesmo `restore2.cjs` da F1, incluindo a criação única dos cinco constraint triggers. PostgreSQL em rede interna dedicada, sem portas publicadas, socket privado e tmpfs. Imagem `sha256:8630950b489ecc70563300180287a98c192a4a48f5ae00b4febdaeea1abe85de`.

Recuperadas 361 linhas em 76 relações, sem divergências de quantidade ou hash, e 3.514.462 bytes de objetos. O catálogo da captura incluiu 258 funções, 216 índices, 284 constraints, 37 políticas, 78 gatilhos e sete gatilhos de evento. Os seis contratos e as permissões efetivas coincidiram. A comparação de dependências considerou multiplicidade e ordenação independente da colação. Como na F1, foram normalizadas a ordem de ACLs e as diferenças esperadas de superusuário local. A impressão textual de `com22a_membro_edicao` variou no clone como no relatório 15. A impressão em Produção permaneceu idêntica antes e depois. Nenhuma comparação de OIDs entre bancos.

A prova focalizada não certifica reconstrução integral da plataforma, da view auxiliar ou da publicação alternativa no clone. Configurações das publicações foram comparadas diretamente em Produção. Nenhum restore remoto. Independência de DPAPI, outra máquina e RTO de 60 minutos seguem sem comprovação.

## Histórico e atomicidade

O mapa 15 forneceu as 37 posições. A área isolada continha os 36 blobs verificados do commit publicado, a unidade exata F1 e apenas a nova F2. Foram conciliadas somente nas cópias as posições 20–28. `migration list` apontou 37 pares e uma entrada local exclusiva. `db push --dry-run --skip-vault` retornou apenas `20261214025824_com22a_f2.sql`. O envio usou `db push --skip-vault --remote=jxxhdqoyblykqiiyptsp --workdir <área-isolada> --agent no --yes`. Sem seeds, papéis adicionais, Vault, repair ou escrita manual no histórico.

A transformação operacional da unidade já homologada substitui o BEGIN externo por `set local com22a.fase='F2-revogacao-legada-autorizada';` e retira o COMMIT externo. A inversão reproduziu a fonte. Arquivo executado sem alterações. A CLI controla a transação que reúne a revogação restrita e o registro. Aplicação única com saída 0. O ensaio de rollback independente e preservação da F1 foi reutilizado do laboratório 14, sem injetar falhas em Produção.

| Item | SHA-256 |
|---|---|
| `13-proposta-f2.sql`, 4.177 bytes | `1f45139945c5dc13a2de8fe7f48db139b80e4da17401d1c6f1b097ac402f46e5` |
| `14-unidades-cli/20261214025824_com22a_f2.sql`, 4.218 bytes | `3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5` |
| Posição 36, A, `20261213155349_com22a_a.sql` | `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f` |
| Posição 37, `20261214025821_com22a_f1.sql` | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` |
| Mapa inicial 15 | `b3f6d49622c8fd2f208c8b8f6ffb93b28f5d7173e1c72a18f26f616d1c1e3a75` |
| Histórico de 37 antes e prefixo de 37 depois | `443d8850a736e2700c89ee6ac13209bbd7b5b8c87c7789ea53bd03fae03f333d` |
| Histórico final, 38 entradas | `8a27d237264cc49c54f216d7bb77dc1ccb5f80d4c4a3296cee05621499dac773` |
| Posição 38, cinco comandos F2, uma ocorrência | `5e72d6b7ee8af74d6174a20dfe68da07e030087019eb6fcbd4ab2d57bfedf8df` |
| Mapa final de 38 posições | `670749bdbad442a793c377cd2b5d7d28b96683b5a06a9496b367929ae0536ef1` |

Agregado SHA-256 em UTF-8 do texto de `jsonb_agg(jsonb_build_array(version,name,statements) order by version)`. Por unidade, UTF-8 de `to_jsonb(statements)::text`. Os 25 comandos de A e os cinco da F1 continuaram idênticos. Consulta SQL, conector, CLI e mapa conciliado concordam. O mapa é documental. As 36 migrações do repositório permaneceram intactas. As duas unidades F continuam fora do diretório ativo para consolidação futura.

## Contratos e privilégios

P = postgres, S = service_role, A = authenticated e N = anon. Todas as funções pertencem a postgres, são SECURITY DEFINER e mantêm assinaturas, argumentos, tipos de retorno, caminhos, corpos, definições e OIDs no mesmo banco. Nos campos `pre.fn` e `post.fn` estão os hashes SHA-256 de `pg_get_functiondef` e `prosrc`, com ACLs em que `-` corresponde a PUBLIC. Concedente postgres e nenhuma opção explícita de repasse.

| Função em public | Retorno | search_path preservado | EXECUTE antes | EXECUTE depois |
|---|---|---|---|---|
| `handle_new_user()` | trigger | pg_catalog, public, pg_temp | P S | P S |
| `rls_auto_enable()` | event_trigger | pg_catalog | P S | P S |
| `is_mestre_da_mesa(uuid)` | boolean | vazio | P S A | P S A |
| `iniciar_nova_sessao_mesa(uuid)` | jsonb | pg_catalog, public, pg_temp | P S A | P S A |
| `entrar_na_mesa_por_codigo(text)` | uuid | vazio | P S A | P S A |
| `entrar_mesa_por_codigo(text)` | jsonb | vazio | P S A N PUBLIC | P S |

**Ocorrência na leitura pós-commit.** O primeiro comparador local previa que as listas de papéis executores acessíveis a postgres permaneceriam iguais. Ao remover PUBLIC, 12 desses papéis deixaram de poder executar a função legada. A inspeção apontou somente service_role nas duas listas de postgres, com EXECUTE direto preservado para ambos. Conferi os 25 vínculos de papéis e suas opções contra o backup, sem qualquer mudança. Ajustei a expectativa local para derivar as listas pelo conjunto remanescente e revalidei o retrato inicial pós-commit e duas novas leituras. Não houve reenvio da migração nem alteração corretiva de permissões.

Anon e authenticated perderam a execução da RPC legada, inclusive por herança ou SET ROLE. As demais cinco funções conservaram todas as ACLs e privilégios efetivos. As 21 referências do helper em 19 políticas, incluindo três de Storage, e os gatilhos `on_auth_user_created` e `ensure_rls` permaneceram iguais.

## Ensaio funcional e preservação

Duas contas sintéticas, uma mesa e um vínculo inicial de Xerife. Cadastro de apoio via administração de Auth e chamadas de cliente com as respectivas sessões. Sem acesso a mesas ou fichas reais para o ensaio. O JSON sanitizado usa x para Xerife e j para jogador.

| Operação | Resposta ou resultado observado | Participações totais | Vínculos do jogador | Revisão |
|---|---|---:|---:|---:|
| Antes das tentativas | Xerife presente | 1 | 0 | 1 |
| Legada, anon | HTTP 401, código PostgreSQL 42501 na resposta | 1 | 0 | 1 |
| Legada, authenticated | HTTP 403, código PostgreSQL 42501 na resposta | 1 | 0 | 1 |
| Atual, código em minúsculas com espaços nas extremidades | Sucesso e UUID exato da mesa | 2 | 1 | 2 |
| Atual, reentrada pelo código canônico | Mesmo UUID e mesma participação | 2 | 1 | 2 |

A resposta HTTP é a do PostgREST. O SQLSTATE é o campo de erro retornado pela API. O catálogo confirmou a ausência de EXECUTE de ambos os clientes. Após a reentrada, a leitura autenticada devolveu uma única linha com o ID do jogador, a mesa correta e cargo jogador. O canal gerenciado confirmou adesão, extensão e um só sinal em `mesa_combate_sinais` para a revisão 2, contendo apenas `mesa_id` e `revisao`.

A fase A conservou RLS e quatro políticas de fichas, ACL mínima, oito gatilhos e três funções privadas. As operações de vínculo e o sinal exercitaram a alteração pertinente. Para controles de titularidade, vínculo indevido, agrupamento de múltiplas escritas, Auth, Storage e demais operações RLS, a prova funcional é a do relatório 15, combinada à igualdade do catálogo nesta execução. Não foram criadas fichas ou objetos no Storage. A publicação principal preservou as dez relações, inclusive `public.fichas`, com as mesmas colunas, filtros, replica identity e eventos. A configuração da publicação alternativa também coincidiu.

## Limpeza e encerramento

Logouts HTTP 204 para as duas sessões, zero sessões e zero tokens de renovação ativos antes da remoção. Após conferir IDs, nomes, marcadores, código e titularidade, a remoção transacional da mesa eliminou os dois vínculos, sinais e controle de revisão. Ambas as contas foram reconferidas e removidas com HTTP 200. Duas verificações finais encontraram zero nas 14 contagens de resíduos. Não se afirma invalidação instantânea de todos os JWTs.

Na comparação de conteúdo das 76 relações, apenas `supabase_migrations.schema_migrations` mudou. Os outros 75 hashes coincidiram com o backup, inclusive nos dados de Auth e metadados de Storage. A comparação não cobre variação de sequências nem logs internos. O catálogo final coincidiu com o primeiro pós-commit, salvo o horário. O contêiner, o banco do clone e sua rede foram removidos. O inventário Docker voltou aos mesmos identificadores de dois contêineres, quatro redes e 45 volumes. A retirada do processo de espera do contêiner descartável só ocorreu após confirmar a parada do PostgreSQL.

**Ressalva operacional local.** O Docker Desktop estava parado no início. A parada normal excedeu o prazo e a última consulta ainda indicava `stopping`. Não forcei o encerramento do Desktop ou de processos do proprietário. O Windows impediu a remoção do diretório vazio `.qa-f2-762acf18` na raiz do espaço de trabalho original. Conferi inclusive entradas ocultas e nenhum arquivo temporário permaneceu. Essa ressalva local é separada dos critérios de Produção e da retirada dos recursos do clone.

A decisão técnica encerra a fase F. DEC-08 preservada. DEC-09 vigente para o risco histórico de exposição de UUID e metadados em DELETE de `public.fichas`. Fase B com NO-GO, sem execução. Nenhuma intervenção na Homologação remota, no aplicativo instalado ou na versão pública 1.4.10. Nenhuma publicação, recompilação, alteração das migrações históricas ou operação de envio ao GitHub. Autorização encerrada com a entrega deste relatório.
