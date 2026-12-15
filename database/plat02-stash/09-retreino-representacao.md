# PLAT-02 • RET-01 • Multiplicidade das perícias

**CC-RET-01 resolvido no recorte funcional local. B2-07 APROVADO.** Em 15/12/2026, a passagem de 9 para 10 conservou os dois d12 no formulário, no arquivo avulso do navegador, no PostgreSQL sintético e na releitura. A regressão devolveu exatamente um ponto à outra perícia. [Matriz de 94 critérios](09-matriz.md) com 82 aprovados, 12 inconclusivos, nenhuma reprovação e nenhum item inteiramente sem execução. **NO-GO para encerrar a PLAT-02 ou implantar.**

## Base e escopo

- Worktree plat02-stash-backend/Oeste-Sombrio, branch feature/plat02-stash-backend. Implementação anterior 6184d8a7de95e0d47f2bfc09c7f65ec711f1d768, documentação 73b67ce43a202b91bbf0ef5ae2343b1f9f2ce034. Consultados relatório, matriz, inventário, evidências e manifesto de 08, regras de testes, perícias e tempo livre e código efetivo do cliente e das candidatas.
- Implementação RET-01, inventário e roteiros em **3cdc919ecd56055e50080dc5853a8bd7760c5b18**. O commit documental é o que introduz este relatório, identificável por `git log -1 --diff-filter=A --format=%H -- database/plat02-stash/09-retreino-representacao.md`.
- Main local 8a82f38fddc10b550ce53809fe8339ae7e0f6c51, árvore de supabase/migrations 58cebb071ae983dd8aec703192e025487041c472, 39 arquivos oficiais. Permanecem 1.4.10, DEC-PLAT02-01 a 15, COM-21, COM-22A e PLAT-03. Nenhuma alteração a A, A2, B, B2 ou C.
- [Inventário de impacto](09-consumidores.md), [SQL candidato](migracoes-candidatas/RET01-pericias.sql), [reprodução](../../tests/plat02/ret01/LEIA-ME.md), [resultados sanitizados](09-evidencias.json) e [manifesto SHA-256](09-manifesto-sha256.tsv). Hash do SQL executado e do blob, com LF final, `d71dd54ffa0c287fd1843f3528550c71c1dc56253130d3e60d76fc7682f27d34`. O manifesto usa bytes dos blobs Git, exclui a si próprio e conserva as referências históricas por meio do manifesto 08.

## Representação e precedência

O motor já produzia duas ocorrências no nível 10. O escritor usava duas vezes o mesmo id. Distribuição de pontos, reações e consultas por face também perdiam a multiplicidade. A contenção de CC foi substituída pela verificação de que as duas linhas estão completas, são diferentes e têm combinação de origem canônica antes de qualquer alteração. Só então são escritas as duas perícias e somada uma semana. O modal pré-valida a distribuição em conjunto.

| Nível | Dados |
|---|---|
| 0 | Nenhum dado treinado |
| 1, 2, 3, 4, 5 | d4, d6, d8, d10, d12, respectivamente |
| 6, 7, 8, 9 | d12 com d4, d6, d8 ou d10, respectivamente |
| 10 | d12 e d12 |

- Cada uma das 21 chaves mantém as cinco caixas originais. O sufixo `-d12-2` é a segunda ocorrência booleana com valor de rolagem d12. A opção ×2 fica junto ao primeiro d12. Para regredir manualmente, desmarcar ×2 antes de trocar o primeiro dado. O nível é derivado da lista, sem total persistido concorrente. A ordem da lista no formulário segue as faces do menor para o maior. Nos testes a comparação leva em conta cada ocorrência.
- Ausência do segundo campo significa ausência de uma segunda ocorrência. Um único d12 histórico permanece nível 5. A forma escalar antiga é lida quando inequívoca. Na edição compatível a representação escalar dá lugar às caixas. Divergência, tipo inválido ou segundo d12 sem o primeiro ou com outra face impedem uso normal do estado conflitante. Uma combinação histórica de faces diferentes não canônica pode ser lida sem conversão por soma e bloqueia retreino automático da linha até conciliação. Um nível perdido em uma gravação antiga é irrecuperável sem outra evidência.
- `-ret01` é um UUID v4 por ocorrência dupla. Não concede autorização nem determina o nível. O par ativo exige selo e os dois booleanos verdadeiros. A retirada exige o mesmo selo e segundo campo explicitamente falso. O selo continua gravado após retirada. Reativar gera outro UUID. Omissão, troca durante o par ativo e reuso imediato do selo retirado são recusados. O controle observado protege de serializadores incompatíveis. Não constitui um histórico criptográfico nem substitui o controle de concorrência da ficha.
- storage.js coleta, valida, hidrata e limpa os controles. characterManager.js relê o arquivo antes da escrita e serializa com Web Locks quando disponíveis. O jogador compara a perícia inteira antes da mescla por campo e mantém o CAS pelo timestamp. O Xerife recebe aviso em conflito no editor, sem promover uma negativa PT409 do cadastro de NPC a sucesso local. O rascunho e a gravação confirmada são estados distintos. Em conflito, preservar o rascunho, reler a versão confirmada e conciliar os dois lados e a semana. Nunca remover o selo para forçar uma gravação.
- Avulsas foram ensaiadas pelo contrato JSON do navegador. Um executável histórico que escreve diretamente num arquivo privado fora do cliente atualizado não é controlável pelo servidor. Preservar uma cópia antes de abrir em outro ambiente e editar os pares somente em cliente compatível. A guarda remota só valerá onde o complemento for implantado. Não há migração em massa.

## Banco sintético

PostgreSQL portátil Windows 17.12, SCRAM em 127.0.0.1 porta 56492, pasta nova com ACL restrita em F. Pacotes do cache offline. Aproximadamente 1,25 GiB de RAM livre, 7,9 GiB de memória virtual livre, 24 GB livres em C e 58 GB em F. Docker Desktop com contexto desktop-linux e pipe da API ausente nas verificações. Último início do Windows observado em 14/12 às 09h08. Sem comprovação de reinício posterior nem acesso ao inventário do daemon. Diretórios anteriores de C e CC ausentes.

O adaptador verificou caminho do cluster, porta, endereço, banco e versão. Base do ensaio A2 com usuários sintéticos e contexto de papel authenticated no PostgreSQL. F1 e F2 divergiram nas guardas de handle_new_user e entrar_mesa_por_codigo. As tentativas foram revertidas. O auxiliar preexistente aplica efeitos isolados ao modelo sintético sem registrar migrações. Isso não reproduz a pré-história nem comprova F1/F2. Não houve pesquisa histórica adicional, uso de backup, repair, contato com Produção ou serviços remotos do projeto.

A, A2, B, B2 e C antecederam RET-01. O complemento usa transação, guarda de base, dono postgres e âncoras únicas. Sete funções tiveram leituras ajustadas. A lista ordenada compartilhada alimenta profissão, ofício, combate e retreino. Dois gatilhos verificam fichas e os dados de NPCs e cenas por identidade estável. Exclusão de uma entidade segue o contrato anterior. A guarda não cria permissão de editar ou remover. Os três auxiliares privados não têm EXECUTE efetivo para anon, authenticated ou service_role.

O rollback explícito restaurou a fotografia de corpos e contratos do recorte, quantidades e ausência dos auxiliares. Após commit, ficaram quatro políticas de fichas e nove relações publicadas, 21 → 22 gatilhos de usuário em fichas e a mesma impressão de OIDs, donos, ACLs e modos de segurança das sete funções. Os valores MD5 de catálogo no JSON servem à comparação interna do ensaio. O manifesto usa SHA-256. O teste dos dois campos aninhados de mesas usou o administrador sintético, pois o titular simulado não tem UPDATE direto nessa tabela. Não foram ampliadas as concessões.

## Matriz RET

| Caso | Resultado local | Evidência e alcance |
|---|---|---|
| RET-T01 | APROVADO | browser09. Níveis 0–10 pela conversão, controles, coleta, JSON, gravação, leitura e hidratação. server09 comparou as 11 listas do SQL. |
| RET-T02 | APROVADO | browser09. Blefe, Profissão, semanas e dias percorreram (2,8,0,0.5), (1,9,1,0.5), (0,10,2,0.5), (1,9,3,0.5). Cada fotografia de perícias e tempo passou pela escrita como titular e releitura. Soma 10 constante. |
| RET-T03 | APROVADO | Nova página e reabertura do personagem pelo arquivo do navegador, restauração do rascunho e manutenção do nível 10. |
| RET-T04 | APROVADO | server09, prof3 e money. Profissão tradicional nos 11 níveis. No nível 10 as rolagens 10 e 6 com maior 6B de 8 renderam 18. Replay identificado, saldo e período únicos. Modificador legítimo, bônus incompatíveis, total livre e segundo parecer testados. |
| RET-T05 | APROVADO | browser09, server09 e attack09. Criação e evolução, edição manual, Misticismo, Atletismo, reação, teste local, Alquimia e prévia de criatura. Defesa para cinco itens passou de 1 a 6 com o segundo dado. COM-18 registrou dois candidatos d12, 1 e 4, selecionou 4 e recuperou o recibo. Profissão e fabricação em COM-18 usaram os dois dados. |
| RET-T06 | APROVADO | Linha incompleta, alias da mesma perícia, combinação ambígua, par inválido, adulteração de selo e semana sem perda recusados. Comparação do estado antes e depois das negativas. A falha persistente não consome semana no servidor. |
| RET-T07 | APROVADO | Duas conexões independentes. pg_blocking_pids confirmou espera. Após commit do vencedor, PT409 para a foto antiga e comparação integral do vencedor. Reuso do selo retirado recusado, nova progressão aceita. |
| RET-T08 | APROVADO | Serializadores reais carregados das tags locais 1.4.8, 1.4.9 e 1.4.10. Um d12 preservado. Foto incapaz de representar o segundo recusada pelo banco. Controles adicionais em tradicional, 6B individual, COM-18, pausa e sem provisionamento. |
| RET-T09 | APROVADO | prof3, money, positivo e aim somaram 37 registros de controle, com replay, recusa, crédito único, 6B individual e protocolos existentes. A rolagem principal local permanece separada do débito tradicional. |

Os ensaios do navegador usaram Chrome 159 com módulos locais, página nova e interceptação das requisições. O lançador transmitiu os campos ao PostgreSQL fora da página. Foram testados os consumidores e contratos acima. O binário nativo, o arquivo físico Tauri, login de duas sessões, PostgREST, sincronização via Realtime e visita ponta a ponta não foram exercitados nesta etapa.

## Ocorrências e encerramento

Na preparação, uma substituição intermediária removia uma variável SQL ainda referenciada. Declaração e corpo passaram à mesma âncora. Corrigidos também os delimitadores da função durante a extensão aos NPCs. A versão de desenvolvimento foi retirada no laboratório com as sete definições capturadas antes dela. O complemento final passou por rollback, commit e repetição dos controles. Os roteiros corrigiram comparação da ordem dos dados, carregamento da linha de combate, fração inicial da ficha, indicador de replay e categoria da criatura. A comprovação da espera usa o bloqueador efetivo. Nenhuma guarda foi relaxada.

Os sete roteiros de comportamento foram comparados aos arquivos executados após normalização de fim de linha. O PostgreSQL foi encerrado com pg_ctl smart, após verificar PID, origem, porta e pasta. Sem processo do laboratório ou ouvinte na porta. Pasta descartável, perfil de navegador, segredo e banco removidos após reconferir caminho e ausência de pontos de reanálise. Nenhum processo do proprietário encerrado à força.

**Próximas dependências.** HIST-01 mantém S24, A2-18, B24 e B2-17 inconclusivos até existir uma fonte estrutural legítima. S29, B17, B18, B20, B21, B23, B2-15 e B2-16 precisam de integração com duas visitas, serviços reais isolados e autorização de E2E-01. O resultado permite levar a correção ao próximo ensaio autorizado. Não houve ativação, implantação, merge, push ou publicação.
