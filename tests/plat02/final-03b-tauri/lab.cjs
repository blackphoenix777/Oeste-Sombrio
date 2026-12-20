// Windows, Docker Desktop Linux local. Não chama CLI de criação, pull ou compose.
// Node 24, pg disponível no host, pwsh 7. Executar pela raiz com o Desktop estável.
const assert=require('node:assert/strict'),net=require('node:net')
const {measure,record,clock}=require('./monitor.cjs')
const writeReport=record(process.argv[5])
const {randomBytes}=require('node:crypto')
const sleep=require('node:timers/promises').setTimeout
const {prepare,hash,candidate}=require('../final-03a/base.cjs')
for(const k of Object.keys(process.env))if(/^PG|proxy/i.test(k))delete process.env[k]
const {Client}=require('pg')
assert.equal(process.argv[2],'--tauri-local')
assert.equal(require('pg/package.json').version,'8.16.3')
require('./native.cjs').validate(process.argv[3])
const http=require('node:http'), pipe=String.raw`\\.\pipe\dockerDesktopLinuxEngine`
const engine=(path,method='GET',body,ms=5000)=>new Promise((ok,no)=>{
  const q=http.request({socketPath:pipe,path,method,agent:false,headers:body?{'Content-Type':'application/json'}:{}},res=>{
    let s='';res.on('data',d=>s+=d);res.on('end',()=>{
      clearTimeout(timer)
      if(res.statusCode>=300)return no(Error('engine HTTP '+res.statusCode))
      try{ok(s==='OK'||!s?s:JSON.parse(s))}catch{no(Error('engine JSON'))}
    })
  })
  const timer=setTimeout(()=>q.destroy(Error('engine timeout')),ms)
  q.on('error',e=>{clearTimeout(timer);no(Error(e.code||'engine timeout'))})
  q.end(body?JSON.stringify(body):undefined)
})

const images=[
 ['public.ecr.aws/supabase/postgres:17.12.0.000','sha256:8630950b489ecc70563300180287a98c192a4a48f5ae00b4febdaeea1abe85de'],
 ['postgrest/postgrest:v14.18','sha256:c7cd7e265a85b05248abf53f4473fcec7e327c282d0bd0cf60f1551996d09fcf']
]
const rnd=(n=24)=>randomBytes(n).toString('hex')
const dbPass=rnd(),authPass=rnd(),jwt=rnd(36),run='native03b-'+rnd(8),label='os.native03b',Labels={[label]:run}
const host='127.0.0.1',ports=[],own=[],clients=new Set(),utc=()=>new Date().toISOString()
const report={run,bridge:[],pulse:[],start:utc(),samples:[],peak:0,images:[],ids:[],cleanup:[]}
let stage='preflight',network,baseline,observer,abort,low=0,high=0,pending,failures=0
const phase=s=>{stage=s;if(abort)throw abort}
const post=(p,b)=>engine(p,'POST',b,15000)
function free(port=0){
 return new Promise((yes,no)=>{
   const server=net.createServer()
   const t=setTimeout(()=>{server.close();no(Error('port'))},2500)
   server.once('error',e=>{clearTimeout(t);no(e)})
   server.listen({port,host,exclusive:true},()=>{const p=server.address().port;server.close(()=>{clearTimeout(t);yes(p)})})
 })
}
const all=()=>engine('/containers/json?all=1')
async function inventory(){
 const rows=await all(),nets=await engine('/networks'),vol=(await engine('/volumes','GET',undefined,12000)).Volumes||[],img=await engine('/images/json','GET',undefined,12000)
 const sorted=a=>a.sort()
 const facts=[sorted(rows.map(c=>JSON.stringify([c.Id,c.State,c.ImageID,c.Ports]))),sorted(nets.map(x=>x.Id)),sorted(vol.map(x=>x.Name)),sorted(img.map(x=>x.Id))]
 return {bridge:nets.find(x=>x.Name==='bridge')?.Id,groups:facts.map(f=>hash(JSON.stringify(f))),counts:facts.map(x=>x.length),states:rows.map(x=>x.State).sort(),published:rows.flatMap(x=>x.Ports||[]).filter(x=>x.PublicPort).length,sha:hash(JSON.stringify(facts))}
}
async function checkNetwork(){
 const d=await engine('/networks/'+network)
 assert(d.Id===network&&d.Name===run&&d.Internal&&d.Labels[label]===run&&d.Driver==='bridge')
 assert(Object.keys(d.Containers||{}).every(id=>own.some(c=>c.id===id)))
}
async function inspect(c){
 const d=await engine('/containers/'+c.id+'/json')
 assert(d.Id===c.id&&d.Config.Labels[label]===run&&d.Name==='/'+c.name&&d.Image===c.image)
 const h=d.HostConfig
 assert(h.NetworkMode===run&&!h.Privileged&&!h.Binds?.length&&!h.Mounts?.length&&h.RestartPolicy.Name==='no')
 assert(!Object.keys(h.PortBindings||{}).length)
 assert(!d.Mounts.some(m=>m.Type!=='tmpfs'))
 if(d.State.Running&&!report.closing){
   assert.deepEqual(Object.keys(d.NetworkSettings.Networks),[run])
   assert.equal(d.NetworkSettings.Networks[run].NetworkID,network)
   assert(!Object.values(d.NetworkSettings.Ports).some(x=>x?.length))
 }
 return d
}
async function guard(){
 if(abort)throw abort
 const rows=await all(),others=rows.filter(x=>!own.some(c=>c.id===x.Id))
 assert.deepEqual(others.map(x=>x.Id).sort(),baseline)
 assert(others.every(x=>x.State==='exited'))
 const active=rows.filter(x=>!['created','exited'].includes(x.State)).length
 report.peak=Math.max(report.peak,active)
 assert(active<=2)
 if(network)await checkNetwork()
 for(const c of own)if(c.started){
   const d=await inspect(c)
   assert(d.State.Running&&!d.State.Paused&&!d.State.OOMKilled&&!d.RestartCount)
 }
}
async function sample(ping=true){
 const row=await measure(),[,a,b]=row,t=performance.now()
 if(ping){assert.equal(await engine('/_ping'),'OK');row[4]=Math.ceil(performance.now()-t)}
 report.samples.push(row)
 low=a<768?low+1:0;high=b>95?high+1:0
 assert(low<3&&high<3)
}
// O bridge Internal não publica portas no Desktop deste ensaio. Encaminhar
// somente os dois destinos inspecionados por streams exec do próprio PG.
// A saída não-TTY do Engine usa quadros de 8 bytes. Não registrar os fluxos.
const servers=[],sockets=new Set()
async function bind(i){
 const target=await inspect(own[i])
 const ip=target.NetworkSettings.Networks[run].IPAddress
 assert(net.isIPv4(ip))
 const port=i?3000:5432
 const listener=net.createServer(async socket=>{
   sockets.add(socket)
   const link={kind:i?'rest':'pg',port:socket.remotePort,start:clock()}
   report.bridge.push(link)
   socket.setTimeout(25000,()=>{link.idle=clock();socket.destroy()})
   socket.once('close',()=>{link.end=clock()})
   socket.on('error',()=>socket.destroy())
   socket.on('close',()=>sockets.delete(socket))
   try{
    if(abort||!own[0].started)throw Error()
    const cmd='if command -v socat >/dev/null; then exec socat - TCP:'+ip+':'+port+
     '; elif command -v nc >/dev/null; then exec nc '+ip+' '+port+
     '; else exec 3<>/dev/tcp/'+ip+'/'+port+' || exit 1; cat <&3 & cat >&3; exec 3>&-; wait; fi'
    const exec=await post('/containers/'+own[0].id+'/exec',{Cmd:['bash','-c',cmd],User:'postgres',AttachStdout:true,AttachStdin:true,Tty:false})
    assert(/^[a-f0-9]{64}$/.test(exec.Id))
    const req=http.request({socketPath:pipe,path:'/exec/'+exec.Id+'/start',method:'POST',agent:false,
      headers:{Connection:'Upgrade',Upgrade:'tcp','Content-Type':'application/json'}})
    req.setTimeout(5000,()=>req.destroy())
    req.on('error',()=>socket.destroy())
    req.on('response',r=>{r.resume();socket.destroy()})
    req.on('upgrade',(res,io,head)=>{
      io.setTimeout(0)
      io.on('error',()=>socket.destroy())
      io.on('close',()=>{link.peer=clock();socket.end()})
      socket.on('close',()=>io.destroy())
      if(socket.destroyed)return io.destroy()
      let buf=Buffer.alloc(0)
      function unpack(d){
        buf=Buffer.concat([buf,d])
        while(buf.length>=8){
          const n=buf.readUInt32BE(4)
          if(n>16777216||buf[0]!==1)return socket.destroy()
          if(buf.length<8+n)break
          socket.write(buf.subarray(8,n+8))
          buf=buf.subarray(n+8)
        }
      }
      unpack(head);io.on('data',unpack);socket.pipe(io)
    })
    req.end('{"Detach":false,"Tty":false}')
   }catch{socket.destroy()}
 })
 await new Promise((yes,no)=>{listener.once('error',no);listener.listen({host,port:ports[i],exclusive:true},yes)})
 servers.push(listener)
 assert.equal(listener.address().address,host)
}
async function start(i){
 const name=run+'-'+i,image=images[i][1],key=i?'3000/tcp':'5432/tcp',port=ports[i]
 const Memory=(i?120:640)*1048576
 const env=i?{PGRST_DB_URI:'postgres://authenticator:'+authPass+'@'+own[0].name+':5432/postgres',PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:jwt,PGRST_DB_POOL:'4',PGRST_SERVER_PORT:'3000'}:
 {POSTGRES_PASSWORD:dbPass,POSTGRES_HOST:'/var/run/postgresql',POSTGRES_PORT:'5432',POSTGRES_DB:'postgres',JWT_SECRET:jwt,JWT_EXP:'3600'}
 phase('create-'+i)
 await guard();await free(port)
 assert((await all()).filter(x=>x.State!=='exited').length<2)
 // /containers/create por ID local. Não há rota de download neste executor.
 const result=await post('/containers/create?name='+name,{Image:image,Labels,
  Env:Object.entries(env).map(([k,v])=>k+'='+v),ExposedPorts:{[key]:{}},
  ...i?{}:{Cmd:['postgres','-c','config_file=/etc/postgresql/postgresql.conf','-c','wal_level=logical','-c','shared_buffers=48MB','-c','max_connections=75','-c','log_min_messages=warning']},
  HostConfig:{Memory,MemorySwap:Memory,NetworkMode:run,Privileged:false,RestartPolicy:{Name:'no'},LogConfig:{Type:'none'},
   ...i?{}:{Tmpfs:{'/var/lib/postgresql/data':'rw,size=420m'}}}})
 const c={name,image,key,port,id:result.Id}
 assert(/^[a-f0-9]{64}$/.test(c.id)&&!baseline.includes(c.id))
 own.push(c);report.ids.push(c.id)
 phase('start-'+i)
 await inspect(c);await guard();await free(port)
 assert((await all()).filter(x=>x.State!=='exited'&&x.Id!==c.id).length<2)
 await post('/containers/'+c.id+'/start')
 c.started=true
 await guard();await bind(i)
}
async function connect(user,idle=false){
 phase(stage)
 const x=new Client({host,port:ports[0],user,password:user==='authenticator'?authPass:dbPass,database:'postgres',ssl:false,
  connectionTimeoutMillis:3000,query_timeout:16000,statement_timeout:12000,lock_timeout:5000,idle_in_transaction_session_timeout:18000})
 clients.add(x)
 x.on('error',e=>{
  const issue={user,pid:x.processID,at:clock(),ended:/terminated/i.test(e.message),code:safe(e).code}
  if(idle&&x.link?.idle&&issue.ended){report.idle.ended=issue;return}
  report.connectionIssue=issue;abort=e
 })
 try{
  await x.connect()
  x.link=report.bridge.findLast(b=>b.port===x.connection.stream.localPort&&b.kind==='pg')
  assert(x.link)
  x.link.pid=x.processID
  return x
 }catch(e){await x.end().catch(()=>{});clients.delete(x);throw e}
}
function safe(e){
 const code=/^[A-Z0-9_]{4,25}$/.test(e.code)?e.code:/^engine (HTTP \d+|timeout)$/.test(e.message)?e.message:'fault'
 return {code,site:e.stack?.match(/(?:base|lab|cases|http|sql|foco|corte|cliente|check|suite|server|native|integrada|chrome|relay)\.cjs:\d+:\d+/g)?.slice(0,3),position:e.position,
  object:[e.schema,e.table,e.constraint,e.routine].filter(x=>x&&/^[a-z_0-9]{1,90}$/i.test(x)),
  reason:e.message?.match(/^(?:function|relation|schema|type|column|role|extension|permission denied for (?:table|schema|function)) "?[a-z_0-9.]+(?:\([^)]{0,80}\))?"?(?: does not exist)?/i)?.[0]}
}
async function main(){
 const version=await engine('/version','GET',undefined,15000)
 assert.equal(version.Os,'linux')
 report.engine=version.Version
 report.before=await inventory()
 const rows=await all()
 report.restart=[]
 for(const c of rows){
   const d=await engine('/containers/'+c.Id+'/json')
   report.restart.push([hash(c.Id),d.HostConfig.RestartPolicy.Name])
   assert(c.State==='running'||d.HostConfig.RestartPolicy.Name==='no'||d.HostConfig.RestartPolicy.Name==='unless-stopped')
 }
 baseline=rows.map(x=>x.Id).sort()
 assert(rows.every(x=>x.State==='exited'))
 for(const [name,id] of images){
   const d=await engine('/images/'+name+'/json')
   assert(d.Id===id&&d.Descriptor.digest===id&&d.RepoDigests.some(v=>v.endsWith('@'+id))&&d.Os==='linux'&&d.Architecture==='amd64'&&!Object.keys(d.Config.Volumes||{}).length)
   report.images.push([name,d.Id,d.Descriptor.digest])
 }
 ports.push(await free(),await free())
 assert(ports[0]!==ports[1])
 report.ports=ports
 phase('admission')
 for(let i=0;i<12;i++){
   const t=Date.now()
   await sample([0,5,11].includes(i))
   if(i<11)await sleep(Math.max(0,5000-Date.now()+t))
 }
 assert(report.samples.every(([,a,b,,t])=>a>=1536&&b<85&&t<=5000))
 await guard()
 phase('network')
 network=(await post('/networks/create',{Name:run,Driver:'bridge',Internal:true,Labels})).Id
 assert(/^[a-f0-9]{64}$/.test(network))
 report.network=network
 await checkNetwork()
 observer=setInterval(()=>{
   if(!pending&&!abort)pending=sample().then(guard).catch(e=>{abort=e}).finally(()=>{pending=null})
 },5000)
 await start(0)
 phase('pg-ready')
 for(let i=0;i<22;i++){
   await sleep(i===0?4500:1000);await guard()
   try{
     const x=await connect('postgres')
     await x.query('select 1');await x.end();clients.delete(x);break
   }catch(e){
     if(i===21||!['ECONNREFUSED','ECONNRESET','57P03','08006'].includes(e.code)&&!/^Connection terminated/.test(e.message))throw e
   }
 }
 const ctx={writeReport,alive:()=>!abort,connect,authPass,phase,report,guard,candidate,hash,safe,jwt,ports,start,sleep}
 ctx.db=await prepare(ctx)
 // prepare usa supabase_admin só durante a montagem. Encerrar antes do limite ocioso.
 for(const x of clients)if(x!==ctx.db){await x.end();clients.delete(x)}
 phase('proofs')
 // Um cliente diagnóstico sem atividade é separado das sessões ativas.
 const keys=new Map()
 ctx.readProbe=async label=>{
   if(abort)throw abort
   const start=clock()
   const sessions=await Promise.all([ctx.db,ctx.audit].filter(Boolean).map(async x=>{
    const row=(await x.query("select pg_backend_pid() pid, current_database() db")).rows[0]
    const role=x===ctx.db?'executor':'audit'
    if(!keys.has(role))keys.set(role,row.pid)
    assert(row.db==='postgres'&&row.pid===x.processID&&row.pid===keys.get(role)&&!x.link.end&&!x.link.idle)
    x.link.role=role
    return [role,row.pid,x.link.port]
   }))
   report.pulse.push({label,start,ms:clock()[1]-start[1],sessions})
 }
 let heart
 const pulse=setInterval(()=>{
   if(!abort&&!heart)heart=ctx.readProbe(stage).catch(e=>{abort=e}).finally(()=>{heart=null})
 },4000)
 try{
  phase('idle')
  const idle=await connect('postgres',true)
  idle.link.role='idle'
  const pid=(await idle.query('select pg_backend_pid() pid')).rows[0].pid
  report.idle={pid,start:clock()}
  for(let i=0;i<120&&!report.idle.ended&&!abort;i++)await sleep(250)
  assert(report.idle.ended&&idle.link.idle&&idle.link.idle[1]-report.idle.start[1]>=24900)
  clients.delete(idle)
  await idle.end()
  await ctx.readProbe('post-idle')
  await require('./cases.cjs')(ctx)
 }finally{clearInterval(pulse);await heart}
 clearInterval(observer);await pending
 await sample();await guard()
 report.complete=true
}
async function cleanup(){
 clearInterval(observer);await pending;report.closing=true
 if(abort)report.monitor=safe(abort)
 await Promise.allSettled([...clients].map(x=>x.end()))
 for(const s of sockets)s.destroy()
 for(const listener of servers)await new Promise(y=>listener.close(y))
 for(const c of own.slice().reverse()){
   try{
     await checkNetwork()
     assert((await all()).some(x=>x.Id===c.id&&x.ImageID===c.image))
     const d=await inspect(c)
     report.cleanup.push([d.State.Status,d.State.OOMKilled,d.RestartCount])
     if(d.State.Running)await post('/containers/'+c.id+'/stop?t=10')
     const stopped=await inspect(c)
     assert(!stopped.State.Running)
     await engine('/containers/'+c.id+'?v=1','DELETE',undefined,10000)
   }catch(e){report.cleanup.push(safe(e))}
 }
 if(network){
   await checkNetwork()
   await engine('/networks/'+network,'DELETE')
 }
 report.after=await inventory()
 assert.deepEqual(report.after,report.before)
 await Promise.all(ports.map(free))
 report.clean=true
}
;(async()=>{
 try{await main()}catch(e){report.failure={stage,...safe(e)}}
 finally{
  try{await cleanup()}catch(e){report.residue=safe(e)}
  report.end=utc()
  writeReport(report)
  console.log(JSON.stringify({peak:report.peak,clean:report.clean,tests:report.tests,failure:report.failure,residue:report.residue,monitor:report.monitor,min:Math.min(...report.samples.map(x=>x[1]))}))
  if(!report.clean||!report.complete||report.monitor||report.tests?.some(t=>!t.pass))process.exitCode=1
 }
})()
