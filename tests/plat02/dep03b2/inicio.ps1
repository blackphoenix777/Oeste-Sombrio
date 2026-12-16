# Só ajusta a cópia temporária de cycle.ps1 após o preparo histórico.
$novo=Join-Path $PWD tests/plat02/dep03b2
$inicio=[IO.File]::ReadAllText((Resolve-Path tests/plat02/dep03b1/start.ps1))
$pos=$inicio.IndexOf('& ./cycle.ps1 initial')
if($pos -le 0){throw 'início histórico'}
. ([scriptblock]::Create($inicio.Substring(0,$pos)))
$local=(Resolve-Path -LiteralPath cycle.ps1).Path
if($local -cne 'F:\plat02db1-74d9a1\cycle.ps1'){throw 'laboratório'}
Copy-Item -LiteralPath "$novo/pronto.cjs" -Destination .
$antes=[IO.File]::ReadAllText($local)
$depois=$antes.Replace('Invoke-Etapa hist.cjs boot',"Invoke-Etapa hist.cjs boot`nInvoke-Etapa pronto.cjs")
if($depois -ceq $antes){throw 'prontidão'}
[IO.File]::WriteAllText($local,$depois)
. ([scriptblock]::Create($inicio.Substring($pos)))
