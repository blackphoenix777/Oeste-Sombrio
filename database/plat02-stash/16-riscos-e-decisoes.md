# DEP-03A • Riscos, decisões e limites

**Registro para deliberação.** Fontes de autoridade em [A](02-implementacao-bloco-a.md), [A2](04-continuidade-inventario.md), [B](05-implementacao-bloco-b.md), [B2](06-continuidade-funcional.md), [C](07-escritores.md), [RET-01](09-retreino-representacao.md) e [gates consolidados](13-gates.md). Prevalecem as decisões consolidadas sobre as sugestões iniciais de 01. Os agrupamentos a seguir mantêm a leitura conjunta registrada na DEP-01.

## Limites que a proposta deve preservar

| Decisão | Regra preservada e efeito na contenção |
|---|---|
| DEC-PLAT02-01 | Participante vigente consulta itens e quantidades durante bloqueio narrativo, sem acesso a dados pessoais de origem |
| DEC-PLAT02-02 | Habilitação começa bloqueada, sem adesão automática. Versão de acesso inicial 1 e revisão do estoque 0 |
| DEC-PLAT02-03 | Histórico coletivo paginado apenas para Xerife vigente. Comprovante individual não abre histórico |
| DEC-PLAT02-04 | Xerife administra acesso, sem transferência excepcional. Movimento requer ficha própria elegível |
| DEC-PLAT02-05 | Bloqueio manual, troca efetiva de mapa dos jogadores, troca de Xerife ou fim narrativo confirmado. Sem expiração por renovação, reconexão, reinício ou mera consulta |
| DEC-PLAT02-06 | Combate suspende movimentação. Revalidar ao sair, sem inventar custo ou apagar compromisso |
| DEC-PLAT02-07 | Sem fila offline de novas ordens. Manter referência para conciliar intenção já enviada |
| DEC-PLAT02-08 e DEC-PLAT02-09 | Conferência explícita, ausência de fonte anterior, reconhecimento de IDs sem apropriação e início vazio. Preservar adesões independentes, inclusive COM-18. Ambiguidade interrompe habilitação |
| DEC-PLAT02-10 e DEC-PLAT02-11 | Rotina determinística do titular online, procedência única, exceções com parecer, proteção pessoal também em pausa. Sem foto livre para imitar comando |
| DEC-PLAT02-12 | Manter recarga tradicional, reserva, parcelas e parecer narrativo aplicável. Separar 6B, COM-18 e instância. Recibo de débito não restitui rolagem local |
| DEC-PLAT02-13 | Profissão e crédito únicos por período, autoridade e cálculo no servidor conforme regime, frações preservadas |
| DEC-PLAT02-14 | Sem autoaprovação, atestado próprio ou recompensa a si. Falta de outro parecer legítimo impede exceção |
| DEC-PLAT02-15 | Saque e recompensa com procedência. Instância existente muda de custódia com sua identidade e linhagem |

Também valem [COM-18](../com18-resolucao-ataque/03-complementacao-funcional.md), [COM-21](../com21-operacoes-transacionais/07-integridade-monetaria-fabricacao.md), [COM-22A](../com22a-privacidade-privilegios/18-encerramento-com22a.md) e [PLAT-03](../plat03-atualizador/05-fechamento-focalizado.md) nos respectivos escopos. DEC-08 e DEC-09 da COM-22A tratam de titularidade e privacidade de fichas, distintas das decisões de mesmo número da PLAT-02. O adiamento histórico de MSI na PLAT-03 não é homologação do canal.

## Fatos, hipóteses e prova faltante

| Fato delimitado | O que permanece incerto | Prova discriminante |
|---|---|---|
| 1.4.8 em 39 perdeu segundo d12 e selo ao editar nome. Em 45 a redução marcada foi recusada. REST do titular pôde substituir lista sem provisão | Frequência e distribuição de documentos afetados. Mudanças de representação de munição, texto e Velas comuns não provam perda de equipagem válida | R06–R09, comparar literal, efeito e origem por ID |
| 1.4.9 retornou false sem novo nome nem erro HTTP registrado | O escritor da tag em mesaScreen.js 4686 em diante tem saídas por contexto, cliente, releitura, divergência por campo e resposta sem linha. Nenhuma localizada no evento | R08, registrar ramo de retorno, presença de requisição, identidade e linhas |
| 1.4.10 após COM-18 em 45 não confirmou três IDs. O total de visitas com ID confirmado foi 33/36 | Contexto atrasado, seleção e momento da observação são hipóteses. Sem prova de gravação cruzada ou recusa pelo banco nesses casos | R08 com consulta ao recurso pretendido e ao anteriormente visitado |
| Sessões anteriores leram em 45. Tags renovaram. Candidato teve 400 na repetição após interrupção | Primeiro refresh do candidato sem observação preservada. Não concluir invalidação geral | R08, emissão independente e captura ordenada sem registrar credenciais |
| Duplo PGRST202 em perfil novo induziu unprotected | A inferência no código está identificada. Frequência espontânea e demais formas de atraso não medidas | R10 com controle positivo e respostas antigas válidas |
| Barreiras impediram atualização nas duas perdas e houve aviso após logout | Predicado no instante exato e motivo da recusa após logout desconhecidos | R13–R14 com fases separadas e controle sem pendência |
| Origem alternativa e 302 aceitos com bytes assinados. NSIS interrompido cedo preservou hash anterior | Confiança real, seletor MSI e recuperação com substituição parcial ausentes | R03–R04, R15–R18 em isolamento apropriado |

## Pautas reservadas ao proprietário

| Pauta | Recomendação ainda sem aprovação | Risco residual e decisão de parada |
|---|---|---|
| P1 • Objeto da confiança | Aprovar compatibilidade por efeito e protocolo. Se exclusividade do executável for obrigatória, exigir estudo específico de atestação | Um cliente externo pode executar operações válidas do titular. Sem prova de requisito mais forte, não abrir |
| P2 • Cobertura e privilégios | Autorizar estudo de implementação por blocos, incluindo substituição de DML por contratos, tratamento das assinaturas históricas e inventário de terceiros | Restrição de integração legítima ou caminho privilegiado residual. Não mudar decisões F1/F2 implicitamente |
| P3 • Janela e recuperação | Escolher mecanismo pré-40 demonstrável, serviços auxiliares, responsáveis pelo corte e retorno, retenção e limites de indisponibilidade e perda | A hipótese de 60 minutos da DEP-01 não é meta aprovada. Exigir preservação de todas as confirmações e incertezas, inclusive Storage e perfis |
| P4 • Formatos e perfis | Deliberar segregação de avulsas, exportação, destinos de cópias, suporte sem acesso e política de conservação do diário | Arquivo acessível a editor antigo e perda de perfil não se resolvem por RLS. Bloquear conversão insegura |
| P5 • PLAT-03 | Aprovar como critério a impossibilidade de salto normal com operação incerta e recuperação excepcional por fixture. Definir atendimento a autor indisponível | Ausência de prova não libera instalação. Se exigida migração viva normal, redesenhar o contrato antes de testar |
| P6 • Distribuição | Deliberar origem HTTPS direta, verificador de ingresso, raiz de confiança, rotação, exigência Authenticode, escopos de NSIS e MSI e eventual ponte | Custódia, verificabilidade do primeiro salto e dispositivos sem privilégios. Sem canal confiável manter oferta suspensa |
| P7 • Reensaio | Autorizar separadamente implementação, laboratório, obtenção de pacotes autênticos, VM MSI e ensaios de falha. Determinar critérios de exclusão de canal com assistência | Falta de evidência obrigatória conserva inconclusão. Não transferir o GO documental a outro gate |

Nenhuma pauta altera decisão consolidada. Produção, publicação, implantação, ativação, distribuição e reabertura continuam NO-GO. Não há mandato para iniciar DEP-04, DEP-05 ou DEP-06.
