const {db,file,hash,root}=require('./env.cjs'),{rows,snap}=require('./stage.cjs'),{save}=require('./cli.cjs'),ok=require('assert/strict'),cp=require('child_process')
;(async()=>{
const x=await db()
try{
const agg=await rows(x,`select n,encode(sha256(convert_to(jsonb_agg(jsonb_build_array(version,name,statements) order by version)::text,'UTF8')),'hex') sha from (select *,row_number() over(order by version) i from supabase_migrations.schema_migrations) m join (values (35),(36),(37),(38),(39),(40),(41),(42),(43),(44),(45)) v(n) on m.i<=n group by n order by n`)
const units=await rows(x,`select version,name,cardinality(statements) n,encode(sha256(convert_to(to_jsonb(statements)::text,'UTF8')),'hex') sha from supabase_migrations.schema_migrations order by version`)
const ref=JSON.parse(file('database/com22a-privacidade-privilegios/17-evidencias-b-validada.json')).final.history
const s=await snap(x)
const extra='pub:supabase_realtime_messages_publication.realtime.messages',normalized=hash(JSON.stringify(Object.fromEntries(Object.entries(s.cat).filter(([k])=>k!==extra))))
ok.equal(normalized,require('./clean45.json').after.catalog);ok.equal(s.summary.history,require('./clean45.json').after.history)
const h=JSON.parse(file('database/plat02-stash/12-evidencias.json'))
const matches=[]
for(let i=40;i<=45;i++){
 const c=require('./clean'+i+'.json').after.counts
 const v=[c.fn-24,c.trg,c.rel-44,c.idx-32,c.rls,c.pub]
 matches.push(v);ok.deepEqual(v,h.candidatas[i-40].after.map(v=>v[0]))
}
const sha=await rows(x,`select count(*)::integer n from pg_proc where pronamespace::regnamespace::text in ('public','com13_integridade') union all select count(*)::integer from pg_class where relnamespace::regnamespace::text in ('public','com13_integridade') union all select count(*)::integer from pg_indexes where schemaname in ('public','com13_integridade')`)
ok.deepEqual(sha.map(r=>r.n),[238,106,71])
const paths=['database/plat02-stash/07-manifesto-sha256.tsv','database/plat03-atualizador/manifesto-sha256.tsv']
const additional=paths.map((f,i)=>{
 const rev=['0ea604f528b8cc281b7deb32aaccc198f0f0e9ce','4ed46273daea89226bbba7e16e501847ef2f4d07'][i]
 const blob=p=>cp.execFileSync('git',['show',rev+':'+p],{cwd:root,maxBuffer:30e6})
 const lines=blob(f).toString().trim().split('\n').slice(1).map(l=>l.split('\t'))
 const crlf=[],diff=[]
 for(const [digest,n,p] of lines){
 const b=blob(p)
 if(hash(b)!==digest){if(hash(b.toString().replace(/\r?\n/g,'\r\n'))===digest)crlf.push(p);else diff.push(p)}
 }
 return {f,rev,count:lines.length,crlf,diff}
})
console.log(agg.slice(3,5),ref,matches,additional)
save('compare',{extra,normalized,actual:s.summary.catalog,agg,units,ref,matches,additional,hashes:s.cat})
}finally{await x.end()}
})()
