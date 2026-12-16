# 18 · Matriz operacional DB2

O resultado de cada controle é conservador. A aprovação de subcaso restringe-se à asserção escrita. REPROVADO inclui requisito que o código não atende. INCONCLUSIVO indica prova insuficiente do conjunto. NÃO EXECUTADO identifica ensaio ausente. Nenhum resultado altera os gates DEP-03 ou R01–R19.

## DB2.1 · Integridade e reconstrução da fundação — APROVADO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.1.1 | APROVADO | Bases, manifestos 12–17 e mapa 14 por blob, 519 linhas verificadas |
| DB2.1.2 | APROVADO | CLI 39, barreira antes de 40, seis aplicações com histórico e catálogo exatos |
| DB2.1.3 | APROVADO | DB1.1 a DB1.10 na qualificação inicial, incluindo encerramento e inventário |

## DB2.2 · Fichas e RET-01 — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.2.1 | APROVADO | Ficha nova sem adesão, leitura do titular e do mestre, externo sem linha |
| DB2.2.2 | APROVADO | Nome, omissão, nulo, remoção, campo não autorizado e CAS |
| DB2.2.3 | APROVADO | Medicina 0 a 10, segundo d12 após edição, selo mantido em 10→9 e slot inválido no leitor |
| DB2.2.4 | APROVADO | Nome e selo em pausa e COM-18 provisionado com 6B |
| DB2.2.5 | APROVADO | Modelo próprio removido, confirmação negativa, vínculo, desvínculo e recusa do modelo |
| DB2.2.6 | INCONCLUSIVO | Vetor completo de representações com e sem selo, preservação em todos os regimes e campos sincronizados |
| DB2.2.7 | NÃO EXECUTADO | Compatibilidade por todas as perícias e exclusão com dependências concorrentes |

## DB2.3 · Modelos, mesas e relações — REPROVADO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.3.1 | APROVADO | Criação, convite, ingresso e revogação com tentativa posterior recusada |
| DB2.3.2 | APROVADO | NPC, nota simples e cena por UUID, inclusão, edição, exclusão e recusa sem cargo |
| DB2.3.3 | APROVADO | Token incluído, movido pelo jogador, revisão anterior recusada e exclusão pelo mestre |
| DB2.3.4 | APROVADO | Adição de mapa, mensagem privada e nova sessão narrativa com replay |
| DB2.3.5 | REPROVADO | Ausência de equivalente completo para edição de modelo, coleções aninhadas, status de token e demais alterações de mesa |
| DB2.3.6 | NÃO EXECUTADO | Corrida de listas, homônimos e reingresso com visita antiga |

## DB2.4 · Auth, Storage e privacidade — REPROVADO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.4.1 | APROVADO | Cadastro sintético cria um perfil sem licença de domínio |
| DB2.4.2 | APROVADO | Renovação imediata e espaçada com identidade da sessão e rotação de credencial |
| DB2.4.3 | APROVADO | Mapa e retrato, envio sem reserva recusado, com reserva admitido, leitura de bytes, metadados e exclusão |
| DB2.4.4 | APROVADO | Mapa de terceiro e reserva sem autoridade recusados |
| DB2.4.5 | REPROVADO | Substituição no mesmo caminho impedida sem alternativa segura demonstrada |
| DB2.4.6 | NÃO EXECUTADO | Retomada de envio interrompido em DB2, coleta de órfão, alteração de identidade, sessão paralela do mesmo dono e revogação durante upload |

## DB2.5 · Inventário pessoal e coletivo — REPROVADO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.5.1 | APROVADO | Participante sem poder de liberar, mestre bloqueia e libera, contexto anterior recusado |
| DB2.5.2 | APROVADO | Depósito e retirada de b1, quantidade indevida recusada, conservação e replay |
| DB2.5.3 | APROVADO | Compra pessoal em mesa provisionada e sem COM-18 no caso de referência |
| DB2.5.4 | REPROVADO | Falta caminho integral de inventário tradicional sem controle e conclusão de entrega |
| DB2.5.5 | NÃO EXECUTADO | Corrida pela última unidade, fusão, saque, recompensa e consumo em todos os regimes |

## DB2.6 · Economia, reservas e períodos — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.6.1 | APROVADO | Dois contratos de compra, uma baixa de dez centavos por operação e recusa de terceiro |
| DB2.6.2 | APROVADO | Oferta, depósito recusado por reserva, autoaceite recusado e transferência de sete unidades |
| DB2.6.3 | NÃO EXECUTADO | Fabricação e ofícios com fração de período, crédito, semana, aprovação e exceções narrativas |
| DB2.6.4 | NÃO EXECUTADO | Recargas, linhagem em divisões concorrentes, revogação no aceite e períodos limítrofes |

## DB2.7 · Combate, 6B, COM-18 e COM-21 — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.7.1 | APROVADO | Presença legítima, presença com ficha alheia recusada e saída |
| DB2.7.2 | APROVADO | Rolagem aberta por Xerife com presença e recusa do participante |
| DB2.7.3 | APROVADO | Combate iniciado pelo mestre sem stash, ataque COM-18 do titular, leitura de dois candidatos e repetição sem novo efeito |
| DB2.7.4 | APROVADO | Reserva e compra COM-21 com COM-18 ativo como protocolo |
| DB2.7.5 | NÃO EXECUTADO | Par completo de 6B individual e instâncias, gastos e renovação, ações, reações, oportunidades, mira e consequências |
| DB2.7.6 | NÃO EXECUTADO | Intervenção, automação, combate durante troca de regime e efeitos combinados |

## DB2.8 · Conciliação, UUID e idempotência — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.8.1 | APROVADO | Edição repetida, termos divergentes PT409, mínimo de autor e desconhecido para terceiro |
| DB2.8.2 | APROVADO | Terminal coletivo confirmado duas vezes e recusado fora de fase, leitura histórica e pessoal sem segundo débito |
| DB2.8.3 | APROVADO | Rollback sem efeito, consulta desconhecida e confirmação da transação drenada |
| DB2.8.4 | INCONCLUSIVO | Consulta de revogado na nova fronteira, reentrada e compatibilidade entre todos os livros |
| DB2.8.5 | NÃO EXECUTADO | Terminais de painel, 6B, pessoal e equipamento, concorrência com chegada tardia em DB2 e perda de transporte em cada família |

## DB2.9 · Concorrência, CAS, fase e autoridade — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.9.1 | APROVADO | Duas mutações na mesma ficha, um sucesso e um conflito |
| DB2.9.2 | APROVADO | Drenagem 55P03, commit anterior, leitura mínima e época vencida |
| DB2.9.3 | APROVADO | Licença vencida, revogada, prévia e cadastro sem licença. Troca de sessão e ex-membro recusados |
| DB2.9.4 | APROVADO | Mudança de regime e retirada de autoridade entre contexto e escrita |
| DB2.9.5 | NÃO EXECUTADO | Corridas simultâneas com retirada de autoridade ou alteração de regime e reentrada após revogação |

## DB2.10 · Descoberta de regime — REPROVADO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.10.1 | APROVADO | Sessão, versão, fase, escopo, protocolo incompatível e documento adulterado |
| DB2.10.2 | APROVADO | Ausência positiva, pausa, controle bloqueado, 6B e COM-18 com e sem provisão |
| DB2.10.3 | REPROVADO | Não discrimina capacidades completas por contrato, COM-21 e base anterior positivamente identificada |
| DB2.10.4 | NÃO EXECUTADO | Resposta atrasada até expirar, serviço contraditório e dependência ausente com marcador ainda presente |

## DB2.11 · Privilégios e rotas antigas — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.11.1 | APROVADO | Confronto automático das 933 chaves e 75 novas, 80 assinaturas por cinco papéis e DML de tabela e coluna no recorte |
| DB2.11.2 | APROVADO | Rejeição de DML e RPC antigas por SQL e HTTP, declaração de versão falsa e leitura permitida |
| DB2.11.3 | INCONCLUSIVO | Prova de necessidade mínima por dependência, herança, serviços, ACL padrão e cadeia de gatilhos |
| DB2.11.4 | NÃO EXECUTADO | Execução dinâmica de cada sobrecarga antiga com termos válidos por papel, lote, cache e pool reaproveitado |
| DB2.11.5 | NÃO EXECUTADO | Pares individuais restantes da API nova, detalhados no quadro por assinatura |

## DB2.12 · Vazamento e sinais Realtime — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.12.1 | APROVADO | Nove relações preservadas, sem fichas, mais publicação técnica |
| DB2.12.2 | APROVADO | Controle positivo de sinal com dois campos e controle externo negativo |
| DB2.12.3 | APROVADO | RLS de ficha, evento e acesso ao mapa verificados no recorte |
| DB2.12.4 | NÃO EXECUTADO | Demais relações com revogação concorrente, cache e reconexão em DB2 |

## DB2.13 · Regressões da fundação e contratos — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.13.1 | APROVADO | Qualificação isolada DB1.1–10, dez roteiros históricos e PLAT-03 safety executados na reconstrução |
| DB2.13.2 | APROVADO | RET, COM-18, COM-21 e sinal COM-22A nos subcasos finais registrados |
| DB2.13.3 | INCONCLUSIVO | Equivalência funcional e PLAT-03 após revogação de todas as entradas, expondo somente a fachada nova |
| DB2.13.4 | NÃO EXECUTADO | Repetição de todas as perdas e reconciliadores históricos diretamente em DB2 |

## DB2.14 · Reprodução, recuperação e limpeza — INCONCLUSIVO

| Caso | Resultado | Verificação |
|---|---|---|
| DB2.14.1 | APROVADO | Montagem de componentes e descarte por identidade |
| DB2.14.2 | APROVADO | Replay dos scripts entregues e verificação independente das duas fronteiras no clone limpo |
| DB2.14.3 | APROVADO | Comparação Docker, portas, sessões, histórico, passagem, arquivos e limpeza |
| DB2.14.4 | INCONCLUSIVO | Reprodução do universo obrigatório incompleta, em razão das lacunas dos demais controles |

## Pares por entrada

Cada identificador Axx remete à assinatura exata na chave delta18.coverage e no inventário. O par aprovado mede a chamada positiva e pelo menos uma recusa. Um par estrutural não demonstra recusa por falta de autoridade. Os argumentos de cada pedido estão em check18.cjs ou extra.txt.

| ID | Entrada db2api | Par do recorte | Positivo e negativo |
|---|---|---|---|
| A01 | cmd_abandonar_recarga | NÃO EXECUTADO | Só instalado e catalogado |
| A02 | cmd_adquirir_arma_catalogo | APROVADO | Compra do titular × comprador alheio |
| A03 | cmd_ajustar_fadiga_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A04 | cmd_alterar_automacao | NÃO EXECUTADO | Só instalado e catalogado |
| A05 | cmd_aplicar_dano_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A06 | cmd_aprovar_reacao_ataque | NÃO EXECUTADO | Só instalado e catalogado |
| A07 | cmd_confirmar_consequencia_ataque | NÃO EXECUTADO | Só instalado e catalogado |
| A08 | cmd_consumir_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A09 | cmd_consumir_6b_xerife | NÃO EXECUTADO | Só instalado e catalogado |
| A10 | cmd_curar_dano_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A11 | cmd_definir_visibilidade_token | NÃO EXECUTADO | Só instalado e catalogado |
| A12 | cmd_entrar_na_mesa_por_codigo | APROVADO | Código da mesa × convite inválido |
| A13 | cmd_entregar_reliquia_ficha | NÃO EXECUTADO | Só instalado e catalogado |
| A14 | cmd_enviar_item_para_jogador | NÃO EXECUTADO | Só instalado e catalogado |
| A15 | cmd_gerenciar_acao_combate | NÃO EXECUTADO | Só instalado e catalogado |
| A16 | cmd_gerenciar_acoplamento_luneta_ficha | NÃO EXECUTADO | Só instalado e catalogado |
| A17 | cmd_gerenciar_combate_cliente | APROVADO | Início pelo mestre × participante |
| A18 | cmd_gerenciar_mapas | APROVADO | Adição pelo mestre × jogador |
| A19 | cmd_gerenciar_mira_combate | NÃO EXECUTADO | Só instalado e catalogado |
| A20 | cmd_gerenciar_reacao_combate | NÃO EXECUTADO | Só instalado e catalogado |
| A21 | cmd_inicializar_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A22 | cmd_iniciar_nova_sessao_mesa | APROVADO | Sessão do mestre × jogador |
| A23 | cmd_interromper_mira_xerife | NÃO EXECUTADO | Só instalado e catalogado |
| A24 | cmd_intervir_ataque | NÃO EXECUTADO | Só instalado e catalogado |
| A25 | cmd_operar_6b_individual | NÃO EXECUTADO | Só instalado e catalogado |
| A26 | cmd_operar_equipamento | APROVADO | Oferta e aceite × autoaceite |
| A27 | cmd_operar_habilidade_criatura | NÃO EXECUTADO | Só instalado e catalogado |
| A28 | cmd_operar_oficio_mesa | NÃO EXECUTADO | Só instalado e catalogado |
| A29 | cmd_operar_recarga_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A30 | cmd_operar_reliquia | NÃO EXECUTADO | Só instalado e catalogado |
| A31 | cmd_plat02_acesso | APROVADO | Controle pelo mestre × participante |
| A32 | cmd_plat02_movimentar | APROVADO | Depósito e retirada × excesso e item reservado |
| A33 | cmd_plat02_pessoal | APROVADO | Compra × tentativa de terminal na via de efeito |
| A34 | cmd_presenca_6b_xerife | APROVADO | Presença própria × ficha alheia |
| A35 | cmd_recarregar_arma_ficha | NÃO EXECUTADO | Só instalado e catalogado |
| A36 | cmd_remover_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A37 | cmd_renovar_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A38 | cmd_renovar_6b_xerife | NÃO EXECUTADO | Só instalado e catalogado |
| A39 | cmd_resolver_ataque | APROVADO | Titular × outro participante |
| A40 | cmd_rolar_6b_instancia | NÃO EXECUTADO | Só instalado e catalogado |
| A41 | cmd_rolar_6b_xerife | APROVADO | Mestre × jogador |
| A42 | comprovante | APROVADO | Autor × terceiro sem projeção e UUID ausente |
| A43 | consultar | APROVADO | Coletivo e pessoal × membro removido |
| A44 | criar_ficha | APROVADO | Jogador e modelo × tipo desconhecido |
| A45 | criar_mesa | APROVADO | Sessão licenciada × cadastro sem licença |
| A46 | editar_ficha | APROVADO | Titular com campo permitido × foto livre e revisão vencida |
| A47 | entidade | APROVADO | Mestre × jogador, em três grupos |
| A48 | excluir_ficha | APROVADO | Modelo próprio × ausência de confirmação |
| A49 | fotografia | APROVADO | Escopo próprio × ficha alheia e protocolo inválido |
| A50 | objeto | APROVADO | Titular e mestre × reserva de mapa por jogador |
| A51 | progressao | APROVADO | Medicina × chave desconhecida |
| A52 | prova_historica | APROVADO | Livro de equipamento × livro inválido |
| A53 | registrar_evento | APROVADO | Mensagem reservada × visibilidade inválida e autor removido |
| A54 | retirar_membro | APROVADO | Mestre × participante alheio |
| A55 | terminal | APROVADO | Coletivo confirmado × falta de confirmação e fase incorreta |
| A56 | token | APROVADO | Mestre e movimento do dono × criação pelo jogador e CAS vencido |
| A57 | vinculo | APROVADO | Jogador próprio × modelo |

## Evidência por ensaio

Os hashes das negativas cobrem as tabelas dos schemas public, com13_integridade, xerife_6b, com14, db2 e storage conforme snap. Não incluem credenciais, sequência, sistema de arquivos ou estado de terceiros. O ensaio de drenagem usa verificação posterior própria.

| Registro | Asserção | Retorno observado |
|---|---|---|
| checks18[0] | fechado | HTTP 500 / 55000 |
| checks18[1] | versao | HTTP 400 / 22023 |
| checks18[2] | terminal sem confirmação | HTTP 400 / 22023 |
| checks18[3] | livro indevido | HTTP 400 / 22023 |
| checks18[4] | consulta de removido | HTTP 403 / 42501 |
| checks18[5] | terminal confirmado | true |
| checks18[6] | sessão anterior | 42501 |
| checks18[7] | ex-membro | HTTP 403 / 42501 |
| checks18[8] | recurso alheio | HTTP 403 / 42501 |
| checks18[9] | foto truncada | HTTP 403 / 42501 |
| checks18[10] | troca | HTTP 403 / 42501 |
| checks18[11] | terminal mediado | HTTP 500 / 55000 |
| checks18[12] | cadastro sem licença | HTTP 403 / 42501 |
| checks18[13] | cadastro e perfil | true |
| checks18[14] | mesa sem nome | HTTP 400 / 22023 |
| checks18[15] | convite errado | HTTP 400 / 22023 |
| checks18[16] | mesa e ingresso | "participante" |
| checks18[17] | tipo não reconhecido | HTTP 400 / 22023 |
| checks18[18] | foto livre | HTTP 400 / 22023 |
| checks18[19] | divergência | HTTP 409 / PT409 |
| checks18[20] | CAS obsoleto | HTTP 409 / PT409 |
| checks18[21] | comprovante vazio | HTTP 400 / 22023 |
| checks18[22] | campos, CAS e replay | true |
| checks18[23] | perícia desconhecida | HTTP 400 / 22023 |
| checks18[24] | slot inválido | PT409 |
| checks18[25] | RET 0–10 e 10–9 | [null,[4],[6],[8],[10],[12],[4,12],[6,12],[8,12],[10,12],[12,12]] |
| checks18[26] | DML HTTP | HTTP 403 / 42501 |
| checks18[27] | RPC HTTP | HTTP 403 / 42501 |
| checks18[28] | RPC SQL | 42501 |
| checks18[29] | DML SQL | 42501 |
| checks18[30] | expirada | HTTP 403 / 42501 |
| checks18[31] | revogada | HTTP 403 / 42501 |
| checks18[32] | participante sem controle | HTTP 403 / 42501 |
| checks18[33] | mudança de regime | HTTP 409 / PT409 |
| checks18[34] | quantidade divergente | HTTP 409 / PT409 |
| checks18[35] | custódia e repetição | {"n":31,"efeitos":1,"identidade":true} |
| checks18[36] | pessoal ação mista | HTTP 400 / 22023 |
| checks18[37] | saldo exato | true |
| checks18[38] | modelo sem vínculo | HTTP 403 / 42501 |
| checks18[39] | exclusão ambígua | HTTP 400 / 22023 |
| checks18[40] | modelo, desvínculo e vínculo | true |
| checks18[41] | dois autores concorrentes da mesma conta | "PT409" |
| checks18[42] | visibilidade inválida | HTTP 400 / 22023 |
| checks18[43] | evento e privacidade | true |
| checks18[44] | nota sem cargo | HTTP 403 / 42501 |
| checks18[45] | nota CRUD por UUID | true |
| checks18[46] | npc sem cargo | HTTP 403 / 42501 |
| checks18[47] | npc CRUD por UUID | true |
| checks18[48] | cena sem cargo | HTTP 403 / 42501 |
| checks18[49] | cena CRUD por UUID | true |
| checks18[50] | token sem cargo | HTTP 403 / 42501 |
| checks18[51] | token CAS | HTTP 409 / PT409 |
| checks18[52] | token | true |
| checks18[53] | mapa participante | HTTP 403 / 42501 |
| checks18[54] | mapa | true |
| checks18[55] | sessão narrativa de jogador | HTTP 403 / 42501 |
| checks18[56] | sessão narrativa | true |
| checks18[57] | remoção alheia | HTTP 403 / 42501 |
| checks18[58] | revogação de participação | HTTP 403 / 42501 |
| checks18[59] | revogação de participação | true |
| checks18[60] | mapa sem titularidade | HTTP 403 / 42501 |
| checks18[61] | upload gm | 200 |
| checks18[62] | excluir gm | true |
| checks18[63] | upload p | 200 |
| checks18[64] | excluir p | true |
| checks18[65] | drenagem | HTTP 500 / 55P03 |
| checks18[66] | época antiga | HTTP 500 / 55000 |
| checks18[67] | corte confirmado | {"unico":true,"ep":"14","fase":"fechado","desde":"2026-12-16T21:38:02.916Z"} |
| extra18[0] | preparação de 3 mesas sob manutenção | true |
| extra18[1] | RET, pausa e COM-18 | true |
| extra18[2] | presença alheia | HTTP 403 / 42501 |
| extra18[3] | presença entrada e saída | true |
| extra18[4] | Realtime, autoria e externo | {"pos":{"joined":true,"extension":true,"events":[[true,11,["mesa_id","revisao"]]],"started":true},"neg":{"joined":true,"extension":true,"events":[],"started":true}} |
| extra18[5] | compra de terceiro | HTTP 403 / 42501 |
| extra18[6] | compra COM21 | true |
| extra18[7] | reserva | HTTP 409 / PT409 |
| extra18[8] | aceite do remetente | HTTP 403 / 42501 |
| extra18[9] | oferta, reserva e aceite | 7 |
| extra18[10] | rolagem de jogador | HTTP 403 / 42501 |
| extra18[11] | 6B aberto | ["operacao","resultado"] |
| extra18[12] | combate de participante | HTTP 403 / 42501 |
| extra18[13] | COM18 alheio | HTTP 403 / 42501 |
| extra18[14] | resolução COM18 sem reexecução | {"candidatos":2} |
