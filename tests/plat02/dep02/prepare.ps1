$ErrorActionPreference='Stop'
$env:PLAT02_ROOT=(Get-Location).Path
$tag='plat02dep-7a6dfc12'
$lab="F:\$tag"
if(Test-Path -LiteralPath $lab){throw 'já existe'}
$cliRoot="$env:LOCALAPPDATA\npm-cache\_npx\aa8e5c70f9d8d161"
$cli="$cliRoot\node_modules\@supabase\cli-windows-x64\bin\supabase.exe"
$sri=(Get-Content "$cliRoot\package-lock.json" -Raw | ConvertFrom-Json -AsHashtable).packages['node_modules/@supabase/cli-windows-x64'].integrity
$sha=[Convert]::ToHexString([Convert]::FromBase64String($sri.Substring(7))).ToLower()
$tar="$env:LOCALAPPDATA\npm-cache\_cacache\content-v2\sha512\$($sha.Substring(0,2))\$($sha.Substring(2,2))\$($sha.Substring(4))"
if((Get-FileHash $tar -Algorithm SHA512).Hash -ne $sha){throw 'SRI'}
$h=(Get-FileHash $cli).Hash
if($h -ne '8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA'){throw 'CLI'}
if((docker context inspect desktop-linux --format '{{.Endpoints.docker.Host}}') -ne 'npipe:////./pipe/dockerDesktopLinuxEngine'){throw 'pipe'}
if(docker --context desktop-linux ps -aq --filter "name=$tag"){throw 'colisão'}
if(docker --context desktop-linux network ls -q --filter "name=$tag"){throw 'rede'}
if((docker --context desktop-linux info --format '{{.ServerVersion}}') -ne '29.1.3'){throw 'Engine'}
$ports=56381,56382,56383,56384,56385,56999,56386
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port | Where-Object {$_ -in $ports}){throw 'portas'}
New-Item -ItemType Directory -Path $lab | Out-Null
icacls $lab /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" '*S-1-5-18:(OI)(CI)F'
if($LASTEXITCODE){throw 'ACL'}
Get-ChildItem tests/plat02/hist02 -File | Where-Object Extension -in '.txt','.cjs' | ForEach-Object {[IO.File]::WriteAllText("$lab\$($_.Name)",[IO.File]::ReadAllText($_.FullName).Replace('plat02hist-1d99dbb4',$tag))}
Get-ChildItem tests/plat02/dep02 -File | Where-Object Extension -in '.cjs','.ps1' | Copy-Item -Destination $lab
Set-Location $lab
New-Item -ItemType Directory -Path tmp,plan | Out-Null
tar -xf $tar package/bin/supabase.exe
if((Get-FileHash package/bin/supabase.exe).Hash -ne $h){throw 'cache'}
$env:TEMP=$env:TMP="$lab\tmp"
npm.cmd install --prefix . --offline --ignore-scripts --no-audit --no-fund pg@8.16.3
if($LASTEXITCODE){throw 'pg offline'}
node inventory.cjs before
if($LASTEXITCODE){throw 'inventory'}
$os=Get-CimInstance Win32_OperatingSystem
@{at=[datetime]::UtcNow;cliSha=$h;sri=$sri;portsFree=$ports;freeKiB=$os.FreePhysicalMemory;virtualFreeKiB=$os.FreeVirtualMemory;disk=(Get-PSDrive C,F | Select-Object Name,Free);engine=(docker --context desktop-linux info --format '{{.ServerVersion}} {{.MemTotal}} {{.NCPU}}')} | ConvertTo-Json -Depth 5 | Tee-Object -FilePath infra.json
if($LASTEXITCODE){throw 'infra'}
node verify.cjs
if($LASTEXITCODE){throw 'hashes'}
Push-Location plan
try {
 foreach($a in '--version','migration new --help','migration list --help','db push --help','db advisors --help'){
  $flags=$a.Split(' ')
  & "$lab\package\bin\supabase.exe" @flags 2>&1 | Out-File -FilePath "$lab\help.txt" -Append -Encoding utf8
  if($LASTEXITCODE){throw $a}
 }
} finally {Pop-Location}
