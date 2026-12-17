param([guid]$Run,[string]$Destino)
$ErrorActionPreference='Stop'
if($env:COR21_MODE -cne 'HOM-LOCAL' -or $env:COR21_RUN -ne $Run.ToString() -or
 $Destino -cne 'F:\plat02db1-74d9a1' -or (Get-Item -LiteralPath $Destino).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'modo'}
. "$PSScriptRoot\..\dep03b2-r1-cor\amostrar.ps1"
$t0=[datetimeoffset]::UtcNow
$op=[guid]::NewGuid()
try{
 Get-CorAmostras -Execucao $Run -Operacao $op -Cenario 'COR21' -Quantidade 60 |
  ForEach-Object {$_|ConvertTo-Json -Depth 8 -Compress|Add-Content -LiteralPath "$Destino\host21.ndjson"}
}finally{
 Get-CorAvast -Execucao $Run -Inicio $t0 -Fim ([datetimeoffset]::UtcNow) |
  ForEach-Object {$_|ConvertTo-Json -Depth 5 -Compress|Add-Content -LiteralPath "$Destino\amsi21.ndjson"}
}
