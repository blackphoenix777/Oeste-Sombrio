# Futuro ensaio R1-INFRA. Funções sem chamadas na importação. Saída só por pipeline.
function Get-CorAmostras {
 [CmdletBinding()]
 param([Parameter(Mandatory)][guid]$Execucao,[Parameter(Mandatory)][guid]$Operacao,
 [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_.-]{1,64}$')][string]$Cenario,
 [ValidateRange(1,100)][int]$Tentativa=1,[ValidateRange(1,120)][int]$Quantidade=60)
 $clock=[Diagnostics.Stopwatch]::StartNew()
 $counters=[ordered]@{
  disponivel='\Memória\MBytes disponíveis'
  comprometida='\Memória\Bytes confirmados'
  limite='\Memória\Limite de confirmação'
  entrada='\Memória\Entrada de páginas/s'
  saida='\Memória\Saída de páginas/s'
  leituras='\Memória\Leituras de página/s'
  cpu='\Processador(_total)\% tempo de processador'
  latencia='\Disco físico(*)\Média de disco s/transferência'
  transferencias='\Disco físico(*)\Transferências de disco/s'
  pagina='\Arquivo de paginação(_total)\% uso'
 }
 $prior=@{}
 try {
  Get-Counter -Counter @($counters.Values) -SampleInterval 5 -MaxSamples $Quantidade -ErrorAction Stop | ForEach-Object {
   $sample=$_
   $row=[ordered]@{run=$Execucao;op=$Operacao;name=$Cenario;attempt=$Tentativa;utc=$sample.Timestamp.ToUniversalTime().ToString('o');ms=$clock.ElapsedMilliseconds}
   foreach($metric in $counters.Keys){
    $filter=$counters[$metric]
    $values=@($sample.CounterSamples|Where-Object {($_.Path -replace '^\\\\[^\\]+','') -like $filter})
    $row[$metric]=@($values|ForEach-Object {
      [ordered]@{disk=if($metric -in 'latencia','transferencias'){$_.InstanceName -replace '[^0-9a-zA-Z: _]',''}
       valor=if($_.Status -in 0,1 -and [double]::IsFinite($_.CookedValue)){$_.CookedValue}else{$null}}
    })
    if(!$values.Count){$row[$metric]=$null}
   }
   $row.processos=@(Get-Process -Name 'Avast*','asw*','Docker Desktop','com.docker*','Vmmem*','wsl*','pwsh','node','codex','supabase' -ErrorAction SilentlyContinue|ForEach-Object {
     $idProc=$_.Id
     $sec=$_.CPU
     $last=$prior[$idProc]
     $percent=if($last -and $null -ne $sec -and $null -ne $last.sec -and $sec -ge $last.sec -and $row.ms -gt $last.ms){
       100000*($sec-$last.sec)/($row.ms-$last.ms)/[Environment]::ProcessorCount
     }
     $prior[$idProc]=@{sec=$sec;ms=$row.ms}
     [ordered]@{pid=$idProc;nome=$_.ProcessName;residente=$_.WorkingSet64;privada=$_.PrivateMemorySize64;cpu=$percent}
   })
   [pscustomobject]$row
  }
 } catch {
  [pscustomobject]@{run=$Execucao;op=$Operacao;name=$Cenario;attempt=$Tentativa;utc=[DateTime]::UtcNow.ToString('o');ms=$clock.ElapsedMilliseconds;coleta='indisponivel'}
 } finally {$clock.Stop()}
}
function Get-CorAvast {
 param([Parameter(Mandatory)][guid]$Execucao,[Parameter(Mandatory)][datetimeoffset]$Inicio,
       [Parameter(Mandatory)][datetimeoffset]$Fim)
 if($Fim -le $Inicio -or ($Fim-$Inicio).TotalHours -gt 12){throw 'intervalo'}
 $file=Join-Path $env:ProgramData 'AVAST Software\Avast\log\AvastSvc.log'
 $stream=$null
 try {
  $stream=[IO.File]::Open($file,'Open','Read','ReadWrite, Delete')
  $reader=[IO.StreamReader]::new($stream)
  $max=$stream.Length
  while($stream.Position -le $max -and ($null -ne ($l=$reader.ReadLine()))){
   if($l -notmatch '^\[([\d\- :.]+)\].*\[AMSI\s*\]\[\s*(\d+):'){
    if($l -notmatch '^\[([\d\- :.]+)\].*\[AMSI\s*\]\s+\[\s*(\d+):'){continue}
   }
   $pidAv=$Matches[2]
   $ts=[datetimeoffset]::ParseExact($Matches[1]+' +00:00','yyyy-MM-dd HH:mm:ss.fff zzz',[cultureinfo]::InvariantCulture)
   if($ts -lt $Inicio -or $ts -gt $Fim){continue}
   if($l -notmatch 'Rpc_AavmAmsiScan took (\d+) ms, status:(\d+) infected:(\d+).*\\pwsh.exe\((\d+)\)'){continue}
   $lat=$Matches[1];$status=$Matches[2];$inf=$Matches[3];$client=$Matches[4]
   $target=if($l -match 'pszName:[^ ]*\\(tests\\plat02\\dep03b[12][A-Za-z0-9-]*\\[A-Za-z0-9_-]+\.ps1) '){$Matches[1]}else{$null}
   [pscustomobject]@{run=$Execucao;utc=$ts.UtcDateTime.ToString('o');modulo='AMSI';avast=$pidAv;cliente=$client;arquivo=$target;ms=$lat;status=$status;infected=$inf;decisao='sem veredito adicional'}
  }
 }catch{[pscustomobject]@{run=$Execucao;coleta='indisponivel'}}finally{if($stream){$stream.Dispose()}}
}
