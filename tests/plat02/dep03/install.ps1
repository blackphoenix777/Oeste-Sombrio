param([ValidateSet('install','uninstall','status','launch','close','crash')][string]$action,[ValidateSet('candidate','a','b','c','repeat','next')][string]$k)
$ErrorActionPreference='Stop'
$L='F:\oeste-dep03-f0c736'
if((Get-Location).Path -ne $L){throw 'pasta'}
$id='org.oestelab.dep03f0c736'
$name='OesteDEP03f0c736'
$folder="$env:LOCALAPPDATA\$name"
$exe="$folder\$name.exe"
$reg="HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$name"
$data="$env:APPDATA\$id\characters"
$profile="$env:LOCALAPPDATA\$id"
$env:TEMP=$env:TMP="$L\tmp"
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--remote-debugging-address=127.0.0.1 --remote-debugging-port=18495 --disable-background-networking --disable-sync --disable-extensions --no-proxy-server --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE tauri.localhost, EXCLUDE ipc.localhost" --disable-gpu'
function Get-LabProcess {
 $ps=Get-Process -Name $name -ErrorAction SilentlyContinue
 foreach($proc in $ps){if($proc.Path -ne $exe){throw 'processo'};$proc}
}
function Confirm-Binary {
 if((Get-FileHash -LiteralPath $exe).Hash -ne (Get-Content integrity.json -Raw|ConvertFrom-Json).$k.nsis){throw 'binário'}
}
if((Get-FileHash -LiteralPath "$HOME\Nova pasta\Dark West Character Sheet\DarkWest.exe").Hash -ne (Get-Content infra.json -Raw|ConvertFrom-Json).installation){throw 'instalação'}
if($action -eq 'install'){
 if((Get-LabProcess) -or (Test-Path $folder) -or (Test-Path $reg)){throw 'instalado'}
 if(!(((Get-Content integrity.json -Raw|ConvertFrom-Json).$k.artifacts.exe.valid)) -or ((Get-Content integrity.json -Raw|ConvertFrom-Json).$k.artifacts.exe.sha256 -ne (Get-FileHash "art\$k.exe").Hash)){throw 'assinatura'}
 $r=Start-Process -FilePath "$L\art\$k.exe" -ArgumentList '/S' -PassThru -WindowStyle Hidden -Wait
 if($r.ExitCode){throw "NSIS $($r.ExitCode)"}
 Confirm-Binary
}
if($action -eq 'uninstall'){
 Confirm-Binary
 if(Get-LabProcess){throw 'aberto'}
 if(!(Test-Path $reg) -or !(Test-Path "$folder\uninstall.exe")){throw 'registro'}
 $r=Start-Process -FilePath "$folder\uninstall.exe" -ArgumentList '/S' -PassThru -WindowStyle Hidden -Wait
 if($r.ExitCode){throw "NSIS $($r.ExitCode)"}
 Start-Sleep 3
}
if($action -eq 'launch'){
 Confirm-Binary
 if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 18495){throw 'porta ocupada'}
 $r=Start-Process -FilePath $exe -WorkingDirectory $folder -PassThru -WindowStyle Hidden
 Start-Sleep 5
}
if($action -in 'close','crash'){
 Confirm-Binary
 $pr=Get-LabProcess
 if(!$pr -or $pr.Count -gt 1){throw 'processo'}
 if($action -eq 'crash'){$pr.Kill()}elseif(!$pr.CloseMainWindow()){throw 'fechar'}
 if(!$pr.WaitForExit(25000)){throw 'ativo'}
 Start-Sleep 3
}
$e=[ordered]@{utc=[datetime]::UtcNow;action=$action;k=$k;exit=$r.ExitCode;app=(Test-Path $exe);version=(Get-ItemProperty -LiteralPath $reg -ErrorAction SilentlyContinue).DisplayVersion;startMenu=(Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$name.lnk");desktop=(Test-Path "$HOME\Desktop\$name.lnk");profile=(Test-Path $profile);receipt=(Test-Path "$profile\update-expected.txt");processes=@(Get-LabProcess).Count;files=@(Get-ChildItem -LiteralPath $data -Filter '*.json' -File -ErrorAction SilentlyContinue|ForEach-Object {(Get-FileHash $_).Hash})}
if(Test-Path $exe){$e.hash=(Get-FileHash -LiteralPath $exe).Hash;$e.binary=(Get-Item $exe).VersionInfo.ProductVersion}
$e|ConvertTo-Json -Compress|Tee-Object -FilePath logs/install.jsonl -Append
