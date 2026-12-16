const {db,tag,verify,D,id}=require('./env.cjs'),fs=require('fs'),ok=require('assert/strict')
ok.equal(tag,'plat02db1-74d9a1')
const api=['auth','storage','rt','rest']
;(async()=>{
const x=await db('supabase_admin')
try{
const q=async(s,p)=>(await x.query(s,p)).rows
ok.equal((await q('select count(*) n from supabase_migrations.schema_migrations'))[0].n,'45')
ok.equal((await q('select fase from db1.ler()'))[0].fase,'fechado')
for(const k of api)ok.equal(D('inspect',id(k),'--format','{{index .Config.Labels "suite"}}'),tag)
const action=process.argv[2]
if(action==='prepare'){
 const roles=require('./roles39.json')
 ok(roles.every(r=>/^[a-z_]+$/.test(r)))
 fs.renameSync('.actors','.actors39')
 // As contas da bateria histórica usam uma lista positiva de fixtures nova.
 await q(`create schema db1test;
 create table db1test.fixtures(ator uuid primary key);
 create function db1test.regressao() returns void language plpgsql security definer set search_path='' as $$
 begin
 if auth.uid() is not null and not exists(select from db1test.fixtures where ator=auth.uid()) then
 raise exception 'DB1_FORA_DA_BATERIA' using errcode='42501';end if;
 end $$;
 grant usage on schema db1test to anon,authenticated,service_role;
 grant execute on function db1test.regressao() to anon,authenticated,service_role;
 alter role authenticator set pgrst.db_pre_request='db1test.regressao';
 alter role authenticator login; alter role supabase_auth_admin login; alter role supabase_storage_admin login;`)
 D('start',...api.map(id))
 for(const [port,path] of [[56382,'health'],[56385,'status'],[56383,'']]){
 let ready=false
 for(let i=0;i<70&&!ready;i++){
 await new Promise(r=>setTimeout(r,750))
 ready=await fetch('http://127.0.0.1:'+port+'/'+path,{signal:AbortSignal.timeout(4000)}).then(r=>r.ok,()=>false)
 }
 ok(ready,'serviço '+port)
 }
}
const old=JSON.parse(fs.readFileSync('.session39'))
const r=await fetch('http://127.0.0.1:56383/fichas?select=id',{headers:{Authorization:'Bearer '+old.access_token}})
console.log('antiga',r.status)
ok.equal(r.status,403)
if(action==='prepare'){
const refreshed=await fetch('http://127.0.0.1:56382/token?grant_type=refresh_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refresh_token:old.refresh_token})})
ok.equal(refreshed.status,200)
const next=await refreshed.json(),sid=u=>JSON.parse(Buffer.from(u.access_token.split('.')[1],'base64url')).session_id
ok(next.access_token!==old.access_token&&sid(next)===sid(old)&&next.user.id===old.user.id)
fs.writeFileSync('.renew',JSON.stringify(next))
fs.writeFileSync('refresh39.json',JSON.stringify({initial:39,after:45,old:r.status,renew:refreshed.status,sameSession:true,at:new Date()}))
}
}finally{await x.end()}
})().catch(e=>{console.log(e.code,e.message.slice(0,140));process.exitCode=1})
