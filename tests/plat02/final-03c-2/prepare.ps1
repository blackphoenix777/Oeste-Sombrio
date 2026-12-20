param([Parameter(Mandatory)][ValidatePattern('^os3c2-[0-9a-f]{16}$')][string]$Id, [switch]$Reuse)
$ErrorActionPreference='Stop'
$root=Join-Path $env:LOCALAPPDATA "Temp\$Id"
$owner=Join-Path $root 'owner'
$src=(Resolve-Path "$PSScriptRoot\..\..\..\src-tauri").Path
$utf=[Text.UTF8Encoding]::new($false)
if(!$Reuse){
    New-Item -Path $root -ItemType Directory | Out-Null
    [IO.File]::WriteAllText($owner,$Id,$utf)
    New-Item -Path "$root\src" -ItemType Directory | Out-Null
}
if([IO.File]::ReadAllText($owner) -cne $Id -or (Get-Item $root).LinkType -or (Get-Item "$root\src").LinkType){throw 'owner'}
$manifest=[IO.File]::ReadAllText("$src\Cargo.toml")
foreach($row in @(
    @{old='crate-type = ["staticlib", "cdylib", "rlib"]';new='crate-type = ["rlib"]'}
    @{old='tauri = { version = "2.11.2", features = [] }';new='tauri = { version = "2.11.2", features = ["test"] }'}
)){
    if([regex]::Matches($manifest,[regex]::Escape($row.old)).Count -ne 1){throw 'Cargo baseline'}
    $manifest=$manifest.Replace($row.old,$row.new)
}
$lock='4339e9f99d0367a285969a8a23ca20bef96b629d3bfb662cee1df26efccf6c85'
if((Get-FileHash "$src\Cargo.lock").Hash -ne $lock){throw 'lock'}
Copy-Item "$src\Cargo.lock" $root
Copy-Item "$PSScriptRoot\qa.rs" "$root\src"
[IO.File]::WriteAllText("$root\Cargo.toml",$manifest,$utf)
[IO.File]::WriteAllText("$root\src\lib.rs",[IO.File]::ReadAllText("$src\src\update_http.rs")+[Environment]::NewLine+'#[cfg(test)] mod qa;'+[Environment]::NewLine,$utf)
# Mock Tauri still imports TaskDialogIndirect. Embed the v6 dependency only in QA.
$build=@"
fn main() {
    println!("cargo:rustc-link-arg=/MANIFEST:EMBED");
    println!("cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' name='Microsoft.Windows.Common-Controls' version='6.0.0.0' processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'");
}
"@
[IO.File]::WriteAllText("$root\build.rs",$build,$utf)
$env:CARGO_NET_OFFLINE='true'
$env:CARGO_INCREMENTAL='0'
$env:CARGO_PROFILE_TEST_DEBUG='0'
$env:CARGO_PROFILE_DEV_DEBUG='0'
$env:CARGO_TARGET_DIR="$root\target"
Set-Location -LiteralPath $root
cargo test --offline --locked -j 2 --lib --no-run
if($LASTEXITCODE -or (Get-FileHash "$root\Cargo.lock").Hash -ne $lock){throw 'build'}
