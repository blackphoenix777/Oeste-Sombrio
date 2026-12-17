# PowerShell 7. Somente em clone local novo depois de autorização própria.
[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet('HOM-LOCAL')][string]$Modo,
 [Parameter(Mandatory)][guid]$Execucao,[Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{64}$')][string]$Manifesto,
 [Parameter(Mandatory)][string]$Infra)
$ErrorActionPreference='Stop'
if($Modo -cne 'HOM-LOCAL' -or $Execucao -eq [guid]::Empty){throw 'modo'}
$env:GIT_NO_LAZY_FETCH='1'
$root=$PWD.Path
function Assert-CorLocal([string]$Nome){
 if($Nome -notmatch '^[A-Za-z]:\\' -or [IO.DriveInfo]::new([IO.Path]::GetPathRoot($Nome)).DriveType -ne 'Fixed'){throw 'destino não local'}
 $next=[IO.Path]::GetFullPath($Nome)
 while($next){
  if((Test-Path -LiteralPath $next) -and ((Get-Item -Force -LiteralPath $next).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'redirecionamento'}
  $next=[IO.Path]::GetDirectoryName($next)
 }
}
Assert-CorLocal $root
Assert-CorLocal $Infra
Assert-CorLocal 'F:\plat02db1-74d9a1'
if($root -notmatch '^[A-Za-z]:\\' -or !(Test-Path -LiteralPath "$root\.git" -PathType Container) -or
 (git status --porcelain) -or (git branch --show-current) -ne 'feature/plat02-stash-backend'){throw 'clone'}
if($Infra -notmatch '^[A-Za-z]:\\' -or (Get-Item -LiteralPath $Infra).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'escopo'}
$gate=Get-Content -Raw -LiteralPath $Infra|ConvertFrom-Json
if($gate.run -ne $Execucao -or $gate.head -ne (git rev-parse HEAD) -or $gate.etapa -cne 'R1-INFRA' -or
 $gate.parecer -cne 'APROVADO' -or $gate.avast -ne $true -or $gate.isolado -ne $true -or
 [datetimeoffset]::Parse($gate.ate) -le [datetimeoffset]::UtcNow){throw 'pré-requisito'}
$dir="$root\tests\plat02\dep03b2-r1-cor2"
$docs="$root\database\plat02-stash"
$old="$root\tests\plat02\dep03b2"
$r1="$root\tests\plat02\dep03b2-r1"
$cor="$root\tests\plat02\dep03b2-r1-cor"
if(git diff --name-only 16f77e53d0e5b36a82f7158a45459f3d96fc0904 HEAD -- tests/plat02/dep03b1 tests/plat02/dep03b2 tests/plat02/hist02 tests/plat02/dep02 tests/plat02/dep03b2-r1 tests/plat02/dep03b2-r1-cor){throw 'executor'}
function Get-CorBlob([string]$Objeto){
 $i=[Diagnostics.ProcessStartInfo]::new('git')
 $i.UseShellExecute=$false;$i.RedirectStandardOutput=$true;$i.WorkingDirectory=$root;$i.CreateNoWindow=$true
 foreach($a in 'cat-file','blob',$Objeto){$i.ArgumentList.Add($a)}
 $child=[Diagnostics.Process]::Start($i);$stream=[IO.MemoryStream]::new()
 try{$child.StandardOutput.BaseStream.CopyTo($stream);$child.WaitForExit();if($child.ExitCode){throw 'blob'};return ,$stream.ToArray()}
 finally{$child.Dispose();$stream.Dispose()}
}
$records=@{}
foreach($series in 19,20,21){
 $index=Get-CorBlob ("HEAD:database/plat02-stash/"+$series+"-manifesto-sha256.tsv")
 $expected=@{19='5a985b6d083b2bc219ad95bbc3139f442ecba57f3dc5771b95812e59fcc55ba7';20='5aa95db385b38cd70a2c5be49e622926e7aaf4c6f852d5cfedaaf06f673d5944';21=$Manifesto}
 if([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($index)) -ne $expected[$series]){throw 'índice'}
 foreach($row in ([Text.Encoding]::UTF8.GetString($index)|ConvertFrom-Csv -Delimiter ([char]9))){
  $b=Get-CorBlob ($row.commit_local+':'+$row.arquivo)
  if($b.Length -ne $row.bytes -or [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)) -ne $row.sha256 -or
   (git rev-parse ('HEAD:'+$row.arquivo)) -ne (git rev-parse ($row.commit_local+':'+$row.arquivo))){throw 'integridade'}
  $records[$row.arquivo]=$b
 }
}
. "$root\tests\plat02\dep03b1\context.ps1"
if(Test-Path -LiteralPath $lab){throw 'laboratório ocupado'}
$env:COR21_MODE=$Modo
if($env:PLAT02_ROOT -cne $root){throw 'raiz do clone'}
$env:COR21_RUN=$Execucao.ToString()
$env:COR21_HASH=$Manifesto
$env:GIT_NO_LAZY_FETCH='1'
function Invoke-CorProcess([int]$Segundos,[string]$Binario,[string[]]$Parametros){
 $info=[Diagnostics.ProcessStartInfo]::new($Binario)
 $info.WorkingDirectory=$PWD.Path;$info.UseShellExecute=$false;$info.CreateNoWindow=$true
 $info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
 foreach($arg in $Parametros){$info.ArgumentList.Add($arg)}
 $sw=[Diagnostics.Stopwatch]::StartNew()
 $child=[Diagnostics.Process]::Start($info)
 try{
  $err=$child.StandardError.ReadToEndAsync();$out=$child.StandardOutput.ReadToEndAsync()
  if(!$child.WaitForExit($Segundos*1000)){throw "INCERTO PID $($child.Id) sem repetição"}
  if($child.ExitCode){throw "falha do subprocesso $($child.Id) código $($child.ExitCode)"}
  if($Binario -eq 'docker.exe'){return $out.Result.Trim()}
 }finally{$sw.Stop();Write-Information ("UTC "+[datetime]::UtcNow.ToString('o')+" PID "+$child.Id+" ms "+$sw.ElapsedMilliseconds);$child.Dispose()}
}
function Invoke-CorNode {Invoke-CorProcess 900 'node.exe' $args}
function Get-CorEngine {Invoke-CorProcess 8 'docker.exe' (@('--context','desktop-linux')+$args)}
function Wait-CorEndpoint([int]$Porta,[string]$Caminho){
 if($Porta -notin 56382,56383,56385){throw 'porta'}
 $sw=[Diagnostics.Stopwatch]::StartNew()
 while($sw.Elapsed.TotalSeconds -lt 60){
  try{if((Invoke-WebRequest -NoProxy -MaximumRedirection 0 -TimeoutSec 3 "http://127.0.0.1:$Porta/$Caminho").StatusCode -eq 200){return}}catch{}
  Start-Sleep -Seconds 1
 }
 throw 'serviço'
}
if((Get-CorEngine info --format '{{.ServerVersion}}') -ne '29.1.3' -or
 (Get-CorEngine ps -aq --filter "name=$tag") -or (Get-CorEngine network ls -q --filter "name=$tag") -or
 (Get-CorEngine volume ls -q --filter "name=$tag")){throw 'recursos'}
$ports=56381,56382,56383,56384,56385,56999,56386
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port|Where-Object {$_ -in $ports}){throw 'portas'}
$cli="$env:LOCALAPPDATA\npm-cache\_npx\aa8e5c70f9d8d161\node_modules\@supabase\cli-windows-x64\bin\supabase.exe"
$h=(Get-FileHash -LiteralPath $cli).Hash
if($h -ne '8A8C5C9F630881AC2DC943236E3AA905D7336BD0E4ED3A978BAD08D3DEF8C7AA'){throw 'CLI'}
# INFRA deve ter preparado um pai privado. Nunca relaxar ACLs.
if($gate.raizPrivada -cne $lab -or $gate.aclPrivada -ne $true){throw 'raiz'}
New-Item -ItemType Directory -Path $lab | Out-Null
$me=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$acl=Get-Acl -LiteralPath $lab
foreach($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
 if($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -notin $me,'S-1-5-18','S-1-5-32-544'){throw 'ACL não privada'}
}
Set-Location -LiteralPath $lab
New-Item -ItemType Directory -Path tmp,plan,package/bin -Force|Out-Null
Copy-Item -LiteralPath $cli -Destination package/bin/supabase.exe
$env:TEMP=$env:TMP="$lab\tmp"
foreach($folder in 'hist02','dep02','dep03b1'){
 Get-ChildItem "$root\tests\plat02\$folder" -File|Where-Object Extension -in '.txt','.cjs'|Copy-Item -Destination .
}
foreach($k in 'refresh','install','check18','post','plus','inventario','pronto','base'){Copy-Item -LiteralPath "$old\$k.cjs" -Destination .}
foreach($k in 'aplicar','auditar'){Copy-Item -LiteralPath "$r1\$k.cjs" -Destination .}
foreach($k in 'adversarios','observador'){
 [IO.File]::WriteAllBytes("$lab\$k.cjs",$records["tests/plat02/dep03b2-r1-cor/$k.cjs"])
}
foreach($file in $records.Keys|Where-Object {$_ -like 'tests/plat02/dep03b2-r1-cor2/*.cjs'}){
 if($file -notlike '*/fixtures.cjs'){[IO.File]::WriteAllBytes((Join-Path $lab (Split-Path $file -Leaf)),$records[$file])}
}
[IO.File]::WriteAllBytes("$lab\security12.txt",$records['tests/plat02/dep03b2-r1-cor2/renovacao.txt'])
$units=foreach($f in ($records.Keys|Sort-Object)){
 if($f -match '^database/plat02-stash/experimentais-dep03b2-r1-cor2?/((1[2-9])-[a-z0-9-]+\.sql)$'){
  $name=$Matches[1]
  [IO.File]::WriteAllBytes("$lab\tmp\$name",$records[$f])
  @{pos=[int]$Matches[2];name=$name;sha=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($records[$f])).ToLowerInvariant();size=$records[$f].Length}
 }
}
if($units.Count -ne 8){throw 'SQL'}
$units|Sort-Object pos|ConvertTo-Json|Set-Content unidades21.json
foreach($n in 'dominio','regimes'){
 $body=if($n -eq 'dominio'){'dep03b2-r1-cor/dominio-cor.txt'}else{'dep03b2-r1/regimes.txt'}
 $parts=foreach($part in 'dep03b2-r1-cor/inicio.txt','dep03b2-r1/comum.txt',$body,'dep03b2-r1-cor/fim.txt'){
  [Text.Encoding]::UTF8.GetString($records["tests/plat02/$part"])
 }
 [IO.File]::WriteAllText("$lab\$n-21.cjs",($parts -join [char]10))
}
@{at=[datetime]::UtcNow;portsFree=$ports;cliSha=$h;run=$Execucao;head=$gate.head}|ConvertTo-Json|Set-Content infra.json
Invoke-CorNode inventory.cjs before
Invoke-CorNode verify.cjs
Invoke-CorNode env.cjs init
$until=[datetime]::UtcNow.AddSeconds(80)
do{
 Start-Sleep -Seconds 1
 $healthy=Get-CorEngine inspect "$tag-db" --format '{{.State.Health.Status}}'
}until($healthy -eq 'healthy' -or [datetime]::UtcNow -ge $until)
if($healthy -ne 'healthy'){throw 'DB'}
Invoke-CorNode peer.cjs
Invoke-CorNode services.cjs one
Wait-CorEndpoint 56382 health
Invoke-CorNode services.cjs two
Invoke-CorNode storage.cjs
Wait-CorEndpoint 56385 status
Invoke-CorNode services.cjs three
Wait-CorEndpoint 56383 ''
$owner=@{}
foreach($k in 'db','auth','rest','peer','storage','rt'){
 $record=(Get-CorEngine inspect "$tag-$k" --format '{{.Id}} {{index .Config.Labels "suite"}}').Split(' ')
 if($record[1] -ne $tag -or $record[0] -notmatch '^[0-9a-f]{64}$'){throw 'identidade'}
 $owner["$tag-$k"]=$record[0]
}
$owner|ConvertTo-Json|Set-Content owned21.json
Invoke-CorNode hist.cjs boot
Invoke-CorNode pronto.cjs
Invoke-CorNode cli.cjs
Invoke-CorNode stage.cjs 0
Invoke-CorNode suite.cjs build
Invoke-CorNode assemble.cjs corte fixtures witness probe race audit17 incidents
Invoke-CorNode corte.cjs corte
Invoke-CorNode catalog.cjs 39
Invoke-CorNode advance.cjs
Invoke-CorNode catalog.cjs 45
Invoke-CorNode regress.cjs prepare
Invoke-CorNode fixtures.cjs fixtures
Invoke-CorNode suite.cjs security12 objects12 privacy12 com2112 boundary12 run:server09 run:attack09 rev absent ret
Invoke-CorNode witness.cjs witness
Invoke-CorNode apply.cjs
Start-Sleep -Seconds 4
Invoke-CorNode catalog.cjs final
foreach($k in 'probe','race','audit17','incidents'){Invoke-CorNode "$k.cjs" $k}
Invoke-CorNode completeInventory.cjs
Invoke-CorNode inventory17.cjs
Invoke-CorNode "$root\tests\plat03\safety.cjs"
Invoke-CorNode finish17.cjs
Invoke-CorNode base.cjs integral
Copy-Item -LiteralPath allfinal.json -Destination antes18.json
Invoke-CorNode refresh.cjs
Invoke-CorNode install.cjs dry
Invoke-CorNode install.cjs
Invoke-CorNode post.cjs
Copy-Item -LiteralPath post18.json -Destination entrada18.json
Invoke-CorNode check18.cjs
Invoke-CorNode plus.cjs
Invoke-CorNode post.cjs
Invoke-CorNode auditar.cjs antes
Invoke-CorNode aplicar.cjs dry
Invoke-CorNode aplicar.cjs
Invoke-CorNode auditar.cjs instalado
# Preservar também o executor histórico montado no laboratório.
Rename-Item -LiteralPath "$lab\fixtures.cjs" -NewName 'fixtures17.cjs'
[IO.File]::WriteAllBytes("$lab\fixtures.cjs",$records['tests/plat02/dep03b2-r1-cor2/fixtures.cjs'])
$collect=[PowerShell]::Create()
try{
 $null=$collect.AddCommand("$dir\coleta.ps1").AddParameter('Run',$Execucao).AddParameter('Destino',$lab)
 $job=$collect.BeginInvoke()
 Invoke-CorProcess 10800 'node.exe' @('bateria.cjs','HOM-LOCAL')
}finally{
 try{if($job -and !$job.IsCompleted){$collect.Stop()}}finally{$collect.Dispose()}
}
Invoke-CorNode sessions21.cjs
Invoke-CorNode clean21.cjs
Invoke-CorNode inventory.cjs after
if([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port|Where-Object {$_ -in $ports}){throw 'porta retida'}
@{at=[datetime]::UtcNow;same=$true;run=$Execucao;portsFree=$ports}|ConvertTo-Json|Set-Content matched.json
Invoke-CorNode base.cjs qualificar
Invoke-CorNode fechamento.cjs
Set-Location -LiteralPath $root
