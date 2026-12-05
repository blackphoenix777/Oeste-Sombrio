# COM-13 — Mira Progressiva: Auditoria, Implementação Local e Gate de Homologação

**Projeto:** Oeste Sombrio 2.0 / Dark West  
**Data (UTC):** `2026-11-19T16:50:00Z`  
**Branch local:** `feature/com13-progressive-aim` (a partir de `main` = `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, v1.4.7 preservada)  
**Classificação Final:** **`APROVADO PARA SOLICITAR HOMOLOGAÇÃO`**

---

## 1. Estado Inicial da Versão 1.4.7

- `main` = `origin/main` = `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`.
- Tag pública anotada `v1.4.7` apontando para o commit de release `d038aec073a8b02c23c32aac55ea8db78f486520` (objeto `a0371e977d869d60322da5f98dee313396125f1a`).
- Versão pública do aplicativo: `1.4.7` (preservada sem bump, sem build público e sem modificação de `latest.json`).
- Banco de Produção (`jxxhdqoyblykqiiyptsp`) e Homologação (`igyupxczhczidfgtjiws`) **não modificados**.

---

## 2. Resultado da Observação Pós-Publicação 1.4.7 (Fase A — Gate A)

- **GitHub Release `v1.4.7` (ID `451569480`):** única release para `v1.4.7` (`v147_count = 1`), marcada como `latest`, `draft = false`, `prerelease = false`.
- **Integridade pública HTTPS (sem autenticação):**
  - `latest.json`: HTTP `200`, SHA-256 `9119f79d70187495db65951c197a2dc20620bc22e73bb31e477c74378f908c4c` (`MATCH`).
  - `Dark.West.Character.Sheet_1.4.7_x64-setup.exe`: HTTP `200`, `5.585.243` bytes, SHA-256 `cc6ada86c8ef5af8d2d0a5d50addd42a9a183ecefd2866843b9b9dc6a7858634` (`MATCH`).
  - `Dark.West.Character.Sheet_1.4.7_x64-setup.exe.sig`: HTTP `200`, SHA-256 `b4c47aae647dd11d26da3f7107f2f227a362119278ea66cb3b5547356bde2526` (`MATCH`).
  - **Minisign Ed25519 (`F08EB962D585140A`):** payload e `trusted comment` verificados (`PASS`).
- **Produção Supabase (`jxxhdqoyblykqiiyptsp`, somente leitura):**
  - Probes públicos HTTP: `6/6 PASS` (`/auth/v1/health` HTTP `200` `GoTrue v2.198.0`, `GET /rest/v1/mesas` protegido por RLS `[]`, `401 / 42501` para `anon` em `gerenciar_reacao_combate`, `calcular_fase_turno_combate`, `obter_combate_publico` e `ler_6b_instancia`).
  - `get_advisors(health)`: `0` alertas.
  - `get_advisors(security)`: sem novos alertas críticos em relação à linha de base 10A (`anon_secdef = 5`, `auth_secdef = 20`).
  - `query_logs` (a partir de `2026-11-19T14:50:00Z`): `55` registros (`20` `postgres_logs`, `18` `edge_logs`, `14` `postgrest_logs`, `3` `pgbouncer_logs`) com `0` erros/fatals/panics/500. *(Observação honesta: ausência de erros em janela curta de baixo tráfego não prova ausência absoluta de problemas em campo.)*
- **Ressalvas herdadas da 1.4.7 mantidas:** updater ponta a ponta `1.4.6 → 1.4.7` dispensado formalmente pelo proprietário e ausência de assinatura Windows Authenticode (SmartScreen).
- **Decisão Gate A:** **APROVADO** — nenhum bloqueador crítico identificado na v1.4.7.

---

## 3. Fontes Oficiais das Regras Consultadas

1. `dist/data/regras/regras_combate.json` (seções `estrutura_do_turno.regras_de_mira_ataques_a_distancia`, `modificadores_de_combate.mirar`, `combate_tatico.altitude_e_posicionamento`).
2. `Oeste Sombrio 2.0 — Livreto de Bolso (Regras Principais).pdf` (p. 1 — Glossário/Explosão; p. 5 — Opções Táticas de Combate: Mirar, Cálculo de Ataque).
3. `dist/data/equip/equipamentos/equipamentos_comuns.json` (itens `Luneta`, `Luneta Aprimorada` e `Periscópio`).
4. Registros somente leitura do planejamento no Notion (`Oeste Sombrio 2.0 — Planejamento e especificações`, `COM-13`, `COM-14`), derivados de `Roadmap_Estrategico_Oeste_Sombrio_2_0_v1_1.docx`.

*(Nota de transparência: os arquivos `.docx` brutos `OESTE SOMBRIO 2.0.docx` e `Roadmap_Estrategico_Oeste_Sombrio_2_0_v1_1.docx` não estão presentes no disco local; as regras foram auditadas diretamente nos JSONs oficiais do repositório, no PDF oficial do Livreto de Bolso e nas decisões registradas no Notion.)*

---

## 4. Divergências Encontradas e Resolvidas

1. **Progressão com 2 ações (`1d8` vs `1d6`):** erro de digitação histórico já resolvido em decisão aprovada do planejamento; aplicada estritamente a tabela consolidada **`1→1d4, 2→1d6, 3→1d8, 4→1d10, 5→1d12`** (máx. 5 ações / `1d12`).
2. **Luneta simples vs Luneta Aprimorada (`equipamentos_comuns.json` vs `regras_combate.json` / Livreto p. 5):**
   - `regras_combate.json:85` e Livreto p. 5 afirmam que uma **luneta acoplada a uma arma longa** inicia a mira em `1d6` em vez de `1d4`.
   - `equipamentos_comuns.json:544-553` distingue `Luneta` ($7, texto menciona `1d4`, sem mencionar acoplamento) de `Luneta Aprimorada` ($80, explicitamente acoplável a arma de fogo longa, inicia em `1d6` e sobe 1 categoria por ação até `1d12`).
   - **Tratamento conservador adotado (sem improvisar):** `Luneta Aprimorada` (ou flag `scopeAttached`/`lunetaAcoplada`) ativa automaticamente `hasScope = true` para `arma_longa` (`1d6 → 1d8 → 1d10 → 1d12`, máx. 4 ações). Para `Luneta` simples, o motor não força `1d6` silenciosamente, exibe nota explicativa da nuance e permite ativação explícita de `"Luneta acoplada"` na barra caso a mesa aplique a regra simplificada do Livreto.
3. **Alvo fixo obrigatório:** as fontes oficiais não exigem travamento obrigatório de alvo único para acumular mira em COM-13; `targetTokenId` foi incluído como campo **opcional** no contrato (validado contra mapa e visibilidade quando informado), preparado para futuras COM-14/COM-18.

---

## 5. Contrato Funcional da Mira (COM-13)

Persistido autoritativamente em `public.mesas.combate_ativo->'ordem'[*]->'action_state'->'aimState'`:

- `combatantId` (`uuid`), `mesaId` (`uuid`), `combateId` (`uuid`), `round` (`int`), `turnPhase` (`"active_turn"` no investimento).
- `status`: `"idle" | "active" | "consumed" | "cleared" | "interrupted"` (`"interrupted"` reservado para COM-14).
- `actionsInvested` (`0..5` padrão; `0..4` com luneta acoplada em arma longa), `maxActions` (`5` ou `4`), `aimDie` (`"d4"|"d6"|"d8"|"d10"|"d12"|null`), `dieSides`, `atMax`, `nextActionCost`, `nextAimDie`.
- `weaponCategory` (`"arma_curta" | "arma_longa"`), `weaponId`, `weaponName`, `hasScope` (`boolean`), `elevatedPosition` (`boolean`), `elevationBonus` (`0` ou `2` somente para `arma_longa` com `actionsInvested >= 1`).
- `targetTokenId` (`uuid | null`), `lastOpId`, `consumedByOpId`, `consumedRollMeta`.
- Extensibilidade COM-14 (inativa em COM-13): `persistAcrossTurns: false`, `interruptionReason: null`, `interruptedAt: null`.

**Invariantes garantidos no servidor e no motor puro:** saldo nunca negativo; operação idempotente por `p_op_id` sem dupla cobrança; isolamento por `auth.uid()` e mesa; iniciativa nunca alterada pela mira; zero concessão de ações extras; teto absoluto `1d12` (`5` ações padrão / `4` com luneta acoplada em arma longa); `aimState` nunca vazado para outros jogadores via `obter_combate_publico`.

---

## 6. Arquivos Criados ou Alterados

### Criados
- `dist/js/rules/aimRules.js` — módulo puro do Rules Engine para COM-13 (sem DOM/Supabase/Realtime).
- `supabase/migrations/20261119170000_com13_progressive_aim.sql` — migração SQL **exclusivamente local** (`SHA-256: c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c`).
- `database/com13-mira-progressiva/02-rollback-com13.sql` — rollback controlado (`SHA-256: 4cedc0cc8877bf47cd7213988ea7e4cbf45598982c4902ca6838507a9908211a`).
- `database/com13-mira-progressiva/01-auditoria-implementacao-e-gate-homologacao.md` — este relatório.
- `tests/com13-progressive-aim-ui.cjs` — suíte unitária pura + auditoria estática SQL + UI Chrome headless (40 verificações).
- `tests/rls-com13-progressive-aim.sql` — suíte transacional RLS/segurança/progressão/idempotência/sigilo (14 verificações).
- `tests/com13-pg17-validation.cjs` — orquestrador PostgreSQL 17 descartável (Docker `--network none`) com regressões, `pg_proc`, concorrência real e rollback/reaplicação.

### Alterados
- `dist/js/rules/index.js` — reexportação de `aimRules.js`.
- `dist/js/mesaScreen.js` — exposição segura (`typeof` guarded) de `aimRules.js` em `OS.*` + aplicação de mira ativa nas rolagens à distância de `executeCreatureAttackRoll` / `OS.rollPlayerPopupAttack`.
- `dist/js/turnTracker.js` — `executeAimControllerMutation`, novos métodos em `OS.combatActionController` (`getAimState`, `evaluateAim`, `investAim`, `consumeAim`, `clearAim`, `applyActiveAimToRangedAttackRoll`) e bloco integrado **Mira Progressiva** dentro de `#mesa-tracker-action-bar`.
- `dist/js/inventoryUI.js` — aplicação automática do dado de mira em `OS.finishWeaponRoll` para armas à distância quando há mira ativa em combate.
- `dist/style.css` — estilos `.mesa-aim-*` harmonizados com a barra contextual COM-12.

---

## 7. Integração com COM-08 e COM-12

- **Orçamento único (COM-08):** `public.gerenciar_mira_combate('invest')` debita `1` ação diretamente em `action_state.ledger` (`actionType: 'mirar'`, `status: 'committed'`, `cost: 1`) sob o mesmo lock `SELECT ... FROM public.mesas WHERE id = p_mesa_id FOR UPDATE`, atualizando os mesmos contadores `spentActions`, `availableActions`, `version` e `combate_ativo.versao`. Nenhum segundo orçamento foi criado.
- **Barra contextual única (COM-12):** a seção `#mesa-action-bar-aim-box` vive dentro de `#mesa-tracker-action-bar`, exibe contadores somente leitura (zero `<input type="number">`), passos visuais (`1·d4..5·d12` ou `1·d6..4·d12`), próximo custo, bloqueios explícitos e botão `Encerrar Mira`.
- **Sincronização Realtime:** reutiliza `public.mesa_combate_sinais` e `public.obter_combate_publico` sem criar canal Realtime paralelo.

---

## 8. Regras de Luneta e Posição Elevada

- **Sem luneta acoplada (ou em `arma_curta`):** `1→1d4`, `2→1d6`, `3→1d8`, `4→1d10`, `5→1d12` (teto 5 ações; 6ª bloqueada).
- **Com luneta acoplada em `arma_longa`:** `1→1d6`, `2→1d8`, `3→1d10`, `4→1d12` (teto 4 ações; 5ª bloqueada).
- **Arma curta com flag `hasScope` ou `elevatedPosition`:** ambos são ignorados de forma determinística tanto no Rules Engine quanto no SQL (`arma_curta` nunca inicia em `d6` nem recebe `+2`).
- **Posição elevada em `arma_longa`:** concede `+2` fixo ao dado de mira apenas quando `actionsInvested >= 1`.

---

## 9. Tratamento da Próxima Rolagem

- O dado de mira **é rolado e somado ao resultado do ataque à distância** (`Perícia + Dano da Arma + Valores do 6B + Dado de Mira [+2 elevado]`).
- **Sem explosão:** conforme regra oficial (*apenas o Dado de Perícia explode*), `rollAimBonusDie` nunca explode mesmo obtendo o valor máximo (`12` em `1d12` soma `12`).
- **Consumo:** ao aplicar em ataque à distância elegível (`arma_curta` ou `arma_longa`, respeitando trava de arma longa quando houver luneta/elevação), o controlador dispara `consumeAim` de forma idempotente, marcando `status = 'consumed'` sem cobrar ação extra.
- **Ataques corpo a corpo (`corpo_a_corpo` / desarmado):** nunca recebem nem consomem o bônus de mira.

---

## 10. Segurança e Permissões

Auditoria executada em PostgreSQL 17.12 descartável (`pg_proc` + `tests/rls-com13-progressive-aim.sql`):

- `public.gerenciar_mira_combate`: `SECURITY DEFINER`, `SET search_path = ''`, `anon = false`, `PUBLIC = false`, `authenticated = true`, zero SQL dinâmico (`EXECUTE`), lock `FOR UPDATE`, validação estrita de `auth.uid()`, vínculo na mesa, posse do token (ou Xerife), visibilidade do alvo, fase `active_turn`, teto `1d12`, saldo disponível, idempotência e concorrência `PT409`.
- `public.calcular_dado_mira_combate`: `IMMUTABLE`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC, anon, authenticated` (helper puramente interno).
- **Sigilo:** `obter_combate_publico` remove `action_state` (e portanto `aimState`) de combatentes alheios para jogadores; confirmado em teste real no PG17 (`T11_privacy_isolation_no_leak`) e no navegador (`T25`).

---

## 11. Alterações SQL Locais

- Arquivo único aditivo e retrocompatível: `supabase/migrations/20261119170000_com13_progressive_aim.sql`.
- **Nenhuma tabela nova**, **nenhuma coluna nova**, **nenhuma alteração destrutiva** em RPCs da v1.4.7 (`gerenciar_combate`, `gerenciar_acao_combate`, `gerenciar_reacao_combate`, `obter_combate_publico` permanecem 100% preservadas).
- Rollback testado em PG17: `database/com13-mira-progressiva/02-rollback-com13.sql` remove exclusivamente as 2 novas funções com `0` impacto colateral nas suítes COM-09/12, seguido de reaplicação limpa `14/14 PASS`.
- **Status remoto:** **NÃO aplicada** em Homologação nem em Produção.

---

## 12. Testes Executados

| Suíte | Ambiente | Resultado |
| --- | --- | --- |
| Sintaxe ESM (`dist/js/**/*.js`) | Node 24 (`--input-type=module --check`) | **`46/46 PASS`** |
| `tests/com13-progressive-aim-ui.cjs` | Node puro + Chrome headless | **Regras puras + SQL audit `PASS` + `40/40 PASS`** |
| `tests/com13-pg17-validation.cjs` | PostgreSQL 17.12 Docker (`--network none`) | **`COM13_PG17_ALL_PASS=true`** (`RLS COM-05..08=12`, `COM-09..12=6`, `COM-13=14`, `pg_proc PASS`, 2 corridas reais `PASS`, rollback+reapply `PASS`) |

---

## 13. Resultados de Concorrência e Idempotência (PG17 Real)

- **Corrida 1 — 2 conexões simultâneas disputando a ÚLTIMA ação disponível** (barreira `pg_advisory_lock`, `initialBudget = 1`): exatamente **1 vencedora** (`availableActions = 0`, `aimDie = d4`, `spentActions = 1`) e **1 rejeitada** (`SQLSTATE 22023`), saldo nunca negativo.
- **Corrida 2 — 2 conexões simultâneas com o MESMO `p_op_id` (`consume`):** **2/2 OK** via replay idempotente, transição única de estado (`status = 'consumed'`, `spentActions = 1`).
- **Conflito de versão (`PT409`):** validado em PG17 (`T14`) e no cliente (`T17`), disparando reload seguro do servidor sem retry automático.

---

## 14. Resultados Tauri Dev (Fase I)

Executado via `npm run tauri dev` em perfil WebView2 descartável controlado por CDP (sem apontar para Produção; mock in-memory para RPCs):

- Inicialização: `PASS` (`version = 1.4.7`, `origin = http://127.0.0.1:1430`).
- Turn Tracker, Barra Contextual e Bloco de Mira: visíveis e sem inputs numéricos editáveis (`noNumberInputs = true`).
- Progressão interativa via cliques: `1d4 (1/5)` → `1d6 (2/5)` → `1d8 (3/5)`, debitando saldo `3 → 2 → 1 → 0`.
- Bloqueio em saldo zero: botão desabilitado com mensagem `"Saldo de ações insuficiente (disponível: 0, custo: 1 ação)."`.
- Compatibilidade Xerife 6B: confirmada (`getCreature6BDisplayInfo`, `validateAndProjectOwn6BInstanceCommand`, `refreshInstanceOwn6B`).
- Exceções não tratadas: **`0`**.

---

## 15. Regressões Executadas

Todas as `10/10` suítes locais executadas e aprovadas (`EXIT=0`) — após corrigir um guard `typeof` em `dist/js/mesaScreen.js` capturado por `turn-tracker-ui.cjs` e `mesa-6b.cjs`:

- `tests/com05-com06-initiative-budget.cjs`: `PASS` (`28` verificações + Node puro)
- `tests/com07-com08-controller-events.cjs`: `PASS` (`23` verificações + Node puro)
- `tests/com09-com12-reactions-ui.cjs`: `PASS` (`31` verificações + Node puro)
- `tests/com13-progressive-aim-ui.cjs`: `PASS` (`40` verificações + Node puro)
- `tests/turn-tracker-ui.cjs`: `PASS` (`28` verificações)
- `tests/mesa-6b.cjs`: `PASS`
- `tests/xerife-6b-ui.cjs`: `PASS` (`39` verificações)
- `tests/xerife-6b-xer04-own-editor.cjs`: `PASS` (`31` verificações)
- `tests/xerife-6b-xer05-instance-persistence.cjs`: `PASS` (`10` verificações)
- `tests/xerife-6b-xer06-instance-combat.cjs`: `PASS` (`32` verificações)
- Regressões SQL PG17: `rls-com05-com08-combat-actions.sql` (`12/12 PASS`) e `rls-com09-com12-reactions.sql` (`6/6 PASS`).

---

## 16. Limitações Relacionadas à COM-14 (Fronteira Preservada)

- **Não implementado neste pacote (escopo de COM-14):**
  - Persistência automática da mira entre turnos/rodadas (na virada de rodada, `criar_action_state_combate` reinicia o `action_state` da rodada seguinte).
  - Interrupção automática por movimento, ataque sofrido ou perda de linha de visão.
- O contrato `aimState` já traz `persistAcrossTurns`, `interruptionReason`, `interruptedAt` e status `"interrupted"` prontos para evolução limpa em COM-14.

---

## 17. Riscos Residuais

1. **Divergência documental `Luneta` vs `Luneta Aprimorada`:** tratada conservadoramente (auto-detecção para `Luneta Aprimorada` e opção manual explícita para `Luneta` acoplada em arma longa); confirmar em homologação se a mesa deseja que `Luneta` simples também ative `1d6` automaticamente.
2. **Consumo assíncrono de mira após rolagem:** ao rolar arma equipada no cliente, o bônus é aplicado imediatamente na rolagem e `consumeAim` é enviado de forma idempotente ao servidor; em falha de rede momentânea, a barra contextual continuará exibindo a mira até o reenvio/reconciliação autoritativa (homologação live validará a latência real no Supabase).
3. **Homologação live pendente:** a migração `20261119170000_com13_progressive_aim.sql` foi validada em PostgreSQL 17.12 descartável, mas ainda não foi aplicada nem testada via PostgREST/Realtime real em Homologação (`igyupxczhczidfgtjiws`).

---

## 18. Próximo Gate Recomendado

**Solicitar autorização explícita do proprietário para Homologação Controlada da COM-13 em `igyupxczhczidfgtjiws`:**
1. Backup pré-aplicação de Homologação e aplicação controlada exclusivamente de `20261119170000_com13_progressive_aim.sql` (SHA-256 `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c`).
2. Bateria live (HTTP/PostgREST, Auth real, RLS, PT409, Realtime entre Jogador A, Jogador B e Xerife, Tauri Dev conectado à Homologação).
3. Somente após aprovação da Homologação, avaliar preparação de Produção e futura decisão sobre incluir COM-14 antes da próxima release pública.
