param([ValidateSet('a','b','c','candidate')][string]$k,[switch]$Ready)
$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\oeste-dep03-f0c736'){throw 'pasta'}
$target=if($k -eq 'candidate'){'next'}else{'candidate'}
function Invoke-Client([string]$cmd,[string]$base,[string]$dest){
 node client.cjs $cmd $base $dest
 if($LASTEXITCODE){throw $cmd}
}
function Wait-Browser {
 for($i=0;$i -lt 25;$i++){
  try{
   $t=Invoke-RestMethod -Uri 'http://127.0.0.1:18495/json/list' -TimeoutSec 2
   if($t.url -contains 'http://tauri.localhost/'){Start-Sleep 4;return}
  }catch{}
  Start-Sleep 2
 }
 throw 'CDP'
}
if(!$Ready){
 & .\install.ps1 install $k|Out-Null
 & .\install.ps1 launch $k|Out-Null
 Wait-Browser
 Invoke-Client seed $k $k
}
if($k -eq 'c'){
 Invoke-Client negative $k $target
 $r=Get-Content logs/negative-c.json -Raw|ConvertFrom-Json
 if($r.trials.valid.stage -ne 'verified'){throw 'TLS/assinatura'}
 Invoke-Client cancel $k $target
}
Invoke-Client upgrade $k $target
if(!(Get-Content "logs/upgrade-$k.json" -Raw|ConvertFrom-Json).closed){throw 'processo não saiu'}
$hash=(Get-Content integrity.json -Raw|ConvertFrom-Json).$target.nsis
$exe="$env:LOCALAPPDATA\OesteDEP03f0c736\OesteDEP03f0c736.exe"
for($i=0;$i -lt 75;$i++){
 $a=@(Get-Process OesteDEP03f0c736 -ErrorAction SilentlyContinue)
 if($a.Count -eq 1 -and $a[0].Path -eq $exe -and (Get-FileHash -LiteralPath $exe).Hash -eq $hash){break}
 Start-Sleep 2
}
& .\install.ps1 status $target
if($i -eq 75){throw 'sem relançamento'}
Wait-Browser
Invoke-Client inspect $target $k
Copy-Item "logs/inspect-$target.json" "logs/reopened-$k.json"
Invoke-Client verify $target $k
Copy-Item "logs/verify-$target.json" "logs/kept-$k.json"
Invoke-Client current $target $target
Copy-Item "logs/current-$target.json" "logs/loop-$k.json"
