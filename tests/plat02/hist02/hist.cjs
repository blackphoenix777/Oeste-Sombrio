const {db,root,verify,tag,D,file,hash}=require('./env.cjs'), fs=require('fs'),ok=require('node:assert/strict')
const local=process.cwd()
process.chdir(root)
const {data,cat,recovered,report,sources}=require(local+'/ver12.cjs')
process.chdir(local)
const cc='database/com22a-privacidade-privilegios/'
const hist=JSON.parse(file(cc+'14-evidencias-f1-f2.json'))
const prior=JSON.parse(file(cc+'15-evidencias-f1.json')).before
const save=(f,o)=>fs.writeFileSync(f+'.json',JSON.stringify(o,null,2))
const pick=(s,a,b)=>{ok(s.includes(a)&&s.includes(b));return s.slice(s.indexOf(a),s.indexOf(b))}
const fixture=file('tests/plat02/baseline.cjs')
const tables=pick(fixture,"create table public.mesas","create function public.handle_new_user")
 .replace('tipo text,dados jsonb','tipo text,conteudo jsonb,dados jsonb')
 .replace('usuarios(id uuid primary key,nome text','usuarios(id uuid primary key,username text,email text,nome text')
const policies=pick(fixture,'alter table public.mesas enable','\n`\n;(async')
const trigger=pick(fixture,'create trigger on_auth_user_created','create function public.rls_auto_enable')
const names=cat.map(f=>f.proname)
const event=data.metadados.evento[0]
ok.deepEqual([event],prior.evt)
ok.deepEqual(event,['ensure_rls','O','ddl_command_end',['CREATE TABLE','CREATE TABLE AS','SELECT INTO'],'postgres'])
let task='isolation'
;(async()=>{
 verify('db')
 ok.equal(D('network','inspect',tag,'--format','{{.Internal}}'),'true')
 const x=await db()
 const q=async(s,v)=>(await x.query(s,v)).rows
 try{
 if(process.argv[2]==='boot'){
  ok.equal((await q("select current_user='postgres' and to_regclass('public.mesas') is null and to_regclass('storage.objects') is not null and to_regclass('auth.users') is not null as ok"))[0].ok,true)
  await q('begin')
  task='tabelas'
  await q(tables)
  for(const row of recovered){
   task=row.assinatura
   ok(!(await q('select to_regprocedure($1) as e',[row.assinatura]))[0].e)
   await q(row.original)
   const check=(await q("select pg_get_functiondef($1::regprocedure) as ddl,prosrc,proowner::regrole::text as owner from pg_proc where oid=$1::regprocedure",[row.assinatura]))[0]
   ok.equal(hash(check.ddl),row.sha256_anterior)
   ok.equal(hash(check.prosrc),data.metadados.contratos.find(r=>r.assinatura===task).corpo)
   ok.equal(check.owner,'postgres')
   const acl=hist.cat0.fn.find(f=>f.proname===task.split('.')[1].split('(')[0]).acl
   ok(acl.length===5&&acl.every(([role,from,g])=>from==='postgres'&&!g&&['-','postgres','anon','authenticated','service_role'].includes(role)))
   await q('grant execute on function '+task+' to '+acl.map(a=>a[0]==='-'?'public':a[0]).join(','))
  }
  task='vínculos'
  await q(trigger)
  await q(policies)
  await q("create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE','CREATE TABLE AS','SELECT INTO') execute function public.rls_auto_enable()")
  await q('commit')
  save('trace',{...report,bootstrap:true})
  console.log('boot OK')
 }

 const journal=fs.existsSync('executed.json')?JSON.parse(fs.readFileSync('executed.json')):[]
 const apply=async i=>{
  const item=report.official[i],sql=sources[i].toString('utf8')
  ok.equal(journal.length,i);task=item.file
  ok.equal(hash(sql),item.sha)
  if(i>=35){ok(!/^\s*(begin|commit);/im.test(sql));await q('begin')}
  const values=[await q("select clock_timestamp() ts")]
  const res=await x.query(sql)
  if(i>=35){ok((Array.isArray(res)?res:[res]).some(r=>r.command==='DO'));await q("commit")}
  const commands=(Array.isArray(res)?res:[res]).map(r=>r.command)
  journal.push({position:i+1,...item,start:values[0][0].ts,end:new Date(),commands:commands.length,blocos:commands.filter(k=>k==='DO').length})
  save('executed',journal)
  if(i>=34||!i)console.log('OK',i+1,item.file)
 }
 if(process.argv[2]==='base'){
   for(let i=journal.length;i<36;i++)await apply(i)
 }

 const snapshot=async stage=>{
  task='catálogo '+stage
  await q('begin isolation level repeatable read read only');await q('set local search_path=pg_catalog')
  const a=(await q(`WITH alvo(assinatura) AS (VALUES
 ('public.entrar_mesa_por_codigo(text)'),
 ('public.entrar_na_mesa_por_codigo(text)'),
 ('public.handle_new_user()'),
 ('public.iniciar_nova_sessao_mesa(uuid)'),
 ('public.is_mestre_da_mesa(uuid)'),
 ('public.rls_auto_enable()')
), alvos AS (
 SELECT a.assinatura, p.* FROM alvo a JOIN pg_proc p ON p.oid=to_regprocedure(a.assinatura)
 WHERE current_setting('transaction_read_only')='on'
)
SELECT current_setting('transaction_read_only') AS ro,
 current_setting('transaction_isolation') AS isolamento,
 current_setting('statement_timeout') AS limite,
 current_setting('server_version') AS pg, statement_timestamp() AS captura,
 (SELECT jsonb_agg(jsonb_build_object(
  'assinatura',p.assinatura,'schema',p.pronamespace::regnamespace::text,'proname',p.proname,
  'args',pg_get_function_identity_arguments(p.oid),'argumentos',pg_get_function_arguments(p.oid),
  'ret',pg_get_function_result(p.oid),'owner',pg_get_userbyid(p.proowner),
  'linguagem',(SELECT lanname FROM pg_language WHERE oid=p.prolang),
  'prosecdef',p.prosecdef,'proconfig',p.proconfig,'proretset',p.proretset,'prokind',p.prokind,
  'corpo',encode(sha256(convert_to(p.prosrc,'UTF8')),'hex'),
  'ddl',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex'),
  'acl',(SELECT jsonb_agg(jsonb_build_array(CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,pg_get_userbyid(a.grantor),a.is_grantable) ORDER BY a.grantee) FROM aclexplode(p.proacl) a WHERE a.privilege_type='EXECUTE'),
  'efetivo',(SELECT jsonb_object_agg(r.rolname,jsonb_build_array(has_function_privilege(r.oid,p.oid,'EXECUTE'),
    EXISTS(SELECT FROM pg_roles b WHERE pg_has_role(r.oid,b.oid,'SET') AND has_function_privilege(b.oid,p.oid,'EXECUTE'))))
    FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role'))
 ) ORDER BY p.proname) FROM alvos p) AS contratos,
 (SELECT jsonb_agg(jsonb_build_array(e.evtname,e.evtenabled,e.evtevent,e.evttags,pg_get_userbyid(e.evtowner))) FROM pg_event_trigger e JOIN alvos p ON e.evtfoid=p.oid WHERE p.proname='rls_auto_enable' AND e.evtname='ensure_rls') AS evento,
 (SELECT count(*) FROM pg_event_trigger e JOIN alvos p ON e.evtfoid=p.oid WHERE p.proname='rls_auto_enable') AS n_eventos,
 (SELECT jsonb_agg(jsonb_build_array(t.tgname,t.tgtype,t.tgenabled,t.tgisinternal,t.tgrelid='auth.users'::regclass)) FROM pg_trigger t JOIN alvos p ON t.tgfoid=p.oid WHERE p.proname='handle_new_user' AND t.tgname='on_auth_user_created') AS cadastro,
 (SELECT count(*) FROM pg_trigger t JOIN alvos p ON t.tgfoid=p.oid WHERE p.proname='handle_new_user') AS n_gatilhos,
 (SELECT jsonb_build_array(count(*),count(DISTINCT pol.oid),count(DISTINCT pol.oid) FILTER(WHERE pol.polrelid='storage.objects'::regclass))
  FROM pg_depend d JOIN pg_policy pol ON pol.oid=d.objid JOIN alvos p ON p.oid=d.refobjid
  WHERE p.proname='is_mestre_da_mesa' AND d.refclassid='pg_proc'::regclass AND d.classid='pg_policy'::regclass) AS referencias,
 (SELECT count(*) FROM pg_depend d JOIN alvos p ON p.oid=d.refobjid WHERE p.proname='entrar_mesa_por_codigo' AND d.refclassid='pg_proc'::regclass) AS dependentes_legado`))[0]
  const rows=await q("select oid::text,proname from pg_proc where pronamespace='public'::regnamespace and proname=any($1) order by proname",[names])
  const deps=(await q("select pg_describe_object(classid,objid,objsubid) obj from pg_depend where refclassid='pg_proc'::regclass and refobjid='public.is_mestre_da_mesa(uuid)'::regprocedure")).map(r=>r.obj).sort()
  const ns=(await q("select pg_get_userbyid(nspowner) owner,nspacl::text[] acl from pg_namespace where nspname='public'"))[0]
  const creators=await q("select rolname from pg_roles where has_schema_privilege(oid,'public','create') order by 1")
  const paths=await q("select a.rolname from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated','authenticator','service_role') and has_schema_privilege(b.oid,'public','CREATE')")
  const published=await q("select tablename,attnames,rowfilter from pg_publication_tables where pubname='supabase_realtime' order by tablename")
  const policies=await q("select polname,pg_get_expr(polqual,polrelid) expr,pg_get_expr(polwithcheck,polrelid) ck from pg_policy where polrelid='public.fichas'::regclass order by polname")
  await q('rollback')
  const fingerprint=hash(JSON.stringify(rows))
  const n=a.contratos.reduce((n,c)=>n+c.acl.length,0)
  const state={...a,n,fingerprint,ns,creators,paths,deps,published,policies:hash(JSON.stringify(policies))}
  console.log('cat',stage,n,rows.length,a.referencias,published.length)
  save('cat'+stage,state)
  ok.equal(rows.length,6);ok.equal(a.contratos.length,6)
  ok.equal(ns.owner,prior.namespace[0]);ok.deepEqual(ns.acl.sort(),[...prior.namespace[1]].sort())
  ok.deepEqual(creators.map(r=>r.rolname),['pg_database_owner','postgres','supabase_admin']);ok(!paths.length)
  ok.deepEqual(a.evento,prior.evt);ok.equal(+a.n_eventos,1)
  ok.deepEqual(a.cadastro,[['on_auth_user_created',5,'O',false,true]]);ok.equal(+a.n_gatilhos,1)
  ok.deepEqual(a.referencias,[21,19,3]);ok.equal(+a.dependentes_legado,0)
  ok.deepEqual(deps,prior.deps.filter(d=>d.proname==='is_mestre_da_mesa').map(d=>d.obj).sort())
  ok.equal(policies.length,4)
  const idx=Math.min(stage-36,2)
  for(const c of a.contratos){
    const ref=hist['cat'+idx].fn.find(f=>f.proname===c.proname)
    for(const k of ['args','ret','prosecdef','proconfig','owner','ddl','corpo'])ok.deepEqual(c[k],ref[k],c.proname+' '+k)
    ok.equal(c.prokind,'f');ok.equal(c.proretset,false)
    ok.equal(c.linguagem,c.proname==='is_mestre_da_mesa'?'sql':'plpgsql')
    const acl=ref.acl.map(([g,h,o])=>[g==='-'?'PUBLIC':g,h,o])
    ok.deepEqual([...c.acl].sort(),acl.sort(),c.proname+' ACL')
    for(let [r,rights] of Object.entries(c.efetivo)){
      const expect=acl.some(([grantee])=>grantee===r||grantee==='PUBLIC')
      ok.equal(rights[0],expect);if(!expect)ok.equal(rights[1],false)
    }
  }
  ok.equal(n,[28,18,15][idx])
  ok.equal(published.length,stage>=39?9:10)
  if(stage>36){
   const orig=require('./cat36.json')
   ok.equal(orig.fingerprint,fingerprint);ok.equal(state.policies,orig.policies)
   ok.deepEqual(published,orig.published.filter(t=>stage<39||t.tablename!=='fichas'))
  }
 }
 if(process.argv[2]==='gates'){
  ok(journal.length>=36&&journal.length<=39)
  await snapshot(journal.length)
  for(let i=journal.length;i<39;i++){await apply(i);await snapshot(i+1)}
 }



 if(process.argv[2]==='candidates'){
  ok.equal(journal.length,39)
  await snapshot(39)
  const counts=async()=> (await q("select (select count(*) from public.mesas) salas,(select count(*) from com13_integridade.mesas_6b_ativo) seis,(select count(*) from com13_integridade.mesas_com18) combate"))[0]
  const schema=async()=>{const list=[]
   for(const sql of [
   "select n.nspname,p.oid,p.proname,p.prosrc,p.proacl,p.proconfig,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','com13_integridade') order by p.oid",
   "select tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal order by oid",
   "select n.nspname,relname,relacl,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','com13_integridade') order by n.nspname,relname",
   "select schemaname,indexname,indexdef from pg_indexes where schemaname in ('public','com13_integridade') order by 1,2",
   "select * from pg_policies where schemaname in ('public','com13_integridade','storage') order by schemaname,tablename,policyname",
   "select * from pg_publication_tables order by pubname,schemaname,tablename"]){const r=await q(sql);list.push([r.length,hash(JSON.stringify(r))])}
   return list
  }
  const before=await counts(),base=await schema(),trace=[]
  ok.deepEqual(before,{salas:'0',seis:'0',combate:'0'})
  for(const [j,f] of report.proposals.entries()){
   task=f.file;const s=sources[j+39].toString('utf8')
   ok(/commit;\s*$/i.test(s)&&/^begin;/im.test(s))
   const pre=await schema()
   await x.query(s.replace(/commit;\s*$/i,'rollback;'))
   ok.deepEqual(await schema(),pre)
   const done=await x.query(s)
   ok.equal(done.at(-1).command,'COMMIT')
   const after=await schema()
   ok.deepEqual(after.slice(4),base.slice(4))
   ok.deepEqual(before,await counts())
   ok.equal((await q("select count(*) n from com13_integridade.stash_controle"))[0].n,'0')
   trace.push({...f,ordinal:j+1,pre,after,rollback:true,commit:true,adesoes:0});save('cand',trace)
   console.log('rollback + commit',j+1)
  }
  task='acls';await q("select com13_integridade.plat02_precondicoes()")
  const rights=await q(`select n.nspname ns,p.proname,p.oid::regprocedure::text id,p.prosecdef,p.proconfig,p.proowner::regrole::text dono,
    has_function_privilege('authenticated',p.oid,'EXECUTE') as cliente,has_function_privilege('anon',p.oid,'EXECUTE') as anon,
    has_function_privilege('service_role',p.oid,'EXECUTE') as servico,
    exists(select from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where grantee=0 or is_grantable) as ampla,
    exists(select from pg_roles a join pg_roles b on pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated') and not has_function_privilege(a.oid,p.oid,'EXECUTE') and has_function_privilege(b.oid,p.oid,'EXECUTE')) as indireto
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where proname ~ '^(plat02|ret01|com22a)' order by 1,2,3`)
  const storage=await q(`select relname,relrowsecurity,relacl,has_schema_privilege('authenticated',relnamespace,'usage') as uso,has_table_privilege('authenticated',oid,'select,insert,update,delete') as leitura_escrita,has_table_privilege('anon',oid,'select,insert,update,delete') as anon from pg_class where relnamespace='com13_integridade'::regnamespace and relkind='r' order by 1`)
  save('rights',{rights,storage})
  console.log('publicas',rights.filter(r=>r.ns==='public').map(r=>r.proname))
  ok(rights.every(r=>!r.anon&&!r.ampla&&!r.indireto&&(r.ns==='public'?r.cliente&&r.prosecdef:!r.cliente&&!r.servico)))
  ok(storage.every(r=>!r.uso&&!r.leitura_escrita&&!r.anon))
  await q("notify pgrst,'reload schema'")
  await snapshot(40)
 }
 }catch(e){await x.query('rollback');console.log(task,e.code,String(e.message).slice(0,260),e.position||'',e.where?.slice(0,160),e.stack.split('\n').filter(s=>s.includes('hist.cjs')).slice(-2));process.exitCode=1}finally{await x.end()}
})()
