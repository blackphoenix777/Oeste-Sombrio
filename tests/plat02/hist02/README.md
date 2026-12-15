# HIST-02 • Reprodução local

Roteiros do ensaio de 15/12/2026. Use apenas sob autorização, em pasta descartável vazia, fora do Git. O código de produto e as fontes de SQL pertencem ao checkout indicado por PLAT02_ROOT. O identificador desta rodada é fixo nos roteiros, portanto nunca reutilize uma pasta, rede ou recurso existente. A cópia documental de env.cjs tem uma verificação adicional de diretório antes da inicialização. A montagem das partes de teste foi reunida em montar.cjs. Não use o inicializador genérico da base auxiliar.

## Pré-condições

1. Confira árvore, branch, limpeza, commits, imagens e RAM antes de iniciar. Use Windows, Docker Desktop no pipe local desktop-linux, Node com fetch e WebSocket, pg 8.16.3 em cache, Chrome e playwright-core locais. Garanta que NODE_PATH resolva playwright-core. Não instale binários ou baixe imagens. Desative variáveis de conexão herdadas e use NO_PROXY=127.0.0.1,localhost. As portas TCP 56381–56385 e 56999 devem estar livres.
2. Na raiz da worktree execute `node tests/plat02/hist02/ver12.cjs`. O verificador fixa os blobs de cb7cca8, confere os sete manifestos nas revisões registradas e calcula os quinze hashes antes de abrir o banco. O teste histórico de RLS precisa dos bytes CRLF preservados para conferir o manifesto. Não ajuste os arquivos de origem para passar.
3. Defina PLAT02_ROOT como o caminho absoluto dessa raiz. Crie em F uma pasta nova com o nome do identificador de env.cjs, ACL exclusiva do usuário e SYSTEM, subpasta tmp para TEMP e TMP. Copie para lá apenas os .cjs e .txt desta pasta de testes. Entre na cópia, instale ali somente pg pelo cache com `npm install --prefix . --offline --ignore-scripts --no-audit --no-fund pg@8.16.3`. Nunca exporte .actors, .lab-local ou prior.json.

## Ordem do ensaio

Execute uma linha por vez. Pare na primeira divergência. Aguarde a prontidão real de cada serviço antes de avançar. Confira o rótulo suite, a rede interna e o vínculo exclusivo do encaminhador com 127.0.0.1. Só ele participa também da rede de frente. Não use a CLI vinculada a projetos.

```powershell
node inventory.cjs before
node env.cjs init
# PostgreSQL saudável
node peer.cjs
node services.cjs one
# Auth em 56382/health e slot temporário wal2json confirmado
node services.cjs two
node storage.cjs
# Storage em 56385/status
node services.cjs three
# Aguarde o tenant local e os esquemas de Auth e Storage
node hist.cjs boot
node hist.cjs base
node hist.cjs gates
node hist.cjs candidates
node "$env:PLAT02_ROOT/tests/plat02/c/montar.cjs"
node montar.cjs
node security12.cjs security12
node objects12.cjs objects12
node privacy12.cjs privacy12
node com2112.cjs com2112
node real.cjs
node ret.cjs ret
node rev.cjs rev
node absent.cjs absent
node boundary12.cjs boundary12
```

O argumento de cada caso seleciona a massa e o nome de evidência. O montador de C fornece pg, rtNeg e real. O montador daqui usa base e fim do E2E-01, carrega apenas ret, rev e absent da interface e reutiliza gateway e rt. Execute em série, com memória suficiente. Nenhum instalador participa. O login e a renovação usam contas sintéticas do GoTrue. A preparação administrativa das massas fica separada das chamadas sob teste.

## Encerramento

Confira as saídas e exporte somente os campos sanitizados indicados em 12-evidencias.json. Execute `node clean.cjs` dentro da cópia para conferir rótulos, IDs, redes, ausência de montagens externas, sessões e objetos. A parada espera a saída dos serviços sem prazo de força. Compare `node inventory.cjs after` com a captura inicial. Conserve apenas o resumo de clean.json. Em execução parcial, inspecione individualmente o estado dos recursos exclusivos antes da limpeza. Não continue pelo diário de uma execução interrompida.

Saia da pasta. Confirme ausência de ouvintes, processos do ensaio, vínculos e pontos de nova análise. Verifique o caminho absoluto da pasta exclusiva antes de removê-la, inclusive os segredos temporários. Confira novamente o Git. Não use prune nem remova volumes preexistentes.
