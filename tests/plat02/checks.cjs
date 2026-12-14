const {db,hash}=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
;(async()=>{
 let x=await db('supabase_admin'),out={}
 const q=async(s,p)=>(await x.query(s,p)).rows
 try{
 out.lab=(await q("select version(),current_setting('wal_level') wal,(select count(*) from auth.sessions) sessions,(select count(*) from auth.users) synthetic_users,(select count(*) from public.usuarios) profiles,(select count(*) from public.mesas) rooms,(select count(*) from public.fichas) sheets,clock_timestamp() finish"))[0]
 out.check=await q("select proname,c.level,c.message from pg_proc p cross join lateral extensions.plpgsql_check_function_tb(p.oid,coalesce((select tgrelid from pg_trigger where tgfoid=p.oid limit 1),0)::regclass) c where (left(proname,7)='plat02_' or proname='verificar_origem_ficha') and prolang=(select oid from pg_language where lanname='plpgsql')")
 out.deps=(await q("select count(*) refs,count(distinct p.oid) pol from pg_depend d join pg_policy p on p.oid=d.objid where d.classid='pg_policy'::regclass and d.refclassid='pg_proc'::regclass and d.refobjid='public.is_mestre_da_mesa(uuid)'::regprocedure"))[0]
 out.fn=await q("select proname,proconfig,encode(sha256(convert_to(prosrc,'UTF8')),'hex') body from pg_proc where proname in ('handle_new_user','is_mestre_da_mesa','iniciar_nova_sessao_mesa','rls_auto_enable','entrar_na_mesa_por_codigo','entrar_mesa_por_codigo') order by proname")
 out.permissions=await q(`select a.rolname role,b.rolname reach,pg_has_role(a.oid,b.oid,'USAGE') inherited,
 has_schema_privilege(b.oid,'com13_integridade','usage') private_schema,
 (select count(*) from pg_proc where left(proname,7)='plat02_' and pronamespace='public'::regnamespace and has_function_privilege(b.oid,oid,'execute')) api,
 (select count(*) from pg_proc where left(proname,7)='plat02_' and pronamespace='com13_integridade'::regnamespace and has_function_privilege(b.oid,oid,'execute')) internal
 from pg_roles a join pg_roles b on a.oid=b.oid or pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated','service_role')`)
 out.neg=[]
 for(let role of ['authenticated','anon'])for(let sql of ['update com13_integridade.equipamentos set em_stash=false where false','delete from com13_integridade.movimentos_equipamento where false','update com13_integridade.stash_controle set habilitado=false where false','set local role postgres','set local role service_role']){
 await q('begin');await q('set local session authorization '+role);ok.equal((await q('select session_user'))[0].session_user,role)
 try{await q(sql);throw Error('unexpected '+sql)}catch(e){ok.equal(e.code,'42501',sql);out.neg.push([role,sql,e.code])}finally{await q('rollback')}
 }
 out.advisor='ver relatório'
 console.log(out.lab,out.check.slice(0,3),out.permissions,out.neg.length)
 fs.writeFileSync(__dirname+'/checks.json',JSON.stringify(out))
 }finally{await x.end()}
})()
