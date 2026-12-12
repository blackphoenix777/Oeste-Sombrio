# COM-21 — Correção final de procedência

**Parecer de 09/12/2026.** A proposta local fecha, por inspeção, a criação por salvamento comum da segunda foice e estende a mesma regra ao inventário transferível. **COM-21 PARCIAL — PENDÊNCIA FUNCIONAL OU TÉCNICA.** A edição do dinheiro com a revisão atual ainda permite recompor o valor de uma compra. Produtos fabricados por um fluxo exclusivamente local também carecem de comprovação da origem em mesa aderente. A COM-22 não foi iniciada. Nenhum destes achados depende de automatizar uma arma sobrenatural.

## Escopo efetivo

O controlador aceita oferecer qualquer linha identificada de `inventoryItems` que o Xerife tenha reconhecido ou que possua origem registrada. Não há lista de categorias na transferência. O gatilho de procedência passa a examinar a coleção pelo mesmo critério, inclusive quando um salvamento muda grupo ou lista. Dados que não pertencem à coleção, como o texto descritivo de equipamentos, não adquirem uma identidade transferível por esse caminho.

| Origem ou alteração | Tratamento na proposta |
|---|---|
| Catálogo oficial | Mantida a assinatura histórica de `adquirir_arma_catalogo`. A proposta contém os 641 modelos e variantes das 26 listas de `dist/data/equip/catalog-index.json`. O servidor resolve grupo, lista, atributos e preço, atribui o UUID e registra aquisição, quantidade e eventual débito na transação. Inclui armas convencionais, corpo a corpo, armas estranhas, munições, modificações, vestuário, proteção, acessórios, itens comuns e avançados, kits, animais, equipamento de montaria, consumíveis e componentes. Serviços não estão no índice de inventário. |
| Entrega | A entrega pendente do Xerife fornece identidade, ficha, mesa, destinatário, quantidade e características. A inclusão verifica esses dados antes de registrar o equipamento. O envelope também admite itens personalizados. |
| Transferência | Oferta e aceite reutilizam o registro do equipamento. O aceite confere os participantes, a oferta, a versão e as duas fichas bloqueadas em ordem de ID. A origem perde a linha e o destino recebe o mesmo ID. O reenvio conserva o recibo. |
| Salvamento | UPDATE, upsert, gravação integral, edição do inventário e escritores privilegiados chegam à tabela protegida. Novo ID exige registro aplicável ou entrega. ID alheio, retirado ou repetido é recusado. SQL executado por um owner não é, por si, prova de origem. As demais alterações de ficha e as mesas fora da adesão conservam seus contratos. |
| Histórico | Itens já presentes conservam a identidade e podem ser reconhecidos pelo Xerife na própria ficha. Uma ficha avulsa existente pode ser vinculada pelo Xerife sem alterar sua fotografia. Uma importação comum não pode apresentar um inventário arbitrário como aquisição. Nome e igualdade de atributos não vinculam proprietários. |
| Pilhas | Uma aquisição pode criar uma linha com várias unidades. Movimentar a pilha inteira conserva o ID quando não há fusão. A divisão registrada emite um ID para a fração, debita a origem e conserva o total. A fusão verifica características, disponibilidade e versões. O consumo decrementa a quantidade. Uma linha esgotada não pode ser reposta. As operações usam o ledger de equipamento, a mesma transação e reconciliação por UUID. |

**Caso da foice.** A proposta recusa tanto o ID transferido quanto um novo ID sem origem, inclusive com categoria alterada. Comprar outra FOICE do catálogo produz uma identidade independente e um recibo da compra. A suíte prepara as duas recusas, o débito da nova compra, o replay e a conferência simultânea das duas fichas.

## Dinheiro e produtores ainda sem contrato completo

A compra calcula o valor a partir do catálogo do servidor. A ficha ganha uma revisão de dinheiro para detectar fotografias antigas, e um salvamento não pode rearmar o desconto de primeira compra já usado. O cliente mantém a revisão recebida com os dados da ficha.

**Caminho monetário ainda aberto.** Um titular que acabou de reler a ficha pode informar outro saldo com a revisão atual. O banco não conhece a origem desse crédito. O aplicativo também usa o mesmo campo para créditos legítimos pelo trabalho de Profissão e para pagar insumos de fabricação, ambos em `dist/js/cylinder.js`. Proibir toda alteração desse campo eliminaria operações vigentes. O modo de saque gratuito do catálogo já existe e continua disponível.

**Decisão específica do proprietário.** Em mesa aderente, quem pode conceder um ajuste manual de saldo ou autorizar uma aquisição gratuita sem entrega do Xerife? A política atual do cliente não distingue uma concessão legítima de uma reposição do débito pelo próprio titular. A recomendação é distinguir essas concessões dos créditos e débitos de regras já previstas, com comprovação na origem de cada movimento. A escolha define quem poderá distribuir dinheiro e saque. A contabilidade de uma economia nova não faz parte desta proposta.

**Pendência técnica.** O fluxo local de fabricação calcula o teste, o custo e o item no cliente. Um salvamento comum desse resultado não fornece ao servidor prova para emitir uma nova identidade. A entrega autorizada continua disponível. Para aceitar a fabricação diretamente, o contrato precisa vincular o resultado e os materiais à emissão do item. A verificação de espaço em recipiente pelo cliente também continua a exigir confronto com as regras do servidor no laboratório; esta entrega não certifica capacidade de carga. Clones e moldes de instância não foram convertidos em equipamentos de ficha.

## Segurança, arquivos e validação

A proposta reutiliza o schema privado, o registro de titularidade e o ledger de equipamento. As RPCs mantêm o bloqueio da mesa, autenticação, autorização e caminho de busca vazio. A separação entre mesa, ficha e autor permanece nos recibos. As tabelas privadas continuam fora das publicações. Os contratos de 6B Aberto e Secreto e a assinatura de quatro parâmetros de `listar_consequencias_ataque` não foram alterados. [Funções do Supabase](https://supabase.com/docs/guides/database/functions) · [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Changelog](https://supabase.com/changelog.md)

| Arquivos alterados | Responsabilidade |
|---|---|
| `02-proposta-consolidacao.sql` | Proteção de origem e quantidades, emissões pelo catálogo e revisão monetária. |
| `dist/js/catalogModal.js`, `dist/js/inventoryUI.js`, `dist/js/attackReview.js`, `dist/js/storage.js` | Entrada pelo catálogo, movimentação e conciliação de pilhas, consumo e persistência da revisão. |
| `tests/com21-integridade-pg17.cjs` | Foice, famílias transferíveis, pilhas, compra, autoridade, isolamento e concorrência. |
| `01-implementacao-com21.md`, este relatório e `manifesto-sha256.tsv` | Procedimento integrado, parecer e hashes. |

**Testes preparados — NÃO EXECUTADOS.** O modo `--origem-ampliada` inclui uma aquisição e transferência representativa por lista oficial, rejeição de cópias, compra com replay, rollback, divisão, fusão, consumo, salvamento antigo e mudança de titularidade. Com `--concorrencia`, duas sessões disputam o aceite. A suíte não foi carregada nem executada. A inspeção não comprova funcionamento de DDL, ACLs efetivas, concorrência ou cliente nativo. [Procedimento único BL-COM-05](01-implementacao-com21.md) · [Manifesto SHA-256](manifesto-sha256.tsv)

Versão pública 1.4.8 e distribuição bloqueada. A validação prática depende de autorização específica para o BL-COM-05.
