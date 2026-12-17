const {D,id,tag,verify,db}=require('./env.cjs')
const ok=require('assert/strict'),fs=require('fs')
;(async()=>{
 const names=['peer','rt','storage','rest','auth','db'].map(id),nets=[tag,tag+'-front']
 verify('db')
 const before=JSON.parse(fs.readFileSync('prior.json'))
 const list=JSON.parse(D('inspect',...names))
 const networks=JSON.parse(D('network','inspect',...nets))
 ok(networks[0].Internal)
 for(const n of networks){
  ok.equal(n.Labels.suite,tag)
  ok(!before.networks.includes(n.Id))
  ok(Object.keys(n.Containers).every(i=>list.some(c=>c.Id===i)))
 }
 const state=list.map((c,i)=>{
  const owned=JSON.parse(fs.readFileSync('owned21.json'))
  ok.equal(owned[names[i]],c.Id)
  ok.equal(c.Name,'/'+names[i]);ok.equal(c.Config.Labels.suite,tag)
  ok(!before.containers.includes(c.Id))
  ok.deepEqual(Object.keys(c.NetworkSettings.Networks).sort(),i?[tag]:nets)
  ok(!c.Mounts.length)
  return {name:names[i],image:c.Config.Image,digest:c.Image,start:c.State.StartedAt,oom:c.State.OOMKilled,restarts:c.RestartCount,mem:c.HostConfig.Memory}
 })
 const x=await db()
 const [counts]=(await x.query('select (select count(*) from auth.sessions) as sessions,(select count(*) from storage.objects) as files')).rows
 const final=JSON.parse(fs.readFileSync('final21.json'))
 ok.equal(final.run,process.env.COR21_RUN)
 ok.equal(final.retained.length,2)
 const metadata=(await x.query('select id,version,bucket_id,name from storage.objects order by name')).rows
 await x.end()
 ok.deepEqual(counts,{sessions:'0',files:'2'})
 ok.deepEqual(metadata,final.retained.map(({hash,...z})=>z).sort((a,b)=>a.name<b.name?-1:1))
 ok.equal(D('exec',id('storage'),'node','-e',"console.log(require('fs').readdirSync('/var/lib/storage',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).length)"),'2')
 const write=()=>fs.writeFileSync('clean.json',JSON.stringify({state,counts,at:new Date()}))
 write()
 for(let i=0;i<list.length;i++){
  const uid=list[i].Id
  D('stop','--timeout','15',uid)
  const t=JSON.parse(D('inspect',uid))[0].State
  ok.equal(t.Running,false)
  state[i].exit=t.ExitCode
  state[i].stop=t.FinishedAt
  write()
  D('rm',uid)
  console.log(names[i],t.ExitCode)
 }
 D('network','rm',...networks.map(n=>n.Id))
 write()
})().catch(e=>{console.log(e.code||'check',e.message.slice(0,150));process.exitCode=1})
