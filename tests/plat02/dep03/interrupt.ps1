$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\oeste-dep03-f0c736'){throw 'raiz'}
$L=(Get-Location).Path
$procName='OesteDEP03f0c736-91.3.12-installer'
if(Get-Process -Name $procName -ErrorAction SilentlyContinue){throw 'ativo'}
$dst="$env:LOCALAPPDATA\OesteDEP03f0c736\OesteDEP03f0c736.exe"
$receipt="$env:LOCALAPPDATA\org.oestelab.dep03f0c736\update-expected.txt"
if((Test-Path $receipt) -or (Get-FileHash $dst).Hash -ne (Get-Content integrity.json -Raw|ConvertFrom-Json).candidate.nsis){throw 'estado'}
node client.cjs verify candidate
if($LASTEXITCODE){throw 'seed'}
$at=[datetime]::UtcNow
$runner=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList 'client.cjs','upgrade','candidate','next' -WindowStyle Hidden -RedirectStandardOutput "$L/logs/attempt.txt" -RedirectStandardError "$L/logs/attempt-err.txt" -PassThru
while(([datetime]::UtcNow-$at).TotalSeconds -lt 75){
 $job=[Diagnostics.Process]::GetProcessesByName($procName)
 if($job.Count -eq 1){
 $job=$job[0]
 $file=$job.MainModule.FileName
 if(!$file -or $file -eq "$env:windir\System32\ntdll.dll"){Start-Sleep -Milliseconds 12; continue}
 $file=$file -replace '^\\\\\?\\',''
 if($job.StartTime.ToUniversalTime() -lt $at -or $file -notmatch '^F:\\oeste-dep03-f0c736\\tmp\\OesteDEP03f0c736-91\.3\.12-updater-[\w-]+\\OesteDEP03f0c736-91\.3\.12-installer\.exe$'){throw ('origem '+$file+' '+$job.StartTime+' '+$at)}
 $job.Kill()
 $job.WaitForExit()
 $stopped=[datetime]::UtcNow
 break
 }
 Start-Sleep -Milliseconds 35
}
if(!$stopped){throw 'sem interrupção'}
$null=$runner.WaitForExit(25000)
Copy-Item logs/upgrade-candidate.json logs/interrupted.json
Start-Sleep 3
& .\install.ps1 status candidate
if(!(Test-Path $receipt)){throw 'recibo ausente'}
& .\install.ps1 launch candidate
$trial=[ordered]@{started=$at;stopped=$stopped;hash=(Get-FileHash -LiteralPath $file).Hash;receipt=(Get-FileHash -LiteralPath $receipt).Hash;target=(Get-Content $receipt -First 1);blocked=!(Get-Process OesteDEP03f0c736 -ErrorAction SilentlyContinue);installed=(Get-FileHash $dst).Hash}
$trial|ConvertTo-Json|Tee-Object -FilePath logs/interruption.json
