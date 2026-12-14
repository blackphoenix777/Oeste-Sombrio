# COM-22A | Implantação definitiva da fase B

**COM-22A — FASE B IMPLANTADA E VALIDADA EM PRODUÇÃO**

Em 14/12/2026, das **09h30min14s às 09h30min18s de Brasília**, a CLI aplicou uma vez a unidade `20261214112618_com22a_b.sql` ao projeto `jxxhdqoyblykqiiyptsp`. O histórico passou de 38 para 39 entradas. A publicação `supabase_realtime` passou de dez para nove relações. Só saiu `public.fichas`. A tabela permaneceu acessível conforme RLS. PostgreSQL confirmou zero publicações com a tabela e a existência da própria tabela em leitura independente.

**20 de 20 critérios aprovados.** Recomendo encerrar tecnicamente a DEC-09 no alcance específico da entrega direta de UUID e metadados de DELETE de `public.fichas` e proceder à consolidação final da COM-22A em etapa própria. DEC-08 preservada. Nenhuma consolidação remota ou alteração do cliente foi realizada.

[Unidade executada](17-unidade-cli/20261214112618_com22a_b.sql) · [Evidências sanitizadas](17-evidencias-b-validada.json) · [Mapa confirmado de 39 entradas](17-migracoes-b.tsv) · [Manifesto SHA-256](17-manifesto-sha256.tsv) · [Tentativa anterior](17-interrupcao-b.md)

## Matriz de decisão

| ID | Critério | Resultado | Prova |
|---|---|---|---|
| PB01 | Integridade da proposta histórica | APROVADO | 2.840 bytes e SHA-256 original |
| PB02 | Nova unidade operacional | APROVADO | Mesma unidade da tentativa anterior, gerada pela CLI após F2. Inversão exata |
| PB03 | Guardas e atomicidade em laboratório | APROVADO | Quatro negativas P0001, falha induzida no registro, retorno integral a 38 e sucesso posterior |
| PB04 | Privacidade em laboratório | APROVADO | Sete perfis, 40 entregas identificadas antes e zero nas janelas pós-corte, com controles positivos |
| PB05 | Compatibilidade focalizada da 1.4.10 | APROVADO | Dois controladores publicados sobre serviços locais reais. Lista, visualização, titular e remoção |
| PB06 | Identidade do destino | APROVADO | Projeto explícito, PostgreSQL 17.12 primário, TLS e postgres |
| PB07 | Pré-condições e catálogo | APROVADO | Catálogo pós-F2 compatível, ambas as tabelas de sinais, sem DDL conflitante observada nos cortes |
| PB08 | Backup protegido | APROVADO | C e F, ACL restrita, 16 decifrações conferidas e manifestos idênticos |
| PB09 | Recuperação focalizada | APROVADO | 76 relações, 362 linhas, seis binários, zero diferenças nos hashes |
| PB10 | Histórico inicial de 38 entradas | APROVADO | Agregado esperado e conciliação de nove carimbos |
| PB11 | Dry-run exclusivo B | APROVADO | 38 pares e uma única pendência |
| PB12 | Implantação transacional | APROVADO | Mesma CLI e unidade homologadas, uma execução e saída 0 |
| PB13 | Histórico final de 39 entradas | APROVADO | Prefixo preservado, cinco comandos idênticos, B única, 39 pares |
| PB14 | Remoção exclusiva de public.fichas | APROVADO | Tabela presente, zero publicações contendo fichas, estrutura e acesso preservados |
| PB15 | Preservação das nove relações | APROVADO | Colunas, filtros, identidade, opções e publicação alternativa iguais |
| PB16 | Privacidade no Realtime gerenciado | APROVADO | Conexões anteriores, novas, renovadas e reinscritas. Zero eventos diretos identificados após B |
| PB17 | Sinais e releituras autorizadas | APROVADO | Revisões agrupadas, mapa, titular, Xerife, isolamento e perda de autoridade |
| PB18 | Preservação de A, F1 e F2 | APROVADO | Quatro políticas, oito gatilhos, três funções privadas, seis contratos, 15 concessões e convite atual |
| PB19 | Limpeza e preservação dos dados | APROVADO | Oito logouts, duas leituras sem resíduos, só o histórico mudou nas 76 relações |
| PB20 | Encerramento técnico da DEC-09 | APROVADO | Critérios do risco específico atendidos. Recomendado registrar o encerramento na consolidação |

## Retomada e procedência

O proprietário autorizou a retomada, o corte sob condições técnicas e o risco de sincronização incompleta nos clientes antigos. O impedimento da [primeira tentativa](17-interrupcao-b.md) havia cessado. Docker Desktop inicialmente parado, iniciado normalmente com engine 29.1.3, sem contêineres ativos. A leitura inicial indicou 2.964.412 KiB de RAM livre, 11.252.688 KiB de memória virtual livre, carga de CPU de 76%, 24.526.675.968 bytes livres em C e 59.442.237.440 em F.

Os 21 itens do [manifesto da interrupção](17-manifesto-interrupcao.tsv) foram verificados antes de prosseguir. Esse manifesto registra os caminhos da época. Sua entrada de relatório corresponde agora a `17-interrupcao-b.md`. Os arquivos `17-evidencias-b.json` e `17-migracoes-candidatas-b.tsv` continuam sendo os registros da preparação interrompida. A projeção coincidiu byte a byte com o mapa confirmado. Para a implantação efetiva usar o JSON e o mapa vinculados no início deste documento.

Revisão publicada `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, versão 1.4.10. Foram reutilizados [06, S20](06-homologacao-integrada.md), [07, I10 e I11](07-consolidacao-e-preparacao.md), [08](08-diagnostico-producao.md), [09](09-implantacao-fase-a.md), [10](10-preparacao-release-1410.md), [12](12-publicacao-oficial-1410.md), [14](14-homologacao-f1-f2.md), [15](15-implantacao-f1.md), [16](16-implantacao-f2.md), evidências, mapa e manifestos. Consultados o [changelog do Supabase](https://supabase.com/changelog.md), a [mudança da CLI v3](https://supabase.com/changelog/supabase-cli-v3), [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) e a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push). Versão 3.4.0 e ajuda da CLI local conferidas.

## Unidade aplicada e histórico

A unidade criada por `supabase migration new com22a_b` na primeira execução permaneceu fora do diretório ativo. Não se gerou um segundo timestamp. A transformação reversível substitui o BEGIN externo por `set local com22a.fase='B-corte-aprovado';` e retira o COMMIT externo. A CLI controla a transação incluindo o registro. Limites locais de lock e comando de 3 s e 30 s, respectivamente. Única alteração persistente de publicação, `ALTER PUBLICATION supabase_realtime DROP TABLE public.fichas`. Não executar a unidade em autocommit.

| Material | SHA-256 |
|---|---|
| Fonte `implantacao/20261213155405_com22a_b.sql`, 2.840 bytes | `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560` |
| B operacional, 2.867 bytes | `b1a4d0f5ce3a9eb379e9250b3a39cc04a31f3337394ae539d507fc8cfbe09035` |
| Posição 36, A, `20261213155349` | `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f` |
| Posição 37, F1, `20261214025821` | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` |
| Posição 38, F2, `20261214025824` | `3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5` |
| Mapa 16 | `670749bdbad442a793c377cd2b5d7d28b96683b5a06a9496b367929ae0536ef1` |
| Histórico inicial e prefixo final de 38 | `8a27d237264cc49c54f216d7bb77dc1ccb5f80d4c4a3296cee05621499dac773` |
| Cinco comandos de B, laboratório e Produção | `7596361a5b6d1c7027d8b86e6d9d77263fa7adb9cc4587a200960b42aba05deb` |
| Histórico final de 39, laboratório e Produção | `cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b` |
| Mapa final de 39 entradas | `a98a28f21037b9851f2dac1b3deac865d19e36f0016d66c244e2e6897c7b2927` |

Agregado sobre o texto UTF-8 de `jsonb_agg(jsonb_build_array(version,name,statements) order by version)`. Por unidade, texto UTF-8 de `to_jsonb(statements)`. Foram confrontados os 36 blobs do commit, os nove timestamps conciliados nas posições 20–28, as duas unidades F e B, em área isolada. Nenhum arquivo histórico foi renomeado no repositório. A lista final teve 39 pares, sem órfãos ou repetição de A, F1 ou F2 em Produção.

## Laboratório e atomicidade

Rede Docker interna exclusiva, sem portas publicadas. Ponte de teste limitada a 127.0.0.1 para a CLI. PostgreSQL 17.12 em tmpfs, GoTrue 2.199.0, PostgREST 14.18 e Realtime 2.177.1 reais. Imagens em `lab.environment`. A biblioteca wal2json foi localizada no perfil Nix, SHA-256 `3cddde38f635df88329f26e6a5eacf412a5010dc6141da7f3144dd2cdca714db`. O servidor também exigiu pgoutput. A lista com ambos como uma única string foi recusada. Os nomes separados foram aceitos somente no clone e ambos os slots temporários funcionaram. A ponte local usou o host do tenant realtime-dev. Sockets sem confirmação ou sem controle positivo não serviram de prova.

Da cópia protegida pré-F2 foram usados a estrutura e somente metadados técnicos das migrações do Auth e das primeiras 37 versões da aplicação. Nenhum usuário, sessão, mesa ou ficha real foi carregado no laboratório. A CLI aplicou a F2 exata nesse clone. A ponte inicialmente não devolveu o resultado ao gravador após a saída 0. Corrigida a devolução local, confirmou-se a base pela leitura direta de 38 entradas e seu agregado, sem repetir a aplicação. Foram conferidos zero usuários, mesas e fichas antes dos testes.

As quatro guardas recusaram com P0001 a falta do marcador, a ausência de um sinal publicado, uma publicação concorrente de fichas e a desativação de um gatilho exigido. Todas as alterações negativas ficaram nas transações locais revertidas. No ensaio de atomicidade, um gatilho temporário de laboratório recusou especificamente o registro da nova versão depois de verificar que fichas já tinha saído da publicação dentro da transação. A CLI retornou 1 com P0001. A leitura seguinte comprovou dez relações e o mesmo catálogo e histórico de 38. Retirado o gatilho de teste, a CLI executou a unidade uma vez com sucesso entre 12:24:39.879 e 12:24:45.707 UTC. Conferidos o hash dos dados de fichas no corte, catálogo, publicação e 39 entradas. Não se provocou falha em Produção.

**Cliente 1.4.10.** Foram extraídas da revisão publicada `OS.loadMesaPlayersSheets` de `dist/js/mesaScreen.js` e `OS.applyOwnMesaSnapshot` de `dist/js/individual6B.js`. Três sinais reais acionaram releituras via PostgREST. A lista passou por inclusão, edição e remoção. A ficha em leitura foi atualizada e fechada ao desaparecer. O nome e os dados do titular acompanharam a edição. A interface, o contexto e os callbacks de renderização foram instrumentados. É um ensaio focalizado de controladores, complementado pelas evidências I10/I11, sem compilação ou execução do binário instalado.

## Produção e proteção dos dados

Projeto Oeste Sombrio, us-east-1, ACTIVE_HEALTHY, plataforma 17.12.0.002. CLI com diretório isolado e destino explícito `--remote=jxxhdqoyblykqiiyptsp`. Catálogo em transações `REPEATABLE READ READ ONLY`, TLS, primário fora de recuperação, banco e identidade de sessão postgres. O primeiro comparador não tinha incluído a contagem de chamadas legadas do relatório 16. A leitura completa confirmou zero referências e reproduziu os demais campos, salvo o horário. Sem DDL incompatível ou AccessExclusiveLock de terceiros observados nos cortes. O conector confirmou independentemente o projeto, TLS, primário, histórico, ocorrência única de B e presença da tabela fora de publicações.

| UTC de 14/12/2026 | Evidência |
|---|---|
| 12:27:37.944 | Pré-condições e histórico inicial |
| 12:27:40.913 a 12:28:09.158 | Captura e reconferência após Storage |
| 12:28:30.617 | Recuperação isolada conferida |
| 12:29:44.593 | Revalidação antes das contas sintéticas |
| 12:30:08.431 | 38 pares na CLI e simulação exclusiva da B |
| 12:30:15.540 | Corte de catálogo no relógio do servidor, antes do envio |
| 12:30:14.293 a 12:30:18.111 | Intervalo do processo de aplicação no relógio do cliente |
| 12:30:21.718 e 12:30:22.819 | Leitura pós-commit e lista 39/39 |
| 12:30:50.492 | Confirmação independente do primário |
| 12:32:59.821 | Limpeza das contas e mesas |
| 12:33:06.257 e 12:33:08.192 | Hashes de dados e catálogo final |

Os relógios do servidor e do cliente têm pequena diferença. A sequência de execução exigiu o corte de leitura antes do envio. O intervalo da CLI não fixa o instante exato do COMMIT. `db push --dry-run --skip-vault` indicou exclusivamente B. Aplicação única com `db push --skip-vault --remote=jxxhdqoyblykqiiyptsp --workdir <área-isolada> --agent no --yes`. Sem seeds, inclusão de papéis, Vault, repair ou registro manual.

### Backup e recuperação

Nova pasta `prod-pre-b-20261214-7ecf48d3` em `%LOCALAPPDATA%\OesteSombrio\backups` na unidade C e na raiz de F. DPAPI CurrentUser, ACL restrita ao usuário e SYSTEM, gravação exclusiva, cópias anteriores preservadas. Captura consistente de 76 relações, 23 grupos de catálogo, 160 fragmentos, dados, Auth, metadados do Storage, funções, gatilhos, ACL, políticas, dependências, publicações e histórico. Seis binários, 3.514.462 bytes, com verificação de tamanho, tipo, ETag, MD5 e SHA-256. Mesmos hashes das 76 relações na releitura após coletar os objetos.

| Material | SHA-256 |
|---|---|
| Banco decifrado, 2.877.974 bytes | `1519749d2a95415e3ea8f676ef2bb7adc9bf49e4117d9ccc82286d519f62e77f` |
| `db.dpapi` | `14b16df88db1fe1e3ed1b3cf5434e22fb6c485764ef5362dc7d1c1866cdea020` |
| Manifesto interno decifrado | `cd5354e7b5d4c302db143918745ff10762ec9a57aa89f7b89f47d57545a1e089` |
| `manifest.dpapi` | `768c8be8907f5283888cbaabfb4cdb74d14a2aa8ed1f6a2ebb8edaa52fe383e9` |
| `recuperacao/manifesto-sha256.tsv` nas duas cópias | `c35e1bb890fa92d1c7d3b3ec54ef660a6bd786edd6f0f77ae2dba47ac61db86e` |

Verificadas as 16 decifrações. Cada manifesto externo cobre oito arquivos protegidos e oito auxiliares. Depois da remoção do laboratório sintético foi criado outro cluster em tmpfs, sem portas, apenas para recuperação da cópia de C. O auxiliar `restore2.cjs` preservou os cinco constraint triggers pelo tratamento corrigido na F1. Foram recuperadas 362 linhas em 76 relações com zero diferenças de contagem ou hash. Conferidos os seis binários, seis contratos, políticas, histórico e publicação principal. O recorte incluiu 258 funções, 216 índices, 284 constraints, 37 políticas, 78 gatilhos e sete gatilhos de evento. A publicação alternativa foi comparada diretamente em Produção. Sem restauração remota. Permanecem sem prova a reconstrução integral dos serviços gerenciados, independência de DPAPI, outra máquina e RTO de 60 minutos.

## Publicação, acesso e contratos

A publicação `supabase_realtime` manteve INSERT, UPDATE, DELETE e TRUNCATE, sem publicação global de todas as tabelas e sem publicação via raiz. Nas dez relações anteriores, identidade DEFAULT e nenhum filtro de linha. A comparação foi feita pela lista exata de colunas, não apenas pela quantidade. O JSON registra nomes e ordem em `before.pub` e `post.pub`.

| Relação em public | Colunas antes | Depois |
|---|---:|---|
| eventos_mesa | 7 | Iguais |
| fichas | 10 | Fora da publicação |
| itens_entregues_pendentes | 8 | Iguais |
| mesa_6b_aberto | 5 | Iguais |
| mesa_6b_instancia | 20 | Iguais |
| mesa_combate_sinais | 2 | Iguais |
| mesa_mapa_sinais | 4 | Iguais |
| mesa_token_status | 10 | Iguais |
| mesa_tokens | 14 | Iguais |
| mesas | 17 | Iguais |

`supabase_realtime_messages_publication` manteve `realtime.messages`, 11 colunas, filtro, identidade e opções. O resumo SHA-256 de colunas, índices, constraints, gatilhos e produtores de sinais selecionados foi `271c587a6e59dc51a038c546d3e4cdd2dd8a0ffa48ef674cfabf1d287be5a7f2` antes, após a aplicação e após a limpeza.

A fase A manteve RLS, quatro políticas de fichas, oito gatilhos, três funções privadas e privilégios mínimos de authenticated para SELECT, INSERT, UPDATE e DELETE, sem concessão a anon em fichas. As seis funções públicas preservaram os mesmos OIDs dentro de Produção, assinaturas, donos, corpos, definições, retornos, modos, privilégios diretos e efetivos, herança, SET ROLE e dependências. A comparação do clone dispensou OIDs entre bancos.

- `handle_new_user` e `rls_auto_enable` conservaram EXECUTE de postgres e service_role.
- `is_mestre_da_mesa`, `iniciar_nova_sessao_mesa` e `entrar_na_mesa_por_codigo` conservaram também authenticated.
- `entrar_mesa_por_codigo`, legada JSONB, continuou restrita a postgres e service_role. Total de 15 concessões.
- `handle_new_user` e `iniciar_nova_sessao_mesa` mantiveram `pg_catalog, public, pg_temp`.

## Privacidade e sincronização

Em cada ambiente, o ensaio principal usou seis contas, duas mesas e um observador anônimo. T representa o titular, X o Xerife inicial, J o jogador, E o externo com mesa própria, Y o novo Xerife, R o jogador removido e A o anônimo. Transferência de autoridade e remoção de participantes limitadas a recursos sintéticos. As operações de cliente usaram as sessões correspondentes. O acesso administrativo foi reservado ao provisionamento, à alteração controlada de autoridade e à limpeza.

Foram usados canais exclusivos da relação e canais do esquema público para verificar DELETE sem depender de filtro. Os sinais foram filtrados por mesa. O coletor principal descartou mensagens sem correspondência com os IDs sintéticos, sem persistir payloads de terceiros. As contagens de fichas abaixo são entregas identificadas, incluindo sobreposição de canais e observadores. Não representam quantidade de mutações. Na verificação complementar foi observado apenas um indicador de ocorrência de qualquer mensagem de fichas, mesmo sem ID. Nenhuma foi recebida nessa janela.

| Ambiente e grupo | Janela UTC de operações e observação | INSERT | UPDATE | DELETE | Sinais de combate / mapa |
|---|---|---:|---:|---:|---:|
| Laboratório antes | 12:24:35.303–12:24:39.030 | 8 | 8 | 24 | 22 / 3 |
| Laboratório antigos e novos | 12:24:48.526–12:24:56.575 | 0 | 0 | 0 | 18 / 6 |
| Laboratório antigos e reconectados | 12:24:59.234–12:25:07.292 | 0 | 0 | 0 | 18 / 6 |
| Produção antes | 12:29:54.076–12:30:03.748 | 8 | 8 | 24 | 22 / 3 |
| Produção antigos e novos | 12:30:26.907–12:30:42.413 | 0 | 0 | 0 | 18 / 6 |
| Produção antigos e reconectados | 12:30:47.287–12:31:02.460 | 0 | 0 | 0 | 18 / 6 |

As janelas incluem barreiras de sinais, releituras e, ao fim das rodadas pós-corte, mais 6 s no laboratório e 10 s em Produção. Os sinais da tabela consideram só o canal específico, sem duplicar o canal do esquema. Os registros `lab.observations`, `managed` e `authority` detalham operações, horários, condições dos canais, respostas a heartbeat e leituras por papel.

**Controle positivo anterior.** INSERT e UPDATE de fichas chegaram ao titular e ao Xerife. O DELETE com chave chegou aos seis autenticados, inclusive E e R. A ausência de chave identificável no anônimo não prova ausência de envelope. A evidência S20 anterior já distinguia esse caso. O ensaio reproduziu o risco usando somente identificadores sintéticos.

**Canais e propagação.** Os sete sockets originais foram mantidos. Um segundo grupo abriu sete novas conexões. Depois houve desconexão planejada desse grupo, renovação das seis sessões, reconexão e reinscrição, inclusive de A sem sessão. Em ambas as rodadas pós-corte, os canais de esquema permaneceram confirmados para todos e os de sinais confirmaram para os autenticados. O canal de sinais de A recebeu erro de extensão. O controle positivo de A foi o transporte com heartbeat e inscrição de esquema confirmada. Não se atribui a A recebimento de dados autorizados de mesa.

Nas conexões novas e reconectadas, o join específico de fichas retornou ok e a extensão informou erro. Os canais anteriores de Produção tinham confirmado a extensão e entregue o controle positivo. Entre 12:30:50.879 e 12:30:50.964 UTC também registraram erro da extensão específica, cerca de 33 s após a saída da CLI no relógio do cliente. No laboratório, os canais anteriores não registraram essa mesma mudança dentro da janela. A ausência de entrega foi avaliada com sockets ativos, confirmações do esquema, sinais reais e releituras, separadamente da rejeição da inscrição. Não há prova de revogação instantânea nem garantia universal fora das janelas medidas.

**Operações pós-corte.** A cada rodada foram criadas, editadas pelo titular e excluídas duas fichas sintéticas em lote. As revisões passaram por 11 → 12 → 13 → 14 e 14 → 15 → 16 → 17, com um avanço por lote. O mapa passou de 2 para 3 e 4. As leituras verificaram as duas fichas e os marcadores editados para T e Y. X sem autoridade, J, E e R receberam zero linhas e A recebeu 401. A edição do externo afetou zero. O vínculo indevido entre mesas havia sido recusado com HTTP 403 e SQLSTATE 42501. Os sinais de combate continham somente `mesa_id` e `revisao`. Os de mapa continham `mesa_id`, `mapa_ativo_id`, `revisao` e `updated_at`. Nenhum dado privado da ficha nesses sinais.

**Controle complementar em Produção, 12:32:14.630–12:32:28.402 UTC.** Dois usuários adicionais entraram e reentraram na segunda mesa via RPC atual, com códigos normalizados, UUID correto e um vínculo por participante. A leitura do observador passou de zero fichas para uma ao assumir a autoridade e voltou a zero ao perdê-la. O titular editou a ficha e a troca indevida de titular foi negada com 403/42501, sem alterar a revisão. Os sinais confirmaram revisões 4, 5, 6, 7 e 8 para inclusão, ganho de autoridade, edição, perda de autoridade e exclusão. Os três sockets, inclusive o anônimo, mantiveram respostas de transporte e esquema confirmado. Nenhum envelope de fichas foi detectado nesse intervalo.

## Limpeza, compatibilidade e decisão

Oito logouts HTTP 204. Zero sessões e zero refresh tokens ativos antes da remoção. As sete fichas criadas nas rodadas foram excluídas pelas operações de teste. Foram conferidos UUIDs, marcadores, nomes, códigos, proprietários e vínculos antes da remoção transacional das duas mesas sintéticas. As cascatas retiraram seis participações remanescentes, sinais e controles de revisão. As oito contas foram reconferidas e removidas individualmente com HTTP 200. Duas consultas finais retornaram zero nas 14 contagens, inclusive perfis, fichas, sessões, objetos, tokens e sinais. Não se afirma a invalidação imediata de todos os JWTs emitidos.

A única diferença de conteúdo entre as 76 relações capturadas foi `supabase_migrations.schema_migrations`. Os demais 75 hashes coincidiram. Essa comparação não abrange sequências, logs ou estado físico. O catálogo final coincidiu com o pós-commit, salvo o horário. Os dois ambientes locais foram usados sucessivamente. Após cada retirada, o inventário voltou aos mesmos dois contêineres inativos, quatro redes e 45 volumes. Os recursos do ensaio foram retirados, a pasta temporária com as chaves descartáveis foi removida e o Docker Desktop encerrou normalmente. Backups anteriores e atuais preservados.

A 1.4.8 depende da sincronização direta. A 1.4.9 pode atualizar parcialmente e clientes ainda anteriores não têm compatibilidade integral comprovada. O manifesto exclusivo NSIS não oferece a 1.4.10 automaticamente a MSI ou tipos desconhecidos. A comunicação prévia aos usuários não comprova adoção. O risco residual foi aceito pelo proprietário. Não houve telemetria, alteração de instaladores ou atualização automática de clientes.

O encerramento recomendado da DEC-09 cobre apenas a exposição histórica de UUID e metadados de DELETE de `public.fichas` pela publicação direta. Permanecem separados os riscos históricos de identificadores de `itens_entregues_pendentes` e de chaves próprias de mesas e sinais excluídos. Não houve mudança nessas relações. Uma eventual falha de sincronização exige investigação específica do cliente e dos sinais, sem republicar fichas automaticamente.

Os 36 arquivos históricos seguem no diretório ativo. F1, F2 e B permanecem nas respectivas áreas documentais para consolidação posterior. Sem intervenção na Homologação remota, no aplicativo oficial ou na versão pública 1.4.10. Sem push, merge, movimentação de tag, publicação ou início da PLAT-02. A autorização termina nesta entrega.
