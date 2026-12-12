# 1.4.9 | Equivalência SQL

## Sete migrações locais, posições 29 a 35

Supabase CLI 3.2.0 já instalado. Consulta à [referência de migration new](https://supabase.com/docs/reference/cli/supabase-migration-new), ao [changelog da CLI v3](https://supabase.com/changelog/supabase-cli-v3) e à [gestão de ambientes](https://supabase.com/docs/guides/deployment/managing-environments). A [ajuda instalada](evidencias/cli-new.txt) confirma a geração somente local. Uso de `supabase migration new <nome> --workdir <worktree>`, um arquivo vazio por proposta, depois cópia binária verificada. Os prefixos de 12/12 correspondem ao horário UTC dos [nomes gerados](evidencias/cli-new.log) na noite de 11/12 em Brasília.

| Ordem | Proposta | SHA-256 homologado | Migração oficial local | SHA-256 novo | Alteração e justificativa | Contrato |
|---|---|---|---|---|---|---|
| 29 | `database/com16-fadiga-dano/02-proposta-6b-individual.sql` | `af6997ae31e63191ff9873c8c57eab271e3554b46a8d3aec94fdc33839999410` | `supabase/migrations/20261212013738_com16_6b_individual.sql` | `af6997ae31e63191ff9873c8c57eab271e3554b46a8d3aec94fdc33839999410` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Protocolo individual do 6B, versão e recibos |
| 30 | `database/com17-selecao-atacante-alvo/02-proposta-fadiga-instancia.sql` | `66fc26d5d9a68fcb689eb47e209383635951c9d114f8fd5277025534558f0787` | `supabase/migrations/20261212013743_com17_fadiga_instancia.sql` | `66fc26d5d9a68fcb689eb47e209383635951c9d114f8fd5277025534558f0787` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Fadiga e vitalidade por instância |
| 31 | `database/com18-resolucao-ataque/02-proposta-resolucao-ataque.sql` | `f07811caa07f858ab7e5053cb620d4ac188b4d1210e2f60f25e9353ee458ef71` | `supabase/migrations/20261212013749_com18_resolucao_ataque.sql` | `f07811caa07f858ab7e5053cb620d4ac188b4d1210e2f60f25e9353ee458ef71` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Preparação e resolução autorizada de ataques |
| 32 | `database/com19-confirmacao-dividida/02-proposta-confirmacao.sql` | `98394f789890f8f21ad6cbadbca2a8fcfbaf283785e9c4650cd46f43ec14e7af` | `supabase/migrations/20261212013757_com19_confirmacao.sql` | `98394f789890f8f21ad6cbadbca2a8fcfbaf283785e9c4650cd46f43ec14e7af` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Confirmações separadas e consequência |
| 33 | `database/com20-excecoes-xerife/02-proposta-intervencoes.sql` | `53bb64b5729fed2a0432ced22c48e153253f66235e0fe25bc68e0ba3b0092c33` | `supabase/migrations/20261212013806_com20_intervencoes.sql` | `53bb64b5729fed2a0432ced22c48e153253f66235e0fe25bc68e0ba3b0092c33` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Exceções e intervenção do Xerife |
| 34 | `database/com20-excecoes-xerife/03-proposta-reacao-paga.sql` | `173281de5e5afa6c8abcb205b61cb5f9cd645ec6db952d8a2ae71d9144b63663` | `supabase/migrations/20261212013814_com20_reacao_paga.sql` | `173281de5e5afa6c8abcb205b61cb5f9cd645ec6db952d8a2ae71d9144b63663` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Reação paga uma única vez |
| 35 | `database/com21-operacoes-transacionais/02-proposta-consolidacao.sql` | `6ad0c260d5c37a6858f9a9d83c64cbc301ec5a2f67dfb789273bb15476545d99` | `supabase/migrations/20261212013825_com21_consolidacao.sql` | `6ad0c260d5c37a6858f9a9d83c64cbc301ec5a2f67dfb789273bb15476545d99` | Só caminho e nome para ordenação pela CLI. SQL idêntico. | Operações transacionais, adesão, inventário, criaturas e relíquias |

[Correspondência em TSV](evidencias/equivalencia.tsv). Ordem estrita, sem divisão ou reescrita. Em implantação futura, aplicar apenas as migrações pendentes. Nunca reaplicar as propostas sobre as migrações equivalentes.

## Reprodução local e correções

O executor [bancos.cjs](evidencias/roteiros/bancos.cjs) reaproveitou o bootstrap do B7 para os pré-requisitos da plataforma e a estrutura anterior ao histórico versionado. Partiu de template0 sem mesas. O [comando de aplicação da CLI](evidencias/cli-up.txt) não ofereceu a opção explícita `--db-url` para este PostgreSQL isolado. A execução usou psql com parada no primeiro erro. O executor registrou a versão após cada arquivo em uma tabela local mínima de histórico e confrontou contagem e sequência completas. A comprovação vale para o SQL e essa sequência. O gerenciamento remoto do histórico pela CLI ficou fora do ensaio.

1. As primeiras duas linhas de [códigos](evidencias/codigos.txt) correspondem a chamadas sem trabalho efetivo por passagem incorreta de argumentos. Os dois logs pg1 vazios ficam descartados como evidência de sucesso. Argumentos passaram a ser validados.
2. Com a cópia Windows em CRLF, [a migração 27 parou com P0001](evidencias/pg2-bancos-clean.log) na verificação textual da definição de gerenciar_acao_combate. Havia 26 registros. [Git indicava LF no índice e CRLF na worktree](evidencias/eol-historico.txt). A base com erro foi separada e removida com o laboratório.
3. Em banco vazio novo, foram usados os conteúdos LF das 28 migrações, conferidos com os blobs de 6682356 e o [manifesto histórico](../publicacao-com13-com14/manifesto-migracoes.tsv). A conversão CRLF para LF ocorreu só em memória no executor. Os hashes dos 28 arquivos em [migracoes.json](evidencias/migracoes.json) e nos ecos APLICAR identificam as entradas do checkout antes da normalização. Para reconstruir a base, usar os blobs LF históricos verificados. Os sete novos entraram sem qualquer transformação. Nenhum arquivo antigo foi alterado.

| Caminho | Execução e resultado |
|---|---|
| com16_teste | [Instalação limpa](evidencias/limpa.log) das 35, [saída 0](evidencias/pg3-bancos-clean.log). |
| referencia | [28 mais sete propostas sem novo registro de versão](evidencias/referencia.log), saída 0. |
| atualizada | [28 históricas](evidencias/historica.log), carga sintética, [apenas as sete novas](evidencias/atualizada.log), 35 registros e saída 0. |
| legado | Cópia de 28 para os testes de coexistência. |

## Comparação e proteção dos dados

Os [três catálogos](evidencias/pg4-catalogo-compare.log) e os hashes por conjunto coincidiram. [Catálogo instalado](evidencias/catalogo-com16_teste.json), [referência](evidencias/catalogo-referencia.json), [atualização](evidencias/catalogo-atualizada.json). SHA-256 do DDL `7aacf2acb3616623d1ab083f7c07be73126cce4d2964f7ccac73bb48da7d6624` com pg_dump --schema-only --no-comments e remoção dos marcadores aleatórios restrict/unrestrict. Sem comparação de dados pelo dump de estrutura.

A [consulta de catálogo](evidencias/roteiros/catalogo.cjs) comparou 120 relações, 310 colunas, 78 índices, 144 restrições, 272 funções/procedimentos com assinaturas, resultados, configuração, definições e EXECUTE, 59 gatilhos, 37 políticas, sete schemas, nove entradas de publicação e 322 concessões de tabela. Inclui owners, ACLs e flags RLS. Todas as entradas publicadas estavam em public. Nenhuma tabela privada testada com USAGE e acesso direto de leitura ou escrita por anon/authenticated. Os quatro conjuntos de adesão começaram vazios nas três bases. Equivalência do controle transacional e da autorização sustentada pelos mesmos bytes, catálogo e regressões focalizadas, sem nova auditoria geral.

A [carga](evidencias/roteiros/dados.cjs) incluiu duas contas, perfis e vínculos, mesa com dois mapas, ficha vinculada e avulsa, saldos e inventários com equipamento antigo, NPC e criatura, três tokens e três estados, combate iniciado, evento e conjuntos Aberto e Secreto. [Antes](evidencias/dados-seed.json) e [depois](evidencias/dados-after.json) tiveram [igualdade em todos os campos anteriores das nove relações](evidencias/pg4-dados-after.log). Única adição nessas linhas, `public.mesas.versao_cena_6b`. Sem perda, multiplicação ou alteração de valores no recorte. Não houve importação de dados reais.
