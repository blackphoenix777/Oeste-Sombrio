$ErrorActionPreference='Stop'
$lab='F:\plat02db1-74d9a1'
if((Resolve-Path -LiteralPath $lab).Path -cne 'F:\plat02db1-74d9a1' -or
   (Get-Item -LiteralPath $lab -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'raiz'}
if(Get-ChildItem -LiteralPath $lab -Recurse -Force -Attributes ReparsePoint){throw 'link'}
$proof=Get-Content -LiteralPath "$lab\out17.json" -Raw | ConvertFrom-Json
if($proof.matched.same -ne $true -or $proof.clean.state.Count -ne 6 -or $proof.sessions.final -ne 0 -or
   $proof.final17.state.fase -ne 'fechado' -or $proof.final17.files -ne 0 -or
   (Get-FileHash -LiteralPath "$lab\inventory17.tsv").Hash -ne $proof.inventory17.sha){throw 'provas'}
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port | Where-Object {$_ -in $proof.infra.portsFree}){throw 'portas'}
Remove-Item -LiteralPath 'F:\plat02db1-74d9a1' -Recurse -Force
if(Test-Path -LiteralPath $lab){throw 'resíduo'}
Write-Output 'Diretório temporário removido e portas livres.'
