$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$id=Split-Path $lab -Leaf
$qa="OesteQA"+$id.Substring(5)
$dir=Join-Path $env:LOCALAPPDATA $qa
$un=Join-Path $dir 'uninstall.exe'
$state=& "$lab/gate.ps1" '1.4.12' | ConvertFrom-Json
$events=Get-Content "$lab/timeline.ndjson" | ConvertFrom-Json
$validated=@($events | Where-Object { $_.event -eq 'gate' -and $_.stage -eq '1.4.12' })
$packs=Get-Content "$lab/packs.json" -Raw | ConvertFrom-Json
if($state.apps.Count -or $state.wv.Count -or !$validated.Count -or $state.uninstaller -ne $validated[0].uninstaller -or
 (Get-ChildItem -LiteralPath $dir -Force).Count -ne 2 -or (Get-Process -Name "$qa-1.4.12-installer" -ErrorAction SilentlyContinue)){throw 'identity'}
$asset=Join-Path "$lab/1.4.12/assets" "$($qa)_1.4.12_x64-setup.exe"
if((Get-FileHash $asset).Hash -ne $packs[1].files[0].sha256){throw 'package'}
$folder=Join-Path $lab ('un-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $folder | Out-Null
& 'C:\Program Files\7-Zip\7z.exe' e $asset uninstall.exe '*nsis_tauri_utils.dll' -r "-o$folder" | Out-Null
if($LASTEXITCODE -or (Get-FileHash "$folder/uninstall.exe").Hash -ne $state.uninstaller -or
 (Get-FileHash "$folder/nsis_tauri_utils.dll" -Algorithm SHA1).Hash -ne '75197fee3c6a814fe035788d1c34ead39349b860'){throw 'payload'}
if((Get-Item $un).LinkType -or (Get-FileHash $un).Hash -ne $state.uninstaller){throw 'identity'}
$info=[Diagnostics.ProcessStartInfo]::new($un)
$info.WorkingDirectory=$dir
$info.UseShellExecute=$false
$info.CreateNoWindow=$true
$info.WindowStyle='Hidden'
$info.ArgumentList.Add('/S')
$info.Environment.Clear()
foreach($k in 'SystemRoot','WINDIR','COMSPEC','ProgramFiles','ProgramFiles(x86)','ProgramW6432','SystemDrive','PROCESSOR_ARCHITECTURE','PUBLIC','ProgramData','APPDATA','LOCALAPPDATA','USERPROFILE','USERNAME','USERDOMAIN','OS'){
 $info.Environment[$k]=[Environment]::GetEnvironmentVariable($k)
}
$info.Environment['Path']="$env:SystemRoot\System32;$env:SystemRoot"
$info.Environment['TEMP']=$info.Environment['TMP']="$lab\run"
$before=[datetime]::UtcNow.ToString('o')
$timer=[Diagnostics.Stopwatch]::StartNew()
$task=[Diagnostics.Process]::Start($info)
$samples=0
do{
 Start-Sleep -Milliseconds 200
 $samples++
 if($timer.Elapsed.TotalMinutes -gt 3){throw 'pending'}
}while(!$task.HasExited -or (Test-Path -LiteralPath $un) -or (Test-Path -LiteralPath "$dir\$qa.exe"))
Start-Sleep -Seconds 2
$end=& "$lab/gate.ps1" observe | ConvertFrom-Json
$result=[ordered]@{utc=$before;ms=$timer.ElapsedMilliseconds;pid=$task.Id;exit=$task.ExitCode;samples=$samples;uninstaller=$state.uninstaller;after=$end}
$result | ConvertTo-Json -Depth 10 | Set-Content "$lab/uninstalled.json"
$result | ConvertTo-Json -Depth 10 -Compress
