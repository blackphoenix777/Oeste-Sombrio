param([Parameter(Mandatory)][ValidateSet('initial','probe','fault')][string]$phase)
$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\plat02dep-7a6dfc12'){throw 'pasta'}
$ErrorActionPreference='Stop'; function Invoke-Etapa([string]$f,[string]$a){node $f $a; if($LASTEXITCODE){throw $f}}; function Wait-Lab([string]$url){for($i=0;$i -lt 60;$i++){try{if((Invoke-WebRequest -TimeoutSec 3 $url).StatusCode -eq 200){Write-Output "$url OK";return}}catch{} Start-Sleep 1};throw $url};
if($phase -ne 'initial'){
Invoke-Etapa end.cjs
Invoke-Etapa inventory.cjs after
New-Item -ItemType Directory -Path $phase | Out-Null
Get-ChildItem -File -Path 'base*.json','cat*.json','trace.json','clean.json','planbase.json' | Copy-Item -Destination $phase
Get-Content clean.json
if($phase -eq 'probe'){Get-ChildItem plan/supabase/migrations -Filter '*_dep02_a_stash.sql' | Move-Item -Destination hold}else{
 Get-ChildItem plan/supabase/migrations -Filter '*_dep02_*.sql' | Move-Item -Destination hold
}
if((Get-ChildItem plan/supabase/migrations -Filter '*.sql').Count -ne 39){throw '39'}
if(Test-Path ".secret-$phase"){throw 'ciclo'}
Move-Item -LiteralPath .lab-local -Destination ".secret-$phase"
}
Invoke-Etapa env.cjs init
for($i=0;$i -lt 80;$i++){if((docker --context desktop-linux inspect plat02dep-7a6dfc12-db --format '{{.State.Health.Status}}' 2>$null) -eq 'healthy'){break}; Start-Sleep 1}
Invoke-Etapa peer.cjs
Start-Sleep 5
docker --context desktop-linux ps -a --filter label=suite=plat02dep-7a6dfc12; Invoke-Etapa services.cjs one; Wait-Lab http://127.0.0.1:56382/health; Invoke-Etapa services.cjs two; Invoke-Etapa storage.cjs; Wait-Lab http://127.0.0.1:56385/status; Invoke-Etapa services.cjs three; Wait-Lab http://127.0.0.1:56383/; docker --context desktop-linux stats --no-stream --format '{{.Name}} {{.MemUsage}}' | Select-String 'plat02dep'
Start-Sleep 12
Invoke-Etapa hist.cjs boot
if($phase -eq 'initial'){Invoke-Etapa cli.cjs}
Invoke-Etapa stage.cjs 0
