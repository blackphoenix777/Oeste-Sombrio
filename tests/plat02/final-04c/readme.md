# FINAL-04C • Cache e preparação local

**Perda reproduzida e corrigida no navegador.** Ver [comparação anterior](before.json), [reteste](after.json), [conferência dos insumos](audit.json), [resumo](evidence.json) e [decisão operacional](../../../database/plat02-stash/final-04c/plano.md).

## Diagnóstico

`dist/js/config.js` define `oesteSombrioFicha_v1` e 400 ms. A busca no frontend encontra os três acessos diretos em `storage.js`. O único leitor do produto, `loadFromStorage` (1083), aplicaria o estado, mas não tem chamada no frontend distribuído. A leitura final com origem vazia no registro é da sonda. Não há oferta de recuperação automática dessa chave, que é comum à origem e não garante autoria.

Em `main.js` a ficha já ouve input e change (57–58) quando o ajuste do campo de equipamentos emite input. A inicialização anterior deixou o evento subir ao formulário. `scheduleSave` (1063) cancela o timer anterior e captura visita, ficha, editor, arquivo e conta. Se continuam iguais, o timer chama `saveToStorage`, salvo bloqueio do jogador. O formulário vazio sem vínculo é um estado gravável. A linha 1027 o serializou sobre a única cópia. A falha independe de atualização do aplicativo.

| Execução | Observação antes dos módulos | Evento e consequência observada |
|---|---|---|
| Base, valor semeado | Nome e notas presentes em 23 ms | input sintético em 536 ms, agenda em 538, load em 555, dispara em 941, setItem vazio em 944 |
| Base, edição real | Nome e notas recém-gravados presentes em 22 ms | Timer disparou em 896 ms, escrita vazia em 898. Nenhum arquivo ou rascunho |
| Correção, ambos | Mesmo conteúdo de cada preparação | Evento ainda chega ao campo, sem propagação ao formulário. Zero escrita ou remoção na abertura e dois pares de hashes idênticos |

Alteração única em `main.js`, evento de inicialização sem `bubbles`. O ajuste direto de altura de `equipment.js` e o ouvinte do campo em `inventoryUI.js` continuam recebendo o evento. Permanecem as entradas de edição e outros disparos de interface. Edição real após a correção voltou a agendar e gravou inclusive as notas em 3202 ms. Não se infere do Chrome a cronologia exata do WebView instalado na rodada anterior. A hipótese de perda por troca de perfil, leitura prematura ou limpeza voluntária não explica a escrita observada aqui.

## Documentos e recuperação

- O cache preservado não aparece sozinho no formulário. `clearForm` (1182) remove a chave fora de snapshot, mesa e editor do Xerife. Limpeza confirmada em `modal.js`, nova ficha e abertura de outro documento podem removê-la intencionalmente. Apagar campos e salvar continua permitido. A correção não recupera uma sobrescrita anterior nem atribui o cache a uma conta.
- `homeScreen.js`, `openCharacter` (394), verifica sessão e autor quando indicado, recusa vinculado, limpa e aplica o JSON escolhido. Arquivo local tem nome e metadados. No Chrome usou o mecanismo de arquivo em localStorage, no desktop a persistência Rust é separada. O fluxo de criação habitual pede nome e cria arquivo. A sonda abriu também o editor sem arquivo por chamada direta, para medir o risco quando só há cache.
- `sheetRevision.js` ancora conta, mesa, UUID e criação com precisão de microssegundos. `saveLinkedDraft` (980) separa visita e identidade em `oeste.rascunho.<conta>.<mesa>.<ficha ou criacao>.<id do rascunho>`. Grava estado e base quando disponível. Na abertura com origem, o último componente inclui criação e UUID de visita. Sem origem, um identificador aleatório sozinho não autoriza recuperação. O editor do Xerife tem chave própria. A gravação vinculada só descarta a cópia correspondente após confirmação e persistência. Logout encerra contexto e cancela o timer. Em A → B → A o executor reteve a chave exata de A, conferiu a mesma criação e aplicou a cópia explicitamente em leitura. A recriação em outro microssegundo falhou na comparação e na releitura de origem. Isto demonstra recuperação assistida e separação lógica, sem prometer tela de restauração ou sigilo entre contas no mesmo perfil.
- Edição antes do timer pode existir apenas em memória. A barreira recusou timer e promessa em curso (WRITING), falha de quota (LOCAL_SAVE) e novas escritas durante a entrega. O teste de quota verifica a cópia anterior e a repetição após normalizar armazenamento. `authUI.js` tenta persistir o documento nomeado no logout. Concluir e conferir o salvamento antes de fechar ou trocar de conta.

## Reprodução offline em Windows

Node 24.24.0, playwright-core 1.62.1 já disponível na resolução do Node e Chrome local 159.0.8154.112. CHROME_PATH opcional para o executável existente. Rodar da raiz na revisão documentada em PowerShell 7. Usar sessão descartável e pasta privada nova, fora do repositório.

```powershell
$t = (Resolve-Path tests/plat02/final-04c).Path
node "$t/verify.cjs"
$id = 'os4c-' + [guid]::NewGuid().ToString('N').Substring(0,12)
$lab = Join-Path $env:LOCALAPPDATA "Temp\$id"
New-Item -ItemType Directory -Path $lab -ErrorAction Stop | Out-Null
[IO.File]::WriteAllText("$lab/owner",$id)
$env:TEMP = $env:TMP = $lab
node "$t/baseline.cjs" $lab
if ($LASTEXITCODE) { throw 'base' }
Push-Location "$lab/baseline"
try {
  node "$t/cache.cjs" $lab
  # Esperar código 1 e startup changed generic cache com dois setItem vazios.
  node "$t/persist.cjs" $lab --current
} finally { Pop-Location }
node "$t/cache.cjs" $lab
node "$t/persist.cjs" $lab --current
node tests/plat02/final-03a-2/check.cjs
node tests/plat02/final-03c/before.cjs
node tests/plat02/final-03c/late.cjs
node tests/plat02/final-03c/safety.cjs
```

Conferir cada saída. Exceto a regressão anterior, esperar código zero nessa sequência. `verify.cjs` verifica o material arquivado sem abrir o Chrome. `baseline.cjs` materializa só o frontend e os dois testes históricos necessários, com a versão anterior de main.js. O teste usa servidor em loopback e perfil novo por versão. Dentro de cada execução mantém origem e perfil entre fechamentos completos. Mede desde a página vazia e antes dos módulos até dois intervalos de debounce após load. CSP e filtro de requisições restringem a página. Configuração de Supabase vazia, sessão e respostas sintéticas. A criação automatiza nome e conclusão do modal de perícias. A falha de quota e a espera da promessa são controladas. Ao fim, conferir encerramento, caminho absoluto, marcador e ausência de links antes de descartar exclusivamente a pasta criada.

## Outros resultados e limites

- FINAL-03A.2 passou 37/37 antes e depois, incluindo F02, revisão, respostas tardias e troca de visita. Os [54 controles integrados anteriores](../final-03a-2/relatorio.md) ficam históricos, inclusive a leitura independente do banco após recriação tradicional e avulsa. Nenhuma repetição de SQL.
- Os três testes FINAL-03C acima passaram. `tests/plat03/safety.cjs` antigo ainda espera texto inglês em vez de WRITING. `tests/plat03/persistence.cjs` original perdeu a conexão com Chrome duas vezes, inconclusivo. `persist.cjs` troca o transporte por Playwright no processo. Sem `--current` o cenário antigo falha na primeira entrega tanto antes quanto depois. Falta origem da visita, autoria, mesa e criação no retorno da ficha. Com `--current` são ajustados apenas dados e interfaces simuladas em memória, incluindo contexto do NPC e RPC de comparação. As 16 verificações originais passam nas duas revisões. Não mede a execução da RPC no servidor. A página histórica nem importa main.js.
- A [retomada instalada](../final-04b-retomada/readme.md) precede a correção. Nesta rodada não houve WebView, instalador, banco, acesso externo, tag, publicação ou mudança de infraestrutura. Renovar as provas de pacote indicadas no plano antes de distribuir.
