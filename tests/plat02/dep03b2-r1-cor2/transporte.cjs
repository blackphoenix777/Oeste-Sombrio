'use strict'
// Biblioteca futura. Nenhuma coleta na importação.
const {randomUUID,createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const http=require('node:http'),assert=require('node:assert/strict')
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const now=()=>Number(process.hrtime.bigint()/1000000n)
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const tag='plat02db1-74d9a1',root='F:\\'+tag
function scenario(run,name,seconds,emit,barrier){
 assert(uuid.test(run)&&/^[A-Za-z0-9_.-]{1,64}$/.test(name))
 assert(Number.isInteger(seconds)&&seconds>0&&seconds<=3600)
 const start=now(),end=start+1000*seconds
 let stopped=false
 const remaining=()=>stopped?0:Math.max(0,end-now())
 function operation(op=randomUUID(),attempt=1){
  assert(uuid.test(op)&&Number.isSafeInteger(attempt)&&attempt>0)
  const origin=now()
  const mark=(event,code=null,elapsed=null)=>{
   assert(/^[a-z0-9_.-]{1,52}$/.test(event))
   emit({run,name,attempt,op,event,utc:new Date().toISOString(),ms:now()-origin,
    code:/^(?:[0-9]{1,5}|[A-Z0-9_]{2,32})$/.test(String(code))?String(code):null,elapsed})
  }
  const uncertain=()=>{barrier.pending.add(op);mark('consulta.exigida')}
  async function bounded(label,ms,fn,{read=false,recovery=false}={}){
   if(!remaining()||(!read&&!recovery&&barrier.pending.size))throw Error('SUSPENSO')
   if(recovery)assert(barrier.reconciled.has(op))
   const ctrl=new AbortController()
   const timeout=Math.min(ms,remaining())
   let timer
   mark(label+'.inicio')
   try{
    const value=await Promise.race([
     new Promise((_,reject)=>{timer=setTimeout(()=>{
      if(label==='cenario'||!remaining())stopped=true
      ctrl.abort();reject(Object.assign(Error('SEM_RESPOSTA'),{code:'TIMEOUT'}))
     },timeout)}),
     Promise.resolve().then(()=>fn(ctrl.signal))
    ])
    if(!remaining())throw Error('PRAZO_GLOBAL')
    mark(label+'.fim')
    return value
   }catch(e){
    mark(label+'.falha',e.code)
    if(!read)uncertain()
    if(label==='cenario')stopped=true
    throw e
   }finally{clearTimeout(timer)}
  }
  // Consulta de outra conexão. Nunca libera repetição por falta de recibo.
  async function reconcile(query){
   const r=await bounded('consulta',8000,signal=>query(op,signal),{read:true})
   assert.equal(r.op,op)
   if(['confirmado','removido','expirado','metadados'].includes(r.situacao)&&r.independent===true){
    barrier.reconciled.add(op);barrier.pending.delete(op)
   }
   return r
  }
  return {op,mark,bounded,reconcile,uncertain,remaining}
 }
 return {operation,remaining}
}
// Somente operações fixas, sem shell e sem imprimir stdout, stderr ou argumentos.
// O vencimento não mata o Docker, WSL ou o processo remoto. Não há repetição automática.
function engine(o,kind,id,owned,timeout=8000,probe=null){
 assert(owned.has(id)&&/^[0-9a-f]{64}$/.test(id))
 const args={
  inspect:['inspect',id,'--format','{{.State.Status}} {{.State.OOMKilled}}'],
  files:['exec',id,'node','-e',"console.log(require('fs').readdirSync('/var/lib/storage',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).length)"],
  restartStorage:['restart','--timeout','15',id]
 }
 if(kind==='physical'){
  const {tenant,bucket,key,version,digest}=probe
  const body=require('node:fs').readFileSync(require.resolve('./volume.cjs'),'utf8')
  route(bucket,key)
  assert.equal(hash(body),digest)
  assert(/^[a-z0-9_-]{1,64}$/.test(tenant)&&/^[a-zA-Z0-9_-]{1,128}$/.test(version))
  args.physical=['exec',id,'node','-e',body,'--',tenant,bucket,key,version]
 }
 assert(Object.hasOwn(args,kind))
 if(kind!=='inspect')assert.equal(owned.get(id),tag+'-storage')
 return o.bounded('engine.'+kind.toLowerCase(),timeout,signal=>new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(Error('PRAZO'))
  o.mark('subprocesso.criar')
  const child=spawn('docker.exe',['--context','desktop-linux',...args[kind]],{
   cwd:root,windowsHide:true,shell:false,stdio:['ignore','pipe','ignore']})
  let out='',expired=false
  child.once('spawn',()=>{o.mark('subprocesso.criado');o.mark('engine.interno.indisponivel')})
  child.stdout.setEncoding('utf8')
  child.stdout.on('data',s=>{if(out.length<256)out+=s.slice(0,256)})
  signal.addEventListener('abort',()=>{expired=true;o.uncertain();child.stdout.resume();child.stdout.unref?.();child.unref()},{once:true})
  child.once('error',()=>reject(Error('CLIENTE')))
  child.once('close',code=>{
   o.mark('subprocesso.saida',code)
   if(expired||code!==0)return reject(Error('ENGINE'))
   resolve(out.trim())
  })
 }),{read:kind!=='restartStorage'})
}
// Credencial somente em memória. Não aceitar URL, host, proxy externo ou redirecionamento.
const id='[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
const file='[.](?:png|gif|webp|jpg|jpeg)'
const technical=new RegExp('^cor21/'+id+'/'+id+'[.]png$')
const legacy=new RegExp('^'+id+'/(?:mapa|slot_[1-4])'+file+'$')
const versioned=new RegExp('^'+id+'/mapas/'+id+'/'+id+file+'$')
function route(bucket,key){
 assert(['mesa-maps','character-portraits'].includes(bucket))
 assert(technical.test(key)||(bucket==='mesa-maps'?(versioned.test(key)||legacy.test(key)):
   new RegExp('^'+id+'/[a-z0-9_-]+'+file+'$').test(key)))
 return '/object/'+bucket+'/'+key
}
function active(room,map,fixed=false){
 assert(uuid.test(room)&&uuid.test(map.id)&&[1,2,3,4].includes(map.slot))
 let p=map.storage_path
 if(!p){
  const u=String(map.url||'').split('?')[0]
  p=u.replace(/^http:\/\/127\.0\.0\.1:56385\/(?:storage\/v1\/)?object\/(?:authenticated|public)\/mesa-maps\//,'')
 }
 assert(legacy.test(p)||versioned.test(p))
 if(versioned.test(p)){
  if(fixed)throw Object.assign(Error('LEITOR_INCOMPATIVEL'),{code:'INCOMPATIVEL'})
  assert.equal(p.split('/')[2],map.id)
 }else assert(['slot_'+map.slot,'mapa'].includes(p.split('/')[1].split('.')[0]))
 assert.equal(p.split('/')[0],room)
 return p
}
function wire(o,{port,path,method,auth,body,mime,cut,via=false},signal){
 assert([56383,56385,56999].includes(port)&&((port===56999)===via))
 const rpc=/^\/rpc\/(?:r1_(?:descobrir|preparar|vincular|retirar|retomar|perfil|nota|mesa|modelo)|editar_ficha|comprovante)$/.test(path)
 const m=/^\/object\/(?:authenticated\/)?(character-portraits|mesa-maps)\/(.+)$/.exec(path)
 const storage=m&&route(m[1],m[2])===path.replace('/object/authenticated/','/object/')
 if(storage&&method!=='GET'&&m[1]==='mesa-maps')assert(!legacy.test(m[2]))
 assert((rpc&&port!==56385&&method==='POST')||(storage&&port!==56383&&['GET','POST','DELETE'].includes(method)))
 const data=body||Buffer.alloc(0)
 return new Promise((resolve,reject)=>{
  const req=http.request({agent:false,host:'127.0.0.1',port,path,method,signal,
   headers:{Connection:'close',Authorization:'Bearer '+auth,'Content-Length':data.length,'Content-Type':mime||'application/json'}},r=>{
   o.mark('http.cabecalhos',r.statusCode)
   let size=0;const chunks=[]
   let first=true
   r.on('readable',()=>{let b;while((b=r.read())!==null){if(first){o.mark('http.primeiro_byte');first=false}size+=b.length;if(size>42*1024*1024){r.destroy(Error('TAMANHO'));return}chunks.push(b)}})
   r.once('error',reject)
   r.once('end',()=>{if(first)o.mark('http.sem_corpo');o.mark('http.conclusao',r.statusCode);resolve({status:r.statusCode,data:Buffer.concat(chunks)})})
  })
  req.once('socket',s=>s.once('connect',()=>o.mark('http.conexao')))
  req.once('error',reject)
  if(cut){assert(data.length>24);req.write(data.subarray(0,24),()=>{o.mark('http.parcial',24);req.destroy()})}
  else req.end(data)
 })
}
const send=(o,p,read=false)=>o.bounded('http',30000,async signal=>{
 const r=await wire(o,p,signal)
 if(!read&&(r.status>=500||r.status===408))o.uncertain()
 return r
},{read})
// Uma única rota e um único corpo exatos. O consumidor nunca recebe a resposta do upstream.
async function lost(o,target,before=false){
 const {port,method,path,body,auth}=target
 assert(method==='POST'&&!target.via&&!target.cut&&Buffer.isBuffer(body))
 assert((port===56383&&['/rpc/r1_vincular','/rpc/editar_ficha'].includes(path)&&JSON.parse(body).operacao===o.op)||
        (port===56385&&path===route(target.bucket,target.key)&&target.intent===o.op))
 const ctrl=new AbortController()
 let forwarded=0,accepted=false,completed=false,failed=false
 const server=http.createServer(async(q,r)=>{
  try{
   if(accepted||q.method!=='POST'||q.url!==path||q.headers.authorization!=='Bearer '+auth||
      q.socket.remoteAddress!=='127.0.0.1'||q.headers['content-length']!==String(body.length))throw Error('ORIGEM')
   accepted=true
   const chunks=[];let length=0
   for await(const b of q){length+=b.length;if(length>body.length)throw Error('CORPO');chunks.push(b)}
   assert(Buffer.concat(chunks).equals(body))
   if(!before){
    forwarded++
    const upstream=await wire(o,target,ctrl.signal)
    assert(upstream.status>=200&&upstream.status<300)
    completed=true
   }
  }catch{failed=true}finally{r.destroy()}
 })
 try{
  await o.bounded('proxy',24000,async signal=>{
   signal.addEventListener('abort',()=>ctrl.abort(),{once:true})
   await new Promise((resolve,reject)=>server.once('error',reject).listen(56999,'127.0.0.1',resolve))
   await assert.rejects(wire(o,{...target,port:56999,via:true},signal),e=>e.code==='ECONNRESET')
   assert(accepted&&!failed&&forwarded===(before?0:1)&&completed===!before)
  })
  o.uncertain()
  return {forwarded,completed,delivered:false}
 }finally{
  ctrl.abort();server.closeAllConnections()
  if(server.listening)await new Promise(r=>server.close(r))
 }
}
module.exports={active,versioned,hash,scenario,engine,route,send,lost,uuid,tag,root}
