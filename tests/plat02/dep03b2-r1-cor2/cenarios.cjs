'use strict'
const assert=require('node:assert/strict')
const {hash,engine,send,scenario,root,tag}=require('./transporte.cjs')
const {denials}=require('./validar.cjs')


const rejected=(p,codes)=>assert.rejects(p,e=>codes.includes(e.code))
// Comparação independente depois de soltar a trava, inclusive quando o hash concorrente era nulo.
async function afterLock(a,op,projection){
 const before=await a.projection(projection)
 const lock=await a.hold()
 try{await rejected(op(),['55P03'])}finally{await lock.release()}
 const after=await a.independentProjection(projection)
 assert.equal(before,after)
 assert.equal(await a.effectsOfLoser(),0)
}
async function storageCase(n,a,c,clock){
 const {png,otherPng,gif}=a
 assert(!png.equals(otherPng))
 for(const file of [png,otherPng])assert.equal(file.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 if(n.startsWith('S08'))return c.loss(n,png)
 if(n==='S03')return rejected(c.prepare(await a.visitor(),png,'png',clock.operation(),'visitor'),['42501'])
 if(n.startsWith('S04')){
  const old=await a.original({legacy:n==='S04.legado',shared:n==='S04.compartilhado'})
  assert.equal(old.hash,hash(png))
  const next=n==='S04.gif'?gif:otherPng
  const view=await c.discover(),ticket=clock.operation(),ext=next===gif?'gif':'png'
  const sub=await c.prepare(view,next,ext,ticket)
  const once=await a.snapshot()
  assert.deepEqual(await c.prepare(view,next,ext,clock.operation(ticket.op,2)),sub)
  await rejected(c.prepare(view,png,'png',clock.operation(ticket.op,3)),['PT409'])
  assert.equal(await a.snapshot(),once)
  assert.notEqual(sub.resultado.caminho,old.key)
  assert.notEqual(hash(next),old.hash)
  await c.upload(sub,next)
  assert.deepEqual(await a.readOriginal(),old)
  const z=await c.verify(sub.op,next,old)
  assert.deepEqual(await a.readOriginal(),old)
  const v=await c.discover()
  await c.link(v,sub.op)
  assert.deepEqual(await c.verify(sub.op,next,null,false),z)
  assert.deepEqual(await a.readOriginal(),old)
  await a.requireSwap(v,z,old)
  if(n==='S04.compartilhado'){
   await c.verify(old.op,png)
   await rejected(c.remove(await c.discover(),old.op,'coletar'),['PT409'])
  }
  return
 }
 if(n==='S05'){
  const old=await a.original({})
  const v=await c.discover()
  const ops=[clock.operation(),clock.operation()]
  const before=await Promise.all(ops.map(o=>a.projection(o.op)))
  const rr=await Promise.allSettled(ops.map((o,i)=>c.prepare(v,otherPng,'png',o)))
  assert.equal(rr.filter(r=>r.status==='fulfilled').length,1)
  const i=rr.findIndex(r=>r.status==='fulfilled')
  const rejectedOp=ops[1-i].op
  assert(['PT409','55P03'].includes(rr[1-i].reason.code))
  assert.equal(await a.independentProjection(rejectedOp),before[1-i])
  assert.equal((await c.receipt(rejectedOp)).situacao,'desconhecido')
  assert.equal(await c.observe(rejectedOp),undefined)
  const win=rr[i].value,bytes=otherPng
  await c.upload(win,bytes);await c.verify(win.op,bytes,old)
  const op=clock.operation()
  await c.link(await c.discover(),win.op,op)
  assert.equal((await c.receipt(op.op)).situacao,'confirmado')
  await a.requireUniqueWinner(win.op,rejectedOp)
  return
 }
 if(n==='S02'||n.startsWith('S1')&&n!=='S15'&&!n.startsWith('S10')){
  const x=await a.original({shared:n==='S14.compartilhado',superseded:n==='S13'})
  const current=await c.discover()
  if(n==='S02'){
   const r=await send(clock.operation(),c.physical(x.key,'GET',null,a.reader),true)
   assert.equal(r.status,200);assert.equal(hash(r.data),x.hash)
   if(a.scope.mapa)assert([400,401,403,404].includes((await send(clock.operation(),c.physical(x.key,'GET',null,'third'),true)).status))
   return
  }
  if(n==='S12')return rejected(c.remove(await a.visitor(),x.op,'excluir',clock.operation(),'visitor'),['42501'])
  if(n==='S14.compartilhado'||n==='S14.corrida')await c.verify(x.op,png)
  if(n==='S14.corrida')return afterLock(a,()=>c.remove(current,x.op,'excluir',clock.operation(a.loser)),a.loser)
  if(n.startsWith('S14')){
   await rejected(c.remove(current,x.op,n==='S14'?'coletar':'excluir'),['PT409'])
   assert.deepEqual(await a.readOriginal(),x);return
  }
  await c.verify(x.op,png)
  const rm=await c.remove(await c.discover(),x.op,n==='S13'?'coletar':'excluir')
  if(n==='S11.retomada'){
   await a.waitExpiry(rm.op)
   const drained=await a.drain({op:x.op,action:rm.op,key:x.key,bucket:a.scope.bucket})
   assert.equal(drained.inFlight,0);assert.equal(drained.fenced,true)
   await a.technical('drenado',[x.op,rm.op,drained.utc,drained.hash])
   await c.verify(x.op,png)
   await a.logoutAndRenew()
   const reply=await c.resume(await c.discover(),x.op,rm.op)
   assert.equal(reply.resultado.original,rm.op)
  }
  await c.erase(x,rm)
  if(n==='S13')await a.requireOtherIntact()
  return
 }
 const op=clock.operation(),v=await c.discover()
 const body=['S07','S15','S09'].includes(n)?gif:png
 const r=await c.prepare(v,body,body===gif?'gif':'png',op)
 if(n.startsWith('S06')){
  if(n==='S06')await c.upload(r,png,true)
  await a.waitExpiry(r.op)
  await a.inspectInFlight(r.op)
  assert.equal((await c.receipt(r.op)).situacao,'pendente')
  await a.recovery(r.op)
  await c.seal(r)
  if(n==='S06')await op.reconcile(async id=>{
   const reply=await c.receipt(id)
   assert.equal(reply.situacao,'expirado')
   assert.equal((await c.observe(id)).estado,'removido')
   return {...reply,independent:true}
  })
  if(n==='S06.tardia')await a.lateDenied(r)
  await a.absentAfterDrain(r.op)
  return
 }
 await c.upload(r,body)
 if(n==='S01'){
  await rejected(c.link(await c.discover(),r.op),['PT409'])
  const z=await c.observe(r.op)
  await rejected(a.technical('medir',[r.op,z.id,z.version,z.bytes,hash(otherPng),null,null,null,new Date().toISOString()]),['PT409'])
 }
 if(n==='S07.semMeta'||n==='S07.semBytes'){
  // Divergência apresentada pelo adaptador de falha. Nunca apagar o original.
  await a.injectObservationFault(n,r.op)
  await rejected(c.link(await c.discover(),r.op),denials[n])
  await a.proveUncertain(r.op);return
 }
 if(n==='S15'||n==='S07'){
  await a.disconnectBeforeLink(r.op)
  if(n==='S15'){
   await engine(clock.operation(),'restartStorage',a.storageId,a.owned,25000)
   await a.waitReadyWithProof(clock.remaining())
  }
  assert.equal((await c.receipt(r.op)).situacao,'metadados')
  await a.requirePreviousPointer()
 }
 await c.verify(r.op,body,await a.previousOrNull())
 const pending=await c.discover()
 if(n.startsWith('S10')){
  await a.revoke()
  await rejected(c.link(pending,r.op),['42501'])
  await a.reenter()
  await rejected(c.link(await c.discover(),r.op),['42501'])
  await c.verify(r.op,body,await a.previousOrNull())
  const rm=await c.remove(await c.discover(),r.op,'abandonar')
  await c.erase(r,rm)
  if(n==='S10.tardia')await a.lateDenied(r)
  await a.absentAfterDrain(r.op);return
 }
 const confirm=clock.operation()
 const commit=await c.link(pending,r.op,confirm)
 if(n==='S01'){
  const committed=await a.snapshot()
  assert.deepEqual(await c.link(pending,r.op,clock.operation(confirm.op,2)),commit)
  assert.equal(await a.snapshot(),committed)
  const direct=await send(clock.operation(),c.physical(r.resultado.caminho,'DELETE'))
  assert([400,401,403,409].includes(direct.status))
 }
 if(n==='S09')await rejected(c.link(pending,r.op),['PT409'])
 await c.verify(r.op,body,null,false)
}
function accept(response,visit){
 const fields=['servico','geracao','epoca','visita','sessao','ator','mesa','ficha','papel','autoridade']
 if(!response||fields.some(k=>!Object.hasOwn(response,k)||response[k]!==visit[k])||
   response.fase!=='mediado'||response.r1?.contrato!==2||response.r1.licenca!==true||
   !(Date.parse(response.ate)>Date.now())||!response.assinatura||
   response.r1.capacidades?.[visit.cap]?.operacao!=='comprovada'||
   !(Date.parse(response.r1.capacidades[visit.cap].validade)>Date.now())){
  throw Object.assign(Error('CONTEXTO'),{code:'CONTEXTO'})
 }
 return response
}
module.exports={storageCase,afterLock,accept}
