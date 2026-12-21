$ErrorActionPreference='Stop'
$local=[Environment]::GetFolderPath('LocalApplicationData')
$me=[Security.Principal.WindowsIdentity]::GetCurrent()
if($local -ne "$env:USERPROFILE\AppData\Local" -or $me.Name.Split('\')[-1] -ne (Split-Path $env:USERPROFILE -Leaf) -or ([Security.Principal.WindowsPrincipal]::new($me)).IsInRole(544)){throw 'context'}
$root=$local
for($d=[IO.DirectoryInfo]::new($root);$d;$d=$d.Parent){if($d.Attributes -band 1024){throw 'ancestor'}}
foreach($n in 'OesteSombrio','FerramentasQA','NSIS','3.13'){
 $root=Join-Path $root $n
 if(!(Test-Path -LiteralPath $root)){New-Item -ItemType Directory -Path $root | Out-Null}
 $d=Get-Item -LiteralPath $root -Force
 if(!$d.PSIsContainer -or $d.Attributes -band 1024){throw 'link'}
}
$zip=Join-Path $root 'nsis-3.13.zip'
$pin='ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8'
function Confirm-Archive($file){
 $f=Get-Item -LiteralPath $file -Force
 if($f.Attributes -band 1024 -or $f.PSIsContainer -or $f.LinkType -or (Get-FileHash -LiteralPath $file).Hash -ne $pin -or (Get-FileHash -LiteralPath $file -Algorithm SHA1).Hash -ne 'DB14F8AF2EA346B786C6AE19343F61AAF5E09B8E'){throw 'archive'}
}
if(Test-Path -LiteralPath $zip){Confirm-Archive $zip; "reuse $pin"; return}
$part=Join-Path $root ([guid]::NewGuid().ToString('N')+'.part')
$h=[Net.Http.HttpClientHandler]::new()
$h.AllowAutoRedirect=$h.UseCookies=$h.UseProxy=$h.UseDefaultCredentials=$false
$c=[Net.Http.HttpClient]::new($h)
$c.Timeout=[TimeSpan]::FromSeconds(70)
$c.MaxResponseContentBufferSize=32MB
try {
 $first=[uri]'https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.13/nsis-3.13.zip'
 $r=$c.GetAsync($first).GetAwaiter().GetResult()
 if([int]$r.StatusCode -ne 302){throw 'redirect'}
 $u=$r.Headers.Location
 if(!$u.IsAbsoluteUri -or $u.Scheme -cne 'https' -or $u.Host -cne 'release-assets.githubusercontent.com' -or !$u.IsDefaultPort -or $u.UserInfo -or $u.Fragment -or $u.AbsolutePath -cnotmatch '^/github-production-release-asset/\d+/[a-f0-9-]+$'){throw 'cdn'}
 $r.Dispose()
 $r=$c.GetAsync($u).GetAwaiter().GetResult()
 if([int]$r.StatusCode -ne 200){throw 'status'}
 $o=[IO.File]::Open($part,'CreateNew','Write','None')
 try{$r.Content.CopyToAsync($o).GetAwaiter().GetResult() | Out-Null}finally{$o.Dispose()}
 Confirm-Archive $part
 [IO.File]::Move($part,$zip)
 Confirm-Archive $zip
 "302 -> 200 $pin $((Get-Item $zip).Length)"
} catch {
 $why=$_.Exception.Message
 if($why -notin 'archive','redirect','cdn','status'){$why=$_.Exception.GetBaseException().GetType().Name}
 throw "ZIP failure $why"
} finally {
 if($r){$r.Dispose()}
 $c.Dispose()
 if($o -and (Test-Path -LiteralPath $part) -and !(Get-Item -LiteralPath $part -Force).LinkType){Remove-Item -LiteralPath $part}
}
