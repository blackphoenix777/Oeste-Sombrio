'use strict'
const assert=require('node:assert/strict')
const {engine,hash,uuid}=require('./transporte.cjs')
// A leitura não prova drenagem. Não classificar EACCES, layout desconhecido ou timeout como ausência.
function observer(lab,clock){
 async function measure(scope,missing){
  const {bucket,key,op}=scope
  assert(uuid.test(op))
  const version=missing?'-':scope.version
  assert(missing||version&&version!=='-')
  const {storageId,owned,layout,tenant}=lab
  assert.equal(layout,'tenant/bucket/key/version')
  const o=clock.operation(op)
  const mount=await o.bounded('volume.identidade',4000,s=>lab.confirmMount(storageId,s),{read:true})
  assert.equal(mount,lab.plan.mount)
  const result=await engine(o,'physical',storageId,owned,8000,{tenant,bucket,key,version,
   digest:lab.plan.blobs['tests/plat02/dep03b2-r1-cor/volume.cjs']})
  const utc=new Date().toISOString()
  if(missing){
   assert.equal(result,'AUSENTE')
   assert.equal(await o.bounded('volume.releitura',4000,s=>lab.confirmMount(storageId,s),{read:true}),mount)
   return {bucket,key,utc,entries:0,authoritative:true,hash:hash(JSON.stringify([lab.run,op,scope.action,bucket,key,mount,result,utc]))}
  }
  const m=/^([1-9][0-9]*) ([a-f0-9]{64})$/.exec(result)
  assert(m)
  return {key,version,size:Number(m[1]),hash:m[2],utc}
 }
 return {physicalRead:x=>measure(x,false),physicalAbsence:x=>measure(x,true)}
}
module.exports={observer}
