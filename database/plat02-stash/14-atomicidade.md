# DEP-02 • Atomicidade do DDL e do histórico

**Aprovada exclusivamente para a forma operacional do [mapa](14-mapa-migracoes.tsv) com a CLI 3.4.0. A forma integral falhou.** Não usar o par externo em conjunto com este executor. As fontes originais continuam intactas.

## Contraprova com o arquivo A original

Às 19:43:36.918 UTC, após 39 versões, o plano apontava só A. Um evento de fim de DDL em esquema instrumental próprio gravou etiqueta e xid8. Um gatilho BEFORE INSERT do diário, condicionado à versão 20261215194051, levantou exceção com a quantidade observada e os dois IDs. Nenhum registro de migração foi criado pelos testes.

`DEP02_REG_DDL_29_TX_1394_HIST_1395`. A CLI saiu com 1 em 7.186 ms. Na conexão de inspeção sobreviveram 2 ALTER TABLE, 20 CREATE FUNCTION, 2 CREATE INDEX e 5 CREATE TRIGGER observados. O diário permaneceu em 39. Retirados os instrumentos, o catálogo diferiu em 55 chaves novas e uma alterada, inclusive a tabela de controle e a função de origem. Uma chave pode representar uma coluna ou restrição. Ver `original.delta` no [JSON](14-evidencias.json).

O COMMIT da fonte fechou o DDL antes da gravação da CLI. A confirmação anterior sobreviveu à exceção seguinte. Interrompemos a série, descartamos o ambiente comprometido por identidade e reconstruímos desde o bootstrap. Sem repair, edição da tabela, continuação sobre órfão ou reaplicação nessa base. Esta contraprova integral foi feita em A. As seis têm a mesma forma externa. O ensaio individual de cada uma abaixo usa a transformação.

## Transformação permitida e inversa

[format.cjs](../../tests/plat02/dep02/format.cjs) parte do blob LF validado pelo manifesto 13. Exige uma linha `begin;` e uma `commit;`. Remove só as duas sequências ASCII, seis e sete bytes, preservando até os LF dessas linhas. Nenhuma outra substituição. Continuam os comentários, SET LOCAL, pg_catalog, três segundos de lock_timeout, DO, guardas, verificações de versão, DDL, âncoras, assinaturas e permissões.

Para inverter, inserir `begin;` no deslocamento de byte base zero da coluna begin_offset, depois `commit;` em commit_offset_restaurado do buffer já ampliado. SHA-256 idêntico ao blob em 6/6. Nenhum nome operacional foi promovido a supabase/migrations. Repetir a geração produz novos timestamps. Para conferir estes bytes, usar os hashes e nomes congelados do mapa.

## Falhas isoladas e recuperação

Cada linha começa em i−1, com uma única pendência. Para a guarda de A introduzimos uma função homônima de prefixo reservado no esquema privado. Para 41–45 renomeamos temporariamente o gatilho plat02_saida, mantendo-o ativo. A recusou com PLAT02_BASE_INCOMPATIVEL e as demais com GUARDAS_NAO_CONFIRMADAS. Comparamos a fotografia com injeção antes e depois da falha, retiramos a condição e comparamos novamente com a origem. Repetimos esse procedimento para o erro de registro, contando apenas eventos CREATE FUNCTION, incluindo substituições internas aos blocos DO. Contagem de eventos difere da quantidade de comandos do diário.

| Unidade | Guarda ms | Registro ms | Eventos | XID do DDL e da tentativa de registro | Recuperação ms | Prefixo |
|---|---:|---:|---:|---:|---:|---:|
| A | 898 | 960 | 20 | 1347 | 877 | 40 |
| A2 | 1413 | 899 | 8 | 1366 | 839 | 41 |
| B | 896 | 904 | 5 | 1377 | 866 | 42 |
| B2 | 752 | 846 | 45 | 1390 | 1362 | 43 |
| C | 833 | 983 | 7 | 1402 | 920 | 44 |
| RET-01 | 874 | 880 | 10 | 1413 | 859 | 45 |

As 12 falhas saíram com 1. Zero alteração residual nos recortes de catálogo, dados e histórico em cada uma. Na recuperação houve uma entrada por unidade. A saída de B foi 1 pelo [corte pós-confirmação](14-concorrencia.md), com confirmação independente de 42. As demais saíram com zero. Na repetição limpa todas as saídas foram zero.

A evidência demonstra transação efetiva conjunta do PostgreSQL para os comandos e o registro ao retirar o envelope. Não inferimos o envio de um BEGIN textual pelo cliente. A visibilidade dos eventos dentro da tentativa, os XIDs, a reversão na outra conexão e o resultado após confirmação são as provas. A transação termina por unidade, sem desfazer prefixos anteriores.

## Equivalência e limites

A recuperação de A entregou a mesma impressão de catálogo do DDL integral confirmado na contraprova. A sequência operacional e a reconstrução limpa coincidiram nos seis catálogos e históricos. As seis contagens por estágio de funções, gatilhos, relações, índices, políticas e publicações coincidem com [HIST-02](12-evidencias.json), que executou as fontes integrais. Conferimos novamente os contratos da COM-22A, as ACLs e o comportamento com as [regressões](14-matriz-operacional.md). Não comparamos OIDs entre bancos, nem usamos só contagens para declarar equivalência.

`stage.cjs` usa REPEATABLE READ somente leitura, nomes qualificados, definição de funções, ACL, dono, atributos, restrições, índices, gatilhos não internos, políticas, publicação, namespace e eventos. Inclui public, com13_integridade e storage, com consultas globais para gatilhos, eventos e publicações. Dados são impressões de linhas JSONB ordenadas, por tabela ordinária de public e com13_integridade, com contagem. O hash do conjunto usa JSON compacto em UTF-8. Sessões e dados internos dos serviços ficam fora dessa igualdade. `compare.hashes` contém as chaves finais e `clean[].delta` discrimina cada transição. O recorte não equivale a um dump físico.
