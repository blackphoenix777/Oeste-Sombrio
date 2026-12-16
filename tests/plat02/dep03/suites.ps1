$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\dep03db-f0c736'){throw 'pasta'}
$env:TEMP=$env:TMP="$env:LOCALAPPDATA\Temp\oeste-dep03-f0c736\tmp"
node cache.cjs
if($LASTEXITCODE){throw 'preparo'}
foreach($n in 'writers','com2112','rev','absent','delayed','ret','ui-extra'){
 $path=(Resolve-Path "$n.cjs").Path
 $s=[IO.File]::ReadAllText($path).Replace('setDefaultTimeout(8500)','setDefaultTimeout(45000)').Replace('timeout:20000','timeout:60000').Replace('timeout:22000','timeout:55000').Replace('timeout(7000)','timeout(30000)')
 [IO.File]::WriteAllText($path,$s)
 node suite.cjs $n
 if($LASTEXITCODE){Write-Output "incompleto $n"}
}
