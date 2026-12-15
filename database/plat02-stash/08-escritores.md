# PLAT-02 • Escritores e problemas do complemento

Adendo a [06](06-escritores.md) e [07](07-escritores.md). As demais decisões e contratos permanecem em vigor. As chaves abaixo apontam para [08-evidencias.json](08-evidencias.json).

## Capacidade e conservação

Em `cap3`, a mochila atingiu 15 volumes com 75 unidades de 0,2. Para os escritores que entregam solto, o controle usou a rota legítima de movimentação depois da entrega. Para cada um, tentou mover ao recipiente cheio, liberou o volume correspondente, moveu o lote para atingir o limite, rejeitou uma unidade adicional e devolveu o lote ao local solto. A comparação no erro incluiu dados da ficha, contagem de movimentos e contagem de equipamentos da mesa. Não é uma comparação de todas as colunas físicas do banco.

| Escritor | Prova positiva | Excesso e controle |
|---|---|---|
| Compra pessoal | comprar com destino mochila e 75 unidades | Nova unidade recusada no próprio comando |
| Fabricação | pedido e parecer produziram quatro tônicos | Movimento posterior ao limite recusado, lote preservado |
| Recebimento | envio do Xerife e receber pelo identificador da entrega | Destino solto, excesso recusado ao mover |
| Saque | pedido e autorização do Xerife | Lote emitido solto, limite e excesso pelo comando pessoal |
| Depósito e retirada | estoque recebeu e devolveu o lote de 75 pelo mesmo identificador. Outro item voltou solto com mochila cheia | Depósito reduz a ocupação e não é uma escrita de entrada no recipiente. O excesso foi verificado no retorno ao recipiente |
| Movimentação e divisão | parcelas soltas e em recipiente, origem e derivado na separação de sela | Movimento parcial recusado quando cheio. A negativa não criou outro movimento |
| Fusão | estoque recebeu quatro de dez, restaram seis e a fusão restituiu dez à origem | Fusão entre solto e estoque não escolhe recipiente arbitrário. A versão divergente já foi negada em 07, extra |
| Aceite de oferta | segundo titular ofereceu o lote, primeiro aceitou | Entrada solta e limite aplicado ao mover, sem emissão livre |
| Reposição | retirada e reposição da pilha por versão | Movimento da pilha reposta obedeceu ao limite |
| Montaria e equipamento | mount reproduziu a troca explícita de alforje, sela dividida, barda e 25 unidades no alforje | Segunda sela, alforje ocupado, unidade excedente e versão obsoleta recusados. Após retomada foram preservados os itens e o total inicial mais 101 |
| COM-21 | adquirir_arma_catalogo com 75 e operar_equipamento/mover_pilha, inclusive uma unidade e mais 74 | Compra, movimento e divisão excedentes recusados. Preservado o remanescente de uma unidade |

## Compatibilidade e autoria

- `positivo` exercitou os contratos de individual6B.js por SQL com papel authenticated. CONSUMO e ATAQUE, leitura de recibo, versão, repetição, rejeição da rota paralela, sem ativar COM-18. Não houve reprodução da rolagem local integral.
- `hist` e `ccvis` carregaram o módulo inventoryUI.js de cada tag local no Chrome. O adaptador recolheu a projeção de collectInventoryState e submeteu-a ao PostgreSQL com o titular sintético. A projeção corrente com uma nota foi aceita. Carga indevida, omissão do inventário estruturado em favor da forma antiga e fotografia anterior ao depósito foram recusadas por PT409. A pilha conservou seis unidades pessoais e uma no depósito. Não houve conversão silenciosa nem execução de dez instaladores.
- `sess` separou duas conexões de banco. Uma alteração de campo livre já em curso bloqueou a compra concorrente. A versão obsoleta foi recusada, a releitura permitiu compra legítima e o salvamento anterior não apagou o item. Depois da remoção do titular, as duas tentativas de escrita retornaram 42501. O comprovante próprio distinguiu confirmado de desconhecido. O terceiro só obteve desconhecido. Isso não basta para aprovar troca de conta, interface de salvamento nem liberação da PLAT-03.

## Defeito CC-RET-01 • Nível máximo

**Reproduzido e contido, ainda sem suporte integral.** Em cylinder.js, setSkillLevelByKey grava uma caixa booleana para cada face. A conversão de nível 10 produz dois d12. A mesma caixa marcada duas vezes era lida como nível 5. O erro foi observado no DOM das perícias. A função de retreino podia modificar a origem e o período antes da persistência.

O ajuste em OS.retrainSkill verifica antes de escrever se os dois resultados têm faces distintas e controles disponíveis. Combinação irrepresentável retorna falso com aviso, sem consumir semana, alterar origem ou alterar destino. A validação não reduz o teto de regra. A codificação geral ainda não consegue distinguir os níveis 5 e 10. A rodada final registrou a mesma leitura 10 → 5 no conversor e a recusa segura no escritor. Na transição 8 → 9, a origem foi de 1 para 0, as semanas passaram de 2 para 3 e os 0,5 dias permaneceram.

A menor correção integral exige representar a multiplicidade do d12 em coleta, hidratação, projeção de perícias e cálculo no servidor. Preservar as fichas antigas de um d12 como nível 5. Cobrir ida e volta de 9, 10 e 9 com retreino e pagamento, inclusive salvamento concorrente. Não inferir um segundo dado em registros antigos nem escolher uma nova combinação de dados de valor equivalente. Não houve mudança de regra ou de autoridade.

## Ajustes dos roteiros

O cenário de dias fracionários inicialmente tentou alterar o período protegido por UPDATE e recebeu ECONOMIA_SEM_COMANDO. A fração passou a fazer parte da ficha sintética inicial. A compra histórica usou a condição de desconto e revisão efetivas após a rejeição de uma condição incorreta. A primeira expectativa de depósito confundia uma unidade com a pilha inteira. Corrigida para seis mais uma, foi repetida nas dez versões. Nenhuma dessas adaptações relaxou uma guarda do aplicativo.
