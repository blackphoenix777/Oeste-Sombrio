# DEP-03 • Matriz operacional

O escopo atual redistribuiu os assuntos da [DEP-01](13-gates.md#L54). As duas numerações abaixo são deliberadas. Resultados de componentes não substituem execução nativa. Para cada linha, a coluna de prova aponta para [evidências](15-evidencias.json) ou [proveniência](15-proveniencia.json) e os roteiros ficam em [tests/plat02/dep03](../../tests/plat02/dep03/README.md).

| Atual | Critério e procedimento | Esperado | Observado e prova | Limite | Classificação |
|---|---|---|---|---|---|
| D03.1 | Extrair a árvore duas vezes, compilar offline, extrair NSIS, ler MSI e validar assinaturas | Mesmas entradas, diferenças justificadas e destinos de teste | 188 entradas por preparação, quatro deltas externos. Código e recursos PE idênticos. Quatro datas e GUID explicam a diferença. comparison, hashes, msi | Perfil experimental e equivalência funcional limitada ao exercitado | APROVADO |
| D03.2 | Instalar, iniciar sem rede do app, autenticar, editar, reiniciar, desinstalar e reinstalar | Identidade, perfil e fichas preservados, sem atingir o produto real | NSIS por usuário, atalhos e registro esperados. Login, avulsa e vinculada relidas. events, log.failure-repeat, run.save-evidence e reload-evidence | MSI ALLUSERS=1 não instalado e sem prova equivalente de uso por máquina | INCONCLUSIVO |
| D03.3 | Iniciar o atualizador das três origens, seguir progresso, hash e janela, repetir consulta | Atualizar uma vez e restabelecer os dados | Três reconstruções chegaram ao hash alvo e uma janela utilizável. seed, upgrade, reopened, kept e loop por sufixo | Instaladores distribuídos exatos indisponíveis, progresso integral observado somente nos fluxos novos | INCONCLUSIVO |
| D03.4 | Semear e comparar avulsas e vinculadas, matriz de níveis, NPC, inventário e nova gravação | Sem redução indevida, selo e UUID preservados | Arquivos e selos nos saltos comparados coincidiram. Redução em visita 1.4.8/39 e normalizações fora da proteção. levels, matrix, ui-extra-evidence | Coleção completa não viajou por cada salto. Atualização com operação pendente foi bloqueada | INCONCLUSIVO |
| D03.5 | Quatro clientes em 39 e 45, duas visitas, sessões prévias, alterações por cliente e REST e cache atrasado | Recusar escrita incompatível e reconhecer corretamente o regime | Perda real do segundo slot no 39, substituição de inventário aceita sem provisão, falso regime em 45 e falha de gravação em 1.4.9. matrix e run.delayed-evidence | O diagnóstico foi executado. Não demonstra contenção ou coexistência segura | REPROVADO |
| D03.6 | Cortar servidor e NSIS, tentar partida concorrente, interromper primeira execução, falhar gravação e retomar | Nenhum pacote parcial, versão identificável, barreira e recuperação explícita | NSIS interrompido após saída. Hash antigo intacto, recibo ativo, nova abertura imediata recusada. Aviso assistido e 15 hashes idênticos. interruption, assisted, recovery, levels-recovery | Faltam falha de partida do ShellExecute e cancelamento dentro do instalador, distintos da recusa da oferta | INCONCLUSIVO |
| D03.7 | Validar assinaturas, integridade, ordem, rotas, desvios e seletores | Só o pacote e origem previstos, íntegros e de versão superior | Corrupção, outra chave, assinatura inválida, truncamento e downgrade recusados. Origem alternativa e 302 aceitos. log.negative-c, unmarked | Restrição de destino não demonstrada, sem prova de confiança Windows | REPROVADO |
| D03.8 | Perder resposta após confirmar, cortar antes de enviar, trocar conta, revogar, consultar e encerrar | Resolver pelo UUID sem segunda alteração e impedir atualização enquanto incerto | Saldo 7 → 6 → 6, mesma referência e recibo após reinício, envio ausente encerrado explicitamente. Barreira nas duas tentativas. lost, recover, pre, absentNative, rev e absent em run | Sem prova de pendência viva através de troca efetiva de versão. Falha de atualização também após logout, sem causa isolada. Downgrade inseguro | INCONCLUSIVO |

**Placar da solicitação** com 1 APROVADO, 2 REPROVADO, 5 INCONCLUSIVO e 0 NÃO EXECUTADO no nível de controle. A execução do MSI, testes do pacote público e outros subcasos ausentes não viram aprovações.

## Confronto específico com os gates originais

| Gate 13 | Relação | Parecer e lacuna |
|---|---|---|
| D03.1 | D03.1 | APROVADO para as preparações NSIS isoladas. Sem identidade binária. |
| D03.2 | D03.2 e 4 | APROVADO no recorte original NSIS por usuário. Sem prova equivalente para MSI. |
| D03.3 | D03.3 | INCONCLUSIVO para o pacote exato. A tag reconstruída abriu automaticamente com hash conferido. |
| D03.4 | D03.4, 6 e 8 | INCONCLUSIVO. Segundo salto e recusa por pendência observados. Sem toda a grade de corridas de gravação e visitas durante o handoff. |
| D03.5 | D03.7 | INCONCLUSIVO. Cobertura de formatos parcial. Não presumir atendimento a MSI real. |
| D03.6 | D03.6 e 8 | INCONCLUSIVO. Abertura assistida identificada à parte, sem todas as falhas de partida. |
| D03.7 | D03.4 e 5 | INCONCLUSIVO na abrangência original. Não se testou tráfego nos prefixos, nem cada variante de notas, importação, exportação e conflito por cliente. |
| D03.8 | D03.5 e 8 | REPROVADO. Escritor legado e dispositivo que retorna não encontram uma barreira universal de versão. Sem atendimento comprovado por canal. |

A conclusão é NO-GO. As recusas observadas em 45 e a preservação de fichas provisionadas não eliminam os riscos dos demais regimes.
