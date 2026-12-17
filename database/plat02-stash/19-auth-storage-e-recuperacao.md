# Identidade e arquivos · R1

## Diagnóstico e limites

As contas são sintéticas e os serviços rodam na rede interna. A porta de entrada do par de rede fica no loopback. GoTrue continua responsável pelo cadastro, autenticação, renovação e logout. O perfil é derivado do cadastro. O cliente autenticado não recebe INSERT em usuarios. r1_perfil altera apenas o nome de exibição do próprio UUID e conserva usuário, e-mail e demais colunas. Não houve mudança da política de cadastro. A sincronização de identificadores e as variantes de cadastro não estão integralmente cobertas.

No cenário dominio, o token renovado da sessão anterior preservou o identificador original e não obteve licença nem escrita. A renovação da sessão elegível permitiu atualizar o nome. Houve recusa depois do logout, em troca de conta, tentativa de inserir perfil, alteração de outro titular e uso de fotografia antiga. A repetição com o mesmo UUID retornou o resultado anterior. Termos diferentes produziram conflito. Expiração e revogação para todas as entradas novas ainda precisam de prova própria.

## Storage

O retrato liga character-portraits ao titular e ao UUID da ficha, em retrato_url e dados.retrato_url. O mapa liga mesa-maps ao UUID da mesa e ao mapa por UUID e slot. A Home e a mesa consomem essas referências. A política de leitura permanece a anterior. Recusa de escrita por terceiro não demonstra confidencialidade dos bytes. O roteiro anterior à correção confirmou a colisão de chave nos dois buckets e recuperou o conteúdo original.

A candidata 10 é uma proposta pendente de prova física. A identidade de negócio é a intenção UUID. A identidade física inclui bucket, caminho, UUID do objeto e versão. As etapas propostas são as seguintes.

1. r1_preparar verifica o contexto e o titular ou mestre. Registra o resumo SHA-256 esperado, tamanho, sessão, época e referência anterior. A unicidade impede duas intenções abertas para o mesmo recurso. O caminho de retrato usa o UUID da operação. O mapa mantém o formato de slot homologado.
2. Em reservado ocorre o envio por Storage com a autorização restrita de 18. Uma resposta inconclusiva exige consulta, leitura completa dos bytes e comparação com a intenção. O laboratório simula o verificador confiável por leitura HTTP com o ator. Só o papel interno chama r1.conferir. O banco compara proprietário, versão, tamanho, digest apresentado e tipo. O estado passa a verificado. A função SQL sozinha não lê os bytes.
3. r1_vincular exige contexto novamente, intenção correta e validação dos metadados. A troca de ponteiro e a passagem de ativo anterior para superado são transacionais no banco. Confirmar por recibo e releitura do ponteiro, do objeto e dos bytes. Não deduzir falta de efeito a partir de timeout.
4. r1_retirar diferencia excluir, abandonar e coletar. A intenção deve identificar uma versão concreta. A baixa de retirada para removido depende da exclusão de metadados por Storage. Conferir também o arquivo físico. Não excluir por ausência momentânea de vínculo. Se faltar prova, preservar ambos os objetos e interromper a recuperação.

O formato fixo do mapa impede substituir preservando a mesma extensão em caminho ocupado. A troca PNG para GIF proposta não resolve a troca PNG para PNG. Objeto anterior sem cadeia de versões R1, reserva vencida sem bytes, retomada de retirada interrompida e falha entre metadados e remoção física permanecem pendentes. Não há autorização para adotar objetos preexistentes ou contornar Storage por DML. O reinício de S15 se limita ao contêiner de Storage identificado pelo laboratório. Nenhuma validação do fluxo novo de arquivos foi concluída.
