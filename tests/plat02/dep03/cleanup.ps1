$ErrorActionPreference='Stop'
$L='F:\oeste-dep03-f0c736'
$B='F:\dep03db-f0c736'
$fast="$env:LOCALAPPDATA\Temp\oeste-dep03-f0c736"
$id='org.oestelab.dep03f0c736'
$prod='OesteDEP03f0c736'
$un="HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall"
$paths=@($L,$B,$fast,"$env:LOCALAPPDATA\$id","$env:APPDATA\$id")
$ports=@(18493,18494,18495,18496,56381,56382,56383,56384,56385,56386,56999)
function Confirm-Quiet {
 $busy=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port|Where-Object {$_ -in $ports}
 if($busy){throw "portas $busy"}
 if(Get-Process 'OesteDEP03*' -ErrorAction SilentlyContinue){throw 'aplicativo'}
 if(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'"|Where-Object {$_.CommandLine -like "*$id*"}){throw 'WebView'}
 foreach($q in @("$env:LOCALAPPDATA\$prod","$un\$prod","$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$prod.lnk","$HOME\Desktop\$prod.lnk")){if(Test-Path -LiteralPath $q){throw $q}}
 if((Test-Path "$OUT\idle-confirmed.json") -and !(Get-Process -Name 'com.docker.backend' -ErrorAction SilentlyContinue)){
 $idle=Get-Content "$OUT\idle-confirmed.json" -Raw|ConvertFrom-Json
 if($idle.stopped -and $idle.active -eq 0){return}
 }
 if((docker --context desktop-linux ps -aq --filter label=suite=dep03db-f0c736) -or $LASTEXITCODE){throw 'containers'}
 if((docker --context desktop-linux network ls -q --filter label=suite=dep03db-f0c736) -or $LASTEXITCODE){throw 'redes'}
}
function Confirm-Original {
 $f="$HOME\Nova pasta\Dark West Character Sheet\DarkWest.exe"
 $hash=(Get-FileHash -LiteralPath $f).Hash
 if($hash -ne 'D83F50214FA0D76FB10D3541470690B5C3C7A0D0831825B1FC4C870AEA487A61'){throw 'instalação'}
 $v=(Get-ItemProperty -LiteralPath "$un\Dark West Character Sheet").DisplayVersion
 if($v -ne '1.4.9'){throw 'versão'}
 @{exe=$hash;registry=$v;file=(Get-Item $f).VersionInfo.ProductVersion}
}
Confirm-Quiet
$prior=Confirm-Original
$e=Get-Content "$OUT\15-evidencias.json" -Raw|ConvertFrom-Json -Depth 80
if($e.run.clean.state.Count -ne 6 -or $e.run.clean.counts.sessions -ne '0' -or $e.run.clean.counts.files -ne '0'){throw 'evidências'}
if((Get-Content "$OUT\15-proveniencia.json" -Raw|ConvertFrom-Json -Depth 80).build.identifier -ne $id){throw 'identidade'}
if(Test-Path "$L\infra.json"){
 if((Get-Content "$L\infra.json" -Raw|ConvertFrom-Json).identifier -ne $id){throw 'identidade'}
}elseif((Test-Path $L) -and (Get-ChildItem -LiteralPath $L -Force)){throw 'resíduo não reconhecido'}
foreach($q in $paths){
 if(!(Test-Path -LiteralPath $q)){continue}
 $d=Get-Item -Force -LiteralPath $q
 if($d.FullName -ne $q -or (Resolve-Path -LiteralPath $q).Path -ne $q -or !$d.PSIsContainer -or $d.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'limite'}
 if(Get-ChildItem -Force -Recurse -LiteralPath $q -Attributes ReparsePoint | Select-Object -First 1){throw 'redirecionamento'}
}
$publisher='HKCU:\Software\OesteLabF0c736'
if(Test-Path -LiteralPath $publisher){
 $pub=Get-Item -LiteralPath $publisher
 if($pub.ValueCount -or ($pub.GetSubKeyNames()|Where-Object {$_ -ne $prod})){throw 'registro de terceiro'}
 $key='HKCU:\Software\OesteLabF0c736\OesteDEP03f0c736'
 if(Test-Path -LiteralPath $key){
 $sub=Get-Item -LiteralPath $key
 if($sub.SubKeyCount -or ($sub.GetValueNames()|Where-Object {$_ -notin '','Installer Language'})){throw 'valor inesperado'}
 Remove-Item -LiteralPath 'HKCU:\Software\OesteLabF0c736\OesteDEP03f0c736'
 }
 Remove-Item -LiteralPath 'HKCU:\Software\OesteLabF0c736'
 if(Test-Path -LiteralPath $publisher){throw 'registro'}
}
foreach($k in 'lab.key','other.key','local.key','server.key','logs\key-lab.txt','logs\key-other.txt'){
 $f=Join-Path $L $k
 if(Test-Path -LiteralPath $f){Remove-Item -LiteralPath $f -Force}
}
foreach($q in @($B,$fast,"$env:LOCALAPPDATA\$id","$env:APPDATA\$id",$L)){
 if(Test-Path -LiteralPath $q){Remove-Item -LiteralPath $q -Recurse -Force}
 if(Test-Path -LiteralPath $q){throw 'resíduo'}
}
Confirm-Quiet
@{installation=Confirm-Original;utc=[datetime]::UtcNow;listeners=0;containers=0;networks=0;removedProfiles=$true;removedKeys=$true;rootsAbsent=5;programAbsent=$true}|ConvertTo-Json|Tee-Object -FilePath "$OUT\cleanup.json"
