# DEP-01 • Riscos e resposta operacional

Os impactos abaixo orientam a decisão futura. “Crítico” significa que o evento impede o corte ou exige contenção imediata. “Alto” exige resolução ou prova de isolamento antes de expor o fluxo afetado. A evidência técnica local não mede probabilidade nem duração em Produção.

| Risco | Nível | Evidência ou incerteza | Medida e condição de parada |
|---|---|---|---|
| R01 • Perda de 2d12, selo ou rascunho | Crítico | [RET-T08](09-retreino-representacao.md) e [T06–T08](10-homologacao-e2e.md). Legado não representa o par. | Exigir transição de todos os escritores. Interromper se houver perda, cálculo incorreto, recusa sem preservação ou impossibilidade de reconciliar campos livres. |
| R02 • Proteção parcial do banco | Crítico | Seis commits independentes são possíveis. A presença de RPC não identifica RET-01. | Janela fechada durante todo prefixo. Conferir histórico, corpos, ACLs e leitura por API. Ausência ou duplicidade de registro bloqueia retomada. |
| R03 • Contenção e indisponibilidade | Alto | ALTER, verificações de dados, índices normais, gatilhos e substituição por âncora. | Medir em volume sintético representativo, com concorrência e fila. Interromper por espera além do limite aprovado, ambiente divergente ou perda de conexão. |
| R04 • Operação sem comprovante | Crítico | Resposta perdida e sessões trocadas em T05, rev e absent de HIST-02. | Preservar UUID e termos disponíveis. Não repetir automaticamente, limpar perfil ou liberar atualizador por prazo. |
| R05 • Permissão residual ou vazamento | Crítico | As provas da HIST-02 foram locais. Há papéis, conexões e cache distintos no destino. | Exigir controles positivos e negativos pareados. Parar por acesso indevido, exposição em sinal ou impossibilidade de observar o positivo. |
| R06 • Divergência econômica e de custódia | Crítico | Risco de foto antiga, conflito CAS, oferta reservada ou pagamento após captura. | Comparar por instância, origem, versão, quantidade, local, saldo e recibo. Uma duplicação ou perda basta para parar. |
| R07 • Canal errado ou bytes concorrentes | Crítico | O fluxo genérico pode oferecer NSIS ao MSI. O workflow recompila. | Uma origem de bytes, assinatura válida, roteamento positivo NSIS e negativos MSI/indeterminado. Não liberar se o arquivo, alvo ou assinatura divergir. |
| R08 • Reabertura incompleta | Alto | PLAT-03 comprovou laboratório NSIS. Falta o próximo pacote de distribuição. | Exigir nova versão utilizável com perfil e usuário preservados. Marcador, saída do instalador ou download completo são insuficientes. |
| R09 • Recuperação impossível | Crítico | Backup anterior e retorno do executável não recuperam operações posteriores. | Exigir restauração isolada com reconciliação e metas aprovadas. Sem prova, manter NO-GO. |
| R10 • Parada do PostgREST | Observação | Código 255 ao encerrar o contêiner após os ensaios de HIST-02, sem OOM ou reinício. | Em DEP-02 registrar sinal de parada, horário, código, último pedido, saúde e logs sanitizados. Investigar se recorrente. Parar se afetar serviço ou transação. |
| R11 • Ativação prematura ou irreversível | Crítico | A linha de controle mantém proteção e impede excluir a mesa mesmo vazia. | Conferir ausência de adesão automática, fonte anterior e inventários. Sem protocolo aprovado para desprovisionar, só bloquear ou pausar pela via prevista. |

## PLAT-03 • Antes de pedir que alguém atualize

A distribuição 1.4.10 contém PLAT-03. No salto de entrada o código ativo é o da 1.4.10. A barreira ampliada para PLAT-02 protege atualizações iniciadas pelo cliente novo. O segundo salto deve ser testado em laboratório com um destino sintético distinto. Não atribuir ao primeiro cliente o conhecimento dos marcadores novos.

- [updateSafety.js](../../dist/js/updateSafety.js) acompanha promessas, falhas, transporte incerto, timers, notas, cena, tokens, entregas e gravações de ficha. atRest requer menu ou login sem visita, edição, login em curso ou modal conflitante. confirmSaves espera confirmações e falha após o limite de 30 segundos. assertSafe é repetida antes da entrega ao instalador. O decurso do prazo não comprova gravação.
- [updater.js](../../dist/js/updater.js) separa download e instalação. Finished sinaliza transferência. A operação oficial precisa retornar com a verificação bem-sucedida. O comando de instalação solicita restartAfterInstall. [lib.rs](../../src-tauri/src/lib.rs) protege janela e instância e confronta a reabertura esperada. Exigir confirmação na nova execução. Não chamar relaunch em paralelo nem reiniciar o computador.
- [stash.js](../../dist/js/stash.js) grava antes de transmitir uma referência local por conta, mesa e UUID, incluindo rota e ficha quando aplicável. Os termos completos ficam em memória. O marcador de proteção da mesa, a operação incerta, a lista de pedidos aguardando parecer e o arquivo de comprovantes têm finalidades diferentes. O marcador de proteção impede voltar silenciosamente ao modo antigo.
- A barreira procura todo prefixo `oeste.plat02.pendente.` no perfil, inclusive de outra conta, e outros marcadores históricos. A troca de usuário não autentica o autor anterior. As rejeições reconhecidas pelo contrato distinguem-se de transporte incerto. Uma rejeição do reenvio não resolve a primeira tentativa.

### Atendimento seguro ao usuário bloqueado

| Situação | Procedimento permitido pelo contrato | Só avançar quando |
|---|---|---|
| Visita ou edição em andamento | Salvar pela rota legítima, aguardar resposta, reler e comparar a versão. Preservar rascunho em conflito. Sair normalmente. | Menu ou login em repouso, sem alteração perdida ou gravação incerta. |
| Resposta perdida com acesso | Voltar com o autor à mesa e usar Consultar. Operação pessoal usa plat02_pessoal com consultar. Movimentação e acesso usam plat02_recibo. Conferir UUID e releitura do estado. | A resposta da intenção e a projeção forem conciliadas pelo cliente. |
| Pedido pendente de parecer | Distinguir aceitação do envio e conclusão econômica. A lista continua rastreando o parecer. Não duplicar o pedido. | Houver prova do envio. Se o efeito material importar ao corte, aguardar também decisão legítima e confrontar seu resultado. |
| Desconhecido com vínculo | Consultar de novo. Só utilizar encerramento explícito se o servidor confirmar a ausência sob trava. Repetir apenas por decisão expressa, mesmos termos e UUID, quando a interface ainda os possui. | Houver recibo ou encerramento terminal. Nenhum UUID novo substitui o incerto. |
| Troca de conta ou resposta tardia | Preservar o marcador, voltar ao autor correto e recarregar o contexto. Ignorar a resposta da visita anterior. | A identidade, o UUID e o contexto forem válidos. |
| Perda de autoridade | Fora da mesa, o autor consulta plat02_estado_autor. Comprovante mínimo op e situacao, arquivamento explícito sem recuperar estoque ou histórico. | Estado confirmado, pendente documentado, resolvido, cancelado ou encerrado referente à própria intenção. Arquivar o envio não equivale a aprovar o pedido. |
| Revogado sem comprovante ou autor indisponível | Manter bloqueio. Suporte registra referência mínima em canal protegido e pede conciliação por autoridade legítima. Não conceder acesso apenas para contornar a barreira. | Houver prova legítima. Sem solução disponível, interromper a atualização desse perfil e submeter o caso ao proprietário. |
| Fechamento e reabertura | Recuperar perfil e rascunhos intactos. Consultar pelo UUID. Após reinício, termos em memória podem ter desaparecido. | O cliente confirmar o resultado e a barreira permitir prosseguir. Reiniciar não é um procedimento de limpeza. |
| Outra gravação sem chave de negócio | Preservar estado e evidência. Confrontar destino e versão por via autorizada, sem usar êxito de outro pedido como prova. | A gravação necessária estiver confirmada e o fluxo normal voltar a permitir a atualização. |

O suporte nunca pede senha, JWT ou conteúdo da ficha nos relatórios. Não excluir localStorage, WebView, arquivo de expectativa ou sessão para obter liberação. Não recomendar instalação manual como contorno da barreira. Se a janela de manutenção retirar a API necessária à conciliação, resolver antes do corte ou adiar. A confirmação de salvamento deve ser possível sem reabrir uma base parcialmente migrada.
