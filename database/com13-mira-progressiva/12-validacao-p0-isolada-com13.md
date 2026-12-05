# COM-13 · Pacote 11.3H · Validação P0 em PostgreSQL 17 isolado

**26/11/2026 · P0 LOCAL APROVADO.** Os 19 casos funcionais e as duas disputas com conexões independentes passaram. O rollback seletivo restaurou o contrato anterior e a reaplicação única da M6 voltou a proteger a ficha pessoal após a perda de participação. A aprovação se limita à rodada sintética local. A COM-13 segue bloqueada para Produção.

## Procedência e ambiente

A pré-verificação inicial está no commit `ec89418`. Na retomada, o proprietário autorizou expressamente a cópia local de `database/homologacao-com05-com08/00-schema-base-homologacao.sql`, ausente do histórico da branch. O SHA-256 reconferido foi `38674c9e6bebd1365a63a2020e5029c1c6dc880c7b1dc90e81177830f98b72d7` e o blob foi `56b4d8219afb2a04aabfa93e533dca9e9274d704`. A inspeção dirigida encontrou DDL, políticas, funções e configuração de buckets, sem carga de usuários reais, credenciais ou comandos de conexão externa. O bootstrap foi lido do roteiro de COM-13. O roteiro que carrega backup de aplicação não foi utilizado. [Bootstrap e GRANTs de referência](../../tests/com13-pg17-validation.cjs)

PostgreSQL **17.12**, Debian `17.12-1.pgdg13+1`, imagem local `postgres:17` de ID `sha256:0d938e975177bef9f1f61f3f9dbcf2e0aa0a139568f66d3415ed8892eb97f6ac`. Docker Desktop foi iniciado para esta rodada. Um contêiner usou rede `none`, dados em tmpfs e `listen_addresses` vazio. O cliente psql usou o socket interno via Docker. O servidor confirmou `inet_server_addr() IS NULL`. Nenhuma porta publicada, bind mount ou credencial remota.

O bootstrap criou roles, `auth.uid()`, estruturas locais de Auth/Storage e publicação. Esquema autorizado, permissões, COM-05/08, Xerife 6B, PT409 e COM-09/12 carregaram em sequência. Três usuários sintéticos distintos representaram o Xerife e dois jogadores. As ações avaliadas usaram `SET LOCAL ROLE authenticated` e o UUID do ator, inclusive nas duas conexões de cada disputa. A role administrativa preparou fixtures e consultou evidências. O caso histórico nasceu de uma instalação autorizada sob M4 antes da criação da tabela de recibos da M5.

## Aplicação única e integridade dos arquivos

Tempos de parede por chamada de psql, incluindo comunicação local com o contêiner. Todas as seis aplicações terminaram com código 0.

| Migração | Aplicação | SHA-256 |
|---|---:|---|
| M1 · Mira progressiva | PASS · 214 ms | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` |
| M2 · Integridade | PASS · 176 ms | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` |
| M3 · Classificação | PASS · 219 ms | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` |
| M4 · Acoplamento | PASS · 192 ms | `5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024` |
| M5 · Salvamento legado | PASS · 372 ms | `746f0b8920b06379d2fac39d9e5826e0e108c0bde04e066d2fd261203ebca224` |
| M6 · Associação ao combate | PASS · 326 ms | `acbd700ebce8a3c021d0bbf5adc4b51e4c231524232941f9303dbe6b379dc70a` |

Após a M6, o catálogo confirmou `operacoes_luneta`, `escrita_ordem` e seis ocorrências habilitadas dos triggers consultados de ordem, reuso, TRUNCATE e token. Os hashes dos arquivos coincidem com os do 11.3F/G. [Auditoria M5](10-validacao-estatica-final-com13.md) · [Especificação e hashes M6](11-integridade-associacao-combate-com13.md)

## Resultado individual

Os payloads sintéticos de inventário seguiram os campos fixos de `OS.collectInventoryState` da tag `v1.4.7`, inclusive campos de armas. Conferiu-se também a substituição integral de `dados` sem metadados privados, como nos escritores da versão pública. A interface do cliente não foi executada.

| Caso | Resultado | Esperado e observado |
|---|---|---|
| LEG-P0-01 | PASS | Criação como titular e salvamento legado sem vínculo. O inventário lido coincidiu com o enviado. |
| LEG-P0-02 | PASS | Instalação pela RPC e gravação legada. Permaneceram três itens, arma `w1`, luneta `s1`, referências recíprocas e histórico privado após omissão dos campos. |
| LEG-P0-03 | PASS | Omissão de uma instância e das duas instâncias recebeu `42501` em ambos os casos. O par permaneceu intacto. |
| LEG-P0-04 | PASS | ID repetido no inventário recebeu `42501`. A quantidade e o vínculo originais permaneceram. |
| META-P0-01 | PASS | INSERT com cada uma das chaves reservadas foi recusado com `42501`. |
| META-P0-02 | PASS | Repetir a operação histórica da M4 sem recibo privado recebeu `PT409`. |
| META-P0-03 | PASS | O mesmo ator, operação e parâmetros retornaram `idempotentReplay=true`. Um recibo finalizado, sem autorização pendente, e nenhuma duplicação. |
| META-P0-04 | PASS | Reuso do identificador da operação com arma diferente recebeu `22023`. |
| CMB-P0-01 | PASS | A RPC do Xerife iniciou o combate. A ordem persistida continha token, tipo jogador e UUID da ficha pessoal. |
| CMB-P0-02 | PASS | Após a remoção confirmada da participação, excluir a própria ficha recebeu `22023`. |
| CMB-P0-03 | PASS | Na mesma condição, a troca de mesa recebeu `22023`. A ficha conservou `mesa_id IS NULL`. |
| CMB-P0-04 | PASS | Exclusão e reassociação do token pelo Xerife receberam `22023`. O token conservou a referência original. |
| CMB-P0-05 | PASS | UPDATE direto de encerramento pelo Xerife recebeu `22023`. O mesmo combate continuou ativo. |
| CMB-P0-06 | PASS | A RPC do Xerife encerrou o combate. DELETE posterior pelo titular atingiu a ficha e foi desfeito por ROLLBACK de teste. |
| CMB-P0-07 | PASS | A ação de mira do ex-membro, com o UUID real do combate, recebeu `42501`. |
| REG-P0-01 | PASS | Investimento e consumo na mesma arma retornaram o ID esperado e o dado de mira. O consumo foi confirmado. |
| REG-P0-02 | PASS | O consumo com uma segunda arma recebeu `22023`. O consumo legítimo subsequente teve sucesso. |
| REG-P0-03 | PASS | Avanço pelo controlador durante RACE-P0-02. A versão passou de 4 para 5 e o índice do turno de 0 para 1. |
| REG-P0-04 | PASS | A RPC de reação abriu oportunidade identificada e retornou `in_range` para os tokens adjacentes. |
| RACE-P0-01 | PASS | Conexões 247 e 253. A manteve a remoção de participação aberta enquanto B tentou excluir a ficha. B recebeu `22023`. Depois do commit de A, participação ausente e ficha, token e entrada na ordem presentes. |
| RACE-P0-02 | PASS | Conexões 226 e 233. A manteve o avanço de turno aberto enquanto B tentou reassociar o token. B recebeu `PT409`. O avanço confirmou e o vínculo original permaneceu. |

Cada disputa ocorreu uma vez com duas sessões independentes, sincronizadas após a escrita da primeira sessão. RACE-P0-02 precedeu RACE-P0-01 para que o avanço ocorresse antes da remoção da participação. O decodificador do invólucro de transporte emitiu um aviso de entrada inválida ao receber a linha codificada do Windows. As duas sessões de cada disputa imprimiram seus PIDs, os dois SQLSTATE esperados foram registrados e a última consulta do script retornou o estado final. Nenhuma disputa foi repetida.

## Rollback e reaplicação

- **Rollback M6 · PASS · 371 ms.** SHA-256 do script `c017869f832acba46ab304bbe6605b38c2f21b4e68e38694fb5d8e0ec4bba728`. O catálogo confirmou a remoção da tabela transitória, dos seis auxiliares e dos novos triggers. O trigger de token voltou aos eventos da M5. Os corpos de três funções privadas e da RPC original foram comparados aos arquivos de referência. Uma divergência inicial da comparação textual correspondeu a 255 caracteres CR retirados pela instrumentação. A comparação com as quebras do arquivo original retornou igualdade exata.
- **M5 após rollback · PASS.** As impressões digitais das fichas e dos recibos permaneceram iguais. O replay autenticado retornou o recibo finalizado e o par original. Nenhum rollback de M1–M5 foi executado.
- **Reaplicação M6 · PASS · 446 ms.** As quatro impressões digitais de fichas, recibos, definições de funções e triggers voltaram a coincidir com as anteriores ao rollback. A tabela de autorização transitória voltou vazia. Após novo início legítimo e remoção da participação, a exclusão da ficha recebeu novamente `22023`. A ordem continuou associada à ficha e restou um recibo privado.
- O rollback reabre o intervalo de proteção documentado no 11.3G enquanto a M6 está ausente. A reversibilidade estrutural observada não autoriza seu uso em Produção.

## Limpeza, Git e próximo gate

O contêiner foi encerrado por seu ID após verificação do rótulo. A remoção automática e o tmpfs eliminaram banco, fixtures e marcadores de sincronização. O Docker confirmou zero contêineres da rodada e zero outros ativos. A parada do Desktop excedeu o timeout inicial de 30 segundos. Na consulta seguinte, o CLI já não encontrou o Desktop em execução, os processos de interface e backend estavam ausentes e o serviço do Windows estava parado.

A única alteração do pacote na retomada é a consolidação deste relatório. Branch `feature/com13-progressive-aim`, base `ec89418`, `main` e `origin/main` local em `7b9ab355`, tag `v1.4.7` em `d038aec0`. A alteração anterior de `src-tauri/Cargo.toml` e os 33 arquivos não rastreados foram preservados. Nenhuma conexão com Produção ou Homologação, alteração de migração, push ou publicação.

**Próximo pacote proposto para autorização separada:** homologação controlada da COM-13. Conferir versão, ACLs e pré-requisitos reais, preparar recuperação e validar M5/M6 com identidades de QA e clientes 1.4.7/COM-13. JWT, PostgREST, Realtime gerenciado, UI real e concorrência além das duas disputas locais continuam fora da evidência deste pacote.
