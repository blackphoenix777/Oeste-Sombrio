# DEP-03A.8 • Matriz de rehomologação

**Tudo abaixo é planejado e NÃO EXECUTADO na DEP-03A.** Colunas históricas reproduzem o alcance das [duas matrizes de DEP-03](15-matriz-operacional.md) e dos [gates DEP-01](13-gates.md). Cada subcaso exige resultado próprio. Uma dimensão inaplicável precisa de justificativa e teste negativo equivalente. Não substituir pacote autêntico por reconstrução, prova de servidor por UI, reabertura automática por assistida ou caso ausente por aprovação.

## Correspondência nos dois sentidos

| DEP-03 | Histórico 15 | Gates 13 atendidos por partes | Reensaio futuro | Evidência indispensável |
|---|---|---|---|---|
| D03.1 | Aprovado no laboratório | D03.1 | R01 | Duas preparações independentes e diferenças explicadas |
| D03.2 | Inconclusivo | D03.2 | R02, R03 | NSIS e MSI reais, perfil e escopo |
| D03.3 | Inconclusivo | D03.3 | R04, R05 | Três origens, pacotes exatos separados, primeiro salto |
| D03.4 | Inconclusivo | D03.2, D03.4, D03.7 | R05–R07, R14 | Persistência integral, perfis e novo salto |
| D03.5 | Reprovado | D03.7, D03.8 | R07–R13, R19 | Matriz de versões, descoberta, contenção e retorno tardio |
| D03.6 | Inconclusivo | D03.4, D03.6 | R14–R16 | Partida, cancelamento, corte em substituição, processo e janela |
| D03.7 | Reprovado | D03.5 | R03, R04, R17–R18 | Destino, assinatura, versão, formato e chaves |
| D03.8 | Inconclusivo | D03.4, D03.6, D03.8 | R12–R16, R19 | UUID, revogação, logout, barreira e recuperação |

| Gate original DEP-01 | Casos DEP-03 relacionados | Histórico do gate na DEP-03 | Condição adicional de fechamento |
|---|---|---|---|
| D03.1 | 1 | Aprovado no recorte | Repetir nos novos bytes com isolamento reversível |
| D03.2 | 2 e 4 | Aprovado para NSIS por usuário | Configuração, preferência de sessão e rascunhos reais no perfil correto |
| D03.3 | 3 | Inconclusivo | Origem 1.4.10 autêntica, progresso e abertura automática comprovados |
| D03.4 | 4, 6 e 8 | Inconclusivo | Segundo salto com concorrência, visita, revogação e barreira até entrega nativa |
| D03.5 | 7 | Inconclusivo | Negativos em ambos os tipos instalados e em desconhecidos, inclusive sem tamanho HTTP |
| D03.6 | 6 e 8 | Inconclusivo | Falha real de partida, cancelamento no instalador e recuperação identificável |
| D03.7 | 4 e 5 | Inconclusivo | Prefixos fechados, regimes, notas, conflitos e todos os formatos em cópia |
| D03.8 | 5 e 8 | Reprovado | Impedir legado e externo com acesso anterior, preservando assistência e conciliação |

## Eixos obrigatórios

- **Clientes** · cada um de 1.4.8, 1.4.9, 1.4.10, candidato congelado, futuro candidato corrigido e ponte se aprovada. Identificar tag, reconstrução, pacote distribuído autêntico e segundo destino superior separadamente. Para contrato de rede repetir por cliente web e instalado, controlar também por REST independente. Versões sintéticas 91.3.x só identificam o ensaio anterior.
- **Serviço** · 39 e 45 históricos como controles isolados, 39 sob contenção, cada prefixo 40, 41, 42, 43 e 44, 45 contido, cada novo complemento fechado, fase exclusiva de conciliação, abertura mediada e novo fechamento. Cruzar cada cliente com cada estado. Nos prefixos, apenas sondas negativas e observação de isolamento, sem liberar tráfego. Se a proteção inicial mudar a base, acrescentar essa série e repetir D02.1–8.
- **Mesa e documento** · tradicional sem 6B, 6B individual, COM-18 com 6B e seus estados aplicáveis. Para cada combinação admitida, sem provisão, provisionada bloqueada, liberada e pausada, com e sem combate. Onde o recurso não existe, provar ausência sem habilitá-lo. Incluir avulsa local, ficha sem mesa, vinculada, modelo, NPC, cena e cópia. RET-01 em cada regime, mesmo sem stash.
- **Identidade** · titular, Xerife com e sem ficha, jogador distinto, externo autenticado, outra mesa, ex-membro, ex-Xerife, anon e conta anônima autenticada. Duas visitas simultâneas, dois perfis e dispositivo que retorna. Sessão nova, emitida em 39, renovada após corte, expirada e revogada. Cobrir serviço e operador em ensaio segregado.
- **Oráculo** · registrar leitura independente anterior e posterior, IDs reais comparados por referências opacas, versão literal, efeito, recibo, contagem de chamadas e commits, campos ausentes e soma. Em controles históricos reproduzir a limitação com massa descartável. No alvo corrigido exigir recusa segura ou efeito autorizado exato. Recusa sem rascunho ou ausência de nome sem prova do ID é insuficiente.

## Procedimentos e critérios futuros

| ID | Procedimento | Aceite e evidência |
|---|---|---|
| R01 | Fixar revisão, ferramentas, dependências, versões, recursos, identidade, registro, HTTPS e chaves exclusivas. Extrair PE, NSIS e MSI de duas preparações | Inventário de hashes de entrada e saída, marcas, timestamps, assinatura e GUID. Nenhuma diferença inexplicada ou alegação indevida de reprodutibilidade |
| R02 | Instalar NSIS por usuário padrão, iniciar offline, autenticar, salvar vinculada e avulsa, manter preferências, notas e rascunhos, fechar, reabrir e reinstalar | Uma instalação, mesmo usuário, caminho e perfil, sem elevação desnecessária, dados conferidos antes e depois |
| R03 | VM Windows descartável com snapshot, MSI ALLUSERS=1 por administrador e uso por dois usuários comuns. Testar atualização negada sem privilégio, perfis com operação, NSIS cruzado, MSI cruzado, UNK real, portátil e marca conflitante | Isolamento por perfil, manutenção assistida comprovada, nenhum NSIS para MSI ou desconhecido nem MSI para NSIS. Restaurar a VM. Registrar exclusão de cada canal sem suporte |
| R04 | Por origem reconstruída e depois autêntica, iniciar fluxo suportado e testar ingresso assistido quando faltar política no iniciador. Manter isolamento sem redirecionar canal real ou enfraquecer TLS | Versão, progresso disponível, confiança, processo, escopo, hash e primeira janela utilizável. Se a prova exata for incompatível com isolamento, manter inconclusiva |
| R05 | Segundo salto do candidato para alvo superior, todos os documentos semeados antes de cada salto, nova consulta e retorno de sessão | Programa único abre automaticamente, sem oferta repetida. Conferir configurações, IDs, cópia de arquivo, lista, selo, UUIDs resolvidos e recibos. Nada perdido ao salvar de novo |
| R06 | 21 perícias, níveis 0–10, d12 simples, escalar, esparso, textual, conflito, 8 → 9 → 10 → 9 → 10, selo errado, reuso, duas sessões, nota e nome | Multiplicidade e cálculo em cada consumidor, selo preservado na redução e novo na reentrada, CAS impede segunda alteração, semana debitada uma vez, nenhum default lateral |
| R07 | Plano, envelope, cópia física, importação, exportação, modelos, NPC, lista, cena, IDs ausentes/duplicados, reordenação, exclusão e recriação. Interromper arquivo e índice. Retorno ao legado apenas em cópia descartável isolada | Preservar bytes da origem, comparar semântica da cópia, distinguir intencional de omitido, última íntegra recuperável. Nada sincronizado por nome ou em modo de leitura |
| R08 | Repetir visitas da matriz 15, incluindo 1.4.9, e sequência COM-18 → protegida → individual → pausa da 1.4.10. Capturar cada saída local, request, alvo, resultado e releitura | Concordância conta/mesa/ficha/visita em todos os passos. Separar false anterior à rede, conflito, zero linhas e negativa HTTP. Investigar também refresh da candidata sem reproduzir token consumido |
| R09 | Por rota do [inventário](16-contencao-escritores.md), tentar DML REST integral, parcial, lote, upsert, exclusão, RPC antiga, overload, auxiliar e versão forjada em header, corpo, User-Agent ou metadados. Repetir por sessão prévia e serviço autorizado | Nenhuma mudança indevida mesmo com versão correta declarada. Controle positivo mediado produz só efeito autorizado. Repetição de protocolo válido por terceiro não deve ampliar autoridade |
| R10 | Uma e duas PGRST202, cache antigo com resposta positiva, 401, 403, 404, 5xx, timeout, offline, salto de época, perda de sinal, contradição e callback tardio em perfis limpo e conhecido | Zero fallback livre, desconhecido ou acesso negado, consulta auxiliar independente e retomada só por prova positiva. Alternar provisão entre leitura e comando deve invalidar CAS |
| R11 | Corrida entre dois escritores e fechamento, transação longa, pool com snapshot antigo, restauração de rascunho, mapa, token, entrega, cadastro, Storage e upload iniciado antes. Verificar ACLs, herança e Realtime pareado | Drenagem medida, zero efeito antigo depois do corte, objeto privado sem vínculo indevido, nove relações, nenhuma ficha publicada, sinal mínimo, titular permitido e externo negativo |
| R12 | Disputar última unidade, oferta/aceite, reserva, acesso, combate, recarga, profissão, crédito, ofício e gasto, inclusive troca de Xerife, pausa e replay divergente | Origem, derivados, quantidade pessoal mais coletiva ajustada por fatos legítimos, revisão, débito e período únicos. Preservar limites COM-18 e 6B e separar rolagem local |
| R13 | Perder resposta depois do commit e antes do envio. Reiniciar, revogar, trocar conta, consultar, arquivar, disputar terminal com chegada tardia e simular parecer pendente | Mesmo UUID, tentativas contadas, um efeito no primeiro caso e zero no ausente. Outra conta nada resolve. Revogado recebe só prova mínima. Terminal autorizado impede efeito posterior |
| R14 | Tentar atualização com marcador vivo, em visita, durante save, logout e entre verificações. Variar cada predicado e falha de recibo, duas janelas e tentativa IPC alternativa no ensaio controlado | Nenhum handoff enquanto incerto. Correlacionar recusa com motivo, limpar apenas pela solução legítima e demonstrar salto posterior. Carregar fixture excepcional na versão nova sem passar por instalação forçada |
| R15 | Recusar oferta, falhar ShellExecute antes da saída, cancelar no instalador, tentar nova instância entre processos, interromper reabertura | Distinguir fases. Se vivo, restaurar navegação, salvar e consultar novamente. Após saída exigir expectativa, exclusão, diagnóstico, hash e recuperação assistida sem confundir com abertura automática |
| R16 | VM descartável por formato. Interromper antes, **durante substituição comprovada de arquivos** e depois dela, inclusive primeira abertura, espaço insuficiente e arquivo ocupado | Evidência temporal de arquivos já trocados e restantes, detectar estado misto, não executá-lo. Reparar adiante, preservar perfil, diário e instalação única. Corte só na partida não satisfaz |
| R17 | Manifesto e pacote em origem alternativa válida, porta distinta, 301/302/303/307/308, mesma origem, múltiplos saltos, HTTPS inválido e mudança de esquema. Alterar proxy e seletor solicitado | Bloquear antes de contatar destino vedado, conferir logs dos dois servidores sintéticos e zero instalação. Positivo de mesma origem sem salto obrigatório |
| R18 | Metadados duplicados, expirados, versão igual/menor, replay, versão assinada ausente ou diferente, pacote antigo reanunciado, chave errada, revogada e rotacionada, arquivo alterado, ausente, truncado, excessivo e sem Content-Length | Só aceitar alvo único aprovado com digest, tamanho real, versão e assinaturas correspondentes. Windows e SmartScreen avaliados em separado, nenhum parcial utilizável |
| R19 | Dispositivo ausente por longo período, integração externa, usuário sem administrador, editor incompatível, impedido de atualizar e perfil revogado | Demonstrar consulta ou restrição segura, exportação fiel autorizada, conciliação e suporte por canal, sem liberação por prazo ou acesso residual |

## Dependências ainda indisponíveis nesta etapa

Todos os casos requerem autorização de execução e massa sintética. R01–R05 e R14–R18 exigem artefatos próprios, ambiente Windows isolado, ferramentas e observação de processos. R03 e R16 exigem VM descartável com privilégios controlados e pontos de interrupção mensuráveis. R04 depende da obtenção autorizada de pacotes históricos autênticos com proveniência e isolamento de rede demonstráveis. R17–R18 exigem duas origens TLS de teste e cadeia sintética. Política Windows final e confiança de distribuição real exigem outra decisão. R06–R14 e R19 precisam de versões corrigidas, backend descartável com APIs reais de laboratório, cache controlável, contas e barreira de ingresso. Não assumir acesso à infraestrutura hospedada.

Capturar por célula revisão, hashes, ambiente, data UTC e fuso, pré-condições, falha injetada, observado, evidência sanitizada, limpeza e parecer. Nenhuma senha, JWT, chave ou ficha identificável. Interromper por perda, duplicação, exposição, instalação indevida ou falta de isolamento. Falha, inconclusão ou ausência obrigatória impede passagem. Para reconsiderar DEP-03 exigir fechamento de ambas as grades e decisão do proprietário sobre canais excluídos e critério de pendência. D04.1–4, D05.1–4 e D06.1–4 continuam independentes e sem execução aqui.
