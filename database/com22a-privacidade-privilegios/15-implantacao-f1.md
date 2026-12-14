# COM-22A | Implantação oficial da F1

**COM-22A — F1 IMPLANTADA E VALIDADA EM PRODUÇÃO**

Em 14/12/2026, a CLI aplicou somente a F1 entre **00h48min12s e 00h48min17s** de Brasília (UTC−3). O histórico avançou de 36 para 37 entradas. As seis funções mantiveram seus contratos e passaram de 28 para 18 concessões diretas de execução. As duas funções de convite permaneceram intactas. O controle posterior à limpeza encontrou diferença apenas no histórico entre as 76 relações verificadas.

[Dados sanitizados](15-evidencias-f1.json) · [Conciliação documental das 37 entradas](15-migracoes-f1.tsv) · [Manifesto SHA-256](15-manifesto-sha256.tsv)

## Decisão e limites

Autorização do proprietário para F1, backup protegido, recuperação isolada, validação focalizada e limpeza. Base pública 1.4.10, commit `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, árvore `37ebe9fe256581e68876236ecb4b747aa75663da`. As 36 migrações ativas continuam inalteradas. A unidade aplicada permanece em `14-unidades-cli` para futura consolidação. Nenhum envio ao GitHub, publicação, execução ou alteração do aplicativo oficial. Homologação remota intacta.

F2 continua pendente de decisão sobre consumidores externos da função legada. B permanece com NO-GO. DEC-08 preservada e DEC-09 vigente, limitada ao risco histórico de exposição do UUID e metadados em DELETE de `public.fichas`. A F1 não resolve esse risco.

## Resultados

| ID | Critério | Resultado | Evidência da execução |
|---|---|---|---|
| PF01 | Identidade do destino | APROVADO | Projeto, primário, TLS, PostgreSQL 17.12 e sessão administrativa confirmados |
| PF02 | Catálogo e pré-condições | APROVADO | Seis contratos compatíveis, 23 dependências, nenhuma DDL incompatível ou trava exclusiva observada no corte |
| PF03 | Backup protegido e verificado | APROVADO | Duas cópias, 16 leituras com decifração e verificação, manifestos iguais |
| PF04 | Recuperação focalizada | APROVADO | Clone recuperado após correção local do reconstrutor, 76 relações e 6 binários conferidos |
| PF05 | Histórico inicial | APROVADO | 36 entradas, agregado de referência e A no índice 36 |
| PF06 | Simulação | APROVADO | Única pendência `20261214025821_com22a_f1.sql` |
| PF07 | Aplicação transacional | APROVADO | Mecanismo homologado, uma aplicação, saída 0, catálogo e histórico convergentes |
| PF08 | Histórico posterior | APROVADO | CLI 37/37, primeira sequência intacta e cinco comandos com SHA-256 homologado |
| PF09 | Contratos | APROVADO | Seis OIDs locais, donos, argumentos, retornos, corpos e modo de segurança preservados |
| PF10 | Caminhos e privilégios | APROVADO | Dois caminhos protegidos, dez concessões removidas e controles intactos |
| PF11 | Cadastro e autenticação | APROVADO | Três contas de teste via Auth administrativo, um perfil por conta, login e sessão válidos |
| PF12 | Autoridade, RLS e operações | APROVADO | Convite, Xerife, negativas, acesso autenticado e Storage exercitados |
| PF13 | Fase A | APROVADO | Quatro políticas, oito gatilhos, três funções privadas, titularidade, vínculo e agrupamento preservados |
| PF14 | Realtime | APROVADO | Dez relações, configuração idêntica e revisões 3, 4 e 5 recebidas no serviço gerenciado |
| PF15 | Limpeza e preservação | APROVADO | 14 contagens zeradas em duas leituras e 75 relações com hashes iguais aos anteriores. Só o histórico mudou |

## Destino e pré-condições

Produção `jxxhdqoyblykqiiyptsp`, Oeste Sombrio, us-east-1, ACTIVE_HEALTHY. Plataforma 17.12.0.002, servidor `170012`. Conector Supabase e CLI 3.4.0 com destino explícito e diretório temporário isolado, sem depender de vínculo local. Leituras consistentes em transações dedicadas `REPEATABLE READ READ ONLY`. Banco, usuário corrente e usuário de sessão `postgres` nas conferências administrativas, TLS ativo e `pg_is_in_recovery() = false`. Captura de backup com papel de leitura.

| Momento UTC em 14/12/2026 | Observação |
|---|---|
| 03:40:24.141 | Catálogo e histórico iniciais |
| 03:42:19.757 a 03:42:33.276 | Captura e reconferência dos hashes após a cópia do Storage |
| 03:46:14.096 | Simulação da CLI |
| 03:46:38.114 | Recuperação verificada e laboratório removido |
| 03:48:12.807 | Corte do servidor antes do envio, idêntico à primeira leitura exceto pelo horário |
| 03:48:12.123 a 03:48:17.889 | Intervalo do processo de aplicação no relógio do cliente. O corte precedeu a chamada na sequência de execução. Relógios independentes, sem inferir o instante exato do COMMIT |
| 03:48:22.605 | Confirmação independente do resultado |
| 03:49:46.729 a 03:50:01.275 | Operações funcionais, remoção do objeto e logout |
| 03:53:15.525 a 03:53:43.662 | Catálogo pós-limpeza idêntico ao pós-aplicação, hashes finais e lista CLI |

As duas leituras prévias apontaram zero DDL concorrente identificável e zero `AccessExclusiveLock` de outras sessões. É uma observação nos cortes, sem pressupor bloqueio global. O esquema `public` pertence a `pg_database_owner`. Somente esse papel, `postgres` e `supabase_admin` detinham CREATE efetivo. Nenhuma rota de criação por herança ou SET ROLE para os papéis do cliente, autenticador ou serviço. Nenhum homônimo inesperado no conjunto de rotinas inspecionado. Tabelas referenciadas pertencem a `postgres` e `auth.uid` a `supabase_auth_admin`.

Foram reutilizados os relatórios 08, 09, 10, 12, 13 e 14, as evidências de laboratório e as 12 entradas verificadas do manifesto 14. Consultados o [changelog](https://supabase.com/changelog.md), as [mudanças da CLI v3](https://supabase.com/changelog/supabase-cli-v3), a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push), as orientações de [migrações](https://supabase.com/docs/guides/deployment/database-migrations) e [backups](https://supabase.com/docs/guides/platform/backups). Versão e ajuda locais conferidas para consulta, listagem e aplicação.

## Backup anterior à F1 e recuperação

Nova pasta `prod-pre-f1-20261214-3e6b9d` em `%LOCALAPPDATA%\OesteSombrio\backups` na unidade C e na raiz de F. Arquivos novos, DPAPI CurrentUser, ACL restrita ao usuário e SYSTEM. Cópias anteriores preservadas. O conjunto inclui estrutura, dados, Auth, metadados e objetos do Storage, histórico, ACLs, definições, políticas e dependências. A captura consistente reuniu 76 relações, 22 grupos de catálogo, 23 dependências e 160 fragmentos. A segunda leitura dos 76 hashes coincidiu após a coleta dos binários.

| Item | SHA-256 |
|---|---|
| Banco decifrado, 2.879.310 bytes | `f41439883d5fb6f688996ed21a6c9369165a6c6ec1ef9dbc0be00c6d83712eca` |
| `db.dpapi` | `f020af1d226df975e97c350cf4278f435bf97e7a4e420784133ae32b2cc3e84d` |
| Manifesto interno decifrado | `aaf211268aa255b71d130b253ca9770a39fe3b33ca2c244c729e63a58a20943e` |
| `manifest.dpapi` | `35c19627366bf138450447f007f567daed60a7c92ba541cfed20b9ae5b42ef7e` |
| `recuperacao/manifesto-sha256.tsv` em C e F, oito arquivos protegidos e oito auxiliares | `e902fc344e73f62bb7e74b7f8cdb00be84fed08f3d09b3443e95b3b761ae61bf` |

Seis binários, 3.514.462 bytes. Tamanhos, MIME, ETags, MD5 e SHA-256 conferidos. As duas cópias foram lidas e decifradas. Os hashes individuais estão em `backup.storage` e `backup.verified`. O clone utilizou a cópia de C em Docker com rede interna, sem portas, socket privado e tmpfs. Imagem `public.ecr.aws/supabase/postgres:17.12.0.000`, ID `sha256:8630950b489ecc70563300180287a98c192a4a48f5ae00b4febdaeea1abe85de`.

**Ocorrência no clone.** O reconstrutor anterior tentou adicionar `com22a_ficha_edicao` como constraint comum e retornou 42601. A transação de estrutura foi revertida, com zero tabelas de aplicação. Corrigi somente o auxiliar local de recuperação. Ele exige correspondência das cinco linhas `pg_constraint.contype = 't'` com seus `CREATE CONSTRAINT TRIGGER` e as cria uma vez na etapa dos gatilhos. Nenhuma alteração na unidade F1 ou no banco remoto por causa dessa falha.

Resultado da reconstrução corrigida em ambiente isolado, com 76 relações, 360 linhas, zero diferenças de contagem ou hash por relação, 258 funções, 216 índices, 284 constraints, 37 políticas, 78 gatilhos e 7 gatilhos de evento. Os seis binários foram recuperados e verificados. Conferidos contratos das seis funções, privilégios, dependências, histórico e dez relações da publicação principal. OIDs entre bancos não foram usados para equivalência. Houve diferenças de ordenação de ACL, privilégios administrativos indiretos do superusuário local e parênteses na expressão de `com22a_membro_edicao`. Os testes de execução efetiva e as condições sobre mesa, usuário e cargo permaneceram equivalentes. A publicação alternativa foi conferida em Produção.

O contêiner, o banco e a rede descartáveis foram removidos. O Docker Desktop voltou ao estado parado. Não houve restauração sobre Produção. A prova é focalizada e depende do usuário DPAPI. Permanecem sem comprovação a recuperação em outra máquina, a independência da DPAPI, a reconstituição integral dos serviços gerenciados e o RTO de 60 minutos.

## Unidade operacional e histórico

| Material | Bytes | SHA-256 |
|---|---:|---|
| `13-proposta-f1.sql` | 8.028 | `6e8e8d77f52119e9870c40cb8d6017339fabaf862ba119756f0992b978bdf81c` |
| `14-unidades-cli/20261214025821_com22a_f1.sql` | 8.073 | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` |
| `20261213155349_com22a_a.sql` | 9.019 | `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f` |
| `10-migracoes-1410.tsv` | 6.205 | `57f493e04059581fb9a0780f021e40da886fc9098b31700e9b15e901790bf45c` |

A área temporária recebeu os 36 blobs oficiais verificados em tamanho e SHA-256. Apenas ali foram conciliados os nove timestamps nas posições 20–28. Acrescentou-se somente a unidade F1 homologada. A transformação reversível do relatório 14 troca o BEGIN externo por `set local com22a.fase='F1-contratos-e-namespace-revisados';` e retira o COMMIT externo. A inversão recupera a fonte. A unidade foi usada sem edição, com limites locais de 3 s para locks e 30 s por comando.

`migration list` encontrou 36 correspondências. `db push --dry-run` retornou só F1. Aplicação única por `db push --skip-vault --remote=jxxhdqoyblykqiiyptsp --workdir <área-isolada> --agent no --yes`. A CLI controlou a transação dos cinco comandos e do registro. A evidência de rollback por falha de registro é a do laboratório 14. Nenhuma falha forçada em Produção, autocommit da proposta, seed, operação em Vault, inclusão de papéis, repair, inserção manual ou reaplicação de A.

| Verificação | SHA-256 |
|---|---|
| Histórico inicial de 36 e prefixo final de 36 | `ccb3b242252ac9dc8bff8736038d5fefc5fa974b88f00a383407992d0dc2c08b` |
| Histórico final de 37 | `443d8850a736e2700c89ee6ac13209bbd7b5b8c87c7789ea53bd03fae03f333d` |
| A, 25 comandos, posição 36 | `d1ba726d3518acc2f6ebde0ec63e75a0caf2abab16d73bb72f8241e91a5cecab` |
| F1, cinco comandos, uma ocorrência na posição 37 | `be0f6d0aba89bd4c31e1c579c31675f461e9a6d6118095cd699b0724a4eab41e` |

O agregado usa UTF-8 do texto de `jsonb_agg(jsonb_build_array(version,name,statements) order by version)`. Por unidade usa UTF-8 de `to_jsonb(statements)::text`. A lista final da CLI e o mapa conciliado coincidiram com as 37 entradas em ordem.

## Funções e permissões

Todas com proprietário `postgres` e SECURITY DEFINER. Na tabela, P representa `postgres`, S representa `service_role`, A representa `authenticated` e N representa `anon`. PUBLIC aparece como `-` nas ACLs do JSON. O concedente é `postgres`, sem opção explícita de repasse. As colunas de acesso são concessões diretas de EXECUTE.

| Assinatura em public | Retorno | Antes | Depois | search_path antes → depois |
|---|---|---|---|---|
| `handle_new_user()` | trigger | P S A N PUBLIC | P S | sem configuração própria → `pg_catalog, public, pg_temp` |
| `rls_auto_enable()` | event_trigger | P S A N PUBLIC | P S | `pg_catalog` mantido |
| `is_mestre_da_mesa(uuid)` | boolean | P S A N PUBLIC | P S A | vazio mantido |
| `iniciar_nova_sessao_mesa(uuid)` | jsonb | P S A N PUBLIC | P S A | `public, pg_temp` → `pg_catalog, public, pg_temp` |
| `entrar_na_mesa_por_codigo(text)` | uuid | P S A | P S A | vazio mantido |
| `entrar_mesa_por_codigo(text)` | jsonb | P S A N PUBLIC | P S A N PUBLIC | vazio mantido |

Foram retiradas 3 + 3 + 2 + 2 concessões. As listas de `has_function_privilege`, herança e SET ROLE em `before.eff` e `after.eff` confirmam ausência de caminhos alternativos para anon e authenticated. As definições completas e os corpos estão representados por SHA-256 de `pg_get_functiondef` e `prosrc` nos campos `ddl` e `corpo`. Só as duas definições com novo caminho mudaram. Os seis corpos, assinaturas, retornos, donos, OIDs dentro de Produção e dependências coincidiram.

As 21 referências ao helper correspondem a 19 políticas distintas, três de Storage. `on_auth_user_created` e `ensure_rls` permaneceram habilitados. A comparação do conjunto de políticas de public e storage permaneceu idêntica. O JSON conserva também as impressões MD5 de catálogo para comparação com o ensaio anterior.

## Validação funcional no serviço gerenciado

A execução usou somente recursos isolados criados para F1. Em `functional`, x indica Xerife, j jogador titular e e usuário externo. A administração provisionou três contas sintéticas com e-mail confirmado. As operações de cliente usaram sessões próprias. O teste de Auth cobre o cadastro administrativo legítimo, a criação de perfil pelo gatilho, login e consulta de sessão, sem testar entrega de correio ou a interface pública de inscrição.

- **Auth e entrada.** Criação, login e verificação de sessão retornaram HTTP 200 para os três usuários, com um perfil por conta. A RPC atual aceitou o código normalizado da mesa e o jogador encontrou exatamente seu vínculo. O helper reconheceu somente o Xerife.
- **Acesso anônimo.** A consulta delimitada a `membros_mesa` devolveu HTTP 401 e SQLSTATE 42501. A consulta autenticada legítima devolveu 200. O comportamento de negação já observado no laboratório foi preservado, sem reabrir EXECUTE ou alterar políticas. Clientes anônimos devem tratar o erro de permissão em vez de presumir uma lista vazia.
- **Fase A.** RLS ativa, quatro políticas de fichas, oito gatilhos e três funções privadas com EXECUTE apenas para o proprietário. `authenticated` manteve SELECT, INSERT, UPDATE e DELETE sobre fichas. `anon` sem concessão. O vínculo indevido foi recusado com 403/42501 sem incremento. A inclusão em lote de duas fichas do titular produziu uma revisão. Titular e Xerife leram duas fichas cada. O externo leu e alterou zero. O titular editou uma.
- **Sessão da mesa.** Jogador e externo receberam 403/42501 sem mudança de revisão. O Xerife obteve 200, duas fichas atualizadas, recursos de destino conferidos nas duas e um evento registrado.
- **Storage.** Envio e leitura do PNG sintético em `mesa-maps` retornaram 200, com bytes idênticos. O externo recebeu 400/NoSuchKey. A remoção retornou 200.
- **Realtime.** Canal filtrado para a mesa sintética, adesão e extensão confirmadas. Recebidas revisões 3, 4 e 5 apenas com `mesa_id` e `revisao`. As leituras sucessivas foram 2, 2, 3, 3, 4, 4, 5. As dez relações de `supabase_realtime` incluem `public.fichas`. Mesmas colunas, filtros, replica identity e eventos. A publicação alternativa permaneceu igual. Escopo funcional restrito aos sinais legítimos.

## Limpeza e preservação

Três logouts HTTP 204, sem sessões ou refresh tokens ativos antes da exclusão. O objeto de Storage já estava ausente. Após conferir marcadores, UUIDs, titularidade e vínculos, foram removidas em transação as duas fichas e a mesa sintéticas. Conferidas as cascatas de dois vínculos, um evento, sinais e controle de revisão. Cada conta foi reconferida no Auth e removida individualmente com HTTP 200. Os perfis também desapareceram. Duas leituras finais retornaram zero nas 14 contagens de resíduos. O logout não comprova invalidação imediata de todos os JWTs emitidos.

Na comparação final dos dados cobertos pela captura, somente `supabase_migrations.schema_migrations` diferiu. As demais 75 relações preservaram os hashes. A comparação cobre conteúdo de relações nos instantes verificados, sem afirmar identidade de sequências, logs internos ou estado físico. A pasta operacional descartável foi removida após conferir o arquivo de evidências e os dois manifestos protegidos. Nenhum dado real foi usado como objeto de teste.

O [manifesto](15-manifesto-sha256.tsv) identifica os arquivos entregues e as referências de integridade. As evidências omitem credenciais, endereços de contas, identificadores de usuários, conteúdo de fichas e nomes privados de objetos. Encerra-se a autorização da F1 sem iniciar F2 ou B.
