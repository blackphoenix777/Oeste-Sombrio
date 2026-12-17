'use strict'
const ok=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {randomUUID:U}=require('node:crypto')
const {execFile}=require('node:child_process'),exec=require('node:util').promisify(execFile)
const {scenario,hash,root,tag,uuid,engine,active,route,send}=require('./transporte.cjs')
const {duty,producer,picture,bin}=require('./sonda.cjs')
const {observer}=require('./observador.cjs')
const {client}=require('./cliente.cjs')
const {setTimeout:sleep}=require('node:timers/promises')
const types=['perfil','modelo','mesa','nota']
const stamp=x=>hash(JSON.stringify(x))
const payload=x=>JSON.parse(Buffer.from(x.split('.')[1],'base64url'))
async function rig(E){
 ok.equal(process.env.COR21_MODE,'HOM-LOCAL');ok.equal(process.cwd(),root);ok.equal(E.tag,tag)
 const L={E,tenant:'stub',layout:'tenant/bucket/key/version',owned:new Map(),plan:{blobs:{}},sessions:[],accounts:{}}
 const labels=['db','auth','rest','rt','storage','peer']
 const prior=JSON.parse(fs.readFileSync('prior.json'))
 const ids=JSON.parse(fs.readFileSync('owned21.json'))
 const docker=async(...args)=>(await exec('docker.exe',['--context','desktop-linux',...args],{
  windowsHide:true,timeout:7000,maxBuffer:65536})).stdout.trim()
 ok.equal(await docker('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}'),'npipe:////./pipe/dockerDesktopLinuxEngine')
 ok.equal(await docker('network','inspect',tag,'--format','{{.Internal}} {{index .Labels "suite"}}'),'true '+tag)
 async function checked(k){
  ok(labels.includes(k))
  const id=ids[tag+'-'+k]
  ok(/^[0-9a-f]{64}$/.test(id)&&!prior.containers.includes(id))
  const data=await docker('inspect',id,'--format','{{.Name}} {{index .Config.Labels "suite"}} {{.State.Running}} {{.Config.Image}} {{len .Mounts}} {{.State.StartedAt}} {{.Image}} {{.HostConfig.ReadonlyRootfs}} {{len .HostConfig.Tmpfs}}')
  const [name,label,running,image,mounts,start,digest,ro,tmpfs]=data.split(' ')
  ok.deepEqual([name,label,running],['/'+tag+'-'+k,tag,'true'])
  const networks=JSON.parse(await docker('inspect',id,'--format','{{json .NetworkSettings.Networks}}'))
  ok.deepEqual(Object.keys(networks).sort(),k==='peer'?[tag,tag+'-front']:[tag])
  if(k==='storage')ok.deepEqual([image,mounts,ro,tmpfs],['supabase/storage-api:v1.98.7','0','false','0'])
  L.owned.set(id,tag+'-'+k)
  return {id,start,mount:stamp([id,image,digest,mounts,tmpfs])}
 }
 L.verifyOwned=async keys=>{for(const k of keys)await checked(k)}
 await L.verifyOwned(labels)
 const storage=await checked('storage')
 L.storageId=storage.id;L.plan.mount=storage.mount
 L.confirmMount=async id=>{ok.equal(id,L.storageId);return (await checked('storage')).mount}
 L.plan.blobs['tests/plat02/dep03b2-r1-cor/volume.cjs']=hash(fs.readFileSync('volume.cjs'))
 L.start=async()=> (await checked('storage')).start
 L.emit=row=>fs.appendFileSync('tempos21.ndjson',JSON.stringify(row)+'\n')
 L.rows=async(s,p=[])=>{
  const c=await E.db('supabase_admin')
  try{return (await c.query(s,p)).rows}finally{await c.end()}
 }
 L.one=async(...a)=>{const r=await L.rows(...a);ok.equal(r.length,1);return r[0]}
 L.stage=async(name,fn,seconds=180)=>{
  L.name=name
  const barrier={pending:new Set(),reconciled:new Set()}
  const clock=scenario(L.run,name,seconds,L.emit,barrier)
  return clock.operation().bounded('cenario',seconds*1000,async signal=>{
   const y=await fn(clock,barrier,signal)
   ok.equal(barrier.pending.size,0);return y
  })
 }
 L.phase=async target=>L.one("select db1.transitar((db1.ler()).ep,$1,'DB2')::text ep",[target])
 L.auth=async(k,enabled=true)=>{
  const actors=JSON.parse(fs.readFileSync('.actors'))
  ok(/^lab[0-9a-f-]+@example[.]org$/.test(actors[k].email))
  const r=await fetch('http://127.0.0.1:56382/token?grant_type=password',{method:'POST',redirect:'error',
   body:JSON.stringify(actors[k]),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000)})
  ok.equal(r.status,200)
  const a=await r.json()
  if(enabled)await L.one('select db1.habilitar($1)',[payload(a.access_token).session_id])
  L.accounts[k]=a;L.sessions.push(a)
  return a
 }
 L.closeSessions=async list=>{
  for(const a of list){
   const r=await fetch('http://127.0.0.1:56382/logout?scope=local',{method:'POST',redirect:'error',
    headers:{Authorization:'Bearer '+a.access_token},signal:AbortSignal.timeout(6000)})
   if(!r.ok)ok.equal((await L.rows('select 1 from auth.sessions where id=$1',[payload(a.access_token).session_id])).length,0)
  }
 }
 L.call=async(k,n,args)=>{
  ok(['fotografia','criar_mesa','criar_ficha','editar_ficha','cmd_entrar_na_mesa_por_codigo','objeto','cmd_gerenciar_mapas',
   'r1_descobrir','r1_perfil','r1_mesa','r1_nota','r1_modelo','r1_preparar','r1_retomar','r1_retirar','r1_vincular','comprovante'].includes(n))
  const r=await fetch('http://127.0.0.1:56383/rpc/'+n,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   body:JSON.stringify(args),headers:{Connection:'close',Authorization:'Bearer '+L.accounts[k].access_token,'Content-Type':'application/json'}})
  const z=await r.json()
  if(!r.ok)throw Object.assign(Error('RPC'),{code:z.code||String(r.status)})
  return z
 }
 L.photo=(k,mesa=null,ficha=null,r1=false)=>L.call(k,r1?'r1_descobrir':'fotografia',{mesa,ficha,visita:U(),protocolo:2})
 L.act=async(k,n,d,m=null,f=null)=>L.call(k,n,{ctx:await L.photo(k,m,f),operacao:U(),...d})
 L.room=async(k='gm',join=true)=>{
  const mesa=U()
  await L.act(k,'criar_mesa',{id:mesa,nome:'Teste COR',descricao:null})
  const row=await L.one('select codigo_convite,mapa_ativo_jogadores_id mapa from public.mesas where id=$1',[mesa])
  if(join)for(const a of ['p','b'])await L.act(a,'cmd_entrar_na_mesa_por_codigo',{p_codigo:row.codigo_convite})
  return {mesa,mapa:row.mapa,bucket:'mesa-maps',ficha:null}
 }
 L.bind=async clock=>{
  const response=await fetch('http://127.0.0.1:56382/signup',{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
   body:JSON.stringify({email:'lab'+U()+'@example.org',password:'Qa4!'+U()})})
  ok.equal(response.status,200)
  const a=await response.json()
  L.accounts.canary=a;L.sessions.push(a)
  await L.one('select db1.habilitar($1)',[payload(a.access_token).session_id])
  const room=await L.room('canary',false),id=U()
  await L.act('canary','criar_ficha',{id,nome:'Canário',tipo:'npc'})
  L.claims=payload(a.access_token)
  await L.one('update cor2.lab set titular=$1,sid=$2,modelo=$3,mesa=$4 where run=$5 returning run',
   [a.user.id,L.claims.session_id,id,room.mesa,L.run])
  await L.sonda.qualify(clock,types)
 }
 L.qualifySql=async(ep,clock)=>{ok.equal(String(ep),(await L.one('select (db1.ler()).ep::text ep')).ep);await L.bind(clock)}
 L.put=(label,value)=>L.emit({run:L.run,label,digest:stamp(value),utc:new Date().toISOString()})
 L.sonda=producer(L)
 L.files=async(clock)=>Number(await engine(clock.operation(),'files',storage.id,L.owned))
 L.ready=async(clock,start)=>{
  const deadline=Date.now()+Math.min(25000,clock.remaining())
  while(Date.now()<deadline){
   const r=await fetch('http://127.0.0.1:56385/status',{redirect:'error',signal:AbortSignal.timeout(1800)}).catch(()=>null)
   if(r?.ok){
    const now=await checked('storage')
    ok.notEqual(now.start,start);ok.equal(now.mount,storage.mount)
    return now.start
   }
   await sleep(500)
  }
  throw Error('STORAGE_INDISPONIVEL')
 }
 L.outage=async(clock,observe)=>{
  // Intervalo exclusivo de falha, fora de qualquer comando ou sonda pendente.
  const s=await checked('storage')
  ok.equal(s.id,storage.id)
  ok.equal((await L.one(`select exists(select from db2.arquivos where feito is null)
   or exists(select from cor2.ciclos where publicado is null) busy`)).busy,false)
  const mark=clock.operation().mark
  mark('falha.storage.inicio')
  await docker('stop','--timeout','-1',s.id)
  const halted=async()=>ok.equal(await docker('inspect',s.id,'--format',
   '{{.Id}} {{index .Config.Labels "suite"}} {{.State.Status}} {{.State.OOMKilled}}'),s.id+' '+tag+' exited false')
  try{
   await halted()
   const r=await fetch('http://127.0.0.1:56385/status',{redirect:'error',signal:AbortSignal.timeout(2000)}).catch(()=>null)
   ok(!r)
   await observe(stamp([s.id,s.start,L.run,'exited',new Date().toISOString()]))
  }finally{
   await halted()
   await docker('start',s.id)
   await L.ready(clock,s.start)
   mark('falha.storage.fim')
  }
 }
 L.drain=async(clock,{op,action,bucket,key})=>{
  const {limite}=await duty(L,'isolar',[op,action])
  const start=await L.start()
  // Limita o ingresso pelo bilhete e prova troca de processo com camada persistente.
  // Nenhum outro emissor é admitido durante este intervalo.
  await engine(clock.operation(),'restartStorage',storage.id,L.owned,25000)
  const end=await L.ready(clock,start)
  const z=await L.one(`select f.limite::text limite, f.feito, f.limite<clock_timestamp() venceu,
    clock_timestamp()::text utc,not exists(select from pg_stat_activity where usename='supabase_storage_admin'
    and xact_start is not null and xact_start<=$2::timestamptz) livre
    from db2.arquivos f where op=$1 and bucket=$3 and caminho=$4`,[action,end,bucket,key])
  ok(z.livre&&(z.feito||z.venceu));ok.equal(z.limite,limite)
  return {inFlight:0,fenced:true,utc:z.utc,hash:stamp([L.run,op,action,bucket,key,start,end,limite,z.utc])}
 }
 return L
}
module.exports={rig,types}
