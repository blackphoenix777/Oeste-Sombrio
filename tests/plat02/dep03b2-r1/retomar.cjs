// Retoma clean17 após remoção do par de rede e prova completa de fechamento.
const E=require('./env.cjs'),fs=require('fs'),ok=require('assert/strict'),cp=require('child_process')
const {D,tag}=E
ok.equal(tag,'plat02db1-74d9a1')
ok.equal(process.cwd().replaceAll('\\','/'),'F:/'+tag)
ok.equal(D('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}'),'npipe:////./pipe/dockerDesktopLinuxEngine')
const get=n=>JSON.parse(fs.readFileSync(n+'.json'))
const z=get('clean'),prior=get('prior'),end=get('final17')
ok.equal(get('sessions').final,0)
ok.deepEqual(z.counts,{sessions:'0',files:'0'})
ok.deepEqual([end.state.fase,end.state.passagens,end.state.objetos,end.files],['fechado','0','0',0])
ok.deepEqual(z.state.map(r=>r.name),['peer','rt','storage','rest','auth','db'].map(E.id))
ok(z.state[0].stop)
const names=[tag,tag+'-front']
const nets=JSON.parse(D('network','inspect',...names))
ok(nets[0].Internal)
const live=D('ps','-a','--no-trunc','--format','{{.ID}} {{.Names}}').split('\n').map(t=>t.split(' '))
const plan=[]
for(const row of z.state){
 const item=live.find(x=>x[1]===row.name)
 if(!item){ok(row.stop);continue}
 const [c]=JSON.parse(D('inspect',item[0]))
 ok.equal(c.Config.Labels.suite,tag)
 ok(!prior.containers.includes(c.Id)&&!c.Mounts.length)
 ok.equal(c.Name,'/'+row.name)
 ok.equal(c.State.StartedAt,row.start)
 ok.equal(c.Image,row.digest)
 ok.deepEqual(Object.keys(c.NetworkSettings.Networks),[tag])
 plan.push([row,c])
}
for(const n of nets){
 ok(names.includes(n.Name)&&n.Labels.suite===tag&&!prior.networks.includes(n.Id))
 ok(Object.keys(n.Containers||{}).every(id=>plan.some(([,c])=>id===c.Id)))
}
for(const [row,c] of plan){
 if(c.State.Running)D('stop','--timeout','60',c.Id)
 const [after]=JSON.parse(D('inspect',c.Id))
 ok(!after.State.Running)
 Object.assign(row,{exit:after.State.ExitCode,stop:after.State.FinishedAt})
 fs.writeFileSync('clean.json',JSON.stringify(z))
 D('rm',c.Id)
 console.log(row.name,row.exit)
}
D('network','rm',...nets.map(n=>n.Id))
cp.execFileSync(process.execPath,['inventory.cjs','after'],{stdio:'inherit'})
fs.writeFileSync('matched.json',JSON.stringify({at:new Date(),same:true,prior:Object.fromEntries(Object.entries(prior).map(([k,v])=>[k,v.length]))}),{flag:'wx'})
