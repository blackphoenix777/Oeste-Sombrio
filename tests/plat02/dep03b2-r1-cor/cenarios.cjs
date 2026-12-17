'use strict'
const assert=require('node:assert/strict')
const {hash,engine,send,scenario,root,tag}=require('./transporte.cjs')
const {expected,check,storage,denials,availability}=require('./validar.cjs')
const {pair}=require('./pares.cjs')
const {client}=require('./cliente.cjs')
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
  const next=(n==='S04.gif'||(a.scope.mapa&&n!=='S04'))?gif:otherPng
  const sub=await c.prepare(await c.discover(),next,next===gif?'gif':'png')
  assert.notEqual(sub.resultado.caminho,old.key)
  await c.upload(sub,next)
  assert.deepEqual(await a.readOriginal(),old)
  const z=await c.verify(sub.op,next,old)
  assert.deepEqual(await a.readOriginal(),old)
  const v=await c.discover()
  await c.link(v,sub.op)
  assert.deepEqual(await c.verify(sub.op,next,null,false),z)
  assert.deepEqual(await a.readOriginal(),old)
  await a.requireSwap(v,z,old)
  if(n==='S04.compartilhado')await rejected(c.remove(await c.discover(),old.op,'coletar'),['PT409'])
  return
 }
 if(n==='S05'){
  const old=await a.original({})
  const v=await c.discover()
  const ops=[clock.operation(),clock.operation()]
  const before=await Promise.all(ops.map(o=>a.projection(o.op)))
  const rr=await Promise.allSettled(ops.map((o,i)=>c.prepare(v,gif,'gif',o)))
  assert.equal(rr.filter(r=>r.status==='fulfilled').length,1)
  const i=rr.findIndex(r=>r.status==='fulfilled')
  const rejectedOp=ops[1-i].op
  assert(['PT409','55P03'].includes(rr[1-i].reason.code))
  assert.equal(await a.independentProjection(rejectedOp),before[1-i])
  assert.equal((await c.receipt(rejectedOp)).situacao,'desconhecido')
  assert.equal(await c.observe(rejectedOp),undefined)
  const win=rr[i].value,bytes=gif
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
  if(n==='S14.corrida')return afterLock(a,()=>c.remove(current,x.op,'excluir'),a.loser)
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
   await a.technical('drenar',[x.op,rm.op,drained.utc,drained.hash])
   await c.verify(x.op,png)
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
async function discoveryCase(n,a){
 const old=await a.context()
 if(n==='bloqueio')return afterLock(a,()=>a.mutate(old),a.loser)
 if(n==='adulterado')return rejected(a.mutate({...old,ator:a.thirdId}),denials[n])
 if(n==='atraso'||n==='visita'){
  const active=await a.switchVisit(n)
  assert.throws(()=>accept(old,active),e=>e.code==='CONTEXTO')
  assert.equal(await a.sent(),0);return
 }
 if(['anterior','incompleto','timeout','pgrst202','http404'].includes(n)){
  const evidence=await a.discoverFailure(n)
  assert.equal(evidence.classification,n==='anterior'?'anterior':'desconhecida')
  if(n==='anterior')assert.equal(await a.confirmHistoricalIdentity(evidence),true)
  assert.throws(()=>accept(evidence.response,old),e=>e.code==='CONTEXTO')
  assert.equal(await a.sent(),0);return
 }
 if(n==='recibo'){
  await a.revoke()
  const x=await a.authorReceipt()
  assert.deepEqual(Object.keys(x).sort(),['op','situacao'])
  await rejected(a.mutate(old),['42501'])
  return
 }
 await a.transition(n)
 if(n==='parcial'){
  assert.equal((await a.context()).r1.capacidades.objetos.operacao,'indisponivel')
  return a.editOwnProfile()
 }
 if(availability[n]){
  const fresh=await a.context()
  assert.equal(fresh.r1.capacidades.objetos.catalogo,'instalado')
  assert.equal(fresh.r1.capacidades.objetos.operacao,availability[n])
 }
 if(n==='catalogo')assert.equal((await a.context()).r1.capacidades.objetos.catalogo,'contraditoria')
 if(n==='geracao')assert.notEqual((await a.context()).geracao,old.geracao)
 await rejected(a.mutate(old),denials[n])
}
async function execute(lab){
 assert.equal(process.cwd(),root);assert.equal(lab.E.tag,tag)
 const results=[]
 for(const spec of expected){
  const [name,n,k]=spec
  const barrier={pending:new Set(),reconciled:new Set()}
  const clock=scenario(lab.run,name,180,lab.emit,barrier)
  const o=clock.operation()
  const r=await o.bounded('cenario',180000,async signal=>{
   const a=await lab.fixture(spec,clock,signal)
   try{
    await a.baseline()
    if(storage.includes(n)){
     const trace=await storageCase(n,a,client(lab.E,a,a.scope,clock),clock)
     if(n.startsWith('S08'))await a.transportWitness(trace)
    }
    else if(name.startsWith('D.'))await discoveryCase(n,a)
    else{
     const invoke=pair(a,clock,k,n)
     if(n==='sim')await invoke
     else await rejected(invoke,['42501'])
    }
    for(const id of [...barrier.pending]){
     const proof=await a.resolvePendingWithoutReplay(id)
     assert.equal(proof.op,id)
     assert.equal(proof.inFlight,0);assert.equal(proof.admitted,false)
     assert.equal(proof.effects,0);assert.equal(proof.repeated,false)
     assert.match(proof.fence,/^[a-f0-9]{64}$/)
     barrier.pending.delete(id)
    }
    const evidence=await a.independentResult()
    assert.equal(barrier.pending.size,0)
    return evidence
   }finally{await a.close()}
  })
  results.push(r)
 }
 for(const [i,r] of results.entries())check(r,expected[i],lab.window())
 return results
}
module.exports={execute,storageCase,discoveryCase,accept,afterLock}
