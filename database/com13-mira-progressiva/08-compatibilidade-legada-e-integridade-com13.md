# COM-13 — Pacote 11.3D — Compatibilidade legada e integridade de fichas

**24/11/2026 · CORREÇÃO LOCAL PREPARADA COM RESSALVAS**

A M5 preserva um acoplamento válido se o inventário enviado mantém as duas identidades originais e apenas omite os metadados. O histórico de novos acoplamentos ganha recibos privados verificáveis. Mudanças de mesa e exclusões ficam sujeitas ao estado de combate. A ausência de um item vinculado, inclusive a ausência dos dois, é insuficiente para autorizar descarte por salvamento comum. A validação é estática e a COM-13 continua bloqueada para Produção.

## Git e artefatos

- Branch `feature/com13-progressive-aim`. HEAD inicial `0474a6a5375af65675b2be4cca5a735a8e387546`, com `e23f929b2580e4fe845c0168247055e79c1d4b0f` e `76eecb809b8622cb5bb46124983d2a8c7037b08e` no histórico. Índice inicial vazio, 33 arquivos não rastreados preexistentes e `src-tauri/Cargo.toml` sinalizado pelo Git com o mesmo blob do índice.
- Commits locais `7fc6c0c4c814f91d01595966014d9c9b6ddc1ea6` (M5 e rollback), `7c10cd2d7d81292e2f11bac81bfbfa49ad812a2c` (proteção contra descarte implícito e ajuste de inventário) e `docs(com13): record 11.3D static audit and deferred validation gates` (este relatório, filho do segundo commit).
- Estado final esperado e conferido após o commit do relatório. Índice vazio, alterações preexistentes fora do pacote, `main` e `origin/main` locais em `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`, e tag local `v1.4.7` apontando para `d038aec073a8b02c23c32aac55ea8db78f486520`. A versão pública 1.4.7 é a referência verificada no 11.3C. A triagem dos arquivos candidatos não encontrou padrões de segredos e ficaram fora do pacote arquivos de ambiente, `supabase/.temp/`, backups e alterações alheias.
- M5, timestamp disponível na árvore auditada, `20261124200000_com13_aim_legacy_save_integrity.sql`. SHA-256 `746f0b8920b06379d2fac39d9e5826e0e108c0bde04e066d2fd261203ebca224`. [Migração M5](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql)
- Rollback específico `08-rollback-com13-legacy-save-integrity.sql`. SHA-256 `d3da9bbdd679fbcecc49a4a6aaa06e8d0b10afe9dbc7706f0a45de8be707f28a`. [Rollback M5](08-rollback-com13-legacy-save-integrity.sql)

| Migração preservada | SHA-256 |
| --- | --- |
| M1 | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` |
| M2 | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` |
| M3 | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` |
| M4 | `5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024` |

## C1 · Contrato de salvamento da 1.4.7

No tag `v1.4.7`, `normalizeSavedItems` (`inventoryUI.js:2311`) lê os itens de `inventoryItems` com uma lista fixa de campos e `collectInventoryState` (`inventoryUI.js:2650`) recompõe cada item. Entre os campos mantidos estão ID, nome, quantidade, grupo, lista, equipamento, local de armazenamento e atributos. Campos desconhecidos no topo do item, inclusive os seis campos autoritativos da M4, ficam fora dessa serialização. `collectState` (`storage.js:363`) incorpora o inventário inteiro no objeto de ficha.

O fluxo normal usa `UPDATE` com substituição do valor de `fichas.dados`, ou `INSERT` ao criar a ficha (`homeScreen.js:574–599`). A variável `upsertPromise` agrupa essas duas rotas. Outras rotas clonam o JSON que já veio do servidor e alteram campos específicos, como a limpeza do identificador de mesa e atualizações do 6B (`mesaScreen.js:2482–2493` e `6711`). A inspeção não encontrou um identificador confiável de versão na escrita da ficha. Uma alteração de outras colunas mantém `OLD.dados`, enquanto o trigger não dispõe de prova da intenção por trás de um JSON recomposto.

- **Omissão inofensiva.** Se os dois itens originais continuarem presentes uma vez cada, com ID, nome, grupo e lista consistentes, quantidade unitária e par elegível, a M5 repõe os campos do `OLD`. Se o cliente envia os metadados, o conjunto deve ser idêntico ao anterior. O par final é validado e deve permanecer no mesmo local de armazenamento. Escritas apenas de atributos ou itens não vinculados passam por essa mesma regra de integridade.
- **Omissão destrutiva ou ambígua.** Ausência de um ou dos dois IDs, troca, duplicação, quantidade alterada, metadados parciais ou conflitantes, inventário inteiro omitido e movimento isolado são bloqueados. Ao individualizar uma pilha, a M4 pode gerar dois IDs novos. Uma gravação carregada antes da instalação pode omitir ambos, assim como um descarte intencional. A M5 rejeita essa gravação e mantém o descarte do par por salvamento comum bloqueado, inclusive fora de combate. Uma futura operação explícita de descarte do par exigiria regra e autorização próprias.
- Qualquer cliente que imite a omissão simples recebe o mesmo par anterior. O servidor não tenta identificar o cliente e a omissão não concede um vínculo novo. [Normalização transacional em proteger_ficha](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql#L122)
- Somente `dist/js/inventoryUI.js` mudou no frontend. A remoção de uma arma ou luneta já vinculada exibe o bloqueio antes de alterar o inventário local. A serialização da branch já preservava os campos da M4. `mesaScreen.js` e `turnTracker.js` foram revisados e não exigiram alterações. [Proteção na interface](../../dist/js/inventoryUI.js#L2248)

## C2 · Autorização, metadados e replay

O `INSERT` rejeita `_scopeBindingOps`, `_scopeBindingAudit`, campos de vínculo nos itens iniciais e flags legadas ativas. O `UPDATE` comum conserva o histórico ao omiti-lo e rejeita mudanças explícitas. Vínculos e dados históricos existentes ficam no JSON. Operações antigas sem recibo privado verificável recebem `PT409` quando retransmitidas com um ID ainda no histórico da M4. A M5 não promove histórico antigo a prova de instalação.

O algoritmo auditado da M4 passa ao schema privado `com13_integridade`. A RPC pública `gerenciar_acoplamento_luneta_ficha` mantém nome, parâmetros, defaults e retorno JSON. Ela verifica `auth.uid()`, titularidade ou Xerife e estado da mesa, e cria uma autorização de escrita de uso único vinculada a usuário, ficha e transação. O trigger consome a autorização na mesma transação e confere o par e o ator. O recibo só é finalizado após confirmar o resultado da função interna. Em replay, ator, operação, IDs solicitados e motivo normalizado devem corresponder. O par persistido precisa continuar válido, com os IDs, autor e data do recibo. Retornos repetidos usam os dados atuais da ficha. [RPC e replay](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql#L379) · [Identificação da transação no PostgreSQL 17](https://www.postgresql.org/docs/17/functions-info.html)

`operacoes_luneta` usa RLS e fica sem acesso direto para `PUBLIC`, `anon`, `authenticated` e `service_role`. EXECUTE da RPC pública é concedido a `authenticated`. As funções privilegiadas novas fixam `search_path = ''` e qualificam objetos da aplicação. A autorização não depende de GUC de acoplamento nem de `current_user`. A identidade JWT da Supabase e a segurança da role proprietária seguem como premissas. `42501` indica autorização ou integridade recusada, `22023` entrada ou estado inválido, `PT409` conflito de gravação ou replay e `0A000` operação de desacoplar, transferir ou reinstalar fora do contrato.

## C3 · Transição de mesa, descarte e exclusão

- **UPDATE.** O trigger mantém ID e titularidade da ficha. Transições consultam `OLD.mesa_id`, `NEW.mesa_id` e mesas com token de jogador corretamente associado à ficha. Qualquer combate ativo bloqueia a mudança. A sessão autenticada precisa pertencer à mesa de destino ou ser seu Xerife. O DML comum continua sujeito à autorização e às políticas RLS preexistentes. A coluna `fichas.mesa_id` é a referência autoritativa. Campos homônimos dentro de `dados` seguem sendo metadados do cliente.
- **DELETE de ficha.** O bloqueio de combate vale inclusive para ficha pessoal representada por token associado. Fora de combate, o DELETE legítimo permanece sujeito à política existente. Os recibos privados acompanham o ciclo de vida da ficha via FK. Recriar uma ficha com outro ID exige um inventário inicial sem vínculos nem histórico autoritativo. O sistema não reconhece a procedência física de itens novos sem um catálogo de instâncias mantido no servidor.
- **DELETE da mesa e associação de tokens.** O trigger da mesa impede excluir mesa ativa com fichas ou tokens de jogador associados antes de o FK `ON DELETE SET NULL` apagar a referência anterior. Fora de combate, o FK conserva o inventário da ficha. O trigger de associação verifica ficha, titular e mesa ao inserir ou alterar a identidade de um token de jogador. Ficha pessoal requer vínculo do titular à mesa, inclusive se for Xerife. NPCs e mudanças de posição sem alteração da associação ficam fora desse guard.
- **Ordem, locks e escritores privilegiados.** O primeiro trigger de ficha detecta omissão do inventário antes de `preservar_recibos_inventario`, que pode preencher um campo ausente com `[]`. O trigger principal roda depois e cobre INSERT, UPDATE e DELETE, inclusive DML de `SECURITY DEFINER`. `iniciar_nova_sessao_mesa` parte de `COALESCE(v_ficha.dados, '{}')` e altera campos de sessão, destino e 6B, preservando o inventário. Os fluxos de cópia e importação seguem a regra de INSERT e não podem restaurar vínculos por uma ficha nova. O wrapper é o único escritor autorizado a criar vínculo. A ficha é bloqueada primeiro e as mesas são bloqueadas em ordem de ID com `NOWAIT`. A associação de token usa `FOR SHARE NOWAIT` na ficha. Contenção retorna `PT409`, sem prometer ausência de deadlock em caminhos externos à M5. [Triggers e locks](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql#L303) · [Cláusulas de bloqueio no PostgreSQL 17](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE). A análise usou o esquema local de referência em database/homologacao-com05-com08/00-schema-base-homologacao.sql, fora do commit.

## Inspeção SQL e reversão

Objetos novos. Schema privado, tabela de recibos, índice de escrita pendente, funções de extração, verificação de par, acesso e locks de mesa, e funções dos triggers. A M5 substitui o trigger M4 em `fichas`, acrescenta a checagem que antecede o trigger de recibos e acrescenta um trigger em `mesas` e outro em `mesa_tokens`. A função de trigger original da M4 é preservada para o rollback. Foram conferidos os eventos, as referências a `OLD`/`NEW`, a dependência de M4, as assinaturas e as permissões propostas, a ordem dos triggers e o diff. M1–M4, as políticas RLS estabelecidas e as RPCs de COM-05/12, mira e Xerife 6B ficaram intactos. A documentação do PG17 confirma a sintaxe das cláusulas usadas. [Triggers no PostgreSQL 17](https://www.postgresql.org/docs/17/sql-createtrigger.html)

O rollback transacional retira os triggers novos, recoloca a função original no schema público com EXECUTE para `authenticated`, restaura o trigger e remove o schema e os recibos M5. Ele mantém o JSON das fichas e pode reintroduzir tanto a rejeição do salvamento legado quanto as lacunas da M4. Antes da reversão futura, preservar os recibos aprovados e os dados afetados, conferir owner e ACL efetivos e reconciliar o histórico da M4 em Homologação. Se houver rollout para clientes mistos, a reversão do SQL não restaura por si só a ação de descarte na interface COM-13.

**Ressalvas.** Salvamentos desatualizados que perderam as identidades do par precisam recarregar a ficha. Atualizações contendo o par inteiro ainda dependem das regras existentes para concorrência em campos alheios ao vínculo. Recibos preexistentes não são certificados. Os recibos privados novos permanecem até a exclusão da própria ficha. O cenário de exclusão administrativa do usuário por cascata e a interação com os triggers reais de entrega, tokens e sessão precisam de validação na cópia restaurada. Triggers protegem DML normal e privilegiado em funcionamento. Operações de superusuário que desativam triggers ou restauram dados em modo especial ficam fora dessa garantia. A M5 não muda a origem de itens dos NPCs em `cena_ativa`.

## Matriz de validação adiada

Todos os cenários abaixo são **NÃO EXECUTADOS NESTE PACOTE**. São expectativas para o ensaio futuro, em PG17 isolado com cópia atualizada e protegida dos dados, após M1 → M2 → M3 → M4 → M5.

| ID | Cenário e resultado esperado |
| --- | --- |
| LEG01 | A 1.4.7 salva ficha sem acoplamento. |
| LEG02 | A 1.4.7 salva ficha já vinculada pela versão COM-13 e o par permanece. |
| LEG03 | Atributos fora do inventário são salvos com o par intacto. |
| LEG04 | Equipamentos não vinculados podem ser editados sem alterar o par. |
| LEG05 | Omissão dos campos do vínculo válido é normalizada com `OLD`. |
| LEG06 | Omissão idêntica preserva o par. Payload com perda de IDs, troca, duplicação ou quantidade divergente falha. Incluir gravação desatualizada após individualização e remoção dos dois IDs. |
| META01 | INSERT com `_scopeBindingOps` fabricado falha. |
| META02 | INSERT com `_scopeBindingAudit` fabricado falha. |
| META03 | ID pré-inserido sem recibo autêntico não recebe confirmação de replay. |
| META04 | Replay com vínculo divergente, outro ator ou parâmetros diferentes falha. Replay exato com par íntegro retorna o resultado verificado. |
| MESA01 | Mudança entre mesas ou para ficha pessoal falha com combate ativo na origem ou no destino. |
| MESA02 | Mudança de mesa com perda do par falha mesmo fora de combate. |
| MESA03 | DELETE da ficha falha em combate. Fora de combate, DELETE permitido pela RLS e limpeza dos recibos funcionam. Incluir ficha pessoal com token, exclusão de mesa e cascatas. |
| MESA04 | Salvamento comum não descarta arma vinculada, mesmo quando omite os dois itens. |
| MESA05 | Salvamento comum não descarta só a luneta. |
| MESA06 | Escritor privilegiado de nova sessão conserva inventário e histórico. Escritas administrativas passam pelas mesmas invariantes. |
| SEC01 | Alteração direta de vínculo e metadados via UPDATE falha. |
| SEC02 | GUC e papel efetivo não concedem autorização privada de escrita. |
| SEC03 | Salvamento 1.4.7 e instalação concorrente conservam o par ou devolvem conflito. Exercitar também associação de token, uso de recibos de entrega e ordem dos locks. |
| SEC04 | Isolamento entre usuários e mesas. Token com titular ou ficha incompatível falha. |
| REG01 | Progressão normal `1d4 → 1d12`. |
| REG02 | Progressão aprimorada `1d6 → 1d12`. |
| REG03 | Consumo com `weaponId` divergente falha. |
| REG04 | Orçamento e Turn Tracker COM-05/08. |
| REG05 | Reações, janelas e oportunidades COM-09/12. |
| REG06 | Xerife 6B e escritores que preservam a ficha. |

## Estado operacional e próximo gate

Tauri Dev teve zero inicializações. A validação do SQL exige o ensaio isolado, e a configuração normal do app usa o identificador habitual e o endpoint de Produção. PostgreSQL, Docker, aplicação da M5, RLS executável, suites Node e concorrência, verificação funcional de compatibilidade, rollback executado, builds, instalador e updater ficaram suspensos. Os resultados da [re-homologação 11.3B](06-correcao-acoplamento-e-rehomologacao-com13.md) e da [auditoria 11.3C](07-prontidao-final-producao-com13.md) permanecem evidências históricas.

Produção e Homologação ficaram sem conexões ou escritas neste pacote. O próximo gate é autorizar a matriz em cópia atualizada e isolada de Produção, conferir coexistência da 1.4.7 e COM-13 com fichas vinculadas, ensaiar rollback e reaplicação da M5 e validar os escritores privilegiados e as cascatas. A autorização deve incluir a política definitiva do descarte conjunto caso o produto precise oferecer essa operação.
