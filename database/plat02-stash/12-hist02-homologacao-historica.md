# PLAT-02 • HIST-02 • Reconstrução e homologação histórica da COM-22A

**15/12/2026 • APROVADA em laboratório local. GO para encerrar a homologação técnica.**

Os quatro critérios pendentes passaram na base reconstruída. A [matriz consolidada](12-matriz.md) contém 94 aprovações, nenhuma reprovação, nenhum inconclusivo e nenhum caso não executado. Mantivemos o alcance das 90 provas anteriores e repetimos os controles que dependiam da reconstrução. Esta execução não autoriza implantação, ativação, merge, distribuição ou publicação.

| Critério | Resultado | Prova decisiva |
|---|---|---|
| S24 • COM-22A | APROVADO | Guardas oficiais executadas. Cadastro e perfil, convite atual e sessão legítimos, convite antigo bloqueado, Storage e Realtime reais. |
| A2-18 • Privacidade do inventário | APROVADO | Titular e Xerife leem. Outro jogador, outra mesa e externo não acessam o inventário. A troca de autoridade e a remoção surtiram efeito com sessões já emitidas. |
| B24 • COM-21 e COM-22A | APROVADO | A custódia atravessou o estoque sem duplicação. Compra, oferta, recibos e salvamentos protegidos respeitaram os dois regimes. |
| B2-17 • Segurança e privilégios | APROVADO | Oito RPCs recusaram anon. Auxiliares e tabelas privadas permaneceram inacessíveis aos clientes. A conciliação após remoção ficou limitada ao autor e ao seu comprovante. |

## Referências e integridade

A worktree plat02-stash-backend/Oeste-Sombrio entrou limpa em feature/plat02-stash-backend, HIST-01 `cb7cca840dc5f11247d46aee0f9e2c9fcaf43a95`, sobre E2E-01 `dcaccb3a75617f020cb0cd21be749b695b742112`. Main local `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`. Árvore oficial `58cebb071ae983dd8aec703192e025487041c472`. As únicas inclusões desta etapa são documentação e roteiros de laboratório.

Antes do SQL conferimos manifestos, blobs nas respectivas revisões e identidade das 39 unidades mais seis candidatas. As revisões 08–11 da PLAT-02 e 14–16 da COM-22A cobrem respectivamente 67, 95, 119, 5, 12, 16 e 16 entradas. A exceção documentada de representação é tests/rls-table-isolation.sql. Os manifestos históricos conferem com os 9.077 bytes CRLF locais, SHA-256 `ad6f890703096eb7c0b46e3a92c471118469d46a034ef4fff09af7855c056bbb`. O blob LF tem 8.950 bytes e SHA-256 `1c629cfb1c0166b3500bac507e92da005fdb13b68fa9c88da38337ee9853830a`. A única diferença verificada está nos finais de linha. O teste permaneceu intacto.

[Dados sanitizados](12-evidencias.json) registram as revisões, hashes, catálogos e asserções. O [diário](12-migracoes.tsv) identifica os 39 arquivos e horários UTC. A [matriz de contratos e privilégios](12-contratos.tsv) registra as seis assinaturas em cinco estágios. Os pares de permissões indicam EXECUTE efetivo e existência de papel com EXECUTE alcançável por SET ROLE, inclusive o próprio papel. Os [roteiros](../../tests/plat02/hist02/README.md) estão no commit local `7e96c020d704fabc78d07bbe4ea2d19f5144d4fb`. O commit documental é identificável por `git log -1 -- database/plat02-stash/12-hist02-homologacao-historica.md`. O [manifesto](12-manifesto-sha256.tsv) cobre os blobs dos roteiros e entregáveis, exceto ele próprio.

## Laboratório e isolamento

Um ambiente Windows com Docker Desktop, WSL 2 e Engine 29.1.3, contexto desktop-linux e pipe local. A API inicialmente indisponível respondeu após abertura normal do Desktop. Usamos somente imagens locais, sem pull, com PostgreSQL Supabase 17.12.0.000, GoTrue 2.199.0, PostgREST 14.18, Realtime 2.177.1 e Storage API 1.98.7. O teste do slot temporário wal2json retornou LSN. O Storage respondeu 200 em /status após a inicialização. Os identificadores de imagem, limites e horários constam de limpeza.state no JSON.

Identificação exclusiva plat02hist-1d99dbb4. Os cinco serviços ficaram na rede interna. Um encaminhador TCP com destinos fixos ligou as portas 56381–56385 somente a 127.0.0.1. O servidor de interface local usou 56999. As massas, contas e chaves foram sintéticas. PostgreSQL e Storage usaram armazenamento temporário. A hospedagem do projeto, backups reais, instaladores e aplicativo oficial ficaram fora do ensaio.

Amostra inicial de 1.428.752 KiB físicos e 6.005.452 KiB virtuais livres, com 23.395.422.208 e 59.435.577.344 bytes disponíveis em C e F. Antes do provisionamento havia 1.899.760 KiB físicos e 4.727.592 KiB virtuais livres. Limites de 640, 120, 120, 360, 240 e 76 MiB para banco, Auth, REST, Realtime, Storage e encaminhador. Uma amostra chegou a 587.600 KiB físicos livres. Os testes de navegador foram seriados com pelo menos 1.290.016 KiB físicos livres nas três amostras de partida. Nenhum contêiner registrou OOM ou reinicialização.

## Proveniência da reconstrução

1. PostgreSQL e os serviços Supabase forneceram papéis, esquemas, catálogos e contratos de auth.users e storage.objects. A infraestrutura de teste configurou apenas credenciais locais, suporte ao Realtime e dependências do serviço.
2. O suporte prévio às migrações veio dos trechos estruturais de tests/plat02/baseline.cjs para mesas, membros_mesa, fichas, eventos_mesa, usuarios, nove políticas e o vínculo de cadastro. A estrutura mínima incluiu usuarios.username e email em texto e eventos_mesa.conteudo em jsonb para as referências das funções recuperadas. Esses elementos são suporte sintético aos contratos. Não representam uma cópia física do esquema hospedado. Não executamos as funções substitutas nem o caminho auxiliar de F1/F2 desse arquivo.
3. Os cinco DDLs vieram de [11-estruturas.json](11-estruturas.json). O comparador confrontou corpos, DDLs da HIST-01 e DDLs anteriores à F1 com os hashes preservados e cat0 da COM-22A. **15 de 15 conferências exatas**. As únicas reversões de cabeçalho foram retirar o SET de handle_new_user e repor public, pg_temp em iniciar_nova_sessao_mesa. Permaneceram os dez CRLF do corpo de cadastro e as quebras finais. Após criar cada objeto conferimos prosrc e pg_get_functiondef no próprio PostgreSQL.
4. Para cada uma das cinco funções, o estágio inicial de 14-evidencias-f1-f2.json forneceu ACL concedida por postgres, sem repasse. O evento ensure_rls veio da HIST-01 e foi comparado com o catálogo anterior à F1 do relatório 15. A função de convite atual entrou pela unidade oficial 6, `20261109171323_restrict_membership_events_and_sheet_reads.sql`. As referências a políticas foram observadas no catálogo e comparadas, por nome e objeto, com o relatório 15.
5. O bootstrap ocorreu antes da posição 1. A execução pelo driver pg utilizou os blobs oficiais diretamente, em ordem, com transações explícitas ao redor das unidades 36 a 39. O diário externo só recebeu linhas após o retorno da execução e, nessas quatro unidades, do commit. Não se escreveu em schema_migrations, não houve repair nem simulação de registros. O ensaio comprova aplicação SQL local, sem alegar teste de implantação pela CLI.

## Guardas e efeitos

As leituras de catálogo em REPEATABLE READ e somente leitura encontraram seis assinaturas únicas, todas sob postgres e SECURITY DEFINER. O helper é SQL e as outras cinco são PL/pgSQL. Não houve alteração de corpo, assinatura, retorno ou proprietário. A impressão dos nomes e OIDs permaneceu igual dentro do laboratório. O namespace public tem proprietário pg_database_owner e USAGE público. CREATE efetivo somente para pg_database_owner, postgres e supabase_admin. Nenhum caminho de criação para anon, authenticated, authenticator ou service_role por direitos próprios, herança ou SET ROLE.

O evento único ensure_rls estava habilitado em O, dono postgres, ddl_command_end, ligado a rls_auto_enable para CREATE TABLE, CREATE TABLE AS e SELECT INTO. O gatilho único on_auth_user_created em auth.users estava habilitado em O, tipo 5, AFTER INSERT por linha e ligado a handle_new_user. Contamos 21 referências ao helper em 19 políticas distintas, três delas de Storage. Zero dependentes catalogados do convite antigo. Isso não exclui consumidores externos.

| Função | EXECUTE após A | Após F1 | Após F2 e B | Configuração |
|---|---|---|---|---|
| handle_new_user() | 5 | 2 | 2 | Ausente até F1 |
| rls_auto_enable() | 5 | 2 | 2 | pg_catalog |
| is_mestre_da_mesa(uuid) | 5 | 3 | 3 | Vazia explícita |
| iniciar_nova_sessao_mesa(uuid) | 5 | 3 | 3 | public, pg_temp até F1 |
| entrar_na_mesa_por_codigo(text) | 3 | 3 | 3 | Vazia explícita |
| entrar_mesa_por_codigo(text) | 5 | 5 | 2 | Vazia explícita |
| **Total** | **28** | **18** | **15** | |

Duas concessões correspondem a postgres e service_role. Três incluem authenticated. Cinco incluem ainda PUBLIC e anon. F1 retirou dez permissões e fixou pg_catalog, public, pg_temp para cadastro e início de sessão. F2 retirou três apenas do convite jsonb. O convite uuid não mudou. Cada concessão, concedente e opção de repasse confere com cat0, cat1 ou cat2 do relatório 14. Nenhuma permissão negada reapareceu por herança ou SET ROLE.

| Posição COM-22A | Unidade | SHA-256 executado | Comandos / DO |
|---|---|---|---|
| 36 | 20261213155349_com22a_a.sql | `d175a246c188c0ffb70f610e2637ac0a8bc79cabbeb16860fd996aa88bf9667f` | 25 / 2 |
| 37 | 20261214025821_com22a_f1.sql | `d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce` | 5 / 1 |
| 38 | 20261214025824_com22a_f2.sql | `3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5` | 5 / 1 |
| 39 | 20261214112618_com22a_b.sql | `b1a4d0f5ce3a9eb379e9250b3a39cc04a31f3337394ae539d507fc8cfbe09035` | 5 / 1 |

F1 e F2 executaram os blocos de guarda originais sem troca de constantes ou precondições. A posição 39 retirou somente fichas de supabase_realtime. A comparação incluiu nomes, colunas e filtros. Restaram eventos_mesa, itens_entregues_pendentes, mesa_6b_aberto, mesa_6b_instancia, mesa_combate_sinais, mesa_mapa_sinais, mesa_token_status, mesa_tokens, mesas. As quatro políticas de fichas conservaram a mesma impressão das expressões e nomes.

## Candidatas PLAT-02 sobre as 39 unidades

A ordem abaixo é exclusiva das candidatas. Os hashes conferem com o manifesto 10. Em cada ensaio de reversão trocamos somente o COMMIT terminal por ROLLBACK em memória. Antes de aplicar o blob original, exigimos igualdade das seis impressões de catálogo anteriores. O arquivo original retornou COMMIT. Não houve adesão espontânea no banco recém-construído. As mesas, adesões ao 6B e à COM-18 e registros de stash_controle continuaram em zero até a preparação explícita das massas.

| Ordem | Candidata | SHA-256 | Funções / gatilhos / relações / índices após commit |
|---|---|---|---|
| 1 | A-stash-coletivo.sql | `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` | 210 / 84 / 104 / 69 |
| 2 | A2-inventario-pessoal.sql | `2635bd6a7c33811d8a311cb75047cb58533b6b94381ff3a4e0627591a472d4c8` | 216 / 87 / 105 / 70 |
| 3 | B-integracao.sql | `63a8c8a25ccb9d52776cb7c4598f22e22d61704b5d30d2244cf12dde5da71eb1` | 216 / 87 / 105 / 70 |
| 4 | B2-continuidade-funcional.sql | `df6c0d28a664aab0a3ce1b404317a3ba2cd7157d46698897a51fb953be972fc8` | 233 / 90 / 106 / 71 |
| 5 | C-correcoes-integradas.sql | `1fa9121be12ae4ccb794bc60c21726e7693ad94a6c337c39df9e22db973af051` | 235 / 90 / 106 / 71 |
| 6 | RET01-pericias.sql | `d71dd54ffa0c287fd1843f3528550c71c1dc56253130d3e60d76fc7682f27d34` | 238 / 92 / 106 / 71 |

As contagens se referem ao recorte do roteiro hist.cjs, incluindo pg_class de public e com13_integridade, gatilhos não internos e índices dos dois esquemas. As impressões das 32 políticas do recorte e das nove relações publicadas permaneceram constantes em todas as candidatas. A verificação após RET-01 é uma fotografia adicional, sem migração 40. O provisionamento explícito nos dois regimes permitiu operar o estoque.

## Controles executados

### S24 • SQL, Auth, PostgREST e Storage

- **security12** confirmou cinco identidades e cinco perfis com username e email e renovou a sessão do titular sem mudar sua identidade. Uma tabela sintética criada em transação recebeu RLS via evento e a criação foi revertida.
- A RPC legada retornou SQLSTATE 42501 sob anon e authenticated. Por HTTP os códigos foram respectivamente 401 e 403. A contagem de vínculos e a revisão ficaram intactas. O convite atual devolveu 400/22023 para código inválido e o UUID correto para o código válido com espaços e caixa alterada. A reentrada manteve uma participação.
- O helper distinguiu Xerife e jogador. O início de sessão por jogador e anon retornou 403 e 401, sem evento. A chamada pelo Xerife atualizou três fichas e produziu um único evento.
- **objects12** enviou um arquivo sintético ao bucket mesa-maps pelo Xerife e conferiu os bytes nas leituras dele e do titular. Externo e jogador removido receberam 400/not_found. Sem cabeçalho de autorização houve 400/Error. Esta é prova da resposta sem credencial, sem inferir um código SQL por trás dela. Escrita de outro jogador recebeu 400/Unauthorized. Um membro ativo manteve leitura 200. Exclusão pelo Xerife retornou 200 e a chave sumiu do catálogo.

### A2-18 e B2-17 • Titularidade, acesso e revogação

- **privacy12** trabalhou com duas mesas. Titular e Xerife viram os nove itens da ficha. Outro membro leu seu inventário próprio e não o alheio. Outro jogador, convidado, externo e ID de ficha de outra mesa receberam 403/42501. Sem autenticação houve 401/42501. A seleção direta de fichas ocultou as linhas alheias e as atualizações sem titularidade atingiram zero linhas. O titular salvou uma nota. O Xerife não pôde depositar pelo titular.
- Ao mudar o mestre, o novo Xerife obteve a leitura e o histórico. O anterior perdeu esses acessos e não iniciou sessão. Após a remoção do membro, inventário, estoque, recibo completo e movimentação retornaram 403. A RLS histórica de SELECT permite ao titular ler sua própria ficha por usuario_id. **boundary12** confirmou uma linha própria e zero da ficha alheia. Essa leitura não concedeu acesso ao estoque ou histórico da mesa.
- Corrigimos apenas uma expectativa do roteiro. A consulta de recibo alheio retorna o UUID fornecido e a situação desconhecido, sem revelar conteúdo ou existência. A tentativa de encerrá-lo recebeu 409/PT409. O ensaio repetido confirmou o objeto exato. Após revogação, a consulta mínima da própria operação confirmada retornou apenas op e situacao.
- O catálogo final mostra 42 funções internas e oito públicas nos prefixos selecionados. As oito públicas permitem authenticated, sem EXECUTE para anon ou service_role. Nas internas os três papéis não receberam EXECUTE. Não se detectou PUBLIC, repasse ou caminho adicional para os clientes via SET ROLE nesse recorte. As 22 tabelas privadas têm RLS e nenhum privilégio de leitura ou escrita para os clientes examinados.
- **boundary12** executou as oito assinaturas públicas sob anon e confirmou 42501 com identificação da função. Em controles positivos, clientes autorizados usaram acesso, inventário, leitura do stash, movimentação, histórico, recibo, operação pessoal e estado do autor. Leitura direta de equipamentos e invocação da auxiliar privada falharam sob os dois papéis de cliente e funcionaram sob postgres. A seleção do esquema privado pelo PostgREST retornou 406/PGRST106.

### Sinais efetivos

**real** comparou o titular e um externo em duas rodadas com reconexão e renovação. **boundary12** comparou um membro ativo e um removido. Em cada par os dois canais confirmaram adesão e extensão postgres_changes. O positivo recebeu exatamente um sinal da mesa correta, com incremento unitário e somente mesa_id e revisao. O negativo permaneceu aberto, sem eventos novos, incluindo 1.400 ms após a ação pareada. A compra foi relida no inventário e a repetição foi identificada. O controle após remoção usou a mudança de acesso ao estoque. Esses resultados cobrem os canais observados de mesa_combate_sinais. Não extrapolamos a janela de observação para outros canais ou para o serviço hospedado.

### B24 • Custódia e proteção dos escritores

**com2112** depositou e retirou a mesma instância para outra ficha nos regimes tradicional e COM-18. A quantidade total permaneceu 31 antes da compra. Repetir o UUID retornou o recibo original. Alterar os termos, reaplicar fotografia antiga, adulterar saldo ou introduzir item sem origem falhou. A ficha conservou os dados. A compra única passou de 800 para 799,90 nos dois regimes. A rota histórica incompatível foi recusada com 55000 na mesa tradicional, que usou a operação pessoal. Em COM-18 o contrato COM-21 efetivou a compra, bloqueou o depósito durante a oferta e transferiu sete unidades no aceite sem duplicar a pilha.

### Regressões de interface

Sessões independentes em Chrome local com controladores do projeto e serviços reais. O encaminhador atrasou ou interrompeu o transporte nos pontos previstos. Não produzimos respostas fictícias de sucesso. Em cada visita, jogador e Xerife ficaram conectados.

- **ret** confirmou Alquimia 5, Profissão 8 → 9 → 10 → 9, semanas 1 → 2 → 3 e meio dia preservado. A representação de nível 10 persistiu após saída e retorno. A fotografia incompatível recebeu PT409.
- **rev** reteve a resposta 200 após a operação. Houve revogação, reconexão e troca de conta. A resposta obsoleta não recuperou a mesa nem eliminou o marcador. A barreira PLAT-03 só foi liberada após o autor conciliar a confirmação.
- **absent** interrompeu antes do envio. Sem comprovante e sem acesso, a situação permaneceu desconhecida, o UUID permaneceu salvo e a atualização bloqueada. Após restauração do vínculo, consulta e encerramento explícito da ausência removeram o marcador.

Não identificamos novo defeito funcional nesse recorte. Não alteramos contratos, permissões ou regras de produto. As decisões DEC-PLAT02-01 a 15, RET-01 e E2E-01 permanecem vigentes. A separação entre débito transacional de munição e mira e rolagem principal local continua válida. A homologação não certifica atomicidade conjunta do ataque nem executou o instalador.

## Encerramento

Antes da parada havia zero sessões em auth.sessions e zero objetos em storage.objects. Isso não prova invalidação instantânea de JWTs. Entre 11h57 e 11h58 de Brasília encerramos os seis contêineres com espera sem prazo de força e removemos os recursos por identidade verificada. **PostgREST registrou saída 255 durante a parada solicitada**, depois dos testes. Os outros cinco saíram com zero. A causa específica do código não foi determinada. Não houve reinício, OOM ou falha de serviço observada durante os controles válidos.

As duas redes exclusivas foram removidas. A comparação por identidade coincidiu com o inventário anterior de 2 contêineres, 4 redes, 45 volumes e 10 entradas de imagem. A pasta protegida com dados, chaves e contas temporárias foi removida após verificar seu caminho e a ausência de pontos de nova análise. Às 11h58min06s não havia pasta, processo identificado pelo nome do laboratório ou ouvintes nas seis portas verificadas. Docker Desktop permaneceu disponível.

**Parecer final**. GO para o encerramento técnico local da homologação PLAT-02. Não há pendência funcional entre os 94 critérios no alcance documentado. A versão pública 1.4.10, a main, as 39 unidades e as seis candidatas foram preservadas. Nenhum acesso a Produção ou Homologação remota foi feito. Qualquer preparação operacional para implantação em outro ambiente exige decisão e autorização próprias.
