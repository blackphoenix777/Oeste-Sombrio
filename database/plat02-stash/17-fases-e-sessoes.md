# B02 • Corte, fases e sessões

## Quarentena anterior à posição 40

Em 39, um PATCH do titular e um envio e exclusão de arquivo deram o controle positivo. Uma transação de authenticator sob service_role já tinha atualizado uma linha. Outra mantinha snapshot REPEATABLE READ anterior. Um novo upload transmitiu 24 de 68 bytes. A ordem de isolamento foi a seguinte.

1. Conferir o clone, listar conexões e logins. cron.job e net.http_request_queue ausentes. Nenhuma transação preparada, assinatura lógica de entrada ou servidor estrangeiro. O operador controlava as únicas credenciais administrativas do clone.
2. Aplicar NOLOGIN a authenticator, pgbouncer, supabase_auth_admin, supabase_etl_admin, supabase_read_only_user, supabase_replication_admin e supabase_storage_admin. Nova conexão de authenticator recusada com 28000. O papel pgbouncer estava catalogado, sem instância externa de PgBouncer.
3. Parar somente PostgREST, Auth, Storage e Realtime do clone. O upload incompleto terminou em ECONNRESET, sem objeto. Terminar de forma dirigida a sessão que mantinha o snapshot e confirmar a falha da tentativa subsequente. Concluir e reler a escrita já admitida. Verificar que sobraram somente os dois clientes de manutenção identificados, postgres e supabase_admin.
4. Após a quarentena de 7.047 ms, aplicar [01-fundacao.sql](experimentais-dep03b1/01-fundacao.sql). O bloco exige PostgreSQL 17, histórico 39 e isolamento prévio. Registro próprio `db1.versoes`, diário `db1.marcos` e estado fechado na época 1. Confirmação por releitura em **02:46:03.607 UTC**. A primeira execução da posição 40 começou em **02:46:54.155 UTC**.

A contenção inicial depende do isolamento da máquina, da posse segregada das credenciais do clone, da retirada dos logins e da drenagem. Nenhuma trava criada no passo 4 foi pressuposta nos passos 1–3.

## Sequência do mapa 14

A CLI 3.4.0 aplicou as 39 unidades e as seis seguintes em loopback. Histórico real de 45 posições, sem repair ou inserção manual. [Mapa 14](14-mapa-migracoes.tsv) respeitado no nome, bytes operacionais, hash dos comandos compactos, histórico anterior e posterior e projeção de catálogo. F1/F2 preservadas. O esquema experimental tem histórico separado. A projeção do mapa não inclui todo o catálogo ampliado de B01.

| Posição | Unidade | ms | Estado de ingresso |
|---|---|---:|---|
| 40 | A stash | 910 | Quatro serviços parados |
| 41 | A2 inventário | 915 | Quatro serviços parados |
| 42 | B integração | 797 | Quatro serviços parados |
| 43 | B2 continuidade | 904 | Quatro serviços parados |
| 44 | C correções | 867 | Quatro serviços parados |
| 45 | RET-01 perícias | 798 | Quatro serviços parados |

Antes de cada posição, zero logins e conexões cliente fora dos dois mantenedores admitidos. Banco e intermediário ativos. Total medido de 5.191 ms em 40–45 e 43.373 ms em 1–45, sem preparação, testes ou parada. Saída zero em todas. Nenhuma adesão automática a stash, 6B ou COM-18. Ver `steps` e `migration` no [JSON](17-evidencias.json).

### Exceções sintéticas em 45

Só após completar 45, o operador reativou os logins de authenticator, supabase_auth_admin e supabase_storage_admin e os serviços para a bateria histórica. Nesta janela controlada o bloco 01 registrava fechado e **a guarda de tabela ainda não existia**. O isolamento continuava externo. O pre-request db1test.regressao restringiu identidades REST com UID a cinco novas fixtures da bateria. Não cobre acessos sem UID, Auth, Storage ou SQL direto. Apenas o operador de teste tinha acesso ao laboratório. A sessão antiga recebeu 403 no REST. O refresh real devolveu 200 com a mesma linhagem.

Houve escrita intencional de preparação, regressões, criação de pedido pendente e selo. Essa janela é manutenção sintética explícita, sem tráfego de usuário. Nunca reproduzi-la como janela de compatibilidade hospedada. Em seguida, com REST parado, [02-fronteira.sql](experimentais-dep03b1/02-fronteira.sql) exigiu 45 e fase fechada, registrou o segundo bloco, retirou o pre-request e restringiu a API a db1api. Em ambos os blocos o operador foi supabase_admin.

## Controle transacional final

| Estado | Consulta autorizada | Encerrar intenção ausente | Novo depósito |
|---|---|---|---|
| fechado | Sim | Não | Não |
| conciliar | Sim | Somente com confirmação e época atuais | Não |
| mediado | Sim | Não | Somente com licença e autoridade atuais |
| Ausente, contraditório, indisponível ou obsoleto | Pode falhar, manter incerteza | Não | Não |

`fechado → conciliar → mediado → fechado` e retorno direto de conciliar a fechado. Toda mudança exige época anterior exata, motivo, segundo bloco e novo marco. A verificação compara a linha única, último marco, contagem contínua, horário e fase. O operador usa trava transacional exclusiva 173901 e espera exclusividade em 173902. O caminho normal tenta a compartilhada 173902 e trava a linha de estado FOR SHARE NOWAIT. A tentativa falha se o fechamento já aguarda exclusividade. Conflito não vira permissão. O fechamento só é confirmado depois do commit e da releitura.

Sob contenção, o fechamento aguardou **223 ms** pelo segundo depósito admitido. A fila foi observada em pg_locks e pg_blocking_pids. Outra escrita, terminal e segundo operador receberam 55P03. O snapshot antigo recebeu 40001. Ausência de estado, divergência de fase, retrocesso de horário, regressão de época e saltos ilegais receberam 55000. As adulterações de teste usaram transações revertidas.

### Identidade e passagem

O gateway confiável valida o token. A sessão de banco deve ser authenticator com claims de conta autenticada não anônima e linha de auth.sessions correspondente ao ator e SID. A habilitação é privada, por sessão criada depois do marco mediado. A licença é vinculada a ator, SID e época, limitada a 15 minutos ou ao vencimento anterior da sessão. A renovação da linhagem antiga não a torna elegível. A revogação de teste atualizou a própria licença. Cabeçalho, User-Agent, versão e identificadores locais não são credenciais.

Sessão e licença ficam travadas até o fim da transação. A admissão verifica prazo no ingresso. A operação já admitida pode terminar durante a drenagem. O relógio não cancela automaticamente uma transação aberta. O contrato de domínio trava e verifica a autoridade pertinente. Uma passagem privada por xid8, ator e finalidade é criada na mesma transação e removida ao retornar. Erro desfaz a transação. Nenhuma passagem restou.

db1_exec é NOLOGIN e NOINHERIT. As quatro funções da fachada pertencem a esse papel. Os quatro acréscimos de EXECUTE em public são para ele. Guardas por instrução em 51 relações bloqueiam INSERT, UPDATE, DELETE e TRUNCATE fora da exceção, além da guarda de INSERT em auth.users. A passagem de depósito permite efeitos derivados em public e com13_integridade só durante a chamada fixa. A terminal é limitada a INSERT no livro de movimentos. A exceção direta da guarda verifica session_user supabase_admin. postgres sem a exceção recebeu 42501 no teste.

## Recuperação e auditoria

`journal` registra 14 marcos, UTC, motivo e operador. A primeira série de perda da transição partiu de 8. O teste web abortou na época 10 por expectativa HTTP estreita. O operador confirmou fechamento em 11 com motivo registrado. Na repetição, desconectar antes do commit manteve 11. Suprimir a resposta de COMMIT após a confirmação no protocolo deixou 12 em conciliar. Nova sessão em 13, fechamento em 14 e verificação independente final. A cópia sem a repetição terá menos marcos. Em incerteza, consultar diário, estado e efeitos antes de decidir. Nunca repetir a mudança por timeout.
