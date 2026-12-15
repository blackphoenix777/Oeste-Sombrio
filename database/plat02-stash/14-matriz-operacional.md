# DEP-02 • Matriz operacional

**8 de 8 APROVADOS para a passagem técnica à solicitação de DEP-03.** Válido apenas no laboratório e para os bytes operacionais identificados. A [matriz funcional HIST-02](12-matriz.md) permanece separada, cumulativa, 94/94. Esta execução não repetiu os 94 critérios.

| Controle | Estado | Resultado e localização no [JSON](14-evidencias.json) |
|---|---|---|
| D02.1 Infraestrutura e CLI | APROVADO | Engine 29.1.3, pipe local, PostgreSQL 17.12, wal2json e quatro APIs exercitadas. CLI 3.4.0 conferida no cache. `infra`, `cli`, `inventory`, `shutdown`, `cleanup`. |
| D02.2 Histórico das 39 | APROVADO | Três construções genuínas da mesma base, hashes dos arquivos e nove nomes reconciliados. Nenhuma linha artificial. Contratos e guardas 28 → 18 → 15 → 15. Diferença histórica de serialização delimitada no [relatório](14-dep02-homologacao-migracoes.md). `cycles`, `clean`, `contracts`, `compare`. |
| D02.3 Seis unidades | APROVADO | [Mapa](14-mapa-migracoes.tsv), seis nomes gerados, originais íntegros e seis inversas exatas. 39 pares, seis pendências juntas, uma por etapa e zero ao final. `plans`, `map`. |
| D02.4 Atomicidade | APROVADO | [Contraprova negativa](14-atomicidade.md) exclui o envelope original. Seis guardas e seis recusas de registro sem resíduo no formato operacional. Uma confirmação por unidade. `original`, `guard`, `register`, `fault`. |
| D02.5 Sequência | APROVADO | Duas séries 39–45 com igualdade dos seis catálogos e diários. Zero adesão automática. Pausas, leituras antigas, respostas atrasadas e repetição limpa. `prefixes`, `clean`, `observations.delayed-evidence.json`. Nenhum prefixo foi liberado. |
| D02.6 Concorrência | APROVADO | [Contenção](14-concorrencia.md) medida com três segundos de limite. Perdas resolvidas em 39 e 42, sem repetição cega. `lock`, `lostBefore`, `fault[2]`, `indexes`. |
| D02.7 Segurança | APROVADO | Autenticação, perfis, sessão, papéis, RPC, RLS, Storage e assinantes pareados. `security`, `observations`, `contracts`. |
| D02.8 Regressões | APROVADO | 25 execuções com saída zero, além da barreira de segurança da atualização. Contratos atuais preservados no recorte. Incompatibilidades do legado e limite do cache registrados abaixo. `tests`, `observations` e `plat03`. |

## Segurança observada

- `security12` cadastrou cinco identidades com perfis e renovou a sessão do titular. Convite válido normalizado e repetido manteve um vínculo. Inválido retornou 22023. Entrada legada negada, sessão aberta só pelo Xerife, três fichas atualizadas e um evento. Teste transacional de ensure_rls aprovado.
- `privacy12` e `boundary12` verificaram titular e Xerife, outro jogador, externo, outra mesa, remoção, troca de Xerife e sessão emitida anteriormente. A leitura da própria ficha permaneceu autorizada após remoção por usuario_id. Outra ficha permaneceu invisível. Inventário, movimento e recibo completo perderam acesso. O autor pôde conciliar apenas op e situacao. Recibo alheio retornou desconhecido.
- As oito assinaturas públicas do recorte plat02/ret01/com22a permitiram authenticated e recusaram anon com 42501. As 42 internas ficaram sem EXECUTE de anon, authenticated e service_role. Nenhuma concessão ampla, repasse ou escalada detectada. A consulta pg_has_role SET encontrou apenas o próprio papel para cada cliente. As 22 tabelas privadas tinham RLS, sem privilégios efetivos de tabela ou coluna alcançáveis pelos clientes. As 12 tabelas públicas do laboratório tinham RLS.
- `objects12` conferiu upload, leitura byte a byte e exclusão do mapa pelo Xerife. Titular e membro vigente receberam 200. Externo e removido receberam 400/not_found, sem autenticação 400/Error e escrita por jogador 400/Unauthorized. Não inferimos SQLSTATE da resposta do Storage.
- `real` e `boundary12` confirmaram adesão e extensão nos dois lados em cada par. Sinal mínimo mesa_id e revisao, incremento unitário e releitura positiva, inclusive após reconexão e renovação. Externo e removido sem evento no intervalo observado, com leituras negativas independentes. Nove relações em supabase_realtime. Fichas ausentes. A publicação técnica de realtime.messages é separada.
- `db advisors --type security --level info -o json` retornou 28 INFO rls_enabled_no_policy, 22 em com13_integridade, quatro em xerife_6b, uma em com14 e uma em public.usuarios. Sem WARN ou ERROR. Preservadas as políticas e restrições. Configurações de organização, TLS hospedado, MFA, SMTP, isolamento de rede do provedor e backups reais ficaram fora da prova local.

## Continuidade funcional

| Roteiros | Evidência |
|---|---|
| api-c:api, smoke, race e com2112 | Provisionamento explicitamente sintético, bloqueio, liberação, pausa, inventário, custódia, última unidade, conservação, reservas, oferta, COM-21 e COM-22A. Total 31 antes da compra, 800 → 799,90 uma vez nos dois regimes. Oferta transferiu sete unidades em COM-18. |
| aim, reload2, positivo, attack09 | Mira, débito de munição, parcelas da recarga, confirmação e replay 6B, resolução e recuperação. Não há prova de transação conjunta entre o débito e a rolagem principal local. |
| server09, ret, ui-work | Níveis 0–10, d12 simples, 8 → 9 → 10 → 9, selo persistente, nova aquisição, conflito e períodos. Profissão e fabricação resolvidas, recibos e ausência de pagamento duplicado. |
| ui-cas, ui-regimes, writers | Rascunho preservado no conflito, releitura, nome e campos livres, inventário antigo recusado. Quatro salvamentos positivos. Projeção do cilindro preservada em 6B e COM-18, tentativa divergente PT409. |
| ui-extra | Modelo atualizado, duas faces d12 no NPC e na cena, edição subsequente e releitura. server09 recusou regressão dos vetores com identidade estável. |
| rev, absent, safety.cjs | Perda de resposta já confirmada e interrupção antes do envio. Troca de conta e revogação não apagaram o marcador. PLAT-03 manteve o bloqueio até conciliação pelo autor ou encerramento explícito da ausência. Nenhum instalador. |
| ui-old, legacy14, delayed | Frontend histórico e simulação de cache. Ver as mudanças de forma, recusas e lacunas no [parecer](14-dep02-homologacao-migracoes.md). |

**Nenhuma nova regressão comprovada nos contratos aprovados.** O salvamento legado fora da proteção não preserva a representação integral dos itens. O perfil sem marca pode detectar regime antigo durante atraso de cache. Esses achados impedem presumir continuidade irrestrita e exigem contenção antes de qualquer reabertura.
