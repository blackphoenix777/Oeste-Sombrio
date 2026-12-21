'use strict'
const ok=require('node:assert/strict'),fs=require('node:fs'),{snap}=require('./snapshot.cjs')
module.exports=async({report,connect,phase,hash},{cli,push,baseline,file,joined,candidate,guardSQL,check})=>{
 const judge=await connect('postgres')
 const admin=await connect('supabase_admin')
 report.failures=[]
 const stamp=report.compound.file.slice(0,14)
 ok(/^\d{14}$/.test(stamp))
 const revision="exists(select from pg_trigger where tgname='zzz_plat02_revisao' and tgrelid='public.fichas'::regclass and tgenabled='O')"
 const both="(select count(*) from pg_trigger where tgname in ('plat02_cas_npcs','plat02_criacao_ficha') and tgenabled='O')=2"
 const rpc="(select strpos(prosrc,'plat02.antes_npcs') from pg_proc where oid='public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb)'::regprocedure)"
 for(const kind of ['prerequisite','middle','journal']){
  phase(kind)
  let sql=joined,marker
  if(kind==='prerequisite'){
   // Collision with a pre-existing trigger name. The candidate itself stays exact.
   await admin.query('alter trigger plat02_saida on public.fichas rename to zzz_plat02_revisao')
   marker=/42710/
  }else if(kind==='middle'){
   sql=candidate+"\ndo $$ begin if "+revision+" and not ("+both+") and "+rpc+"=0 then raise exception 'QA_BETWEEN_FRAGMENTS'; end if; end $$;\n"+guardSQL
   marker=/QA_BETWEEN_FRAGMENTS/
   fs.writeFileSync(file,sql)
  }else{
   await admin.query(`begin;
    create schema qa46;
    create function qa46.refuse() returns trigger language plpgsql security definer set search_path='' as $$
    begin if new.version='${stamp}' and ${revision} and ${both} and ${rpc}>0 then
     raise exception 'QA_JOURNAL_BOTH'; end if; return new; end $$;
    create trigger qa46_fault before insert on supabase_migrations.schema_migrations for each row execute function qa46.refuse();
    commit`)
   marker=/QA_JOURNAL_BOTH/
  }
  const injected=await snap(judge)
  ok.equal(injected.summary.n,45)
  ok.equal(hash(fs.readFileSync(file)),hash(sql))
  const a=await cli(push)
  const after=await snap(judge)
  const found=a.out.split('\n').find(line=>line.includes('ERROR')&&marker.test(line))?.match(marker)?.[0]
  if(!found)console.error('marker',a.out.split('\n').filter(l=>/ERROR|failed/i.test(l)).slice(0,2).map(l=>l.slice(0,150)))
  ok(a.exit===1&&found)
  if(kind!=='prerequisite')ok(a.out.includes('P0001'))
  if(kind==='prerequisite')ok(a.out.includes('zzz_plat02_revisao'))
  ok.deepEqual(after.summary,injected.summary)
  if(kind==='prerequisite')await admin.query('alter trigger zzz_plat02_revisao on public.fichas rename to plat02_saida')
  if(kind==='middle')fs.writeFileSync(file,joined)
  if(kind==='journal')await admin.query('begin;drop trigger qa46_fault on supabase_migrations.schema_migrations;drop function qa46.refuse();drop schema qa46;commit')
  const post=await snap(judge)
  ok.deepEqual(post.summary,baseline.summary)
  ok(!((await judge.query("select to_regnamespace('qa46') s")).rows[0].s))
  report.failures.push({kind,exit:a.exit,found,hash:hash(sql),before:injected.summary,after:after.summary,clean:post.summary})
  await check([report.compound.file])
 }
 await admin.end();await judge.end()
}
