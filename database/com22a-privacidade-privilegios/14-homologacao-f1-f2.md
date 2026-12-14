# 14 · COM-22A · Homologação focalizada F1 e F2

**F1 — GO PARA SOLICITAR IMPLANTAÇÃO**  
**F2 — GO TÉCNICO EM LABORATÓRIO, COM DECISÃO DE LEGADO PENDENTE**

**12 de 12 critérios aprovados no laboratório.** A execução confirmou os efeitos das duas unidades em sequência e a reversão independente de cada uma quando o registro falha. F1 manteve a entrada legada acessível. F2 retirou a execução dos clientes sem remover a função. A recomendação de preservar temporariamente essa entrada em Produção continua vigente até a decisão sobre consumidores externos.

A autorização abrangeu somente o ambiente local. A referência histórica de Produção permanece em 36 migrações com A aplicada. Nenhuma consulta ou mudança em Produção ou Homologação remota. Fase B em NO-GO, DEC-08 preservada e DEC-09 vigente quanto ao UUID e aos metadados de DELETE em `public.fichas`. Sem janela de transição, publicação, alteração do cliente ou início de PLAT-02.

[Dados sanitizados](14-evidencias-f1-f2.json) · [Unidades ensaiadas](14-unidades-cli/) · [Manifesto SHA-256](14-manifesto-sha256.tsv)

## Base, ambiente e alcance

Execução iniciada em 13/12/2026 às 23h55 de Brasília. Banco iniciado em 14/12 às 00h00, captura final às 00h12min10s e remoção dos contêineres e da rede confirmada às 00h14min04s. Timestamps do JSON e da CLI em UTC.

- Worktree `release/1.4.10`, HEAD `b2dbc5a477c01cb8d430b6358686b8b4e7700048`, árvore `37ebe9fe256581e68876236ecb4b747aa75663da`. Referência de projeto `jxxhdqoyblykqiiyptsp` usada apenas na documentação.
- Reutilizados [06](06-homologacao-integrada.md) para contratos e laboratório, [07](07-consolidacao-e-preparacao.md) para a separação das fases, [08](08-diagnostico-producao.md) para a fotografia D, [09](09-implantacao-fase-a.md) para A e o método transacional, [10](10-preparacao-release-1410.md) e [mapa das migrações](10-migracoes-1410.tsv) para a conciliação, [12](12-publicacao-oficial-1410.md) para a distribuição e [13](13-revisao-f1-f2.md) para a matriz e as propostas. Conferidos os hashes aplicáveis dos manifestos e das fontes. Nenhuma bateria geral repetida.
- Intel i5-7400, carga inicial de 16%, memória física livre de 1.214.540 KiB, virtual livre de 8.179.496 KiB, paginação em uso de 1.086 MiB dos 9.892 MiB alocados. Livres em C e F, respectivamente, 14.730.129.408 e 68.042.993.664 bytes. Durante os testes houve leitura de 621.876 KiB de RAM livre. Serviços limitados por contêiner, dados PostgreSQL e objetos em tmpfs.
- Docker Desktop inicialmente parado, engine 29.1.3. Um cluster PostgreSQL 17.12, uma base de teste, rede interna `f14-76bf` sem portas publicadas pelo Docker. Ponte de teste limitada a 127.0.0.1, portas 55436–55440. Auth GoTrue 2.199.0, PostgREST 14.18, Storage API 1.98.7 e Realtime 2.177.1 reais. Um sexto contêiner serviu à ponte. Imagens, digests e horários em `environment`. Materiais auxiliares obtidos localmente.
- Estrutura inicial sanitizada do projeto e cinco definições da referência estrutural pré-1.4.9 identificada no 06. A cópia DPAPI foi conferida e decifrada em memória, extraindo apenas DDL pertinente e tags do evento. As definições foram comparadas com os hashes aprovados antes do uso. A migração de convite atual forneceu a sexta função. Serviços criaram seus esquemas locais. O laboratório recebeu somente dados sintéticos. Seis contas e perfis, duas mesas, uma ficha, um token e um arquivo de mapa na captura final.
- O conjunto reproduz os papéis, privilégios e vínculos necessários às verificações. Para compor a linha de base histórica foram explicitados direitos observados, inclusive de service_role na RPC atual e de tabela para tokens e sinais, sem alterar defaults globais. Sem concessão compensatória durante F1/F2. Infraestrutura administrativa hospedada, outros objetos privados e dados reais não foram replicados.

## Fontes e unidades operacionais

| Arquivo | Bytes | SHA-256 |
|---|---:|---|
| [F histórica](implantacao/20261213155355_com22a_f.sql) | 4.174 | `304da8270a08bd41db124e3501242deaf093b8485aebf90f0fb57262c25aa5a1` |
| [F1 original](13-proposta-f1.sql) | 8.028 | `6e8e8d77f52119e9870c40cb8d6017339fabaf862ba119756f0992b978bdf81c` |
| [F2 original](13-proposta-f2.sql) | 4.177 | `1f45139945c5dc13a2de8fe7f48db139b80e4da17401d1c6f1b097ac402f46e5` |
| [20261214025821_com22a_f1.sql](14-unidades-cli/20261214025821_com22a_f1.sql) | 8.073 | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` |
| [20261214025824_com22a_f2.sql](14-unidades-cli/20261214025824_com22a_f2.sql) | 4.218 | `3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5` |

CLI Supabase 3.4.0. Consultados a ajuda instalada de init, migration new/list e db push, o [changelog](https://supabase.com/changelog.md), a [alteração de destino da CLI v3](https://supabase.com/changelog/supabase-cli-v3), o [guia de migrações](https://supabase.com/docs/guides/deployment/database-migrations) e a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push). A CLI recebeu URL explícita de PostgreSQL em 127.0.0.1, sem vínculo hospedado e com `--skip-vault`. A opção `--remote=<url>` da versão utilizada selecionou a base customizada local.

O comando `supabase migration new` gerou `com22a_f1` e `com22a_f2` em área isolada. As cópias operacionais substituem o BEGIN externo pelo SET LOCAL do marcador específico e retiram o COMMIT externo. A CLI controla a transação com a entrada de histórico. A inversão reproduziu os hashes de ambas as fontes, sem revisão do SQL autorizado. Não executar as cópias em autocommit. Os arquivos preservados ficam fora de `supabase/migrations`.

## Sequência e atomicidade

As 36 entradas foram obtidas dos blobs do commit publicado, confrontadas com tamanho e SHA-256 e conciliadas somente na cópia temporária, inclusive os nove carimbos das posições 20–28. A CLI aplicou as primeiras 35 e depois apenas A. As 36 versões e nomes foram comparados em ordem. O histórico é de replay sintético, sem equivalência presumida com os comandos históricos armazenados na plataforma.

| Estado | Versão e unidade | Comandos | SHA-256 de `to_jsonb(statements)::text` em UTF-8 |
|---|---|---:|---|
| 36 | 20261213155349 · A | 25 | `d1ba726d3518acc2f6ebde0ec63e75a0caf2abab16d73bb72f8241e91a5cecab` |
| 37 | 20261214025821 · F1 | 5 | `be0f6d0aba89bd4c31e1c579c31675f461e9a6d6118095cd699b0724a4eab41e` |
| 38 | 20261214025824 · F2 | 5 | `5e72d6b7ee8af74d6174a20dfe68da07e030087019eb6fcbd4ab2d57bfedf8df` |

Para cada unidade houve simulação do plano, pré-execução com rollback explícito e falha deliberada no registro. Uma restrição CHECK temporária rejeitou somente o número de versão em prova. A CLI retornou 1 e `23514`. O comparador confirmou igualdade de funções, ACLs, direitos efetivos, dependências, RLS, gatilhos, publicação e histórico com a captura imediatamente anterior. F1 permaneceu confirmada quando F2 falhou. Removida a restrição, cada execução retornou zero e acrescentou uma linha. Os prefixos foram comparados integralmente. A ocorreu uma vez. Zero restrições de falha restantes, sem repair ou inserção manual no histórico.

As duas guardas recusaram com `P0001` a falta de marcador, a ACL sintética residual com papel assumível sem herança e o controle de convite alterado para invoker. F1 também recusou CREATE de anon em public. Todas as injeções ocorreram em transações revertidas. A divergência da concessão foi detectada na ACL explícita antes da verificação de execução indireta. A ausência de rotas indiretas foi conferida separadamente por catálogo. Ver `negative1`, `negative2` e `cat0` a `cat2`.

## Contratos e matriz de EXECUTE

Todas as funções conservaram OID no mesmo banco, proprietário postgres, SECURITY DEFINER, parâmetros, retorno e SHA-256 do corpo. As seis definições iniciais conferiram. Somente as duas configurações previstas mudaram a representação da definição após F1. F2 preservou as seis definições de F1.

**Ampla** representa PUBLIC, anon, authenticated, postgres e service_role. **Autenticada** representa authenticated, postgres e service_role. **Interna** representa postgres e service_role. Concedente postgres, sem repasse explícito. A análise de privilégios efetivos, herança e SET ROLE não encontrou papel alternativo para anon ou authenticated. O papel de conexão authenticator mantém a seleção de papel da API.

| Assinatura | OID | Retorno | Base | F1 | F2 |
|---|---:|---|---|---|---|
| `handle_new_user()` | 17509 | trigger | Ampla | Interna | Interna |
| `rls_auto_enable()` | 17508 | event_trigger | Ampla | Interna | Interna |
| `is_mestre_da_mesa(uuid)` | 17510 | boolean | Ampla | Autenticada | Autenticada |
| `iniciar_nova_sessao_mesa(uuid)` | 17505 | jsonb | Ampla | Autenticada | Autenticada |
| `entrar_na_mesa_por_codigo(text)` | 17581 | uuid | Autenticada | Autenticada | Autenticada |
| `entrar_mesa_por_codigo(text)` | 17511 | jsonb | Ampla | Ampla | Interna |
| **Concessões diretas** | | | **28** | **18** | **15** |

O caminho de cadastro passou de herdado a `pg_catalog, public, pg_temp`. A sessão passou de `public, pg_temp` para o mesmo caminho seguro. O evento manteve pg_catalog, o helper e os convites mantiveram o caminho vazio. As cinco relações referenciadas resolveram para os objetos de postgres esperados. `auth.uid()` pertence a supabase_auth_admin no clone. Não havia funções homônimas em public para os nomes internos examinados. Apenas o evento tinha EXECUTE dinâmico, com identificadores escapados por `%I`. CREATE efetivo em public limitado a pg_database_owner, postgres e supabase_admin. Nenhum caminho de CREATE pelos papéis da API verificados.

As 23 referências mantiveram-se. São dois gatilhos e 21 referências do helper em 19 políticas, três delas em storage.objects. Foram comparadas dependências e impressões das políticas de public e storage. A fase A conservou as três funções privadas de postgres com EXECUTE exclusivo do dono, os oito gatilhos ativos, quatro políticas de fichas, RLS habilitada, nenhuma concessão para anon e somente SELECT, INSERT, UPDATE e DELETE para authenticated em fichas. As dez relações publicadas continuaram incluindo fichas.

## Matriz executada

Legenda dos atores na [evidência](14-evidencias-f1-f2.json) — X é o Xerife inicial, N é o sucessor, J é o titular, P é o jogador depois removido, E é o responsável da segunda mesa e externo à primeira, K é o usuário do controle de F2. Nos vetores de resposta da API, os campos correspondem a HTTP, código da aplicação quando disponível e contagem quando a resposta é lista.

| ID | Resultado | Evidência observada |
|---|---|---|
| F01 | APROVADO | Seis identidades únicas e mesmos OIDs nas três capturas. Alteração de segurança recusada. |
| F02 | APROVADO | Assinaturas, retornos, donos e corpos estáveis. Ambos os convites intactos após F1. |
| F03 | APROVADO | Dois caminhos fixados, dependências e resolução verificadas. Guarda de CREATE recusou o desvio. |
| F04 | APROVADO | Dez concessões retiradas por F1 e três por F2. Privilégios efetivos de clientes e administradores conferidos. |
| F05 | APROVADO | Seis cadastros reais no GoTrue local com IDs e papel conflitantes nos metadados. Seis perfis únicos vinculados a NEW.id e papel authenticated. Cadastro, login e renovação HTTP 200, rotação de refresh e logout 204. |
| F06 | APROVADO | on_auth_user_created ativo e perfil criado. ensure_rls ativo em ddl_command_end, tabela de prova criada por postgres recebeu RLS e foi revertida. Quatro chamadas diretas aos gatilhos negadas com 42501. |
| F07 | APROVADO | Duas mesas criadas pelos respectivos Xerifes. Leitura, edição, mapas, token, Storage, sinais e transferência de autoridade verificados. X e P perderam acesso. Negativa anônima documentada abaixo. |
| F08 | APROVADO | Convite atual normalizado com espaços e minúsculas devolveu o UUID correto. Reentrada única para J, N e P. Código inválido HTTP 400 e SQLSTATE 22023. Controle repetido com K em F2. |
| F09 | APROVADO | N iniciou sessão com HTTP 200, uma ficha atualizada, uma unidade de sorteio e um evento nova_sessao correspondente. J, P, X, E e anon receberam 42501, HTTP 403 para autenticados e 401 para anon. Estados de fichas, eventos e sinais inalterados nas negativas. |
| F10 | APROVADO | Após F1, RPC legada retornou objeto JSON, manteve participação única, rejeitou UUID como convite e reinseriu legitimamente P antes de nova remoção. Após F2, K e anon receberam SQL 42501 e HTTP 403 e 401 respectivamente. Zero participação de K e revisão intacta até entrar pela RPC atual. |
| F11 | APROVADO | Edição pelo titular devolveu uma linha. Escrita direta pelo Xerife em ficha alheia afetou zero. Vínculo a outra mesa e titularidade indevida negados com 42501. Duas edições na mesma transação produziram um incremento inclusive após F2. |
| F12 | APROVADO | 36 → 37 → 38. Duas falhas 23514 revertidas integralmente, controle da sequência e restauração byte a byte das fontes por inversão. |

### Autoridade, Storage e Realtime

X carregou um PNG sintético no Storage, vinculou o mapa e movimentou o token. O mapa foi lido por X, J e P com HTTP 200 e bytes idênticos. E e anon receberam HTTP 400 NoSuchKey. A escrita de E retornou HTTP 400 AccessDenied. Após a transferência administrativa sintética e a remoção de X e P, N ganhou autoridade e leu a ficha, o token e o mapa. P, X e E receberam zero fichas, tokens e sinais, HTTP 403 na RPC de mapa e 400 no arquivo. Tentativas de escrita de mapa e arquivo por não autorizados foram negadas.

A leitura anônima em membros retornou SQLSTATE 42501 e HTTP 401. A política dirigida a PUBLIC pode avaliar o helper agora restrito. Clientes sem sessão devem tratar a negativa, sem inferir uma lista vazia. Não houve restauração de EXECUTE. A observação é posterior a F1, sem comparação HTTP anônima pareada antes da fase.

Na primeira medição, houve conexão e inscrição, porém zero entregas. O PostgreSQL básico não disponibilizava wal2json. Foi carregada no contêiner descartável a biblioteca 2.6 da imagem local Supabase PG 17.12 e habilitada somente nesse servidor. A tentativa inicial está preservada em `rt-first`. A repetição mediu mensagens efetivas em conexões WebSocket com confirmação da extensão.

| Estado | Revisão | Sinal recebido uma vez | Sem sinal no intervalo | UPDATE direto de fichas |
|---|---|---|---|---|
| F1 antes da troca | 7 → 8 | J, P, X | E, anon | J recebeu dois, anon zero |
| F1 após a troca | 11 → 12 | J, N | X, P, E, anon | J recebeu dois, anon zero |
| F2 | 16 → 17 | J | E | Não repetido |

Os sinais observados continham apenas mesa_id e revisao. Cada amostra usou duas gravações na mesma transação e observação por 3,4 s após a gravação. As conexões foram abertas por amostra. Essa prova não mede atraso de revogação em uma tela já aberta, nem resolve o risco histórico de DELETE.

## Limites, limpeza e decisão

A revisão 13 identificou a chamada atual nas dez versões de 1.4.1 a 1.4.10. O contrato usado pelo aplicativo funcionou no PostgREST após as duas etapas. Não foram executados os dez binários. O consumidor legado conhecido é o teste histórico `tests/rls-table-isolation.sql`, preservado. Não foram identificados consumidores operacionais externos nas fontes examinadas. Não houve acesso a logs privados, serviços externos da aplicação ou dados de adoção. Integrações não inventariadas podem perder acesso ao retorno JSONB. Manter F2 pendente até decisão explícita sobre esse risco.

O comparador foi ajustado para interpretar o vetor name[] vazio retornado pelo driver como `{}` e a lista vazia de portas do Docker como ausência de publicação. Esses ajustes de leitura não alteraram o SQL. A versão hospedada, o catálogo vivo e eventuais permissões administrativas adicionais requerem reconferência e backup atualizado em outra autorização. O GO de F1 permite solicitar essa etapa.

A limpeza apagou o objeto pela API, revogou as seis sessões com HTTP 204 e confirmou zero sessões e objetos de mapa. Os seis contêineres, volumes descartáveis e rede foram removidos. O PostgREST registrou saída 255 durante a parada, sem encerramento por falta de memória. O temporizador do auxiliar permaneceu após a parada normal e Ctrl+C. A saída interna do próprio processo foi solicitada com código zero. A chamada auxiliar perdeu a conexão quando o contêiner terminou. O Docker confirmou saída zero da ponte. Nenhum processo particular foi encerrado à força. Inventários remanescentes de contêineres e redes coincidiram com os iniciais. Após timeout da parada do Docker Desktop, nova leitura não encontrou os processos do Desktop ou backend. Ponte encerrada, cinco portas livres, pasta temporária removida com chaves e materiais sintéticos.

Instalação fechada antes e depois, versão e registro 1.4.9, executável `d83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61`. Mesmos 640 arquivos pelo inventário agregado de caminho, tamanho e última escrita, sem inspeção de conteúdo privado. Os quatro hashes da distribuição local 1.4.10 coincidiram com o manifesto 12 nas duas leituras. Backups preservados. Sem execução do aplicativo, alteração das 36 migrações, push, merge ou modificação da versão pública.
