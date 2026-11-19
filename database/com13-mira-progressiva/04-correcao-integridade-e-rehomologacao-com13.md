# Oeste Sombrio 2.0 — Pacote 11.2
## Relatório Definitivo de Correção de Integridade, Endurecimento e Re-homologação COM-13

- **1. Data e horário UTC:** `2026-11-19T20:38:00Z`
- **2. Branch e commit analisado:** branch `feature/com13-progressive-aim` (base `main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, tag pública `v1.4.7` -> `a0371e977d869d60322da5f98dee313396125f1a`, versão `1.4.7` preservada)
- **Classificação final:** **`APROVADO COM RESSALVAS`**
- **Resumo executivo:** Todos os **4 defeitos bloqueantes** da COM-13 (`F1`, `F2`, `G6/G7` e `I8A`) foram corrigidos, reproduzidos antes/depois em PostgreSQL 17.12 e comprovados **0 defeitos** em re-homologação live (`igyupxczhczidfgtjiws`) com Auth, PostgREST, RLS, Concorrência, Realtime WebSocket e Tauri Dev / WebView2. As ressalvas são exclusivamente **limitações arquiteturais não críticas** explicitamente documentadas (transação independente entre consumo server-side e rolagem client-side, vínculo 1:1 de luneta em `inventoryItems` plano quando há múltiplos rifles, e inventário das 7 contas QA reutilizadas/remanescentes em Homologação).

---

## 3. Estado Original (Pré-Pacote 11.2)

- Homologação (`igyupxczhczidfgtjiws`) possuía `6` migrações encerrando em `20261119170417_com13_progressive_aim`, com `4` defeitos comprovados no Pacote 11.1 (`03-homologacao-controlada-com13.md`): `F1`, `F2`, `G6/G7` e `I8A`.
- A migração COM-13 original `supabase/migrations/20261119170000_com13_progressive_aim.sql` foi **preservada intacta** (`SHA-256: c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c`), sem edição retroativa e sem alteração em `schema_migrations`.
- Produção (`jxxhdqoyblykqiiyptsp`) encontrava-se em `20` migrações (`20261119145851_com09_com12_reactions_and_opportunities`).

---

## 4–7. Diagnóstico dos 4 Defeitos Obrigatórios e Correções Aplicadas

### 4. Diagnóstico e correção de `F1` (Crítico — Autoridade sobre Equipamentos e Posição Elevada)
- **Causa original:** `public.gerenciar_mira_combate` confiava diretamente nos booleanos `p_has_scope` e `p_elevated_position` enviados pelo cliente, sem consultar `public.fichas.dados` / `mesas.cena_ativa` nem verificar autorização do Xerife.
- **Correção implementada:**
  - Criado o helper puro interno `public.inspecionar_equipamento_mira_combate(jsonb, text, text)` (`IMMUTABLE`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon, authenticated`) que inspeciona sob lock `FOR UPDATE` o inventário autoritativo da ficha (`public.fichas.dados->'inventoryItems'`, validando titularidade `usuario_id` e `mesa_id`) ou instância de cena (`mesa_row.cena_ativa`).
  - Classificação real de armas alinhada ao catálogo oficial (`dist/data/equip/armas/*.json`: `listId`, `attrs.alcance > 30m`, `slotCategory`/`slotCategories`, nome determinístico e exclusão estrita de `armas_corpo_a_corpo`).
  - `p_has_scope = true` é **rejeitado (`22023`)** para `arma_curta`, para jogadores sem `Luneta Aprimorada` carregada (`storageLocation = 'solto'`), para `Luneta` simples, para `Luneta Aprimorada` guardada em `alforge`/`bagagem` ou sem `arma_longa` equipada.
  - Falsificação de `arma_longa` sem arma longa equipada na ficha é **rejeitada (`22023`)**.
  - **Posição Elevada (`+2`):** exigida autorização explícita do Xerife na rodada via novas operações exclusivas do GM (`authorize_elevation` e `revoke_elevation`) em `gerenciar_mira_combate`; tentativa por jogador comum sem autorização retorna **`42501` (HTTP 403)**, e tentativa por jogador ou GM de outra mesa de chamar `authorize_elevation` retorna **`42501` (HTTP 403)**.
  - Na UI (`dist/js/turnTracker.js`), `#mesa-aim-has-scope` fica desabilitado quando a ficha não possui `Luneta Aprimorada`, `#mesa-aim-elevated` fica desabilitado para jogadores enquanto não autorizado pelo Xerife, e o Xerife recebe o controle `#btn-action-bar-aim-toggle-elev`.

### 5. Diagnóstico e correção de `F2` (Crítico — Revalidação de Equipamento e Autorizações)
- **Causa original:** Após iniciar mira com `Luneta Aprimorada`, remover/trocar o equipamento no meio do turno não impedia novos investimentos nem o consumo do bônus.
- **Correção implementada (Política conservadora de segurança):**
  - Tanto `invest` quanto `consume` relêem `public.fichas.dados` / `mesa_row.cena_ativa` sob lock `FOR UPDATE` e revalidam: (a) presença da arma equipada compatível com a categoria; (b) presença contínua de `Luneta Aprimorada` carregada (`solto`) para miras com `hasScope = true`; (c) validade contínua da autorização de `elevatedPosition` do Xerife na rodada atual.
  - Se o equipamento for removido, guardado no alforge, trocado por `Luneta` simples, ou se a arma longa for trocada por arma curta, tanto novos investimentos quanto o `consume` são **rejeitados (`22023`)** sem converter silenciosamente a mira aprimorada em mira comum. Se o Xerife revogar a posição elevada, o `consume` é **rejeitado (`42501`)**.
  - Replays idempotentes com `p_op_id` já confirmado antes da alteração continuam devolvendo o resultado histórico (`idempotent_replay`) sem conceder novo consumo.

### 6. Diagnóstico e correção de `G6/G7` (Crítico — Consumo Server-First e Bloqueio de Duplicação)
- **Causa original:** `OS.combatActionController.applyActiveAimToRangedAttackRoll` rolava e somava o dado de mira sincronamente antes da RPC `consume` responder (em segundo plano), concedendo bônus mesmo quando `consume` falhava (`G6`) ou em dois disparos rápidos simultâneos (`G7`).
- **Correção implementada:**
  - `gerenciar_mira_combate('consume')` agora retorna contrato explícito `confirmed: true`, `consumeStatus: 'confirmed' | 'idempotent_replay'`, `consumedOpId`, `consumedAimDie`, `consumedDieSides`, `consumedElevationBonus`, `consumedAt`.
  - Adicionado `OS.combatActionController.consumeAndApplyActiveAimForRangedAttack` (e `applyActiveAimToRangedAttackRoll` passou a delegar integralmente para ele como fluxo `async`), com trava reentrante por combatente (`aimConsumeInFlightByToken`) e marcador recuperável por `p_op_id` em `sessionStorage`.
  - Todos os pontos de rolagem auditados (`OS.executeConfirmedWeaponRoll` em `dist/js/inventoryUI.js`, `executeCreatureAttackRoll` e `OS.rollPlayerPopupAttack` / `OS.rollSceneCreatureAttack` em `dist/js/mesaScreen.js`) agora **aguardam confirmação autoritativa do servidor (`confirmed === true`) ANTES de somar o dado de mira** (e antes de debitar munição/6B no disparo com mira em `inventoryUI.js`).
  - Se o servidor negar, retornar `PT409`, houver consumo em andamento (`consume_in_flight`) ou falha de rede (`unknown_network_outcome`), **`totalBonus = 0`** e nenhum bônus é aplicado.

### 7. Diagnóstico e correção de `I8A` (Alto — Resolução Segura da Ficha Própria do Jogador)
- **Causa original:** `resolveCombatantSheetAnd6B` lia exclusivamente `OS.activeMesaState.playerSheets`, que só é carregado para `st.isMestre === true`.
- **Correção implementada:**
  - `dist/js/mesaScreen.js` mantém `OS.activeMesaState._ownPlayerSheetDados` atualizado exclusivamente para a própria ficha autorizada (`playerFichaId`) na abertura da mesa, no evento Realtime da própria ficha e ao salvar (`saveActivePlayerMesaSheet`), acionando `OS.renderMesaCombat()`.
  - `dist/js/inventoryUI.js` mantém `_ownPlayerSheetDados.inventoryItems` sincronizado em `OS.renderInventory()` e preserva `slotCategory`, `scopeAttached`, `lunetaAcoplada`, `scopeName` em `normalizeSavedItems` e `OS.collectInventoryState`.
  - `dist/js/turnTracker.js` (`resolveCombatantSheetAnd6B`) resolve a própria ficha via `_ownPlayerSheetDados` (verificando estritamente `playerFichaId === owner_ref` e `currentUserId === owner_user_id`), sem nunca ampliar RLS nem expor fichas de outros jogadores, e corrigiu o latch `scopeAutoSig` para reavaliar assim que a ficha ou inventário atualizar.

---

## 8–12. Arquivos Alterados, Contratos e Políticas

### 8. Arquivos criados ou modificados
- **Criados:**
  - `supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql`
  - `supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql`
  - `database/com13-mira-progressiva/04-rollback-com13-hardening.sql`
  - `tests/rls-com13-hardening.sql`
  - `tests/com13-hardening-pg17-validation.cjs`
  - `database/com13-mira-progressiva/04-correcao-integridade-e-rehomologacao-com13.md`
- **Modificados:**
  - `dist/js/turnTracker.js`
  - `dist/js/inventoryUI.js`
  - `dist/js/mesaScreen.js`
  - `dist/js/rules/aimRules.js`
  - `tests/com13-progressive-aim-ui.cjs`
  - `tests/live-com13-homolog.cjs`

### 9. Contratos modificados
- `public.gerenciar_mira_combate` (mesma assinatura de 17 parâmetros, retrocompatível): novas operações exclusivas do Xerife `'authorize_elevation'` e `'revoke_elevation'`; armazenamento em `action_state.aimAuthorization` (vinculado a `mesaId`, `combateId`, `combatantId`, `round`, `authorizedBy`); campos explícitos `confirmed` e `consumeStatus` no retorno de `consume`.
- `OS.combatActionController`: novos métodos `authorizeElevation`, `revokeElevation`, `getAimAuthorization`, `hasActiveAimForCombatant`, `consumeAndApplyActiveAimForRangedAttack`; `applyActiveAimToRangedAttackRoll` agora é assíncrono (`Promise`), eliminando aplicação síncrona não confirmada.

### 10. Regras de equipamento confirmadas
- `arma_longa` identificada via `slotCategory`, `listId` (`rifles`, `espingardas_de_repeticao`, `escopetas`, `arcos_e_bestas`), `attrs.alcance > 30m` ou fallback determinístico de nome; `armas_corpo_a_corpo` nunca elegível.
- `Luneta Aprimorada` (em `group='equipamentos'`, `storageLocation='solto'`, `qty >= 1`, excluindo `Periscópio` e `Luneta` simples) ou flag `scopeAttached`/`lunetaAcoplada` em arma longa equipada concede `1d6 → 1d8 → 1d10 → 1d12` (máx. 4 ações).
- **Limitação documentada do schema atual:** `inventoryItems` é uma lista plana sem chave estrangeira `attachedWeaponId` 1:1 entre uma luneta específica e um rifle específico quando o personagem carrega dois rifles equipados; o servidor exige simultaneamente `Luneta Aprimorada` em `solto` + `arma_longa` equipada (e aceita também `scopeAttached`/`lunetaAcoplada` direto no item de arma como contrato mínimo futuro).

### 11. Política para posição elevada (`+2`)
- Coordenadas 2D da grade (`grid_x, grid_y`) não representam altitude; a posição elevada depende de julgamento tático do Xerife.
- Implementada autorização explícita por rodada via `authorize_elevation` / `revoke_elevation` (exclusiva do Xerife da mesa), vinculada a `(mesaId, combateId, combatantId, round)`, expira automaticamente na virada de rodada e é revalidada tanto em `invest` quanto em `consume`.

### 12. Política de consumo, falha de rede e ausência de reembolso automático
- Consumo ocorre obrigatoriamente **antes** de somar o bônus da mira à rolagem (`server-first`).
- Em falha de rede de desfecho ambíguo (`unknown_network_outcome`), o marcador em `sessionStorage` preserva o mesmo `p_op_id` para retry idempotente (`idempotent_replay`) sem cobrança nem consumo duplo.
- **Transparência arquitetural (Etapa D4):** como as rolagens de perícia/dano de arma no Oeste Sombrio 2.0 são executadas no cliente (não há tabela transacional server-side de ataque em COM-13), consumo de mira e exibição da rolagem não estão em uma única transação distribuída. Caso o WebView2 feche entre o commit do servidor e a exibição do resultado, o consumo confirmado permanece auditável em `action_state.auditLog`/`aimState.consumedByOpId` e **não há reembolso automático** (evitando descarte abusivo de rolagens ruins).

---

## 13–14. Migrações SQL Incrementais e SHA-256

| Arquivo | SHA-256 | Versão em Homologação (`igyupxczhczidfgtjiws`) |
| --- | --- | --- |
| `supabase/migrations/20261119170000_com13_progressive_aim.sql` (original preservada) | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` | `20261119170417` |
| `supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql` | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` | `20261119201624` |
| `supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql` | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` | `20261119203504` |
| `database/com13-mira-progressiva/04-rollback-com13-hardening.sql` (rollback específico) | `0439284b326cb3af697d9f08e43c59543bf7e68d9d511f49122bcf5038bcfdfb` | Somente local / PG17 |

---

## 15–17. Validação Local PostgreSQL 17, Concorrência e Rollback (`tests/com13-hardening-pg17-validation.cjs`)

- **Ambiente:** Docker `postgres:17` (`PostgreSQL 17.12`, `--network none`).
- **Reprodução antes da correção (`BEFORE_HARDENING_REPRO`):** **PASS** — `tests/rls-com13-hardening.sql` falhou sobre a migração original `20261119170000` (`ERROR: Expected fake long gun rejection`), comprovando que a suíte detecta os defeitos originais.
- **Suíte pós-correção (`AFTER_HARDENING_SUITE`):** **`13/13 PASS`** (`H01..H13`: fake long gun, short gun scope, Luneta simples, elevação sem GM, jogador chamando `authorize_elevation`, GM de outra mesa, Luneta Aprimorada no alforge, GM legítimo autorizando + progressão `1d6+2→1d8+2`, F2 troca de luneta bloqueando invest e consume, F2 troca de rifle bloqueando consume, F2 revogação de elevação bloqueando consume, G6/G7 `confirmed` + `idempotent_replay` + bloqueio de 2º consume, privacidade).
- **Auditoria `pg_proc` (PG17 local e Homologação remota):**
  - `gerenciar_mira_combate`: `SECURITY DEFINER`, `search_path=""`, `public=false`, `anon=false`, `authenticated=true`, `has_dynamic_sql=false`.
  - `calcular_dado_mira_combate` e `inspecionar_equipamento_mira_combate`: `IMMUTABLE`, `SECURITY INVOKER`, `search_path=""`, `public=false`, `anon=false`, `authenticated=false`, `has_dynamic_sql=false`.
- **Concorrência real (3 corridas com 2 conexões PostgreSQL paralelas via `pg_advisory_lock`):**
  - `CONCURRENCY_RACE_1_LAST_ACTION`: **PASS** (1 vencedora, 1 rejeitada `22023`).
  - `CONCURRENCY_RACE_2_DOUBLE_CONSUME`: **PASS** (1 confirmada `[r2-c1]`, 1 rejeitada `22023`).
  - `CONCURRENCY_RACE_3_IDEMPOTENT_REPLAY`: **PASS** (2/2 OK com mesmo `opId`).
- **Rollback específico + reaplicação (`04-rollback-com13-hardening.sql`):** **PASS** — removeu `inspecionar_equipamento_mira_combate`, preservou as 2 funções COM-13 base, e após reaplicação de `20261119200000` + `20261119203000` passou `13/13` + `COM-05..08 (12/12)` + `COM-09..12 (6/6)`.
- **Sintaxe ESM:** **`46/46 PASS`** (`bad: 0`).

---

## 18–21. Backup, Implantação Remota e Re-homologação Live em `igyupxczhczidfgtjiws`

- **18. Backup de Homologação preservado e validado:** `C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\homolog-igyupxczhczidfgtjiws-com13-20261119-165804Z` (`5` dumps `EXIT=0` + ensaio de restauração PG17 `13|2|4|4|9|5`).
- **19. Identificadores remotos efetivos (`apply_migration` exclusivo em `igyupxczhczidfgtjiws`):** `20261119201624` (`com13_aim_integrity_hardening`) e `20261119203504` (`com13_aim_weapon_catalog_classification`) — `8` migrações totais, zero duplicidades.
- **20. Testes Live HTTP / Auth / PostgREST / RLS / Concorrência / Realtime (`tests/live-com13-homolog.cjs`):**
  - **`45/45 PASS`**, **`0` falhas**, **`0` defeitos** (`LIVE_COM13_SUMMARY={"passed":45,"failed":0,"defectsCount":0,"defects":[]}`).
  - Cobertura live comprovada: `D1..D10` (`10/10`), `F1_1..F1_6` (`6/6`), `F2_1..F2_3` (`3/3`), `E1..E6` + `E_POST_TURN` + `E_SCOPED_1..5` + `E_LONG_GUN_MISMATCH` (`13/13`), `G2/G3/G4/G5/G8/G9/G10` (`6/6`), `H0..H4` Realtime 5 sessões (`gm1=15, pa=15, pb=15, gm2=0, out=0`, zero vazamento de `action_state`/`aimState`).
- **21. Testes Live Tauri Dev / WebView2 (`scratch/phase-i-tauri-homolog-com13.cjs`, exclusivo contra Homologação):**
  - Isolamento físico via CDP (`Network.setBlockedURLs` em Produção + `Fetch.fulfillRequest` em memória para `igyupxczhczidfgtjiws`): **`prodRequestsCount = 0`**, **`homologRequestsCount = 217`**, **`uncaughtExceptions = 0`**, **`defectsCount = 0`**.
  - **`I4_G6_NO_UNCONFIRMED_BONUS_ON_CONSUME_FAILURE`: PASS** (`applied=false, confirmed=false, status="unknown_network_outcome", totalBonus=0, aimStillActive=true`).
  - **`I5_G7_NO_DOUBLE_CONSUME_ON_CONCURRENT_SHOTS`: PASS** (`appliedCount=1, blockedCount=1, bonuses=[4,0], statuses=["confirmed","consume_in_flight"]`).
  - **`I8A_PLAYERB_SCOPE_AUTODETECT_IN_LIVE_WEBVIEW2`: PASS** (`cat="arma_longa", scope=true, playerSheets=0` — auto-detecção via ficha própria em WebView2 real!).
  - **`I8B_F1_ELEVATED_DISABLED_BEFORE_GM_AUTH`: PASS** (`elevDisabledBeforeGm=true`).
  - **`I8C_PLAYERB_SCOPED_ELEVATED_1D6_TO_1D8`: PASS** (GM autorizou elevação via RPC → WebView2 recebeu via Realtime e habilitou `#mesa-aim-elevated` → `1d6 +2 → 1d8 +2`).
  - **`I9_RELOAD_REHYDRATION_WEBVIEW2`: PASS**, **`I10_PT409_HANDLING_WEBVIEW2`: PASS** (`http409=1`), **`I11_XERIFE_6B_CREATURE_MODE_COMPAT`: PASS** (`Bandido 6B` `1d4 (1/5)`).
  - *(Nota: `consoleErr=8` registrados no console do WebView2 referem-se exclusivamente às injeções deliberadas de falha de rede/CORS do teste G6 e fechamento de WebSocket durante troca de contas em sessão única; `uncaught=0`.)*

---

## 22. Regressões Integradas (`10/10` Suítes Locais PASS)

- `tests/com03-com04-creature-mode.cjs`: **PASS (`25/25`)**
- `tests/com05-com06-initiative-budget.cjs`: **PASS (`28/28`)**
- `tests/com07-com08-controller-events.cjs`: **PASS (`23/23`)**
- `tests/com09-com12-reactions-ui.cjs`: **PASS (`31/31`)**
- `tests/com13-progressive-aim-ui.cjs`: **PASS (`43/43`, incluindo G7, F1 e I8A)**
- `tests/turn-tracker-ui.cjs`: **PASS (`28/28`)**
- `tests/mesa-6b.cjs`: **PASS**
- `tests/xerife-6b-ui.cjs`: **PASS (`39/39`)**
- `tests/xerife-6b-xer04-own-editor.cjs`: **PASS (`31/31`)**
- `tests/xerife-6b-xer05-instance-persistence.cjs`: **PASS (`10/10`)**
- `tests/xerife-6b-xer06-instance-combat.cjs`: **PASS (`32/32`)**

---

## 23–26. Limpeza, Riscos Residuais, Produção Preservada e Próximo Gate

- **23. Limpeza (Fase K):**
  - Credencial temporária local `os-com13-homolog-cfg.json`: **removida** (`TEMP_CFG_DELETED=true`).
  - Processos residuais WebView2/Tauri: **`0`**.
  - Contagens de dados em Homologação restauradas exatamente à linha de base: **`mesas = 2`**, **`membros_mesa = 4`**, **`fichas = 4`**, **`mesa_tokens = 9`**, **`residual_qa_mesas = 0`**.
  - **Contas QA reutilizadas sem criar novas (`auth.users = 20` inalterado):** as 5 contas confirmadas (`c1300001..c1300005`) do Pacote 11.1 foram reutilizadas com isolamento e permanecem (junto às 2 contas não confirmadas `23a136d8-...` e `aeed6374-...`, total 7 contas QA sem dados vinculados) registradas para remoção mediante autorização destrutiva separada em `auth.users`.
- **24. Riscos residuais (não bloqueantes, documentados):**
  1. Consumo server-side e rolagem client-side permanecem em passos independentes (sem transação distribuída de rolagem no banco); mitigado por `server-first`, bloqueio reentrante, marcador recuperável em `sessionStorage`, `idempotent_replay` e trilha em `auditLog` sem reembolso automático.
  2. Inventário plano sem chave estrangeira 1:1 `attachedWeaponId` quando o personagem carrega dois rifles equipados simultaneamente (contrato mínimo `scopeAttached`/`lunetaAcoplada` já suportado na arma para evolução futura).
  3. Sete contas QA órfãs em Homologação aguardando decisão de exclusão destrutiva separada.
- **25. Confirmação de Produção e Release `v1.4.7` preservadas:**
  - Produção (`jxxhdqoyblykqiiyptsp`) auditada somente leitura: **`20` migrações intactas**, encerrando em `20261119145851_com09_com12_reactions_and_opportunities` (**zero alterações**).
  - `main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, tag `v1.4.7`, `package.json`/`tauri.conf.json` em `1.4.7`, `latest.json` e Notion **100% preservados**; nenhum `git push`, merge, release ou início de COM-14.
- **26. Próximo gate recomendado:**
  - Solicitar autorização explícita do proprietário para: (a) **Preparação de Produção COM-13** (ensaio isolado de restauração do backup de Produção + aplicação sequencial das 3 migrações `20261119170000`, `20261119200000` e `20261119203000` + consolidação Git na branch `feature/com13-progressive-aim`) ou (b) decisão prévia sobre incluir COM-14 antes da próxima release pública (`1.4.8`) e eventual autorização para limpar as 7 contas QA órfãs em Homologação.
