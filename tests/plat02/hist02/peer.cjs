const {D,id,tag,ports,verify}=require('./env.cjs')
verify('db')
if(D('network','inspect',tag,'--format','{{.Internal}}')!=='true')throw Error('network')
const bindings=Object.values(ports).flatMap(p=>['-p','127.0.0.1:'+p+':'+p])
const dest=Object.entries(ports).map(([k,v])=>[id(k),v,{db:5432,auth:9999,rest:3000,rt:4000,storage:5000}[k]])
const script="const net=require('net');for(const [host,local,port] of "+JSON.stringify(dest)+")net.createServer(a=>{let b=net.connect(port,host);const close=()=>{a.destroy();b.destroy()};for(let t of [a,b]){t.on('error',close);t.on('close',close)}a.pipe(b);b.pipe(a)}).listen(local);process.on('SIGTERM',()=>process.exit(0))"
D('network','create','--label','suite='+tag,tag+'-front')
console.log(D('run','--pull=never','-d','--name',id('peer'),'--label','suite='+tag,'--network',tag+'-front','--network',tag,'--memory','76m','--cpus','0.75',...bindings,'--entrypoint','node','supabase/storage-api:v1.98.7','-e',script).slice(0,12))
