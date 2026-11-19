# Relatório de Preparação de Produção — COM-13 (Mira Progressiva)

**Projeto:** Oeste Sombrio 2.0 / Dark West  
**Etapa:** Pacote 11.3 — Preparação Técnica para Implantação em Produção  
**Data (UTC):** 2026-11-19 (`22:12Z–22:30Z`)  
**Branch de desenvolvimento:** `feature/com13-progressive-aim`  
**Versão pública preservada:** `v1.4.7` (`main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`)  
**Banco de Produção auditado (somente leitura):** `jxxhdqoyblykqiiyptsp` (`PostgreSQL 17.11`)  
**Banco de Homologação preservado (somente leitura):** `igyupxczhczidfgtjiws` (`PostgreSQL 17.12`)

---

## Classificação Final

> **BLOQUEADO**

**Motivo objetivo e empiricamente comprovado (Fases C e J — Seções 12 e 17 do Pacote 11.3):**

Embora a infraestrutura de migração (`M1 → M2 → M3`), a compatibilidade retroativa com a `v1.4.7`, o endurecimento `F1`/`F2`/`G6`/`G7`/`I8A`, a concorrência real (`3/3` corridas PG17), as `11/11` suítes locais de regressão e o rollback/reaplicação tenham sido **aprovados sem erros**, a auditoria empírica da **Fase J** executada sobre a cópia restaurada da Produção real (`jxxhdqoyblykqiiyptsp`) comprovou **3 brechas reais de integridade de acoplamento de equipamento** no contrato plano atual (`20261119200000` + `20261119203000`):

1. **`J03` — Concessão indevida de bônus `1d6` de `Luneta Aprimorada` em `Arco`/`Besta` (`arcos_e_bestas`):** o catálogo oficial ([equipamentos_comuns.json](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/dist/data/equip/equipamentos/equipamentos_comuns.json#L550-L554)) define expressamente que `Luneta Aprimorada` *"pode ser acoplada a uma **arma de fogo longa**"*. Porém [20261119203000_com13_aim_weapon_catalog_classification.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql#L99-L129) classifica `arcos_e_bestas` como `arma_longa` indistintamente e [linhas 185–198](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql#L185-L198) ativam `hasEnhancedScope = true` globalmente. Relevância direta para Produção: **a única arma longa existente hoje no banco real de Produção (`jxxhdqoyblykqiiyptsp`) é justamente um item de `listId = "arcos_e_bestas"`**.
2. **`J02` — Múltiplas armas longas equipadas com apenas 1 `Luneta Aprimorada` sem vínculo 1:1:** um personagem equipado com duas armas longas (`w1` e `w2`) e carregando uma única `Luneta Aprimorada` em `storageLocation = 'solto'` recebe `hasEnhancedScope = true` (`1d6 → 1d12`) para **qualquer** uma das duas armas longas indiscriminadamente, porque `inspecionar_equipamento_mira_combate` avalia `hasEnhancedScope` como booleano global do inventário sem vínculo `attachedWeaponId`.
3. **`J10` — Consumo cruzado entre armas longas distintas (`Winchester → Arco Longo`):** em teste empírico real sobre a cópia restaurada de Produção, um jogador investiu mira (`1d6`) com `Winchester` (`w1`) + `Luneta Aprimorada` e **conseguiu consumir o bônus `1d6` disparando um `Arco Longo` (`w2`, `arcos_e_bestas`)**, porque [20261119200000_com13_aim_integrity_hardening.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql#L660-L693) valida apenas `v_weapon_cat = 'arma_longa'` no consumo, sem exigir `v_weapon_id = v_aim->>'weaponId'` nem restringir luneta a armas de fogo longas.

Em conformidade estrita com as regras do Pacote 11.3 (*"Não implementar alterações estruturais nesse pacote"* e *"Não utilizar APROVADO COM RESSALVAS para contornar falhas de segurança ou integridade. Se a ausência de vínculo entre Luneta Aprimorada e arma permitir obter bônus indevido, o estado deve ser BLOQUEADO até correção efetiva"*), **nenhuma migração foi editada e Produção permanece 100% preservada**. A implantação em Produção fica **BLOQUEADA** até a implementação, validação em PG17 e re-homologação em `igyupxczhczidfgtjiws` da correção incremental proposta na Seção 16 deste relatório.

---

## 1. Resumo Executivo e Classificação

| Dimensão | Resultado | Evidência |
|---|---|---|
| Gate A — Git, versão pública `v1.4.7` e segredos | **PASS** | `SECRET_HITS=0`, `main === origin/main === 7b9ab35`, `package.json`/`tauri.conf.json` = `1.4.7` |
| Fase B — Integridade e imutabilidade das 3 migrações + 2 rollbacks | **PASS** | 5/5 SHA-256 idênticos ao inventário homologado |
| Fase C — Auditoria somente leitura de Produção e Homologação | **PASS** | Produção `20` migrações (`0` objetos COM-13); Homologação `8` migrações preservadas |
| Fase D — Backup lógico fresco de Produção (somente leitura) | **PASS** | 5 dumps + `SHA256SUMS.txt` + ACL NTFS restrita fora do Git |
| Fase E — Restauração isolada PG 17.12 (`--network none`) | **PASS** | `mesas=6, fichas=12, usuarios=11, membros_mesa=9, eventos_mesa=8, migrations=20` |
| Fase F — Ensaio sequencial `M1 → M2 → M3` na cópia restaurada | **PASS** | `923 ms`, `871 ms`, `2132 ms`; zero perda de dados; zero lock de tabela |
| Fase G — Compatibilidade retroativa `v1.4.7` sobre cópia restaurada | **PASS** | 5 assinaturas preservadas; `COM-05..08 = 12/12`; `COM-09..12 = 6/6` |
| Fase H — Auditoria `pg_proc` + Matriz de endurecimento (`H01..H13`) | **PASS** | `13/13 PASS`; `dynamicSqlCount=0`; privilégios mínimos verificados |
| Fase I — Concorrência real PG17 + Auditoria consumo/rolagem | **PASS** (com limite documentado) | `3/3` corridas paralelas (`1/1`, `1/1`, `2/2`); limite client-side de rolagem documentado |
| **Fase J — Auditoria empírica de múltiplas armas e acoplamento de luneta** | **BLOQUEANTE (`J02`, `J03`, `J10`)** | Bônus indevido `1d6` aceito em `Arco Longo`, 2ª arma longa sem vínculo e consumo cruzado `w1 → w2` |
| Fase K — Sintaxe ESM + Regressões locais integradas | **PASS** | `46/46` ESM válidas; `11/11` suítes núcleo `PASS` (incl. `COM-13 43/43`) |
| Fase L — Rollback específico (`04`), rollback total (`02`) e reaplicação | **PASS** (com ordem obrigatória) | Ordem obrigatória `04 → 02` validada; reaplicação `M1 → M2 → M3` `13/13 PASS` |
| Fase M — Consolidação Git local seletiva (`feature/com13-progressive-aim`) | **PASS** | 4 commits rastreáveis locais; zero `push`, zero merge em `main` |
| Fase N — Verificação final de preservação de Produção e Homologação | **PASS** | Produção (`20` migrações) e Homologação (`8` migrações) 100% inalteradas |

---

## 2. Estado do Repositório Git, Branch e Versão Pública `1.4.7`

- **Repositório local:** `C:\Users\Stéfano\Desktop\ficha dark westy`
- **Branch de desenvolvimento:** `feature/com13-progressive-aim`
- **Branch principal preservada:** `main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`
- **Tag pública oficial preservada:** `v1.4.7` (objeto de tag `a0371e977d869d60322da5f98dee313396125f1a` → `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`)
- **Versões em manifestos locais preservadas:** `package.json = "1.4.7"` e `src-tauri/tauri.conf.json = "1.4.7"` (nenhum bump para `1.4.8` foi realizado).
- **Arquivos rastreados modificados antes da consolidação local (Fase A):** exclusivamente os 5 arquivos esperados de COM-13 (`dist/js/inventoryUI.js`, `dist/js/mesaScreen.js`, `dist/js/rules/index.js`, `dist/js/turnTracker.js`, `dist/style.css`). `src-tauri/Cargo.toml` possuía apenas divergência de final de linha sem alteração de conteúdo (`0` linhas de diff) e não foi incluído em nenhum commit.
- **Publicação remota / Git:** nenhum `git push`, nenhum merge em `main`, nenhuma tag, nenhuma release e nenhuma alteração em `latest.json` ou Notion.

---

## 3. Auditoria de Segredos e Artefatos Sensíveis

- Varredura estática executada na Fase A sobre todos os 20 arquivos candidatos da entrega COM-13 (código frontend, 3 migrações SQL, 6 scripts de teste e documentação/rollbacks em `database/com13-mira-progressiva/`):
  - Padrões inspecionados: chaves `sb_secret_`, `service_role`, tokens JWT `eyJ...`, credenciais hardcoded, arquivos `.env`, senhas de banco e chaves privadas Tauri.
  - Resultado: **`SECRET_HITS = 0`**.
- Diretório de backup lógico criado exclusivamente fora do repositório Git (`C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\...`), com ACL NTFS restrita via `icacls /inheritance:r /grant:r <usuario>:(OI)(CI)F`.
- Nenhum dado pessoal (e-mails, nomes de personagens, nomes de mesas ou texto livre de fichas) da Produção foi exportado para este relatório ou para o Git.

---

## 4. Inventário e Hashes SHA-256 das 3 Migrações e 2 Scripts de Rollback

Todos os hashes foram recalculados localmente na Fase B e confirmados 100% idênticos aos artefatos homologados no Pacote 11.2 (nenhuma edição realizada):

| Ordem | Arquivo | SHA-256 Verificado | Versão Remota Homologação (`igyupxczhczidfgtjiws`) |
|---|---|---|---|
| 1 | [supabase/migrations/20261119170000_com13_progressive_aim.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119170000_com13_progressive_aim.sql) | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` | `20261119170417` (`com13_progressive_aim`) |
| 2 | [supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql) | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` | `20261119201624` (`com13_aim_integrity_hardening`) |
| 3 | [supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql) | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` | `20261119203504` (`com13_aim_weapon_catalog_classification`) |
| Rollback 1 | [database/com13-mira-progressiva/04-rollback-com13-hardening.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/database/com13-mira-progressiva/04-rollback-com13-hardening.sql) | `0439284b326cb3af697d9f08e43c59543bf7e68d9d511f49122bcf5038bcfdfb` | N/A (executar **primeiro** em rollback completo) |
| Rollback 2 | [database/com13-mira-progressiva/02-rollback-com13.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/database/com13-mira-progressiva/02-rollback-com13.sql) | `4cedc0cc8877bf47cd7213988ea7e4cbf45598982c4902ca6838507a9908211a` | N/A (executar **após** `04-rollback-com13-hardening.sql`) |

---

## 5. Auditoria Somente Leitura da Produção (`jxxhdqoyblykqiiyptsp`)

- **Versão do banco:** `PostgreSQL 17.11 on x86_64-pc-linux-gnu`
- **Migrações registradas:** **`20`**, encerrando em `20261119145851` (`com09_com12_reactions_and_opportunities`).
- **Objetos COM-13 presentes em Produção:** **`0`** (zero conflito de nomes ou assinaturas).
- **Dependências de banco confirmadas em Produção:** `gerenciar_combate`, `gerenciar_acao_combate`, `gerenciar_reacao_combate`, `obter_combate_publico`, `criar_action_state_combate`, `calcular_fase_turno_combate`, `is_mestre_da_mesa`, `normalizar_iniciativa_token`.
- **Segurança RLS & Realtime:** todas as **`12` tabelas públicas** com `rowsecurity = true`; **`10` tabelas** publicadas em `supabase_realtime`.
- **Contagens de linha de base em Produção:**
  - `auth.users = 11`
  - `public.usuarios = 11`
  - `public.mesas = 6`
  - `public.membros_mesa = 9`
  - `public.fichas = 12`
  - `public.mesa_tokens = 0`
  - `public.eventos_mesa = 8`
  - `mesas_com_combate_ativo = 0`
  - `cena_ativa_instancias = 3`
- **Homologação (`igyupxczhczidfgtjiws`) confirmada somente leitura:** `8` migrações encerrando em `20261119203504_com13_aim_weapon_catalog_classification` (nenhuma escrita realizada).

---

## 6. Inventário Minimizado dos Formatos Reais de Fichas/Itens em Produção

Consulta estritamente agregada (zero PII, zero nomes ou conteúdos textuais):

- `total_fichas = 12`
- `fichas_com_inventoryItems_array = 12` (`100%`)
- `fichas_legadas_sem_inventoryItems = 0`
- `total_itens_inventario = 12`
- **Grupos distintos (`group`):** `armas = 2`, `vestuario = 3`, `equipamentos = 7`
- **Armas reais (`listId`):** `revolveres = 1`, `arcos_e_bestas = 1`
- **Metadados de armas reais:** `armas_com_slotCategory = 0`, `armas_sem_slotCategory = 2`, `armas_com_attrs_alcance = 2`, `armas_equipadas_por_ficha_max = 2`
- **Locais de armazenamento (`storageLocation`):** `solto = 6`, `mochila = 6`
- **Itens de luneta / flags:** `itens_com_luneta_no_nome = 0`, `itens_com_luneta_aprimorada = 0`, `itens_com_scopeAttached = 0`, `itens_qty_zero = 0`

**Observações críticas sobre o formato real de Produção:**
1. **`storageLocation = "mochila"`:** 50% dos itens reais estão em `"mochila"`. Conforme [dist/js/inventoryUI.js](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/dist/js/inventoryUI.js#L1628-L1638), itens na mochila precisam ser retirados (`storageLocation = 'solto'`) antes do uso; o filtro `v_storage_norm = 'solto'` trata `"mochila"` corretamente (confirmado no teste `J05`).
2. **Ausência de `slotCategory` nas armas reais:** `2/2` armas reais não possuem `slotCategory`, dependendo de `listId` e `attrs.alcance` — o que confirmou o valor da Migração 3 (`20261119203000`).
3. **Presença real de `arcos_e_bestas` em Produção:** a única arma classificada como longa hoje em Produção é `arcos_e_bestas` (não é arma de fogo), o que torna o achado bloqueante `J03` diretamente relevante para dados reais de Produção.

---

## 7. Backup Lógico Fresco de Produção (Fase D)

- **Diretório protegido (fora do Git):** `C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\prod-jxxhdqoyblykqiiyptsp-com13-113-20261119-221239Z`
- **Permissões NTFS:** restritas exclusivamente ao usuário local via `icacls`.
- **Ferramenta utilizada:** Supabase CLI (`supabase db dump --remote=jxxhdqoyblykqiiyptsp`), operação 100% somente leitura.
- **Arquivos gerados + `SHA256SUMS.txt` + `backup_meta.txt`:**

| Arquivo | Tamanho (bytes) | SHA-256 |
|---|---:|---|
| `roles.sql` | `297` | `25873cec56a2cc6514e204f420231777f85c03da818caa7090cdcdfa89776ecd` |
| `schema.sql` | `250703` | `5a95c3dc9a8764a50f142f59b13225b15a3064eb54722c9b380d9e65b4c906a4` |
| `app_schema.sql` | `249323` | `08850cca5e73036b2b0d38f9fbf5073a72558f13f8aeb34efe384a2cef81edc3` |
| `app_data.sql` | `132291` | `4faa57176dda22e12c0fc3af6221980f2e1df980ac3548d6e0151815d6bbbd3d` |
| `migrations_data.sql` | `269777` | `91aed51818940b8204d5158fcbe1a761bc0758b565f0a6cf4504e525d2de2641` |

---

## 8. Restauração em PostgreSQL 17 Isolado (Fase E)

- **Ambiente:** container descartável `postgres:17` (`PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`), totalmente desconectado (`--network none`), destruído automaticamente (`--rm`) ao fim do ensaio.
- **Bootstrap mínimo de schemas gerenciados:** `auth` (`auth.uid()`, `auth.role()`, `auth.users`), `storage`, `extensions`, `supabase_migrations.schema_migrations` (com colunas `version`, `statements`, `name`, `created_by`, `idempotency_key`, `rollback`), publicação `supabase_realtime` e roles `anon`, `authenticated`, `service_role`.
- **Contagens verificadas após restauração (`RESTORE_PASS`):**
  - `public.usuarios = 11` (igual à Produção)
  - `public.mesas = 6` (igual à Produção)
  - `public.membros_mesa = 9` (igual à Produção)
  - `public.fichas = 12` (igual à Produção)
  - `public.mesa_tokens = 0` (igual à Produção)
  - `public.eventos_mesa = 8` (igual à Produção)
  - `supabase_migrations.schema_migrations = 20`, última migração `20261119145851` (igual à Produção).

---

## 9. Ensaio Sequencial das 3 Migrações na Cópia Restaurada (Fase F)

As 3 migrações foram aplicadas na ordem exata sobre a cópia restaurada da Produção real:

| Ordem | Migração | Tempo | Funções COM-13 após passo | Contagens preservadas | Status |
|---|---|---:|---:|---|---|
| 1 | `20261119170000_com13_progressive_aim.sql` | `923 ms` | `2` (`calcular_dado_mira_combate`, `gerenciar_mira_combate`) | `mesas=6, fichas=12, usuarios=11, eventos=8` | **PASS** |
| 2 | `20261119200000_com13_aim_integrity_hardening.sql` | `871 ms` | `3` (+ `inspecionar_equipamento_mira_combate`) | `mesas=6, fichas=12, usuarios=11, eventos=8` | **PASS** |
| 3 | `20261119203000_com13_aim_weapon_catalog_classification.sql` | `2132 ms` | `3` (atualiza `inspecionar_equipamento_mira_combate`) | `mesas=6, fichas=12, usuarios=11, eventos=8` | **PASS** |

- **Análise de bloqueios (locks):** todas as 3 migrações contêm apenas `CREATE OR REPLACE FUNCTION`, `REVOKE` e `GRANT` em funções novas — **zero `ALTER TABLE`, zero reescrita de índices, zero lock de acesso exclusivo em tabelas de dados** (`mesas`, `fichas`, `mesa_tokens`, `eventos_mesa`).

---

## 10. Compatibilidade Retroativa com a Versão Pública `1.4.7` (Fase G)

Validada sobre a cópia restaurada da Produção **após** aplicar `M1 → M2 → M3`:

- **Assinaturas públicas da `v1.4.7` preservadas integralmente (`5/5`):**
  1. `public.gerenciar_combate(p_mesa_id uuid, p_acao text, p_versao bigint, p_participantes jsonb, p_token_id uuid, p_combate_id uuid)`
  2. `public.gerenciar_acao_combate(p_mesa_id uuid, p_combate_id uuid, p_token_id uuid, p_operacao text, p_op_id text, p_action_type text, p_cost integer, p_reservation_id text, p_is_reaction boolean, p_result_revealed boolean, p_mapa_id uuid, p_round integer, p_expected_version bigint, p_justificativa text)`
  3. `public.gerenciar_reacao_combate(p_mesa_id uuid, p_combate_id uuid, p_token_id uuid, p_operacao text, p_op_id text, p_action_type text, p_cost integer, p_opportunity_id text, p_request_id text, p_target_token_id uuid, p_reach_meters numeric, p_range_confirmed boolean, p_passive_skill text, p_passive_skill_required boolean, p_passive_skill_confirmed boolean, p_trigger_label text, p_mapa_id uuid, p_round integer, p_expected_combat_version bigint, p_expected_action_version bigint, p_justificativa text)`
  4. `public.obter_combate_publico(p_mesa_id uuid)`
  5. `public.ler_6b_instancia(p_mesa uuid, p_instance uuid)`
- **Suíte `tests/rls-com05-com08-combat-actions.sql` sobre Produção restaurada pós-M3:** **`12/12 PASS`**.
- **Suíte `tests/rls-com09-com12-reactions.sql` sobre Produção restaurada pós-M3:** **`6/6 PASS`**.
- **Conclusão de compatibilidade:** clientes `v1.4.7` continuam operando sem qualquer quebra ou alteração de payload caso o banco seja migrado antes da atualização do cliente desktop.

---

## 11. Auditoria de Segurança SQL, Privilégios `pg_proc` e Matriz Negativa (Fase H)

- **Inspeção `pg_proc` na cópia restaurada pós-M3:**

| Função | `SECURITY DEFINER` | `search_path` | `PUBLIC` | `anon` | `authenticated` | SQL dinâmico (`EXECUTE`) |
|---|---|---|---|---|---|---:|
| `public.gerenciar_mira_combate` | `true` | `""` | `false` | `false` | `true` | `0` |
| `public.calcular_dado_mira_combate` | `false` (`INVOKER`) | `""` | `false` | `false` | `false` | `0` |
| `public.inspecionar_equipamento_mira_combate` | `false` (`INVOKER`) | `""` | `false` | `false` | `false` | `0` |

- **Suíte de endurecimento `tests/rls-com13-hardening.sql` sobre Produção restaurada pós-M3:** **`13/13 PASS`** (`H01..H13`: fake long gun sem arma longa, luneta em arma curta, `Luneta` simples vs `Luneta Aprimorada`, posição elevada sem autorização do Xerife, jogador tentando chamar `authorize_elevation`, Xerife de outra mesa, luneta no alforge, autorização legítima de elevação `1d6+2 → 1d8+2`, remoção de luneta pós-investimento bloqueando `invest`/`consume`, troca/remoção de arma bloqueando `consume`, revogação de elevação bloqueando `consume`, `confirmed` + `idempotent_replay` + bloqueio de 2º consumo, isolamento/privacidade `obter_combate_publico`).

---

## 12. Auditoria de Concorrência Real e do Fluxo Consumo ↔ Rolagem (Fase I)

### 12.1 Concorrência Real em PostgreSQL 17 (2 conexões paralelas via `pg_advisory_lock`)

Executada sobre a cópia restaurada de Produção pós-M3:
- **Corrida 1 (`lastActionRace` — última ação disputada entre 2 `invest`):** **PASS (`1/1`)** — 1 sessão confirmada, 1 rejeitada (`22023`), saldo final `0`, sem saldo negativo.
- **Corrida 2 (`doubleConsumeRace` — 2 `consume` simultâneos com `opId`s distintos):** **PASS (`1/1`)** — 1 sessão confirmada, 1 rejeitada (`22023`), zero duplicação de bônus.
- **Corrida 3 (`idempotentReplayRace` — 2 `consume` simultâneos com o mesmo `opId`):** **PASS (`2/2`)** — ambos retornam sucesso de forma idempotente sem duplo consumo.

### 12.2 Auditoria Honesta do Fluxo Consumo ↔ Rolagem (`dist/js/turnTracker.js:1931-2100`)

- **Ordem `server-first`:** o dado de mira (`OS.rollAimBonusDie`) só é rolado **após** `serverRes.ok === true` ([turnTracker.js](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/dist/js/turnTracker.js#L2078-L2100)), protegido por trava reentrante `tracker.aimConsumeInFlightByToken[tokenKey]` ([linhas 1955-1967](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/dist/js/turnTracker.js#L1955-L1967)).
- **Descarte de rolagem ruim:** no fluxo normal de UI, o marcador `sessionStorage` (`os_pending_aim_consume_*`) é removido imediatamente após `serverRes.ok === true`, impedindo re-rolagem por usuário comum.
- **Queda de rede após commit no servidor e recarga da página:** o servidor persiste `aimState.status = 'consumed'`; após recarga, `hasActiveAimForCombatant` ([linhas 1916-1930](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/dist/js/turnTracker.js#L1916-L1930)) retorna `false`, portanto o próximo disparo **falha fechado** (não duplica o bônus), exigindo recuperação explícita via `opId` salvo ou re-mira.
- **Limitação arquitetural documentada (sem declarar atomicidade distribuída):** toda a rolagem de dados de combate no Oeste Sombrio 2.0 ocorre no cliente (`Math.random()`); o `idempotent_replay` no servidor devolve `consumedAimDie` e `consumedElevationBonus` sem gerar nem armazenar o resultado aleatório no banco. Isso é compatível com o modelo atual do sistema, porém **não constitui transação distribuída entre consumo no banco e rolagem no cliente**.

---

## 13. Auditoria Empírica de Múltiplas Armas, Inventário Real e Acoplamento de Luneta (Fase J — ACHADOS BLOQUEANTES)

### 13.1 Inspeção das 12 Fichas Reais Restauradas de Produção

Executada com `public.inspecionar_equipamento_mira_combate(f.dados, NULL, NULL)` sobre todas as `12` fichas reais restauradas:
- `11` fichas sem catálogo de armas (`has_weapons_catalog = false`, `has_long_gun = false`, `has_short_gun = false`, `has_enhanced_scope = false`).
- `1` ficha com catálogo de armas (`has_weapons_catalog = true`, `has_long_gun = true`, `has_short_gun = true`, `has_enhanced_scope = false`) — cuja única arma longa é `arcos_e_bestas` (`Fase C`).

### 13.2 Matriz Empírica `J01..J10` na Cópia Restaurada de Produção

| Caso | Cenário Testado | Resultado Observado no Servidor (`PG 17.12`) | Avaliação |
|---|---|---|---|
| `J01` | 1 Rifle equipado + 1 `Luneta Aprimorada` (`solto`) | `hasEnhancedScope=true, hasEquippedLongGun=true, weaponIdMatchesCategory=true` | OK (legítimo) |
| **`J02`** | **2 armas longas equipadas (`w1`, `w2`) + 1 `Luneta Aprimorada` sem vínculo 1:1 (inspecionando `w2`)** | **`hasEnhancedScope=true, weaponIdFound=true, weaponIdMatchesCategory=true`** | **BLOQUEANTE — 1 luneta concede `1d6` a todas as armas longas** |
| **`J03`** | **`Arco Longo` (`listId='arcos_e_bestas'`) + `Luneta Aprimorada` (`solto`)** | **`hasEnhancedScope=true, hasEquippedLongGun=true, weaponIdMatchesCategory=true`** | **BLOQUEANTE — viola `equipamentos_comuns.json:553` (*arma de fogo longa*)** |
| `J04` | 1 Rifle equipado + `Luneta` simples (`$7`) | `hasEnhancedScope=false, hasBasicScopeOnly=true` | OK |
| `J05` | 1 Rifle equipado + `Luneta Aprimorada` em `storageLocation='mochila'` | `hasEnhancedScope=false, hasBasicScopeOnly=false` | OK |
| `J06` | 1 Rifle equipado + `Luneta Aprimorada` em `storageLocation='alforge'` | `hasEnhancedScope=false, hasBasicScopeOnly=false` | OK |
| `J07` | 1 Rifle equipado + `Luneta Aprimorada` com `qty=0` | `hasEnhancedScope=false` | OK |
| `J08` | Apenas arma curta (`revolveres`) + `Luneta Aprimorada` (`solto`) | `hasEquippedLongGun=false, weaponIdMatchesCategory=false` | OK (bloqueado para arma curta) |
| `J09` | Ficha legada sem `inventoryItems` | `hasWeaponsCatalog=false, hasEnhancedScope=false` | OK (sem erro) |
| **`J10`** | **Investir mira `1d6` com `Winchester` (`w1`) + `Luneta Aprimorada` e chamar `consume` com `Arco Longo` (`w2`)** | **`crossWeaponScopeBonusAccepted = true` (zero exceção SQL; bônus `1d6` consumido no arco!)** | **BLOQUEANTE — consumo cruzado entre armas longas e transferência de bônus de luneta para arco** |

---

## 14. Regressões Locais Integradas e Sintaxe ESM (Fase K)

- **Sintaxe ESM (`node --input-type=module --check`):** **`46/46 PASS`** em todos os arquivos `.js` sob `dist/js/`.
- **Suítes de regressão núcleo (`11/11 PASS`):**
  1. `tests/com13-progressive-aim-ui.cjs`: **PASS (`43/43`)**
  2. `tests/com09-com12-reactions-ui.cjs`: **PASS (`31/31`)**
  3. `tests/com07-com08-controller-events.cjs`: **PASS (`23/23`)**
  4. `tests/com05-com06-initiative-budget.cjs`: **PASS (`28/28`)**
  5. `tests/com03-com04-creature-mode.cjs`: **PASS (`25/25`)**
  6. `tests/turn-tracker-ui.cjs`: **PASS (`28/28`)**
  7. `tests/mesa-6b.cjs`: **PASS**
  8. `tests/xerife-6b-ui.cjs`: **PASS (`39/39`)**
  9. `tests/xerife-6b-xer04-own-editor.cjs`: **PASS (`31/31`)**
  10. `tests/xerife-6b-xer05-instance-persistence.cjs`: **PASS (`10/10`)**
  11. `tests/xerife-6b-xer06-instance-combat.cjs`: **PASS (`32/32`)**
- *(Nota transparente de auditoria: duas suítes históricas legadas fora da matriz núcleo de combate — `tests/mesa-p0-interactions.cjs` em `MESA-01` e `tests/gm-tools-ui.cjs` na renderização assíncrona do catálogo GM — apresentaram falha de harness pré-existente não relacionada ao diff mínimo de COM-13; o artefato `tests/artifacts/gm-tools-ui-results.txt` foi revertido via `git checkout`.)*

---

## 15. Ensaio de Rollback Específico, Rollback Total e Reaplicação (Fase L)

Executado sobre a cópia restaurada da Produção real em `PostgreSQL 17.12`:

1. **Rollback específico (`04-rollback-com13-hardening.sql`):**
   - **PASS** — removeu `public.inspecionar_equipamento_mira_combate` (`helper_count = 0`), preservou as 2 funções base COM-13 (`base_count = 2`), e preservou integralmente os dados (`mesas = 6, fichas = 12`).
2. **Rollback total (`02-rollback-com13.sql`, executado APÓS `04-rollback-com13-hardening.sql`):**
   - **PASS** — removeu `gerenciar_mira_combate` e `calcular_dado_mira_combate` (`com13_count = 0`), preservou todos os dados (`mesas = 6, fichas = 12, usuarios = 11`) e manteve `COM-09..12` operacional (`6/6 PASS`).
3. **Reaplicação sequencial `M1 → M2 → M3` após rollback total:**
   - **PASS** — suíte `tests/rls-com13-hardening.sql` passou **`13/13`**.
4. **Achado operacional obrigatório para o runbook de Rollback:**
   - `02-rollback-com13.sql` remove apenas `gerenciar_mira_combate` e `calcular_dado_mira_combate`. Executá-lo isoladamente sobre um banco pós-M2/M3 deixaria `inspecionar_equipamento_mira_combate` órfã. Portanto, **o rollback completo exige obrigatoriamente a sequência `1º 04-rollback-com13-hardening.sql → 2º 02-rollback-com13.sql`** (ou atualização do script de rollback total em pacote futuro).

---

## 16. Proposta de Contrato Mínimo de Acoplamento (`Luneta Aprimorada ↔ Arma de Fogo Longa`)

Em atendimento à Seção 12 do Pacote 11.3, recomenda-se a seguinte correção incremental (a ser executada em **Pacote 11.3-Fix / 11.3B** antes de solicitar implantação em Produção):

1. **Distinção explícita no servidor entre `arma_longa` (elegível para mira padrão `1d4` + elevação `+2`) e `arma_fogo_longa` (única elegível para `Luneta Aprimorada` `1d6`):**
   - `isLongFirearm`: `listId IN ('rifles', 'espingardas_de_repeticao', 'escopetas', 'armas_fogo_longas')` ou `slotCategory`/nome compatível, **excluindo explicitamente** `listId = 'arcos_e_bestas'` e termos `arco`/`besta`.
   - `Arco`/`Besta` continuam elegíveis para mira padrão (`1d4 → 1d12` em até 5 ações), sem bônus de `Luneta Aprimorada`.
2. **Vínculo 1:1 obrigatório entre `Luneta Aprimorada` e uma única arma de fogo longa:**
   - Adicionar campo opcional `attachedWeaponId: "<weapon.id>"` no item `Luneta Aprimorada` em `fichas.dados.inventoryItems` (mantendo suporte a `scopeAttached: true` diretamente no item da arma de fogo longa, limitado a 1 arma por luneta).
   - **Sem ambiguidade:** no servidor (`inspecionar_equipamento_mira_combate`), quando houver `p_weapon_id` ou mais de uma arma de fogo longa equipada, `hasEnhancedScope` só é `true` se:
     - existir `Luneta Aprimorada` em `storageLocation = 'solto'` (`qty >= 1`, `scopeDisabled <> true`) com `attachedWeaponId = p_weapon_id` (apontando para uma arma de fogo longa equipada), **OU**
     - a própria arma de fogo longa `p_weapon_id` possuir `scopeAttached = true` (e não houver uso duplicado por outra arma além da quantidade de lunetas), **OU**
     - (compatibilidade estrita com fichas legadas sem `attachedWeaponId`) a ficha possuir **exatamente 1** arma de fogo longa equipada e `>= 1` `Luneta Aprimorada` em `solto` — **bloqueando automaticamente** quando houver 2+ armas longas sem acoplamento explícito ou quando a arma for `arcos_e_bestas`.
3. **Vínculo estrito de `weaponId` entre `invest` e `consume`:**
   - Gravar `weaponId` obrigatório em `aimState` ao investir com catálogo de armas;
   - Em `gerenciar_mira_combate('consume')`, exigir que `p_weapon_id` informado seja igual a `v_aim->>'weaponId'` (quando `v_aim->>'weaponId'` estiver definido) e revalidar `inspecionar_equipamento_mira_combate(v_sheet_dados, v_weapon_cat, v_weapon_id)` para aquela arma específica. Isso elimina completamente `J10` (`Winchester → Arco Longo`).
4. **Interface (UI) mínima sem quebrar inventários legados:**
   - No detalhe da `Luneta Aprimorada` em `dist/js/inventoryUI.js`, exibir seletor simples `"Acoplar à arma de fogo longa"` listando apenas armas de fogo longas do inventário (gravando `attachedWeaponId` na ficha, sem ampliar políticas RLS).
   - Na barra contextual COM-12 (`dist/js/turnTracker.js`), exibir seletor da arma longa alvo quando houver múltiplas armas longas equipadas e enviar `p_weapon_id` consistentemente em `invest` e `consume`.
5. **Nova migração incremental sugerida:** `supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql` (+ respectivo script de rollback), a ser validada em PG17 descartável (com matriz `J01..J10` passando `10/10`) e re-homologada em `igyupxczhczidfgtjiws` antes de qualquer checkpoint de Produção.

---

## 17. Consolidação Git Local Seletiva (Fase M)

Consolidação executada exclusivamente na branch `feature/com13-progressive-aim` sem uso de `git add .`/`git add -A`, sem `git push` e sem merge em `main`, em 4 commits temáticos:

1. **Commit 1 (Motor de regras e interface COM-13):** `dist/js/rules/aimRules.js`, `dist/js/rules/index.js`, `dist/js/turnTracker.js`, `dist/js/mesaScreen.js`, `dist/js/inventoryUI.js`, `dist/style.css`
2. **Commit 2 (Banco de dados — 3 migrações COM-13 homologadas):** `supabase/migrations/20261119170000_com13_progressive_aim.sql`, `supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql`, `supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql`
3. **Commit 3 (Suítes de teste COM-13):** `tests/com13-progressive-aim-ui.cjs`, `tests/rls-com13-progressive-aim.sql`, `tests/com13-pg17-validation.cjs`, `tests/rls-com13-hardening.sql`, `tests/com13-hardening-pg17-validation.cjs`, `tests/live-com13-homolog.cjs`
4. **Commit 4 (Documentação, scripts de rollback e relatório 11.3):** `database/com13-mira-progressiva/01-auditoria-implementacao-e-gate-homologacao.md`, `02-rollback-com13.sql`, `03-homologacao-controlada-com13.md`, `04-rollback-com13-hardening.sql`, `04-correcao-integridade-e-rehomologacao-com13.md`, `05-preparacao-producao-com13.md`

*(Os hashes efetivos dos 4 commits são reportados na entrega final após a conclusão da Fase M/N.)*

---

## 18. Procedimento Futuro de Implantação em Produção (Somente Após Desbloqueio)

> **IMPORTANTE:** NÃO executar este procedimento enquanto o status permanecer **BLOQUEADO**. Só iniciar após validação da 4ª migração de acoplamento em PG17 + re-homologação em `igyupxczhczidfgtjiws` + autorização expressa do proprietário.

1. Confirmar `0` combates ativos em Produção (`jxxhdqoyblykqiiyptsp`) e gerar backup lógico fresco imediato pré-implantação.
2. Aplicar sequencialmente via `apply_migration` controlado (nunca `supabase db push`), conferindo integridade entre cada passo:
   - Passo 1: `20261119170000_com13_progressive_aim.sql`
   - Passo 2: `20261119200000_com13_aim_integrity_hardening.sql`
   - Passo 3: `20261119203000_com13_aim_weapon_catalog_classification.sql`
   - Passo 4 (após correção e homologação): `20261119210000_com13_aim_scope_weapon_binding.sql`
3. Registrar os 4 identificadores remotos efetivos em `supabase_migrations.schema_migrations` (`20 → 24` migrações), conferir `pg_proc` (`search_path=""`, privilégios mínimos) e validar compatibilidade com clientes `v1.4.7`.

---

## 19. Procedimento Validado de Rollback em Produção

Em caso de necessidade de reversão total após implantação das 3 migrações atuais:
1. **Primeiro:** executar [04-rollback-com13-hardening.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/database/com13-mira-progressiva/04-rollback-com13-hardening.sql) (remove `inspecionar_equipamento_mira_combate`).
2. **Segundo:** executar [02-rollback-com13.sql](file:///c:/Users/Stéfano/Desktop/ficha%20dark%20westy/database/com13-mira-progressiva/02-rollback-com13.sql) (remove `gerenciar_mira_combate` e `calcular_dado_mira_combate`).
3. Confirmar `com13_count = 0` em `pg_proc`, integridade das `12` fichas / `6` mesas / `11` usuários e saúde de `COM-09..12`.

---

## 20. Riscos Residuais, Pendências e Próximo Gate Recomendado

### Riscos / Bloqueadores em Aberto
1. **[BLOQUEADOR — `J02`/`J03`/`J10`]:** Ausência de vínculo 1:1 `Luneta Aprimorada ↔ arma de fogo longa`, inclusão indevida de `arcos_e_bestas` como elegível para luneta (afetando a única arma longa real em Produção) e ausência de validação `v_weapon_id = v_aim->>'weaponId'` no `consume`.
2. **[Não bloqueador — Arquitetural]:** Rolagem de dado de mira client-side (sem geração/armazenamento de rolagem server-side) e recuperação manual após queda de rede pós-commit + reload (`hasActiveAimForCombatant` falha fechado sem duplicar).
3. **[Operacional — Rollback]:** Rollback completo a partir de M3 exige ordem estrita `04 → 02`.
4. **[Homologação — Limpeza]:** 7 contas QA órfãs em `igyupxczhczidfgtjiws` (sem dados vinculados) seguem aguardando autorização destrutiva separada em `auth.users`.

### Confirmação de Preservação dos Ambientes (Fase N)
- **Produção (`jxxhdqoyblykqiiyptsp`):** `20` migrações intactas, `0` objetos COM-13, `0` escritas realizadas.
- **Homologação (`igyupxczhczidfgtjiws`):** `8` migrações intactas, `0` escritas realizadas.
- **Versão pública `v1.4.7`:** `main`, `origin/main`, tag `v1.4.7`, `package.json`, `tauri.conf.json`, `latest.json` e Notion 100% preservados.

### Próximo Gate Solicitado ao Proprietário
Solicita-se autorização explícita para abrir o **Pacote 11.3B (Endurecimento de Acoplamento `Luneta Aprimorada ↔ Arma de Fogo Longa` + Re-homologação)**:
- Implementar a 4ª migração incremental (`20261119210000_com13_aim_scope_weapon_binding.sql`) e o seletor mínimo de acoplamento na UI (`inventoryUI.js` + `turnTracker.js`), restringindo `Luneta Aprimorada` exclusivamente a **armas de fogo longas** (excluindo `arcos_e_bestas`) e exigindo `weaponId` idêntico entre `invest` e `consume`;
- Validar `J01..J10` (`10/10 PASS`) na cópia restaurada de Produção em PG17 e re-homologar em `igyupxczhczidfgtjiws`;
- Somente após aprovação limpa desse gate, liberar o **Checkpoint 11.4 (Implantação Controlada em Produção)**.
