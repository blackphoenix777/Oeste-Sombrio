# COM-22 — Sincronização e privacidade

**Validação parcial em 11/12/2026.** Recuperação simulada e Turn Tracker aprovados. O ensaio nativo encontrou HTTP 401 na Data API e depois tempo limite. Corrigido o papel das contas sintéticas, a consulta de controle respondeu HTTP 200. A inscrição real ainda expirou na sonda de transporte. A sequência de recusa inicial e convergência nas mesmas duas janelas está pendente. [Relatório e matriz de pendências](../bl-com05-validacao/01-validacao-integrada.md)

**COM-22 — IMPLEMENTADA, VALIDAÇÃO PENDENTE.** Revisão focalizada de 10 de dezembro de 2026 sobre a implementação iniciada em 9 de dezembro. [COM-22](https://app.notion.com/p/4243320cd13180889345ccfe1a0b4391) · [Procedimento integrado](../com21-operacoes-transacionais/01-implementacao-com21.md)

## Inspeção do ciclo da assinatura

| Situação | Comportamento da candidata |
|---|---|
| Recusa inicial, timeout, fechamento ou desconexão | O controlador agenda uma reinscrição com espera progressiva de 800 ms a 30 s. Uma assinatura sem confirmação da extensão vence após 15 s. A falha dispara uma tentativa de releitura autorizada. |
| Renovação de sessão e retorno da rede | A verificação da conta ocorre fora do callback Auth. A geração seguinte usa o token da sessão e instala outro canal após a remoção do anterior. O indicador de sincronização exige adesão, confirmação de Postgres Changes e releitura. |
| Sinais duplicados, atrasados ou fora de ordem | INSERT e UPDATE apenas solicitam leitura. Durante a leitura uma marca acumula invalidações para a próxima passagem. Uma geração antiga perde a capacidade de aplicar seu retorno. Nenhum callback de sinal confirma ataque, habilidade ou ferimento. |
| Sinal perdido e polling | A passagem de guarda ocorre a cada 30 s. A fila tem uma passagem em andamento e uma repetição acumulada, inclusive entre gerações. As leituras paralelas de uma passagem são aguardadas. O segundo polling de cena foi retirado. |
| Troca de mapa ou mesa | Navegação, mapa, estado de sessão e número da solicitação delimitam a cópia aceita. A releitura do mapa aplica mapa e tokens da mesma projeção. Uma seleção manual em curso conserva prioridade. |
| Mudança de titular | A leitura confere o vínculo da ficha pela mesa e pelo usuário. A projeção pública informa se o token ainda pertence ao participante. Perda de titularidade detectada invalida o contexto anterior. A leitura de recibo de ataque também exige o vínculo atual. |
| Troca de Xerife, remoção da mesa e logout | O ID de Xerife na mesa determina o papel. O cliente encerra o canal, invalida a navegação, limpa fichas, mapas, seleção, painel, histórico e 6B, e descarta o espelho local da sessão invalidada. O novo papel exige entrada autorizada. O logout encerra a sessão Auth. |

Sem conectividade, a janela só pode detectar uma revogação remota quando voltar a consultar o servidor. O requisito de transporte é independente desse intervalo. Mesmo que a remoção física do canal antigo ainda esteja em andamento, a assinatura da candidata recebe exclusivamente revisões de mapa e combate. A autorização de cada leitura posterior é verificada no servidor.

## Conteúdo e contratos

A candidata usa `mesa_mapa_sinais` e `mesa_combate_sinais`. O 6B Aberto e o status dos tokens passam por releitura. Na mesa aderente, suas alterações incrementam a revisão comum. O feed também é relido sob RLS. O UUID da operação, o inventário, o recibo privado, as habilidades, os alvos e o 6B Secreto ficam fora desses sinais. A COM-23 reutiliza o gatilho de movimentos da COM-21. A instalação preserva as publicações anteriores e os contratos de clientes históricos.

A documentação consultada em 10/12/2026 descreve a autorização de INSERT/UPDATE por assinante e as limitações de RLS para DELETE. A candidata assina INSERT e UPDATE de revisões. O changelog de 14/07/2026 registra o bloqueio de alterações no schema interno `realtime`. Os produtores de sinais continuam nos schemas da aplicação. As RPCs privilegiadas usam caminho de busca vazio, autoridade atual e ACL explícita. [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes) · [Changelog do Realtime](https://supabase.com/changelog/realtime-schema-locked-down-against-modification) · [Funções](https://supabase.com/docs/guides/database/functions)

**Testes preparados e NÃO EXECUTADOS.** A simulação da suíte COM-21 cobre recusa inicial, canal substituído, invalidações repetidas e leitura em voo. O ensaio integrado cobre renovação real, ausência de vazamento nos payloads, titularidade, mudança de Xerife, logout e coexistência entre versões em duas janelas. [Suíte de cliente](../../tests/com21-recuperacao-cliente.cjs) · [Procedimento e evidências esperadas](../com21-operacoes-transacionais/01-implementacao-com21.md)

## Reteste focalizado de 11/12/2026

O transporte independente e as duas janelas do novo build confirmaram Postgres Changes no banco final. As janelas recuperaram a assinatura após recusa HTTP 503, receberam o sinal da revisão 3 e convergiram no Turn Tracker. A conferência do painel privado ocorreu novamente após a perda de autoridade. A projeção de munição sobrenatural agora permite a leitura dos exemplares pelo titular atual da ficha. O relatório separa o diagnóstico do proxy, a prova real, a simulação de respostas em trânsito e os limites do reteste. [Relatório e evidências](../bl-com05-validacao/02-reteste-focalizado.md)
