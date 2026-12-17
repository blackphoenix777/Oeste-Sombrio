const E=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
ok.equal(E.tag,'plat02db1-74d9a1')
;(async()=>{
 const c=await E.db('supabase_admin')
 try{
 const q=async s=>(await c.query(s)).rows
 const stage=process.argv[2];ok(['antes','instalado','fim'].includes(stage))
 await c.query('begin isolation level repeatable read;set local search_path=pg_catalog')
 const roles="('anon','authenticated','service_role','authenticator','db1_exec','supabase_auth_admin','supabase_storage_admin','r1_verificador')"
 const previous=require('./post18.json')
 const allowed=await q("select p.oid::regprocedure::text signature,pg_get_userbyid(p.proowner) owner,p.prosecdef,p.proconfig,encode(sha256(convert_to(p.prosrc,'utf8')),'hex') h,p.proacl::text grants, array(select r.rolname::text from pg_roles r where r.rolname in "+roles+" and has_function_privilege(r.oid,p.oid,'EXECUTE') and has_schema_privilege(r.oid,p.pronamespace,'USAGE') order by 1) who from pg_proc p where p.pronamespace::regnamespace::text in ('public','db2api','r1','db2','xerife_6b','com13_integridade') order by 1")
 const inherited=await q("select a.rolname actor,b.rolname granted,m.inherit_option,m.set_option,m.admin_option from pg_auth_members m join pg_roles a on a.oid=m.member join pg_roles b on b.oid=m.roleid where a.rolname in "+roles+" or b.rolname in "+roles+" or a.rolname='r1_editor' or b.rolname='r1_editor' order by 1,2")
 const direct=await q("select c.oid::regclass::text target,r.rolname,k from pg_class c cross join pg_roles r cross join unnest(array['UPDATE','INSERT','DELETE','TRUNCATE','TRIGGER']) k where relkind in ('r','p','v') and c.relnamespace::regnamespace::text in ('r1','public') and r.rolname in ('anon','authenticated','authenticator','service_role','r1_verificador') and (has_table_privilege(r.oid,c.oid,k) or case when k in ('UPDATE','INSERT') then has_any_column_privilege(r.oid,c.oid,k) else false end)")
 const acl=await q("select defaclrole::regrole::text owner,defaclnamespace::regnamespace::text ns,defaclobjtype k,defaclacl::text acl from pg_default_acl order by 1,2,3")
 const triggers=await q("select tgrelid::regclass::text rel,tgname,tgfoid::regprocedure::text func,tgenabled from pg_trigger where not tgisinternal order by 1,2")
 const fk=await q("select conrelid::regclass::text rel,confrelid::regclass::text ref,confdeltype,confupdtype from pg_constraint where contype='f' and connamespace::regnamespace::text in ('public','storage','r1') order by 1,2,3,4")
 const pubs=await q('select pubname,schemaname,tablename from pg_publication_tables order by 1,2,3')
 const policy=await q("select schemaname,tablename,policyname,cmd,roles::text,qual,with_check from pg_policies where schemaname in ('storage','public','auth','r1') order by 1,2,3")
 const [state]=await q("select (db1.ler()).*, (select count(*) from db1.passagem) ingressos,(select count(*) from db2.execucao) passagens,(select count(*) from storage.objects) objetos,(select count(*) from supabase_migrations.schema_migrations) historia")
 ok.equal(state.fase,'fechado');ok.equal(state.historia,'45')
 ok.deepEqual([state.ingressos,state.passagens,state.objetos],['0','0','0'])
 ok.deepEqual(direct,[]);ok.deepEqual(pubs,previous.pubs)
 const report=previous.report.map(([id,classe])=>[id,classe,...['anon','authenticated','service_role','authenticator','db1_exec'].map(r=>allowed.find(v=>v.signature===id).who.includes(r))])
 ok.deepEqual(report,previous.report)
 const a={state,report,inherited,direct,acl,triggers,fk,pubs,policy,allowed}
 if(stage!=='antes'){
 const b=require('./catalogo-antes.json')
 const added=allowed.filter(x=>!b.allowed.some(y=>x.signature===y.signature))
 const existing=allowed.filter(x=>!added.includes(x))
 const grants=existing.filter((r,i)=>r.grants!==b.allowed[i].grants)
 console.log('EXECUTE técnico',grants.map(r=>r.signature))
 ok.deepEqual(grants.map(r=>r.signature).sort(),['db2.concluir(jsonb)','db2.iniciar(jsonb,uuid,text,jsonb)','db2api.fotografia(uuid,uuid,uuid,integer)'])
 for(const r of grants)ok(r.grants.includes('r1_editor=X/'))
 ok.deepEqual(b.allowed,existing.map(r=>({...r,grants:r.grants?.replace(',r1_editor=X/supabase_admin','')??null})))
 for(const k of ['inherited','acl','fk'])ok.deepEqual(a[k],b[k])
 const specific=policy.filter(p=>p.policyname.startsWith('r1_'))
 ok.equal(specific.length,6)
 ok(specific.every(p=>p.roles==='{r1_editor}'&&['SELECT','UPDATE'].includes(p.cmd)))
 ok.deepEqual(b.policy,policy.filter(p=>!specific.includes(p)))
 const editor=await q("select table_schema,table_name,column_name,privilege_type from information_schema.column_privileges where grantee='r1_editor' and table_schema='public' order by 1,2,3,4")
 const cols={usuarios:['nome'],mesas:['nome','descricao','mapas','notas_mestre','updated_at'],fichas:['nome_personagem','classe','nivel','dados','retrato_url','updated_at']}
 for(const [table,fields] of Object.entries(cols))ok.deepEqual(editor.filter(r=>r.table_name===table&&r.privilege_type==='UPDATE').map(r=>r.column_name).sort(),fields.sort())
 ok(!editor.some(r=>!['SELECT','UPDATE'].includes(r.privilege_type)))
 const internal=await q("select rolname,rolcanlogin,rolsuper,rolbypassrls from pg_roles where rolname in ('r1_editor','r1_verificador')")
 ok.equal(internal.length,2);ok(internal.every(x=>!x.rolcanlogin&&!x.rolsuper&&!x.rolbypassrls))
 const newTriggers=triggers.filter(t=>!b.triggers.some(y=>y.tgname===t.tgname&&y.rel===t.rel))
 ok.deepEqual(b.triggers,triggers.filter(t=>!newTriggers.includes(t)))
 for(const f of added){
 ok(!/(?:^|[,{])=X/.test(f.grants))
 if(f.signature.startsWith('db2api.r1_'))ok.deepEqual(f.who,['authenticated','db1_exec'])
 else if(f.signature.startsWith('r1.conferir('))ok.deepEqual(f.who,['r1_verificador'])
 else ok.deepEqual(f.who,[])
 }
 const audit=await q("select comando,alvo::text,evento,count(*) n from db2.auditoria where comando like 'r1%' group by 1,2,3 order by 1,2,3")
 const edges=await q("select comando,alvo::text,eventos from db2.bordas where comando like 'r1%' order by 1,2")
 const files=await q("select estado,count(*) n from r1.versoes group by 1 order by 1")
 if(stage==='fim'){
 ok(audit.length>0)
 ok(files.length>0&&files.every(r=>r.estado==='removido'))
 ok.equal((await q("select count(*) n from db2.arquivos where feito is null"))[0].n,'0')
 }
 const hashes=Object.fromEntries(['inherited','acl','fk','policy'].map(k=>[k,E.hash(JSON.stringify(a[k]))]))
 fs.writeFileSync('privilegios-'+stage+'.json',JSON.stringify({state,report,inherited,direct,pubs,added,grants,newTriggers,audit,edges,files,hashes,specific,editor,internal}))
 console.log('delta',added.length,newTriggers.length,edges.length,audit.length,files)
 }
 fs.writeFileSync('catalogo-'+stage+'.json',JSON.stringify(a))
 console.log(stage,state)
 }finally{await c.end()}
})().catch(e=>{console.log(e.code,e.message.slice(0,150),e.stack?.split('\n').filter(s=>s.includes('auditar.cjs')).slice(-2));process.exitCode=1})
