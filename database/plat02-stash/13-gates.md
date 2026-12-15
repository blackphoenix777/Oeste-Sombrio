# DEP-01 • Matriz operacional independente

**Entrada** · a [matriz de 94 critérios](12-matriz.md) permanece aprovada no alcance funcional local. **Todos os controles D02 a D06 abaixo estão NÃO EXECUTADOS.** A passagem só permite pedir autorização para a etapa seguinte.

| Passagem | Requisito para GO | Parecer atual |
|---|---|---|
| DEP-01 → DEP-02 | Referência imutável, seis manifestos reconciliados, mapa de 39, escopo, riscos e critérios definidos. | GO para solicitar o laboratório local. |
| DEP-02 → DEP-03 | D02.1–8 aprovados, mesmas unidades operacionais, prefixos íntegros, zero órfãos e falhas contidas. | Bloqueado até prova. |
| DEP-03 → DEP-04 | D03.1–8 aprovados no canal escolhido. Exclusões comprovadas e atendimento definido para outros tipos. | Bloqueado até prova. |
| DEP-04 → DEP-05 | D04.1–4 aprovados, recuperação medida, contenção demonstrada, versão e janela deliberadas. | NO-GO para implantação e publicação. |
| DEP-05 → DEP-06 | D05.1–4 aprovados, serviço e cliente estáveis, nenhuma adesão por efeito da distribuição. | NO-GO para piloto. |
| DEP-06 → expansão | D06.1–4 aprovados, reconciliação e avaliação de indicadores, nova autorização. | NO-GO para expansão. |

Registrar revisão, hashes, versão das ferramentas, UTC e fuso, regime, resultado esperado e observado, evidência sanitizada e parecer. Ausência, falha ou inconclusão de controle obrigatório bloqueia passagem. Versionar correções autorizadas e reexecutar os casos afetados.

## DEP-02 • Banco em laboratório sintético

| ID | Procedimento futuro | Critério de aceitação |
|---|---|---|
| D02.1 | Conferir Docker, recursos, portas, CLI, ajuda e destino local explícito. Reutilizar a topologia HIST-02 com PostgreSQL 17, Auth, Storage, PostgREST, wal2json e Realtime. | Nenhum vínculo hospedado, serviços saudáveis e credenciais sintéticas. Registrar saúde, último pedido, parada e logs sanitizados do PostgREST. Acompanhar saída 255 sem presumir falha funcional. |
| D02.2 | Reconstituir pré-história legítima e executar as 39 unidades pela CLI em pasta descartável. | Histórico sintético genuíno de 39, sem linha de bootstrap. Guardas originais e posições 36–39 de A, F1, F2 e B. Distinguir diferenças de serialização dos registros locais e históricos. |
| D02.3 | Gerar seis nomes novos com migration new em ordem estritamente crescente após 20261214112618. Comparar migration list e simulação de db push. | Zero pendência histórica, seis no plano total e somente a próxima na área unitária. Sem seeds, Vault, roles adicionais, repair ou inserções manuais. |
| D02.4 | Testar transação da CLI. Induzir falha de guarda e, separadamente, de registro do histórico após DDL em cada nova posição, somente no clone. | Igualdade do catálogo e histórico com o último prefixo confirmado. Nenhuma aplicação parcial. Remover a injeção e comprovar sucesso único. |
| D02.5 | Percorrer 39 → 40 → 41 → 42 → 43 → 44 → 45, com interrupções entre commits, cache atrasado e visitas antigas. | Uma entrada por unidade, comandos e hashes conferidos, zero adesão. Sem exposição ou escrita protegida indevida. Não autorizar tráfego nos prefixos. Simulação final vazia. |
| D02.6 | Medir espera, fila, duração e recuperação sob DML concorrente em conexões independentes e volume sintético representativo. Simular perda de conexão. | Conhecer o limite de janela e resolver cada commit incerto por leitura. Nada reaplicado às cegas. |
| D02.7 | Conferir [objetos e contratos](13-inventario-implantacao.md). Usar contas reais de laboratório para cadastro, convite, sessão, titular, Xerife, externo, removido, ex-Xerife, outra mesa e anon. Testar acesso direto, Storage e assinantes pareados inclusive após renovação. | ACL, SET ROLE, RLS e vínculos intactos. Positivo com sinal mínimo e releitura, negativo conectado e sem dados. Nove relações e fichas fora da publicação. |
| D02.8 | Exercitar provisão sintética, pausa, operações concorrentes, custódia, oferta, reservas, recarga, profissão, recibos, CAS, perícias e perda de resposta. | Identidade, linhagem, quantidade, saldo e períodos conservados. Uma intenção, um efeito. Selo e campos livres preservados. Distinguir débito transacional de rolagem local. Limpeza identificada e inventário final igual ao inicial. |

### Conciliação, transformação e prova de atomicidade

Usar o [mapa consolidado](../com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv) apenas para dar os nomes conciliados às cópias temporárias dos blobs. Não renomear originais. Os nove pares relevantes são os seguintes.

| Posição | Arquivo | Histórico |
|---:|---|---|
| 20 | 20261119120000 | 20261119145851 |
| 21 | 20261119170000 | 20261204235812 |
| 22 | 20261119200000 | 20261204235823 |
| 23 | 20261119203000 | 20261204235828 |
| 24 | 20261119210000 | 20261204235832 |
| 25 | 20261124200000 | 20261204235838 |
| 26 | 20261125120000 | 20261205000052 |
| 27 | 20261127120000 | 20261205000057 |
| 28 | 20261127180000 | 20261205000102 |

1. O [diário HIST-02](12-migracoes.tsv) prova execução por pg. Não o importar como registros da CLI. A COM-22A documentou CLI 3.4.0. Conferir versão e ajuda efetivas, forma de apontar apenas para loopback e como excluir efeitos auxiliares. Se não for possível reconstruir a base genuinamente, interromper.
2. Preferir os bytes integrais. As seis fontes possuem BEGIN e COMMIT. Um COMMIT interno pode separar DDL do registro posterior da CLI. Confirmar o limite real da transação. Simulação e aplicação pelo driver isolado não demonstram atomicidade do histórico.
3. Caso o executor envolva comandos e registro em uma única transação, avaliar somente em cópia temporária a retirada do par externo se necessária. Preservar SET LOCAL, timeouts, comentários, DO, âncoras, assinaturas, ACLs e efeitos. Registrar transformação e inversa até o SHA-256 original. Comparar com o caminho integral de HIST-02 e repetir regressões nos seis prefixos. Não inventar marcadores ou reaproveitar timestamps. Mudança semântica ou ausência de atomicidade exigem interrupção.
4. Simular o conjunto e depois promover por prefixos em cópias sem as unidades posteriores. Induzir a falha apenas no registro da versão em ensaio. Confrontar funções, tabelas, ACLs, políticas, índices, gatilhos, dados, adesões e histórico antes e depois. Preservar commits anteriores. Registrar quantidade e hash dos comandos em serialização definida, agregado por estágio e mapa final. Repetir sem injeção em reconstrução limpa. Não comparar OIDs de bancos diferentes.

## DEP-03 • Cliente Windows e distribuição isolada

| ID | Procedimento futuro | Critério de aceitação |
|---|---|---|
| D03.1 | Duas preparações limpas, ferramentas fixadas, insumos estáticos, lockfiles e perfis controlados. Usar chave, identificador, registro e HTTPS exclusivos do laboratório. | Deltas de isolamento reversíveis. Comparar entradas, recursos, executáveis extraídos do NSIS, instaladores e assinaturas. Explicar variações de tempo e assinatura. Só alegar identidade binária se os bytes coincidirem. |
| D03.2 | Instalação limpa NSIS Windows x64 por usuário. Testar primeiro uso, ficha vinculada e avulsa, saída e reabertura. | Uma instalação, usuário, caminho e perfil esperados. Configurações, fichas, rascunhos e preferência de sessão preservados, sem elevação desnecessária. |
| D03.3 | Atualização iniciada pela 1.4.10 para a candidata em Windows descartável. Diferenciar reconstrução isolada da tag e pacote público exato. | Verificar assinatura, progresso, partida do instalador, encerramento, processo único automático, versão, caminho, hash e primeira janela utilizável. Se a origem for reconstruída, manter pendente a prova do pacote exato até ambiente autorizado e isolado. Não desativar TLS ou usar o canal público como laboratório. |
| D03.4 | Segundo salto iniciado pelo cliente novo para alvo sintético superior. Testar visitas, rascunhos, gravação concorrente, troca de conta, autoridade revogada, resposta perdida e reinício. | Confirmar preservação de UUID, comprovante, conciliação e barreira [PLAT-03](13-riscos.md). Nenhuma liberação por timeout. |
| D03.5 | Verificar assinatura válida, arquivo adulterado, assinatura incorreta, interrupção e tamanho desconhecido. Ensaiar seletores NSIS, MSI, desconhecido e marcador ausente. | Nenhum pacote inválido instalado. Somente NSIS elegível recebe NSIS. Sem chave genérica. Conferir tamanho, nome, URL, SHA-256 e assinatura do mesmo artefato. |
| D03.6 | Falha de partida, cancelamento, falha após saída, reabertura interrompida e tentativa concorrente no intervalo entre processos. | Sem perda ou perfil duplicado. Com o processo vivo, verificar navegação, salvamento e nova consulta. Depois da saída comprovar diagnóstico e recuperação assistida. Abertura manual não aprova reabertura automática. |
| D03.7 | Exercitar a [matriz de compatibilidade](13-compatibilidade.md) em dois perfis com visitas estabelecidas. Ensaiar 39, prefixos e 45, tradicional, 6B, COM-18, pausa, não provisionado e avulsas. | Conferir nome e notas em ficha simples, esparsa, marcada e regredida. Validar nível 5, 8 → 9 → 10 → 9 → 10, novo selo, conflitos, NPC, molde, cena, arquivo plano e envelope, cópia, rascunho, importação, exportação e retorno de versão em cópia. |
| D03.8 | Simular cliente atrasado, escritor externo, dispositivo que retorna e perfil impedido de atualizar. | A contenção deve permitir atualização e conciliação sem aceitar escrita incompatível. Comprovar atendimento por canal. Sem mecanismo suficiente voltar ao proprietário. |

Os [ensaios anteriores da PLAT-03](../plat03-atualizador/05-fechamento-focalizado.md), a [publicação 1.4.9](../preparacao-149/15-publicacao-oficial-149.md) e o [roteamento 1.4.10](../com22a-privacidade-privilegios/11-roteamento-distribuicao-nsis.md) não certificam um novo instalador. MSI por máquina continua sem prova equivalente. Não usar a chave privada oficial no laboratório.

## DEP-04 e DEP-05 • Aceite futuro

| ID | Evidência exigida |
|---|---|
| D04.1 | Exercitar backup protegido e verificar as duas cópias sintéticas, estrutura, dados e objetos externos. Inventariar clientes e preservar perfis com confidencialidade. |
| D04.2 | Restaurar em isolamento. Conferir Auth, Storage, sinais, RLS, catálogo, privilégios, histórico e dados. Registrar limitações de DPAPI e portabilidade. |
| D04.3 | Reproduzir falha antes e depois do commit, após distribuição e após adesão. Recuperar operações posteriores e recibos sem efeitos duplos. |
| D04.4 | Medir tempos e perdas, cumprir os objetivos aprovados e registrar decisão sobre correção progressiva ou restauração conforme [contingência](13-contingencia.md). |
| D05.1 | Sob nova autorização, confirmar destino primário, TLS, versão, identidade, histórico, DDL concorrente, janela, contenção, suporte e backup final verificado. Não presumir 39 entradas atuais. |
| D05.2 | Confirmada a linha de base, simular e aplicar somente bytes homologados. Conferir cada prefixo, saúde, cache, privacidade, sinais e registros. Zero adesão. |
| D05.3 | Sob autorização de publicação, conferir revisão, versão, tag inédita, ausência de concorrência, pacote assinado, manifesto exclusivo e hashes no rascunho. Validar downloads e canal após oferta e preservar versões anteriores. |
| D05.4 | Confirmar reentrada, escrita compatível, atendimento de perfis bloqueados, comparação dos dados e remoção exclusiva dos controles sintéticos. Preservar backups e registrar decisão de retomada. |

Seguir o precedente da [publicação 1.4.10](../com22a-privacidade-privilegios/12-publicacao-oficial-1410.md) de conferir anexos por identidade e depois por download. Em revisão futura conferir os cinco arquivos de versão, inclusive as duas ocorrências no package-lock, notas, pacote, assinatura e latest.json. Se houver diferenças de identidade ou assinatura frente ao laboratório, provar equivalência dos componentes e validar o pacote final antes da oferta. Assinatura Tauri não é Authenticode.

## DEP-06 • Uma mesa, sem adesão automática

Nenhuma mesa está selecionada. Aplicar as decisões do proprietário acima de sugestões iniciais do [planejamento 01](01-auditoria-e-planejamento.md).

**D06.1 • Autorização e fotografia.** Exigir backend e cliente operacionalmente homologados e autorização específica para uma única mesa. Identificar Xerife e participantes vigentes, versão e canal de cada escritor. Confirmar ausência de combate, entregas abertas, reservas incompatíveis, recargas pendentes, vínculos incoerentes, itens ambíguos, órfãos e fonte coletiva anterior. Relacionar ficha, titular, IDs, estado, reservas, posição e quantidades em conferência protegida. Conciliar antes de prosseguir. Aprovar início vazio, sem importar inventários ou material retirado. Não mudar a adesão COM-18. DEC-PLAT02-08/09.

**D06.2 • Provisionamento.** Administrador autorizado, fora da Data API, confere as pré-condições de plat02_provisionar, ID de conferência novo, mapa revisado, regime COM-18 correspondente, inexistência de fonte e escritores homologados. Os indicadores exigem comprovação externa. Não preencher por conveniência. Sob NOWAIT e fotografia atual, qualquer divergência aborta. Verificar titularidade e reconhecimento único dos IDs sem transferência ao coletivo, histórico e sinal. Exigir linha habilitada e bloqueada, versão de acesso 1, revisão de estoque 0 e estoque vazio. Nenhuma outra mesa afetada.

**D06.3 • Liberação e supervisão.** DEC-PLAT02-01 a 07 permitem consulta de itens e quantidades aos participantes durante bloqueio, histórico apenas ao Xerife atual e nenhuma transferência excepcional. Só o Xerife libera após conferência. Supervisionar uma operação autorizada de cada direção com ficha própria elegível, UUID, recibo, releitura independente e soma conservada. Testar o ciclo completo antes em massa sintética. Não provocar falhas, compras fictícias ou combate em mesa real. Bloquear por ação manual, troca efetiva de mapa dos jogadores, troca de Xerife ou encerramento narrativo confirmado. Preservar liberação em reconexão, renovação, reinício ou mera consulta de mapa. Combate suspende movimento enquanto durar. Sem temporizador ou fila offline.

DEC-PLAT02-10/11 mantêm rotina determinística do titular com confirmação online, procedência única e parecer para exceções, mesmo com proteção em pausa. DEC-PLAT02-12 mantém recarga tradicional e parecer narrativo quando necessário. DEC-PLAT02-13/14 mantêm profissão, crédito e período únicos e vedação de autoaprovação. DEC-PLAT02-15 exige procedência para saque ou recompensa e preservação de identidade nas transferências. Não usar ajuste econômico ou emissão local para contornar um bloqueio.

**D06.4 • Monitoramento e decisão.** Registrar situação anterior, amostra depois de cada operação supervisionada, depois de reconectar e no fechamento da observação acordada. Utilizar recibos e evidências autorizadas, sem telemetria nova. Separar conta, mesa e versão por referência opaca. Sem fichas, tokens ou logs de terceiros no material de circulação.

| Indicador | Medição e resposta |
|---|---|
| RPC e CAS | Contar erros por rota, código e total de chamadas. Separar conflito PT409 ou 55P03 recuperado de falha persistente. Recusa legítima não confirma perda. Interromper se não houver releitura segura. |
| Pendências e desconhecidos | Contar por situação e tempo desde o envio. Distinguir parecer pendente de comprovante ausente. Congelar nova operação correlata até conciliação. Nenhum desconhecido para expansão. |
| Auth e Realtime | Registrar falhas de login, renovação e reconexão, revisão esperada e observada, releitura, atraso e controles pareados no laboratório. Parar por acesso residual ou sinal privado. |
| Salvamento e compatibilidade | Contar recusas por versão, regime e escritor. Confirmar destino e rascunho. Isolar o perfil incompatível e suspender expansão se não houver continuidade. |
| Integridade | Comparar instâncias, linhagem, totais pessoais e coletivos, reservas, recibos, saldos e períodos. Uma duplicação, perda ou divergência não explicada exige parada. |

Sem decisão do proprietário sobre período de observação e limites de serviço, não expandir. Exigir zero incidente crítico aberto, zero movimentação incerta e validação dos participantes e Xerife. Bloqueio ou pausa conservam histórico e custódia. A retomada administrativa por plat02_disponibilidade exige revisão atual, nova conferência, regime e compatibilidade, e retorna bloqueada. Exigir nova autorização para cada expansão.

## Interrupção obrigatória em qualquer etapa

Divergência de hash ou contrato sem explicação, legado sem transição segura, perda de ficha, corrupção ou duplicação, falha de RLS, exposição privada, conciliação impossível, instalação ou reabertura falha, adesão automática, ausência de restauração comprovada no corte ou incapacidade de recuperar o serviço impedem o avanço. Parar novas operações, preservar evidência, determinar o último estado confirmado e aplicar o processo de decisão da DEP-04. Não enfraquecer guardas, marcar registros manualmente, reaplicar automaticamente ou suprimir um teste negativo.
