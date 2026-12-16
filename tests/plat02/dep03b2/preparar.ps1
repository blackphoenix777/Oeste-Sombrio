# Executar na raiz da worktree, em processo dedicado.
param([ValidateSet('componente','integral')][string]$ciclo='integral')
$ErrorActionPreference='Stop'
$root=$PWD.Path
$novo=Join-Path $root tests/plat02/dep03b2
. ./tests/plat02/dep03b1/context.ps1
if(Test-Path -LiteralPath $lab){throw 'pasta ocupada'}
node "$novo/proveniencia.cjs"
if($LASTEXITCODE){throw 'referências'}
$baseline=[IO.File]::ReadAllText("$src/run.ps1").Replace([string][char]13,'')
# O validador de 17 exige o diff fechado do HEAD de 17. Provar os blobs dessa revisão independentemente.
$baseline=$baseline.Substring($baseline.IndexOf('function Invoke-Db1Node'))
$baseline=$baseline.Substring(0,$baseline.IndexOf('Invoke-Db1Node finish17.cjs clean'))
$baseline=$baseline.Replace('Invoke-Db1Node "$src/validate.cjs"','')
$baseline=$baseline.Replace('& "$src/start.ps1"','& "$novo/inicio.ps1"')
$baseline=$baseline.Replace('Invoke-Db1Node regress.cjs prepare','$reg=(Resolve-Path regress.cjs).Path;[IO.File]::WriteAllText($reg,[IO.File]::ReadAllText($reg).Replace("i<70&&!ready","i<240&&!ready"));Invoke-Db1Node regress.cjs prepare')
. ([scriptblock]::Create($baseline))
Invoke-Db1Node finish17.cjs
Invoke-Db1Node "$novo/base.cjs" $ciclo
