$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\oeste-dep03-f0c736'){throw 'pasta'}
if(!(Test-Path art/other.exe.sig)){
 Copy-Item -LiteralPath art/candidate.exe -Destination art/other.exe
 node "$env:TAURICLI" signer sign -f "$L\other.key" -p "" art/other.exe *> logs/sign.log
 if($LASTEXITCODE){throw 'outra chave'}
}
node inspect.cjs
if($LASTEXITCODE){throw 'integridade'}
$inst=New-Object -ComObject WindowsInstaller.Installer
foreach($k in 'candidate','repeat'){
 if(!(Test-Path "art/$k.msi")){continue}
 $db=$inst.OpenDatabase("$L\art\$k.msi",0)
 $v=$db.OpenView("SELECT * FROM _Streams")
 $v.Execute()
 $names=while($null -ne ($r=$v.Fetch())){$r.StringData(1)}
 $v.Close()
 $q=$db.OpenView("SELECT * FROM Property")
 $q.Execute()
 $props=@{}
 while($null -ne ($r=$q.Fetch())){if($r.StringData(1) -in 'ProductName','ProductVersion','ALLUSERS','Manufacturer','ProductCode','UpgradeCode'){$props[$r.StringData(1)]=$r.StringData(2)}}
 $q.Close()
 @{metadata=$props;signatureStream=@($names |Where-Object {$_ -match 'DigitalSignature'}).Count}|ConvertTo-Json |Set-Content "logs/$k-msi.json"
}
