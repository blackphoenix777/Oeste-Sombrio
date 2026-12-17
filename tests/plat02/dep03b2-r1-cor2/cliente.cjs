'use strict'
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {send,lost,route,hash,uuid,tag,root}=require('./transporte.cjs')
const {rpc}=require('./validar.cjs')
// Os dois provedores físicos são independentes da conexão de inspeção e do cliente.
function client(E,adapter,scope,clock){
 assert.equal(process.cwd(),root);assert.equal(E.tag,tag)
 const {mesa,ficha,mapa,bucket}=scope
 assert(uuid.test(mesa)&&((uuid.test(ficha)&&mapa===null&&bucket==='character-portraits')||
  (uuid.test(mapa)&&ficha===null&&bucket==='mesa-maps')))
 const operation=clock.operation
 const target=(who,n,args)=>{
  assert(rpc.includes(n)||n==='comprovante')
  return {port:56383,method:'POST',path:'/rpc/'+(n==='comprovante'?n:'r1_'+n),
   auth:adapter.token(who),body:Buffer.from(JSON.stringify(args))}
 }
 async function decode(promise){
  const {status,data}=await promise
  const r=JSON.parse(data)
  if(status!==200)throw Object.assign(Error('RPC'),{code:r.code||String(status)})
  return r
 }
 const read=(actor,n,args,o)=>decode(send(o,target(actor,n,args),true))
 const discover=(actor='owner',visit=randomUUID())=>read(actor,'descobrir',{mesa,ficha,visita:visit,protocolo:2},operation())
 const receipt=(op,actor='owner')=>read(actor,'comprovante',{mesa,operacao:op},operation(op))
 const physical=(key,method,bytes,who='owner')=>({key,bucket,auth:adapter.token(who),
  path:route(bucket,key).replace('/object/',method==='GET'?'/object/authenticated/':'/object/'),
  port:56385,method,body:bytes,mime:key.endsWith('.gif')?'image/gif':'image/png'})
 // Não manter transação aberta durante o download. Somente resultados mínimos em memória.
 async function observe(op){
  const c=await adapter.independent()
  try{
   const r=await c.query(`select v.estado,v.op,v.bucket,v.caminho,v.objeto,v.versao,v.digest,v.tamanho::text,
    o.id,o.version,o.metadata->>'size' bytes,o.owner_id=v.ator::text as dono,
    (select count(*)::int from db2.recibos t where t.op=v.op) recibos,
    (select count(*)::int from r1.versoes y where y.bucket=v.bucket and y.caminho=v.caminho and y.estado<>'removido') vivas,
    (select count(*)::int from db2.arquivos t where t.bucket=v.bucket and t.caminho=v.caminho and t.feito is null) abertas,
    r1.referido(v.bucket,v.caminho) referencia
    from r1.versoes v left join storage.objects o on o.bucket_id=v.bucket and o.name=v.caminho
    where v.op=$1 and v.mesa=$2 and v.ficha is not distinct from $3::uuid
    and v.mapa is not distinct from $4::uuid and v.ator=$5`,[op,mesa,ficha,mapa,adapter.actor('owner')])
   assert(r.rowCount<=1)
   const z=r.rows[0]
   adapter.write('banco',op,z?{state:z.estado,version:z.version,id:z.id,key:hash(z.caminho),
    bytes:z.bytes,receipts:z.recibos,versions:z.vivas,reference:z.referencia}:{missing:true})
   return z
  }finally{await c.end()}
 }
 async function verify(op,bytes,prior=null,attest=true){
  const a=await observe(op)
  assert(a&&a.id&&a.version&&a.dono&&a.recibos===1&&a.vivas===1&&(a.abertas===0||(a.estado==='retirada'&&a.abertas===1)))
  assert.equal(a.bucket,bucket)
  const get=await send(operation(op),physical(a.caminho,'GET'),true)
  assert.equal(get.status,200);assert.equal(hash(get.data),hash(bytes))
  adapter.write('api',op,{key:hash(a.caminho),size:get.data.length,hash:hash(get.data)})
  const stat=await adapter.physicalRead({bucket,key:a.caminho,id:a.id,version:a.version,op})
  assert.equal(stat.hash,hash(bytes));assert.equal(stat.size,bytes.length)
  assert.equal(stat.key,a.caminho);assert.equal(stat.version,a.version)
  assert.equal(a.bytes,String(bytes.length));assert.equal(a.digest,stat.hash)
  assert.deepEqual(await observe(op),a)
  if(prior){
   const previous=await adapter.physicalRead({bucket,key:prior.key,id:prior.id,version:prior.version,op})
   assert.equal(previous.hash,prior.hash);assert.equal(previous.version,prior.version)
   assert.equal(previous.key,prior.key);assert.equal(previous.size,prior.size)
  }
  if(attest)await adapter.technical('medir',[op,a.id,a.version,a.bytes,stat.hash,prior?.id??null,
   prior?.version??null,prior?.hash??null,stat.utc])
  return {key:a.caminho,hash:stat.hash,id:a.id,version:a.version,size:bytes.length}
 }
 const prepare=(ctx,bytes,ext='png',o=operation(),who='owner')=>decode(send(o,target(who,'preparar',
  {ctx,operacao:o.op,mapa,extensao:ext,digest:hash(bytes),tamanho:bytes.length})))
 const link=(ctx,intencao,o=operation(),who='owner')=>decode(send(o,target(who,'vincular',{ctx,intencao,operacao:o.op})))
 const remove=(ctx,intencao,modo,o=operation(),who='owner')=>decode(send(o,target(who,'retirar',
  {ctx,intencao,modo,confirmar:true,operacao:o.op})))
 const resume=(ctx,intencao,retirada,o=operation())=>decode(send(o,target('owner','retomar',{ctx,intencao,retirada,operacao:o.op})))
 async function upload(intent,bytes,cut=false){
  const o=operation(intent.op)
  const p={...physical(intent.resultado.caminho,'POST',bytes),cut}
  if(cut)return assert.rejects(send(o,p),e=>e.code==='ECONNRESET')
  assert.equal((await send(o,p)).status,200)
 }
 async function seal(intent,removal=intent){
  const a=await observe(intent.op)
  assert(a&&!a.id&&!a.referencia)
  const scope={op:intent.op,action:removal.op,bucket,key:a.caminho}
  const drain=await adapter.drain(scope)
  assert.equal(drain.inFlight,0);assert.equal(drain.fenced,true)
  await adapter.technical('drenado',[scope.op,scope.action,drain.utc,drain.hash])
  const independent=await adapter.physicalAbsence(scope)
  assert.equal(independent.entries,0);assert.equal(independent.authoritative,true)
  assert.equal(independent.key,scope.key);assert.equal(independent.bucket,bucket)
  assert.equal((await observe(scope.op)).id,null)
  await adapter.technical('atestar_ausencia',[scope.op,scope.action,bucket,scope.key,independent.utc,independent.hash])
  const end=await observe(scope.op)
  assert.equal((await receipt(removal.op)).situacao,intent===removal?'expirado':'removido')
  assert.equal(end.estado,'removido');assert.equal(end.abertas,0);assert.equal(end.id,null)
 }
 async function erase(intent,removal){
  const p=physical(removal.resultado.caminho,'DELETE')
  assert.equal((await send(operation(removal.op),p)).status,200)
  await seal(intent,removal)
 }
 // S08. A testemunha vê só a conclusão do transporte. O consumidor consulta o recibo.
 async function loss(n,bytes){
  const reserve=operation(),ctx=await discover()
  const intent=await prepare(ctx,bytes,'png',reserve)
  const env=n==='S08.envio',before=n==='S08.antes',received=n==='S08.recebida'
  const confirm=operation()
  if(!env){await upload(intent,bytes);await verify(intent.op,bytes)}
  const visit=await discover()
  const action=env?reserve:confirm
  const request=env?{...physical(intent.resultado.caminho,'POST',bytes),intent:intent.op}:
   target('owner','vincular',{ctx:visit,intencao:intent.op,operacao:confirm.op})
  const witness=received?await decode(send(confirm,request)).then(()=>({completed:true,delivered:true,forwarded:1})):
   await lost(action,request,before)
  const r=await action.reconcile(async op=>{
   const reply=await receipt(op)
   const a=await observe(intent.op)
   assert.equal(a.vivas,1);assert.equal(a.recibos,1)
   if(before){assert.equal(a.estado,'verificado');assert.equal(reply.situacao,'desconhecido')}
   else if(env){assert.equal(reply.situacao,'metadados');assert(a.id&&a.version)}
   else{assert.equal(reply.situacao,'confirmado');assert.equal(a.estado,'ativo');assert(a.referencia)}
   return {...reply,independent:true}
  })
  adapter.write('proxy',action.op,{...witness,lookup:r.situacao,original:intent.op})
  if(before)return {...witness,lookup:r.situacao} // nenhum reenvio. A barreira continua ativa.
  const original=await observe(intent.op)
  if(env){
   await verify(intent.op,bytes)
   await link(await discover(),intent.op,confirm)
  }else{
   const replay=await link(visit,intent.op,operation(confirm.op,2))
   assert.equal(replay.op,confirm.op)
   assert.deepEqual(await observe(intent.op),original)
  }
  // Mesma operação, intenção diferente porém existente no MESMO escopo.
  const other=env?null:await adapter.secondIntent(scope)
  const check=await adapter.snapshot()
  const duplicate=env?prepare(ctx,adapter.otherPng,'png',operation(reserve.op,3)):
   link(await discover(),other,operation(confirm.op,3))
  await assert.rejects(duplicate,e=>e.code==='PT409')
  assert.equal(await adapter.snapshot(),check)
  const after=await verify(intent.op,bytes,null,false)
  assert.equal(after.id,original.id);assert.equal(after.version,original.version)
  return {...witness,lookup:r.situacao}
 }
 return {observe,verify,receipt,prepare,link,remove,resume,upload,erase,seal,loss,discover,physical}
}
module.exports={client}
