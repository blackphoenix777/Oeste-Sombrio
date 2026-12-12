# COM-18 · Resolução auditável do ataque

**Parecer atualizado em 06/12/2026 — COM-18 PARCIAL — PENDÊNCIA FUNCIONAL OU TÉCNICA.**

A COM-18A ampliou o mesmo comando para ataques do Xerife contra jogadores, integrou o 6B Aberto e o de instância e acrescentou a perspectiva do defensor. O estado vigente, a matriz de cobertura e as pendências de autorização estão no [complemento funcional](03-complementacao-funcional.md). O texto a seguir preserva o escopo e o parecer da primeira entrega.

## Histórico da COM-18 inicial

A preparação da COM-17 ganhou o comando **Resolver ataque** para o ataque ordinário de uma ficha de jogador contra uma instância visível da cena. A interface pede a resolução ao servidor e lê o resultado confirmado pelo UUID. Há implementação dos dois lados para esse percurso. O suporte aos demais combatentes, às modalidades indicadas abaixo e a comprovação de integração em PostgreSQL, PostgREST e WebView2 continuam pendentes.

Trabalho local na branch `feature/com15-com17-attack-preparation`, sobre `6682356`, preservando o worktree do BL-COM-03. A autorização desta etapa cobriu inspeção e edição. Os testes desta entrega estão **NÃO EXECUTADOS**. As aprovações anteriores pertencem aos cenários discriminados no relatório do laboratório. [Conclusão do BL-COM-03](../bl-com03-consolidacao/03-conclusao-validacao.md)

## Implementação e fluxo

| Arquivo | Responsabilidade |
| --- | --- |
| `dist/js/attackPreparationUI.js`, `turnTracker.js` | Reutilizam a seleção e a prévia da COM-17. O clique explícito relê a prévia antes do envio. Preparar e cancelar continuam locais. |
| `dist/js/attackResolution.js`, `main.js` | `resolutionRequest` extrai a intenção. `send` guarda o pedido antes de transmiti-lo, lê o registro após confirmação e permite reconciliar o mesmo UUID. |
| `dist/index.html`, `mesaScreen.js` | Exibem componentes, classificação e pendência da consequência. A entrada na mesa, a assinatura do canal e o sinal de combate disparam releituras autorizadas. A troca de contexto limpa o resultado exibido. |
| `dist/js/inventoryUI.js` | A ficha individual conectada direciona o ataque ao comando da mesa durante combate com o protocolo ativo. |
| `02-proposta-resolucao-ataque.sql` | Define a adesão, o registro privado, as funções de composição e as RPCs `resolver_ataque` e `ler_resolucao_ataque`. Entrega local para revisão, posterior às propostas do BL-COM-03. |

O pedido identifica mesa, mapa, combate, rodada, tokens, ficha, instância, modalidade, arma, posições físicas do 6B, coordenadas vistas e versões. Para mira ativa, a interface solicita a declaração de linha de visão. A distância usa o mesmo máximo das diferenças de quadrícula da COM-17, a 1,5 m por quadrícula. A decisão narrativa sobre obstáculos permanece com os participantes.

O servidor relê titularidade, vínculo, ordem do combate, turno, equipamento, disponibilidade de recursos e a Defesa numérica armazenada em `cena_ativa[].data.defesa` para a instância identificada pelo token. O valor da Defesa fica no registro privado. Uma cena sem Defesa numérica inequívoca exige revisão do Xerife.

## Composição e classificação

A perícia treinada registra as faces em ordem, inclusive máximos sucessivos. A perícia sem treino usa 1d4 com ajuste de −2. A arma admitida contribui com um dado simples. A composição usa todos os valores efetivos devolvidos pelo controlador do 6B, os modificadores fixos admitidos e, quando aplicável, a mira ou o esforço. A rolagem SQL usa o primeiro byte aleatório de UUID v4 e rejeita a cauda da distribuição antes de reduzi-lo ao número de lados. O servidor guarda o total de cada componente e o total final.

| Condição | Classificação |
| --- | --- |
| Total menor que a Defesa | Falha |
| Total igual ou maior que a Defesa | Acerto |
| Explosão da perícia e margem de pelo menos +10 | Acerto crítico |
| Face inicial 1 na perícia e margem de −10 ou inferior | Falha crítica |

No corpo a corpo do jogador, um valor do 6B concede apenas o bônus normal. De dois a seis valores, o dado de esforço progride de 1d4 a 1d12. Arma, esforço e mira rolam uma vez cada. A resolução lê os valores efetivos sujeitos à fadiga, e o consumo segue a transição de ataque da COM-16. Ela preserva os ferimentos existentes.

O DOCX integral não foi localizado no workspace consultado. Os limites de classificação foram cotejados com os textos distribuídos e com o cálculo de críticos do aplicativo. A descrição histórica menciona dano adicional por crítico e a decisão do proprietário de 05/12 estabelece um ponto de dano à vida. O registro classifica o crítico. A consequência específica aguarda decisão. [Regras de combate](../../dist/data/regras/regras_combate.json) · [Sistema de testes](../../dist/data/regras/sistema_de_testes.json) · [Especificação COM-18 e decisão de 27/11](https://app.notion.com/p/4243320cd131804aa88ec9ed15232dec)

## Recursos, idempotência e interrupção

A proposta bloqueia a mesa, os tokens envolvidos e a ficha antes de comprometer os recursos. Reutiliza o controlador de 6B da COM-16 para obter os valores efetivos, reservar e debitar a ação ordinária e atualizar a munição, inclusive a recarga já prevista nesse contrato. A mira ativa do atacante usa o controlador da COM-13, que revalida arma, luneta e autorização de elevação. A resolução relê as versões depois desse consumo.

Após o débito, a função consulta a mira do alvo. Se estiver ativa, chama `com14.interromper` com o UUID da resolução, a geração da mira, o token, a versão do combate e o motivo `ataque_sofrido`. Esse passo independe de acerto. A inserção do resultado encerra a mesma transação. Erro em qualquer dessas chamadas deve reverter também as alterações anteriores. A prova experimental dessa atomicidade ampliada permanece pendente. A COM-14 conserva a interrupção manual pelo Xerife.

A chave primária é o par mesa/operação. O replay compara o ator e o pedido integral antes de devolver o identificador original. A RPC mutável devolve somente o identificador e o indicador de recuperação. A interface obtém faces e totais em uma leitura separada, após o commit. O registro guarda participantes, arma, modalidade, dados, valores do cilindro, modificadores, Defesa, margem, consequência pendente, custos e referências de versão. O recibo individual da COM-16 continua vinculado pelo UUID.

Quando a resposta se perde, a interface mantém o pedido no armazenamento local, separado por usuário e mesa. A reconexão consulta o resultado original. Se ele ainda estiver ausente, **Reconciliar ataque** retransmite os mesmos parâmetros e UUID. Uma recusa por disputa de bloqueio durante a reconciliação mantém o pedido pendente. A leitura do último resultado autorizado também funciona após o encerramento do turno. A guarda local depende da conservação do armazenamento desse perfil.

## Alcance funcional

| Situação | Tratamento da candidata |
| --- | --- |
| Jogador no próprio turno contra token de criatura visível, no mesmo combate | Fluxo integrado para desarmado, arma branca com dado simples e arma de fogo curta ou longa de catálogo, com munição e alcance determinados. |
| Mira do atacante e mira ativa no alvo admitido | Consumo e interrupção integrados no SQL. Linha de visão declarada. Luneta e elevação passam pelo contrato existente. |
| Perícia com múltiplos dados selecionados, arma com expressão composta, modificadores de ataque sem representação autorizada | Resolução recusada. A arbitragem do maior dado de perícia e a paridade dos modificadores compostos ainda precisam de implementação. |
| Reações, oportunidades e reservas prévias | A preparação histórica continua disponível conforme o controlador. A resolução nova admite somente ação ordinária no turno do atacante. |
| NPC humano, Veterano, criatura, monstro, Miniboss ou Boss como atacante | A preparação permanece disponível conforme as permissões da COM-17. Falta integrar o débito do 6B de instância ou do 6B Aberto do Xerife à persistência do resultado. |
| Personagem de jogador como defensor | A seleção vigente não oferece ataque entre dois tokens de jogador. O percurso de um atacante do Xerife até um defensor jogador e sua projeção própria está pendente. |
| Arco, besta, arremesso, habilidade especial, alcance indeterminado | Resolução automática indisponível. |

## Segurança, privacidade e ativação

O registro e a adesão ficam no schema privado existente `com13_integridade`. O recibo antigo contém os custos e a projeção do cilindro, mas carece das faces, da Defesa utilizada e da classificação. Isso motivou a nova tabela de resultados. Sua escrita ocorre pela função de resolução. A proposta habilita RLS, revoga os privilégios diretos dos papéis da API e concede execução das entradas públicas ao papel autenticado. As funções privilegiadas fixam o `search_path` vazio e verificam a identidade com `auth.uid()`. A conferência dos owners e dos grants efetivos em banco instalado está pendente. [Funções de banco](https://supabase.com/docs/guides/database/functions) · [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Changelog do Supabase](https://supabase.com/changelog)

O Xerife atual lê a projeção integral da mesa. O atacante lê os próprios resultados, com Defesa, margem e detalhes privados da interrupção removidos. Para os defensores implementados, o controlador é o Xerife. Os demais membros recebem apenas o sinal de combate já existente. As tabelas de resultados e o 6B Secreto ficam fora das novas leituras públicas. A exclusão da mesa remove os resultados por cascata. Uma futura correção narrativa precisará referenciar a operação original em registro separado.

A instalação proposta inicia com a adesão COM-18 vazia e depende da adesão individual do BL-COM-03. As entradas históricas mantêm a assinatura e delegam ao controlador anterior nas mesas sem adesão. Nas aderentes, o débito ordinário de ataque individual e o consumo isolado da mira de jogador têm de passar pela resolução conjunta. Desativar a adesão conserva os resultados e a possibilidade de consultá-los.

Para uma implantação futura, conferir as versões dos clientes da mesa, reconciliar fichas e pedidos pendentes e coordenar a adesão entre combates. O cliente público 1.4.8 já exibiu salvamento local após recusa HTTP 409 em ensaio anterior. A convivência com os novos adaptadores de ataque e mira requer ensaio específico antes de aprovar a ativação. O SQL desta entrega está fora das migrações oficiais.

## Testes, evidência e pendências

| Verificação preparada | Cobertura | Estado |
| --- | --- | --- |
| `tests/com18-resolucao-pg17.cjs` | Limiares e empate, composição, explosão, munição, esforço, mira, acerto e erro contra alvo mirando, interrupção única, replay divergente, versão obsoleta, token oculto, reserva, ACL, isolamento dos resultados, falha antes da inserção com reversão de custos. Usa o guardião de laboratório do BL-COM-03, savepoints e rollback. | **NÃO EXECUTADO** |
| `tests/com18-resolucao-cliente.cjs` | Elegibilidade, preparação sem RPC, cancelamento por linha de visão, perda da resposta antes ou depois da gravação, recuperação por leitura, retransmissão do mesmo pedido e mudança de mesa. | **NÃO EXECUTADO** |
| Regressões existentes COM-13 a COM-17, orçamento de ações, Turn Tracker e XER-06 | Reutilizar as suítes do BL-COM-03 que exercitam os controladores e as preparações afetadas. | **NÃO EXECUTADAS nesta etapa** |

Faltam o ensaio real com duas sessões concorrentes no novo endpoint, a comprovação de que o resultado posterior ao commit chega pela API e pelo Realtime, a experiência nativa após reconexão e o ensaio de convivência em sala sem adesão. A suíte de cliente usa transporte em memória. As transações sintéticas do PostgreSQL precisam de execução autorizada. A comprovação anterior de ataque ordinário desarmado não inclui a gravação do novo resultado.

A COM-19 poderá referenciar mesa e UUID já confirmados, validar o controlador do defensor e registrar separadamente a escolha de uma posição intacta. Os custos do atacante ficam no registro original. O compromisso atual não altera a vida do alvo.

## Encerramento

O marcador `database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO` e as verificações do script oficial e do workflow estão presentes. A inspeção encontrou 28 migrações históricas. A entrega permanece local, na base pública 1.4.8. Não houve execução de SQL, laboratório, build, acesso aos ambientes do jogo, merge, push, tag ou publicação.

O último inventário do BL-COM-03 registrou zero contêineres, redes e volumes com as etiquetas dos três laboratórios. Naquela execução, a parada completa do Docker Desktop ficou pendente após timeout. O estado atual do Docker não foi sondado nesta etapa. [Evidência do encerramento anterior](../bl-com03-consolidacao/03-conclusao-validacao.md)

