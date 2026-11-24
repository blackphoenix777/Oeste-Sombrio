# COM-13 — Correção de Acoplamento Exclusivo de Lunetas, Desbloqueio da M4 (Opção A) e Re-homologação Controlada

**Data:** 20/11/2026  
**Projeto:** Oeste Sombrio 2.0 / Dark West  
**Pacote:** 11.3B + Execução Autorizada (Opção A)  
**Versão pública preservada:** `1.4.7` (`main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, tag `v1.4.7`)  
**Branch de desenvolvimento:** `feature/com13-progressive-aim`  
**Homologação (único ambiente remoto alterado):** `igyupxczhczidfgtjiws` (PostgreSQL `17.12`, agora com `9` migrações)  
**Produção (preservada e intocada):** `jxxhdqoyblykqiiyptsp` (PostgreSQL `17.11`, mantida com `20` migrações)  
**Classificação final:** **APROVADO EM RE-HOMOLOGAÇÃO — PRONTO PARA REEXAME DE PRONTIDÃO DE PRODUÇÃO (NÃO APLICADO EM PRODUÇÃO E NÃO PUBLICADO)**

---

## 1. Resumo Executivo

Os três bloqueadores identificados no Pacote 11.3 (`J02`, `J03` e `J10`) foram corrigidos integralmente sob a regra obrigatória definida pelo proprietário:

> *"Uma luneta pertence a uma única arma. Uma vez instalada, passa a ser um componente daquela arma e não pode ser transferida livremente entre equipamentos."*

Após o bloqueio operacional inicial da 4ª migração (`M4`) causado pelo cancelamento automático do prompt de confirmação MCP sobre `DROP TRIGGER IF EXISTS`, o proprietário aprovou formalmente a **Opção A** (`CREATE OR REPLACE TRIGGER` nativo do PostgreSQL 14–17, eliminando qualquer instrução `DROP` sem flexibilizar políticas de segurança do MCP). Em paralelo, a guarda do trigger em `public.fichas` foi endurecida com cláusula nativa `WHEN (current_user IN ('authenticated', 'anon'))`, eliminando completamente dependência de variáveis GUC (`set_config`) forjáveis por sessões autenticadas.

A M4 foi revalidada integralmente em PostgreSQL 17.12 isolado sobre a cópia restaurada da Produção (`15/15` suíte SQL/RLS + `5/5` corridas concorrentes + reaplicação idempotente + reuso de conexão/GUC spoof bloqueado + rollback completo e reaplicação `M1→M2→M3→M4`), aplicada legitimamente em **Homologação (`igyupxczhczidfgtjiws`)** via `supabase_mcp:apply_migration` (versão remota `20261120145258`), e validada ao vivo por:
- Suíte HTTP/Auth/PostgREST/RPC/RLS/Concorrência/Realtime (**`35/35 PASS`**, `0` defeitos, Realtime `5` sessões `gm1=6, pa=6, pb=6, gm2=0, out=0`);
- Execução real em **Tauri Dev / WebView2** contra Homologação com bloqueio físico CDP de Produção (**`prodRequestsCount = 0`**, `homologRequestsCount = 232`, `uncaughtExceptions = 0`, `T0–T11` 100% PASS);
- Bateria local (`46/46` sintaxe ESM, `54/54` verificações em `tests/com13-progressive-aim-ui.cjs`, **`11/11` suítes de regressão PASS**).

Produção (`jxxhdqoyblykqiiyptsp`), branch `main`, tag `v1.4.7`, manifestos públicos e os dados preexistentes de Homologação (incluindo as 7 contas QA documentadas) permaneceram preservados.

---

## 2. Causa Raiz do Bloqueio MCP Anterior e Correção Aprovada (Opção A)

1. **Diagnóstico do cancelamento anterior:** o servidor MCP hospedado da Supabase (`https://mcp.supabase.com/mcp`) classifica comandos contendo `DROP` (anteriormente `DROP TRIGGER IF EXISTS trg_validar_acoplamento_luneta_ficha ON public.fichas;`) como potencialmente destrutivos e solicita confirmação interativa via MCP Elicitation (`elicitation/create`). Como o cliente MCP do Antigravity não renderiza formulários de elicitation, a chamada era cancelada em ~0,4s sem chegar ao banco. As migrações M1, M2 e M3 não possuíam `DROP` e haviam sido aplicadas normalmente.
2. **Correção aplicada (Opção A):** substituição exclusiva de `DROP TRIGGER IF EXISTS ...; CREATE TRIGGER ...;` pela sintaxe padrão idempotente do PostgreSQL 14–17:
   ```sql
   CREATE OR REPLACE TRIGGER trg_validar_acoplamento_luneta_ficha
     BEFORE INSERT OR UPDATE ON public.fichas
     FOR EACH ROW
     WHEN (current_user IN ('authenticated', 'anon'))
     EXECUTE FUNCTION public.validar_integridade_acoplamento_luneta_ficha();
   ```
3. **Endurecimento adicional contra bypass por GUC:** removeu-se a leitura de `current_setting('app.com13_scope_binding_rpc', true)`. Como a cláusula `WHEN (current_user IN ('authenticated', 'anon'))` é avaliada no papel efetivo do chamador **antes** da entrada na função `SECURITY DEFINER`, nenhuma sessão `authenticated`/`anon` consegue forjar bypass via `set_config` (nem em erro, rollback ou reuso de conexão). Já a RPC autoritativa `gerenciar_acoplamento_luneta_ficha` (`SECURITY DEFINER`, executada como owner do schema) chama explicitamente `PERFORM public.validar_estrutura_vinculos_luneta(v_dados);` antes do `UPDATE public.fichas`.
4. **Verificação estática de M4:** `0` ocorrências da palavra-chave `DROP` em todo o arquivo `supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql`.
5. **Aplicação legítima:** `supabase_mcp:apply_migration` em `igyupxczhczidfgtjiws` retornou `{"success":true}` na primeira tentativa, sem uso de SQL Editor, sem `supabase db push` e sem alteração de configurações de segurança do MCP.

---

## 3. Inventário de Migrações e Integridade Criptográfica (SHA-256)

As três migrações anteriores permaneceram estritamente **inalteradas** (bit a bit):

| Ordem | Arquivo | Versão em Homologação | SHA-256 | Estado |
|---|---|---|---|---|
| M1 | `supabase/migrations/20261119170000_com13_progressive_aim.sql` | `20261119170417` | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` | Inalterada |
| M2 | `supabase/migrations/20261119200000_com13_aim_integrity_hardening.sql` | `20261119201624` | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` | Inalterada |
| M3 | `supabase/migrations/20261119203000_com13_aim_weapon_catalog_classification.sql` | `20261119203504` | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` | Inalterada |
| M4 (pré-Opção A) | `supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql` | *(não aplicada)* | `fb6a41e8effcc12b7c7767aa0fe32c262a83987046915d0b79109e400053c482` | Substituída |
| **M4 (atual — Opção A)** | `supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql` | **`20261120145258`** | **`5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024`** | **Aplicada em Homologação** |
| Rollback M4 | `database/com13-mira-progressiva/06-rollback-com13-scope-binding.sql` | *(script de rollback)* | `4e5c0d647325f42ab8677ac60f2081c2355efb1768973583e8d80ba6cc54c1a2` | Validado em PG17 |

**Compatibilidade com `v1.4.7`:** a assinatura externa de 17 parâmetros de `public.gerenciar_mira_combate` permanece 100% preservada; o cliente publicado `1.4.7` não sofre quebra de contrato.

---

## 4. Arquitetura Implementada (Backend + Frontend)

### 4.1 Contrato de Dados do Acoplamento Exclusivo 1:1
- **Vínculo bidirecional canônico:**
  - Na luneta individual (`qty = 1`): `attachedWeaponId`, `scopeBindingVersion = 1`, `scopeAttachedAt`, `scopeAttachedBy`.
  - Na arma de fogo longa individual (`qty = 1`): `installedScopeId`, `installedScopeName`.
- **Invariantes garantidas no servidor (`validar_estrutura_vinculos_luneta` + trigger + RPC):**
  - `I1`: uma luneta só pode estar vinculada a uma única arma.
  - `I2`: uma arma só pode possuir uma única luneta no ponto de acoplamento.
  - `I3/I4`: apenas `Luneta Aprimorada` válida pode ser instalada, e exclusivamente em arma de fogo longa elegível (`rifles`, `espingardas_de_repeticao`, `escopetas`, `armas_fogo_longas` ou equivalente legado verificado — nunca arcos, bestas, revólveres, pistolas, cano serrado, armas corpo a corpo, arremesso/estranhas ou `listId` falsificado).
  - `I5`: bloqueio de instalação e de descarte de arma com luneta durante combate ativo (`22023`).
  - `I8`: flags legadas soltas (`scopeAttached`, `lunetaAcoplada`) rejeitadas (`42501`); metadados autoritativos `_scopeBindingOps` e `_scopeBindingAudit` protegidos como somente leitura.
  - `I9`: integridade referencial absoluta; exclusão de um item vinculado sem o par é bloqueada (`42501`); somente exclusão conjunta do par fora de combate é permitida.
  - **Pilhas com `qty > 1` (`AC13`):** `gerenciar_acoplamento_luneta_ficha` separa automaticamente 1 unidade com novo UUID estável (`wp_*` / `sc_*`), impedindo multiplicação indevida do vínculo.
  - **Política fail-closed (`AC14`):** fichas legadas com `Luneta Aprimorada` solta/desacoplada nunca recebem `1d6` automaticamente; continuam operando normalmente na progressão padrão `1d4` até instalação explícita fora de combate.

### 4.2 Classificação Canônica de Armas (`classificar_arma_mira_combate` / `classifyWeaponForAim`)
- Auditoria do catálogo confirmou que `arcos_e_bestas.json` mistura armas à distância (`Arco Curto`, `Arco Longo`, `Besta`) com itens corpo a corpo (`Lança de Combate`, `Machado`, `Faca de Caça`, `alcance: "corpo-a-corpo"`).
- Ordem determinística aplicada igualmente em SQL e JS:
  1. Corpo a corpo (inclusive por `alcance` ou nome, bloqueando `listId` falsificado);
  2. Arcos e bestas (`aimCategory = 'arma_longa'`, `isRanged = true`, **`isLongFirearm = false`** — elegível para mira padrão `1d4`, nunca para luneta);
  3. Explosivos, arremesso e armas estranhas (`isLongFirearm = false`);
  4. Armas de fogo curtas (`revolveres`, `pistolas`, `Cano Serrado`, `isLongFirearm = false`);
  5. Armas de fogo longas oficiais (`isLongFirearm = true`);
  6. Fichas legadas sem `listId` (heurística conservadora); categorias/IDs desconhecidos são rejeitados.

### 4.3 Operação Controlada e Interface
- **Servidor:** `public.gerenciar_acoplamento_luneta_ficha(p_ficha_id, p_operacao, p_scope_item_id, p_weapon_item_id, p_op_id, p_reason)` com `FOR UPDATE` em `public.fichas` e `public.mesas`, idempotência estrita por `p_op_id` e trilha de auditoria. Operações `remove`/`uninstall`/`detach`/`transfer`/`reinstall` retornam `0A000` (*feature not supported*) conforme regra vigente do proprietário.
- **Inventário (`dist/js/inventoryUI.js`, `dist/js/rules/volumeRules.js`, `dist/style.css`):**
  - Badges explícitas `.inv-scope-bound-badge` (arma e luneta) e `.inv-scope-unbound-badge` (luneta disponível);
  - Controles de instalação controlada via `OS.installScopeOnWeapon` listando somente armas de fogo longas livres elegíveis (zero input texto livre para `attachedWeaponId`, zero botão de remoção livre);
  - Movimentação sincronizada entre arma e luneta acoplada; bloqueio de movimentação/remoção isolada da luneta instalada; bloqueio de empilhamento (`canMergeInventoryStacks`) de itens vinculados; bloqueio de descarte em combate ativo.
- **Turn Tracker / Combate (`dist/js/turnTracker.js`, `dist/js/rules/aimRules.js`, `dist/js/mesaScreen.js`):**
  - Remoção completa do checkbox forjável `#mesa-aim-has-scope`;
  - Inclusão de `#mesa-aim-weapon-select` (seleção explícita de arma equipada) + indicador somente leitura `#mesa-aim-scope-status[data-scope-active]`;
  - Validação estrita de `weaponId` tanto no controlador (`hasActiveAimForCombatant`, `consumeAndApplyActiveAimForRangedAttack`) quanto em `public.gerenciar_mira_combate` (`invest` e `consume`), bloqueando consumo cruzado entre armas (`J10`/`AC12`).

---

## 5. Backup Pré-Migração de Homologação

Executado antes da aplicação da M4, fora do repositório Git, com restrição NTFS ao usuário proprietário e manifesto `SHA256SUMS.txt`:

- **Diretório (Homologação pré-M4):** `C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\homolog-igyupxczhczidfgtjiws-com13-113b-20261120-141612Z` (`5/5` dumps PASS).
- **Backup de referência da Produção (Pacote 11.3, somente leitura):** `C:\Users\Stéfano\AppData\Local\OesteSombrio\backups\prod-jxxhdqoyblykqiiyptsp-com13-113-20261119-221239Z`.

---

## 6. Validação Isolada em PostgreSQL 17.12 (Sobre Cópia Real da Produção)

Executada via `node tests/com13-scope-binding-pg17-validation.cjs` em container isolado `postgres:17` (`--network none`, PostgreSQL `17.12`) após a edição da Opção A:

| Etapa | Resultado | Evidência |
|---|---|---|
| Restauração da cópia real de Produção + M1→M2→M3 | **PASS** | `mesas=6, fichas=12, usuarios=11` |
| Reprodução pré-M4 de `J02` e `J03` | **PASS** | `BEFORE_M4_REPRO_PASS: J02=true J03=true` |
| Aplicação limpa da M4 (Opção A, zero `DROP`) | **PASS** | `M4_APPLIED_PASS ms=577` |
| Reaplicação idempotente da M4 (`CREATE OR REPLACE TRIGGER`) | **PASS** | `M4_IDEMPOTENT_REAPPLY_PASS trigger=1` |
| Revalidação `J01`, `J02`, `J03` pós-M4 | **PASS** | `J01=true`, `J02=false`, `J03=false` |
| Suíte SQL/RLS (`tests/rls-com13-scope-binding.sql`) | **15/15 PASS** | `AC01–AC15`, `D01–D02`, `J01–J10`, `RULE08_09`, `SEC01`, `8c-guc` |
| Auditoria `pg_proc` + `pg_trigger` + zero SQL dinâmico | **PASS** | `9` procs (`search_path=""`, `has_dyn=false`, privilégio mínimo) + `1` trigger ativo |
| Concorrência real PG17 (`pg_advisory_lock`) | **5/5 PASS** | `AC09a (1/1)`, `AC09b (1/1)`, `AC09c (2/2)`, `Race D (1/1)`, `Race E (1/1)` |
| Reuso de conexão pós-erro/rollback + GUC spoof | **PASS** | `CONN_REUSE_AND_GUC_SPOOF_BLOCKED_PASS sqlstate=42501` |
| Rollback completo (`06 → 04 → 02`) + `COM-09..12` | **PASS** | `com13_procs=0, com13_trgs=0, mesas=6, fichas=12, usuarios=11`, `COM-09..12 6/6 PASS` |
| Reaplicação completa `M1→M2→M3→M4` + regressões SQL | **PASS** | `AC 15/15`, `COM-05..08 12/12`, `COM-09..12 6/6` |

---

## 7. Auditoria Remota Pós-M4 em Homologação (`igyupxczhczidfgtjiws`)

- **Migrações registradas (`list_migrations`):** `9` (sem duplicidade), encerrando em `20261120145258` (`com13_aim_scope_weapon_binding`).
- **Funções auditadas (`9/9` conformes):** `calcular_dado_mira_combate`, `classificar_arma_mira_combate`, `eh_item_luneta_aprimorada_mira`, `extrair_vinculos_luneta_ficha`, `gerenciar_acoplamento_luneta_ficha`, `gerenciar_mira_combate`, `inspecionar_equipamento_mira_combate`, `validar_estrutura_vinculos_luneta`, `validar_integridade_acoplamento_luneta_ficha`.
  - Todas com `search_path=""`, `has_dyn=false`, `public_exec=false`, `anon_exec=false`.
  - `authenticated` possui `EXECUTE` exclusivamente nas 2 RPCs públicas (`gerenciar_mira_combate` e `gerenciar_acoplamento_luneta_ficha`).
- **Trigger em `public.fichas`:** `trg_validar_acoplamento_luneta_ficha` (`enabled = 'O'`), definição confirmada com `WHEN ((CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name])))`.

---

## 8. Matriz de Re-homologação Live em Homologação (`igyupxczhczidfgtjiws`)

### 8.1 Suíte Live HTTP / Auth / PostgREST / RPC / RLS / Concorrência / Realtime
Executada via `node tests/live-com13-scope-binding-homolog.cjs`: **`35/35 PASS` (`defectsCount = 0`)**.

| Cenário / ID | Cobertura | Resultado | Evidência Live |
|---|---|---|---|
| `L00` | Autenticação de 5 sessões independentes (contas QA existentes) | **PASS** | `gm1`, `playera`, `playerb`, `gm2`, `outsider` |
| `SEC_LIVE_*` | `anon` (`401`), `outsider` (`42501`), `gm2` (`42501`), helper interno (`403`) | **PASS (4/4)** | Privilégio mínimo validado via PostgREST |
| `AC07` | `INSERT` forjado em `public.fichas` com vínculo | **PASS** | `42501` (trigger ativo via PostgREST) |
| `AC04 / J03` | Bloqueio de arco, besta, revólver, faca, arco com `listId='rifles'` e Luneta simples | **PASS (6/6)** | `HTTP 400 / 22023` |
| `AC01 / J01` | Instalação 1:1 válida (`sc-enh-1 → w-win-1`) + replay idempotente | **PASS (2/2)** | `HTTP 200`, `replay=true` |
| `AC02 / J02` | Bloqueio de reutilização da luneta instalada em 2ª arma (`w-rif-2`) | **PASS** | `22023` |
| `AC03` | Bloqueio de 2ª luneta na mesma arma (`w-win-1`) | **PASS** | `22023` |
| `RULE08` | Remoção/transferência via RPC bloqueada | **PASS** | `0A000` |
| `AC08` | Adulteração direta via `PATCH` PostgREST em `public.fichas` | **PASS** | `42501` |
| `AC05 / AC11` | Salvamento normal da ficha e recarga preservam vínculo 1:1 | **PASS** | `attached=w-win-1` |
| `AC13` | Pilhas `qty=2` individualizadas com UUID único | **PASS** | `newScope=sc_f39cb03af488499aaf5d87142a6e052b` |
| `AC09` | Concorrência HTTP paralela (mesma luneta → 2 armas) | **PASS** | `wins=1, rejs=1` |
| `AC06` | Instalação bloqueada durante combate ativo | **PASS** | `22023` |
| `J02 / J03` (combate) | `invest` com `hasScope=true` em Arco Longo e 2º rifle desvinculado | **PASS (2/2)** | `22023` |
| `F1 + J01` (combate) | GM autoriza elevação → `Winchester` vinculada inicia em `1d6 +2` | **PASS (2/2)** | `status=200`, `die=d6` |
| `J10 / AC12` | Consumo cruzado com Arco Longo e 2º rifle rejeitado | **PASS (2/2)** | `22023` |
| `PT409` | Conflito de versão de combate | **PASS** | `HTTP 409 / PT409` |
| `G6 / G7` | Duplo `consume` HTTP paralelo | **PASS** | `wins=1, rejs=1` |
| `AC14` | Ficha legada com luneta desacoplada: `hasScope=true` negado (`22023`), `1d4` padrão ok | **PASS (2/2)** | `22023` / `die=d4` |
| `PRIVACY` | `obter_combate_publico` omite `action_state` de outro jogador | **PASS** | `hasActionState=false` |
| `REALTIME` | 5 sessões inscritas em `mesa_combate_sinais` | **PASS** | `gm1=6, pa=6, pb=6, gm2=0, out=0` |

### 8.2 Validação Live em Tauri Dev / WebView2 contra Homologação
Executada via `phase-l-tauri-homolog-113b.cjs` com `Network.setBlockedURLs` bloqueando fisicamente `jxxhdqoyblykqiiyptsp.supabase.co` e injeção em memória de `supabaseConfig.js` para `igyupxczhczidfgtjiws.supabase.co` (sem modificar arquivos versionados):

- **`T0–T1`**: Boot Tauri real (`tauri=true`), login Player A em Homologação, **`prodReq=0`**.
- **`T2`**: Abertura da ficha própria no inventário antes do combate: `.inv-scope-unbound-badge` visível, zero campo texto livre para `attachedWeaponId`, `eligibleLongFirearms = ["w-win-ta", "w-rif-ta"]` (excluindo `Arco Longo` e `Revólver Colt`).
- **`T3`**: Instalação controlada `sc-enh-ta → w-win-ta` via `OS.installScopeOnWeapon` (RPC real em Homologação): vínculo gravado, badges `"🔭 Luneta Aprimorada"` e `"🔭 Instalada em: Winchester"` exibidas, `removeButtons = 0`.
- **`T4`**: Reload completo da WebView2 confirma persistência do vínculo `sc-enh-ta ↔ w-win-ta`.
- **`T5`**: Turn Tracker confirma remoção de `#mesa-aim-has-scope`, `#mesa-aim-elevated` bloqueado antes da autorização do Xerife, e alternância em `#mesa-aim-weapon-select`:
  - `Winchester` (`w-win-ta`): `data-scope-active="true"` (`"🔭 Luneta instalada (Luneta Aprimorada · inicia 1d6)"`);
  - `Springfield` (`w-rif-ta`, **J02**): `data-scope-active="false"` (`"Sem luneta instalada nesta arma (inicia 1d4)"`);
  - `Arco Longo` (`w-bow-ta`, **J03**): `data-scope-active="false"` (`"Sem luneta (arco/besta · inicia 1d4)"`).
- **`T6`**: Xerife autoriza posição elevada → Realtime habilita `#mesa-aim-elevated` → Player A investe 2 ações com `Winchester` → `1d6 +2` → `1d8 +2`.
- **`T7`**: Consumo cruzado com `Arco Longo` e `Springfield` (**J10/AC12**) bloqueado (`bowApplied=false, rif2Applied=false, bonus=0`, mira em `w-win-ta` preservada).
- **`T8`**: Simulação de falha HTTP 500 no `consume` (**G6** → `applied=false, bonus=0`, mira preservada) + 2 disparos simultâneos (**G7** → `g7Wins=1, g7Blocks=1`).
- **`T9`**: Mira padrão `1d4` com `Arco Longo` (**D02**) + reload/reidratação (`1d4 (1/5)`, `hasScope=false`) + conflito `PT409` (`http409=1`).
- **`T10`**: `I8A` validado em Player B (`selected=w-car-tb`, `scopeActive=true`, `playerSheetsLen=0`).
- **`T11`**: Compatibilidade Xerife 6B (`creature_mode`, `Bandido 6B` → `1d4 (1/5)`).
- **Telemetria de isolamento e estabilidade:** `prodRequestsCount = 0`, `homologRequestsCount = 232`, `uncaughtExceptions = 0`, `com13ConsoleErrors = 0`.
  - *Observação transparente:* ao abrir a aba de inventário sob `npm run tauri dev`, o carregador pré-existente `equipCatalog.js` (não modificado no Pacote 11/11.3B) emitiu `10` logs de fallback `[equipCatalog] SyntaxError: Unexpected token '<'` ao sondar caminhos relativos no servidor de desenvolvimento, sem exceção não tratada nem impacto funcional na ficha ou na COM-13.

---

## 9. Bateria Local de Sintaxe e Regressões

- **Sintaxe ESM (`dist/js/**/*.js`):** `ESM_SYNTAX_PASS=46` (`46/46`).
- **Suíte COM-13 UI + regras puras (`tests/com13-progressive-aim-ui.cjs`):** **`54/54 PASS`**.
- **Suítes de regressão locais (`11/11 PASS`):**
  1. `tests/com13-progressive-aim-ui.cjs` (`54` verificações)
  2. `tests/com09-com12-reactions-ui.cjs` (`31` verificações)
  3. `tests/com07-com08-controller-events.cjs`
  4. `tests/com05-com06-initiative-budget.cjs`
  5. `tests/com03-com04-creature-mode.cjs`
  6. `tests/turn-tracker-ui.cjs`
  7. `tests/token-initiative.cjs`
  8. `tests/gm-tools-ui.cjs`
  9. `tests/xerife-6b-ui.cjs`
  10. `tests/mesa-6b.cjs`
  11. `tests/mesa-p0-interactions.cjs` (`33` verificações)

---

## 10. Limpeza, Integridade de Homologação, Preservação de Produção e Estado Git

- **Limpeza pós-testes em Homologação (`igyupxczhczidfgtjiws`):**
  - Todas as mesas, tokens e fichas sintéticos criados durante o Pacote 11.3B foram removidos pelas sessões autenticadas.
  - Contagens restauradas exatamente ao baseline pré-M4: `auth_users=20`, `usuarios=20`, `mesas=2`, `membros_mesa=4`, `fichas=4` (todas preexistentes de `16/11`–`18/11/2026`), `mesa_tokens=9`, `combates_ativos=0`, `qa_mesas_residuais=0`.
  - As 7 contas QA preexistentes (incluindo `c1300001..c1300005`) foram preservadas sem criação de novas contas; as senhas efêmeras utilizadas exclusivamente nas 5 contas `c1300001..c1300005` durante a Fase L foram imediatamente rotacionadas para valores aleatórios descartados ao término dos testes.
  - Arquivo temporário `%TEMP%\os-com13-homolog-cfg.json` excluído (`CFG_EXISTS_AFTER_DELETE=False`) e `0` processos residuais (`DarkWest`/`oeste-sombrio`/`tauri`/`cargo`).
- **Preservação de Produção (`jxxhdqoyblykqiiyptsp`):**
  - Verificada em modo somente leitura via `list_migrations`: exatamente **`20` migrações** (última `20261119145851 com09_com12_reactions_and_opportunities`), zero escrita e zero tráfego oriundo dos testes (`prodRequestsCount=0`).
- **Estado Git e versionamento:**
  - Branch atual: `feature/com13-progressive-aim` (alterações do Pacote 11.3B mantidas localmente sem `git push`).
  - `main === origin/main === 7b9ab3554e27bdde789b00c00e19e07e2fe82e33`; tag `v1.4.7` preservada; `package.json` e `src-tauri/tauri.conf.json` mantidos em `1.4.7`.
  - Nenhum merge em `main`, nenhum push, nenhuma tag/release `1.4.8`, nenhuma alteração em `latest.json` ou Notion.

---

## 11. Pendências Funcionais e Riscos Residuais

1. **Regra oficial de remoção/desinstalação/transferência de luneta (pendência de produto):** permanece intencionalmente bloqueada (`0A000` na RPC e `42501` no trigger) até o proprietário definir o procedimento oficial (custo, ferramentas, teste de ofício/armeiro ou autorização do Xerife).
2. **Inventários legados em Produção:** jogadores que já possuam `Luneta Aprimorada` solta no inventário não receberão `1d6` automaticamente após a futura implantação (política fail-closed `AC14`); precisarão executar uma única vez a instalação controlada na arma de fogo longa desejada fora de combate.
3. **Log `[equipCatalog]` sob `tauri dev`:** ruído pré-existente de resolução de caminho do catálogo sob o servidor dev (sem relação com COM-13 e sem exceções não tratadas); deve ser conferido na etapa de build de produção quando autorizada.

---

## 12. Classificação Final e Próximo Gate Recomendado

- **Classificação final do Pacote 11.3B:** **APROVADO EM RE-HOMOLOGAÇÃO CONTROLADA** (todos os defeitos bloqueadores `J02`, `J03` e `J10` eliminados e comprovados em PostgreSQL 17, Homologação live e Tauri Dev / WebView2).
- **Próxima etapa recomendada (requer autorização explícita do proprietário):** executar um novo gate de **Preparação de Produção consolidada (4 migrações M1–M4 + consolidação Git local)** e, após aprovação, autorizar separadamente a implantação em Produção (`jxxhdqoyblykqiiyptsp`) e o empacotamento da versão `1.4.8`.
