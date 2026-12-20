# FINAL-03C.2 · Registro e qualificação do atualizador

O commit funcional c36eb3bf5164d94376aefd187f234e3f409752f2 tem como pai c570029474fe94afebb5115c21f08ebe702172bd. O pai contém as provas da FINAL-03C.1. Seu evidence.json e os oito arquivos em product coincidiram em bytes LF entre disco e blobs das respectivas revisões. Os três módulos update_http, update_origin e update_channel estão na árvore funcional. CLI, runtime e plugin têm versões independentes.

## Reprodução focal em Windows x64

Exige autorização própria. Usar a raiz desta worktree, PowerShell 7, Node 24, ferramentas MSVC, Cargo offline e os dois tarballs oficiais em cache. Conferir dist.integrity (sha512 em base64) de @tauri-apps/cli e @tauri-apps/cli-win32-x64-msvc no registro npm oficial para 2.12.4 contra os pins de sign.cjs antes de repetir. O controle de leitura exige a cópia histórica de release-1410 conferida por hash. Nenhum pacote do jogo é executado. Executar em ambiente sem credenciais de publicação, proxy, opções Node herdadas ou logs de TLS.

```powershell
$c = 'tests/plat02/final-03c-2'
$id = 'os3c2-' + [Guid]::NewGuid().ToString('N').Substring(0,16)
pwsh -NoProfile -File "$c/prepare.ps1" -Id $id
if ($LASTEXITCODE) { throw 'build QA' }
node "$c/sign.cjs" $id
if ($LASTEXITCODE) { throw 'sign' }
node "$c/check.cjs" $id
if ($LASTEXITCODE) { throw 'verifier' }
# Somente com autorização de leitura pública
node --use-system-ca "$c/public.cjs" $id --public-read-only
if ($LASTEXITCODE) { throw 'public' }
```

A pasta fica em LocalAppData/Temp sob o ID aleatório. Não reutilizar entre rodadas. A opção Reuse de prepare.ps1 serve exclusivamente para recompilar o mesmo ensaio após conferir propriedade. Conferir em qualquer saída o pai, nome, marcador owner igual ao ID, ausência de junções e processos próprios em uso. Conservar apenas sign.json, signature-check.json e channel.json revisados e sanitizados. Descartar a pasta exata após a conferência, inclusive em falha. Não arquivar cases.json, chaves ou saídas brutas.

O preparo copia Cargo.lock intacto e usa uma biblioteca de teste com o código de update_http.rs e um módulo filho. A cópia temporária usa rlib, a feature test do Tauri e Common Controls 6. Nenhuma janela ou instalação. O mock alimenta restore_update e o Update::verify de tauri-plugin-updater 2.14.1. A versão local de QA em sign.cjs alimenta assinatura e manifesto, com divergência deliberada de 1.4.12 apenas no negativo. Exemplo sanitizado do teste manual

```powershell
node $tauri signer sign -f $chaveQA --app-version $versaoQA $arquivoInerte
```

O canal usa HTTPS do Node sem cookies ou redirecionamento automático. Antes de cada pedido, a cópia Rust recebe a cadeia em memória, confere initial, matches, asset e follow e exige 302 como configure. O teste não executa o transporte reqwest de ponta a ponta. Limites de 65 s por subprocesso, 15 s por pedido e 64 KiB de manifesto. O HEAD não mede o corpo do pacote. D03.7 em loopback e zero conexões ao destino proibido pertencem à evidência anterior. O teste da política com destinos sintéticos foi executado novamente.

## Procedimento único recomendado para uma futura distribuição autorizada

1. Aprovar revisão, versão local de src-tauri/tauri.conf.json e formato NSIS por usuário. Exigir concordância com Cargo.toml, package.json, tag planejada e nome do pacote. O manifesto remoto nunca fornece a versão para assinar.
2. Fixar a CLI oficial 2.12.4 e seu módulo x64 verificados, em área separada. Conferir o --version do arquivo realmente chamado. Manter createUpdaterArtifacts, requireSignedVersion e a chave pública. Com assinatura em ambiente oficial autorizado, gerar uma vez pelo build automático.

```powershell
node $tauri build --ci -- --offline --locked
```

3. Interromper se faltar o .sig automático. Não recorrer ao fallback sem versão de scripts/build-release.ps1 nem reassinar. Usar os bytes finais e a assinatura correspondente no manifesto de plataforma única windows-x86_64-nsis, com URL exata da tag. Conferir hashes e executar Update::verify com chave pública oficial e versão exigida. Exigir também recusa do mesmo par para outra versão.
4. Bloquear publicação em qualquer divergência de versão, alvo, URL, bytes ou assinatura. Conferir novamente os ativos e a cadeia autorizada na etapa própria. O workflow de rascunho com npm ci e tauri-action@v0 não fixa por si só a CLI ensaiada. A geração automática 2.12.4 consta nas notas oficiais desde 2.12.0 e ainda exige prova no build real.

Notas oficiais em https://v2.tauri.app/release/@tauri-apps/cli/ e https://v2.tauri.app/reference/cli/#signer-sign .

## Resultado desta rodada

O manifesto público de 20/12/2026 coincidiu em SHA-256 com o JSON definitivo de 1.4.10 e a assinatura embutida coincidiu com a histórica. Os cinco destinos passaram. O tamanho declarado por HEAD coincidiu com os 5.665.991 bytes da cópia local. A verificação de integridade e ausência da versão no pacote histórico usa o arquivo local qualificado. Não há atestação dos bytes hoje na CDN. O controle histórico foi recusado com MissingSignedVersion, independentemente dos redirecionamentos.

O teste manual passou com versão de QA 1.4.11. O negativo de assinatura inválida usa codificação inválida. Conteúdo alterado e truncado com assinatura bem formada exercitam também as recusas Minisign. A elegibilidade NSIS, a instalação e a reabertura reais continuam pendentes, assim como a sequência assistida inicial por máquina e a prova da próxima atualização automática.

O primeiro executável de teste parou com 0xc0000139. A primeira tentativa de declarar Common Controls falhou com LNK1181 por aspas no argumento. O verificador recompilado com o argumento corrigido executou as asserções. Antes do primeiro contato público o processo de política ultrapassou 15 s, inclusive em diagnósticos locais. Um teste isolado mediu 27.996 ms no processo e 0,00 s reportado no teste interno. O limite de processo passou para 65 s. A causa da demora não foi estabelecida.
