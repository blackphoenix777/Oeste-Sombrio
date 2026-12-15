# PLAT-02 • 08 • Homologação complementar

**NO-GO para encerrar a homologação e avançar.** Em 14/12/2026, quatro dos 17 critérios pendentes passaram no recorte exercitado, um falhou e 12 permanecem inconclusivos. Com os 77 resultados preservados, a [matriz de 94 critérios](08-matriz.md) soma 81 APROVADOS, 1 REPROVADO, 12 INCONCLUSIVOS e 0 NÃO EXECUTADOS. Partes da integração não puderam ser executadas. A classificação consolidada conserva as provas parciais anteriores.

## Identidade e preparação

- Branch feature/plat02-stash-backend, worktree plat02-stash-backend/Oeste-Sombrio. HEAD inicial limpo `0ea604f528b8cc281b7deb32aaccc198f0f0e9ce`, sobre `e720c4daedd0f4415227686278913e5654533dc4`. Main `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`, árvore das 39 migrações `58cebb071ae983dd8aec703192e025487041c472`. Versão 1.4.10 intacta.
- Reutilizados relatório, matriz, evidências, inventário e manifesto de 07, a candidata C e os roteiros de tests/plat02/c. Conferidos os 46 blobs do manifesto 07, SHA-256 `d5ab7738f336c7e379df95ef2b07045220b031c2b14858b8ea81ad40743b0f7e`. Não houve alteração em A, A2, B, B2 ou C. Mantidas DEC-PLAT02-01 a 15.
- Windows, RAM livre inicial de aproximadamente 300 MiB, memória virtual livre de 4,1 GiB, C com 24,2 GB e F com 58,3 GB livres. A RAM livre chegou a aproximadamente 1,1 GiB durante os ensaios. A pasta anterior estava ausente. A limpeza de 07 já havia confirmado a remoção da infraestrutura anterior. A API Docker indisponível impediu renovar o inventário de objetos do daemon.
- O Docker Desktop permaneceu em stopping. A API local pelo pipe retornou HTTP 500. O início normal respondeu que já estava ativo e a reinicialização normal excedeu o prazo. Não houve parada forçada, reinício de WSL ou novo recurso Docker. PostgreSQL 17.12 portátil, pacote do cache offline verificado pelo SHA-256 de A2, pg 8.16.3, autenticação SCRAM, segredo exclusivo, cluster novo em F com ACL restrita, porta 56492, endereço 127.0.0.1, shared_buffers 16 MiB. Validados PID 18964, diretório, porta, endereço, banco e versão. Nenhuma conexão com serviços do projeto.
- O laboratório reproduziu os controles de A2. A2, B, B2 e C passaram por rollback ao fim da unidade e aplicação posterior no clone após A. Zero adesões automáticas, nove relações publicadas, quatro políticas de fichas e oito gatilhos no recorte local. Identidades e dados sintéticos. Houve papéis e claims PostgreSQL, sem GoTrue. O Chrome headless usou perfil descartável e interceptação de rotas da página para ler apenas arquivos locais. [Evidências sanitizadas](08-evidencias.json) e [roteiros](../../tests/plat02/cc/LEIA-ME.md).

## CC-01 • Pré-história

O relatório 14 da COM-22A e o recorte `cat0.fn` de suas evidências preservam os valores esperados. A função atual de convite veio de [20261109171323](../../supabase/migrations/20261109171323_restrict_membership_events_and_sheet_reads.sql). A busca local em Git, inclusive histórico das branches disponíveis, arquivos SQL, evidências JSON/TSV, scripts e testes, encontrou também a cópia de security-table-isolation.sql, o bootstrap de testes e variantes sintéticas. Nenhuma dessas variantes recuperou os outros cinco corpos originais. O controle de catálogo executado nesta rodada comparou os dois hashes de cada função do clone com o recorte histórico. Apenas o convite atual coincidiu nos dois. A comparação dos corpos independe das alterações posteriores de search_path.

| Assinatura e retorno | search_path pré-F1 | EXECUTE antes, após F1 e após F2 |
|---|---|---|
| entrar_mesa_por_codigo(p_codigo text) → jsonb | "" | ampla → ampla → interna |
| entrar_na_mesa_por_codigo(p_codigo text) → uuid | "" | cliente → cliente → cliente |
| handle_new_user() → trigger | herdado | ampla → interna → interna |
| iniciar_nova_sessao_mesa(p_mesa_id uuid) → jsonb | public, pg_temp | ampla → cliente → cliente |
| is_mestre_da_mesa(p_mesa_id uuid) → boolean | "" | ampla → cliente → cliente |
| rls_auto_enable() → event_trigger | pg_catalog | ampla → interna → interna |

Todas têm dono postgres, SECURITY DEFINER, retorno escalar e sem sobrecarga. A ACL interna inclui postgres e service_role. Cliente acrescenta authenticated. Ampla inclui também anon e PUBLIC. O concedente é o proprietário, sem opção de repasse. F1 protege os caminhos de handle_new_user e iniciar_nova_sessao_mesa com pg_catalog, public, pg_temp. O vínculo on_auth_user_created é AFTER INSERT por linha em auth.users. A guarda também verifica ensure_rls, criação em public, herança, SET ROLE e as 21 referências em 19 políticas, três em Storage. F2 exige ausência de dependência registrada no convite antigo. As assinaturas, hashes do corpo e DDL, configurações e concessões históricas estão reproduzidos sem OIDs no JSON 08.

As duas guardas originais foram tentadas sem edição. A primeira parou em handle_new_user, a segunda em entrar_mesa_por_codigo, ambas na etapa zero. O auxiliar local A2 reverteu as tentativas, reproduziu separadamente apenas os efeitos de ACL e caminhos no clone sintético e prosseguiu com os cenários independentes. Essa reprodução não equivale à execução de F1/F2. Não houve repair nem registro de aplicação. Não se inferiram definições a partir de hashes.

O relatório 06 da COM-22A identifica uma fonte protegida anterior à 1.4.9. A revisão automática de aprovação rejeitou a operação de decifrar e inspecionar o contêiner DPAPI porque pode incluir dados de Produção e o escopo não permite acessar dados reais. Não houve leitura do conteúdo protegido. A intervenção mínima é fornecer um extrato local sanitizado com os cinco DDLs pré-F1 e as tags do evento administrativo, sem linhas, segredos ou sessões, com proveniência verificável. Conferir os hashes antes de usá-lo. Alternativamente, sob autorização futura, consultar exclusivamente o catálogo das cinco assinaturas e o gatilho ensure_rls em fonte estrutural confiável. Restringir a pg_get_functiondef, hash do corpo, assinatura, retorno, dono, configuração, modo, ACL e tags. Para uma fonte posterior exigir comprovação de continuidade dos corpos e das alterações de configuração e coincidência exata da definição reconstruída com a referência pré-F1. Recusar divergências. Reexecutar a sequência genuína com as guardas intactas.

## CC-02 • Compatibilidade e capacidade

S20, B13 e B2-12 passaram no alcance definido no [inventário por escritor](08-escritores.md). Os módulos de inventário das dez tags v1.4.1 a v1.4.10 geraram 40 verificações. Dez fotografias atuais foram aceitas e 30 tentativas incompatíveis recusadas. O adaptador enviou a projeção ao banco local, sem instalar binários nem simular login como aprovação. B23 e B2-15 continuam limitados pela ausência de visitas completas e pelo defeito de representação.

O 6B individual ativo, sem COM-18, registrou uma única baixa de 2 para 1, um avanço de versão e o mesmo UUID no recibo em CONSUMO fora de combate e ATAQUE no turno. Replay não repetiu a baixa. A RPC pessoal incompatível foi recusada. A prova de C para mira e munição continua delimitada ao débito transacional. A rolagem principal local de ataque e dano permanece separada.

## CC-03 • Profissão e retreino

Foram consultadas as regras da worktree em [Tempo Livre](../../dist/data/regras/tempo_livre.json), [Sistema de testes](../../dist/data/regras/sistema_de_testes.json), [modificadores](../../dist/data/magias/magias_buffs.json), [COM-21](../com21-operacoes-transacionais/07-integridade-monetaria-fabricacao.md), cylinder.js e os contratos B2 e C. Não foi localizada edição paginada independente do livro. O teste passivo de Profissão usa o maior 6B disponível, a rolagem de perícia ou d4 menos dois sem treinamento e os modificadores permitidos. Uma semana gera um pagamento. A rota de remuneração alternativa da COM-21 não foi estendida à mesa tradicional.

As amostras partindo de 799,85 renderam 9, 12 e 16 e preservaram centavos e 0,5 dia. Foram conferidos cálculo pelas faces, d6 de Orientação Espiritual, combinação com defesa sem acréscimo ao trabalho, rejeições de modificador fixo arbitrário, duplicação, dado adulterado, origem divergente e total informado. Os roteiros também cobriram reenvio, parecer concorrente, reversão, negativa ao próprio solicitante e consulta após revogação. O parecer independente confirma narrativamente o período e a vigência do efeito. O catálogo e o cálculo não provam conjuração ou treinamento.

**B2-07 REPROVADO no limite do retreino.** A transição de 9 para 10 perde informação com a representação atual. A contenção em cylinder.js evita custo e mutação parcial, mas o nível legítimo ainda não pode ser registrado. O inventário descreve a reprodução, o reteste e a correção integral necessária. Não houve nova regra, calendário, permissão ou SQL complementar.

## CC-04 • Visitas e interface

B25 passou no diálogo. O painel real recebeu a projeção bloqueada do banco local. A inspeção visual confirmou controles legíveis, foco visível e quebra dos botões sem rolagem horizontal nas janelas de [1024 px](08-painel-1024.png) e [375 px](08-painel-375.png). Verificados nome do diálogo, estado polite, rótulos, retirada desabilitada, foco inicial, Tab, Shift+Tab, Enter, Escape e retorno ao acionador. Sem certificação geral de acessibilidade. O acionador foi exposto pelo roteiro fora de uma visita para isolar o componente.

O resultado de sess confirma bloqueio de alteração simultânea, rejeição da versão antiga, preservação de campo livre e discriminação do recibo após revogação no banco. Login real, visita simultânea com duas contas, ficha em tela, controle do Xerife conectado, sincronização entre telas, rascunho, queda do serviço, reconexão, renovação, troca de conta, resposta tardia e barreira PLAT-03 no mesmo ciclo ficaram **NÃO EXECUTADOS nesta rodada**. Não se substituiu nenhum desses fluxos por mocks. Os controles parciais de 07 continuam relevantes, sem fechar S29, B17, B18, B20, B21 e B2-16. Não se apagou marcador de operação incerta.

A intervenção mínima é restabelecer o Docker Desktop local sem forçar o encerramento de programas, conferir o contexto e as etiquetas e executar apenas as duas visitas com Auth, PostgREST e Realtime reais, além do PostgreSQL. Incluir controle positivo de sinais e negativo para a conta removida, ensaio de respostas perdidas antes e depois do commit, reconciliação por UUID e confirmação de bloqueio de atualização sem comprovante.

## CC-05 • Limpeza e rastreabilidade

O PostgreSQL encerrou normalmente por pg_ctl smart. Confirmadas ausência do PID ativo do cluster, de ouvinte em 56492 e de processos do laboratório. A pasta exclusiva F:/plat02cc-0ea604f foi removida após conferir caminho, ausência de pontos de reanálise e preservação das evidências. O diretório não existia na conferência final. Nenhum dado real ou backup foi utilizado como massa de teste. Docker Desktop continuou em stopping.

Commit local de correção e roteiros `6184d8a7de95e0d47f2bfc09c7f65ec711f1d768`. O commit documental é identificável por `git log -1 -- database/plat02-stash/08-homologacao-complementar.md`. O [manifesto](08-manifesto-sha256.tsv) usa blobs Git e inclui o escopo anterior na revisão corrente, sem autorreferência. Para conferir 07, usar a revisão original. Sem push, merge, distribuição, alteração da main, publicação, acesso remoto ou ativação. Este relatório encerra o ensaio autorizado e mantém a homologação aberta.
