# COM-22A · Compatibilidade e transição

Projeção a partir do código distribuído. Nenhuma célula representa teste desta execução. A e F são separáveis. B depende de A e da decisão de transição. Cada coluna considera o mesmo cliente da linha.

| Cliente | Banco atual de 35 migrações | A com publicação antiga | B com sinais e sem fichas no Realtime |
|---|---|---|---|
| 1.4.8, se ainda ativo | UPDATE direto alimenta ficha e lista. INSERT e DELETE não têm esse callback. | Mantém UPDATE durante a janela. Revisões extras podem provocar releituras de combate. Avaliar custo. | Perde UPDATE automático. O canal misto pode recusar a inscrição inteira ou ficar degradado. Medir mapa, combate e feed. Consultas, DML autorizado e RPCs não dependem diretamente de publicar a tabela. Reentrada manual não equivale a sincronização. |
| 1.4.9 pública | Dois sinais e releitura periódica. Jogador verifica existência e recebe dados em fluxos específicos. Xerife relê lista. | Mais mutações invalidam a lista. O formulário do jogador e o editor somente leitura podem continuar desatualizados. | Não se identificou perda de callback direto na tag. Mantém as limitações de A. Testar o binário correspondente em isolamento, inclusive join, exclusão, remoção e reconexão. |
| Candidata COM-22A | Releitura completa no sinal ou guarda periódica. Lacunas de emissão podem retardar a atualização até a próxima leitura. A validação SQL nova ainda não existe. | Recebe revisões de ficha e autoridade e revalida acesso. A publicação direta ainda permite o risco histórico. | Caminho pretendido. Criação, alteração, movimento e remoção convergem por revisão e releitura autorizada. Invalidação exige reentrada quando muda autoridade ou some a seleção. |
| Integração desconhecida ou anterior a 1.4.8 | Inventário insuficiente | Verificar uso de leitura anônima, ações administrativas, convite antigo ou assinaturas próprias | Qualquer consumidor direto de INSERT, UPDATE ou DELETE perde esse fluxo. Migrar para sinais ou consulta autorizada antes do corte de suporte. |

F mantém `entrar_na_mesa_por_codigo(text)`, `iniciar_nova_sessao_mesa(uuid)` e `is_mestre_da_mesa(uuid)` para autenticados e o caminho de cadastro via trigger. Eventual dependência de `entrar_mesa_por_codigo(text)` sem “na” exige migração ou adiamento dessa revogação. Usuários sem sessão não devem depender de leitura de fichas. A pode mudar a resposta de lista vazia para permissão negada e rejeitar vínculos de titular ausente. Não classificar compatibilidade por versão sem validar esses efeitos.

## Roteiro proposto ao proprietário

1. **Antes da janela.** Homologar S01–S20 em isolamento, incluindo o corte simulado e as rotas degradadas. Inventariar versões em uso e integrações por fontes já autorizadas, responsáveis das mesas, registros agregados disponíveis e confirmações explícitas. Separar ativos, desatualizados e desconhecidos. Ausência de telemetria, downloads ou disponibilidade de release não comprovam adoção.
2. **Preparação.** Após autorização futura, revisar D, aplicar A e validar com os clientes coexistindo. F tem condição própria e pode ser adiada se depender de corpo ausente. Não adiar a decisão de B por uma função sem relação com o canal. Comparar carga, erros, permissões, tempo de convergência e confirmação de gravações. Distribuir a candidata apenas por processo autorizado separado.
3. **Janela limitada.** Sugestão sujeita a aprovação, com responsável nomeado, aviso de versão mínima e data de corte desde o início. Dia 0 é a disponibilidade confirmada do cliente compatível após A. Revisar uso no dia 7, contatar os pendentes e decidir no máximo no dia 14. Fixar também data absoluta para reavaliar DEC-09 antes de iniciar A, inclusive se a distribuição atrasar. Nenhum relógio foi iniciado aqui.
4. **Critério de corte.** Exigir demonstração de sinais em ambas as mesas, revalidação de autoridade, S19 e S20 em laboratório, ausência de perda de gravação e de consumidores ativos conhecidos sem rota de transição. Para desconhecidos, exigir decisão explícita sobre fim de suporte, comunicação e assistência. Não presumir bloqueio técnico de cliente antigo. Só considerar a 1.4.9 suficiente se o proprietário aceitar suas limitações medidas. Recomenda-se a candidata como mínimo para sincronização completa.
5. **Depois de B.** Conferir catálogo e conexões existentes e novas, inclusive após renovação do JWT. Verificar sinais, controle positivo em outra relação, ausência de evento de ficha, operações autenticadas e métricas de erro. Abrir incidente se houver dados entregues indevidamente. Só propor encerrar DEC-09 após implantação efetiva e validação no ambiente alvo, sob autorização separada.

## Opções se houver clientes incompatíveis

| Decisão | Impacto e proteção |
|---|---|
| Janela curta com coexistência, recomendada se o risco for aceito | Evita romper silenciosamente 1.4.8. O risco de DELETE continua durante a janela, mesmo com redução dos grants. Exige prazo e comunicação. |
| Corte antecipado com fim de suporte comunicado | Reduz o tempo de exposição. Pode quebrar o canal misto em 1.4.8 e exigir atualização antes de nova atividade. Não há bloqueio remoto de versões implementado. |
| Correção de compatibilidade para uma linha antiga | Exige outra distribuição autorizada e adoção verificável. Não corrige binários que permaneçam instalados. |

No vencimento, não prorrogar automaticamente. O proprietário deve escolher entre corte comunicado e exceção formal com data final específica, responsáveis e mitigação. Não manter em paralelo outro canal de payload privado. Não desligar DELETE global, não reativar a tabela como recuperação e não fazer downgrade automático. Para falhas após o corte usar o [procedimento de recuperação](03-implementacao-com22a.md).
