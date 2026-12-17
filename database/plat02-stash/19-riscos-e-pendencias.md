# Riscos e pendências · R1

A indisponibilidade foi observada no transporte e nas inspeções do Docker. A memória livre oscilou, inclusive abaixo de 500 MiB. Não foi isolada uma causa raiz. O indicador healthy do PostgreSQL não implicou disponibilidade de Auth, REST ou Storage. A classificação de disponibilidade é adversa mesmo diante de um inventário recuperado. Os códigos de saída dos contêineres não identificam por si só a causa.

## Antes de retomar R1

1. Estabelecer estabilidade sustentada do Engine, dos três serviços e da comunicação local durante o ensaio. Conferir inventário, portas, recursos, rede e isolamento. Preservar os resultados adversos. Uma única leitura de saúde não basta.
2. Resolver no recorte autorizado a divergência entre o nome físico fixo de mapa e a substituição não destrutiva de mesma extensão. Validar o caso de objetos já referenciados, intenção sem upload, verificação, revogação, queda e limpeza. Se a solução exigir alterar a regra material, submeter ao proprietário.
3. Separar integridade do catálogo de disponibilidade efetiva de arquivos. Cobrir as transições de sessão, geração e autoridade e os estados desconhecidos. Não habilitar consumidores pelos indicadores desta candidata.
4. Reexecutar domínio, regimes, S01–S15, regressões, auditoria e fechamento em clone novo. Exigir prova por comando, negativo sem alteração lateral e confirmação independente do estado. A repetição programada de S08 precisa incluir descarte real da resposta em Storage. O descarte com proxy foi demonstrado somente para edição de ficha.
5. Completar a equivalência das relações, eventos, sessões e privacidade sem introduzir comandos de inventário ou combate. Examinar a edição histórica de modelos e os efeitos de gatilhos sob relações concorrentes. Identificar separadamente dependências materiais de R2.

## Deliberação

Recomenda-se manter R1 pendente. R2 e R3 não foram iniciadas. Não há autorização para alterar políticas, ativar clientes, implantar ou reabrir. Esta série não atesta a capacidade hospedada e não altera o resultado da DEP-03. Produção, implantação, distribuição e publicação permanecem NO-GO.

## Registro de incidentes

1. Desktop inicialmente parado. Inicialização normal excedeu 160 s. Duas verificações de estabilidade e inventário antes do laboratório.
2. Consulta inicial com opção -a inválida para redes, refeita com sintaxe própria do recurso. Ajustes locais de aspas PowerShell e de pg_partition_root na inspeção.
3. Timeout de cadastro após 39. Conferidos um usuário sintético, zero sessões e ausência de DB1. Corte repetido com espera de 45 s em vez de 7 s, sem alterar a asserção. Cadastro em 14684 ms.
4. Comparação nominal de 933 linhas falhou com a saída da partição de 15/12 e a entrada de 20/12. Recomparação com calendário, raiz e intervalo diário, sem alterar o catálogo.
5. A consulta de auditoria com trava não era admitida na transação somente leitura. Refeita em REPEATABLE READ.
6. Ensaio SQL abortado por delimitador de rev_perfil, 42601. Corrigido antes da aplicação atômica.
7. Comparação inicial acusou os três EXECUTE internos de r1_editor. Refeito o confronto exigindo precisamente os três e preservação dos demais.
8. Ensaio de objetos perdeu transporte antes da primeira reserva. Zero objetos e reservas no banco fechado. Nova tentativa com Connection close encontrou 504 em Auth. Após respostas 200 nos três serviços a tentativa seguinte caiu no login com UND_ERR_SOCKET.
9. Timeout de inspect do banco. Nova consulta confirmou fase fechada, cinco sessões da base, zero objetos e reservas. Três séries de verificações de Auth, REST e Storage falharam em todos os nove acessos com limite de 8 s. Interrompido o avanço.
10. A contagem física do Storage demorou. Leitura de inventário por tar em memória também confirmou zero arquivos. A primeira chamada de docker top não tinha a coluna exigida pelo Engine e foi refeita com PID.
11. O executor de sessões encontrou cinco sessões sintéticas. Após logout restou uma, removida pelo executor histórico restrito às contas sintéticas. Zero sessões antes de remover recursos.
12. Após remoção do par de rede falhou o primeiro stop do Realtime. Retomada por ID, rótulo de suite, imagem, horário, rede, ausência de mounts e confronto com prior. Códigos 137 de Realtime, Storage e REST. Nenhuma intervenção forçada em processo do Windows ou WSL.
13. O Docker reportou ausência do evento de saída do PostgreSQL no stop. A inspeção seguinte confirmou exited 137. Remoção por ID, inventário idêntico e encerramento dos dez controles da fundação.
14. A tentativa de restaurar o Docker Desktop ao estado inicial parado excedeu 150 segundos após o descarte. A consulta imediata retornou stopping. Não houve encerramento forçado de processos do sistema ou do WSL.
