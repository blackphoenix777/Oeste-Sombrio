'use strict'
const fs=require('node:fs'),ok=require('node:assert/strict')
const {hash}=require('./transporte.cjs')
async function catalog(L,phase){
 const regs=['storage.objects','storage.buckets','auth.users','auth.sessions','public.mesas','public.fichas','public.usuarios','public.mesa_tokens',
 'public.membros_mesa','public.mesa_mapa_sinais','db2.arquivos','r1.versoes']
 const triggers=await L.rows(`select t.tgrelid::regclass::text rel,t.tgname nome,t.tgenabled,t.tgisinternal,
 t.tgtype,t.tgfoid::regprocedure::text assinatura,p.proowner::regrole::text dono,p.prosecdef,p.proconfig,
 pg_get_triggerdef(t.oid) def from pg_trigger t join pg_proc p on p.oid=t.tgfoid
 where t.tgrelid=any($1::regclass[]) order by 1,2`,[regs])
 const policies=await L.rows(`select polrelid::regclass::text rel,polname,polcmd,polpermissive,polroles::regrole[]::text,
 pg_get_expr(polqual,polrelid) usando,pg_get_expr(polwithcheck,polrelid) conferir from pg_policy
 where polrelid=any($1::regclass[]) order by 1,2`,[regs])
 const functions=await L.rows(`select p.oid::regprocedure::text assinatura,p.proowner::regrole::text dono,
 p.prosecdef,p.proconfig,p.proacl,encode(sha256(convert_to(p.prosrc,'UTF8')),'hex') corpo,
 array(select rolname::text from pg_roles r where has_schema_privilege(r.oid,p.pronamespace,'USAGE')
 and has_function_privilege(r.oid,p.oid,'execute') order by 1) acesso
 from pg_proc p where p.pronamespace::regnamespace::text in ('cor2','r1','db2','db2api','db1','db1api','public')
 or p.oid in(select tgfoid from pg_trigger where tgrelid=any($1::regclass[])) order by 1`,[regs])
 const acl=await L.rows(`select c.oid::regclass::text rel,relowner::regrole::text dono,relrowsecurity,relforcerowsecurity,
 relacl,(select jsonb_agg(jsonb_build_array(attname,attacl) order by attnum) from pg_attribute a
 where a.attrelid=c.oid and attacl is not null) colunas from pg_class c where c.oid=any($1::regclass[])
 or c.relnamespace in ('r1'::regnamespace,'db2'::regnamespace,to_regnamespace('cor2')) order by 1`,[regs])
 const roles=await L.rows(`select roleid::regrole::text papel,member::regrole::text membro,inherit_option,set_option,admin_option
 from pg_auth_members order by 1,2`)
 const defaults=await L.rows('select * from pg_default_acl order by oid')
 const rt=await L.rows("select schemaname,tablename from pg_publication_tables where pubname='supabase_realtime' order by 1,2")
 const f1=await L.one(`select count(*)::int deps,count(distinct p.oid)::int total,
 count(distinct p.oid) filter(where p.polrelid='storage.objects'::regclass)::int objs
 from pg_depend d join pg_policy p on p.oid=d.objid where d.refclassid='pg_proc'::regclass
 and d.classid='pg_policy'::regclass and d.refobjid='public.is_mestre_da_mesa(uuid)'::regprocedure`)
 ok.deepEqual(f1,{deps:21,total:19,objs:3});ok.equal(rt.length,9);ok(!rt.some(x=>x.tablename==='fichas'))
 const managed=triggers.filter(x=>x.rel==='storage.objects')
 for(const name of ['db1_barreira','db2_objeto','db2_confirma','r1_baixa','r1_controlar'])
  ok(managed.some(x=>x.nome===name&&['O','A'].includes(x.tgenabled)))
 const summary={triggers,policies,functions,acl,roles,defaults,rt,f1}
 if(phase==='antes')L.catalog=summary
 else{
  ok.deepEqual(managed,L.catalog.triggers.filter(t=>t.rel==='storage.objects'))
  ok.deepEqual(rt,L.catalog.rt);ok.deepEqual(defaults,L.catalog.defaults)
  for(const f of functions.filter(x=>x.assinatura.startsWith('cor2.'))){
   ok(!f.acesso.some(n=>['anon','authenticated','service_role','db1_exec'].includes(n)))
   ok(f.proconfig.some(x=>x.startsWith('search_path=')))
  }
  for(const f of L.catalog.functions.filter(x=>x.assinatura.startsWith('public.')||x.assinatura.startsWith('db2api.'))){
   const now=functions.find(x=>x.assinatura===f.assinatura)
   ok(now);ok.deepEqual(now.acesso,f.acesso)
  }
  ok.equal((await L.one("select r1.estado() estado")).estado,'instalado')
 }
 const buffer=JSON.stringify(summary)
 fs.writeFileSync('catalogo21-'+phase+'.json',buffer,{flag:'wx'})
 return hash(buffer)
}
module.exports={catalog}
