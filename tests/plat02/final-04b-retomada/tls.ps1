$ErrorActionPreference='Stop'
$lab=$PSScriptRoot
$ip=[Net.IPAddress]::Loopback
$l=[Net.Sockets.TcpListener]::new($ip,0)
$l.Start()
$p=$l.LocalEndpoint.Port
$l.Stop()
$now=[datetimeoffset]::UtcNow
$root=[Security.Cryptography.RSA]::Create(2048)
$leaf=[Security.Cryptography.RSA]::Create(2048)
try{
 $ca=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=Oeste QA ephemeral',$root,'SHA256',[Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $ca.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true,$false,0,$true))
 $anchor=$ca.CreateSelfSigned($now.AddMinutes(-2),$now.AddHours(12))
 $req=[Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=127.0.0.1',$leaf,'SHA256',[Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $san=[Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
 $san.AddIpAddress($ip)
 $req.CertificateExtensions.Add($san.Build())
 $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($false,$false,0,$true))
 $server=$req.Create($anchor,$now.AddMinutes(-1),$now.AddHours(11),[Security.Cryptography.RandomNumberGenerator]::GetBytes(16))
 foreach($f in 'tls.key','tls.pem','root.der','port'){if(Test-Path "$lab/$f"){throw 'exists'}}
 [IO.File]::WriteAllBytes("$lab/root.der",$anchor.RawData)
 [IO.File]::WriteAllText("$lab/tls.key",$leaf.ExportPkcs8PrivateKeyPem())
 [IO.File]::WriteAllText("$lab/tls.pem",$server.ExportCertificatePem())
 [IO.File]::WriteAllText("$lab/port","$p")
 $p
}finally{$root.Dispose();$leaf.Dispose();if($anchor){$anchor.Dispose()};if($server){$server.Dispose()}}
