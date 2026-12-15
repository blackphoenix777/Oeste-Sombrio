# DEP-01 • Inventário congelado da implantação

**Fonte única para o ensaio operacional** · commit documental `9a2b600a688b8b5c767605546a31b344ccc904b4`, árvore `f14ffa881696b4a103495aec329216c9ecee3380`. O [plano](13-dep01-plano-implantacao.md) fixa as demais referências. Os nomes de branch são apenas localização. Conferir sempre os objetos Git e o [manifesto](13-manifesto-sha256.tsv) antes de promover algo.

## Escopo físico e dependências

A diferença para a main possui 174 arquivos em 23 commits, com 25.743 linhas adicionadas e 221 removidas. Sem exclusões. Os hashes usam os bytes dos blobs. As diferenças de representação LF/CRLF no checkout Windows foram admitidas somente quando a remoção do CR de CRLF restituiu o blob. A identidade de build requer capturar os bytes usados de fato em DEP-03.

| Camada | Delta e destino |
|---|---|
| Banco | Seis candidatas em database/plat02-stash/migracoes-candidatas. Somente as futuras unidades operacionais homologadas entrarão na implantação de banco. Nenhum SQL via cliente. |
| Frontend e persistência | 21 alterações e quatro adições em dist. Distribuir a árvore estática completa de 125 arquivos rastreados, inclusive dependências, catálogos e recursos inalterados. Nenhum extra local detectado em dist. Não copiar somente os módulos modificados. |
| Tauri, Rust e empacotamento | Zero delta em src-tauri, package.json, package-lock.json, scripts ou workflow. A integração nova com PLAT-03 fica em dist. Não distribuir pastas de desenvolvimento, personagens locais, perfis, caches, chaves ou símbolos por conveniência. |
| Testes | 91 caminhos, 89 adicionados e dois alterados, tests/com21-recuperacao-cliente.cjs e tests/plat03/persistence.cjs. Somente laboratório e regressão. |
| Documentação e auditoria | Dos 58 arquivos adicionados em database, seis são as candidatas. Os outros 52 incluem relatórios, manifestos, evidências, imagens e atributos Git. Não empacotar esses arquivos nem executar os bootstraps em Produção. |

O manifesto identifica os 174 deltas, a árvore funcional, os insumos nativos e de distribuição selecionados, as 39 unidades e as fontes de conciliação. O fato de um arquivo integrar o manifesto não o torna distribuível.

## Sequência proposta • sem novos timestamps

| Posição conceitual | Candidata | Bytes | SHA-256 |
|---|---|---:|---|
| 40 | [A-stash-coletivo.sql](migracoes-candidatas/A-stash-coletivo.sql) | 48755 | `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` |
| 41 | [A2-inventario-pessoal.sql](migracoes-candidatas/A2-inventario-pessoal.sql) | 32407 | `2635bd6a7c33811d8a311cb75047cb58533b6b94381ff3a4e0627591a472d4c8` |
| 42 | [B-integracao.sql](migracoes-candidatas/B-integracao.sql) | 14510 | `63a8c8a25ccb9d52776cb7c4598f22e22d61704b5d30d2244cf12dde5da71eb1` |
| 43 | [B2-continuidade-funcional.sql](migracoes-candidatas/B2-continuidade-funcional.sql) | 45672 | `df6c0d28a664aab0a3ce1b404317a3ba2cd7157d46698897a51fb953be972fc8` |
| 44 | [C-correcoes-integradas.sql](migracoes-candidatas/C-correcoes-integradas.sql) | 5130 | `1fa9121be12ae4ccb794bc60c21726e7693ad94a6c337c39df9e22db973af051` |
| 45 | [RET01-pericias.sql](migracoes-candidatas/RET01-pericias.sql) | 10699 | `d71dd54ffa0c287fd1843f3528550c71c1dc56253130d3e60d76fc7682f27d34` |

Cada etapa exige o prefixo completo, PostgreSQL 17, execução administrativa prevista como postgres, sem outras alterações de esquema, e confirmação das definições e ACLs. Todas usam transação própria, search_path local pg_catalog e lock_timeout de 3 s. O limite vale para espera por lock, não para a duração da criação de um índice, da varredura ou da operação completa. As contenções abaixo são estimativas estáticas a medir com outra conexão na DEP-02. Não aumentar timeouts nem trocar o método de indexação para contornar um bloqueio.

### 40 • A, custódia

Exige COM-21 e COM-22A completas até a unidade B da posição 39, nove relações, sinal sem filtro com duas colunas, fichas fora da publicação, ausência das rotas e movimentos prévios conflitantes e âncoras da origem. Cria stash_controle com RLS, chave de mesa restritiva, conferência única, habilitação, liberação e revisões. Acrescenta equipamentos.em_stash com padrão falso, CHECK plat02_local_exclusivo e índices parciais plat02_estoque e plat02_historico. Amplia verificar_origem_ficha. Gatilhos plat02_saida e zz_plat02_projecao em fichas, plat02_entrega em itens_entregues_pendentes, plat02_transicao em mesas e plat02_custodia em equipamentos.

ALTER TABLE pode exigir ACCESS EXCLUSIVE, inclusive durante conferência do CHECK. Índices comuns podem reter escritas e os gatilhos disputar DML. Verificar duração e filas em equipamentos, movimentos e tabelas públicas. Exigir cinco RPCs, +19 funções no recorte, zero adesão, inalterados saldos e inventários. Linha ausente mantém o regime de origem, mas o código compartilhado muda. Nunca liberar este estado intermediário. Após reconhecer custódia, retirar a coluna, a FK ou a proteção perde a distinção de localização.

### 41 • A2, continuidade pessoal

Requer pré-condições de A, sem plat02_pessoal prévio e com as âncoras de oferta. Ajusta operar_equipamento e plat02_disponivel para versão, conteúdo integral das novas ofertas protegidas e desfecho. Cria índice único parcial plat02x_desfecho em movimentos e gatilhos zz_plat02x_foto e zz_plat02x_economia em fichas, plat02x_reserva em equipamentos. Medir bloqueio de escrita no índice e na instalação dos gatilhos. Esperar seis funções adicionais e sete RPCs acumuladas. Sem conversão de fotos. Sob proteção, até em pausa, escritores antigos podem ter alterações econômicas ou de inventário recusadas. Preservar reservas e resolução única, inclusive se a etapa seguinte falhar.

### 42 • B, integração

Requer A2, proprietário e âncoras únicas. Reescreve por assinatura plat02_ficha, painel_equipamento, plat02_ler_stash, plat02_inventario e plat02_pessoal. Distingue ausência de proteção, pausa e habilitação, acrescenta projeções e operações e rejeita posição sem comando. Não cria nova RPC, índice ou gatilho. Conferir mesmos OIDs locais, privilégios, retornos e novos campos. Há risco de cache de esquema defasado e de sessões com projeções antigas. Sem reescrita de mesas ou fichas. Retornar só aos corpos anteriores quebraria leitores de estado, ofertas e comandos já consumidos.

### 43 • B2, continuidade funcional

Requer a âncora POSICAO_SEM_COMANDO e contratos anteriores. Índice único parcial plat02b_trabalho_pago em movimentos, por mesa, personagem e semana. Gatilhos zz_plat02b_ficha, plat02b_reserva e plat02b_oferta sobre fichas, equipamentos e movimentos. Ajusta plat02_pessoal, plat02_inventario, plat02_entrega, continuar_recarga, gerenciar_mira_combate, verificar_origem_ficha, adquirir_arma_catalogo, operar_oficio_mesa, plat02_movimentar, operar_equipamento e plat02_disponivel. Conferir +17 funções, oitava RPC e continuidade das rotas compartilhadas. Medir conflitos de índice, gatilhos e serialização por mesa. Não renova itens anteriores. Com proteção, escritores antigos não conseguem representar parte das reservas, usos, capacidades e pareceres. Preservar pagamentos, reservas e linhagem mesmo se o coletivo parar.

### 44 • C, correções

Exige B2 e trechos exatos da revisão anterior. Cria plat02c_retreino e plat02c_bonus. Altera plat02b_ficha, plat02b_profissao, plat02_estado_autor, plat02b_sem_carga e plat02_disponivel. Exigir troca válida de perícias, semana única, validação de modificadores, comprovante resolvido e emissão sem carga indevida. Sem novo índice ou gatilho. Como em B, há disputa possível por definições e catálogo. Não há backfill. Remover C reintroduziria regras incompletas para retratos, autorizações e recebimento. A versão intermediária ainda não basta para nível 10.

### 45 • RET-01, perícias

Exige C e as sete âncoras. Ajusta plat02c_retreino, calcular_orcamento_inicial_combate, defesa_jogador, resolver_ataque, operar_oficio_mesa, regra_oficio_vigente e plat02_pessoal. Cria três auxiliares privados e os gatilhos BEFORE ret01_pericias em fichas e ret01_pericias_mesa em mesas. Planejar disputa com atualizações dessas relações durante a criação dos gatilhos e medir o custo de validação das listas. Exigir o vetor 2d12, selo, consumo correto nos leitores, proteção contra fotos antigas e manutenção da forma simples. Nenhuma conversão em lote. A incidência é transversal nas próximas escritas, inclusive fora de adesão. Não inverter o formato com descarte de campos. Ver [compatibilidade](13-compatibilidade.md).

### Funções criadas e fronteiras

Sem prefixo de esquema na lista significa com13_integridade. A lista cobre criações, separadas das alterações descritas acima.

- **40** · `plat02_quantidade`, `plat02_conferir`, `plat02_ficha`, `plat02_entrega`, `plat02_autorizar`, `plat02_combate`, `plat02_sinal`, `plat02_registrar`, `plat02_precondicoes`, `plat02_provisionar`, `plat02_transicao`, `plat02_disponibilidade`, `public.plat02_ler_stash`, `public.plat02_historico`, `public.plat02_recibo`, `public.plat02_acesso`, `plat02_disponivel`, `plat02_proteger_equipamento`, `public.plat02_movimentar`
- **41** · `plat02x_economia`, `plat02x_guardar`, `plat02x_ofertado`, `plat02x_reserva`, `public.plat02_inventario`, `public.plat02_pessoal`
- **42** · Somente substituições por âncora.
- **43** · `plat02b_decimal`, `plat02b_carga`, `plat02b_divisivel`, `plat02b_sem_carga`, `plat02b_semana`, `plat02b_ficha`, `plat02b_contexto`, `plat02b_disparo`, `plat02b_uso`, `plat02b_para_uso`, `plat02b_recarga`, `plat02b_reserva`, `plat02b_oferta`, `plat02b_emitido`, `plat02b_bonus`, `plat02b_profissao`, `public.plat02_estado_autor`
- **44** · `plat02c_retreino`, `plat02c_bonus`
- **45** · `ret01_faces`, `ret01_validar`, `ret01_guardar`

A, A2, B2 e RET-01 instalam gatilhos. Reservar contenção de SHARE ROW EXCLUSIVE nas tabelas-alvo e de SHARE para índices normais, sem depender de um tempo estimado sem medição. Uma unidade posterior pode interromper a progressão mesmo após um commit bem-sucedido da anterior. O sistema não tem autorização para operar nos prefixos.

No recorte final de [HIST-02](12-evidencias.json) foram observadas 238 funções, 92 gatilhos não internos, 106 entradas de pg_class, 71 índices, 32 políticas e nove relações publicadas nos recortes do roteiro. Usar nomes, assinaturas e diferenças por estágio como prova principal, pois esses totais dependem dos serviços instalados. Os 42 auxiliares privados do recorte incluem os três da COM-22A. Oito RPCs públicas para authenticated com validação interna de identidade e autoridade. Sem acesso anônimo, repasse ou escrita direta. Preservar as 22 relações privadas com RLS, as quatro políticas de fichas, os oito gatilhos de A da COM-22A, seus seis contratos públicos e 15 concessões. Não alterar a entrada legada, F1/F2, replica identity, filtros ou colunas.

O estoque reutiliza mesa_combate_sinais(mesa_id, revisao) e agrupamento por transação. Releitura autorizada reconstrói a projeção. Preservar mesa_mapa_sinais e a lista completa do [relatório 12](12-hist02-homologacao-historica.md). Sem publicação direta de fichas, estoque, movimentos ou equipamentos. DEC-08 e o encerramento delimitado da DEC-09 continuam válidos. Os riscos históricos de DELETE em outras relações não são resolvidos aqui.

## Cliente que deve acompanhar o conjunto

| Arquivo em dist | Responsabilidade no conjunto |
|---|---|
| `index.html` | Entradas de interface, campos e painéis |
| `js/attackPreparation.js` | Prévia de ataque e perfis de perícia |
| `js/attackReview.js` | Revisão de ataque e integração dos débitos |
| `js/authSession.js` | Sessão e invalidação de contexto |
| `js/catalogModal.js` | Aquisição por catálogo |
| `js/characterManager.js` | Releitura e validação do arquivo antes da gravação |
| `js/cylinder.js` | Perícias, retreino, profissão e economia |
| `js/individual6B.js` | Integração com a projeção do 6B |
| `js/inventoryUI.js` | Inventário, uso, montaria, carga e operações protegidas |
| `js/main.js` | Inicialização e ligação dos módulos |
| `js/mesaDeliveries.js` | Entregas e recebimento |
| `js/mesaScreen.js` | Visita, salvamentos, cena, projeções e releituras |
| `js/modal.js` | Evolução e confirmação de escolhas |
| `js/rules/reactionRules.js` | Multiplicidade nas reações |
| `js/rules/restRules.js` | Perícias no descanso |
| `js/rules/skill-progression.js` | Validação de faces, vetor e selo |
| `js/skills.js` | Controles de perícia |
| `js/stash.js` | Estado por visita, intenção e conciliação |
| `js/stashPanel.js` | Interface do estoque e inventário pessoal |
| `js/stashRpc.js` | Contratos, timestamps e inteiros sem perda |
| `js/storage.js` | Coleta, hidratação e rascunhos |
| `js/supabaseClient.js` | Transporte das respostas de inventário |
| `js/updateSafety.js` | Barreira de gravação e marcadores |
| `stash.css` | Estilos do depósito |
| `style.css` | Estilos de perícias e interface |

Acompanhar [escritores B](05-escritores.md), [B2](06-escritores.md), [C](07-escritores.md), [complemento](08-escritores.md), [consumidores RET-01](09-consumidores.md) e [correção E2E](10-escritores.md). Os [contratos B](05-contratos-e-homologacao.md) e [B2](06-contratos-e-homologacao.md) exigem data literal, bigint sem arredondamento, releitura após CAS e recibo por intenção. Distribuir conjuntamente os leitores de perícia, os escritores de ficha, o painel, a conciliação e a barreira. A pausa administrativa não restaura o escritor antigo.

## Ferramentas e distribuição

| Verificação local | Resultado e efeito para DEP-03 |
|---|---|
| Node e npm | 24.12.0 e 11.21.2 consultados localmente. Não havia as três dependências resolvidas em node_modules desta worktree. Nenhuma instalação realizada. |
| package-lock.json | supabase-js 2.118.0, CLI Tauri 2.11.2 e plugin updater JS 2.14.1. Conferir também dist/js/vendor/supabase.js, pois o frontend é estático. |
| Rust | rustc 1.95.0, Cargo 1.95.0, LLVM 22.1.2, x86_64-pc-windows-msvc. Mínimo declarado 1.90. Aviso local de canonicalização do caminho do usuário, sem prova de build nesta etapa. |
| Cargo.lock | Tauri 2.12.5, tauri-build 2.7.4, runtime 2.12.2, runtime-wry 2.12.3, updater 2.14.1 e log 2.8.0. Não inferir as versões dos intervalos de Cargo.toml. |
| Ferramentas encontradas por metadados | cl 19.44.35227.0, MSBuild 17.14.40.60911, SDK 10.0.26100.0, NSIS 3.11 e WiX 3.14.1.8722 em instalações/cache. Reconfirmar os binários realmente selecionados. CLI Supabase não localizada no PATH consultado. |
| Identidade | Dark West Character Sheet, DarkWest, com.stefano.darkwest, frontendDist ../dist, sem beforeBuildCommand. targets all e createUpdaterArtifacts ativo. Modo Windows passive do updater não define por si só o escopo do instalador. |
| Atualizador | Capabilities de check, download e install para main. Endpoint `https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json`. SHA-256 do texto UTF-8 da chave pública em tauri.conf.json `eafb54a8aab882549bfcbb932e861d3ecfab4cfd8f77c76cd0de13250cb8521c`. Sem troca de chave ou endpoint. |

O único workflow identificado, .github/workflows/release.yml, usa workflow_dispatch, grupo por tag, windows-latest, Node 20, Rust stable, npm ci e tauri-action em draft com preferência NSIS. Tag informada e revisão de checkout devem ser conciliadas explicitamente. A preferência não garante exclusividade e o workflow compila novamente. Não usar em paralelo nem como substituto da guarda dos bytes homologados. A guarda histórica BLOQUEIO-PUBLICACAO está ausente nesta revisão. A ausência não autoriza nenhum disparo.

scripts/build-release.ps1 inclui compilação, seleção alternativa de instalador, assinatura, manifesto genérico windows-x86_64 e caminhos de publicação com substituição de anexos ou destino main. Não usar o fluxo automático como está. Mesmo sem publicar, escolher o arquivo mais recente não prova identidade. scripts/verify-release-144.cjs é histórico. O processo futuro deve conferir os bytes exatos de uma única candidata, revisar em rascunho e recusar substituição, sob autorização separada.
