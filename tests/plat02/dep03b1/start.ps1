. ./tests/plat02/dep03b1/context.ps1
if(Test-Path -LiteralPath $lab){throw 'colisão'}
$prep=[IO.File]::ReadAllText((Resolve-Path tests/plat02/dep02/prepare.ps1))
$prep=$prep.Replace('plat02dep-7a6dfc12',$tag).Replace('Set-Location $lab',@"
Set-Location `$lab
Get-ChildItem -File -Path '*.ps1','*.cjs','*.txt' | ForEach-Object {
 [IO.File]::WriteAllText(`$_.FullName,[IO.File]::ReadAllText(`$_.FullName).Replace('plat02dep-7a6dfc12',`$tag).Replace('connectionTimeoutMillis:4000','connectionTimeoutMillis:15000'))
}
"@)
$prep=$prep.Replace('npm.cmd install --prefix . --offline --ignore-scripts --no-audit --no-fund pg@8.16.3','node -e "require(''pg'')"')
if($prep.Contains('npm.cmd install')){throw 'dependências'}
& ([scriptblock]::Create($prep))
Set-Location -LiteralPath $lab
& ./cycle.ps1 initial
if($LASTEXITCODE){throw '39'}
node suite.cjs build
if($LASTEXITCODE){throw 'preparação'}
