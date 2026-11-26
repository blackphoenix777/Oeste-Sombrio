# COM-13 · Pacote 11.3H · Validação P0 isolada

**26/11/2026 · P0 LOCAL INCONCLUSIVO.** A pré-verificação confirmou os hashes das seis migrações e do rollback M6. O Gate A interrompeu a execução antes da criação do banco. A cópia completa do esquema de referência disponível no Windows está fora do histórico da branch. A rodada principal permanece sem execução.

## Ambiente, origem e dependências

- Windows local, branch `feature/com13-progressive-aim`, HEAD inicial `d925815cbf37ad2c32b461fb448d6b900a6b8cd8`. Índice vazio, alteração preexistente em `src-tauri/Cargo.toml` e 33 arquivos não rastreados. `main` e `origin/main` local em `7b9ab355`, `v1.4.7` em `d038aec0`.
- O bootstrap histórico de COM-13 referencia `database/homologacao-com05-com08/00-schema-base-homologacao.sql`. O arquivo existe, com SHA-256 `38674c9e6bebd1365a63a2020e5029c1c6dc880c7b1dc90e81177830f98b72d7`. O blob Git `56b4d8219afb2a04aabfa93e533dca9e9274d704` consta em dois checkpoints técnicos locais. O caminho está ausente do índice, do HEAD e do histórico consultado de branches e tags do projeto. Os checkpoints permitem identificar a cópia, mas não estabelecem a revisão do projeto exigida pelo pacote.
- Estão versionadas as dependências COM-05/08, Xerife 6B, PT409 e COM-09/12. O bootstrap mínimo do Xerife cobre outro contrato e carece das estruturas de token e combate necessárias. O roteiro histórico de acoplamento usa backup com dados de aplicação e ficou fora desta rodada. A reprodução futura deve usar dados sintéticos, roles e `auth.uid()` representativos. JWT, serviços gerenciados e Realtime não foram avaliados. [Bootstrap histórico](../../tests/com13-pg17-validation.cjs) · [Bootstrap mínimo do Xerife](../../tests/xerife-6b-bootstrap.sql)
- Os binários nativos de servidor e cliente PostgreSQL não foram encontrados no PATH nem nos diretórios convencionais de instalação consultados. Docker CLI 29.1.3 presente, serviço `com.docker.service` parado e pipe local do motor Linux indisponível. A disponibilidade da imagem `postgres:17` em cache e a versão do servidor ficaram sem confirmação. Nenhum motor, contêiner, volume ou banco foi iniciado pelo pacote.

## Arquivos e aplicação das migrações

M1–M4 foram confrontadas com os valores do 11.3F. M5, M6 e rollback M6 conferem com as referências do 11.3H. Os scripts locais de rollback 02, 04, 06, 08 e 11 estão presentes. [Hashes do 11.3F](10-validacao-estatica-final-com13.md) · [M6 e rollback do 11.3G](11-integridade-associacao-combate-com13.md)

| Migração | SHA-256 local | Aplicação |
|---|---|---|
| M1 · Mira progressiva | `c73a464bf072415bdd0b20e1ae8b3bfb2e3b5ecbc7e79e383ea4566dc4cc8c3c` | BLOQUEADO |
| M2 · Integridade | `314f72cfa01bee3b1c477d285faa315882118e0f158fc3d9e8fb3411f16b2818` | BLOQUEADO |
| M3 · Classificação | `bcfa19114c96fba492fdf428e1eb734843c95c7634423ab52377af8021404c1c` | BLOQUEADO |
| M4 · Acoplamento | `5cfad38def5af7817bbb30f1505fc042ca9e9e656a3658129f910abbd9546024` | BLOQUEADO |
| M5 · Salvamento legado | `746f0b8920b06379d2fac39d9e5826e0e108c0bde04e066d2fd261203ebca224` | BLOQUEADO |
| M6 · Associação de combate | `acbd700ebce8a3c021d0bbf5adc4b51e4c231524232941f9303dbe6b379dc70a` | BLOQUEADO |
| Rollback M6 | `c017869f832acba46ab304bbe6605b38c2f21b4e68e38694fb5d8e0ec4bba728` | BLOQUEADO |

Nenhum SQL foi submetido. Duração por migração, objetos materializados, efeitos sobre dados e SQLSTATE estão indisponíveis.

## Matriz e reversibilidade

| Casos | Resultado | Evidência pendente |
|---|---|---|
| LEG-P0-01 a 04 | NÃO EXECUTADO | Salvamento 1.4.7, vínculos, omissões e identidades. |
| META-P0-01 a 04 | NÃO EXECUTADO | Metadados, recibos e idempotência. |
| CMB-P0-01 a 07 | NÃO EXECUTADO | Associação persistente, perda de participação, autorização e encerramento. |
| REG-P0-01 a 04 | NÃO EXECUTADO | Consumo de mira, turno e reação. |
| RACE-P0-01 e 02 | NÃO EXECUTADO | Disputas com duas conexões, SQLSTATE e estado final. |
| Rollback, reaplicação e proteção posterior | NÃO EXECUTADO | Restauração estrutural, integridade dos dados M5 e proteção após reaplicar M6. |

**19 casos funcionais e duas disputas pendentes.** Nenhum PASS ou FAIL operacional. A disponibilidade do ambiente impediu observar erros de migração e avaliar a reversibilidade. Persistem os riscos registrados para salvamentos legados, associações após perda de participação, concorrência e rollback.

## Encerramento e decisão

A única alteração produzida foi este relatório. Não houve consumo de dados de aplicação, criação de credenciais ou recursos descartáveis a limpar. Produção e Homologação permaneceram sem conexão. Nenhuma migração foi alterada ou aplicada.

Para liberar o Gate A, indicar a revisão Git com o esquema completo ou autorizar explicitamente a cópia local identificada pelo SHA-256 acima. Em seguida, confirmar o PostgreSQL 17 no ambiente descartável antes de iniciar a rodada. A COM-13 continua bloqueada para Produção.
