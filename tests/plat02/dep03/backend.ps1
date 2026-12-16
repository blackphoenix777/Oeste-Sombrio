$ErrorActionPreference='Stop'
$tag='dep03db-f0c736'
$prep=[IO.File]::ReadAllText((Resolve-Path tests/plat02/dep02/prepare.ps1))
$prep=$prep.Replace('plat02dep-7a6dfc12',$tag).Replace('Set-Location $lab',@"
Set-Location `$lab
Get-ChildItem -File -Path '*.ps1','*.cjs','*.txt' | ForEach-Object {
 [IO.File]::WriteAllText(`$_.FullName,[IO.File]::ReadAllText(`$_.FullName).Replace('plat02dep-7a6dfc12',`$tag))
}
"@)
if($L -ne 'F:\oeste-dep03-f0c736'){throw 'pasta'}
[IO.File]::WriteAllText("$L\prepare.ps1",$prep)
& "$L\prepare.ps1"
Set-Location "F:\$tag"
& .\cycle.ps1 initial
if($LASTEXITCODE){throw '39'}
node suite.cjs build
