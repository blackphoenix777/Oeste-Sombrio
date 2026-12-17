const E=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
ok.equal(E.tag,'plat02db1-74d9a1')
const read=s=>s.trim().split(/\r?\n/).slice(1)
const prior=read(E.file('database/plat02-stash/17-inventario-escritores.tsv'))
const curr=read(fs.readFileSync('inventory17.tsv','utf8'))
const day=/^([^\t]+\trelação\trealtime\.messages_)(\d{4}_\d\d_\d\d)\t/
const ids=a=>a.filter(s=>day.test(s)).map(s=>s.match(day)[2]).sort()
const shape=a=>a.filter(s=>day.test(s)).map(s=>s.replaceAll(day.exec(s)[2],'D')).sort()
;(async()=>{
 const c=await E.db('supabase_admin')
 const rows=await c.query("select relname,relispartition,pg_get_expr(relpartbound,oid) lim,pg_partition_root(oid::regclass)::text parent from pg_class where relnamespace='realtime'::regnamespace and relname like 'messages_%' and relkind='r' order by 1").finally(()=>c.end())
 const report={anterior:ids(prior),atual:ids(curr),particoes:rows.rows,antes:shape(prior).map(x=>E.hash(x)),depois:shape(curr).map(x=>E.hash(x))}
 console.log(report)
 ok.deepEqual(shape(prior),shape(curr))
 ok.deepEqual(rows.rows.map(r=>r.relname),report.atual.map(d=>'messages_'+d))
 for(const r of rows.rows){
 const date=r.relname.slice(9).replaceAll('_','-')
 ok(r.relispartition&&r.parent==='realtime.messages')
 ok(r.lim.includes(date)&&r.lim.includes(new Date(Date.parse(date)+86400000).toISOString().slice(0,10)))
 }
 ok.equal(new Set(report.atual).size,report.anterior.length)
 fs.writeFileSync('particoes19.json',JSON.stringify(report))
 const source=E.file('tests/plat02/dep03b2/inventario.cjs')
 const at='const prev=idx(prior)'
 ok(source.includes(at))
 // Somente as chaves históricas de partições já conferidas são alinhadas. O TSV conserva os nomes reais.
 const match="const dat=/^realtime\\.messages_\\d{4}_\\d\\d_\\d\\d$/;const keys=a=>a.filter(r=>r[1]==='relação'&&dat.test(r[2])).map(r=>r[2]).sort();const oldKeys=keys(historic),live=keys(prior);for(const r of historic)if(r[1]==='relação'&&dat.test(r[2]))r[2]=live[oldKeys.indexOf(r[2])];\n"
 fs.writeFileSync('inventario-calendario.cjs',source.replace(at,match+at))
 require('./inventario-calendario.cjs')
})().catch(e=>{console.error(e.code,e.message.slice(0,320));process.exitCode=1})
