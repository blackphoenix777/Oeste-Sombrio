# Oeste Sombrio • PLAT-02 • Continuidade funcional B2

14 de dezembro de 2026 • Revisão local e estática • Homologação funcional **NÃO EXECUTADA**

**PLAT-02 — BLOCO B2 IMPLEMENTADO COM PENDÊNCIAS.**

A implementação pode seguir para preparação de ensaio isolado sob autorização posterior. A revisão não comprova funcionamento, segurança em execução ou prontidão para Produção. O Bloco C não foi iniciado.

## Rastreabilidade

| Referência | Identificador |
|---|---|
| Worktree existente | `plat02-stash-backend/Oeste-Sombrio` |
| Branch | `feature/plat02-stash-backend` |
| Implementação B | `e2a532837e4bdca2b0db6b8279809c36bfa021e0` |
| Base documental B | `88fc702d9bfa08c9e7239448ca9a8670387313d2` |
| Implementação B2 | `6b488a757b42dd92057321d73c091bfc618d5009` |
| Registro documental B2 | Commit local que introduz este relatório e o manifesto, identificado por `git log -1 -- database/plat02-stash/06-continuidade-funcional.md` |
| Main local de referência | `8a82f38fddc10b550ce53809fe8339ae7e0f6c51` |
| Árvore das 39 migrações | `58cebb071ae983dd8aec703192e025487041c472` |

Versão pública de referência 1.4.10 preservada. Nenhuma consulta a banco ou serviço do projeto, execução de SQL, teste, script de validação, Docker, aplicativo, build, instalação, ativação, push, merge ou publicação.

| Candidata fora de supabase/migrations | SHA-256 |
|---|---|
| A-stash-coletivo.sql | `25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c` |
| A2-inventario-pessoal.sql | `2635bd6a7c33811d8a311cb75047cb58533b6b94381ff3a4e0627591a472d4c8` |
| B-integracao.sql | `63a8c8a25ccb9d52776cb7c4598f22e22d61704b5d30d2244cf12dde5da71eb1` |
| [B2-continuidade-funcional.sql](migracoes-candidatas/B2-continuidade-funcional.sql) • 45.672 bytes | `df6c0d28a664aab0a3ce1b404317a3ba2cd7157d46698897a51fb953be972fc8` |

As três primeiras fontes foram preservadas. O [manifesto](06-manifesto-sha256.tsv) usa os bytes dos blobs Git para evitar diferenças de fim de linha no Windows. Exclui o próprio manifesto. O [inventário de escritores](06-escritores.md) e os [contratos e plano integrado](06-contratos-e-homologacao.md) fazem parte da entrega.

## Decisões e limites

Continuam vigentes DEC-PLAT02-01 a 11 conforme [A](02-implementacao-bloco-a.md), [A2](04-continuidade-inventario.md) e [B](05-implementacao-bloco-b.md). O complemento pressupõe provisão deliberada, respeita bloqueio, suspensão coletiva em combate, custódia, histórico restrito, isolamento e conciliação online. Não habilita COM-18, 6B individual ou outro protocolo.

### DEC-PLAT02-12 • Recarga e ataque

- `plat02_pessoal` reaproveita a trava da mesa, intenção e recibo. `plat02b_recarga` confere vínculo, foto, equipamento, versão, capacidade, carga, modelo, reservas e contexto. Fora de combate resolve sem custo de combate. Em combate usa `pagar_recarga` por ação, ou registra pedido narrativo sem restaurar munição. Orçamento inconsistente deve impedir a operação. Carregador automático reconhecido conserva o custo da COM-21. O modelo unitário avança um cartucho.
- A reserva fica em `recargas_em_combate`. A continuação automática antiga ignora as linhas B2 para não fabricar recibo individual 6B. O titular retoma explicitamente pelo painel ou o Xerife atesta a parcela cumprida. Esta é vinculada ao pedido inicial, personagem, arma e progresso anterior. Custo incompleto mantém a carga original. O gatilho de incapacidade da COM-21 permanece. Dano sem incapacidade não cancela por si só. Abandono usa `abandonar_recarga`. Não há restituição automática.
- Em mesa tradicional sem 6B individual, `disparar` exige equipamento disponível e versão atual. `plat02b_disparo` confere token e reservas no combate. A mira ativa exige confirmação de visada e o vínculo registrado. O consumo privado da COM-13, dado não explosivo, elevação, versão e baixa compartilham a intenção. O consumo público isolado é recusado nesse regime. Sem recarga automática convencional. Melhorias da capacidade mantêm o limite da carga antiga. Relíquias com registro de instância não passam pela rota comum.
- A rolagem de ataque e dano e o uso local de câmaras da ficha tradicional continuam no cliente. **Não existe atomicidade integral do ataque.** O recibo não reproduz uma rolagem local perdida. A recuperação consulta o resultado autoritativo sem nova baixa ou reaplicação do bônus. A perda dessa etapa exige conciliação narrativa. Com 6B individual permanece o comando histórico, inclusive a negativa à mira não suportada nessa rota. COM-18 e instâncias mantêm os contratos próprios, inclusive `recarregar_arma_ficha` e `operar_recarga_instancia`. A rota de ficha avulsa permanece separada.

### DEC-PLAT02-13 e 14 • Profissão e autoridade

`workProfession` encaminha a atividade tradicional protegida a `profissao`. Identifica a semana seguinte no contador da ficha. O Xerife confirma o trabalho e confere os modificadores da foto. O servidor revalida o parecer e usa `teste_oficio` com o maior valor disponível do cilindro, a melhor rolagem treinada ou d4 menos dois sem explosão e modificadores pertinentes. Aplica o piso zero de `trabalharLocal` e arredonda a centavos. O pedido não informa ganho. Bônus usam dados do estado conferido. Expressões incompatíveis com os dados suportados e volumes de rolagem excessivos são recusados para conciliação.

O índice único relaciona mesa, ficha e ordinal pago. Decisão, recibo, período, revisão e crédito compartilham a transação. Mantêm-se dias fracionários e retreino. A guarda impede regressão do contador e exige recibo ou mudança de perícias para avançar. Ela não certifica a legalidade completa de um retreino nem comprova tempo real trabalhado. A confirmação do período é narrativa. Não há calendário COM-18 em mesa tradicional.

O autor não pode emitir parecer sobre seu próprio pedido, atestar suas ações ou entregar recompensa a si mesmo. Sem outro parecer legítimo ficam indisponíveis os atos excepcionais que dele dependem. Mantêm-se atos determinísticos da ficha elegível. Nenhum papel alternativo foi criado.

### DEC-PLAT02-15 • Custódia

Saque novo usa modelo e quantidade com decisão independente. Entrega continua vinculada ao ID autorizado. Recompensa monetária usa ajuste justificado. Equipamento existente exige transferência da instância. Reconhecimento de procedência continua distinto da emissão. O servidor não consegue identificar por semelhança de nome se uma recompensa narrativa pretende duplicar um objeto já existente. A decisão humana deve distinguir esses casos.

- **Montaria e capacidade.** A troca exige etapas porque B valida uma identidade e uma versão por alteração. Separar uma unidade elegível, esvaziar alforje, desequipar o anterior e equipar o novo em slot livre. Cada etapa preserva o item. A sequência completa não é atômica. A guarda posterior da ficha soma volume por quantidade, exige cavalo e recipiente equipado quando pertinente e usa os valores existentes de `volumeRules.js`, inclusive mochila padrão de 15 e fallback de volume 1. Soltos seguem a regra de movimento, sem limite novo. A guarda também alcança projeções de escritores históricos e rejeita divergência dos atributos avulsos de volume.
- **Linhagem.** O ID de origem fica na sobra. O recibo e o pedido registram derivado, origem, versão e quantidades. A divisão conserva atributos e não emite uma compra. A candidata restringe divisão e fusão com carga, melhoria, acessório ou estado incompatível. Não há normalização automática de pilhas históricas.
- **Acessórios.** Mantém-se a instalação específica. O contrato COM-13 recusa remoção e transferência implícita da luneta. Para uso valida-se o vínculo recíproco, preservando os dados do par. Reserva e metadados incompatíveis bloqueiam a operação. Formatos não reconhecidos exigem conferência da custódia.
- **Carga.** Recebimento, emissão e guarda de procedência distinguem as listas canônicas sem carga. Sem capacidade reconhecida em modelo ambíguo, o comando recusa a emissão. Não se infere uma bala nem se reabastecem itens anteriores.

## Arquivos, preservação e pendências

O SQL B2 acrescenta auxiliares privados, índice e gatilhos. Ajusta definições existentes por assinatura e âncora única, em transação. A única nova RPC pública é `plat02_estado_autor`, de leitura para authenticated com identidade de sessão e resposta mínima. Não concede escrita nas tabelas privadas. Não altera políticas, publicação, réplica ou conteúdo dos sinais. DEC-08 e DEC-09 da trilha de segurança permanecem preservadas no escopo textual.

No cliente, `dist/index.html` oferece conciliação fora da mesa. Em `dist/js`, `stash.js` controla termos, visita e comprovantes, `stashPanel.js` apresenta solicitações e parcelas, `stashRpc.js` traduz conflitos e `updateSafety.js` reconhece a nova leitura. `catalogModal.js` separa saque e compra, `cylinder.js` encaminha trabalho, `individual6B.js` separa recargas, `inventoryUI.js` trata disparo, montaria e ausência de carga, e `mesaScreen.js` protege a semana concorrente. `storage.js` foi revisado sem alteração. Sem mudança de instalador ou distribuição.

A perda de acesso sem registro consultável ainda bloqueia a atualização. Não há encerramento administrativo improvisado. S24 segue **INCONCLUSIVO** até reprodução legítima da pré-história COM-22A. Não se alteraram F1, F2 ou histórico. Auth e Realtime reais da revisão A2 continuam sem comprovação naquela revisão. Permanecem pendentes a execução dos contratos sobre a base completa, as condições concorrentes, a interface e a compatibilidade de representações históricas. A política de exclusão de mesas permanece fora desta decisão.

## Matriz B atualizada

As classificações indicam cobertura estática. Homologação funcional **NÃO EXECUTADA**.

| ID | Critério | Estado | Evidência ou limite |
|---|---|---|---|
| B01 | Painel coletivo | IMPLEMENTADO | Barra da mesa, diálogo e estoque |
| B02 | Consulta bloqueada | IMPLEMENTADO | Consulta independente de acessoEfetivo |
| B03 | Controle do Xerife | IMPLEMENTADO | Cargo corrente em leitura e RPC privilegiada |
| B04 | Combate | IMPLEMENTADO | Suspensão coletiva e exceções pessoais específicas |
| B05 | Depósito e retirada | IMPLEMENTADO | Quantidade e versões, mutação única e releitura |
| B06 | Histórico | IMPLEMENTADO | Cursor instante e UUID, acesso exclusivo |
| B07 | Encerramento narrativo | IMPLEMENTADO | Ação separada com confirmação |
| B08 | Autorizações | IMPLEMENTADO | Parecer sobre intenção imutável, sem aprovação própria |
| B09 | Compras | IMPLEMENTADO | Referência de catálogo, saldo confirmado e COM-21 |
| B10 | Fabricação | IMPLEMENTADO | Perícia, complemento, requisitos, decisão e resultado |
| B11 | Consumo | IMPLEMENTADO | Quantidade positiva e versão, guardas de custódia |
| B12 | Modificações | IMPLEMENTADO | Diferenças de atributos e autorização, sem editor irrestrito |
| B13 | Munição e combate tradicional | IMPLEMENTADO | Recarga, mira e baixa vinculadas no escopo tradicional. Resultado local separado do recibo |
| B14 | Retirada, reposição, ofertas e entregas | IMPLEMENTADO | Custódia pessoal, cancelamento, aceite e confirmação de recebimento |
| B15 | Precisão | IMPLEMENTADO | Dias fracionários, foto literal e inteiros longos nas RPCs integradas |
| B16 | Idempotência e conciliação | PARCIAL | Reenvio explícito e consulta preservados. Sem prova após perda de acesso, permanece a barreira |
| B17 | Offline | IMPLEMENTADO | Sem projeção otimista protegida ou fila de transferência |
| B18 | Salvamentos | IMPLEMENTADO | Contador de semanas concorrente, projeção preservada, rascunho e foto literal |
| B19 | PLAT-03 | IMPLEMENTADO | Referências incertas impedem instalação |
| B20 | Realtime | IMPLEMENTADO | Sinal e releitura no controlador existente |
| B21 | Reconexão e concorrência | IMPLEMENTADO | Controle de contexto, releituras serializadas e revalidação |
| B22 | Perda de autoridade | IMPLEMENTADO | Revogação e prova mínima do envio do próprio autor, sem acesso residual a itens |
| B23 | Compatibilidade | PARCIAL | Formatos históricos e efeitos de exceção exigem conciliação. Montaria por etapas |
| B24 | COM-21 e COM-22A | PARCIAL | COM-21 reutilizada. Pré-história de F1 e F2 incompleta para S24 |
| B25 | Visual e acessibilidade | IMPLEMENTADO | Diálogo nativo, foco, status e CSS local. Inspeção visual pendente |
| B26 | Migrações e versão | IMPLEMENTADO | Árvore oficial inalterada e nenhum artefato de distribuição modificado |

## Matriz focalizada B2

| ID | Critério | Revisão estática | Casos relacionados | Evidência ou limite |
|---|---|---|---|---|
| B2-01 | Recarga tradicional | IMPLEMENTADO | B13, S14/23/25, A2-13/14 | Modelo, capacidade reconhecida e versão |
| B2-02 | Progresso entre turnos | IMPLEMENTADO | B13, S09/25, A2-08 | Uma reserva, retomar explicitamente |
| B2-03 | Interrupção e abandono | IMPLEMENTADO | B13, S14/25, A2-09 | Incapacidade ou abandono, sem estorno |
| B2-04 | Autoridade narrativa | IMPLEMENTADO | B08/13, S04/17, A2-07 | Parcela, turno, titular e Xerife corrente |
| B2-05 | Mira e disparo | IMPLEMENTADO | B13, S14/23, A2-08/09 | UUID, geração e bônus no recibo. Rolagem principal separada |
| B2-06 | Ausência de dupla baixa | IMPLEMENTADO | B13, S10/12, A2-08/13 | Seleção exclusiva de regime e proteção de replay |
| B2-07 | Profissão tradicional | IMPLEMENTADO | B23, S23, A2-05/07 | Teste e modificadores conferidos |
| B2-08 | Crédito e semana | IMPLEMENTADO | B15/23, S09–12/21, A2-05/09 | Ordinal, índice e transação |
| B2-09 | Autoaprovação vedada | IMPLEMENTADO | B08, S04/17, A2-07 | Sem segundo papel ou declaração de aprovação pelo jogador |
| B2-10 | Saques e recompensas | IMPLEMENTADO | B14/23, S13/16/23, A2-06/11 | Modelo novo, entrega, ajuste ou transferência |
| B2-11 | Montarias | IMPLEMENTADO | B23, S13/15/29, A2-03/19 | Separação e troca explícita por etapa |
| B2-12 | Capacidade de recipientes | IMPLEMENTADO | B23, S05/06/13/21, A2-01–04 | Validação no servidor em mudança de inventário |
| B2-13 | Linhagem de pilhas | IMPLEMENTADO | B05/23, S08/15, A2-06/12 | Origem e derivado no movimento |
| B2-14 | Acessórios e armas sem carga | PARCIAL | B13/23, S13/14/23, A2-06/11 | Luneta reconhecida e listas canônicas. Representações especiais ambíguas bloqueadas |
| B2-15 | Escritores históricos | PARCIAL | B23, S20/23/30, A2-10/13–16 | Regimes preservados, formatos não reconciliáveis sem conversão |
| B2-16 | Salvamentos e conciliação | PARCIAL | B16/18/19/22, S12/17/18/21, A2-08/17 | Após revogação e ausência de comprovante, não há encerramento seguro pelo cliente |
| B2-17 | Segurança e privilégios | PARCIAL | B24, S16/19/24/28, A2-18 | Guarda textual e acesso mínimo. S24 continua inconclusivo |
| B2-18 | Base oficial | IMPLEMENTADO | B26, S01/27, A2-20 | Mesma árvore Git, sem migrações ativas |

## Referências

[Planejamento](01-auditoria-e-planejamento.md), [homologação A](03-homologacao-backend.md), [escritores B](05-escritores.md), [contratos B](05-contratos-e-homologacao.md), [COM-21](../com21-operacoes-transacionais/04-conclusao-com21b.md), [economia](../com21-operacoes-transacionais/07-integridade-monetaria-fabricacao.md), [COM-22A](../com22a-privacidade-privilegios/03-implementacao-com22a.md) e [PLAT-03](../plat03-atualizador/02-implementacao-plat03.md). [Livreto de bolso Oeste Sombrio 2.0](https://docs.google.com/document/d/18OhJdiksjY3oi67O4N6OSpg0ODGPvnOtw8k0YBwn-BQ/edit?usp=drivesdk), regras locais de tempo livre, combate, itens e equipamentos, catálogo e `dist/js/rules/volumeRules.js`.

A revisão dos limites de exposição e integração consultou [funções de banco](https://supabase.com/docs/guides/database/functions), [RPC JavaScript](https://supabase.com/docs/reference/javascript/rpc), [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) e [changelog do Supabase](https://supabase.com/changelog.md). Nenhuma dessas referências substitui a homologação da candidata.
