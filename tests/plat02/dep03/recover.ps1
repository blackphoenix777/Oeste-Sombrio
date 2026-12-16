$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\dep03db-f0c736'){throw 'pasta'}
$path=(Resolve-Path env.cjs).Path
[IO.File]::WriteAllText($path,[IO.File]::ReadAllText($path).Replace('connectionTimeoutMillis:4000','connectionTimeoutMillis:30000'))
$c=Get-Content cycle.ps1 -Raw
$c=$c.Substring(0,$c.IndexOf('if($phase -ne'))+$c.Substring($c.IndexOf('Invoke-Etapa services.cjs one'))
[IO.File]::WriteAllText((Join-Path (Get-Location) resume.ps1),$c)
& .\resume.ps1 initial
node suite.cjs build
if($LASTEXITCODE){throw 'suite'}
node assemble.cjs
if($LASTEXITCODE){throw 'assemble'}
node matrix.cjs 39 candidate
