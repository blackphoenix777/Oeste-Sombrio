# COM-22A | Encerramento em 14/12/2026

A COM-22A encerra as fases A, F e B. O [mapa consolidado](18-migracoes-consolidadas.tsv) reúne as 39 unidades já aplicadas, com os nomes do repositório, os nomes conciliados, o tamanho, o SHA-256 do conteúdo e o identificador Git de cada arquivo. Esta consolidação é documental. A referência de Produção vem das [evidências da fase B](17-evidencias-b-validada.json).

## Decisões e efeitos

- A [fase A](09-implantacao-fase-a.md) permanece na posição 36. Continuam vigentes as restrições de acesso, a proteção de titularidade e vínculos e a sincronização por revisões agrupadas.
- A fase F está encerrada. A [F1](15-implantacao-f1.md) protegeu dois caminhos de resolução e reduziu de 28 para 18 as concessões diretas no conjunto das seis funções. A [F2](16-implantacao-f2.md) reduziu o total para 15. A entrada atual `entrar_na_mesa_por_codigo(text)` continua a retornar UUID. A legada `entrar_mesa_por_codigo(text)` mantém o retorno JSONB e o acesso administrativo. O proprietário aceitou o risco para eventuais consumidores externos desconhecidos.
- A [fase B](17-implantacao-b.md) foi implantada definitivamente em 14/12/2026, entre 09h30min14s e 09h30min18s de Brasília, com 20/20 critérios aprovados. Somente `public.fichas` saiu de `supabase_realtime`, que passou de dez para nove relações. A tabela e o acesso autorizado por RLS permaneceram disponíveis. As verificações de sinais de combate e mapa e de releitura constam do relatório 17.
- **DEC-09 encerrada** exclusivamente quanto à exposição histórica de UUID e metadados dos eventos DELETE de `public.fichas` pela publicação direta. Os ensaios cobriram janelas limitadas, sem garantia de revogação instantânea em todas as conexões. Permanecem separados os riscos de identificadores de `itens_entregues_pendentes` e de chaves de mesas e sinais excluídos. A **DEC-08 permanece preservada**.

## Rastreabilidade

Os 36 primeiros blobs conservam nomes, ordem e conteúdo. Nas posições 20 a 28, use a coluna de conciliação para interpretar o histórico. A divergência de nomes continua relevante para ferramentas que comparam timestamps. Não reaplicar unidades nem corrigir o histórico automaticamente.

| Posição | Unidade executada e cópia documental | Marcador local |
|---:|---|---|
| 37 | [F1](14-unidades-cli/20261214025821_com22a_f1.sql) | `F1-contratos-e-namespace-revisados` |
| 38 | [F2](14-unidades-cli/20261214025824_com22a_f2.sql) | `F2-revogacao-legada-autorizada` |
| 39 | [B](17-unidade-cli/20261214112618_com22a_b.sql) | `B-corte-aprovado` |

O histórico de 39 entradas tem agregado documental `cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b`. O [mapa do relatório 17](17-migracoes-b.tsv) tem SHA-256 `a98a28f21037b9851f2dac1b3deac865d19e36f0016d66c244e2e6897c7b2927`. São referências distintas. Os comentários de preparação nos SQL fazem parte dos bytes implantados.

O [inventário do Git](18-integridade-git.tsv) mede os blobs sem conversão de fim de linha. Para reproduzir os seis manifestos das séries 12 e 14–17, observe duas particularidades.

1. A [primeira tentativa de B](17-interrupcao-b.md) parou antes de acessar Produção. No [manifesto da interrupção](17-manifesto-interrupcao.tsv), o nome original `17-implantacao-b.md` identifica o conteúdo arquivado em `17-interrupcao-b.md`. O [manifesto definitivo](17-manifesto-sha256.tsv) já distingue os dois registros. O JSON da interrupção preserva os bytes CRLF originais.
2. Os manifestos antigos mediram `tests/rls-table-isolation.sql` e `06-homologacao-integrada.md` no checkout Windows com CRLF. Para essas referências apenas, converter LF em CRLF em memória reproduz os hashes históricos. Os blobs originais continuam intactos.

## Limites aceitos

A [versão pública 1.4.10](12-publicacao-oficial-1410.md) usa sinais e releitura. O aviso aos usuários não comprova adoção integral. A 1.4.8 depende de eventos diretos, a 1.4.9 pode sincronizar parcialmente e a compatibilidade integral de versões anteriores segue sem comprovação. A oferta automática da 1.4.10 contempla apenas NSIS. MSI e instalações de tipo desconhecido ficam fora dessa oferta. O proprietário aceitou essas limitações. Investigar falhas de sincronização pelo cliente e pelos sinais, sem republicar fichas automaticamente.

Continuam sem comprovação a recuperação independente de DPAPI, a recuperação em outra máquina e o RTO de 60 minutos. A consolidação não autoriza nova implantação, publicação ou desenvolvimento. A PLAT-02 depende de autorização própria para implementação.
