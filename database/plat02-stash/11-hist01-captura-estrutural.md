# PLAT-02 · HIST-01 · Recuperação estrutural da COM-22A

**Parecer de suficiência favorável.** Os cinco corpos foram recuperados e os cinco DDLs anteriores à F1 foram confirmados por SHA-256. A captura supre a lacuna documental de CC-01 para preparar a reconstrução isolada. A execução das guardas e a homologação funcional permanecem pendentes de autorização.

**Matriz preservada** em 90 aprovados, quatro inconclusivos e zero reprovados. S24, A2-18, B24 e B2-17 continuam **INCONCLUSIVOS**. O encerramento integral da PLAT-02 permanece **NO-GO**.

## Escopo e origem

- Worktree `plat02-stash-backend/Oeste-Sombrio`, branch `feature/plat02-stash-backend`, ponto de partida `dcaccb3a75617f020cb0cd21be749b695b742112`.
- Main `8a82f38fddc10b550ce53809fe8339ae7e0f6c51`. Árvore das 39 migrações `58cebb071ae983dd8aec703192e025487041c472`. Versão pública 1.4.10.
- Projeto `jxxhdqoyblykqiiyptsp` conferido em `dist/js/supabaseConfig.js`, no relatório de F1 e em `16-evidencias-f2.json`. Antes das consultas, o conector Supabase retornou o mesmo ID, ref e host esperado para o projeto, com status ACTIVE_HEALTHY. PostgreSQL 17.12, versão gerenciada 17.12.0.002.
- Captura de 15/12/2026 às 11h22min43s e 11h23min00s de Brasília. Duas transações separadas, ambas explicitamente READ ONLY, REPEATABLE READ, statement_timeout de 8 s, lock_timeout de 2 s e ROLLBACK. Cada resposta confirmou a leitura exclusiva. [Registro das consultas](11-consultas.md).
- Consulta limitada aos catálogos das cinco assinaturas e aos vínculos indispensáveis às guardas. Nenhum corpo foi invocado. Não houve leitura de registros de negócio, Auth ou Storage. As referências a essas relações no catálogo identificam vínculos e contagens. Não houve dump, acesso a backups, escrita remota, execução de migrações ou laboratório.

## Comparação e cadeia de evidências

A leitura local incluiu os relatórios e evidências 08, o relatório, a matriz e o manifesto 10, as evidências 14 e as duas migrações oficiais integrais. Os registros 15 e 16 de Produção permitiram distinguir os estágios. As entradas pertinentes foram verificadas nos respectivos manifestos e confrontadas com os blobs Git da base. [Registro de proveniência](11-proveniencia.json).

1. Os hashes informados dos cinco corpos e os hashes dos DDLs originais foram confirmados em `14.cat0.fn`, `08.fonte14`, `15.before.fn` e nas constantes de F1. Para a função legada, a verificação incluiu as constantes de F2. A comparação não usou números de OID entre ambientes.
2. Q1 confirmou as cinco assinaturas, argumentos, retornos, donos, modos, configurações, hashes e ACLs do estado pós-F2. Cada par de hashes foi exigido novamente na seleção das definições em Q2. O retorno de cinco pares foi conferido. Não foram encontrados segredos incorporados. Os nomes referentes a fichas de destino no código são campos do jogo.
3. [Captura estrutural](11-estruturas.json) contém o DDL atual de cada função como texto JSON. O corpo entre os delimitadores `$function$` coincide com o prosrc retornado. A separação permite recalcular os dois hashes sem duplicar os textos nem oferecer uma migração executável.
4. Para três funções, o hash do DDL capturado já era o de antes de F1. Para `handle_new_user()`, a evidência anterior registra proconfig nulo. Somente na comparação local em memória foi removida a linha do SET search_path do cabeçalho. Para `iniciar_nova_sessao_mesa(uuid)`, foi restaurada no cabeçalho apenas a lista anterior `'public', 'pg_temp'`. Nenhum caractere de corpo foi modificado. A operação inversa recuperou os textos atuais exatos. Os cinco SHA-256 resultantes coincidiram com os históricos. [Matriz por objeto](11-matriz.md).
5. As ACLs diretas e os concedentes conferiram entre laboratório 14 e Produção 15/16 nas três etapas. Na comparação, grantee zero foi representado por PUBLIC. F1 retirou dez concessões e F2 retirou três. A referência final do servidor contém 12 no recorte permitido. A concessão legítima de authenticated persiste no helper e no início da sessão. Não surgiu EXECUTE por herança ou por papel assumível para os clientes privados desse direito. A função de convite atual continua fora da captura. A evidência local 08 já a identifica como o controle com corpo e DDL compatíveis.

## Vínculos verificados

- `ensure_rls` é o único evento associado a `rls_auto_enable()`. Evento ddl_command_end, dono postgres, habilitação O e tags CREATE TABLE, CREATE TABLE AS e SELECT INTO. Os mesmos valores aparecem antes e depois de F1 e F2 nos registros 15 e 16.
- `on_auth_user_created` é o único vínculo de gatilho de `handle_new_user()`. Habilitação O, não interno, tgtype 5, AFTER INSERT por linha na relação esperada.
- O helper do Xerife mantém 21 dependências em 19 políticas distintas, incluindo três de Storage. A entrada legada mantém zero dependentes registrados. Esse último dado não comprova ausência de consumidores externos.
- A confiança do namespace public, a ausência de sobrecargas, a identidade durante as transações e as condições de criação e de papéis são pré-condições que devem ser medidas no futuro clone. A referência histórica de public tem dono pg_database_owner e zero desvios de criação registrados. Não foram inventariadas outras assinaturas nem feita nova auditoria global de papéis em Produção.

## Plano para autorização posterior

1. Criar um laboratório descartável PostgreSQL 17 compatível, com serviços e contas sintéticas, sem credenciais de projeto hospedado. Conferir os hashes do pacote e a árvore oficial. Reconstruir a base legítima anterior a F1, incluindo A na posição 36, respeitando a ordem e as dependências da base original.
2. Na preparação da pré-história, usar as definições recuperadas somente no clone e no ponto de origem apropriado. Exigir a coincidência dos cinco hashes de corpo e DDL antes de prosseguir. Reproduzir donos, configurações e ACLs anteriores, gatilhos e tags. Preservar a sexta assinatura de controle da fonte local comprovada. Confirmar a matriz de 28 concessões no recorte completo e o perímetro de criação do esquema.
3. Verificar os dois vínculos, as dependências das políticas e a ausência de dependência da entrada antiga. Executar as unidades originais F1 e F2 em sequência, sem substituir suas guardas por efeitos auxiliares. Exigir 28 → 18 → 15, contratos estáveis e histórico real. Então aplicar B e conferir as 39 migrações e as nove relações publicadas. Parar na primeira divergência, sem repair.
4. Aplicar as candidatas PLAT-02 na ordem já documentada. Reexecutar somente S24, A2-18, B24 e B2-17 e os controles necessários de Auth, RLS, Storage, Realtime, titularidade e isolamento. Registrar positivas e negativas e descartar o laboratório. Somente depois reclassificar a matriz.

## Entrega local

O [manifesto](11-manifesto-sha256.tsv) registra os blobs dos cinco documentos HIST-01, sem autorreferência. A proveniência registra os hashes das entradas. O commit de entrega pode ser identificado por `git log -1 -- database/plat02-stash/11-hist01-captura-estrutural.md`. Sem mudança das decisões, dos contratos, das candidatas, da distribuição ou das evidências anteriores. Nenhuma autorização de implantação decorre da captura.
