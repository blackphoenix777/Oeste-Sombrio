# COM-13 — Pacote 11.3F — Validação estática final

**24/11/2026 · BLOQUEADO.** A auditoria encontrou uma lacuna na M5 para fichas pessoais que continuam no combate depois de o titular perder a participação na mesa. As correções pontuais da interface foram preparadas localmente. A M5 permaneceu intacta e uma futura correção incremental exige autorização própria.

## Git e integridade

Branch `feature/com13-progressive-aim`, HEAD inicial `81b42188d64df52aa240c482c665ac8c64478422`. Referências verificadas no histórico local `7fc6c0c4c814f91d01595966014d9c9b6ddc1ea6`, `7c10cd2d7d81292e2f11bac81bfbfa49ad812a2c` e `b5b146421933feb56290c255ed1c028bbd1bac0a`. Índice inicial vazio, 33 não rastreados preexistentes e `src-tauri/Cargo.toml` sinalizado pelo Git com conteúdo equivalente ao blob original. Nenhum arquivo preexistente fora do pacote foi editado ou incluído.

| Arquivo | SHA-256 verificado |
| --- | --- |
| M1 | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` |
| M2 | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` |
| M3 | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` |
| M4 | `5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024` |
| M5 | `746f0b8920b06379d2fac39d9e5826e0e108c0bde04e066d2fd261203ebca224` |
| Rollback da M5 | `d3da9bbdd679fbcecc49a4a6aaa06e8d0b10afe9dbc7706f0a45de8be707f28a` |

O pacote usa um commit local, `fix(com13): guard scope inventory actions and audit M5`, com frontend, ajuste da regressão e este relatório. O hash pode ser obtido com `git log -1 --format=%H -- database/com13-mira-progressiva/10-validacao-estatica-final-com13.md`. Estado final com índice vazio e as alterações alheias preservadas. `main` e `origin/main` locais permanecem em `7b9ab3554e27bdde789b00c00e19e07e2fe82e33`. A tag local `v1.4.7` aponta para `d038aec073a8b02c23c32aac55ea8db78f486520`. A versão publicada foi preservada.

## Contrato de salvamento e M5

No tag `v1.4.7`, `normalizeSavedItems` e `collectInventoryState` (`dist/js/inventoryUI.js:2311` e `:2650`) reconstroem os itens por lista fixa. `collectState` (`dist/js/storage.js:363`) inclui esse inventário em `fichas.dados`. `homeScreen.js:574–599` grava o objeto inteiro por UPDATE ou INSERT. As rotas que partem do JSON recebido e alteram somente atributos preservam o inventário já recebido, por exemplo `mesaScreen.js:2493` e `:6711`. A branch COM-13 mantém os campos da M4 na serialização original. Nenhum identificador declarado pelo cliente autoriza o vínculo.

| Cenários | Conclusão estática |
| --- | --- |
| LEG01 | Salvamento sem vínculo permanece admitido pelas regras existentes. |
| LEG02 e LEG05 | Com os dois IDs únicos, quantidade unitária, identidade e elegibilidade preservadas, a omissão integral dos metadados do item repõe os valores exatos de `OLD`. Campos explícitos precisam corresponder ao histórico. |
| LEG03 e LEG04 | Atributos alheios ao inventário e itens independentes podem mudar mantendo o par. Os metadados de histórico omitidos são restaurados. |
| LEG06 e LEG07 | A perda de um ou dos dois IDs, inclusive em gravação anterior à individualização da pilha, é recusada. O trigger anterior a `preservar_recibos_inventario` captura a omissão do campo inteiro. |
| LEG08 | IDs vinculados repetidos são recusados pelo contador de ocorrências e pela validação estrutural. Uma alteração comum não pode criar nem redirecionar vínculos. |

A M5 reutiliza o algoritmo M4 em `com13_integridade` sob a mesma assinatura pública `gerenciar_acoplamento_luneta_ficha(uuid, text, text, text, text, text)`. O schema e `operacoes_luneta` revogam acesso às roles de API, a tabela tem RLS e as funções privilegiadas usam `search_path = ''`. A RPC concede EXECUTE a `authenticated` e verifica usuário, ficha, titular ou Xerife. A operação pendente fica ligada à ficha, ator, `op_id` e ID da transação. O trigger consome a autorização uma vez e valida o par efetivo. A finalização e o UPDATE da ficha integram a mesma transação, de modo que uma exceção desfaz ambos. A role proprietária e os privilégios reais são premissas de implantação a validar.

INSERT comum rejeita vínculos e histórico autoritativo. UPDATE comum preserva a trilha e rejeita substituições. Replay exige recibo privado finalizado, ator e parâmetros correspondentes e arma e luneta ainda vinculadas com os IDs, autor e data registrados. JSON histórico sozinho resulta em conflito `PT409` quando o identificador está presente em seu histórico, sem confirmação de replay. `42501` indica autorização ou integridade recusada, `22023` entrada ou estado inválido e `0A000` operações fora do contrato.

O rollback transacional restaura a RPC pública e o trigger da M4, elimina os triggers auxiliares e remove os recibos privados. O JSON das fichas permanece, e os recibos novos exigem estratégia de preservação antes de uma reversão real. A reversão estrutural foi inspecionada em dependência e ordem, sem execução. [M5](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql) · [Rollback](08-rollback-com13-legacy-save-integrity.sql)

## Bloqueador de exclusões e transições

`mesas_sem_combate` protege `OLD.mesa_id` e `NEW.mesa_id` explícitos. Para ficha pessoal (`mesa_id IS NULL`), ele só considera o token já persistido enquanto `usuario_na_mesa` continuar verdadeiro. `proteger_exclusao_mesa` repete o mesmo filtro. A política local `membros_delete_self_or_mestre` permite retirar uma participação, e `mesa_tokens` não tem FK para a linha de participação. A política de exclusão da própria ficha continua baseada no titular. Assim, há um estado permitido pelo esquema de referência em que a ficha pessoal segue com token em combate ativo, mas o guard da M5 deixa de considerar a mesa. Nessa condição, exclusão ou transição pode ser aceita apesar do combate. O bloqueador decorre da inspeção de código e do esquema local, sem reprodução operacional.

**Proposta incremental, ainda sem arquivo.** Manter a autorização por participação no ingresso, porém usar uma associação persistida e verificável à rodada ou ao combate para proteger a origem até a saída autoritativa do combatente ou o encerramento do combate. Cobrir perda de participação, alteração e exclusão do token, exclusão da mesa e cascatas de usuário. O snapshot da ordem já fornece `token_id`, `owner_ref` e `owner_type` para avaliar a solução. A ordem de locks precisa ser confirmada com os escritores existentes. [Guard de ficha e exclusão de mesa](../../supabase/migrations/20261124200000_com13_aim_legacy_save_integrity.sql#L73) · [Origem dos identificadores de combate](../../supabase/migrations/20261116210603_com05_com08_combat_state_and_actions.sql#L290)

Fichas com mesa explícita continuam cobertas enquanto a referência anterior existe. O trigger da mesa roda antes de `ON DELETE SET NULL`, e o trigger do token valida a associação nova e bloqueia a ficha com `FOR SHARE NOWAIT`. A rotina de nova sessão do esquema de referência parte do JSON existente e passa pelos triggers ao gravar. Os locks de mesa usam ordem de ID e `NOWAIT`, com contenção convertida em `PT409`. Cascatas e escritores externos à M5 ainda podem disputar locks em ordem diferente. Nenhuma garantia operacional de ausência de deadlock foi inferida.

## Interface, carga e correções

As listas de solto, mochila, alforje e transferência filtram apenas a representação. A ficha equipada mostra o nome combinado e consulta o componente pelo botão **Detalhes**, separado da ação de rolamento por `weaponId` original. O resumo existente de `aimRules.js` só agrega pares 1:1 reconhecidos. A seleção do Turn Tracker e as ações de ataque continuam usando a arma original. Lunetas desacopladas permanecem disponíveis e referências incompletas não geram união visual.

Peso e volume conservam os valores de cada instância. A etiqueta combinada é visual. `volumeRules.js`, capacidade e sobrecarga continuam recebendo os itens completos. Quando arma e luneta estão em locais distintos, o cálculo usa cada container registrado, e o painel informa a localização divergente. As duas instâncias, inclusive unidades individualizadas de pilhas pela RPC, seguem na serialização. O diálogo reabre pelo ID retornado da arma após instalação aplicada à ficha ainda ativa.

| Defeito encontrado | Correção local |
| --- | --- |
| `setReadOnlyMode` desativava botões de consulta. Controles recriados ou um modal de rolagem pendente podiam alcançar uma ação de escrita em ficha somente leitura. | A consulta ao componente continua habilitada na lista e na ficha equipada. Ataque, confirmação de ataque, equipamento, transferência, remoção, instalação e aprimoramento verificam modo somente leitura antes de agir. [Modo somente leitura](../../dist/js/storage.js#L16) |
| **Limpar ficha inteira** apagava localmente o inventário vinculado antes de qualquer recusa do servidor. | O comando manual preserva a ficha vinculada. A limpeza de rolagens e o reset interno para trocar de ficha continuam disponíveis conforme seu fluxo. [Confirmação de limpeza](../../dist/js/modal.js#L901) |
| A instalação usava `playerFichaId` antes do contexto de edição do Xerife e substituía o inventário após resposta atrasada, mesmo se outra ficha estivesse aberta. | A seleção respeita `customId` da ficha persistida no contexto de edição. Cenas, NPCs de mesa e rascunhos não herdam o ID do jogador. O retorno só atualiza e reabre a interface quando ficha, contexto e inventário ainda correspondem ao pedido. Se houve troca ou edição durante a espera, a mensagem orienta reabrir a ficha em que a instalação foi confirmada. [Instalação e reabertura](../../dist/js/inventoryUI.js#L2950) |

Foram revisados os botões, detalhes, atalhos existentes e o menu de contexto do mapa. Os caminhos de inventário mantêm as proteções anteriores de mover e descartar o par e de usar a luneta isoladamente, complementares ao servidor. Catálogo, regras de mira e volume, RPCs, RLS, M1–M5, `mesaScreen.js` e `turnTracker.js` ficaram intactos. O ajuste ao cenário UI cobre consulta somente leitura e a tentativa de limpar a ficha vinculada. Foram conferidos a sintaxe dos três módulos alterados e do arquivo de regressão, o diff, o índice, os hashes e os padrões de segredos nos candidatos. A suíte de regressão ficou sem execução.

## Matriz adiada e próximo checkpoint

| Prioridade | Verificações futuras |
| --- | --- |
| P0 · Salvamento misto | Alternar 1.4.7 e COM-13 na mesma ficha vinculada, salvar e recarregar sem perder arma, luneta ou histórico. Cobrir LEG01–LEG08 e gravação concorrente após individualização. |
| P0 · Integridade | Rejeitar INSERT e replay falsos, exclusão e transição em combate com e sem vínculo de participação, reassociação de token, cascatas relevantes e consumo cruzado de `weaponId`. |
| P1 · Apresentação | Conferir solto, mochila, alforje, diálogo de transferência, ficha equipada e somente leitura, detalhes e reabertura após instalação. Incluir resposta atrasada após troca de ficha, limpeza, bloqueios e peso/volume com locais iguais e divergentes. |
| P2 · Regressão | COM-05/08, COM-09/12, Xerife 6B, mira normal e aprimorada, Realtime, reconexão e rollback M5 com preservação dos recibos. |

**TAURI DEV NÃO EXECUTADO — ISOLAMENTO INSUFICIENTE.** A configuração padrão usa o identificador habitual, `app_data_dir()` e o endpoint de Produção. PostgreSQL, Docker, RLS remoto, concorrência, suítes automatizadas, builds, instalador e updater também ficaram sem execução. Produção e Homologação ficaram sem conexões ou escritas. O próximo checkpoint é decidir e autorizar a correção incremental da associação em combate, seguida da validação P0 em cópia isolada antes de qualquer promoção.
