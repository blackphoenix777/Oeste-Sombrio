# Validação integrada do BL-COM-04

**Parecer técnico — BL-COM-04 PARCIAL. Manter o bloqueio de publicação.** Duas sessões WebView2 reproduziram a retenção de uma justificativa privada no perfil do Xerife após perda da resposta, revogação de autoridade, logout e entrada de outra conta. Houve também falha de entrega de sinais Realtime e a fila de pendências com 50.000 resoluções excedeu dois limites de tempo. A confirmação de ferimentos, o controle de revisão no PostgreSQL e o débito único de reação têm evidências positivas independentes.

Ensaio local `bl03-2ba514b2`, branch `feature/com15-com17-attack-preparation`, HEAD `6682356`, com o conteúdo não commitado da candidata. Versão no projeto 1.4.8. A autorização abrangeu a execução em laboratório. As únicas adaptações foram nas fixtures, serviços locais e sondas de medição. As propostas SQL da candidata foram executadas conforme os arquivos do worktree. Produção e Homologação ficaram fora do ensaio. O bloqueio consta de `database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO`, do script de release e do workflow. Nenhuma correção do produto, migração oficial, publicação ou avanço para COM-21 ocorreu.

## Cobertura do procedimento

| Etapa | Resultado | Evidência e limite |
|---|---|---|
| 1. Ambiente | APROVADO | Contêiner PostgreSQL 17.12 em rede interna, banco `com16_teste`, socket Unix, sem porta PostgreSQL publicada. Auth, PostgREST e Realtime locais, contas sintéticas e perfis WebView2 dedicados. |
| 2. Base | APROVADO | 28 migrações, propostas individual, instância, COM-18A e COM-19 instaladas nessa ordem. Adesões iniciais 0/0/0. Hashes em [base.log](evidencias-bl-com04-2ba514b2/base.log). |
| 3. Regressão | REPROVADO | A suíte original COM-19 interrompeu na tentativa de trocar diretamente o titular de uma ficha. Demais resultados discriminados abaixo. |
| 4. Instalação COM-20 | APROVADO | Intervenções seguidas de reação paga, adesão inicial zero. Mesas com e sem adesão exercitadas. [Hashes das propostas](evidencias-bl-com04-2ba514b2/install.log) |
| 5. COM-20 e volume | REPROVADO | Controle de revisão e rollback passaram. A fixture oficial de reação solicita aprovação com o jogador já no turno ativo. Fila de 50 mil excedeu 120 s. |
| 6. Duas sessões | REPROVADO | Xerife e defensor consultaram projeções distintas, corrigiram, cancelaram e confirmaram. A justificativa privada ficou legível no armazenamento do perfil após a troca de conta. |
| 7. Reconexão e reação | REPROVADO | Releitura e débito único confirmados. O ensaio independente de notificações registrou zero entregas. Há limites na prova de perda de resposta e reconexão detalhados abaixo. |
| 8. Legado e 1.4.8 | REPROVADO | Reconciliação explícita exercitada. O frontend histórico anunciou salvamento bem-sucedido depois de o servidor rejeitar o PATCH. |
| 9. Encerramento | APROVADO para os recursos do ensaio | Etiqueta zerada, inventários externos idênticos, dez perfis descartáveis removidos. Estado do Docker Desktop registrado separadamente. |

## Código e PostgreSQL

| Verificação | Resultado | Observação |
|---|---|---|
| Clientes COM-18, COM-19 e painel COM-20 | APROVADO | Os três programas Node terminaram com código 0. O teste de painel inclui pedido incerto e reconciliação. |
| Regressões COM-15, COM-16 e COM-17 | APROVADO | As primeiras tentativas esbarraram na cópia temporária do diretório de regras. As três suítes originais passaram com o segundo Node instalado, 24.22.3, usando temporários do ensaio. [Códigos de saída](evidencias-bl-com04-2ba514b2/alternativo.log) |
| XER-06 | APROVADO | 35 verificações da regressão de instâncias. [Saída](evidencias-bl-com04-2ba514b2/xerife-6b-xer06-instance-combat-isolado.log) |
| COM-16 PG e COM-18/18A PG funcional e concorrente | APROVADO | Três saídas 0. O motor também produziu uma resolução a partir de sessão nativa. A primeira sonda leu o envelope da RPC e imprimiu campos nulos. A consulta ao registro persistido recuperou acerto, total 11, face de perícia 2, Defesa 1 e custo de ação 1. [Execuções](evidencias-bl-com04-2ba514b2/runs.jsonl) · [Registro do banco](evidencias-bl-com04-2ba514b2/replstate.log) |
| COM-19 PG funcional original | REPROVADO | SQLSTATE `42501` em `proteger_ficha()`. A preparação do caso de transferência tenta editar diretamente `usuario_id`. Essa recusa não demonstra falha de autorização no produto. [Erro original](evidencias-bl-com04-2ba514b2/com19-confirmacao-pg17.txt) |
| Compatibilidade sem adesão à COM-20 | APROVADO em 12 de 13 casos; REPROVADO no caso 7 | A repetição após instalar COM-20 utilizou o wrapper público vigente com o argumento de revisão omitido. A verificação de catálogo específica da assinatura antiga de seis argumentos pertence à etapa 3 e foi retirada apenas desta sonda. O caso de troca de titular voltou a ser recusado. [Casos individuais](evidencias-bl-com04-2ba514b2/isol19-compat.json) |
| COM-20 PG funcional original | REPROVADO | SQLSTATE `22023`, fase `active_turn`. Em transações independentes, os sete primeiros grupos passaram. Os três grupos da reação pararam na mesma preparação. [Erro original](evidencias-bl-com04-2ba514b2/com20-intervencoes-pg17.txt) · [Decomposição](evidencias-bl-com04-2ba514b2/cases.json) |

## Segurança e privacidade

| Verificação | Resultado | Observação |
|---|---|---|
| Owners, execução, caminho de busca e RLS | APROVADO no catálogo inspecionado | Oito rotinas públicas e quatro privadas no recorte da consulta, owner `postgres` e `search_path` vazio. O papel `authenticated` executa as oito públicas e nenhuma das quatro privadas. `anon` não executa nenhuma delas. O catálogo discrimina quais são `SECURITY DEFINER`. Treze tabelas do schema privado com RLS ativo, sem os privilégios diretos testados e fora das publicações. Ambos os papéis sem `USAGE` no schema. Nove tabelas públicas na publicação. [Catálogo, políticas, FKs e grants](evidencias-bl-com04-2ba514b2/catalog.json) |
| Jogador, terceiro, acesso entre mesas e antigo Xerife | APROVADO nos comandos exercitados | Intervenção recusada ao jogador; histórico administrativo recusado ao jogador e à antiga autoridade; consulta de terceiro recusada. O aviso público apareceu ao defensor sem o motivo privado. Em sessão nativa o antigo Xerife recebeu `42501`. |
| Justificativa privada armazenada localmente | REPROVADO | O ensaio descartou a resposta de uma intervenção real. O texto de teste permaneceu legível em `localStorage` após transferência, logout e login de uma segunda identidade no mesmo perfil WebView2. A ausência do texto na interface do jogador não protege os dados em repouso. [Sessões nativas](evidencias-bl-com04-2ba514b2/native-realtime.log) · [Isolamento do caso JavaScript](evidencias-bl-com04-2ba514b2/privacy.log) |

## Concorrência, rollback e reação antecipada

| Verificação | Resultado | Evidência |
|---|---|---|
| COM-19 e COM-20 em sessões PostgreSQL independentes | APROVADO | Ambas as suítes concorrentes saíram com 0. Confirmação contra cancelamento, confirmação contra correção e duas intervenções produziram um vencedor na revisão 1 e um conflito. A sonda registrou o estado e o SQLSTATE por participante. [Resultados de sessão](evidencias-bl-com04-2ba514b2/extended.json) |
| Falha injetada ao gravar sinal de intervenção e recibo de ferimento | APROVADO | A exceção no sinal deixou zero eventos de intervenção. A falha no recibo deixou o cilindro intacto e zero recibos de consumo na COM-19. |
| Reação paga com solicitação válida | APROVADO | A fixture complementar ajustou a iniciativa do NPC **depois** do salvamento da cena e antes de iniciar o combate. Aprovação repetida resultou em uma linha individual `committed` de custo 1, ligada à intenção, à reserva e ao pedido. Dois UUIDs disputaram a resolução; o perdedor recebeu `PT409`. O vencedor foi recuperado pelo mesmo UUID. O ledger permaneceu idêntico entrada a entrada. [Intenção, ledger e recibo](evidencias-bl-com04-2ba514b2/extended.json) |
| Alvo errado, rodada seguinte e combate encerrado | APROVADO | Alvo errado recusado com `42501` e intenção livre. A mudança de rodada e o encerramento pelo controlador impediram a resolução. |
| Falha após comprometer intenção e antes de gravar o ataque | APROVADO | O gatilho de falha injetada abortou a transação. A intenção continuou disponível e a linha do débito anterior foi preservada. |
| Resposta perdida no transporte da **aprovação** em duas janelas e recibo histórico ambíguo | BLOQUEADO para o cenário completo | Repetição da aprovação com os mesmos parâmetros e reconciliação da resolução foram exercitadas no PG. A perda da resposta de **intervenção** foi injetada em WebView2. O caso oficial de recibo antigo parou antes da asserção. Essas evidências não completam os dois cenários originais. |

## Realtime, clientes nativos e compatibilidade

| Verificação | Resultado | Evidência e alcance |
|---|---|---|
| Painel e defensor, revisão obsoleta, cancelamento e tentativa após confirmação | APROVADO | Dois perfis autenticados na mesma mesa. O defensor viu o aviso, recebeu HTTP 409 ao reenviar uma escolha antiga e confirmou outro ferimento. O cancelamento retirou a pendência. O crítico continuou pendente de decisão narrativa. Para as disputas específicas do painel, três resultados sintéticos conhecidos foram semeados separadamente da rolagem real COM-18. |
| 6B próprio e cena compartilhada | APROVADO | Na sessão do Xerife, consequência de cena confirmada na posição 0 e de instância na posição 8. A outra sessão ficou sem a projeção de vitalidade de terceiros. [Saída nativa](evidencias-bl-com04-2ba514b2/native-instances.log) |
| Reler após desconexão e duas leituras concorrentes | APROVADO | A fila convergiu após reconexão e duas releituras. Uma repetição mostrou a revisão nova automaticamente. Essa observação isolada não identifica se o sinal ou uma atualização periódica provocou a releitura. |
| Entrega de sinais em sessões independentes | REPROVADO | A sonda autenticou três sessões, assinou a tabela de sinais e confirmou uma intervenção. Foram observados erros do canal e zero eventos nas três sessões, incluindo as duas autorizadas. O laboratório exigiu ajustar o papel das contas sintéticas, preparar o schema do serviço e habilitar o plugin local de decodificação. Não foi estabelecida a causa final da falha de entrega. [Saída do assinante](evidencias-bl-com04-2ba514b2/signals.log) |
| Atraso e duplicação de uma mensagem **real** capturada; isolamento do terceiro no transporte | BLOQUEADO | A sonda parou ao não receber a primeira mensagem. Zero no terceiro não comprova filtragem quando os destinatários autorizados também receberam zero. |
| Coexistência com 1.4.8 | REPROVADO para o feedback histórico; APROVADO para a proteção do servidor e o feedback da candidata | O frontend histórico 1.4.8 rodou em shell Tauri de laboratório com WebView2 e endpoints locais. Dois PATCH retornaram 409, o método retornou falso e a interface mostrou **“Salvo automaticamente”**. Após releitura, a edição legítima foi aceita. A candidata exibiu **“Salvamento na mesa não confirmado”**. [Transcrição HTTP e interface](evidencias-bl-com04-2ba514b2/mixed2.log) |
| Instalador público assinado no ambiente original dos jogadores | NÃO EXECUTADO | O teste de coexistência preservou a instalação e o perfil reais. |
| Legado anterior à adesão | APROVADO para ataque ambíguo e conciliação explícita | O ataque ambíguo entrou em conciliação; o reconhecido como tratado ficou fora da fila; outro foi reconhecido como pendente. A combinação integral de todas as origens de recibos históricos, registros incompatíveis e reabertura em WebView2 ficou NÃO EXECUTADA. |

## Desempenho

Tempo do servidor em milissegundos, medido por `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` com uma sessão autenticada e dados sintéticos. A quantidade indica resoluções **adicionais**, além das linhas da fixture. A fila estava carregada de pendências reais para aquele defensor. São medições individuais em laboratório, sem SLA definido, sem extrapolação para Produção.

| Resoluções adicionais | Página de histórico, 17 itens | Fila completa | Situação da medição |
|---:|---:|---:|---|
| 220 | 35,30 ms | 292,81 ms | APROVADO. O cenário funcional contou 221 pendências e verificou páginas sem repetição no empate de horário. |
| 1.000 | 32,31 ms | 1.301,33 ms | APROVADO para execução |
| 10.000 | 26,64 ms | 6.870,25 ms | APROVADO para execução, com latência relevante na fila |
| 50.000 | 57,93 ms | Timeout em 35 s e em 120 s | REPROVADO para a fila; APROVADO para a página |

A consulta relacional de ordenação usou `com20_historico` com `Index Only Scan` a partir de 1.000 linhas. A fila agrega as projeções de todas as pendências. O plano externo de uma função não permite atribuir todo o custo observado a um índice específico. A tentativa abortada não produziu plano completo. Plano separado para cada combinação de filtros e página vazia ficou NÃO EXECUTADO. [Planos e buffers](evidencias-bl-com04-2ba514b2/perf.json) · [Segundo timeout](evidencias-bl-com04-2ba514b2/perf50.txt)

## Encerramento do laboratório

| Inventário | Antes | Depois | Conferência |
|---|---:|---:|---|
| Contêineres Docker externos | 2 | 2 | IDs e nomes idênticos |
| Redes Docker externas | 4 | 4 | IDs e nomes idênticos |
| Volumes Docker externos | 45 | 45 | Nomes idênticos |
| Recursos com a etiqueta do ensaio | 0 | 0 | Consulta final separada de contêineres, redes e volumes |
| Perfis WebView2 criados nesta execução | 0 | 0 | Dez perfis removidos após verificação dos processos. Nenhum processo de cliente identificado na verificação final. |

**O laboratório descartável foi removido. A parada completa do Docker Desktop ficou BLOQUEADA.** O Desktop estava desligado antes da preparação. Depois da limpeza havia zero contêineres em execução. O comando de parada normal expirou em 60 segundos e retornou código 1. A última leitura do Windows encontrou seis processos de frontend/backend do Desktop. A verificação subsequente não satisfez a condição para nova parada pelo motor. Não houve encerramento forçado de processos Windows ou WSL. Os arquivos de evidência foram preservados. [Inventário inicial](evidencias-bl-com04-2ba514b2/initial.json) · [Inventário final](evidencias-bl-com04-2ba514b2/final.json) · [Encerramento](evidencias-bl-com04-2ba514b2/encerramento.log) · [Processos nativos](evidencias-bl-com04-2ba514b2/processos-final.json)

## Limites da evidência

A coleta de privilégios cobre as doze assinaturas listadas no catálogo. O helper privado `comprometer_reacao_paga` e o wrapper histórico de `gerenciar_reacao_combate` não tiveram os respectivos ACLs registrados individualmente nessa extração. A resposta da aprovação foi recuperada por repetição no banco. Uma disputa específica entre dois **aprovadores** e uma expiração dentro da mesma rodada, distinta da mudança de rodada e do fim do combate, ficaram NÃO EXECUTADAS. Na primeira tentativa complementar, o caso de alvo errado esperava um código de conflito, mas recebeu recusa de autorização; o encerramento direto também foi recusado. A repetição preservou os contratos do jogo e usou o controlador público para encerrar. [Primeira medição](evidencias-bl-com04-2ba514b2/complementar-inicial.json) · [Repetição](evidencias-bl-com04-2ba514b2/extended.json)

A revisão automática de permissões recusou por limite de uso uma leitura complementar dos logs do tenant Realtime. A consulta não foi executada. Esse limite afetou o diagnóstico da causa, depois de o teste já ter registrado a falha de entrega.

## Propostas para decisão do proprietário

1. **Priorizar o sigilo local.** Preservar no cliente apenas o identificador necessário para recuperar uma intervenção incerta. Reconciliar por consulta autorizada antes de permitir reenvio. Definir o tratamento dos registros locais existentes ao perder sessão ou autoridade. O reteste deve inspecionar o armazenamento do mesmo perfil com duas contas.
2. **Isolar a falha Realtime.** Repetir a entrega com um evento de controle e a mesma publicação, papel e filtro do sinal de combate. Registrar inscrição, leitura do WAL e mensagem recebida. Só então repetir atraso, duplicação, perda e isolamento do terceiro.
3. **Dimensionar a fila de pendências.** Medir separadamente seleção, projeção e serialização. Avaliar leitura paginada com contagem exata e cursor estável que permita alcançar a pendência mais antiga. Repetir as quatro cargas antes de definir um limite operacional.
4. **Corrigir a preparação dos testes.** Usar uma transferência de titularidade suportada e criar a solicitação antecipada quando o ator estiver efetivamente fora do próprio turno. Reexecutar as suítes originais completas, o caso de recibo histórico e a perda de resposta de aprovação em duas sessões.
5. **Coordenar a futura adesão.** O feedback de salvamento do cliente público 1.4.8 é enganoso diante de conflito. Uma decisão de adesão exige plano para os participantes dessa versão e reteste dos impedimentos acima.

Nenhuma dessas propostas foi aplicada à candidata. O parecer é manter o bloco em validação e aguardar decisão do proprietário.

