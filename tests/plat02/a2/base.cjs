const {connect,file,root,out,hash}=require('./pg.cjs'),fs=require('fs'),path=require('path')
;(async()=>{
const x=await connect(),q=s=>x.query(s)
let phase='pre',s='',results=[]
try{
 let pre=file('tests/plat02/baseline.cjs').split('const pre=`')[1].split('`')[0]
 let files=fs.readdirSync(path.join(root,'supabase/migrations')).filter(n=>n.endsWith('.sql')).sort()
 if(files.length!==39)throw Error('base')
 if(!process.argv[2]){
 if((await q("select to_regclass('public.mesas') t")).rows[0].t)throw Error('not empty')
 await q(`create role anon;create role authenticated;create role service_role;create role authenticator;create role supabase_admin;
 create schema auth;create schema storage;create schema extensions;
 create table auth.users(id uuid primary key);
 create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema auth to anon,authenticated,service_role;
 alter default privileges in schema public grant execute on functions to service_role,anon,authenticated;
 create publication supabase_realtime;`+pre+`
 grant select,insert,update,delete on public.fichas to authenticated;
 grant select on public.membros_mesa,public.mesas to authenticated;
 create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE') execute function public.rls_auto_enable();`)
 }
 for(let [i,f] of files.entries()){
 phase=f;s=file('supabase/migrations/'+f)
 if(i+1>=Number(process.argv[2]||1)){
 if(i>=35)await q('begin')
 try{await q(s)}
 catch(e){
 await q('rollback')
 if(![36,37].includes(i)||!/^F[12]: contrato divergente em public\.(handle_new_user|entrar_mesa_por_codigo)/i.test(e.message))throw e
 console.log('limitação histórica',e.message)
 results.push({source:f,error:e.message})
 const acl=s.slice(s.lastIndexOf('if etapa=0 then')+15).split('end if;')[0]
 if(!/^\s*(alter function|revoke execute)/i.test(acl))throw Error('acl')
 await q('begin');await q(acl)
 }
 if(i>=35)await q('commit')
 }
 }
 phase='A'
 s=file('database/plat02-stash/migracoes-candidatas/A-stash-coletivo.sql')
 if(hash(s)!=='25be27d9d779f91a3796b2c34857c91d73e1f2a6168ccc9efa1f49966886685c')throw Error('hash A')
 await q(s);console.log('A aplicada')
 out('baseA2',{results,sha:hash(s)})
} catch(e){console.log(phase,e.code,e.message,e.where?.slice(0,210),s.slice(e.position-30,+e.position+90));process.exitCode=1}
finally{await x.end()}
})()
