# HIST-01 · Comparação das cinco funções e de ensure_rls

Resultados para o instante Q1 de 15/12/2026, com confirmação dos textos em Q2. A classificação considera contrato e ACL. O convite legado tem DDL idêntico e ACL posterior. A coluna de DDL trata exclusivamente do texto devolvido por PostgreSQL.

| Assinatura | Retorno | DDL pré-F1 vs. Q2 | Mudança posterior | Classificação |
|---|---|---|---|---|
| `public.entrar_mesa_por_codigo(text)` | jsonb | Idêntico | F2, ACL | CORPO COMPATÍVEL, CONFIGURAÇÃO POSTERIOR |
| `public.handle_new_user()` | trigger | Difere só no search_path | F1, caminho e ACL | CORPO COMPATÍVEL, CONFIGURAÇÃO POSTERIOR |
| `public.iniciar_nova_sessao_mesa(uuid)` | jsonb | Difere só no search_path | F1, caminho e ACL | CORPO COMPATÍVEL, CONFIGURAÇÃO POSTERIOR |
| `public.is_mestre_da_mesa(uuid)` | boolean | Idêntico | F1, ACL | CORPO COMPATÍVEL, CONFIGURAÇÃO POSTERIOR |
| `public.rls_auto_enable()` | event_trigger | Idêntico | F1, ACL | CORPO COMPATÍVEL, CONFIGURAÇÃO POSTERIOR |
| `ensure_rls` | evento DDL | Tags, evento, dono, habilitação e função conferem | Nenhuma identificada | CORRESPONDÊNCIA HISTÓRICA CONFIRMADA |

Considerando somente corpo e definição, os três DDLs idênticos já têm **CORRESPONDÊNCIA HISTÓRICA CONFIRMADA**. Considerando o objeto completo, inclusive EXECUTE, as cinco funções atuais apresentam configuração posterior documentada. Não houve divergência inexplicada ou objeto indisponível. As cinco definições pré-F1 recuperadas por comparação de texto têm **CORRESPONDÊNCIA HISTÓRICA CONFIRMADA**. Isso não atesta o comportamento em execução.

## Configurações e privilégios

Dono postgres, funções escalares SECURITY DEFINER, EXECUTE explícito concedido por postgres sem opção de repasse nos três estágios. `P` representa postgres e service_role. `C` representa P mais authenticated. `A` representa C mais anon e PUBLIC. O valor `""` significa caminho vazio explícito. Ausência de configuração é distinta de caminho vazio.

| Função | search_path antes | search_path após F1 e F2 | Antes | Após F1 | Após F2 e Q1 |
|---|---|---|---|---|---|
| `entrar_mesa_por_codigo(text)` | `""` | `""` | A | A | P |
| `handle_new_user()` | Sem configuração | `pg_catalog, public, pg_temp` | A | P | P |
| `iniciar_nova_sessao_mesa(uuid)` | `public, pg_temp` | `pg_catalog, public, pg_temp` | A | C | C |
| `is_mestre_da_mesa(uuid)` | `""` | `""` | A | C | C |
| `rls_auto_enable()` | `pg_catalog` | `pg_catalog` | A | P | P |
| Total no recorte | | | 25 | 15 | 12 |

A diferença para o total histórico de 28 → 18 → 15 corresponde às três concessões da sexta assinatura de controle. Ela foi identificada apenas nas evidências locais. Nenhum metadado dessa sexta função foi solicitado a Produção.

## SHA-256 em UTF-8

Corpo significa `prosrc`. Definição significa `pg_get_functiondef` com search_path da sessão em pg_catalog, preservando todos os caracteres e a quebra final. O valor pré-F1 recuperado foi calculado separadamente e comparado ao esperado. Os tamanhos e hashes dos três estágios constam na [proveniência](11-proveniencia.json).

### `public.entrar_mesa_por_codigo(text)`

| Conteúdo | SHA-256 |
|---|---|
| Corpo histórico e Q2 | `e30c4c8e21a519fce317d32feca9000f7d769676e2b3d746d800f4d5b42d1c4e` |
| DDL esperado antes de F1 | `5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d` |
| DDL capturado após F2 | `5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d` |
| DDL anterior recuperado | `5969eb32b95f1cb286edd76cd55ca97cff096aae3c46140449bcb8a98762f33d` |

### `public.handle_new_user()`

| Conteúdo | SHA-256 |
|---|---|
| Corpo histórico e Q2 | `39f3c3daf8ccc18c3485d045749c03f6ec1ab209f9d2775de38659dca8cd967b` |
| DDL esperado antes de F1 | `8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b` |
| DDL capturado após F2 | `7c5f1d8a17f1b37e4dc332c5ae1850e5fbb7e30283acca8b429fa5608e93e3dc` |
| DDL anterior recuperado | `8eb3e9eed5d0872b6a22b814458f2ffd82c95c10a042edd4af6694553100174b` |

### `public.iniciar_nova_sessao_mesa(uuid)`

| Conteúdo | SHA-256 |
|---|---|
| Corpo histórico e Q2 | `29b85b4a6ca848388421e1149aa254a412a81e42b618d161fac9835a5522ffe3` |
| DDL esperado antes de F1 | `434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf` |
| DDL capturado após F2 | `ae0e8b180bb2330d7769e6daea1f5c78b40d149a84efc62037fd5e10afb705de` |
| DDL anterior recuperado | `434ad372090f44a397edb00b256eeb3568b6dc71b5673a5307990d650e4c67bf` |

### `public.is_mestre_da_mesa(uuid)`

| Conteúdo | SHA-256 |
|---|---|
| Corpo histórico e Q2 | `4037bf677092d2ab65cdd5d30538ade85acfb2303cdab23bdffeff87c3d5dc86` |
| DDL esperado antes de F1 | `5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f` |
| DDL capturado após F2 | `5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f` |
| DDL anterior recuperado | `5d001315668686ca98045220a07e86123d18c3470f077a33350a206ac55bd86f` |

### `public.rls_auto_enable()`

| Conteúdo | SHA-256 |
|---|---|
| Corpo histórico e Q2 | `325ae266d9b166715ef5230ceaf7ff9d523e483cf5610dfb9779ab3f183f4af9` |
| DDL esperado antes de F1 | `b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4` |
| DDL capturado após F2 | `b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4` |
| DDL anterior recuperado | `b21d88816c445d14cef5032c3cd4abaebc1db2001fcb3435022ab6b496182ca4` |
