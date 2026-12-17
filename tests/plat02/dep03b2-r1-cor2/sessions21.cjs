const {db,tag,ports,verify}=require('./env.cjs'),fs=require('fs'),ok=require('assert/strict')
ok.equal(tag,'plat02db1-74d9a1')
verify('auth')
;(async()=>{
 const x=await db()
 const out={utc:new Date()}
 try{
 const count=async()=>+(await x.query('select count(*) n from auth.sessions')).rows[0].n
 out.before=await count()
 const actors=new Map()
 for(const f of fs.readdirSync('.').filter(s=>/^(\.actors(39|candidate|a|b|c)?|\.native)$/.test(s)))for(const a of Object.values(JSON.parse(fs.readFileSync(f))))actors.set(a.email,a)
 const sessions=async()=>(await x.query('select distinct u.email from auth.sessions s join auth.users u on u.id=s.user_id')).rows
 for(const {email} of await sessions()){
 ok(/^lab[0-9a-f-]+@example\.org$/.test(email),'escopo')
 if(!actors.has(email))continue
 const root='http://127.0.0.1:'+ports.auth
 const res=await fetch(root+'/token?grant_type=password',{method:'POST',signal:AbortSignal.timeout(8000),redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(actors.get(email))})
 if(!res.ok)continue
 const {access_token}=await res.json()
 await fetch(root+'/logout',{method:'POST',signal:AbortSignal.timeout(8000),redirect:'error',headers:{Authorization:'Bearer '+access_token}})
 }
 out.afterLogout=await count()
 if(out.afterLogout)throw Error('SESSAO_PENDENTE')
 out.final=await count();ok.equal(out.final,0)
 console.log(out);fs.writeFileSync('sessions.json',JSON.stringify(out))
 }finally{await x.end()}
})().catch(e=>{console.error(e.code||'falha');process.exitCode=1})
