param([ValidateSet('start','saved','lost','recover','pre','absentNative','stop')][string]$step)
$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\dep03db-f0c736'){throw 'pasta'}
$L='F:\oeste-dep03-f0c736'
function Invoke-LabApp([string]$action){
 Push-Location $L
 try{
  & .\install.ps1 $action candidate | Out-Null
  if($action -eq 'launch'){
   for($i=0;$i -lt 25;$i++){
    try{if((Invoke-RestMethod http://127.0.0.1:18495/json/list -TimeoutSec 2).url -contains 'http://tauri.localhost/'){Start-Sleep 4;return}}catch{}
    Start-Sleep 2
   }
   throw 'CDP'
  }
 }finally{Pop-Location}
}
function Invoke-NativeCase([string]$case){
 node native.cjs $case
 if($LASTEXITCODE){throw $case}
}
if($step -eq 'start'){
 if(!(Test-Path .room)){Invoke-NativeCase provision}
 Invoke-LabApp install
 Invoke-LabApp launch
 Push-Location $L
 try{node levels.cjs write;if($LASTEXITCODE){throw 'níveis'}}finally{Pop-Location}
 Invoke-NativeCase save
}
if($step -eq 'saved'){
 Invoke-LabApp close
 Invoke-LabApp launch
 Push-Location $L
 try{node levels.cjs read;if($LASTEXITCODE){throw 'níveis'}}finally{Pop-Location}
 Invoke-NativeCase reload
}
if($step -in 'lost','pre'){
 Invoke-NativeCase $step
 Push-Location $L
 try{
 node client.cjs blocked candidate next
 if($LASTEXITCODE){throw 'bloqueio'}
 Copy-Item logs/blocked-candidate.json "logs/barrier-$step.json"
 if((Get-Content logs/blocked-candidate.json -Raw|ConvertFrom-Json).closed){throw 'saída inesperada'}
 }finally{Pop-Location}
 Invoke-LabApp crash
 Invoke-LabApp launch
}
if($step -in 'recover','absentNative'){Invoke-NativeCase $step}
if($step -eq 'stop'){Invoke-LabApp close;Invoke-LabApp uninstall}
