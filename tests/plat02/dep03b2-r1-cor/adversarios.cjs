'use strict'
// Apenas a partir de um conjunto real e previamente conferido. Não persiste cópias.
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {validate}=require('./validar.cjs')
function adversaries(real,plan){
 assert.equal(validate(real,plan),true)
 const find=(x,n)=>x.results.find(v=>v.name===n)
 const invalid=[
  x=>{x.results=[]},x=>x.results.pop(),x=>{x.results[0]={}},
  x=>{x.results[1]=x.results[0]},x=>{x.results[0].run=randomUUID()},
  x=>{x.results[0].phase='fechado'},x=>{x.results[0].op=x.results[1].op},
  x=>{x.results[0].effects++},x=>{x.results[0].before=''},
  x=>{delete find(x,'mapa.S01').observerProof},
  x=>{find(x,'mapa.S04').current.key=find(x,'mapa.S04').old.key},
  x=>{find(x,'mapa.S05').commits=2},x=>{find(x,'mapa.S06').residue.inFlight=1},
  x=>{find(x,'retrato.S08').delivered=true},x=>{find(x,'mapa.S08.envio').uploads++},
  x=>{find(x,'mapa.S08.antes').forwarded=1},x=>{find(x,'retrato.S13').residue.physical=1},
  x=>{find(x,'mapa.S14').refsAfter=0},x=>{find(x,'retrato.S15').pendingAtRestart=0},
  x=>{find(x,'D.servico').operational='comprovada'},x=>{find(x,'D.bloqueio').unlocked=null},
  x=>{x.cleanup.pending=1},x=>{x.inventoryAfter=''},x=>{x.replay=null},
  x=>{delete x.proofs.RET21}
 ]
 for(const change of invalid){
  const x=structuredClone(real)
  change(x)
  assert.throws(()=>validate(x,plan))
 }
 assert.throws(()=>validate(real,{...plan,artifact:()=>Buffer.alloc(0)}))
 return invalid.length+1
}
module.exports={adversaries}
