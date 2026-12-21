$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$id=Split-Path $lab -Leaf
if($id -notmatch '^os4b-[a-f0-9]{12}$' -or (Get-Item $lab).LinkType -or [IO.File]::ReadAllText("$lab/owner") -cne $id){throw "lab"}
$rust="$env:USERPROFILE\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin"
$pwsh=(Get-Command pwsh).Source
$allowed=@('SystemRoot','WINDIR','ComSpec','PATHEXT','SystemDrive','PROCESSOR_ARCHITECTURE','ProgramFiles','ProgramFiles(x86)','ProgramW6432','ProgramData','CommonProgramFiles','CommonProgramFiles(x86)','ALLUSERSPROFILE','NUMBER_OF_PROCESSORS','OS','PSModulePath')
foreach($name in [Environment]::GetEnvironmentVariables().Keys){if($name -notin $allowed){[Environment]::SetEnvironmentVariable($name,$null,'Process')}}
$env:Path="$rust;C:\Program Files\nodejs;$(Split-Path $pwsh);$env:SystemRoot\System32;$env:SystemRoot;C:\Program Files\Git\cmd"
$env:LOCALAPPDATA=$env:APPDATA=$env:USERPROFILE=$env:HOME=$env:TEMP=$env:TMP="$lab\home"
$env:CARGO_HOME="$lab\cargo"
$env:CARGO_NET_OFFLINE="true"
$env:CARGO_INCREMENTAL="0"
$env:CARGO_BUILD_JOBS='2'
$env:CI="true"
$env:CARGO_TARGET_DIR="$lab\target"
$env:NPM_CONFIG_CACHE="$lab\cache"
$env:NPM_CONFIG_USERCONFIG="$lab\home\user.rc"
$env:NPM_CONFIG_GLOBALCONFIG="$lab\home\global.rc"
Set-Location "$lab/clean"
