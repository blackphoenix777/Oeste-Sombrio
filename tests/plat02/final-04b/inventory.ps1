# Read only. Do not resolve, open or execute commands from UninstallString.
param([Parameter(Mandatory)][ValidatePattern('^os4b-[a-f0-9]{12}$')][string]$Id)
$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Requires non-elevated token' }
$qa = "OesteQA" + $Id.Substring(5)
$product = 'Dark West Character Sheet'
$bundle = 'local.qa.' + $Id
$local = [Environment]::GetFolderPath('LocalApplicationData','DoNotVerify')
$roaming = [Environment]::GetFolderPath('ApplicationData','DoNotVerify')
$desktop = [Environment]::GetFolderPath('DesktopDirectory','DoNotVerify')
$programs = [Environment]::GetFolderPath('Programs','DoNotVerify')
$user = [Environment]::GetFolderPath('UserProfile','DoNotVerify')
if (!$user -or !$local -or !$roaming -or !$desktop -or !$programs) { throw 'Unknown folder' }
function Test-PlainRoot([string]$Path) {
    if ($Path -notmatch '^[A-Za-z]:\\' -or ![IO.Directory]::Exists($Path)) { return $false }
    $p = [IO.DirectoryInfo]::new($Path)
    while ($null -ne $p) {
        if ($p.Attributes -band [IO.FileAttributes]::ReparsePoint) { return $false }
        $p = $p.Parent
    }
    return $true
}
function Test-LeafExists([string]$Root,[string]$Leaf) {
    if (!(Test-PlainRoot $Root)) { return 'unknown' }
    try { [void][IO.File]::GetAttributes([IO.Path]::Combine($Root,$Leaf)); return $true }
    catch [IO.FileNotFoundException] { return $false }
    catch [IO.DirectoryNotFoundException] { return $false }
}
function Get-ProductEntry($Base, $Name, $Publisher) {
    $uninstall = $Base.OpenSubKey("Software\Microsoft\Windows\CurrentVersion\Uninstall\$Name",$false)
    $location = $Base.OpenSubKey("Software\$Publisher\$Name",$false)
    $run = $Base.OpenSubKey("Software\Microsoft\Windows\CurrentVersion\Run",$false)
    try {
        $raw = [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames
        $summary = [ordered]@{
            uninstall=($null -ne $uninstall)
            location=($null -ne $location)
            startup=($null -ne $run -and $null -ne $run.GetValue($Name,$null,$raw))
        }
        if ($null -ne $uninstall) {
            $v = $uninstall.GetValue('DisplayVersion','',$raw)
            $summary.version = if ($v -match '^\d+\.\d+\.\d+$') {$v} else {'unknown'}
            $summary.msi = ($uninstall.GetValue('WindowsInstaller',0,$raw) -ne 0)
            $summary.identity = ($uninstall.GetValue('DisplayName','',$raw) -ceq $Name -and $uninstall.GetValue('Publisher','',$raw) -eq $Publisher)
            if ($location) {
                $known = $uninstall.GetValue('InstallLocation','',$raw).Trim('"').TrimEnd('\')
                $summary.consistent = ($known -ne '' -and $location.GetValue('','',$raw).Trim('"').TrimEnd('\') -eq $known)
                $summary.matchesPlannedPath = ($known -eq "$local\$qa")
            }
        }
        return $summary
    } finally {
        foreach ($k in @($uninstall,$location,$run)) { if ($k) { $k.Dispose() } }
    }
}
$views = [ordered]@{}
foreach ($hive in 'CurrentUser','LocalMachine') {
    foreach ($view in 'Registry64','Registry32') {
        $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view)
        try {
            $views["$hive-$view"] = [ordered]@{
                official = Get-ProductEntry $base $product 'stefano'
                qa = Get-ProductEntry $base $qa $qa
            }
        } finally { $base.Dispose() }
    }
}
$wv = [Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine','Registry32')
$client = $wv.OpenSubKey('SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',$false)
try {
    $version = if ($client) { $client.GetValue('pv','') } else { '' }
    if ($version -notmatch '^\d+(\.\d+){3}$') { $version='unknown' }
} finally { if ($client) { $client.Dispose() }; $wv.Dispose() }
[ordered]@{
    nonElevated=$true
    profileMatchesProcess=($identity.Name.Split('\')[-1] -eq (Split-Path $user -Leaf) -and $user -eq $env:USERPROFILE)
    normalLocal=($local -eq "$user\AppData\Local" -and $env:LOCALAPPDATA -eq $local -and (Test-PlainRoot $local))
    normalRoaming=($roaming -eq "$user\AppData\Roaming" -and $env:APPDATA -eq $roaming -and (Test-PlainRoot $roaming))
    normalDesktop=($desktop -eq "$user\Desktop" -and (Test-PlainRoot $desktop))
    normalPrograms=($programs -eq "$roaming\Microsoft\Windows\Start Menu\Programs" -and (Test-PlainRoot $programs))
    webviewOverride=!!($env:WEBVIEW2_USER_DATA_FOLDER -or $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS)
    webview=$version
    views=$views
    official=[ordered]@{
        process=@(Get-Process -Name DarkWest -ErrorAction SilentlyContinue).Count
        desktop=Test-LeafExists $desktop "$product.lnk"
        programs=Test-LeafExists $programs "$product.lnk"
    }
    qa=[ordered]@{
        process=@(Get-Process -Name $qa -ErrorAction SilentlyContinue).Count
        install=Test-LeafExists $local $qa
        local=Test-LeafExists $local $bundle
        roaming=Test-LeafExists $roaming $bundle
        desktop=Test-LeafExists $desktop "$qa.lnk"
        programs=Test-LeafExists $programs "$qa.lnk"
        group=Test-LeafExists $programs $qa
    }
} | ConvertTo-Json -Depth 6 -Compress
