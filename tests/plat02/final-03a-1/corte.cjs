const ok=require('node:assert/strict'),fs=require('node:fs')
module.exports=async ctx=>{
 const {snap,report,hash,q,audit,phase,test}=ctx
 const read=f=>fs.readFileSync('database/plat02-stash/final-03a-1/'+f+'.sql','utf8').replaceAll('\r','')
 const up=read('guarda'),down=read('reverter')
 report.sources=Object.fromEntries(['mesaScreen','homeScreen','sheetRevision'].map(f=>[f,hash(fs.readFileSync('dist/js/'+f+'.js','utf8').replaceAll('\r',''))]))
 report.sources.sql=hash(up)
 report.sources.down=hash(down)
 const grants=()=>q(`select rolname,rolbypassrls,rolinherit,
 has_table_privilege(oid,'mesas','update') tabela,has_column_privilege(oid,'mesas','npcs_mesa','update') coluna,
 has_function_privilege(oid,'public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb)','execute') rpc,
 array(select r.rolname from pg_roles r where r.oid<>p.oid and pg_has_role(p.oid,r.oid,'usage') order by 1) herdados
 from pg_roles p where rolname in ('authenticated','anon','service_role','authenticator') order by 1`,[],audit)
 const funcs=()=>q(`select proname,proowner::regrole::text dono,prosecdef,proconfig,proacl::text,
 has_function_privilege('authenticated',oid,'execute') app,has_function_privilege('anon',oid,'execute') anon,md5(prosrc) body
 from pg_proc where proname in ('plat02_cas_npcs','plat02_criacao_ficha','plat02_gravar_npcs_se_iguais','gerenciar_combate') order by 1`,[],audit)
 report.writers=await q(`select oid::regprocedure::text f,prosecdef,proowner::regrole::text dono,
 has_function_privilege('authenticated',oid,'execute') app from pg_proc
 where pronamespace in ('public'::regnamespace,'com13_integridade'::regnamespace)
 and prosrc ilike '%npcs_mesa%' order by 1`,[],audit)
 report.mesaPolicies=await q("select policyname,cmd,roles,qual,with_check from pg_policies where schemaname='public' and tablename='mesas'",[],audit)
 report.grants=await grants()
 const before=await snap(audit)
 const verify=async(sql,end)=>{
   await q('begin')
   await q(sql)
   await q(end)
   ok.deepEqual(await grants(),report.grants)
   return snap(audit)
 }
 phase('rollback-incremento')
 ok.deepEqual(await verify(up,'rollback'),before)
 test('incremento-rollback',true,hash(JSON.stringify(before)))
 phase('commit-incremento')
 const installed=await verify(up,'commit')
 const delta=installed.flatMap(([n,h],i)=>h===before[i][1]?[]:[[i,n-before[i][0]]])
 ok.deepEqual(delta,[[0,2],[1,2]])
 const first=await funcs()
 ok.equal(first.filter(r=>r.proname.startsWith('plat02_')&&!r.prosecdef&&!r.anon&&r.app===(r.proname==='plat02_gravar_npcs_se_iguais')).length,3)
 phase('reverter-incremento')
 ok.deepEqual(await verify(down,'commit'),before)
 test('incremento-reversao',true,hash(JSON.stringify(before)))
 phase('reaplicar-incremento')
 const again=await verify(up,'commit')
 ok.deepEqual(again.slice(1),installed.slice(1))
 report.functions=await funcs()
 ok.deepEqual(report.functions,first)
 test('incremento-instalado',true,delta)
}
