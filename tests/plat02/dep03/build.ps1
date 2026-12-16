param([ValidateSet('a','b','c','candidate','repeat','next')][string]$k)
$ErrorActionPreference='Stop'
$L='F:\oeste-dep03-f0c736'
if((Get-Location).Path -ne $L){throw 'raiz'}
$env:CARGO_NET_OFFLINE='true'
$env:CARGO_PROFILE_RELEASE_OPT_LEVEL='0'
$env:CARGO_PROFILE_RELEASE_DEBUG='0'
$env:CARGO_BUILD_JOBS='2'
$env:CARGO_PROFILE_RELEASE_INCREMENTAL='false'
$fast="$env:LOCALAPPDATA\Temp\oeste-dep03-f0c736"
if(!(Test-Path $fast)){
 New-Item -ItemType Directory -Path $fast|Out-Null
 icacls $fast /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" '*S-1-5-18:(OI)(CI)F'
 if($LASTEXITCODE){throw 'ACL'}
 New-Item -ItemType Directory -Path "$fast\tmp"|Out-Null
}
$env:CARGO_TARGET_DIR=if($k -ne 'candidate'){"$fast\build2"}else{"$fast\build1"}
$env:TEMP=$env:TMP="$fast\tmp"
$env:CI='true'
$env:TAURI_SIGNING_PRIVATE_KEY="$L\lab.key"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD=''
$env:HTTP_PROXY=$env:HTTPS_PROXY='http://127.0.0.1:1'
$start=[datetime]::UtcNow
node source.cjs $k
if($LASTEXITCODE){throw 'origem'}
Push-Location "$L\$k\src-tauri"
try{
 $bundle=if($k -in 'candidate','repeat'){'nsis,msi'}else{'nsis'}
 node "$env:TAURICLI" build --ci -b $bundle -- --locked --offline *> "$L\logs\$k.log"
 if($LASTEXITCODE){Get-Content "$L\logs\$k.log" -Tail 16;throw 'build'}
 $release="$env:CARGO_TARGET_DIR\release"
 $name='OesteDEP03f0c736'
 Copy-Item "$release\$name.exe" "$L\art\$k.bin"
 foreach($fmt in $bundle.Split(',')){
 $ext=if($fmt -eq 'nsis'){'exe'}else{'msi'}
 $version=(Get-Content "$L\art\$k.json" -Raw | ConvertFrom-Json).version
 $f=Get-ChildItem "$release\bundle\$fmt\*$version*.$ext"
 if($f.Count -ne 1){throw 'artefato'}
 Copy-Item -LiteralPath $f.FullName -Destination "$L\art\$k.$ext"
 Copy-Item -LiteralPath ($f.FullName+'.sig') -Destination "$L\art\$k.$ext.sig"
 }
 @{start=$start;end=[datetime]::UtcNow;files=(Get-ChildItem "$L\art\$k.*" | ForEach-Object {@{name=$_.Name;bytes=$_.Length;sha256=(Get-FileHash $_).Hash}})}|ConvertTo-Json -Depth 5|Set-Content "$L\logs\$k-build.json"
} finally {Pop-Location}
Get-Content "logs\$k-build.json"
