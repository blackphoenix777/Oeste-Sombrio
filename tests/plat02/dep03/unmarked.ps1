$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\oeste-dep03-f0c736'){throw 'raiz'}
$pr=Get-Process OesteDEP03f0c736 -ErrorAction SilentlyContinue
if(Test-Path "$env:LOCALAPPDATA\org.oestelab.dep03f0c736\update-expected.txt"){throw 'recibo'}
if(!$pr -and [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 18495){throw 'porta'}
$path="$L\art\OesteDEP03f0c736.exe"
if(!(Test-Path $path)){Copy-Item -LiteralPath "$L\art\candidate.bin" -Destination $path}
if((Get-FileHash $path).Hash -ne (Get-Content integrity.json -Raw|ConvertFrom-Json).candidate.artifacts.bin.sha256){throw 'hash'}
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-address=127.0.0.1 --remote-debugging-port=18495 --disable-background-networking --disable-sync --disable-extensions --no-proxy-server --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE tauri.localhost, EXCLUDE ipc.localhost" --disable-gpu'
if(!$pr){$pr=Start-Process $path -PassThru -WindowStyle Hidden}
Start-Sleep 4
$pr=Get-Process -Id $pr.Id
if($pr.Count -ne 1 -or $pr.Path -ne $path){throw 'processo'}
try{
 for($i=0;$i -lt 65;$i++){
  try{if((Invoke-RestMethod http://127.0.0.1:18495/json/list -TimeoutSec 3).url -contains 'http://tauri.localhost/'){break}}catch{}
  Start-Sleep 2
 }
 Start-Sleep 5
 node client.cjs current candidate next
 if($LASTEXITCODE){throw 'resultado'}
 Copy-Item logs/current-candidate.json logs/unmarked.json
}finally{
 if(!$pr.HasExited -and $pr.Path -eq $path){$null=$pr.CloseMainWindow();if(!$pr.WaitForExit(40000)){throw 'fechamento'}}
}
