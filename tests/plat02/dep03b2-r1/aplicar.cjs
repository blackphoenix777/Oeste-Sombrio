const fs=require('fs'),ok=require('node:assert/strict'),E=require('./env.cjs')
ok.equal(E.tag,'plat02db1-74d9a1')
const files=fs.readdirSync(E.root+'/database/plat02-stash/experimentais-dep03b2-r1').filter(n=>/^[0-9]+-[a-z0-9-]+\.sql$/.test(n)).sort()
const units=files.map(n=>[n,E.file('database/plat02-stash/experimentais-dep03b2-r1/'+n)])
async function install(){
 const c=await E.db('supabase_admin'),hashes={}
 let unit,body
 try{
  await c.query('begin')
  for([unit,body] of units){
   hashes[unit]=E.hash(body)
   await c.query(body)
  }
  const before=(await c.query("select count(*) n from db2.bordas")).rows[0]
  ok(+before.n>0)
  await c.query(process.argv[2]==='dry'?'rollback':'commit')
  if(process.argv[2]==='dry')return
  fs.writeFileSync('installed19.json',JSON.stringify({at:new Date(),hashes,edges:+before.n}))
 }catch(e){
  await c.query('rollback').catch(()=>{})
  console.error(unit,e.code,e.message.slice(0,220),e.position?body.slice(0,+e.position).split('\n').length:e.where?.slice(0,150))
  process.exitCode=1;return
 }finally{await c.end()}
 E.verify('rest')
 E.D('restart','--timeout','10',E.id('rest'))
 for(let n=0;n<120;n++){
  await new Promise(r=>setTimeout(r,1000))
  if(await fetch('http://127.0.0.1:56383/',{signal:AbortSignal.timeout(3000)}).then(r=>r.ok||[401,403].includes(r.status),()=>false)){console.log('R1',hashes);return}
 }
 throw Error('gateway')
}
install().catch(e=>{console.error(e.code||'gateway');process.exitCode=1})
