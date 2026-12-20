# PLAT-02 · FINAL-03A.2

Recomendar somente testes do aplicativo na FINAL-03B, mediante autorização. Sem aprovação de interface ou de implantação.

Entrada cae09844f9d1e9e8e34635eff8a62b53a85b27e8, produto c6f76913581b92f3a04450cc6433aeca9a7c5731. O ensaio-2.json registra raw dos arquivos locais e lf para os blobs do produto. homeScreen.js usa CRLF local. SQL anterior inalterado, inclusive b6a16f214022d0020cefbdb3bf14070034c815f6.

## Contrato e efeitos

- sheetRevision.js separa sheetOrigin e sameCreation (conta, mesa, UUID e created_at) de updated_at. instantKey usa segundos com fuso e seis dígitos de fração. latestSheet exige a criação antes de mesclar. writeSheet filtra criação e revisão no PATCH, rejeita colunas de identidade no corpo e mantém x-plat02-revision. confirmedSheet confere a resposta. confirmedInsert exige carimbo válido do servidor.
- mesaScreen.js mantém a origem na visita, formulário, fila e painel. loadPlayerSheetForMesa e o polling conferem a criação. A projeção protegida em stash.js, sheetRow, não fornece created_at. applyStashSnapshot não atribui a ela a identidade do rascunho. O salvamento sempre volta à origem verificada na abertura. homeScreen.js, createNewCharacter, conserva a identidade do esqueleto e só promove INSERT confirmado. A Home exclusivamente local continua sem requisito de data remota.
- storage.js, saveLinkedDraft e saveToStorage, e characterManager.js, saveCharacterFile, permanecem intactos. A chave de rascunho inclui conta e um sufixo da criação e da visita. O conflito conserva o rascunho. archiveConflict verifica a persistência de uma cópia separada ao sair com consentimento. Não há importação automática de arquivos da Home ou de rascunhos legados. Nenhum novo painel de recuperação. A barreira de gravação não recebe sucesso fictício. A prova usa armazenamento em memória e respostas simuladas dos diálogos.
- saveCustomNpcToSupabase mantém insertId da criação incerta e consulta só o UUID do titular sem mesa. Mesmo encontrando modelo compatível, não adota a identidade nem repete a mutação. Requer conferência na lista e reabertura. A identidade de origem acompanha o editor, o cache por conta e a cópia intencional.

## Evidências

| Recorte | Resultado |
|---|---|
| Histórico FINAL-02 na entrada | APROVADO 34/34, em memória com módulos dos blobs de entrada |
| Mesmo comando histórico no produto novo | REPROVADO por incompatibilidade de fixtures, 7 OK e 6 falhas. Caso 14 inconclusivo aguardando PATCH que não sai, 20 seguintes não executados. Código 1. |
| check.cjs desta pasta | APROVADO 37/37. Fixtures incluem carimbo e origem. Mantidos os 33 primeiros objetivos. O caso 34 antigo exigia um segundo INSERT após UUID divergente. Agora exige uma leitura e apenas um INSERT. Três casos extras cobrem microssegundos, origem ausente, mesma revisão em outra criação e resposta de visita anterior. |
| ensaio-1.json | REPROVADO 46/47. Comparação estrita direta de arrays da VM e do host falhou na remoção com HTTP 200. |
| ensaio-2.json | APROVADO 54/54 nos bytes finais, 160 requisições incluindo prontidão. |

Os seis erros da suíte antiga ocorreram nos casos 6 e 9–13. As fichas simuladas não oferecem created_at nem origem na visita. A cópia complementar está isolada nesta pasta. Não liberar edição sem esses dados para atender ao simulador. A verificação de sintaxe dos módulos ES usa node --input-type=module --check por stdin. node --check direto nos .js interpretava o pacote como CommonJS. Os .cjs foram verificados diretamente.

No ensaio 2, os campos identity[].before e after são SHA-256 da leitura SQL independente dos campos da ficha, incluindo documento completo, carimbos e nome. A e B usam o mesmo UUID e carimbos diferentes. Nos dois rebase da entrada houve alteração indevida. Agora a leitura não encontra A, não há PATCH de A e B fica idêntica. A abertura posterior grava uma linha em B sem apagar o rascunho de A. Nos casos intervalo, o transporte segura o PATCH de A, outra sessão confirma DELETE e INSERT e a auditoria lê B antes da liberação. São zero linhas, seguidas de uma linha na edição nova. Os casos ausente confirmam exclusão sem recriação. Cada saída conserva o original e a cópia do conflito. Em avulsa o editor é o de modelo remoto.

Em remocao-parcial e remocao, a comparação direta dos objetos de ambientes diferentes continua falsa. A comparação estrutural no host após structuredClone e a igualdade jsonb no PostgreSQL são verdadeiras, uma linha por etapa, revisão nova, quantidades de entradas 2 → 1 → 0. A edição após aquisição preservou o inventário e os demais campos.

Em models, descarte pelo adaptador após HTTP 201, sem interrupção física. Existente, excluído e recriado resultaram somente em GET de fichas na retomada. O SQL confirmou a quantidade de fichas e a identidade do recurso. A criação normal, edição e cópia nova funcionaram. Em custody, uma unidade med em estoque durante a pausa e uma no destinatário após retirada em mesa ativa. F01 e L01 repetidos no recorte de foco.cjs da FINAL-03A.1. A corrida SQL de NPC, reversibilidade de SQL, RET-01 e 6B integrados completos continuam evidência anterior. Esta rodada não inclui interface gráfica, Auth real, gateway ou CLI.

## Reprodução local sob autorização própria

Na raiz, Node 24, pg 8.16.3 do host, PowerShell 7. Para a suíte leve, node tests/plat02/final-03a-2/check.cjs. Para a integrada, node tests/plat02/final-03a-2/lab.cjs, preservando stdout JSON em destino inédito. lab.cjs usa a base da FINAL-03A e cache imutável. cases.cjs instala revisao.sql e guarda.sql após o mapa 14, confere cinco gatilhos, RLS e publicação. http.cjs carrega o SDK distribuído e injeta apenas transporte local. cliente.cjs usa a VM de check.cjs e o editor real. As contas e os JWTs são sintéticos.

Foram necessárias duas montagens descartáveis sucessivas porque a primeira já estava encerrada quando foi diagnosticada a falha. Uma reconstrução SQL das 45 posições por montagem. A rede bridge mudou antes do primeiro laboratório em relação ao registro anterior, sem mudança dos grupos de contêineres, imagens ou volumes. Em cada ensaio, inventários antes e depois idênticos, 2 parados, 4 redes, 45 volumes e 12 imagens. Amostras em UTC, MiB disponíveis, compromisso percentual, páginas por segundo e ping em ms ou null. Mínimos de 1328 e 2006 MiB, pico dois contêineres, sem reinício ou OOM. Quatro portas livres, nenhum recurso próprio restante. Desktop iniciado e encerrado normalmente, processos e pipe ausentes ao final.
