const E=require('./env.cjs'),ok=require('assert/strict'),fs=require('fs'),cp=require('child_process')
ok.equal(E.tag,'plat02db1-74d9a1')
async function main(){
 for(const k of ['db','auth','storage','rt','rest'])E.verify(k)
 const peer=JSON.parse(E.D('inspect',E.id('peer')))[0]
 ok.equal(peer.Config.Labels.suite,E.tag);ok(peer.State.Running)
 ok.deepEqual(Object.keys(peer.NetworkSettings.Networks).sort(),[E.tag,E.tag+'-front'])
 const c=await E.db('postgres')
 const rows=async q=>(await c.query(q)).rows
 const evidence={utc:new Date(),node:process.version,pg:require('pg/package.json').version}
 try{
 evidence.version=(await rows('show server_version'))[0].server_version
 evidence.pubs=await rows('select pubname,schemaname,tablename from pg_publication_tables order by 1,2,3')
 ok.equal(evidence.pubs.filter(p=>p.pubname==='supabase_realtime').length,9)
 ok(!evidence.pubs.some(p=>p.tablename==='fichas'))
 const statements=await rows(`select format('update %s set %I=default where false',t.tgrelid::regclass,a.attname) q
 from pg_trigger t cross join lateral (select attname from pg_attribute where attrelid=t.tgrelid
 and attnum>0 and not attisdropped and attgenerated='' order by attnum limit 1) a
 where tgname='db1_barreira' and tgenabled='O' order by 1`)
 ok.equal(statements.length,51)
 evidence.service=[]
 for(const {q} of statements){
 await c.query('begin')
 try{
 await c.query('set local role service_role')
 await ok.rejects(c.query(q),e=>{
 evidence.service.push({q,code:e.code,barrier:e.message==='DB1_ENTRADA_FECHADA'})
 return e.code==='42501'
 })
 }finally{await c.query('rollback')}
 }
 }finally{await c.end()}
 const a=await E.db('supabase_admin')
 try{
 evidence.state=(await a.query('select (db1.ler()).*, (select count(*) from db1.passagem) passagens, (select count(*) from storage.objects) objetos, (select count(*) from supabase_migrations.schema_migrations) historia')).rows[0]
 ok.equal(evidence.state.fase,'fechado')
 for(const k of ['passagens','objetos'])ok.equal(+evidence.state[k],0)
 ok.equal(+evidence.state.historia,45)
 evidence.versions=(await a.query('select * from db1.versoes order by bloco')).rows
 evidence.files=Number(E.D('exec',E.id('storage'),'node','-e',"console.log(require('fs').readdirSync('/var/lib/storage',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).length)"))
 ok.equal(evidence.files,0)
 }finally{await a.end()}
 fs.writeFileSync('final17.json',JSON.stringify(evidence))
 if(process.argv[2]!=='clean')return
 const run=(...args)=>cp.execFileSync(process.execPath,args,{stdio:'inherit'})
 const ses=E.file('tests/plat02/dep03/sessions.cjs').replace('dep03db-f0c736',E.tag).replace('candidate|a|','39|candidate|a|')
 fs.writeFileSync('sessions17.cjs',ses)
 run('sessions17.cjs')
 fs.writeFileSync('clean17.cjs',fs.readFileSync('clean.cjs','utf8').replace("'--timeout','-1'","'--timeout','15'"))
 run('clean17.cjs')
 run('inventory.cjs','after')
 fs.writeFileSync('matched.json',JSON.stringify({at:new Date(),same:true,prior:Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync('prior.json'))).map(([k,v])=>[k,v.length]))}))
}
main().catch(e=>{console.error(e.code||'check',e.message.slice(0,140));process.exitCode=1})
