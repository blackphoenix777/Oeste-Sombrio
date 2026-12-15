const {file,hash}=require('./pg.cjs'),ok=require('node:assert/strict')
module.exports=async x=>{
const sql=file('database/plat02-stash/migracoes-candidatas/RET01-pericias.sql').trimEnd()
ok(sql.endsWith('commit;'))
const read=async()=> (await x.query(`select
 (select count(*) from pg_publication_tables where pubname='supabase_realtime') pubs,
 (select count(*) from pg_policies where tablename='fichas') policies,
 (select count(*) from pg_trigger where not tgisinternal and tgrelid='public.fichas'::regclass) triggers,
 (select md5(string_agg(p.oid::text||p.proowner||coalesce(p.proacl::text,'')||p.prosecdef::text,',' order by oid)) from pg_proc p where p.proname in ('plat02c_retreino','resolver_ataque','calcular_orcamento_inicial_combate','defesa_jogador','operar_oficio_mesa','regra_oficio_vigente','plat02_pessoal')) contracts,
 (select md5(string_agg(prosrc,',' order by oid)) from pg_proc where pronamespace in ('public'::regnamespace,'com13_integridade'::regnamespace)) bodies,
 (select count(*) from pg_proc where pronamespace='com13_integridade'::regnamespace and proname like 'ret01%') helpers`)).rows[0]
const before=await read()
ok.equal(before.helpers,'0')
await x.query(sql.slice(0,-7)+'rollback;')
ok.deepEqual(await read(),before)
await x.query(sql)
const after=await read()
ok.equal(after.helpers,'3')
ok.equal(+after.triggers,+before.triggers+1)
ok.equal(after.policies,'4')
ok.equal(after.pubs,'9')
ok.equal(before.contracts,after.contracts)
const acl=await x.query("select 1 from pg_proc cross join unnest(array['anon','authenticated','service_role']) r where pronamespace='com13_integridade'::regnamespace and proname like 'ret01%' and has_function_privilege(r,oid,'execute')")
ok.equal(acl.rowCount,0)
return [{before,rollback:true,after,acl:0,sha256:hash(sql+'\n')}]
}
