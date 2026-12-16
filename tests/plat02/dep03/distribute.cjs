const ok=require('assert/strict'),https=require('https'),fs=require('fs'),crypto=require('crypto')
const L='F:/oeste-dep03-f0c736/',read=n=>fs.readFileSync(L+n),sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const host='127.0.0.1',origin='https://'+host+':18493',alt='https://'+host+':18496'
const options={cert:read('server.crt'),key:read('server.key')}
const open=async(k='candidate')=>{
 ok(['candidate','next'].includes(k))
 const file='art/'+k+'.exe',b=read(file),sig=read(file+'.sig').toString().trim(),version=JSON.parse(read('art/'+k+'.json')).version
 const bad=Buffer.from(b);bad[bad.length-10]^=1
 const t={mode:'none',events:[],sha:sha(b),tampered:sha(bad),length:b.length,version}
 const handler=(req,res)=>{
 const endpoint=req.socket.localPort===18493?origin:alt
 if(req.headers.host!==endpoint.slice(8))return res.writeHead(403).end()
 const m=t.mode,url=req.url
 t.events.push([Date.now(),m,endpoint,url==='/latest.json'?'manifest':'binary'])
 if(url==='/latest.json'){
 if(m==='none')return res.writeHead(204).end()
 if(m==='lost')return req.socket.destroy()
 if(m==='broken')return res.end('{')
 const pkg={signature:m==='wrong'?read('art/other.exe.sig').toString().trim():m==='invalid'?'bad':sig,url:(m==='address'?alt:origin)+'/'+k+'.exe'}
 const platform=m==='msi'?'windows-x86_64-msi':m==='unknown'?'windows-x86_64-unknown':'windows-x86_64-nsis'
 const msg={version:m==='lower'?'91.3.1':version,platforms:{[platform]:pkg},notes:'DEP03 local'}
 res.setHeader('Content-Type','application/json')
 return res.end(JSON.stringify(msg))
 }
 if(url!=='/'+k+'.exe'||m==='missing')return res.writeHead(404).end()
 if(m==='redirect'&&endpoint===origin)return res.writeHead(302,{Location:alt+url}).end()
 if(m!=='unknownLength')res.setHeader('Content-Length',b.length)
 res.setHeader('Content-Type','application/octet-stream')
 if(m==='partial'){res.write(b.subarray(0,262144));return setTimeout(()=>req.socket.destroy(),180)}
 if(m==='unknownLength'){res.write(b.subarray(0,512));return res.end(b.subarray(512))}
 res.end(m==='changed'?bad:b)
 }
 const servers=[]
 for(const port of [18493,18496]){
 const s=https.createServer(options,handler)
 await new Promise((r,j)=>s.on('error',j).listen(port,host,r));servers.push(s)
 }
 t.close=()=>servers.forEach(s=>{s.closeAllConnections();s.close()})
 return t
}
module.exports={open,sha,L,read}
