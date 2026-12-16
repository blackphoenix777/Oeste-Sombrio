$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\dep03db-f0c736'){throw 'pasta'}
$d="$env:LOCALAPPDATA\Temp\oeste-dep03-f0c736"
if(!(Test-Path "$d\build1")){throw 'raiz'}
if(!(Test-Path "$d\supabase.exe")){Copy-Item -LiteralPath package\bin\supabase.exe -Destination "$d\supabase.exe"}
if((Get-FileHash "$d\supabase.exe").Hash -ne (Get-Content infra.json -Raw|ConvertFrom-Json).cliSha){throw 'CLI'}
$p=(Resolve-Path cli.cjs).Path
[IO.File]::WriteAllText($p,[IO.File]::ReadAllText($p).Replace("path.resolve('package/bin/supabase.exe')","path.join(process.env.LOCALAPPDATA,'Temp','oeste-dep03-f0c736','supabase.exe')").Replace('timeout:60000','timeout:150000'))
node -e "const r=require('./base4.json');console.log(r.before.history===r.after.history,r.before.catalog===r.after.catalog,r.after.n); if(r.after.n!==3||r.before.catalog!==r.after.catalog||r.after.history!==r.before.history)process.exit(1)"
if($LASTEXITCODE){throw 'estado'}
Copy-Item base4.json retry4.json
node stage.cjs 3
if($LASTEXITCODE){throw '39'}
node suite.cjs build
if($LASTEXITCODE){throw 'suite'}
node assemble.cjs
if($LASTEXITCODE){throw 'assemble'}
node matrix.cjs 39 candidate
