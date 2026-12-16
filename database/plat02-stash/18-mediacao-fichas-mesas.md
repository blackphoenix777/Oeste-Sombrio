# 18 · Fichas, mesas, Auth e Storage

## Limite da evidência

O candidato usa 03-contexto, 04-fichas, 04-mesas e 06-objetos. Os testes check18 e extra só exercitam a API após a instalação de 07-privilegios. A preparação com supabase_admin cria dados sintéticos ou injeta expiração e revogação. Os pedidos de aplicação usam sessões GoTrue, perfis PostgREST e Storage locais. A leitura direta de verificação é independente da resposta da API.

| Intenção | Vínculo e revisão | Limite |
|---|---|---|
| criar_ficha | UUID novo, sujeito autenticado e escopo pessoal ou mesa vigente | Inicializa estrutura mínima de jogador, NPC ou monstro. Modelo apenas fora da mesa |
| editar_ficha | Apenas titular, ficha e mesa da fotografia, verificação da linha completa sob trava | nome, historia, descricao, anotacoes, aparencia e nota. Nome não vazio. Nulo em texto opcional é conservado. Remoção em lista separada, disjunta das alterações |
| progressao | Mesmo vínculo, perícia enumerada e nível inteiro | Recalcula somente as faces do vetor pedido. Reaplica ret01_validar antes e depois |
| vinculo | Titular, jogador e destino vigente quando informado | Transição entre pessoal e mesa. Sincroniza a coluna e o identificador no documento |
| excluir_ficha | Titular, fotografia atual e confirmação explícita | Exercitado com modelo próprio. Cascatas e arquivo vinculado exigem provas adicionais |
| criar_mesa, entrar_na_mesa_por_codigo | Ator pessoal, UUID, código e contrato histórico | Inserção de mestre e ingresso de jogador. Não há perfil de edição irrestrita de mesa |
| retirar_membro | Próprio membro ou Xerife, confirmação, nunca o cargo mestre | Revogação de participante ensaiada. Reingresso e ficha já vinculada carecem de prova |
| entidade | Autoridade de mestre, UUID na coleção e versão da mesa. Notas e cena têm também versão própria | Inclusão, edição e exclusão de um NPC, nota de arquivo ou instância de cena. Cena por salvar_cena_6b. Impede exclusão de cena referenciada por token |
| token | UUID, mapa, espécie, referência e timestamp textual | Inclusão e exclusão pelo mestre no ensaio. Movimento do jogador com vínculo. Versão anterior recusada |
| gerenciar_mapas | Contrato histórico do mestre e dados limitados a nome e grid_cols | Adição ensaiada. Não cobre o ciclo inteiro de imagem e configuração |
| registrar_evento, iniciar_nova_sessao_mesa | Participante com visibilidade enumerada ou mestre conforme ação | Mensagem reservada e início de sessão com repetição do mesmo UUID. Não mede a distribuição dos sorteios |
| cadastro | GoTrue e gatilho histórico de perfil | A consulta de controle ao banco encontra um perfil novo e a conta não ganha licença. Alteração de perfil e de identidade não homologadas |

### RET-01

O caso sem provisão inicia sem selo. A sequência observada usa a ordem crescente devolvida pelo SQL histórico. O zero devolve nulo na projeção de faces. De 1 a 5 há uma face de 4 a 12. De 6 a 9 há uma face de 4 a 10 mais d12. Em 10 há dois d12. O ensaio calcula também o nível a partir dos booleanos persistidos. Uma edição de nome que omite a segunda ocorrência conserva o slot. No retorno a 9 o selo persiste. Em pausa e COM-18 com 6B, o ensaio compara ainda o selo antes e depois do nome. A leitura não chama o escritor de progressão.

Um slot duplicado sem o primeiro d12 é recusado pelo leitor histórico de faces. O teste dessa inconsistência é interno. Não comprova todas as combinações inválidas via HTTP. Não há teste completo de documentos importados, promoção 9→10 após retorno nem de toda a matriz por perícia e regime. Não se autoriza inferir progressão legítima em contextos narrativos ainda sem prova.

### Objetos

A reserva dura no máximo 45 segundos e respeita o prazo da fotografia. Inclui operação, ator, SID, época, caminho, recurso, ação e, na exclusão, id e versão atuais. Retrato usa titular e ficha. Mapa usa mestre, UUID e slot da mesa. O gatilho de linha revalida a licença e o alvo, inclusive quando o serviço realiza a inserção interna como service_role sem SID. Nesse ramo a sessão de conexão deve pertencer ao Storage, o caminho tem reserva única e o proprietário gravado deve coincidir com o autor da reserva. A distinção entre duas sessões do mesmo autor no serviço intermediário permanece sem demonstração.

O recibo começa pendente. A escrita de storage.objects marca apenas metadados. A evidência física vem de leitura dos bytes pelo serviço e da contagem final no volume. Os dois buckets passaram por tentativa sem reserva, envio, leitura, exclusão e conferência de metadados. Houve recusa de leitura externa do mapa. Isso não estabelece privacidade de todo objeto em todo bucket.

Não há troca atômica de arquivo e documento. O candidato recusa UPDATE de objeto e envio sobre chave existente. Uma reserva expirada deixa de ser utilizável e pode ser encerrada na próxima reserva. A estratégia não resolve troca sem perda, órfão após falha entre gravação física e commit, reuso de slot, remoção de ficha com retrato ou cancelamento por retirada concorrente de autoridade. A interrupção observada no corte pré-40 pertence à fundação. Preservar o bloqueio de avanço até existir compensação demonstrada, sem exclusão preventiva do arquivo válido.
