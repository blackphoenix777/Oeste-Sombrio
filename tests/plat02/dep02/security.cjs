const {cli,save}=require('./cli.cjs'),{db}=require('./env.cjs'),{snap,rows}=require('./stage.cjs'),ok=require('assert/strict')
;(async()=>{
 const x=await db()
 try{
 const pre=await snap(x);ok.equal(pre.history.length,45)
 const roles=await rows(x,`select a.rolname actor,b.rolname reachable,b.rolsuper,b.rolbypassrls from pg_roles a join pg_roles b on pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated') order by 1,2`)
 const tables=await rows(x,`select c.relname,c.relrowsecurity,c.relacl,
 exists(select from pg_roles a join pg_roles b on pg_has_role(a.oid,b.oid,'SET') where a.rolname in ('anon','authenticated') and (has_table_privilege(b.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') or has_any_column_privilege(b.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) indirect from pg_class c where c.relnamespace='com13_integridade'::regnamespace and relkind='r' order by 1`)
 const rpc=await rows(x,`select proname,proacl,proconfig,prosecdef from pg_proc where pronamespace='public'::regnamespace and has_function_privilege('authenticated',oid,'execute') and prosecdef order by 1`)
 const rls=await rows(x,`select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relkind='r' order by 1`)
 const pub=await rows(x,"select tablename,attnames,rowfilter from pg_publication_tables where pubname='supabase_realtime' order by 1")
 const policies=await rows(x,"select policyname,cmd,roles from pg_policies where schemaname='storage' order by 1")
 const rights=require('./rights.json').rights
 const a=await cli('db advisors --type security --level info -o json')
 console.log(a.exit,a.err.slice(0,260),a.out.slice(0,200))
 let warnings=[]
 if(!a.exit){
 const data=JSON.parse(a.out||'[]')
 warnings=(Array.isArray(data)?data:data.result||data.lints||[]).map(({name,level,metadata})=>[name,level,metadata?.schema,metadata?.name])
 console.log('advisors',warnings.length,[...new Set(warnings.map(w=>w[0]))])
 }
 const post=await snap(x);ok.deepEqual(pre,post)
 save('security',{roles,tables,rpc,rls,pub,policies,rights,advisor:{cmd:a.cmd,start:a.start,ms:a.ms,exit:a.exit,warnings}})
 console.log(tables.length,rights.length,rpc.length,pub.length,roles)
 ok(!roles.some(r=>r.rolsuper||r.rolbypassrls))
 ok(tables.length===22&&tables.every(t=>t.relrowsecurity&&!t.indirect))
 ok.equal(rights.filter(f=>f.ns==='public').length,8);ok.equal(rights.length,50)
 ok(rights.every(r=>!r.anon&&!r.servico&&!r.ampla&&!r.indireto))
 ok(pub.length===9&&!pub.some(t=>t.tablename==='fichas'))
 }finally{await x.end()}
})()
