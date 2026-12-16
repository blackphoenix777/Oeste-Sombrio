# PowerShell 7, raiz da worktree. Interrompe na primeira asserção inválida.
$ErrorActionPreference='Stop'
$root=$PWD.Path
$novo=Join-Path $root tests/plat02/dep03b2
. "$novo/preparar.ps1" integral
if($PWD.Path -cne 'F:\plat02db1-74d9a1'){throw 'laboratório'}
Copy-Item -LiteralPath allfinal.json -Destination antes18.json
foreach($k in 'refresh','install','check18','post','plus','inventario','evidencia'){
 Copy-Item -LiteralPath "$novo/$k.cjs" -Destination .
}
Invoke-Db1Node refresh.cjs
Invoke-Db1Node install.cjs dry
Invoke-Db1Node install.cjs
Invoke-Db1Node post.cjs
Copy-Item -LiteralPath post18.json -Destination entrada18.json
Invoke-Db1Node check18.cjs
Invoke-Db1Node plus.cjs
Invoke-Db1Node post.cjs
Invoke-Db1Node completeInventory.cjs
Invoke-Db1Node inventario.cjs
Invoke-Db1Node finish17.cjs clean
Invoke-Db1Node pack17.cjs
Invoke-Db1Node "$novo/base.cjs" qualificar
Invoke-Db1Node evidencia.cjs
Set-Location -LiteralPath $root
Write-Output 'Conferir resumo18.json, inventory18.tsv e out17.json no laboratório privado antes do descarte.'
