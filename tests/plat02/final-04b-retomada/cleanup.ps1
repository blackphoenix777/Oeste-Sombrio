$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$id=Split-Path $lab -Leaf
$qa="OesteQA"+$id.Substring(5)
$bundle="local.qa.$id"
$state=& "$lab/gate.ps1" observe | ConvertFrom-Json
$un=Get-Content "$lab/uninstalled.json" -Raw | ConvertFrom-Json
$first=Get-Content "$lab/before.json" -Raw | ConvertFrom-Json
if($id -notmatch '^os4b-[a-f0-9]{12}$' -or $un.exit -ne 0 -or $state.apps.Count -or $state.wv.Count -or $state.inv.qa.install -or
 !$un.after.inv.qa.local -or !$un.after.inv.qa.roaming -or $first.inv.qa.local -or $first.inv.qa.roaming -or
 $first.inv.views.'CurrentUser-Registry64'.qa.location -or $state.inv.views.'CurrentUser-Registry64'.qa.uninstall){throw 'inventory'}
$active=@(Get-Process -Name "$qa-1.4.12-installer",Un,$qa -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$lab\*" -or $_.Name -eq $qa })
if($active.Count){throw 'active'}
$events=Get-Content "$lab/timeline.ndjson" | ConvertFrom-Json
$ports=@($events | Where-Object event -in 'https','runtime' | Select-Object -ExpandProperty port -Unique)
function Confirm-Ports {
 $listeners=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
 if(@($listeners | Where-Object Port -in $ports).Count){throw 'port'}
}
Confirm-Ports
$base=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Software',$true)
$vendor=$base.OpenSubKey($qa,$true)
$key=$vendor.OpenSubKey($qa,$false)
if($vendor.ValueCount -or $vendor.SubKeyCount -ne 1 -or $key.SubKeyCount -or $key.ValueCount -ne 2 -or
 $key.GetValue('') -ne "$env:LOCALAPPDATA\$qa" -or $key.GetValue('Installer Language') -notmatch '^\d+$'){throw 'key'}
function Confirm-Profile([string]$path,[string]$parent){
 $dir=Get-Item -LiteralPath $path -Force
 if(!$dir.PSIsContainer -or $dir.Parent.FullName -ne $parent -or $dir.FullName -ne $path -or
 $dir.Name -notin $bundle,"$bundle.original" -or (Resolve-Path -LiteralPath $path).Path -ne $path -or $dir.Attributes -band 1024){throw 'identity'}
 $children=Get-ChildItem -LiteralPath $path -Recurse -Force
 if(@($children | Where-Object { ($_.Attributes -band 1024) -or $_.LinkType }).Count){throw 'link'}
 if($parent -eq $env:LOCALAPPDATA){
  if(((Get-ChildItem -LiteralPath $path -Force -Name | Sort-Object) -join ',') -ne 'EBWebView,instance.lock'){throw 'local'}
 }else{
  if($children.Count -ne 3 -or (Get-FileHash "$path/characters/mesa_d4444444-4444-4444-8444-444444444444.json").Hash -ne $reference.hashes[1]){throw 'linked'}
  $match=if($dir.Name -eq $bundle){$reference.hashes[0]}else{$initial.hashes[0]}
  if((Get-FileHash "$path/characters/QA_Local.json").Hash -ne $match){throw 'sheet'}
 }
}
$reference=($events | Where-Object { $_.event -eq 'profile' -and $_.phase -eq 'readback' } | Select-Object -Last 1).disk
$initial=(Get-Content "$lab/base.json" -Raw | ConvertFrom-Json).disk
$paths=[ordered]@{}
foreach($parent in $env:LOCALAPPDATA,$env:APPDATA){
 foreach($leaf in $bundle,"$bundle.original"){
  $path=Join-Path $parent $leaf
  Confirm-Profile $path $parent
  $paths[$path]=$parent
 }
}
$key.Dispose()
$vendor.DeleteSubKey($qa,$true)
if($vendor.ValueCount -or $vendor.SubKeyCount){throw 'vendor'}
$vendor.Dispose()
$base.DeleteSubKey($qa,$true)
if($base.OpenSubKey($qa,$false)){throw 'residue'}
$base.Dispose()
foreach($path in $paths.Keys){
 Confirm-Profile $path $paths[$path]
 Remove-Item -LiteralPath $path -Force -Recurse
 if(Test-Path -LiteralPath $path){throw 'residual'}
}
$end=& "$lab/gate.ps1" after | ConvertFrom-Json
if(($end.inv | ConvertTo-Json -Depth 8 -Compress) -ne ($first.inv | ConvertTo-Json -Depth 8 -Compress)){throw 'difference'}
Confirm-Ports
[ordered]@{after=$end;ports=$ports;noListeners=$true;removedTrees=$paths.Count;registryRemoved=$true;inventoryEqual=$true} | ConvertTo-Json -Depth 12 | Set-Content "$lab/cleaned.json"
"inventory equal, $($paths.Count) trees, $($ports.Count) ports clear"
