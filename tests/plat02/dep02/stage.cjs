const fs=require('fs'),ok=require('assert/strict'),{db,hash,D,tag,id}=require('./env.cjs')
const {cli,folder,save,push,dry,list}=require('./cli.cjs'),map=require('./map.json')
const H=o=>hash(JSON.stringify(o)),all={},rows=async(x,s)=>(await x.query(s)).rows
const ns="('public','com13_integridade','storage')"
const queries={
 fn:`select p.oid::regprocedure::text k,pg_get_functiondef(p.oid),p.proacl,p.proowner::regrole from pg_proc p where pronamespace::regnamespace::text in ${ns} and prokind in ('f','p')`,
 rel:`select oid::regclass::text k,relkind,relacl,relrowsecurity,relforcerowsecurity,relowner::regrole,relreplident from pg_class where relnamespace::regnamespace::text in ${ns}`,
 col:`select attrelid::regclass::text||'.'||attname k,format_type(atttypid,atttypmod),attnotnull,attacl,attidentity,attgenerated,pg_get_expr(adbin,adrelid) from pg_attribute a left join pg_attrdef on attrelid=adrelid and attnum=adnum where attnum>0 and not attisdropped and attrelid in (select oid from pg_class where relnamespace::regnamespace::text in ${ns})`,
 ck:`select conrelid::regclass::text||'.'||conname k,pg_get_constraintdef(oid),convalidated from pg_constraint where connamespace::regnamespace::text in ${ns}`,
 trg:`select tgrelid::regclass::text||'.'||tgname k,tgenabled,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal`,
 idx:`select schemaname||'.'||indexname k,indexdef from pg_indexes where schemaname in ${ns}`,
 rls:`select schemaname||'.'||tablename||'.'||policyname k,* from pg_policies where schemaname in ${ns}`,
 pub:`select pubname||'.'||schemaname||'.'||tablename k,* from pg_publication_tables`,
 acl:`select nspname k,nspacl,nspowner::regrole from pg_namespace where nspname in ${ns}`,
 evt:"select evtname k,evtfoid::regprocedure,evttags,evtenabled from pg_event_trigger"
}
const snap=async x=>{
 await x.query('begin isolation level repeatable read read only;set local search_path=pg_catalog')
 try{
 const cat={},counts={}
 for(const [key,s] of Object.entries(queries)){
 const arr=await rows(x,s+' order by 1')
 counts[key]=arr.length
 for(const {k,...v} of arr)cat[key+':'+k]=H(v)
 }
 const h=(await rows(x,"select to_regclass('supabase_migrations.schema_migrations') t"))[0].t
 const history=h?(await rows(x,"select version,name,statements from supabase_migrations.schema_migrations order by version")).map(({version,name,statements})=>({version,name,n:statements.length,sha:H(statements)})):[]
 const tables=await rows(x,"select oid::regclass::text k,relname from pg_class where relnamespace::regnamespace::text in ('public','com13_integridade') and relkind='r' order by 1")
 const data={},adh={}
 for(const {k,relname} of tables){
 const [{n,d}]=await rows(x,"select count(*)::int n,encode(sha256(convert_to(coalesce(string_agg(v,chr(10) order by v),''),'UTF8')),'hex') d from (select to_jsonb(t)::text v from "+k+" t) z")
 data[k]=[n,d];if(['stash_controle','mesas_6b_ativo','mesas_com18'].includes(relname))adh[relname]=n
 }
 return {cat,history,data,summary:{catalog:H(cat),counts,history:H(history),n:history.length,data:H(data),adh}}
 }finally{await x.query('rollback')}
}
const delta=(a,b)=>({added:Object.keys(b).filter(k=>!(k in a)),changed:Object.keys(b).filter(k=>k in a&&a[k]!==b[k]),removed:Object.keys(a).filter(k=>!(k in b))})
const health=()=>{
 const t=D('inspect',...['db','peer','rest','auth','storage','rt'].map(id),'--format','{{.Name}} {{.State.Status}} {{.RestartCount}} {{.State.OOMKilled}}')
 ok(t.split('\n').length===6&&t.split('\n').every(l=>l.endsWith(' running 0 false')),t)
 return '6/6 running, 0 restart, 0 OOM'
}
const migrate=async(x,i,run='base',port=56381)=>{
 const pre=await snap(x),r=map[i-1]
 ok.equal(pre.history.length,i-1)
 ok.equal(hash(fs.readFileSync(folder+'/'+r.name)),r.op||r.sha)
 const a=await cli(push,port),post=await snap(x),unit=post.history.at(-1)
 const record={i,name:r.name,start:a.start,ms:a.ms,exit:a.exit,before:pre.summary,after:post.summary,unit,delta:delta(pre.cat,post.cat),services:health()}
 save(run+i,record)
 console.log(i,a.exit,a.ms,post.history.length)
 if(a.exit){save('failure'+i,a);console.log(a.err.slice(-680));throw Error('CLI '+i)}
 ok.equal(post.history.length,i);ok.deepEqual(pre.history,post.history.slice(0,-1));ok.equal(unit.version,r.name.slice(0,14))
 ok.equal(unit.name,r.name.slice(15,-4));ok(unit.n>0)
 ok(Object.values(post.summary.adh).every(v=>v===0))
}
const checkPlan=async(n,expected,key)=>{
 const a=await cli(list),b=await cli(dry)
 save('plan'+key,[a,b])
 ok.equal(a.exit,0);ok.equal(b.exit,0)
 const s=a.out.replaceAll('`','').split('\n').filter(l=>/\d{14}/.test(l)).map(l=>l.split('|').slice(0,2).map(t=>t.trim()))
 ok.deepEqual(s,map.slice(0,n+expected).map((r,i)=>[r.name.slice(0,14),i<n?r.name.slice(0,14):'']))
 ok.deepEqual((b.err+b.out).match(/\d{14}_[\w-]+\.sql/g)||[],map.slice(n,n+expected).map(r=>r.name))
}
const hist=fs.readFileSync('hist.cjs','utf8').replaceAll('\r','')
const adapted=hist.slice(0,hist.indexOf(' const journal='))+hist.slice(hist.indexOf(' const snapshot='),hist.indexOf(" if(process.argv[2]==='gates')"))+
 " if(process.argv[2]==='audit'){await snapshot(+process.argv[3])}else{"+hist.slice(hist.indexOf("  task='acls'"))
fs.writeFileSync('audit.cjs',adapted)
const audit=i=>require('child_process').execFileSync(process.execPath,['audit.cjs',i===45?'rights':'audit',String(i)],{stdio:'inherit'})
if(require.main===module)(async()=>{
 const x=await db()
 try{
 let n=(await snap(x)).history.length
 ok.equal(n,Number(process.argv[2]||0))
 const stage=path=>require('path').resolve('hold',path)
 fs.mkdirSync('hold',{recursive:true})
 for(const {name} of map.slice(n,39))if(fs.existsSync(folder+'/'+name))fs.renameSync(folder+'/'+name,stage(name))
 for(let i=n+1;i<=39;i++){
 const name=map[i-1].name;fs.renameSync(stage(name),folder+'/'+name)
 await migrate(x,i)
 if(i>=36)audit(i)
 }
 await checkPlan(39,0,'base')
 }finally{await x.end()}
})().catch(e=>{console.error(e.message.slice(0,500),e.stack.split('\n').filter(l=>l.includes('stage.cjs')).slice(-3));process.exitCode=1})
module.exports={snap,health,migrate,checkPlan,audit,rows,delta,H}
