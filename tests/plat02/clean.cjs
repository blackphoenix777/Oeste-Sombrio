const {D,tag,id,where}=require('./env.cjs'),fs=require('fs')
const members=['rt','rest','auth','db'], report=[]
if(!D('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}').startsWith('npipe:'))throw Error('not local')
if(D('network','inspect',tag,'--format','{{index .Labels "suite"}}')!==tag)throw Error('network')
for(const k of members){
 let c=JSON.parse(D('inspect',id(k)))[0]
 if(c.Config.Labels.suite!==tag||c.Name!=='/'+id(k)||c.HostConfig.NetworkMode!==tag||c.Mounts.some(m=>m.Type==='bind'||m.Type==='volume'&&!/^[a-f0-9]{64}$/.test(m.Name)))throw Error('unexpected resource')
 report.push({name:id(k),image:c.Config.Image,digest:c.Image,at:c.State.StartedAt,mounts:c.Mounts.map(m=>m.Type),ports:c.HostConfig.PortBindings})
}
for(const k of members){
 D('stop','-t','25',id(k))
 D('rm','-v',id(k))
}
D('network','rm',tag)
for(const args of [['ps','-a'],['network','ls'],['volume','ls']])if(D(...args,'--filter','label=suite='+tag,'-q'))throw Error('residue')
fs.unlinkSync(where)
fs.writeFileSync(__dirname+'/clean'+(process.argv[2]==='first'?'1':'2')+'.json',JSON.stringify({report,removed:new Date(),residues:0}))
console.log('removidos',tag,members.length)
