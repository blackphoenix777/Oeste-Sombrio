[CmdletBinding(DefaultParameterSetName='Build')]
param(
    [Parameter(ParameterSetName='Build')][switch]$SkipPublish,
    [Parameter(ParameterSetName='Build')][string]$PrivateKeyPath,
    [Parameter(ParameterSetName='Build')][string]$ReleaseNotes = 'Atualizacao do Oeste Sombrio.',
    [Parameter(Mandatory,ParameterSetName='Workflow')][switch]$WorkflowDraft,
    [string]$TagName
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$repo = 'blackphoenix777/Oeste-Sombrio'
$config = 'src-tauri/tauri.conf.json'
$conf = Get-Content -LiteralPath $config -Encoding UTF8 -Raw | ConvertFrom-Json
$version = $conf.version
if (!$PSBoundParameters.ContainsKey('TagName') -and !$env:GITHUB_ACTIONS) { $TagName = "v$version" }
if ($version -cnotmatch '^(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*)){2}$' -or $TagName -cne "v$version") { throw 'tag' }
if (!$SkipPublish) {
    if (Test-Path -LiteralPath 'database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO') { throw 'COM-16' }
    $sha = [Security.Cryptography.SHA256]::Create()
    $pin = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($conf.plugins.updater.pubkey))).Replace('-', '')
    if ($conf.identifier -cne 'com.stefano.darkwest' -or $pin -ne 'eafb54a8aab882549bfcbb932e861d3ecfab4cfd8f77c76cd0de13250cb8521c') {
        throw 'product identity'
    }
    if ($env:GITHUB_ACTIONS -and !$WorkflowDraft) { throw 'workflow requires separate draft step' }
}
if ($WorkflowDraft) {
    if ($env:GITHUB_ACTIONS -cne 'true' -or $env:GITHUB_EVENT_NAME -cne 'workflow_dispatch' -or
        $env:GITHUB_REPOSITORY -cne $repo -or $env:GITHUB_REF -cne 'refs/heads/main' -or
        $env:VALIDATED_ID -cnotmatch '^release-[a-f0-9]{32}$' -or $env:VALIDATED_SHA -notmatch '^[a-f0-9]{64}$') {
        throw 'missing workflow approval'
    }
    $id = $env:VALIDATED_ID
    $expected = $env:VALIDATED_SHA
    $root = Join-Path ([IO.Path]::GetTempPath()) $id
} else {
    $id = 'release-' + [guid]::NewGuid().ToString('N')
    $root = Join-Path ([IO.Path]::GetTempPath()) $id
    New-Item -ItemType Directory -Path $root | Out-Null
    try {
        if ($PrivateKeyPath) { $env:TAURI_SIGNING_PRIVATE_KEY = (Resolve-Path -LiteralPath $PrivateKeyPath).Path }
        $expected = ''
        & node scripts/release.cjs $root $TagName $ReleaseNotes | ForEach-Object {
            if ($_ -cmatch '^RECEIPT=([0-9a-f]{64})$') { $expected = $Matches[1] }
            else { Write-Host $_ }
        }
        if ($LASTEXITCODE -ne 0) { throw "release validation failed ($LASTEXITCODE)" }
    } finally {
        Remove-Item Env:TAURI_SIGNING_PRIVATE_KEY,Env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD -ErrorAction SilentlyContinue
    }
    if (!$expected) { throw 'missing receipt' }
}

# Keep read handles open across the last comparison and the entire transfer.
$handles = @()
try {
    $receipt = Join-Path $root 'receipt.json'
    $handles += [IO.File]::Open($receipt, 'Open', 'Read', 'Read')
    if ((Get-FileHash -LiteralPath $receipt).Hash -ne $expected) { throw 'receipt changed' }
    $record = Get-Content -LiteralPath $receipt -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($record.tag -cne $TagName -or $record.config -ne (Get-FileHash $config).Hash -or $record.hashes.Count -ne 3) {
        throw 'validated inputs changed'
    }
    $asset = "Dark.West.Character.Sheet_" + $version + '_x64-setup.exe'
    $files = @("$root/assets/$asset", "$root/assets/$asset.sig", "$root/assets/latest.json")
    for ($i = 0; $i -lt 3; $i++) {
        $handles += [IO.File]::Open($files[$i], 'Open', 'Read', 'Read')
        if ((Get-FileHash -LiteralPath $files[$i]).Hash -ne $record.hashes[$i]) { throw "asset changed $i" }
    }
    foreach ($image in @($record.binary, $files[0])) {
        $pe = [Diagnostics.FileVersionInfo]::GetVersionInfo($image)
        if ("$($pe.FileMajorPart).$($pe.FileMinorPart).$($pe.FileBuildPart)" -cne $version -or $pe.FilePrivatePart -ne 0) {
            throw 'PE version'
        }
    }
    $bin = [IO.File]::ReadAllBytes($record.binary)
    if ([BitConverter]::ToUInt16($bin, [BitConverter]::ToInt32($bin, 60) + 4) -ne 0x8664) { throw 'PE architecture' }

    if ($SkipPublish) {
        if ($env:GITHUB_ACTIONS -ceq 'true') {
            Add-Content -LiteralPath $env:GITHUB_OUTPUT -Value "id=$id","sha=$expected" -Encoding utf8
        }
        Write-Output "Validated $TagName $root"
        return
    }
    & gh release create $TagName @files --repo $repo --verify-tag --draft --title "Dark West $TagName" --notes 'Revisao manual pendente.'
    if ($LASTEXITCODE -ne 0) { throw 'draft failed' }
} finally {
    foreach ($handle in $handles) { $handle.Dispose() }
}
