# COM-13 — Pacote 11.3C — Auditoria estática e consolidação Git

**24/11/2026 · BLOQUEADO.** A consolidação local registrou o candidato auditado. A M4 introduz uma incompatibilidade de salvamento com a versão pública 1.4.7 e deixa lacunas na proteção do vínculo em caminhos de escrita de fichas.

## Estado Git

| Referência | Início | Fim |
| --- | --- | --- |
| Branch | `feature/com13-progressive-aim` | `feature/com13-progressive-aim` |
| HEAD | `5d55a25cb01abd67f193506f47f0b0a66e3ba2ca` | Commit deste relatório, filho direto de `76eecb809b8622cb5bb46124983d2a8c7037b08e` |
| `main` e `origin/main` locais | `7b9ab3554e27bdde789b00c00e19e07e2fe82e33` | Mesmo commit |
| `v1.4.7^{commit}` | `d038aec073a8b02c23c32aac55ea8db78f486520` | Mesmo commit |
| Working tree e índice | 8 rastreados marcados como modificados, 39 arquivos não rastreados, índice sem alterações staged | `src-tauri/Cargo.toml` segue sinalizado pelo Git, com blob bruto e normalizado idênticos ao índice. 33 não rastreados preexistentes, índice sem alterações staged |

O manifesto público retornou HTTP 200 e declarou `1.4.7` em 24/11/2026. Atos Git deste pacote se limitaram à branch de trabalho e ao índice local. O projeto reteve a versão `1.4.7`. [Manifesto público do Oeste Sombrio](https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json)

Os quatro commits COM-13 anteriores eram `7c99332` (funcionalidade), `29ba215` (M1–M3), `72ee3a3` (testes) e `5d55a25` (relatórios e reversão). A consolidação 11.3C criou:

- `e23f929b2580e4fe845c0168247055e79c1d4b0f`, implementação do acoplamento em seis arquivos do frontend, M4 e rollback correspondente. Esses arquivos formam uma única atualização local.
- `76eecb809b8622cb5bb46124983d2a8c7037b08e`, quatro arquivos de testes e relatório histórico 11.3B.
- `docs(com13): record 11.3C readiness audit`, cujo único arquivo é este relatório. O identificador pode ser obtido com `git log -1 --format=%H -- database/com13-mira-progressiva/07-prontidao-final-producao-com13.md`.

A busca direcionada nos arquivos candidatos não encontrou chaves privadas, tokens reconhecíveis ou strings de conexão com credencial embutida. Os testes live recebem configuração externa. `supabase/.temp/`, arquivos de pacotes antigos, backups e o sinal do `Cargo.toml` ficaram fora da consolidação. Os arquivos SQL e de código passaram na checagem de whitespace do diff staged correspondente.

## SHA-256 e dependências

| Migração | SHA-256 conferido |
| --- | --- |
| M1 · `20261119170000_com13_progressive_aim.sql` | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` |
| M2 · `20261119200000_com13_aim_integrity_hardening.sql` | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` |
| M3 · `20261119203000_com13_aim_weapon_catalog_classification.sql` | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` |
| M4 · `20261119210000_com13_aim_scope_weapon_binding.sql` | `5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024` |

M1 introduz `calcular_dado_mira_combate` e `gerenciar_mira_combate`. M2 introduz a inspeção de equipamento e endurece o corpo da RPC. M3 substitui a classificação usada pela inspeção. M4 acrescenta validadores, trigger e RPC de instalação, e redefine a inspeção e a RPC de mira com as mesmas assinaturas SQL. As migrações COM-13 acrescentam funções e o trigger em `fichas`, sem DDL para trocar assinaturas, políticas RLS ou grants de tabela preexistentes. O comando `CREATE OR REPLACE TRIGGER` da M4 é suportado pelo PG17 para esse trigger por linha. A compatibilidade de sintaxe com PG17 é estática. [PostgreSQL 17 · CREATE TRIGGER](https://www.postgresql.org/docs/17/sql-createtrigger.html)

O hash do rollback M4 é `4e5c0d647325f42ab8677ac60f2081c2355efb1768973583e8d80ba6cc54c1a2`. O script `06-rollback-com13-scope-binding.sql` remove o trigger, a RPC de instalação e seus helpers. A reversão somente da M4 exige restaurar as definições anteriores de inspeção e mira por M2 e M3. A reversão estrutural total segue `06 → 04 → 02`. As chaves de acoplamento já persistidas em JSON não são retiradas por esses scripts. O plano de reversão de dados precisa considerar fichas já vinculadas.

## Segurança e acoplamento

- **Identidade, titularidade e mesa.** As duas RPCs públicas verificam `auth.uid()`. A de instalação restringe a operação ao titular da ficha ou Xerife da mesa, com locks de ficha e mesa e verificação de combate ativo. A de mira verifica membro ou Xerife, combate, mapa, rodada, titularidade do token para jogador e visibilidade do alvo. Também confere a ficha associada ao combatente antes de inspecionar equipamento. A avaliação de RLS usou as migrações e o esquema de referência disponível no repositório.
- **Privilégios.** RPCs com `SECURITY DEFINER` e `search_path = ''` usam objetos da aplicação qualificados. Apenas `authenticated` recebe EXECUTE nas duas RPCs novas. Helpers e a função de trigger têm EXECUTE revogado de `PUBLIC`, `anon` e `authenticated`. O `WHEN (current_user IN ('authenticated', 'anon'))` usa o papel efetivo do DML antes de entrar na função de trigger. A instalação privilegiada chama o validador estrutural antes de salvar a ficha. Outros escritores privilegiados, como a rotina de nova sessão no esquema de referência, entram com o papel efetivo da função e dependem da própria disciplina de gravação para preservar o vínculo. A rotina revisada parte dos dados existentes e preserva o inventário. [PostgreSQL 17 · CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html)
- **Vínculo e inventário.** A instalação valida o par bidirecional `attachedWeaponId` / `installedScopeId` com IDs distintos e únicos na ficha. Uma unidade individual conserva seu ID. Uma pilha é desmembrada com novo ID para a unidade vinculada e redução da quantidade original. A classificação verifica grupo, lista, nome e dados legados. Arcos e bestas podem usar mira padrão e são excluídos do bônus da luneta. Inventário legado sem vínculo válido não concede dado aprimorado. A RPC rejeita remoção e transferência livre. A interface conserva o vínculo na serialização, bloqueia remoção isolada e trata o conjunto como componente da arma.
- **Elevação, erros e consumo.** A elevação de +2 é restrita a arma longa e a Xerife ou sua autorização explícita na rodada. A mira usa o ledger de COM-08 sob lock da mesa. `invest` fixa a arma e, quando aplicável, a luneta. `consume` revalida arma, categoria e vínculo da mira ativa, grava o consumo e usa `opId` para replay. `PT409` sinaliza versão ou estado obsoleto, `42501` falta de autorização, `22023` dados ou operação inválidos, e `0A000` operações de remoção/transferência ainda sem regra. O cliente aplica o bônus após confirmação e usa proteção contra reaplicação local. A rolagem segue no cliente, com janela residual entre commit e exibição.

### Achados bloqueantes

1. **A versão 1.4.7 pode perder a capacidade de salvar fichas vinculadas.** No tag publicado, `normalizeSavedItems` e `collectInventoryState` de `dist/js/inventoryUI.js` omitem `attachedWeaponId`, `installedScopeId` e `scopeBindingVersion`. O fluxo normal recompõe `fichas.dados` com o inventário serializado. Se as duas instâncias ainda estão presentes, a [M4](../../supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql#L469) interpreta a perda do vínculo como desacoplamento e rejeita a gravação com `42501`. O achado decorre dos contratos de leitura e escrita. A regressão operacional fica para o próximo gate.
2. **O INSERT de ficha deixa metadados autoritativos sem proteção.** Na [M4](../../supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql#L414), a ramificação de inserção retorna após verificar vínculos de itens. A proteção de `_scopeBindingOps` e `_scopeBindingAudit` só aparece em UPDATE. A RPC usa `_scopeBindingOps` da ficha para confirmar replay antes de verificar o par atual. À luz da política local de criação de ficha própria, o armazenamento e a origem desses metadados precisam de proteção na inserção e de verificação antes de confirmar replay.
3. **A restrição de descarte em combate tem lacunas de cobertura.** O [trigger](../../supabase/migrations/20261119210000_com13_aim_scope_weapon_binding.sql#L499) usa apenas `NEW.mesa_id` para verificar combate ao descartar o par, e cobre INSERT e UPDATE. A política de ficha própria no esquema de referência não vincula a autorização de edição à permanência da mesa anterior. A exclusão da própria ficha também é um caminho separado nesse esquema. A cobertura efetiva de transições de mesa, descarte e exclusão deve ser demonstrada antes de tratar a regra como invariável.

A evidência histórica cobre casos de adulteração direta, ausência de bypass por GUC e a operação normal da RPC. Ela não resolve os achados de serialização do cliente antigo e de metadados na criação da ficha. Também resta confirmar a cobertura dos escritores privilegiados no esquema final e separar a consistência interna do inventário da procedência de itens, pois a classificação usa atributos do inventário persistido. Essa última distinção importa particularmente para fichas legadas e NPCs oriundos de `cena_ativa`.

## Compatibilidade com a versão 1.4.7

**Incompatibilidade identificada**, localizada em regravações de inventários já vinculados pelo sistema novo. A compatibilidade não pode ser inferida apenas da manutenção das assinaturas.

| Área | Inspeção estática |
| --- | --- |
| RPCs existentes e retorno | M1–M4 não redefinem as RPCs consumidas pela 1.4.7. Instalação e mira são APIs novas para o cliente COM-13. |
| RLS e inventário | As políticas de tabela permanecem no SQL de referência. O novo trigger muda a aceitação de `fichas.dados` e afeta o fluxo da versão pública descrito acima. |
| Turn Tracker e COM-05/08 | M4 usa o orçamento, o ledger e as versões compartilhados. Os contratos de `gerenciar_combate`, `obter_combate_publico` e `gerenciar_acao_combate` permanecem. O comportamento em sessões mistas segue pendente. |
| COM-09/12 | `gerenciar_reacao_combate` e os contratos de fase, janela e sinalização não são redefinidos por COM-13. Regressão operacional em conjunto permanece pendente. |
| Xerife 6B | M1–M4 não redefinem as RPCs `*_6b_instancia` ou `*_6b_xerife`. Regravações de inventário via fichas compartilhadas devem entrar no próximo ensaio de coexistência. |

## Execução e evidências

**Tauri Dev — NÃO EXECUTADO NESTE PACOTE.** Zero inicializações. A auditoria confirmou os bloqueios sem execução. A configuração padrão aponta para Produção e resolve o armazenamento pelo identificador habitual do app e por `app_data_dir()`. Nenhum perfil, instalação ou dados do aplicativo público foram inspecionados neste pacote.

**Evidência histórica de 20/11/2026, Pacote 11.3B.** O [relatório de re-homologação](06-correcao-acoplamento-e-rehomologacao-com13.md) registra PG 17.12 em cópia restaurada com SQL/RLS 15/15, concorrência 5/5 e rollback/reaplicação, além de 35/35 em Homologação e T0–T11 em Tauri Dev. Registra ainda 54/54 verificações UI COM-13 e 11/11 suítes de regressão. A M4 foi registrada em Homologação com versão remota `20261120145258`, vinculada ao arquivo local `20261119210000`. Esses resultados pertencem ao pacote anterior.

**NÃO EXECUTADOS NESTE PACOTE, por decisão do proprietário:** backup fresco e restauração completa de Produção, aplicação M1–M4 em cópia atualizada, PostgreSQL 17 e RLS executável, testes extensivos de concorrência, regressão completa, rollback e reaplicação, compatibilidade ponta a ponta com 1.4.7, updater e builds de release.

## Próximo gate

Autorizar primeiro a correção da compatibilidade de salvamento e da cobertura do trigger em uma migração incremental, preservando os hashes auditados. Definir a proteção de metadados desde a criação até o replay e a política de descarte/remoção na transição de mesa. Depois, revalidar em cópia fresca isolada de Produção com PG17, incluindo ficha vinculada editada pela 1.4.7, coexistência com a versão COM-13, RLS, inventário, concorrência, reversão de JSON, Turn Tracker, COM-05/08, COM-09/12 e Xerife 6B. Reconciliar a identidade local e remota de M4 no histórico de Homologação antes de preparar qualquer promoção.

Produção e Homologação ficaram sem conexões ou escritas neste pacote. `main` foi preservada e a versão pública continua em `1.4.7`. **BLOQUEADO.**
