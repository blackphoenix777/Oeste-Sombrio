# Descoberta e privilégios · R1

## Alcance observado

08 estende db2api.fotografia com o estado do catálogo de oito assinaturas, revisão 1, revisão de perfil como texto e selo exterior sobre o contexto. A identidade, geração, época, fase, papel, recurso, regime, revisões, visita, prazo e vínculo de sessão continuam sujeitos a 18. Abertura e conclusão passam por db2.iniciar e db2.concluir. O cliente não escolhe a função executada. O teste de troca ou adulteração de onze campos usou a assinatura anterior. Isso verifica integridade do contexto, sem simular uma troca real de geração no servidor.

O marcador comprovada mede presença e integridade do catálogo. Ele não certifica a operação do Storage e hoje também aparece em objetos. Essa lacuna impede aprovar R1.7. Não usar a candidata para habilitar consumidores. R2 e R3 ficam indisponíveis. As condições de bloco ausente e catálogo incoerente são distintas no código. Não houve prova dinâmica de degradação de catálogo, base anterior, cache atrasado ou falha de transporte em consumidor. Nunca inferir autorização de 404, PGRST202 ou ausência de resposta. A geração anterior positivamente identificada continua pendente. O xmin de perfil é um marcador de curta duração para concorrência, sujeito ao ciclo dos XIDs. Não é um contador permanente de negócio.

## Catálogo

O campo privilegios-instalado em 19-evidencias.json discrimina assinatura, proprietário, modo, ACL, configuração, hash do corpo e papéis efetivos amostrados. O cotejo ocorreu na instalação. Os 80 registros históricos em report preservam 53 restrições e 27 leituras. As negativas de HTTP não são a prova do catálogo. O auditor consulta permissões efetivas de função e schema, herança e opções de SET, relações, colunas, políticas, gatilhos, dependências de FK e publicação. A população completa e o exame transitivo consolidado permanecem em R3.

* r1_editor não admite login, herança automática nem bypass de RLS. Seis políticas limitam perfil, modelos e mesa por titular ou mestre. Os privilégios de coluna delimitam leitura e atualização. A validação de mapas usa duas colunas de tokens. Nenhuma política adicional de leitura de tokens.
* Foram exigidos três acréscimos explícitos de execução para o editor nas rotinas anteriores de fotografia, início e conclusão. O editor precisa ainda da identidade de Auth. Não se concedeu DML de domínio a clientes. Os papéis e concessões observados constam em editor, specific, inherited e added.
* r1_verificador sem login recebe acesso ao schema e à conferência, sem atualização direta. A leitura de bytes e o atestado por uma sessão administrativa com SET LOCAL ROLE existem apenas no ensaio proposto. Não há serviço hospedado qualificado.
* O delta medido soma 20 funções, 4 gatilhos e 8 bordas. Oito RPCs SECURITY DEFINER de proprietário r1_editor usam caminho de busca vazio. EXECUTE para authenticated também é efetivo para db1_exec na hierarquia medida. Não há concessão genérica a PUBLIC. Os auxiliares privados e os gatilhos têm finalidades determinadas. Não se presume proteção contra operador privilegiado.

## Cobertura nova

| Entrada em db2api | Positivo e recusa após instalação | Limite |
|---|---|---|
| r1_descobrir | Participante e titular, terceiro, mestre sem titularidade, removido | Prova de escopo e integridade parcial |
| r1_perfil | Nome próprio com replay, outro titular, CAS vencido, UUID divergente | Não estende política de identidade |
| r1_modelo | Nível e nome por UUID, tipo errado, terceiro e CAS vencido | Só NPC próprio no escopo demonstrado |
| r1_mesa | Mestre altera nome e descrição, participante, outra mesa e CAS vencido | Não cobre toda a edição histórica |
| r1_nota | Pasta, filhos, edição concorrente e exclusão, pai errado e confirmação ausente | Falta cobertura de todas as combinações de árvore e papel |
| r1_preparar | NÃO EXECUTADO | Falha no transporte antes da reserva |
| r1_vincular | NÃO EXECUTADO | Depende da conferência física |
| r1_retirar | NÃO EXECUTADO | Depende de versão verificável |

A comparação de privilégios de instalação não substitui a auditoria de fim nem o teste funcional de cada assinatura. Os 57 registros da série 18 são discriminados na matriz TSV pelo resultado original. Não houve repetição integral desses pares após instalar R1.
