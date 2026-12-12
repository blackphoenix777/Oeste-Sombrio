# BL-COM-05 — Validação integrada

**BL-COM-05 VALIDADO PARCIALMENTE.** O PostgreSQL confirmou o débito integral de habilidades, a independência entre instâncias, a resistência por alvo e a concessão das relíquias pelo Xerife. A aceitação de ponta a ponta permanece aberta. As janelas Tauri não produziram a sequência completa de recusa inicial, reinscrição, entrega e convergência. O ensaio com o frontend histórico também terminou por tempo limite.

| Decisão | Parecer | Critério pendente |
|---|---|---|
| Desenvolvimento da COM-24 | NO-GO | Encerrar a pendência de sincronização real e de compatibilidade do bloco anterior. |
| Preparação de publicação | NO-GO | Comprovar transporte, revogação, cliente histórico e casos transacionais restantes. Distribuição bloqueada. |

## Candidata e ambiente

Execução iniciada sob autorização de 10/12/2026 e retomada em 11/12. Worktree `.worktrees/com15`, branch `feature/com15-com17-attack-preparation`, HEAD histórico `668235697f21dff30572e97cf9dbe2d5ad5fc4e5`, com alterações locais. A identificação dos bytes da candidata está no [manifesto](../com21-operacoes-transacionais/manifesto-sha256.tsv). Os 36 hashes anteriores e as 28 migrações foram conferidos antes da instalação. O estado inicial foi preservado em [preflight.txt](evidencias/preflight.txt).

Docker Desktop local, PostgreSQL 17.12, banco `com16_teste`, WAL lógico e rede interna `bl03-74bf6142`. O executor verificou nome, etiqueta, imagem, socket Unix, versão e ausência de portas no banco. O acesso das janelas ocorreu por loopback, com perfis próprios, contas sintéticas e serviços locais de Auth, PostgREST e Realtime. As propostas 1–6 foram instaladas na ordem do manifesto. A proposta 7 encontrou erro de delimitador SQL, sofreu rollback e instalou após correção. Duas correções de função posteriores foram aplicadas ao mesmo banco e incorporadas ao arquivo 7. A instalação completa a partir de um banco vazio com os últimos bytes da proposta 7 ainda precisa ser repetida. [Base](evidencias/base.log) · [Instalação 1–6](evidencias/instalacao-pg17.log) · [Instalação 7](evidencias/instalacao-corrigida.log)

## Relíquias e contratos

A concessão usa a arma física reconhecida, o ID do portador e o registro privado de procedência. `operar_reliquia` confere o Xerife atual, a mesa, o mapa, a versão, o exemplar e o UUID do pedido. O índice único reserva por mesa as posições 1 e 2 para Morgan e a posição 1 para Silas. O catálogo comum não possui os dois modelos sobrenaturais. Compra, saque e fabricação ordinários não escrevem o vínculo privado. A operação de transferência move o mesmo item entre inventários de instâncias e conserva o ID, o histórico e os vencimentos. A interface atual atende portadores de cena controlados pelo Xerife. A transferência para ficha de jogador não está implementada.

| Caso | Resultado desta execução |
|---|---|
| Concessão, replay, solicitante jogador, segunda concessão ao mesmo item | Aprovados na suíte COM-21. O movimento da primeira concessão é único. |
| Nome igual e arma comum | O disparo sem munição foi recusado. O nome da arma não habilitou a relíquia. |
| Revólver vinculado | O disparo registrou custo zero de munição e consumiu ação e investimento do 6B. Replay conservou os saldos. |
| Baioneta | A concessão sem intervalo foi recusada. O Xerife configurou 3 e 7 segundos em duas mesas sintéticas. O relógio é o do PostgreSQL. O teste de disparo preparou um vencimento no passado para exercitar a recuperação. |
| Portador e clonagem | A troca de instância conservou os vencimentos armazenados. O salvamento de uma cópia portadora com o mesmo ID foi recusado. |
| Cobertura pendente | Concessão direta por ex-Xerife, emissão simultânea dos dois exemplares e tentativa de terceiro, compra/loot/fabricação dirigidos às duas relíquias, restauração obsoleta após transferência, alteração do intervalo pelo jogador e reconexão durante espera real. |

Os valores de laboratório não definem intervalo narrativo. O Xerife determina o inteiro positivo em segundos na concessão. O mecanismo conserva o prazo registrado pelo servidor quando muda o portador. [Concessão e transferência](evidencias/transferencia-reliquia.log) · [Mesa de três segundos](evidencias/final--segundos-teste=3.log) · [Mesa de sete segundos](evidencias/final--segundos-teste=7.log) · [Disparo especializado](evidencias/focal.txt)

## Execução por grupo

Os argumentos indicam modos do mesmo executor. O modo `--concorrencia` da COM-21 escolhe outro caminho de execução. Os resultados abaixo incluem a invocação ordinária e a concorrente quando ambas aparecem. Os tempos nos índices são por processo, incluindo criação das fixtures.

| Grupo | Resultado | Evidência |
|---|---|---|
| BL-COM-03/04 de cliente | Esforço corporal, vitalidade, preparo, clientes COM-18/19/20, iniciativa/orçamento, mira, 6B da instância e Turn Tracker passaram nos ensaios indicados. COM-13 registrou 66 verificações de interface e o Turn Tracker registrou 28. | [Componentes](evidencias/componentes-final.txt) · [Mira](evidencias/retorno-com13-progressive-aim-ui.log) · [Tracker](evidencias/retorno-turn-tracker-ui.log) · [6B da instância](evidencias/xer06-final.log) |
| PG17 COM-16/18/19/20 | COM-16 aprovado. Resolução com COM-21/23, confirmação dividida e intervenção aprovadas após os ajustes. Houve disputa entre sessões nas suítes COM-18/19/20. | [Execuções iniciais](evidencias/pg.jsonl) · [Retestes](evidencias/pg-reteste.jsonl) · [Confirmação e intervenção](evidencias/focal.txt) · [COM-18 completa](evidencias/contratos.txt) |
| COM-21 DEC-01 a DEC-07 | Os executores cobriram recarga, aprimoramento, transferência, retenção e reconciliação, suspensão, autoridade monetária e fabricação. Passaram os modos de ofícios, origem ampliada, criaturas e as combinações de concorrência registradas. | [Origem ampliada final](evidencias/final--origem-ampliada.log) · [Retestes](evidencias/pg-reteste.jsonl) |
| COM-22 simulada | O cliente simulado passou os cenários de falha, releitura, substituição do canal e respostas em trânsito do executor de recuperação. | [Execução inicial](evidencias/clientes.jsonl) · [Reteste](evidencias/componentes-final.txt) |
| COM-23 | Duas instâncias do mesmo molde, três ações do Verme, custo dois, saldo um, recusa por insuficiência, alvo objeto, ausência de ferida e rollback por falha injetada. A Gosma cobrou uma vez, manteve resistências independentes e recusou repetição. Os dois intervalos do Carvão conservaram unidades e rolagens distintas. A geometria e os efeitos narrativos ficaram com o Xerife. | [Modos ordinários](evidencias/pg-reteste.jsonl) · [Disputa de habilidade](evidencias/disputa-final.log) |

Na disputa final, duas conexões tentaram usar Quebrar Objeto na mesma versão de ação. O saldo passou de 3 para 1, a versão de 1 para 3 e o concorrente recebeu SQLSTATE `55P03`. A fixture de rollback injetou uma falha antes da gravação do recibo e conferiu que o saldo continuava em 3. A limpeza da primeira disputa tentou excluir a mesa com combate aberto e recebeu `22023`. O reteste encerrou o combate antes da exclusão. [Primeira disputa](evidencias/disputa-criatura.log) · [Reteste](evidencias/disputa-final.log)

## Realtime, privacidade e compatibilidade

A primeira tentativa nativa autenticou uma janela, mas o PostgREST devolveu 401 na abertura da mesa. O diagnóstico identificou o papel vazio nas contas sintéticas. A correção local dessas contas produziu HTTP 200 na consulta de controle. Na repetição, as duas janelas registraram inicialização. O instrumento de recusa controlada estava instalado no proxy, porém os registros não comprovam que ambas alcançaram a primeira inscrição. O ensaio independente com dois tokens reais de participantes também expirou na inscrição. Não houve par de evidências de commit, sinal recebido e releitura nas duas janelas. [Resposta inicial](evidencias/diagnostico-auth.json) · [Controle após correção](evidencias/auth-retomada.json) · [Janelas](evidencias/nativo-retomada.log) · [Transporte sem interface](evidencias/sinal-direto.log)

Foram examinadas 118 entradas de funções e 24 tabelas dos dois schemas privados selecionados. As 24 tabelas tinham RLS, estavam fora das publicações e não concediam escrita nem TRUNCATE a authenticated. A RPC de concessão, de owner postgres, estava disponível para authenticated, com conferência de mestre em seu corpo. Anon e service_role não tinham EXECUTE nela. A inspeção do catálogo e os testes de papéis não comprovam a ausência de vazamento no transporte após revogação. [Catálogo de funções](evidencias/catalogo-funcoes.jsonl) · [Catálogo de tabelas](evidencias/catalogo-tabelas.jsonl) · [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

O ensaio misto usou fontes históricas e da candidata em um shell Tauri de teste previamente construído. A abertura conjunta não completou o roteiro de salvamento. Nenhum build novo desta execução recebeu aceite. O binário instalado não foi iniciado. A versão e o hash da instalação pública foram lidos localmente. [Roteiro misto](evidencias/compatibilidade.log) · [Identificação do executável](evidencias/instalacao-publica-final.json)

## Desempenho e correções

Foram recolhidas 48 medições com planos, em volumes de 220, 1.000, 10.000 e 50.000 entradas. Na maior fixture, a primeira página da consulta de quatro argumentos levou 6.825,512 ms e 1.108,007 ms nas duas passagens. O histórico individual levou 55,366 e 64,576 ms. São tempos de execução no banco local. O custo de polling e reinscrição sob carga permanece sem medição conclusiva. [Planos e tempos](evidencias/volume.json)

As correções incluíram a coluna ambígua de estado na recarga e a distinção entre exclusão legítima da mesa e troca manual de vínculo. O cliente deixou de conservar como incerto um HTTP 409 confirmado. As fixtures passaram a copiar os módulos de regras por arquivo, aguardar inscrição e releitura, conferir as ACLs da assinatura instalada e preservar o nome protegido na procedência ao testar uma edição independente. O transporte do navegador de teste passou a encerrar pedidos pendentes quando o navegador fecha. Os primeiros erros e as reexecuções permanecem no diretório de evidências.

## Matriz de pendências

| Caso obrigatório | Situação para a próxima validação |
|---|---|
| Realtime nativo | Reproduzir a recusa inicial nas mesmas duas janelas. Medir reconexão automática, evento, releitura, revisão e interface sem reabrir a mesa. Repetir a revogação durante assinatura e resposta em voo. |
| Segurança no transporte | Capturar os campos recebidos por jogador e ex-Xerife após troca de autoridade, ficha, mapa, mesa e logout. Repetir separadamente para 6B Secreto, saldos, recibos e habilidades ocultas. |
| Compatibilidade | Completar a matriz de ficha avulsa, mesa nunca aderente, aderente, drenagem, suspensão e reativação no histórico e na candidata, incluindo a mensagem de salvamento recusado. |
| Identidade | Demonstrar em duas interfaces a mesma instância em mapas diferentes, orçamento único e ausência de aplicação duplicada do efeito depois da movimentação. |
| Concorrência | Concluir a matriz cruzada, inclusive ataque contra recarga, compra contra fabricação, ferimento contra intervenção, suspensão e revogação durante pedido, com fotografia anterior e posterior para cada par. |
| Relíquias e bestiário | Completar as negativas indicadas acima, espera cronometrada da Baioneta com desconexão, imunidades tipadas e regressão nativa por modalidade de criatura. |
| Reprodutibilidade | Reinstalar os bytes finais das sete propostas desde a base vazia e repetir a matriz no build de teste da candidata. |

## Limpeza

Os inventários finais conservam os mesmos dois contêineres externos e os mesmos 45 volumes. As quatro redes externas conservaram os nomes. A rede padrão `bridge` tem outro ID após a retomada do Docker Desktop. A remoção usou a etiqueta exclusiva do laboratório. O diretório de perfis e temporários foi removido. A instalação pública identifica versão 1.4.8 e SHA-256 `0cc029a647b6c95ae91269d16bb4350263215f82fa8254450ee9b93b0f913605`, igual ao valor anteriormente registrado para o instalador. O executável público ficou fora dos ensaios. [Inventário anterior](evidencias/initial.json) · [Inventário final](evidencias/final.json) · [Conferência de resíduos](evidencias/residuos.json) · [Integridade das evidências](evidencias/manifesto-sha256.tsv)
