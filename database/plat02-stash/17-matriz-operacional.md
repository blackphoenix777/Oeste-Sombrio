# DEP-03B.1 • Matriz operacional

**10 APROVADOS, 0 REPROVADOS, 0 INCONCLUSIVOS, 0 NÃO EXECUTADOS** entre os dez controles obrigatórios da fundação no laboratório. O resultado permite apenas solicitar DEP-03B.2. A matriz abaixo classifica 42 casos por controle. Nos ensaios negativos, aprovação requer a recusa prevista e ausência de efeito indevido observado.

| ID | Controle | Resultado | Evidência principal no [JSON](17-evidencias.json) |
|---|---|---|---|
| DB1.1 | Inventário de escritores e privilégios | APROVADO | inventory17, routes17, final17.service |
| DB1.2 | Contenção verificável anterior à posição 40 | APROVADO | runs.corte, steps 40–45 |
| DB1.3 | Drenagem e serialização do fechamento | APROVADO | runs.race, journal |
| DB1.4 | Fase, época e autorização de sessão | APROVADO | refresh39, runs.race, final17.state |
| DB1.5 | Negativas para legados e versões falsificadas | APROVADO | runs.probe, runs.audit17, runs.incidents |
| DB1.6 | Consulta pura e autoridade sobre comprovantes | APROVADO | runs.witness, runs.probe, runs.audit17 |
| DB1.7 | Terminal restrito, concorrência e idempotência | APROVADO | runs.race, effects17 |
| DB1.8 | Preservação dos contratos e regressões afetadas | APROVADO | suite, runs, final17.pubs, host.plat03 |
| DB1.9 | Recuperação após falhas e resultados incertos | APROVADO | runs.race, runs.incidentsInitial, runs.incidents |
| DB1.10 | Isolamento, integridade e limpeza | APROVADO | infra, manifestos, sessions, clean, matched, cleanup |

## Casos e resultados observados

| Caso | Critério exercitado e resultado | Classificação |
|---|---|---|
| 1a | Cruza fontes e catálogos. 933 chaves distintas, 420 funções, sobrecargas separadas, 80 assinaturas public para authenticated | APROVADO |
| 1b | ACL por coluna, RLS, views, gatilhos, cascatas, papéis e acessos transitivos catalogados. Zero grant extra de escrita por coluna | APROVADO |
| 1c | 12 relações × 4 formas e 80 sondas de RPC fora da API. Quatro rotas específicas no OpenAPI | APROVADO |
| 1d | Jobs, integrações, serviços e operadores. Sem fila, assinatura de entrada, FDW ou transação preparada detectada no clone | APROVADO |
| 2a | Escrita anterior sob service_role confirmada e relida antes do marco 1. Nova conexão 28000 e snapshot prévio terminado | APROVADO |
| 2b | Storage com controle positivo 200. Upload em andamento interrompido com 24/68 bytes e zero objeto | APROVADO |
| 2c | Sete NOLOGIN, quatro serviços suspensos e só manutenção identificada. Fechado em 39 antes de 40 | APROVADO |
| 2d | Seis prefixos com rechecagem, sem ingresso de aplicação. 45 hashes operacionais e históricos conferidos | APROVADO |
| 3a | Escrita admitida reteve fechamento em fila, espera de 223 ms e efeito único antes da confirmação | APROVADO |
| 3b | Outra escrita, terminal e operador concorrentes receberam 55P03 durante drenagem | APROVADO |
| 3c | REPEATABLE READ anterior ao novo corte recebeu 40001. Tentativa posterior ao fechamento recebeu 55000 | APROVADO |
| 4a | Linha ausente, fase contraditória, horário regressivo e época retrocedida falharam com 55000 | APROVADO |
| 4b | Salto direto e época anterior obsoleta negados. Diário de 1 a 14, nova abertura experimental seguida de fechamento | APROVADO |
| 4c | SID de 39 renovado em 45, Auth 200. Mesma linhagem sem licença possível, rejeitada também com época correta | APROVADO |
| 4d | Conta antiga, sessão sem licença e licença revogada recusadas. Nova sessão habilitada teve sucesso com a autoridade da ficha | APROVADO |
| 4e | Licença legítima sem autoridade sobre a ficha recebeu 42501. Passagens residuais zero | APROVADO |
| 5a | Cliente web local 1.4.10 autenticado em mediado. PATCH e RPC do SDK com perfil public recusados por PGRST106 | APROVADO |
| 5b | Protocolo 1 válido no produtor. Protocolos 2 e 42 negados, inclusive com licença. Versão declarada 999.0.0 não habilitou sessão | APROVADO |
| 5c | RPC anterior, PATCH e perfil antigo recusados. SQL direto, indireto e RPC de Xerife em conexão do pool receberam 42501 | APROVADO |
| 5d | postgres comum e service_role sem passagem negados. 51 UPDATE sem linhas recusados com 42501 | APROVADO |
| 5e | Cadastro com efeito indireto recusado, contagem de usuários igual. Storage 400, sem objeto ou arquivo residual | APROVADO |
| 6a | Leitura em fechado distinguiu desconhecido, confirmado e pedido pessoal pendente. Hash de domínio estável | APROVADO |
| 6b | Autor vigente consultou integralmente. Bloqueio de remoção concorrente 55P03 e outro usuário sem comprovante | APROVADO |
| 6c | Ex-membro e ex-Xerife sem consulta integral. Só op e situacao para o próprio autor. Ex-membro sem terminal | APROVADO |
| 7a | Ausência antes do envio preservada. Terminal exige confirmação, autoridade e fase. Negado em fechado e mediado | APROVADO |
| 7b | Encerramentos coletivo e pessoal confirmados por releitura. Repetição coletiva idêntica e chegada tardia PT409 | APROVADO |
| 7c | Chegada primeiro. Terminal concorrente não entrou. Na fase própria recuperou o comprovante já confirmado sem novo efeito | APROVADO |
| 7d | Mesmo UUID e termos devolveram o mesmo recibo. Quantidade divergente e encerramento alheio receberam PT409 | APROVADO |
| 8a | security12 repetido com sucesso, convite, permissões e isolamento de auxiliares. privacy12 preservou titularidade e negativos de acesso | APROVADO |
| 8b | objects12 permitiu titular e Xerife, recusou externo, removido e escrita indevida. Exclusão sem resíduo | APROVADO |
| 8c | boundary12 observou um sinal com mesa_id e revisao e nenhum no controle externo. Nove relações de domínio, fichas ausentes | APROVADO |
| 8d | com2112 manteve identidade e total 31 com e sem COM-18. Compra única com saldo 799,90 e oferta de sete unidades. Sem adesões no avanço | APROVADO |
| 8e | server09, attack09 e ret verificaram RET-01, NPC, cena, resolução COM-18, níveis 9/10, selo e rejeição de foto antiga | APROVADO |
| 8f | rev e absent verificaram troca de conta, pendência e recuperação. safety.cjs preservou a barreira PLAT-03 | APROVADO |
| 8g | Na fronteira final, duas intenções diferentes 7 → 6 → 5, total 31, selo e segunda ocorrência intactos | APROVADO |
| 9a | Conciliação indisponível recebeu 55P03. Ausência sem comprovante conservou marcador na bateria web | APROVADO |
| 9b | Queda antes do commit do depósito. Hash igual e consulta desconhecida, encerramento explícito posterior | APROVADO |
| 9c | Resposta descartada após confirmação. Um encaminhamento, quantidade 6 e recuperação por UUID | APROVADO |
| 9d | Perda de conexão na transição antes do commit manteve 11. Resposta de commit suprimida resultou em 12 confirmado | APROVADO |
| 10a | Histórico e catálogos do mapa, F1/F2, árvores, referências e isolamento local conferidos | APROVADO |
| 10b | Cinco sessões encerradas via logout. Zero arquivo, objeto ou passagem. Estado final fechado | APROVADO |
| 10c | Seis contêineres e duas redes próprias removidos. Inventário anterior idêntico, sete portas livres, pasta privada removida | APROVADO |

Os pares de teste por linha do inventário são especificações de cobertura. As contagens acima não representam 933 execuções funcionais. As regressões positivas em 45 ocorreram em janela técnica anterior à fachada, e a verificação final incidiu na fronteira instalada. [Falhas intermediárias e limites](17-riscos-e-pendencias.md) integram o parecer. Os gates D03 e R01–R19 permanecem independentes.
