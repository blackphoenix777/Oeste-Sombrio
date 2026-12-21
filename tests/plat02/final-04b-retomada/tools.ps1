$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$zip="$env:LOCALAPPDATA\OesteSombrio\FerramentasQA\NSIS\3.13\nsis-3.13.zip"
if((Get-FileHash $zip).Hash -ne 'ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8'){throw 'zip'}
$z=[IO.Compression.ZipFile]::OpenRead($zip)
try{
 foreach($f in $z.Entries){
 if($f.FullName -cnotmatch '^nsis-3\.13/[^:\\]+$' -or $f.FullName -match '(^|/)\.\.?(/|$)' -or (($f.ExternalAttributes -shr 16) -band 0xf000) -notin 0x8000,0x4000 -or ($f.ExternalAttributes -band 1024)){throw 'unsafe path'}
 }
 $z.Entries.Count
}finally{$z.Dispose()}
[IO.Compression.ZipFile]::ExtractToDirectory($zip,$lab)
$ns="$lab/nsis-3.13"
$dll='Plugins/x86-unicode/additional/nsis_tauri_utils.dll'
New-Item -ItemType Directory (Split-Path "$ns/$dll") -Force | Out-Null
Copy-Item -LiteralPath "$env:LOCALAPPDATA/tauri/NSIS/$dll" -Destination "$ns/$dll"
foreach($p in 'home/AppData/Local/tauri','home/tauri'){
 New-Item -ItemType Directory "$lab/$p" | Out-Null
 $x="$lab/$p/NSIS"
 Copy-Item -LiteralPath $ns -Destination $x -Recurse
 if((Get-FileHash "$x/NSIS.exe" -Algorithm SHA1).Hash -ne '6d45d4e8ccf18fe1fdac9164058f356102a2ecf2' -or (Get-FileHash "$x/$dll" -Algorithm SHA1).Hash -ne '75197fee3c6a814fe035788d1c34ead39349b860'){throw 'pin'}
 (Get-FileHash "$x/makensis.exe").Hash
}
. "$lab/env.ps1"
& "$ns/makensis.exe" /VERSION
if($LASTEXITCODE){throw 'version'}
