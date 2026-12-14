# COM-22A | Fase B — preparação e decisão de implantação

**COM-22A — IMPLANTAÇÃO B INTERROMPIDA**

Em 14/12/2026, a verificação do ambiente começou às 08h24 de Brasília. O motor do Docker Desktop estava indisponível. A preparação local da unidade B e a comparação de integridade foram concluídas. A execução parou antes de criar o laboratório e antes de acessar Produção. **Não houve implantação ou horário de commit. A DEC-09 permanece vigente.**

[Unidade candidata](17-unidade-cli/20261214112618_com22a_b.sql) · [Mapa candidato](17-migracoes-candidatas-b.tsv) · [Evidências sanitizadas](17-evidencias-b.json) · [Manifesto de integridade](17-manifesto-sha256.tsv)

## Impedimento e alcance

O Docker Desktop já estava em `stopping` na primeira leitura, estado também relatado no encerramento da F2. Os dois contextos locais, `desktop-linux` e `default`, responderam HTTP 500 à consulta da versão do servidor. A reinicialização normal do Docker expirou em 100 s durante a parada. O comando de início informou que o Desktop já estava em execução. Às 08h29min05s e às 08h30min49s continuava em `stopping`. Nenhum processo foi encerrado à força. Não houve reinicialização do Windows, alteração de política ou intervenção na distribuição interna do Docker.

A máquina indicou quatro processadores lógicos, carga inicial de 100%, 1.382.728 KiB físicos livres de 8.273.864 KiB, memória virtual livre de 6.534.096 KiB e 763 MiB de paginação em uso dos 8.192 MiB alocados. Espaço livre aproximado de 23,0 GiB em C e 55,4 GiB em F. Houve leitura de 872.416 KiB físicos livres. Esses dados não estabelecem a causa da falha do Docker.

O inventário local não identificou outro ambiente pronto para os serviços necessários. A única distribuição WSL listada foi a do Docker Desktop. Sem um motor operacional, não foi possível conferir wal2json no servidor, iniciar PostgreSQL lógico, Auth, PostgREST e Realtime reais ou exercer o rollback obrigatório. A disponibilidade de wal2json permanece indeterminada. O diagnóstico do motor não demonstra ausência do plugin.

O risco de clientes antigos foi expressamente aceito. O impedimento foi técnico. O requisito de laboratório impediu prosseguir para consultas, backup ou simulação no projeto `jxxhdqoyblykqiiyptsp`. Nenhum contato com a Homologação remota. As referências de Produção abaixo vêm exclusivamente do relatório 16.

## Unidade e conciliação

Base local verificada `b2dbc5a477c01cb8d430b6358686b8b4e7700048`. CLI Supabase 3.4.0. Conferidas versão e ajudas de `migration new`, `migration list`, `db query` e `db push`. A CLI gerou `20261214112618_com22a_b.sql` com `migration new com22a_b` em diretório isolado. O timestamp é posterior a `20261214025824`. A proposta datada de 13/12 foi preservada.

| Material | Bytes | SHA-256 |
|---|---:|---|
| `implantacao/20261213155405_com22a_b.sql` | 2.840 | `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560` |
| `17-unidade-cli/20261214112618_com22a_b.sql` | 2.867 | `b1a4d0f5ce3a9eb379e9250b3a39cc04a31f3337394ae539d507fc8cfbe09035` |
| Fonte reconstruída pela inversão | 2.840 | `7d21824c601a102c2e7a492459ad3366e5a076821f3373aec6181210a7b56560` |

Substituição do BEGIN externo por `set local com22a.fase='B-corte-aprovado';` e retirada do COMMIT externo para que a CLI controle a transação com o histórico. Inversão idêntica byte a byte. Não executar em autocommit. Os limites locais de 3 s e 30 s e o caminho pg_catalog foram preservados. O marcador não comprova aprovação do laboratório.

O bloco manteve as verificações de identidade, dos cinco gatilhos diferíveis e dos dois de agrupamento, da tabela privada de revisão, dos dois sinais, da presença de fichas, de publicação por esquema e de publicações alternativas. Manteve a comparação posterior das demais relações e das opções. Único DDL persistente previsto, `ALTER PUBLICATION supabase_realtime DROP TABLE public.fichas`. Nenhuma edição de tabela, índice, constraint, gatilho, ACL, RLS ou replica identity na unidade. As guardas e o resultado persistente ainda exigem execução real.

As 16 entradas do manifesto 16 foram reconferidas. O mapa anterior tem SHA-256 `670749bdbad442a793c377cd2b5d7d28b96683b5a06a9496b367929ae0536ef1`. Foram conferidos os 36 blobs oficiais, as duas unidades F e a candidata B. As nove diferenças de timestamps ficaram nas posições 20–28 apenas nas cópias operacionais. A, F1 e F2 permanecem nas posições 36, 37 e 38. O arquivo de 39 linhas de dados é uma **projeção local** com SHA-256 `a98a28f21037b9851f2dac1b3deac865d19e36f0016d66c244e2e6897c7b2927`. Sua posição 39 ainda não tem registro ou hash de comandos. Não existe agregado de 39 entradas comprovado nesta execução.

## Referência anterior e alcance da prova

O relatório 16 registrou 38 entradas com agregado `8a27d237264cc49c54f216d7bb77dc1ccb5f80d4c4a3296cee05621499dac773`. As dez relações de `supabase_realtime` então observadas foram eventos_mesa, fichas, itens_entregues_pendentes, mesa_6b_aberto, mesa_6b_instancia, mesa_combate_sinais, mesa_mapa_sinais, mesa_token_status, mesa_tokens e mesas. A publicação alternativa era `supabase_realtime_messages_publication` sobre `realtime.messages`. O estado pretendido exclui somente fichas da primeira lista. Não foi produzida uma fotografia posterior a B.

As evidências anteriores da fase A e da F compreendem quatro políticas de fichas, oito gatilhos, três funções privadas, seis contratos públicos, dois caminhos protegidos e quinze concessões diretas. Não se atribui à candidata B a preservação operacional desses itens sem ensaio.

- [S20 no relatório 06](06-homologacao-integrada.md) reproduziu o DELETE histórico. Após o corte em laboratório, os controles finais alcançaram 48 entregas positivas e nenhum evento direto de ficha foi observado nas janelas estudadas. Os canais específicos sem confirmação válida da extensão foram distinguidos dos canais de esquema e controle funcionais.
- [I10 e I11 no relatório 07](07-consolidacao-e-preparacao.md) documentaram atualização por sinal e releitura, canais já abertos e novos, sincronização em paralelo e reentrada. A experiência anterior mostra por que um socket conectado ou uma resposta SUBSCRIBED isolada não basta. Essa evidência não exercita a unidade nova sobre a sequência 38 → 39.
- O diagnóstico 08, as implantações 09, 15 e 16, a preparação 10, a publicação 12 e a homologação 14 forneceram as referências de estado, recuperação, compatibilidade e transação. A falha controlada no registro da B ainda precisa ser demonstrada no laboratório.
- A 1.4.8 depende da entrega direta, a 1.4.9 pode sincronizar parcialmente e a 1.4.10 tem evidência prévia de compatibilidade. Não se infere adoção integral. Clientes anteriores não têm garantia integral. O manifesto exclusivo NSIS não oferece automaticamente a 1.4.10 para MSI ou tipo desconhecido. Nenhum cliente foi executado ou atualizado.

## Matriz PB01–PB20

| ID | Critério | Resultado | Evidência ou motivo |
|---|---|---|---|
| PB01 | Integridade da proposta histórica | APROVADO | Tamanho e hash exatos, fonte preservada |
| PB02 | Nova unidade operacional | APROVADO | Gerada pela CLI, posterior a F2, inversão exata e conferência estática |
| PB03 | Guardas e atomicidade em laboratório | NÃO EXECUTADO | Motor indisponível, sem falha controlada ou aplicação |
| PB04 | Privacidade em laboratório | NÃO EXECUTADO | Sem serviços e canais reais nesta rodada |
| PB05 | Compatibilidade focalizada da 1.4.10 | NÃO EXECUTADO | I10 e I11 permanecem evidências anteriores |
| PB06 | Identidade do destino | NÃO EXECUTADO | Nenhuma conexão ao projeto |
| PB07 | Pré-condições e catálogo | NÃO EXECUTADO | Exigência de laboratório pendente |
| PB08 | Backup protegido | NÃO EXECUTADO | Nenhuma nova captura remota |
| PB09 | Recuperação focalizada | NÃO EXECUTADO | Sem nova captura ou clone |
| PB10 | Histórico inicial de 38 entradas | NÃO EXECUTADO | Mapa local verificado, sem nova leitura remota |
| PB11 | Dry-run exclusivo B | NÃO EXECUTADO | Nenhuma simulação em Produção |
| PB12 | Implantação transacional | NÃO EXECUTADO | Nenhuma transação de implantação iniciada |
| PB13 | Histórico final de 39 entradas | NÃO EXECUTADO | Somente mapa candidato |
| PB14 | Remoção exclusiva de public.fichas | NÃO EXECUTADO | DDL não aplicado |
| PB15 | Preservação das nove relações | NÃO EXECUTADO | Sem comparação após corte |
| PB16 | Privacidade no Realtime gerenciado | NÃO EXECUTADO | Nenhuma inscrição de teste |
| PB17 | Sinais e releituras autorizadas | NÃO EXECUTADO | Nenhuma operação sintética |
| PB18 | Preservação de A, F1 e F2 | NÃO EXECUTADO | Sem catálogo pós-B |
| PB19 | Limpeza e preservação dos dados | INCONCLUSIVO | Área local removida, nenhum recurso remoto criado. Sem capturas para comparar os dados |
| PB20 | Encerramento técnico da DEC-09 | NÃO EXECUTADO | Permanecem pendentes as provas essenciais |

## Encerramento e retomada

A área temporária exclusiva foi removida após a reconferência dos 39 arquivos. Não houve criação de rede, contêiner, banco sintético, conta, sessão, ficha, vínculo, mesa ou objeto de Storage. Os backups anteriores estão preservados. Nenhuma transação remota a reverter. Não se usou repair nem se republicou qualquer relação. As 36 migrações oficiais e as unidades F ficaram intactas. Versão pública 1.4.10, tag, instalação e artefatos preservados. Nenhum envio ao GitHub.

A retomada exige motor local operacional, conferência de wal2json e serviços reais com dados sintéticos. Revalidar os hashes antes do ensaio. Provocar falha apenas no registro da B em laboratório, confirmar rollback para 38 com as dez relações e, em seguida, verificar uma aplicação para 39. Medir INSERT, UPDATE e DELETE com titular, Xerife, jogador, externo, ex-Xerife, removido e anônimo. Manter canais anteriores, criar novos, renovar sessão, reconectar e reinscrever, distinguindo falha de extensão, desconexão e silêncio em transporte comprovado. Registrar intervalos, controles positivos, sinais sem dados privados, releitura autorizada, perda de autoridade, lista, ficha aberta, titular e revisão agrupada.

Só após essas provas cabe refazer o corte de referência em Produção, o backup protegido em C e F com recuperação isolada, os controles de canal pré-corte e a simulação exclusiva da unidade. A eventual implantação exige confirmação do histórico e dos comandos observados em laboratório, das nove relações e da publicação alternativa, com verificação gerenciada posterior e limpeza identificada. Não há autorização residual após esta entrega.

DEC-08 preservada. DEC-09 continua restrita ao UUID e aos metadados de DELETE de `public.fichas`. Os riscos históricos de identificadores de entregas pendentes e de chaves de mesas e sinais excluídos são distintos. Sem recomendação de encerramento da DEC-09 ou consolidação da COM-22A. PLAT-02 não iniciada.

Foram consultados o [changelog do Supabase](https://supabase.com/changelog.md), a [mudança da CLI v3](https://supabase.com/changelog/supabase-cli-v3), [Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes), [migrações](https://supabase.com/docs/guides/deployment/database-migrations), a [referência de db push](https://supabase.com/docs/reference/cli/supabase-db-push) e [backups](https://supabase.com/docs/guides/platform/backups).
