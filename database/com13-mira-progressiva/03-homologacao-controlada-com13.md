# Oeste Sombrio 2.0 — Pacote 11.1
## Relatório Definitivo de Homologação Controlada COM-13 — Mira Progressiva

- **Data:** 19/11/2026
- **Projeto:** Oeste Sombrio 2.0 / Dark West
- **Etapa anterior:** Pacote 11 — `APROVADO PARA SOLICITAR HOMOLOGAÇÃO`
- **Classificação final:** **`REPROVADO EM HOMOLOGAÇÃO`**
- **Recomendação executiva:** **NÃO** avançar para Produção nem para release `1.4.8` antes de corrigir os **4 defeitos reais** comprovados empiricamente em Homologação (3 críticos de integridade de regra/concorrência e 1 alto de integração de ficha do jogador no WebView2) e re-homologar em ciclo corretivo (**Pacote 11.2**).

---

## 1. Identificação dos ambientes, referências e integridade Git

| Item | Valor auditado |
| --- | --- |
| Repositório local | `C:\Users\Stéfano\Desktop\ficha dark westy` |
| Branch ativa | `feature/com13-progressive-aim` |
| Branch `main` / `origin/main` | `7b9ab3554e27bdde789b00c00e19e07e2fe82e33` (intacta, sem merge/push) |
| Tag pública `v1.4.7` | `a0371e977d869d60322da5f98dee313396125f1a` (commit `d038aec073a8b02c23c32aac55ea8db78f486520`, preservada) |
| Versão do aplicativo (`package.json` / `tauri.conf.json`) | `1.4.7` (preservada) |
| Supabase Produção (**PROIBIDO MODIFICAR**) | `jxxhdqoyblykqiiyptsp` — **intocado** (`20` migrações, última `20261119145851_com09_com12_reactions_and_opportunities`) |
| Supabase Homologação (**ÚNICO DESTINO AUTORIZADO**) | `igyupxczhczidfgtjiws` — PostgreSQL `17.12` (`aarch64-unknown-linux-gnu`) |
| Migração candidata | `supabase/migrations/20261119170000_com13_progressive_aim.sql` |
| SHA-256 da migração candidata | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` (confirmado antes e após todas as fases) |
| Script de rollback preservado | `database/com13-mira-progressiva/02-rollback-com13.sql` (`4cedc0cc8877bf47cd7213988ea7e4cbf45598982c4902ca6838507a9908211a`) |
| Versão registrada em Homologação | `20261119170417` (`com13_progressive_aim`) — `6` migrações totais, zero duplicidades |

---

## 2. Fase A — Auditoria Pré-Implantação (Gate A: APROVADO)

- Confirmados branch `feature/com13-progressive-aim`, `main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, versão `1.4.7` e SHA-256 exato `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c`.
- Auditoria somente leitura em `igyupxczhczidfgtjiws`: PostgreSQL `17.12`, `5` migrações prévias encerrando em `20261119121535_com09_com12_reactions_and_opportunities`, todas as dependências presentes (`gerenciar_combate`, `gerenciar_acoes_combate`, `gerenciar_reacao_combate`, `obter_combate_publico`, `mesa_combate_sinais`, `10` tabelas na publicação Realtime), zero colisão com `gerenciar_mira_combate` ou `calcular_dado_mira_combate`.
- Linha de base pré-implantação em Homologação: `auth.users = 13`, `public.usuarios = 13`, `public.mesas = 2`, `public.membros_mesa = 4`, `public.fichas = 4`, `public.mesa_tokens = 9`.

---

## 3. Fase B — Backup Lógico e Ensaio de Restauração em PG 17 (Gate B: APROVADO)

- **Diretório seguro fora do Git (ACL NTFS restrito ao proprietário):**
  `C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\homolog-igyupxczhczidfgtjiws-com13-20261119-165804Z`
- **Dumps verificados (`EXIT=0`):**
  - `roles.sql` (`297` B) — SHA-256 `25873cec56a2cc6514e204f420231777f85c03da818caa7090cdcdfa89776ecd`
  - `schema.sql` (`248.367` B) — SHA-256 `94713b1e59ad2d0acff10fefbbdab2ab37f0185ef03565762e539e222976b7e7`
  - `app_schema.sql` (`247.062` B) — SHA-256 `f56d4a2b7deb4263f0e95bc7a7c2fecc7dbe75e4007c343f494b4801dbcb484d`
  - `app_data.sql` (`19.894` B) — SHA-256 `4e4543ecbb530e5a6fb0a29f383f5654af3471945c3f84b30c592d84629aaa43`
  - `migrations_data.sql` (`152.766` B) — SHA-256 `064a5e2b4adfe1a9e1949c0991241a55fbc940fefea8384a08346491b633b366`
- **Ensaio de restauração isolada (`postgres:17`, `--network none`):**
  - `REHEARSAL_APP_SCHEMA_EXIT=0`, `REHEARSAL_APP_DATA_EXIT=0`, `REHEARSAL_MIG_DATA_EXIT=0`.
  - Contagens restauradas `13|2|4|4|9|5|20261119121535` — **100% idênticas** à linha de base de Homologação.

---

## 4. Fase C — Aplicação Controlada Exclusiva em Homologação (Gate C: APROVADO)

- Aplicada exclusivamente `20261119170000_com13_progressive_aim.sql` via `supabase_mcp.apply_migration` em `igyupxczhczidfgtjiws` (sem `supabase db push`, sem outras migrações).
- Registrada como versão **`20261119170417`** (`com13_progressive_aim`), elevando o total de migrações em Homologação de `5` para `6`.

---

## 5. Fase D — Auditoria `pg_proc` e Segurança Real em Homologação (PASS — 10/10)

### Auditoria `pg_proc` / Privilégios em `igyupxczhczidfgtjiws`
| Função | Owner | `prosecdef` | `provolatile` | `proconfig` | `PUBLIC` | `anon` | `authenticated` | SQL dinâmico |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `public.gerenciar_mira_combate` | `postgres` | `true` | `v` | `search_path=""` | `false` | `false` | `true` | `false` |
| `public.calcular_dado_mira_combate` | `postgres` | `false` | `i` | `search_path=""` | `false` | `false` | `false` | `false` |

### Testes Negativos HTTP / PostgREST Live (`tests/live-com13-homolog.cjs`)
- `D1_ANON_DENIED`: **PASS** — HTTP `401` (`42501`)
- `D2_INTERNAL_HELPER_REVOKED`: **PASS** — HTTP `403` (`42501`) ao tentar chamar `calcular_dado_mira_combate` como `authenticated`
- `D3_OUTSIDER_DENIED`: **PASS** — HTTP `403` (`42501`)
- `D4_OTHER_MESA_GM_DENIED`: **PASS** — HTTP `403` (`42501`)
- `D5_CROSS_PLAYER_DENIED`: **PASS** — HTTP `403` (`42501`)
- `D6_DIRECT_MESA_UPDATE_BLOCKED`: **PASS** — `0` linhas alteradas em `mesas.combate_ativo`
- `D7_PRETURN_REJECTED`: **PASS** — HTTP `400` (`22023`)
- `D8_MELEE_REJECTED`: **PASS** — HTTP `400` (`22023`)
- `D9_HIDDEN_TARGET_DENIED`: **PASS** — HTTP `403` (`42501`)
- `D10_STATE_PRESERVED_AFTER_DENIALS`: **PASS** — `spentActions = 0`, `aimState = null`

---

## 6. Fase E — Regras de Progressão, Limites e Fases de Turno (PASS — 13/13)

- **Progressão padrão (`arma_curta`, Jogador A, 6 ações):** `1d4 → 1d6 → 1d8 → 1d10 → 1d12` (`avail: 5→4→3→2→1`), ignorando `p_has_scope=true` e `p_elevated_position=true` para `arma_curta` (`E1..E5`: **PASS**).
- **6ª ação bloqueada no teto `1d12`:** HTTP `400` (`22023`) mesmo com saldo remanescente `1` (`E6`: **PASS**).
- **Fase `post_turn` bloqueada:** HTTP `400` (`22023`) (`E_POST_TURN_BLOCKED`: **PASS**).
- **Progressão com Luneta + Elevado (`arma_longa`, Jogador B, 4 ações):** `1d6 +2 → 1d8 +2 → 1d10 +2 → 1d12 +2` (`maxActions = 4`, `avail: 3→2→1→0`) (`E_SCOPED_1..4`: **PASS**).
- **5ª ação bloqueada:** HTTP `400` (`22023`) (`E_SCOPED_5TH_REJECTED`: **PASS**).
- **Consumo com categoria incompatível (`arma_curta` sobre mira de `arma_longa` com luneta/elevado):** HTTP `400` (`22023`) (`E_LONG_GUN_MISMATCH_REJECTED`: **PASS**).

---

## 7. Fase F — Auditoria Específica de Luneta, Luneta Aprimorada e Posição Elevada (**REPROVADA — 2 DEFEITOS CRÍTICOS**)

### DEFEITO CRÍTICO #1 — `F1_SERVER_SCOPE_EQUIPMENT_VERIFICATION`
- **Evidência empírica em Homologação:** Jogador A (`fichaAId`, contendo apenas `Revólver` e `Rifle Simples` em `public.fichas.dados.inventoryItems`, **sem** `Luneta` nem `Luneta Aprimorada`) enviou `POST /rest/v1/rpc/gerenciar_mira_combate` com `p_weapon_category = 'arma_longa'` e `p_has_scope = true`.
- **Resultado observado:** HTTP `200`, `result.hasScope = true`, `result.aimDie = "d6"` na 1ª ação.
- **Causa raiz:** `public.gerenciar_mira_combate` (`supabase/migrations/20261119170000_com13_progressive_aim.sql`) confia diretamente no parâmetro booleano `p_has_scope` enviado pelo cliente, sem consultar `public.fichas.dados` (ou `mesas.cena_ativa` para criaturas/NPCs) para verificar a posse real de `Luneta Aprimorada` (ou `scopeAttached/lunetaAcoplada`). Além disso, `p_elevated_position = true` também é aceito diretamente de jogador comum sem autorização do Xerife ou validação de terreno/cena, e na UI (`dist/js/turnTracker.js:2528`) o checkbox `#mesa-aim-has-scope` permanece clicável mesmo sem o equipamento na ficha.

### DEFEITO CRÍTICO #2 — `F2_EQUIP_REMOVAL_AND_SIMPLE_LUNETA_SERVER_CHECK`
- **Evidência empírica em Homologação:** Jogador B iniciou mira com `Luneta Aprimorada` (`1d6 → 1d8`). Após substituir `Luneta Aprimorada` por `Luneta` simples (`name: "Luneta"`) em `public.fichas.dados` no meio do turno, as chamadas subsequentes de `gerenciar_mira_combate` (ações 3 e 4 com `p_has_scope = true`) retornaram HTTP `200`, progredindo `1d10 → 1d12` com `hasScope = true`, sem revalidar o inventário no servidor.

---

## 8. Fase G — Concorrência, Idempotência, PT409 e Integridade de Consumo (**REPROVADA NO CLIENTE — 2 DEFEITOS CRÍTICOS**)

### Camada Servidor / PostgREST Live (`tests/live-com13-homolog.cjs`) — 6/6 PASS
- `G2_IDEMPOTENT_REPLAY`: **PASS** (`idempotentReplay=true`, `avail=1`, sem duplo débito).
- `G3_CONCURRENT_LAST_ACTION_RACE`: **PASS** (2 conexões HTTP paralelas disputando a última ação: `wins=1`, `fails=1`, `avail=0`).
- `G4_CONCURRENT_DOUBLE_CONSUME`: **PASS** (2 conexões HTTP paralelas disputando `consume`: `wins=1`, `fails=1`, `failCode=22023`).
- `G5_POST_CONSUME_NETWORK_DROP_REPLAY`: **PASS** (`replay=true`, `consumedAimDie="d12"`).
- `G8_G10_REHYDRATION_AND_LEDGER`: **PASS** (`aimDie="d12"`, `spentActions=4`, soma do ledger committed `= 4`).
- `G9_PT409_VERSION_CONFLICT`: **PASS** (HTTP `409`, `code="PT409"`).

### Camada Cliente / Consumo no Disparo em WebView2 (`scratch/phase-i-tauri-homolog-com13.cjs`) — **REPROVADA (G6 e G7)**

### DEFEITO CRÍTICO #3 — `I4_G6_UNCONFIRMED_AIM_BONUS_ON_CONSUME_FAILURE` e `I5_G7_DOUBLE_LOCAL_APPLY_BEFORE_SERVER_CONSUME`
- **Localização no código:** `OS.combatActionController.applyActiveAimToRangedAttackRoll` (`dist/js/turnTracker.js:1876-1927`), invocada de forma síncrona por `OS.finishWeaponRoll` (`dist/js/inventoryUI.js:795-805`) e `executeCreatureAttackRoll` (`dist/js/mesaScreen.js`).
- **Evidência empírica G6 (WebView2 contra Homologação):** Ao interceptar `POST /rest/v1/rpc/gerenciar_mira_combate` (`consume`) simulando falha de rede/servidor, `applyActiveAimToRangedAttackRoll` aplicou imediatamente o bônus local de mira (`+4` / `+12` em execuções distintas) ao resultado da rolagem de ataque **antes** da resposta do servidor; `consumePromise` falhou e `aimState` permaneceu `status: "active"` no servidor (bônus concedido sem consumo confirmado!).
- **Evidência empírica G7 (WebView2 contra Homologação):** Duas chamadas consecutivas rápidas de `applyActiveAimToRangedAttackRoll` antes da resolução da primeira RPC aplicaram bônus locais de mira em **ambos** os ataques (`bonuses=[8,10]` / `[11,8]`), embora o servidor tenha autorizado apenas `1` consumo e rejeitado o 2º com `22023`.

---

## 9. Fase H — Realtime Multi-Sessão e Privacidade (PASS — 5/5)

- `H0_REALTIME_SUBSCRIBED`: **PASS** — 5 sessões independentes (`gm1`, `playera`, `playerb`, `gm2`, `outsider`) inscritas em `public.mesa_combate_sinais`.
- `H1_PRIVACY_NO_LEAK_TO_PLAYER_B`: **PASS** — `obter_combate_publico` para Jogador B não expõe `action_state` nem `aimState` de Jogador A (`has_action_state=false`).
- `H2_REALTIME_RECEIVED_MEMBERS`: **PASS** — eventos recebidos por `gm1=12`, `pa=13`, `pb=13`.
- `H3_REALTIME_ZERO_LEAK_OUTSIDERS`: **PASS** — `gm2=0`, `outsider=0`.
- `H4_REALTIME_SIGNAL_NO_ACTION_STATE_LEAK`: **PASS** — `0` ocorrências de `action_state` ou `aimState` nos `13` payloads Realtime recebidos.

---

## 10. Fase I — Validação Tauri Dev / WebView2 contra Homologação (**REPROVADA — 10 PASS / 3 DEFEITOS + NOTA DE CONSOLE**)

- **Isolamento de rede comprovado:** `Network.setBlockedURLs` bloqueou `*jxxhdqoyblykqiiyptsp.supabase.co*` e `Fetch.fulfillRequest` redirecionou `supabaseConfig.js` exclusivamente em memória para `https://igyupxczhczidfgtjiws.supabase.co` sem modificar nenhum arquivo versionado.
- **Tráfego de rede auditado:** **`prodReq = 0`**, **`homologReq = 209`**, **`uncaughtExceptions = 0`**. (Observação: `consoleErr = 8` registrados no console do WebView2 decorrentes exclusivamente das injeções deliberadas de falha G6/G7/PT409).
- **Cenários APROVADOS no WebView2 real:**
  - `I0_SETUP_HOMOLOG_MESA`, `I1_TAURI_BOOT_AND_PLAYERA_LOGIN` (`tauri=true`, `prodReq=0`)
  - `I2_TRACKER_BAR_AND_AIM_PANEL` (`avail=6`, `die=Sem mira (0/5)`, `editableInputs=0`)
  - `I3_UI_PROGRESSIVE_AIM_1D4_TO_1D12` (`1d4 → 1d6 → 1d8 → 1d10 → 1d12`, cliques reais no DOM)
  - `I6_ZERO_BALANCE_BLOCK_AND_CLEAR_PRESERVES_SPENT` (`avail=0`, botão desabilitado, `Encerrar Mira` preserva `spent=6`)
  - `I7_REALTIME_TURN_ADVANCE_IN_WEBVIEW2` (avanço via GM atualiza WebView2 para `post_turn` via Realtime)
  - `I8B_PLAYERB_SCOPED_ELEVATED_1D6_TO_1D8` (`1d6 +2 → 1d8 +2`, `avail=2`)
  - `I9_RELOAD_REHYDRATION_WEBVIEW2` (`Page.reload` reidrata `1d8 +2 (2/4)`, `avail=2`, `spent=2`)
  - `I10_PT409_HANDLING_WEBVIEW2` (`conflict=true`, `sqlstate=PT409`, `http409=2`)
  - `I11_XERIFE_6B_CREATURE_MODE_COMPAT` (Xerife opera criatura `creature_mode` `Bandido 6B` com `1d4 (1/5)`)

### DEFEITO ALTO #4 — `I8A_PLAYERB_SCOPE_AUTODETECT_IN_LIVE_WEBVIEW2`
- **Evidência empírica em WebView2:** Ao logar como **Jogador B** (`isMestre = false`, cuja ficha em Homologação possui `Luneta Aprimorada` equipada em `fichas.dados.inventoryItems`) e selecionar `arma_longa` na barra contextual, `#mesa-aim-has-scope` **não foi marcado automaticamente** (`scopeChecked = false`, `playerSheetsLen = 0`).
- **Causa raiz:** `resolveCombatantSheetAnd6B` (`dist/js/turnTracker.js:1321-1325`) consulta exclusivamente `OS.activeMesaState.playerSheets`, mas `OS.loadMesaPlayersSheets()` (`dist/js/mesaScreen.js:3584-3586, 4388`) só é executada quando `st.isMestre === true`. Para jogadores comuns em sessão real, `playerSheets` permanece sempre vazio (`[]`), ocultando o bug nos mocks locais que populavam `playerSheets` artificialmente.

---

## 11. Fase J — Regressões Direcionadas (PASS — 6 Suítes / 100%)

Todas as suítes executadas sem regressão:
- `tests/com05-com06-initiative-budget.cjs`: **PASS** (`28/28`)
- `tests/com07-com08-controller-events.cjs`: **PASS** (`23/23`)
- `tests/com09-com12-reactions-ui.cjs`: **PASS** (`31/31`)
- `tests/com13-progressive-aim-ui.cjs`: **PASS** (`40/40`)
- `tests/turn-tracker-ui.cjs`: **PASS** (`28/28`)
- `tests/xerife-6b-xer06-instance-combat.cjs`: **PASS** (`32/32`)
- `tests/mesa-6b.cjs`: **PASS**
- `tests/com03-com04-creature-mode.cjs`: **PASS** (`25/25`)

---

## 12. Fase K — Limpeza Controlada e Integridade Pós-Homologação

### Objetos limpos automaticamente
- Arquivo temporário de credenciais `C:\Users\STFANO~1\AppData\Local\Temp\os-com13-homolog-cfg.json`: **removido** (`TEMP_CFG_DELETED=true`).
- Processos residuais (`DarkWest`, `oeste-sombrio`, `tauri`): **`0`**.
- Todas as mesas, membros, fichas e tokens temporários criados pelas Fases D–I em Homologação foram removidos via sessões autenticadas.

### Auditoria final do banco de Homologação (`igyupxczhczidfgtjiws`)
| Entidade | Pré-teste (Fase A) | Pós-limpeza (Fase K) | Status |
| --- | ---: | ---: | --- |
| `public.mesas` | `2` | `2` | **100% restaurado** (`0` mesas QA COM-13 residuais) |
| `public.membros_mesa` | `4` | `4` | **100% restaurado** |
| `public.fichas` | `4` | `4` | **100% restaurado** (`0` fichas QA COM-13 residuais) |
| `public.mesa_tokens` | `9` | `9` | **100% restaurado** |
| `schema_migrations` | `5` | `6` (`20261119170417`) | Migração COM-13 preservada em Homologação |
| `auth.users` / `public.usuarios` | `13` / `13` | `20` / `20` | **7 contas QA órfãs documentadas abaixo** |

### Inventário explícito de contas QA órfãs em Homologação (requerem autorização destrutiva separada)
O comando `DELETE` via `supabase_mcp.execute_sql` foi bloqueado pela trava de segurança contra SQL destrutivo. As **7 contas QA temporárias** abaixo (sem mesas, fichas ou tokens associados) ficaram registradas em `igyupxczhczidfgtjiws` e podem ser removidas quando autorizado pelo proprietário (ou reutilizadas no ciclo corretivo Pacote 11.2):
1. `23a136d8-f1d1-46cb-a9d4-cfe95507df68` (`qa.com13.gm1.p111766c26be@gmail.com` — não confirmada, rate-limit `signUp`)
2. `aeed6374-f643-43a3-80f0-d47ee4e0e0b5` (`qa.com13.playera.p111766c26be@gmail.com` — não confirmada, rate-limit `signUp`)
3. `c1300001-0000-4000-8000-000000000001` (`qa.com13.gm1@oestesombrio-test.com`)
4. `c1300002-0000-4000-8000-000000000002` (`qa.com13.playera@oestesombrio-test.com`)
5. `c1300003-0000-4000-8000-000000000003` (`qa.com13.playerb@oestesombrio-test.com`)
6. `c1300004-0000-4000-8000-000000000004` (`qa.com13.gm2@oestesombrio-test.com`)
7. `c1300005-0000-4000-8000-000000000005` (`qa.com13.outsider@oestesombrio-test.com`)

### Auditoria final de Produção (`jxxhdqoyblykqiiyptsp`) e Release `v1.4.7`
- Produção verificada somente leitura (`list_migrations`): exatamente **`20` migrações**, última `20261119145851_com09_com12_reactions_and_opportunities`. **Nenhuma alteração em Produção.**
- Branch `main`, tag `v1.4.7`, `package.json`/`tauri.conf.json` (`1.4.7`), `latest.json`, Notion e backup de Homologação (`9` arquivos no diretório seguro) **100% preservados**.

---

## 13. Plano de Remediação Obrigatório para o Pacote 11.2 (Antes de Re-Homologar)

Para corrigir os 4 defeitos comprovados e reapresentar a COM-13 à Homologação:

1. **Validação autoritativa de equipamento no servidor (`F1` / `F2`):**
   - Atualizar `public.gerenciar_mira_combate` (nova migração incremental ou revisão controlada + rollback correspondente) para inspecionar diretamente `public.fichas.dados->'inventoryItems'` (para `owner_type = 'player'`) e `mesas.cena_ativa` (para `creature`/`npc`) no servidor:
     - `v_effective_scope` só pode ser `true` para `arma_longa` se a ficha/instância efetivamente possuir `Luneta Aprimorada` (ou flag explícita `scopeAttached`/`lunetaAcoplada`), ignorando ou rejeitando `p_has_scope = true` forjado pelo cliente.
     - Revalidar a presença do equipamento tanto em `invest` (cada nível) quanto em `consume` (se a luneta foi removida após investir).
     - Definir e aplicar no servidor a regra de autorização de `p_elevated_position` (ex.: somente Xerife ou flag validada na cena/combate, impedindo auto-concessão arbitrária por jogador via RPC) e desabilitar/restringir `#mesa-aim-has-scope` na UI para jogadores sem o equipamento.
2. **Consumo atômico server-first antes de aplicar o bônus na rolagem (`G6` / `G7`):**
   - Refatorar `OS.finishWeaponRoll` (`dist/js/inventoryUI.js`), `executeCreatureAttackRoll` (`dist/js/mesaScreen.js`) e `OS.combatActionController.applyActiveAimToRangedAttackRoll` (`dist/js/turnTracker.js`) para **aguardar (`await`) a confirmação da RPC `gerenciar_mira_combate('consume')`** (com bloqueio reentrante `inFlight`) **antes** de somar e exibir o dado de mira no resultado final da rolagem. Se o servidor rejeitar ou falhar, o ataque deve falhar ou rolar sem bônus de mira não confirmado — nunca conceder bônus irreversível baseado apenas em estado local.
3. **Resolução da própria ficha para jogadores comuns no WebView2 (`I8A`):**
   - Corrigir `resolveCombatantSheetAnd6B` (`dist/js/turnTracker.js`) para usar também a ficha ativa do próprio jogador (`OS.activeMesaState.playerFicha` / `OS.collectSheetData()` / `playerFichaId`) quando `st.isMestre === false` (além de reavaliar `scopeAutoTokenId` caso a ficha carregue após o primeiro render do tracker).
4. **Re-homologação completa em `igyupxczhczidfgtjiws` (Pacote 11.2):**
   - Reexecutar `tests/live-com13-homolog.cjs` e `phase-i-tauri-homolog-com13.cjs` confirmando **`0` defeitos** (`F1`, `F2`, `G6`, `G7`, `I8A` todos `PASS`).
