const fs=require('fs'),E=require('./env.cjs'),ok=require('assert/strict')
;(async()=>{
 E.verify('auth')
 const http=async(grant,data)=>{
 const resp=await fetch('http://127.0.0.1:56382/token?grant_type='+grant,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 ok.equal(resp.status,200);return resp.json()
 }
 const payload=t=>JSON.parse(Buffer.from(t.access_token.split('.')[1],'base64url'))
 const out=[]
 for(const ms of [0,0,1250]){
 const one=await http('password',JSON.parse(fs.readFileSync('.actors')).guest)
 await new Promise(r=>setTimeout(r,ms))
 const two=await http('refresh_token',{refresh_token:one.refresh_token})
 const a=payload(one),b=payload(two)
 const item={ms,mesmoSegundo:a.iat===b.iat,identico:one.access_token===two.access_token,sid:a.session_id===b.session_id,ator:a.sub===b.sub,renovou:one.refresh_token!==two.refresh_token}
 ok(item.sid&&item.ator&&item.renovou)
 if(ms)ok(!item.identico)
 out.push(item)
 const l=await fetch('http://127.0.0.1:56382/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+two.access_token}})
 ok(l.ok)
 }
 console.log(out);fs.writeFileSync('refresh18.json',JSON.stringify(out))
})().catch(e=>{console.log(e.code||'falha',e.name);process.exitCode=1})
