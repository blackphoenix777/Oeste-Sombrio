param([ValidateSet('free','1.4.11','1.4.12','after','observe','close','watch')][string]$Stage='observe',[int]$ExpectedPid=0)
$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$id=Split-Path $lab -Leaf
if($id -notmatch '^os4b-[0-9a-f]{12}$' -or [IO.File]::ReadAllText("$lab/owner") -cne $id -or $lab -ne "$env:LOCALAPPDATA\Temp\$id"){throw 'lab'}
$qa="OesteQA"+$id.Substring(5)
$profileId="local.qa.$id"
$dir="$env:LOCALAPPDATA\$qa"
$file="$dir\$qa.exe"
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$session=(Get-Process -Id $PID).SessionId
if(([Security.Principal.WindowsPrincipal]::new($identity)).IsInRole(544) -or !$session){throw 'token'}
function Confirm-Process($proc){
 $c=Get-CimInstance Win32_Process -Filter "ProcessId=$($proc.Id)"
 if(!$c -or $c.SessionId -ne $session -or (Invoke-CimMethod -InputObject $c -MethodName GetOwnerSid).Sid -ne $identity.User.Value){throw 'owner'}
 return $c
}
$explorers=@(Get-Process explorer | Where-Object SessionId -eq $session)
if(!$explorers.Count){throw 'session'}
foreach($p in $explorers){$null=Confirm-Process $p}
function Confirm-Plain($Path){
 $i=Get-Item -LiteralPath $Path -Force
 if($i.LinkType -or $i.Attributes -band 1024){throw 'link'}
 if(!$i.PSIsContainer){$i=$i.Directory}
 while($null -ne $i){
  if($i.Attributes -band 1024){throw 'ancestor'}
  $i=$i.Parent
 }
}
Confirm-Plain $lab
$packs=Get-Content "$lab/packs.json" -Raw | ConvertFrom-Json
function Get-OwnProcess {
 @(Get-Process -Name $qa -ErrorAction SilentlyContinue | ForEach-Object {
  if($_.Path -ne $file){throw 'foreign'}
  $c=Confirm-Process $_
  [ordered]@{pid=$_.Id;parent=$c.ParentProcessId;owner=$true;marker=($c.CommandLine -match '\-\-oeste-update=\d+-\d+');version=$_.MainModule.FileVersionInfo.ProductVersion}
 })
}
if($Stage -eq 'close'){
 $a=@(Get-OwnProcess)
 if($a.Count -ne 1 -or !$ExpectedPid -or $a[0].pid -ne $ExpectedPid){throw 'pid'}
 $app=Get-Process -Id $ExpectedPid
 if($app.Path -ne $file -or !$app.CloseMainWindow()){throw 'close'}
 if(!$app.WaitForExit(60000)){throw 'pending'}
 $app.ExitCode
 return
}
if($Stage -eq 'watch'){
 $timer=[Diagnostics.Stopwatch]::StartNew()
 $seen=@{}
 $installer="$qa-1.4.12-installer"
 'ready'
 while($timer.Elapsed.TotalMinutes -lt 7 -and !(Test-Path "$lab/watch.stop")){
  foreach($name in $installer,$qa){
   foreach($proc in [Diagnostics.Process]::GetProcessesByName($name)){
    if($seen.ContainsKey($proc.Id)){continue}
    $path=$proc.Path
    if(!$path){continue}
    if($name -eq $installer){
     if((Split-Path (Split-Path $path)) -ne "$lab\run" -or (Split-Path (Split-Path $path) -Leaf) -notlike "$qa-1.4.12-updater-*" -or (Split-Path $path -Leaf) -ne "$installer.exe"){throw 'installer path'}
    }elseif($path -ne $file){throw 'app path'}
    Confirm-Plain $path
    $sha=(Get-FileHash $path).Hash.ToLowerInvariant()
    $c=Confirm-Process $proc
    $seen[$proc.Id]=$proc
    [ordered]@{utc=[datetime]::UtcNow.ToString('o');ms=$timer.ElapsedMilliseconds;pid=$proc.Id;parent=$c.ParentProcessId;installer=($name -eq $installer);owner=$true;hash=$sha;update=($c.CommandLine -match '/UPDATE');restart=($c.CommandLine -match '/R\b');marker=($c.CommandLine -match '\-\-oeste-update=\d+-\d+')} | ConvertTo-Json -Compress
   }
  }
  foreach($k in @($seen.Keys)){
   if($seen[$k] -and $seen[$k].HasExited){
    [ordered]@{utc=[datetime]::UtcNow.ToString('o');ms=$timer.ElapsedMilliseconds;pid=$k;exit=$seen[$k].ExitCode} | ConvertTo-Json -Compress
    $seen[$k]=$null
   }
  }
  Start-Sleep -Milliseconds 75
 }
 return
}
$inv=& ./tests/plat02/final-04b/inventory.ps1 $id | ConvertFrom-Json
if(!$inv.profileMatchesProcess -or !$inv.normalLocal -or !$inv.normalRoaming -or !$inv.normalPrograms -or !$inv.normalDesktop -or $inv.webviewOverride -or $inv.webview -eq 'unknown'){throw 'profile'}
if($inv.qa.desktop -or $inv.qa.programs -or $inv.qa.group){throw 'shortcut'}
foreach($path in $dir,"$env:LOCALAPPDATA\$profileId","$env:APPDATA\$profileId"){if(Test-Path -LiteralPath $path){Confirm-Plain $path}}
$apps=@(Get-OwnProcess)
$browser=$null
$wv=@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe' AND CommandLine LIKE '%$profileId%'" | ForEach-Object {
 if($_.SessionId -ne $session -or $_.CommandLine -notlike "*$env:LOCALAPPDATA\$profileId*"){throw 'wv identity'}
 if($_.ParentProcessId -in $apps.pid){
  if($_.CommandLine -notlike '*proxy-server=http://127.0.0.1:1*' -or $_.CommandLine -notlike '*host-resolver-rules=*' -or $_.CommandLine -notlike '*disable-background-networking*'){throw 'wv flags'}
  $script:browser=$_.ProcessId
 }
 $_.ProcessId
})
if($Stage -eq 'free'){
 if($apps.Count -or $wv.Count -or $inv.qa.install -or $inv.qa.local -or $inv.qa.roaming){throw 'not free'}
 foreach($h in 'HKCU','HKLM'){
  foreach($v in 32,64){
   $root="$h\Software\Microsoft\Windows\CurrentVersion\Uninstall"
   # Only exact matches with the random product name. Never invoke a registry value.
   $hit=& "$env:SystemRoot\System32\reg.exe" query $root /s /f $qa /e /d "/reg:$v" 2>$null
   if($LASTEXITCODE -ne 1 -or ($hit -match [regex]::Escape($qa))){throw 'maintenance'}
   $base=[Microsoft.Win32.RegistryKey]::OpenBaseKey($(if($h -eq 'HKCU'){'CurrentUser'}else{'LocalMachine'}),"Registry$v")
   foreach($key in "Software\$qa","Software\Classes\$qa","Software\Classes\$profileId","Software\Microsoft\Windows\CurrentVersion\App Paths\$qa.exe"){
    if($base.OpenSubKey($key,$false)){throw 'residual'}
   }
   $base.Dispose()
  }
 }
}
$binary=$uninstaller=$null
foreach($view in $inv.views.PSObject.Properties){
 $entry=$view.Value.qa
 if($entry.startup){throw 'startup'}
 if($Stage -eq 'observe'){continue}
 if($view.Name.StartsWith('LocalMachine') -or $Stage -in 'free','after'){
  if($entry.uninstall -or $entry.location){throw 'unexpected key'}
 }else{
  if(!$entry.identity -or !$entry.consistent -or !$entry.matchesPlannedPath -or $entry.msi -or $entry.version -ne $Stage){throw 'registry'}
  $key=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\Microsoft\Windows\CurrentVersion\Uninstall\$qa",$false)
  if($key.GetValue('MainBinaryName') -cne "$qa.exe" -or $key.GetValue('UninstallString').Trim('"') -ne "$dir\uninstall.exe" -or $key.GetValue('DisplayIcon').Trim('"') -ne $file){throw 'identity'}
  $key.Dispose()
 }
}
if($Stage -in '1.4.11','1.4.12'){
 Confirm-Plain $file
 Confirm-Plain "$dir\uninstall.exe"
 $binary=(Get-FileHash $file).Hash.ToLowerInvariant()
 $uninstaller=(Get-FileHash "$dir\uninstall.exe").Hash.ToLowerInvariant()
 if($binary -ne ($packs | Where-Object v -eq $Stage).exe -or !(Get-Item $file).VersionInfo.ProductVersion.StartsWith($Stage)){throw 'binary'}
}
[ordered]@{utc=[datetime]::UtcNow.ToString('o');stage=$Stage;inv=$inv;browser=$browser;sessionOwner=$true;apps=$apps;wv=$wv;binary=$binary;uninstaller=$uninstaller} | ConvertTo-Json -Depth 9 -Compress
