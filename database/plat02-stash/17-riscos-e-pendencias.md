# DEP-03B.1 • Riscos, falhas e pendências

## Leitura do parecer

APROVADO em DB1 significa evidência local para o critério e o recorte descritos na [matriz](17-matriz-operacional.md). Há zero efeito de domínio não autorizado observado nos casos exercitados após o corte. Há efeitos administrativos e técnicos previstos, além das operações sintéticas explicitamente admitidas. A evidência não permite afirmar impossibilidade de mutação por mantenedor ou superusuário.

| Assunto | Demonstrado no clone | Exigência para um equivalente hospedado | Situação no destino real |
|---|---|---|---|
| Ingresso em 39 | Identidades e redes conhecidas, NOLOGIN, interrupção dirigida, clientes e snapshots drenados | Capacidade independente para conter API, pools, acesso direto, funções, credenciais elevadas, integrações, filas e jobs antes do SQL. Prova de ausência de produtores remanescentes | Não verificada |
| Auth, Storage e Realtime | Controle dos contêineres locais, novas sessões, refresh, upload parcial e verificação de arquivos | Coordenar serviços gerenciados, uploads em voo e multipartes, resíduos físicos, entrega de eventos e renovação de sessões | Não verificada |
| Identidade de gateway | Claims verificadas via PostgREST. Simulação SQL sob authenticator reservada ao operador | Isolar segredo e identidade do pool, impedir conexão arbitrária e injeção de contexto, validar revogação e cache em cada instância | Não verificada |
| Manutenção | supabase_admin para blocos e fixtures, postgres para CLI e auditoria. Diário por época | Operador identificado, janela auditada, segregação de credenciais e trilha protegida fora do domínio de alteração | Não verificada |
| Consistência | Banco único, travas transacionais, duas perdas de conexão e releitura | Cobrir restauração, relógios, failover, réplicas, impedimento de regressão conjunta do estado e do diário e metas de indisponibilidade | Não verificada |
| Reabertura | Um produtor admitido sob licença, três rotas de comprovante, todos os demais caminhos de domínio fora da API | Equivalência dos escritores legítimos, privilégios mínimos, compatibilidade dos clientes e rehomologação específica | Não autorizada |

Nenhum destino hospedado foi consultado. Sem capacidade equivalente confirmada, a estratégia C continua condicionada e o corte externo permanece NO-GO.

## Ressalvas técnicas

1. **Manutenção entre os blocos.** O pre-request restringe UIDs REST em 45 somente durante a bateria histórica. Cadastro, login, fluxos de serviço e SQL de fixture dependiam do isolamento externo. A conta responsável pelos cenários preparou dados sintéticos e retirou um membro de teste para verificar revogação. Nenhum papel foi restaurado para forçar acesso a comprovante. As exceções estão em corte, regress, fixtures, witness, audit17 e no diário.
2. **Confiança elevada.** As funções internas de admissão e guarda são SECURITY DEFINER do mantenedor no clone, com caminho fixo. db1_exec é um papel privado. Os privilégios históricos continuam no catálogo, inclusive os acessíveis por SET ROLE. A guarda admite efeitos derivados do depósito em dois schemas durante sua passagem. Novos objetos, gatilhos ou chamadas encadeadas exigem nova inspeção. Não há garantia diante de comprometimento do operador, do pool ou das credenciais técnicas.
3. **Amplitude.** O inventário incorpora contratos estáticos, ACLs e cadeias potenciais. Uma negativa de rota não prova o comportamento do corpo individual. Não se testou cada combinação de papel, parâmetro, tipo de DML e sobrecarga. O ensaio do pool usou o pool real do PostgREST e conexões de teste com o mesmo papel. Não havia proxy gerenciado externo.
4. **Continuidade.** Consulta independente e terminal foram exercitados em PLAT-02. A fachada não disponibiliza equivalentes para todos os fluxos de combate, equipamento, 6B, painel, compra ou pagamento. Esses escritores ficam bloqueados. Não há validação de disponibilidade contínua durante os prefixos. Na indisponibilidade, preservar incerteza e impedir atualização normal.
5. **Medição.** Os tempos representam uma execução em máquina local. Espera de 223 ms não é limite superior. O prazo experimental de 15 minutos não estabelece política definitiva. O ensaio de perda após a confirmação descarta a resposta em intermediário local. Nenhum teste demonstrou restauração integral ou perda simultânea de banco e diário.

## Ocorrências e limpeza

- A primeira execução de security12 saiu com código 1 ao comparar tokens em renovação imediata. A cópia de laboratório passou a aguardar 1.250 ms antes do refresh. A mesma asserção passou, seguida pelos nove casos restantes. A causa precisa não foi isolada. Ambos os registros estão em `suite`.
- O SDK histórico enviou perfil public. A primeira expectativa admitia apenas rotas ausentes. O servidor recusou o perfil por 406/PGRST106. A evidência parcial foi preservada em `runs.incidentsInitial`. Após fechamento explícito, o teste passou a reconhecer também esse par específico e repetiu a série, inclusive conferência de dados. Não houve ajuste na política do servidor.
- A primeira consulta ampliada tentou obter trava de linha em transação somente leitura. A extração final lê o estado diretamente. O teste de encerramento com conexão independente executou a leitura sob trava. O verificador de rede inicialmente esperava uma rede no intermediário. A topologia confirmada inclui a rede interna e a frontal. A checagem final exige ambas.
- A conferência final encontrou cinco sessões sintéticas. Logout zerou todas, sem remoção SQL de sessões. O Storage terminou sem metadados de objetos ou arquivos físicos. Seis contêineres sem OOM nem reinício automático foram removidos por ID, seguidos das duas redes próprias. PostgREST saiu com 255 na parada solicitada e os demais com zero. Nenhuma inferência de encerramento gracioso a partir de 255.
- A comparação posterior confirmou as listas anteriores de dois contêineres, quatro redes, 45 volumes e dez imagens. O comando de parada do Docker Desktop excedeu 50 segundos. A verificação posterior encontrou o aplicativo e seu backend encerrados, sem parada forçada. Sete portas livres. O descarte da pasta privada verificou caminho absoluto, ausência de links, cópias e hashes. Não foram removidos recursos preexistentes.

A [evidência](17-evidencias.json) registra também digests de imagens, versões, marcas UTC, diferenças de catálogo, respostas e tempos. O orquestrador consolidado foi validado por sintaxe. Os componentes foram executados em etapas, sem segundo ciclo integral do orquestrador.

## Decisão remanescente

Pode-se solicitar DEP-03B.2 separadamente. B04–B12, DEP-03B.2, DEP-03C e DEP-04–06 não foram iniciados. Permanecem as falhas D03.5 e D03.7, cinco inconclusivos e a exigência de rehomologação dos 19 grupos. Sem alteração de versão, instaladores, atualizador, contratos materiais ou regras de domínio. Produção, implantação, publicação, distribuição, ativação e reabertura permanecem **NO-GO**.
