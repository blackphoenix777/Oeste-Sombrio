# B01 • Inventário e contratos da contenção

## Como ler o [TSV](17-inventario-escritores.tsv)

Cada linha identifica uma entrada por tipo e assinatura, delimita a autoridade esperada, registra ACL direta, alcance por papel ou chamador, objetos, efeitos derivados, contrato a preservar, estratégia e par de testes. `fase` indica presença nos recortes consultados. Uma linha só em final pode ter ficado fora da consulta reduzida anterior. Ausência de ACL explícita é interpretada no contexto dos privilégios padrão e do proprietário. `—` representa campo vazio ou inaplicável.

O gerador cruza o [mapa estático](16-contencao-escritores.md), JS de dist sem configuração nem vendor, SQL oficial, candidatas e os dois novos blocos com pg_proc, pg_class, atributos, papéis e associações, schemas, ACLs padrão, gatilhos, eventos DDL, políticas, FKs, views e publicações. O recorte comum usa public, com13_integridade, xerife_6b, com14, storage, auth, realtime, db1 e db1api. O levantamento ampliado inclui os 16 schemas não sistêmicos e os 31 papéis. `inventory17.raw` preserva os hashes das quatro extrações privadas.

| Recorte | Funções | Relações com views | Políticas | Gatilhos de usuário | FKs | Assinaturas public para authenticated |
|---|---:|---:|---:|---:|---:|---:|
| 39 após bloco 01 | 280 | 90 | 32 | 79 | 81 | 72 |
| 45 antes do bloco 02 | 327 | 91 | 32 | 92 | 82 | 80 |
| 45 com bloco 02 | 334 | 92 | 32 | 144 | 82 | 80 |
| Final ampliado | 420 | 102 | 32 | 144 | 83 | 80 |

De 39 a 45 houve 47 funções novas e 11 corpos alterados na projeção comum. O bloco 02 somou sete funções e uma tabela, preservou os corpos anteriores e acrescentou acesso interno a quatro assinaturas. Listas exatas em `inventory17.d39` e `d45`. As nove relações de domínio permaneceram na publicação supabase_realtime. A décima associação final é messages em publicação técnica própria do Realtime. Nenhuma contém fichas como relação publicada.

### Alcance e classificação

- Entre as 80 assinaturas executáveis por authenticated com USAGE, 67 usam SECURITY DEFINER. A linha registra proprietário, DEFINER ou INVOKER e volatilidade. A cadeia leva em conta privilégios efetivos e papéis alcançáveis por SET ROLE. ACL de execução não concede rota HTTP nem dispensa RLS ou verificações do corpo.
- Para 98 tabelas e quatro views, o levantamento inclui permissões por coluna, operação, máscara de atualização e RLS. Nenhum privilégio adicional de INSERT ou UPDATE ficou restrito a coluna sem o respectivo privilégio de tabela. Três views têm máscara zero. A máscara 28 em vault.decrypted_secrets exige segregação administrativa. Só foram lidos metadados dessa view.
- Os 48 casos PostgREST cobrem INSERT, UPDATE por PATCH, DELETE e upsert em lote sobre as 12 relações públicas. As 80 tentativas de RPC usaram argumentos vazios. Sobrecargas repetem a rota por nome. O OpenAPI mostrou apenas quatro RPCs, e o perfil public explícito foi recusado. Essa prova verifica exposição. Exercício semântico de cada sobrecarga requer seus próprios parâmetros.
- Completam o inventário 32 políticas, 144 gatilhos, 83 FKs, 31 papéis, 16 schemas, sete eventos DDL, duas sequências, 24 ACLs padrão, dez associações de publicação e 14 famílias de serviço ou escritor. Os pares positivo e negativo são oráculos por entrada. A [matriz](17-matriz-operacional.md) identifica quais receberam execução dinâmica.
- O extrator propaga DML por chamadas qualificadas até estabilizar, une sobrecargas e sinaliza potenciais derivações de gatilho e cascata. É uma aproximação lexical. Pode superestimar ramos e omitir referências dinâmicas ou sem qualificação. As ocorrências de arquivo orientam revisão. Para leitura, foram considerados corpo, efeitos, volatilidade e ramo fixo. O classificador não concede acesso. Mesmo funções classificadas como leitura em public ficam fora do perfil. Rotinas dinâmicas, técnicas ou incertas permanecem segregadas ou bloqueadas.

## Contratos legítimos e negativas

| Superfície | Preservação e autoridade | Limite demonstrado |
|---|---|---|
| Home, ficha, perfil, NPC, cena, mesa e token | Titular ou Xerife conforme ID, vínculo, revisão e campo. Preservar as duas ocorrências e selo RET-01 | DML anterior negado. Cadastro que acionaria handle_new_user falha sem novo usuário. Nenhum salvamento genérico habilitado |
| Sessão narrativa, combate e 6B | Ator, presença, fonte, turno e orçamento. Manter adesões independentes | RPCs antigas ausentes. Resolução e recuperação COM-18 reexercitadas antes do bloco 02 |
| Custódia, equipamento, economia e entrega | UUID, proprietário, origem, linhagem, revisão, disponibilidade e recibo. COM-21 mantém débito único | Uma testemunha de depósito chama exatamente o contrato vigente. Nenhum comando genérico para compra, recarga, fabricação ou pagamento |
| Catálogo de ACLs, RLS, FKs e eventos | Manutenção isolada. Não ampliar acesso cliente a auxiliares privados | SET ROLE service_role em UPDATE sem linhas recebeu 42501 em 51 tabelas. Em 21 a mensagem veio da guarda, nas demais houve recusa antes ou fora dessa mensagem |
| Auth, pool, Storage, Realtime | Sessão real, vínculo atual, acesso ao bucket e projeção mínima | Login e renovação de conta existente continuam possíveis. Escrita de objeto barrada. Sinal positivo só com mesa_id e revisao, externo sem evento |
| Comprovantes e operações mistas | Autor e autoridade atual no acesso completo. Autor revogado com prova mínima | Ramo de consulta fixo. Encerramento explícito isolado. reconciliar_equipamento, reconciliar_pedido_painel e reconciliar_6b_xerife permanecem fora do perfil |
| Avulsas, importação e cache | Original preservado, cópia compatível separada e marcador mantido | Nenhuma adaptação de arquivo. Uma versão declarada, foto de ficha ou presença local não concede escrita |

A conservação de contratos foi testada com o conjunto afetado e com os corpos originais preservados. Substituição integral de escritores, fechamento definitivo de privilégios e atualização de clientes continuam fora de B01–B03.
