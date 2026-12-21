'use strict'
// Host CLI and operational naming from DEP-02. This file is run by lab.cjs only.
const ok=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {execFile}=require('node:child_process'),{hash,plan,map,candidate}=require('./base.cjs')
const {snap}=require('./snapshot.cjs')
const lab=path.resolve(process.argv[2]),folder=path.join(lab,'plan','supabase','migrations')
const exe=path.join(lab,'package','bin','supabase.exe')
const pin='8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa'
const guardSQL=fs.readFileSync('database/plat02-stash/final-03a-1/guarda.sql','utf8').replaceAll('\r\n','\n')
ok.equal(hash(guardSQL),'6f886c9b6d52658fef3f3786d3d59878585b595e87368c1c1fa4ec2d2bfb37da')
const joined=candidate+'\n'+guardSQL
ok(!/^\s*(begin|commit|end|rollback|start transaction)\s*;/im.test(joined.replace(/^end;/gmi,'')))
const compound={first:hash(candidate),second:hash(guardSQL),separator:'0a',offset:Buffer.byteLength(candidate)+1,bytes:Buffer.byteLength(joined),sha:hash(joined)}
const rows=map.trimEnd().split('\n').slice(1).map(l=>l.split('\t'))
const names=rows.map(r=>r[2])
const digest=f=>hash(fs.readFileSync(f))
const push='db push --skip-vault --yes'
module.exports=async ctx=>{
 const {report,connect,phase,guard,db,dbPass,ports}=ctx
 const {seed,flow}=require('./flow.cjs')
 ok.equal(digest(exe),pin)
 const wd=path.join(lab,'plan'),tmp=path.join(lab,'tmp')
 ok.equal(fs.realpathSync.native(lab),lab)
 ok.equal(fs.readFileSync(path.join(lab,'owner'),'utf8'),path.basename(lab))
 fs.mkdirSync(folder,{recursive:true})
 fs.writeFileSync(path.join(wd,'supabase/config.toml'),'project_id = "'+report.run+'"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n',{flag:'wx'})
 const env={HOME:lab,USERPROFILE:lab,APPDATA:tmp,LOCALAPPDATA:tmp,TEMP:tmp,TMP:tmp,SystemRoot:process.env.SystemRoot,
 PATH:process.env.PATH,NO_PROXY:'127.0.0.1,localhost',SUPABASE_TELEMETRY_DISABLED:'true',SUPABASE_DISABLE_UPDATE_CHECK:'true',HTTPS_PROXY:'http://127.0.0.1:1',HTTP_PROXY:'http://127.0.0.1:1',NO_COLOR:'1'}
 const log=report.cli=[]
 async function cli(cmd,local=false){
  await guard()
  ok(!fs.existsSync(wd+'/supabase/.temp/project-ref'))
  const args=cmd.split(' ').concat(['--workdir',wd])
  if(!local)args.push('--remote=postgresql://postgres:'+dbPass+'@127.0.0.1:'+ports[0]+'/postgres?sslmode=disable')
  const at=Date.now()
  const a=await new Promise(resolve=>execFile(exe,args,{cwd:wd,env,windowsHide:true,timeout:120000,maxBuffer:8e6},(err,s,t)=>{
   const out=(s+'\n'+t).replaceAll(dbPass,'***').replace(/\x1b\[[0-9;]*m/g,'')
   resolve({cmd,utc:new Date(at).toISOString(),ms:Date.now()-at,exit:err?err.code||-1:0,out})
  }).stdin.end())
  const {out,...data}=a
  log.push(data)
  return a
 }
 function success(a){
  if(a.exit){console.error(a.out.split('\n').filter(s=>/error|failed|unknown flag|unable/i.test(s)).slice(0,2).map(s=>s.slice(0,135)));throw Error('CLI failed '+a.exit)}
 }
 const recovery=await require('./restore.cjs')(ctx)
 phase('cli')
 const v=await cli('--version',true);success(v)
 ok(/^3\.4\.0\s/m.test(v.out));report.version='3.4.0';report.exe=pin
 for(const s of ['migration new --help','db push --help','migration list --help'])success(await cli(s,true))
 const audit=await connect('postgres')
 const history=async()=> (await audit.query("select version||'_'||name||'.sql' file,encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex') h from supabase_migrations.schema_migrations order by version")).rows
 const historyAt=async n=>{
  const list=await history()
  ok.equal(list.length,n)
  for(const [i,r] of list.entries()){
   ok.equal(r.file,names[i])
   if(i<45)ok.equal(r.h,rows[i][12],'statements '+(i+1))
  }
  return list
 }
 const add=i=>fs.writeFileSync(path.join(folder,names[i]),plan[i],{flag:'wx'})
 phase('history39')
 for(let i=0;i<39;i++)add(i)
 const first=await cli(push)
 success(first)
 await historyAt(39)
 const check=async(expected)=>{
  const r=await cli(push+' --dry-run')
  success(r)
  const files=r.out.match(/\d{14}_[\w-]+\.sql/g)||[]
  ok.deepEqual(files,expected)
  log.at(-1).pending=files
 }
 await check([])
 const facts=(await audit.query(`select current_setting('server_version') pg,(select count(*)::int from pg_publication_tables where pubname='supabase_realtime') pub,
 not exists(select from pg_publication_tables where schemaname='public' and tablename='fichas') private,
 exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='mesa_combate_sinais' and attnames::text='{mesa_id,revisao}' and rowfilter is null) signal,
 (select count(*)::int from pg_trigger where tgname like 'com22a%' and tgenabled='O') triggers,
 (select encode(sha256(convert_to(jsonb_agg(jsonb_build_array(version,name,statements) order by version)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations) aggregate`)).rows[0]
 report.facts=facts
 ok(facts.private&&facts.signal&&facts.pub===9&&facts.triggers===8&&facts.pg.startsWith('17.12'))
 ok.equal(facts.aggregate,'56b7e04751b4c3dc00dc96a7c473f05251ea3f49b9c2a394b9df2b4e3afdf029')
 phase('seed')
 const fixtures=await seed(ctx)
 const reference=await snap(audit)
 report.base39=reference.summary
 await recovery.capture()
 ok.deepEqual((await snap(audit)).summary,reference.summary)
 report.sequence=[]
 for(let i=39;i<45;i++){
  phase('unit-'+(i+1))
  add(i)
  ok.equal(digest(path.join(folder,names[i])),rows[i][7])
  await check([names[i]])
  const r=await cli(push)
  success(r)
  const h=await historyAt(i+1)
  const s=await snap(audit)
  report.sequence.push({position:i+1,hash:rows[i][7],record:h.at(-1),...s.summary})
  ok.equal(s.summary.adh.stash_controle,0)
 }
 phase('new46')
 success(await cli('migration new final04e_revisao_guarda',true))
 const found=fs.readdirSync(folder).filter(n=>/^\d{14}_final04e_revisao_guarda\.sql$/.test(n))
 ok.equal(found.length,1);ok(found[0]>names.at(-1))
 names.push(found[0])
 const file=path.join(folder,found[0])
 ok.equal(fs.statSync(file).size,0)
 fs.writeFileSync(file,joined)
 report.compound={...compound,file:found[0]}
 await check(found)
 const baseline=await snap(audit)
 await require('./faults.cjs')(ctx,{cli,push,baseline,file,joined,candidate,guardSQL,check})
 phase('apply46')
 ok.equal(digest(file),compound.sha)
 success(await cli(push))
 const final=await historyAt(46)
 await check([])
 const list=await cli('migration list');success(list)
 const pairs=list.out.replaceAll(String.fromCharCode(96),'').split('\n').filter(l=>/\d{14}/.test(l)).map(l=>l.split('|').slice(0,2).map(t=>t.trim()))
 report.listed=pairs.length
 ok.deepEqual(pairs,names.map(n=>[n.slice(0,14),n.slice(0,14)]))
 report.final={... (await snap(audit)).summary,record:final.at(-1)}
 report.active=(await audit.query("select tgname,tgenabled,prosecdef from pg_trigger join pg_proc on tgfoid=pg_proc.oid where tgrelid in ('public.fichas'::regclass,'public.mesas'::regclass) and tgname in ('zzz_plat02_revisao','plat02_cas_npcs','plat02_criacao_ficha') order by 1")).rows
 ok(report.active.length===3&&report.active.every(r=>!r.prosecdef&&r.tgenabled==='O'))
 ok.equal(report.final.data,baseline.summary.data)
 try{await recovery.restore(reference)}catch(e){
  report.recovery.failure={code:e.code||'restore',site:e.stack.match(/restore\.cjs:\d+/)?.[0]}
  console.error('restore failed',e.message.split('\n')[0].slice(0,140))
 }
 await historyAt(46)
 await flow(ctx,fixtures)
 ok(!report.recovery.failure&&report.recovery.equal)
}
