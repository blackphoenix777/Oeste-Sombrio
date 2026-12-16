# Execute em PowerShell 7 novo, na raiz da worktree. Exclusivamente em clone sintético descartável.
$ErrorActionPreference='Stop'
$root=$PWD.Path
. ./tests/plat02/dep03b1/context.ps1
if(git status --porcelain){throw 'worktree alterada'}
git merge-base --is-ancestor 277c456edc34656770fdbf860daa364492ac32a9 HEAD
if($LASTEXITCODE){throw 'DEP-03A'}
function Invoke-Db1Node {
 node @args
 if($LASTEXITCODE){throw "falha em $($args[0])"}
}
Invoke-Db1Node "$src/validate.cjs"
& "$src/start.ps1"
Set-Location -LiteralPath $lab
foreach($k in 'assemble','catalog','advance','regress','apply','completeInventory','inventory17','finish17','pack17'){
 Copy-Item -LiteralPath "$src/$k.cjs" -Destination .
}
Invoke-Db1Node assemble.cjs corte fixtures witness probe race audit17 incidents
Invoke-Db1Node corte.cjs corte
Invoke-Db1Node catalog.cjs 39
Invoke-Db1Node advance.cjs
Invoke-Db1Node catalog.cjs 45
Invoke-Db1Node regress.cjs prepare
Invoke-Db1Node fixtures.cjs fixtures
$f=(Resolve-Path security12.cjs).Path
$t=[IO.File]::ReadAllText($f)
if(!$t.Contains('const authBefore=acc.p')){throw 'refresh'}
[IO.File]::WriteAllText($f,$t.Replace('const authBefore=acc.p','await wait(1250);const authBefore=acc.p'))
Invoke-Db1Node suite.cjs security12 objects12 privacy12 com2112 boundary12 run:server09 run:attack09 rev absent ret
Invoke-Db1Node witness.cjs witness
Invoke-Db1Node apply.cjs
Start-Sleep -Seconds 4
Invoke-Db1Node catalog.cjs final
foreach($k in 'probe','race','audit17','incidents'){Invoke-Db1Node "$k.cjs" $k}
Invoke-Db1Node completeInventory.cjs
Invoke-Db1Node inventory17.cjs
Invoke-Db1Node "$root/tests/plat03/safety.cjs"
Invoke-Db1Node finish17.cjs clean
Invoke-Db1Node pack17.cjs
Set-Location -LiteralPath $root
Write-Output 'Conferir out17.json e inventory17.tsv no diretório privado antes de descartar.'
