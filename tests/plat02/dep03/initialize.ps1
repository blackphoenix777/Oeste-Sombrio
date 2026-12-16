$ErrorActionPreference='Stop'
if($L -ne 'F:\oeste-dep03-f0c736' -or (Test-Path $L)){throw 'pasta'}
$identity='org.oestelab.dep03f0c736'
$prod='OesteDEP03f0c736'
foreach($q in @("$env:LOCALAPPDATA\$prod","$env:APPDATA\$identity","$env:LOCALAPPDATA\$identity","HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$prod","HKCU:\Software\OesteLabF0c736","$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$prod.lnk","$HOME\Desktop\$prod.lnk")){if(Test-Path -LiteralPath $q){throw $q}}
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port | Where-Object {$_ -in @(18493,18494,18495,56381,56382,56383,56384,56385,56999)}){throw 'porta'}
$exe="$HOME\Nova pasta\Dark West Character Sheet\DarkWest.exe"
$h=(Get-FileHash -LiteralPath $exe).Hash
if($h -ne 'd83f50214fa0d76fb10d3541470690b5c3c7a0d0831825b1fc4c870aea487a61'){throw 'instalação'}
New-Item -ItemType Directory -Path $L | Out-Null
icacls $L /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" '*S-1-5-18:(OI)(CI)F'
if($LASTEXITCODE){throw 'ACL'}
Set-Location $L
New-Item -ItemType Directory tmp,art,logs,labtools | Out-Null
$env:TEMP=$env:TMP="$L\tmp"
$env:CARGO_NET_OFFLINE='true'
$env:CI='true'
@{at=[datetime]::UtcNow;installation=$h;version=(Get-Item $exe).VersionInfo.ProductVersion;identifier=$identity;product=$prod;memory=(Get-CimInstance Win32_OperatingSystem | Select-Object Caption,BuildNumber,FreePhysicalMemory,FreeVirtualMemory);drives=(Get-PSDrive C,F | Select-Object Name,Free);node=(node -v);rust=(rustc -V);cargo=(cargo -V);tauri=(node "$env:TAURICLI" -V);npm=(npm.cmd -v)} | ConvertTo-Json -Depth 5 | Set-Content infra.json
foreach($k in 'lab','other'){
 node "$env:TAURICLI" signer generate --ci -w "$L\$k.key" *> "$L\logs\key-$k.txt"
 if($LASTEXITCODE -or !(Test-Path "$L\$k.key.pub")){throw 'chave'}
}
$openssl='C:\Program Files\Git\usr\bin\openssl.exe'
& $openssl req -x509 -newkey rsa:2048 -nodes -keyout local.key -out local.crt -days 2 -subj '/CN=127.0.0.1' -addext 'subjectAltName=IP:127.0.0.1' -addext 'extendedKeyUsage=serverAuth' 2> logs/tls.log
if($LASTEXITCODE){throw 'tls'}
$openssl='C:\Program Files\Git\usr\bin\openssl.exe'
& $openssl req -new -newkey rsa:2048 -nodes -keyout server.key -out server.csr -subj '/CN=127.0.0.1' 2> logs/server.log
if($LASTEXITCODE){throw 'csr'}
"basicConstraints=critical,CA:FALSE","subjectAltName=IP:127.0.0.1","extendedKeyUsage=serverAuth" | Set-Content server.ext -Encoding ascii
& $openssl x509 -req -in server.csr -CA local.crt -CAkey local.key -CAcreateserial -days 1 -extfile server.ext -out server.crt
if($LASTEXITCODE){throw 'x509'}
& $openssl verify -CAfile local.crt -verify_ip 127.0.0.1 server.crt
if($LASTEXITCODE){throw 'verify'}
$plug=Get-Item "$HOME\.cargo\registry\src\*\tauri-plugin-updater-2.14.1"
Copy-Item -LiteralPath $plug.FullName -Destination "$L\labtools\updater" -Recurse
$u="$L\labtools\updater\src\updater.rs"
$raw=[IO.File]::ReadAllText($u)
if(($raw.Split('ClientBuilder::new().user_agent(')).Count -ne 3){throw 'âncoras'}
[IO.File]::WriteAllText($u,$raw.Replace('ClientBuilder::new().user_agent(','ClientBuilder::new().no_proxy().tls_certs_only([reqwest::Certificate::from_pem(include_bytes!("../../../local.crt")).unwrap()]).user_agent('))
Copy-Item "$src\build.ps1","$src\source.cjs" .
& .\build.ps1 candidate
