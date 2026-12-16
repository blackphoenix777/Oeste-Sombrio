# DEP-03A.6 e .7 • Atendimento e transição

**Estratégia C condicionada. Nenhuma janela aprovada.** Proposta futura baseada no [plano DEP-01](13-dep01-plano-implantacao.md), na [atomicidade DEP-02](14-atomicidade.md) e no [resultado DEP-03](15-matriz-operacional.md). Implementação e execução dependem de autorizações independentes.

## Decisão de ordem

| Estratégia | Ganho | Risco e parecer |
|---|---|---|
| Backend primeiro com tráfego | Disponibiliza a API nova | Expõe prefixos, sessões anteriores e substituição de inventário no 45 sem provisão. Rejeitar |
| Cliente primeiro com tráfego | Antecipa os leitores | A marca gravada em 39 pode desaparecer no salvamento seguinte por 1.4.8. A perda alcança também avulsas. Rejeitar |
| Transição coordenada apenas por aviso | Facilita suporte | Ausentes, integrações e dispositivos secundários retornam. Sessões históricas ainda leram e renovaram. Aviso não garante contenção |
| Versão intermediária de compatibilidade | Pode oferecer diagnóstico, exportação segura, conciliação e distribuição endurecida antes do formato novo | Primeiro salto ainda depende de confiança. Só considerar sem emissão antecipada de RET, sem fallback de escrita e com prova separada. Não é condição suficiente nem lançamento já decidido |
| Janela coordenada com fechamento técnico e reabertura seletiva | Isola mudanças e protege o retorno tardio | Preferida se comprovada a cobertura integral. Custo de indisponibilidade, manutenção de consultas e atendimento aos impedidos |

Mesmo com zero mesas provisionadas, o primeiro vetor RET persistido já cria dependência de leitores e escritores compatíveis. A guarda de 45 pode recusar um nome e preservar o par, sem corrigir cálculo local ou cobrir a perda por troca de identidade. **Não habilitar emissão compartilhada do formato novo enquanto restar entrada de escrita antiga.** Para avulsas, condicionar edição à separação e à recuperação de cópias. Uma ponte anterior, se escolhida, deve preservar documentos desconhecidos em leitura fiel.

## Como fechar antes da posição 40

O 39 histórico não implementa o novo controle. Não depender de função criada depois da exposição. Preferir isolamento administrativo externo verificável durante toda a alteração, alcançando os endpoints reais de API, Storage, conexões diretas, pools, automações, credenciais privilegiadas e tráfego interno, inclusive caminhos que contornem eventual proxy da aplicação. Exigir lista positiva de operadores e rotas auxiliares segregadas, drenagem e prova negativa a partir de sessões anteriores. Não presumir que o provedor oferece esse isolamento.

Se inviável, voltar à deliberação sobre uma camada prévia de contenção no banco e nos serviços, com implantação inicial sob fechamento verificável. Tratar como nova linha de base, medir impacto sobre guardas, ordem, definições e histórico. Repetir qualificação operacional desde essa linha antes de escolher a sequência. Não inserir mudanças clandestinas em A–RET nem chamar um prefixo modificado de 39 homologado. Sem cobertura prévia comprovada, parar.

## Marcos de uma eventual execução

| Marco futuro | Pré-condição e efeito | Parada e retorno |
|---|---|---|
| 0 • Preparar | Implementação revisada, reensaio completo, inventário de escritores e formatos, canal e assistência provados, recuperação ensaiada, metas e autorizações separadas | Sem orçamento de tempo para validar e recuperar, não iniciar. Manter referência anterior |
| 1 • Drenar | Avisos com antecedência, preservar avulsas e rascunhos, cessar novas intenções, concluir visitas e compromissos legítimos, consultar recibos e resolver incertezas sob autoridade | Se o fechamento impedir conciliar uma intenção viva, adiar. Não declarar ausência por silêncio |
| 2 • Isolar o 39 | Restringir ingresso antes de drenar transações restantes. Conferir conexões, jobs, upload e sessões antigas, inclusive renovação. Validar último estado, catálogo, diário, captura consistente e recuperação aprovada | Mutação residual ou exceção sem dono impede progresso. Retomar base antiga só se demonstrada íntegra, sem novo formato exposto e por decisão expressa |
| 3 • Percorrer cada posição | Sob isolamento, somente unidades operacionais do [mapa 14](14-mapa-migracoes.tsv), CLI e condições requalificadas. Conferir 40 A, 41 A2, 42 B, 43 B2, 44 C e 45 RET, uma confirmação por vez. Zero adesão | Interromper por discordância, guarda, timeout, exposição, perda de conexão ou limite da janela. Ler independentemente antes de decidir. Sem repetir unidade ou editar histórico |
| 4 • Instalar fronteira permanente ainda fechada | Após 45 íntegro, somente novos complementos previamente autorizados e requalificados. Conferir ACL, rotas, funções internas e cache. Provar negativa de antigos, externos, sessões anteriores e versões falsas. Provar conciliação segregada | Se faltar cobertura, manter isolamento mesmo no 45 completo. Correção progressiva ou restauração autorizada e demonstrada |
| 5 • Disponibilizar cliente por canal autorizado | Pacote único previamente homologado, sem habilitar escrita. Verificar formato, assinatura, primeiro e segundo saltos, perfil, pendências e exportação. Permitir consulta e suporte. Sem depender de menu que exige visita escritora | Suspender oferta por divergência, bloquear perfil afetado, preservar versões e dados. Um cliente já entregue exige compatibilidade futura |
| 6 • Deliberar sobre retomada | Testes positivos e negativos pareados em recursos autorizados, totais, Auth, Storage, sinais e reentrada confirmados. Nova época e sessão de escrita válida apenas nas rotas mediadas. Antigas seguem fechadas indefinidamente | Sem permissão explícita continuar contido. Após abertura, ao primeiro dano fechar de novo, preservar posteriores e reconciliar. Não restaurar por cima de confirmações |
| 7 • Separar ativação | A retomada não provisiona mesa. Qualquer piloto, expansão ou desprovisionamento requer decisão própria | Pausa mantém proteção. Nenhuma mesa selecionada |

Manter somente consultas comprovadamente puras enquanto o catálogo as suportar. Durante DDL incompatível ou isolamento total, informar indisponibilidade temporária, conservar referências e assegurar rota de retorno antes de prosseguir. Provar consulta do autor e terminal restrito em fase de conciliação, inclusive antes e depois da janela. Se houver terminal após captura, registrá-lo na trilha posterior e renovar o ponto de consistência. A exigência de consulta contínua durante uma fase que a torne impossível impede a janela até solução.

## Atendimento segmentado proposto

| Situação | Serviço possível e orientação ao usuário | Condição para voltar a escrever |
|---|---|---|
| NSIS por usuário, sem privilégio administrativo | “Conclua os salvamentos e confira o instalador da sua conta.” Usar canal NSIS validado no mesmo usuário e escopo, sem exigir elevação. Verificar espaço, perfil e abertura | Pacote e barreira comprovados, autenticação nova e releitura |
| MSI por máquina ou privilégio insuficiente | “Seu computador precisa de instalação administrada. Seus dados devem ser preservados.” Encaminhar a operador autorizado. Verificar todas as sessões e perfis locais afetados. Sem NSIS sobreposto | Ensaio MSI em VM e atendimento real autorizado por máquina, com prova de repouso de todos os perfis ou adiamento |
| Formato incerto, portátil, marca ausente ou registro conflitante | “Não foi possível identificar a instalação. A atualização automática está suspensa.” Suporte identifica produto e caminho sem recolher dados privados | Identificação positiva e procedimento homologado específico |
| Retorno após longa ausência | Revalidar autoridade, confiança, piso, formato e cadeia de saltos, inventariar rascunhos, ignorar regime em cache. Sem replay de fila | Migrar cópias compatíveis, conciliar, reentrar e reler todas as revisões |
| Pendência ou conta trocada | “Há uma operação sem confirmação. Volte à conta que a enviou.” Oferecer comprovante mínimo quando revogado. Não expor outra conta | [Saída legítima da barreira](16-continuidade-ret01-plat03.md) e atualização verificada |
| Temporariamente impedido ou offline | “A escrita compartilhada está suspensa. Preserve a cópia original.” Permitir ajuda, verificação futura, consulta e exportação autorizadas quando disponíveis. Offline apenas cópia local segura | Sem prazo de liberação automática. Atendimento retomado no canal correto |

Uma versão antiga que não representa o segundo d12 ou que gera escrita ao abrir não é visualizador confiável. Propor leitor compatível separado, sem efeitos, com projeção fiel e autorização corrente. Se indisponível, restringir à preservação de cópias locais e suporte. Não entregar dados da mesa a conta revogada. Manter fila de atendimento por referência opaca, sem senha, ficha ou JWT. A retomada de usuários aptos não exige adoção simultânea se a barreira permanente e o atendimento aos demais estiverem comprovados.
