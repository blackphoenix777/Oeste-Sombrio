# PowerShell 7 dedicado na raiz da worktree. Só o contexto local homologado.
$ErrorActionPreference='Stop'
$root=$PWD.Path
$r1=Join-Path $root tests/plat02/dep03b2-r1
$novo=Join-Path $root tests/plat02/dep03b2
. ./tests/plat02/dep03b1/context.ps1
if(Test-Path -LiteralPath $lab){throw 'laboratório ocupado'}
if(!((docker desktop status) -match 'Status\s+running')){throw 'Desktop'}
if((docker --context desktop-linux info --format '{{.ServerVersion}}') -ne '29.1.3'){throw 'Engine'}
if((docker --context desktop-linux ps -aq --filter 'name=plat02') -or
 (docker --context desktop-linux network ls -q --filter 'name=plat02') -or
 (docker --context desktop-linux volume ls -q --filter 'name=plat02')){throw 'resíduo'}
node "$r1/rastrear.cjs"
if($LASTEXITCODE){throw 'rastreabilidade'}
$prep=[IO.File]::ReadAllText("$novo/preparar.ps1").Replace('node "$novo/proveniencia.cjs"','node "$r1/origem.cjs"')
$ajuste='$baseline=$baseline.Replace(''Invoke-Db1Node corte.cjs corte'',''$alvo=(Resolve-Path -LiteralPath corte.cjs).Path; if($alvo -cne "F:\plat02db1-74d9a1\corte.cjs"){throw "raiz"};[IO.File]::WriteAllText($alvo,[IO.File]::ReadAllText($alvo).Replace("AbortSignal.timeout(7000)","AbortSignal.timeout(45000)"));Invoke-Db1Node corte.cjs corte'')'
$prep=$prep.Replace('. ([scriptblock]::Create($baseline))',$ajuste+[char]10+'. ([scriptblock]::Create($baseline))')
. ([scriptblock]::Create($prep)) integral
$anterior=[IO.File]::ReadAllText("$novo/run.ps1")
$inicio=$anterior.IndexOf('if($PWD.Path')
$fim=$anterior.IndexOf('Invoke-Db1Node finish17.cjs clean')
if($inicio -lt 0 -or $fim -le $inicio){throw 'ordem'}
Copy-Item -LiteralPath "$r1/calendario.cjs" -Destination .
. ([scriptblock]::Create($anterior.Substring($inicio,$fim-$inicio).Replace('Invoke-Db1Node inventario.cjs','Invoke-Db1Node calendario.cjs')))
foreach($k in 'aplicar','cenario','perda','auditar','evidencia19'){Copy-Item -LiteralPath "$r1/$k.cjs" -Destination .}
Invoke-Db1Node auditar.cjs antes
Invoke-Db1Node cenario.cjs antes
Invoke-Db1Node aplicar.cjs dry
Invoke-Db1Node aplicar.cjs
Invoke-Db1Node auditar.cjs instalado
foreach($c in 'dominio','regimes','objetos'){Invoke-Db1Node cenario.cjs $c}
# Repetição na fronteira instalada. Manter os dois resultados.
foreach($k in 'checks18','extra18'){Copy-Item -LiteralPath "$k.json" -Destination "$k-base.json"}
Invoke-Db1Node check18.cjs
Invoke-Db1Node plus.cjs
foreach($k in 'checks18','extra18'){
 Copy-Item -LiteralPath "$k.json" -Destination "$k-regressao.json"
 Copy-Item -LiteralPath "$k-base.json" -Destination "$k.json" -Force
}
Invoke-Db1Node auditar.cjs fim
Invoke-Db1Node finish17.cjs clean
Invoke-Db1Node pack17.cjs
Invoke-Db1Node "$novo/base.cjs" qualificar
Invoke-Db1Node evidencia.cjs
Invoke-Db1Node evidencia19.cjs
Set-Location -LiteralPath $root
Write-Output 'Conferir resumo19.json e out17.json antes de executar o descarte verificado de 17.'
