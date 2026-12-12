# Parecer técnico | Oeste Sombrio 1.4.9

11/12/2026 • **1.4.9 — PREPARADA PARCIALMENTE, COM PENDÊNCIAS**

**NO-GO técnico para a futura implantação neste estado.** Os testes sustentam a consolidação local do banco, a coexistência ensaiada e a geração dos pacotes assinados para o Tauri. A substituição de uma instalação Windows e a preservação do perfil nesse processo ainda precisam de evidência. Não houve reprovação da homologação funcional anterior.

| Critério | Resultado | Alcance |
|---|---|---|
| Consolidação das migrações | APROVADO | 28 preservadas e sete novas geradas localmente, mesma ordem das propostas. |
| Equivalência com a candidata homologada | APROVADO | Sete pares de arquivos idênticos, três catálogos e DDL coincidentes. |
| Instalação limpa | APROVADO | Banco PostgreSQL 17.12 com pré-requisitos da plataforma e 35 versões, histórico em LF. |
| Atualização da base histórica | APROVADO | 28 para 35 com carga sintética. Adesões vazias após instalação. |
| Compatibilidade | APROVADO | Quatro combinações de fontes e bancos nos caminhos de salvamento, protocolo ausente e ciclo de adesão. |
| Segurança | APROVADO | Controles e publicações equivalentes, acesso privado direto verificado, saldo protegido e guardas preservadas no escopo de distribuição. |
| Build 1.4.9 | APROVADO | Release Windows x64 com NSIS e MSI. |
| Assinatura | APROVADO | Tauri nos dois pacotes, alteração recusada. Sem Authenticode. |
| Instalador | INCONCLUSIVO | Metadados e cargas conferidos. Instalação e desinstalação Windows não executadas. |
| Atualizador | INCONCLUSIVO | Oferta, seleção, download e assinatura confirmados em loopback. Substituição e reinício pelo instalador não executados. |
| Preservação dos dados | APROVADO | Nove relações sintéticas na migração e avulsa reaberta entre builds adaptados. Preservação durante a instalação efetiva continua pendente nos dois critérios anteriores. |
| Estratégia de implantação | APROVADO | Procedimento documental com doze pontos de controle, sem execução remota. |
| Estratégia de recuperação | APROVADO | Plano e critérios de contingência documentados. Restauração real e prazo sem comprovação. |
| Limpeza | APROVADO | Docker externo idêntico, zero perfis e processos do laboratório, raiz removida, hash da 1.4.8 intacto. |

## Para reconsiderar o parecer

1. Em Windows descartável isolado do registro e do perfil do proprietário, demonstrar instalação limpa e desinstalação dos formatos a distribuir. Exercitar o caminho de atualização a partir de uma 1.4.8 descartável pelo plugin, com endpoints controlados, preservação de dados, versão após reinício, abertura de ficha e mesa sintéticas e ausência de resíduos indevidos. Registrar quais binários são oficiais ou adaptados. Não executar o instalador na máquina pública para suprir a lacuna.
2. Conferir os hashes novamente no meio de implantação. A falha P0001 com CRLF no histórico foi observada na reconstrução. Usar os conteúdos LF comprovados. A execução local por psql não comprova o controle de histórico da ferramenta no destino remoto. Conferir eventuais diferenças antes da aplicação autorizada.
3. Tratar o risco de avisos ou rejeição do Windows pela ausência de Authenticode. Não trocar a chave do atualizador. Verificar cobertura de backup e recuperação com o proprietário, inclusive dependência do DPAPI, restauração em outra máquina e RTO de 60 minutos sem comprovação. Exigir autorização específica para qualquer ação remota e para publicação.

[Inventário e limpeza](01-preparacao-versao-149.md) • [Equivalência](02-equivalencia-migracoes.md) • [Distribuição](03-validacao-distribuicao.md) • [Implantação e recuperação](04-procedimento-implantacao-recuperacao.md) • [Notas públicas propostas](notas-de-lancamento.md)

Bloqueio de publicação preservado. Sem implantação, publicação ou COM-25. Laboratório encerrado.
