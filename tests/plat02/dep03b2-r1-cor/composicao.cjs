'use strict'
// Biblioteca de composição. Sem execução automática. O host deve fornecer as fontes qualificadas.
const assert=require('node:assert/strict')
const {hash,uuid,root,tag,scenario}=require('./transporte.cjs')
const {execute}=require('./cenarios.cjs')
const {validate}=require('./validar.cjs')
const {adversaries}=require('./adversarios.cjs')
const units=['12-capacidades.sql','13-identidade.sql','14-intencoes.sql','15-fronteira.sql']
const pinned={
 'comum.txt':'4814bc094cce428ca45da6e845238dd304f021d0a8bc1433b10db0c9b192eabe',
 'regimes.txt':'0efc3ca832c98c0dfc487289d4817644f1ab2e434d5f014cd89318c5a0dabbaa'
}
function read(lab,path,digest=lab.plan.blobs[path]){
 const raw=lab.blob(path)
 assert(Buffer.isBuffer(raw));assert.equal(hash(raw),digest)
 return raw.toString('utf8')
}
function compose(lab,test){
 assert(['dominio','regimes'].includes(test))
 const now=f=>read(lab,'tests/plat02/dep03b2-r1-cor/'+f)
 const old=f=>read(lab,'tests/plat02/dep03b2-r1/'+f,pinned[f])
 return [now('inicio.txt'),old('comum.txt'),test==='dominio'?now('dominio-cor.txt'):old('regimes.txt'),now('fim.txt')].join('\n')
}
async function install(lab,dry,signal){
 const files=units.map(f=>read(lab,'database/plat02-stash/experimentais-dep03b2-r1-cor/'+f))
 const c=await lab.E.db('supabase_admin')
 try{
  await c.query('begin')
  await c.query("set local statement_timeout='8s'")
  for(const body of files){signal.throwIfAborted();await c.query(body)}
  const v=(await c.query("select r1.estado() estado, (select count(*) from pg_proc where pronamespace='db2api'::regnamespace and left(proname,3)='r1_') n")).rows[0]
  assert.equal(v.estado,'instalado');assert.equal(v.n,'9')
  signal.throwIfAborted()
  await c.query(dry?'rollback':'commit')
  return Object.fromEntries(units.map((n,i)=>[n,hash(files[i])]))
 }catch(e){await c.query('rollback');throw e}finally{await c.end()}
}
async function replay(lab){
 assert.equal(process.cwd(),root);assert.equal(lab.E.tag,tag);assert(uuid.test(lab.run))
 assert.equal(lab.plan.run,lab.run)
 assert.equal(lab.authorization,'R1-HOM')
 assert.equal(lab.infra.avast,true);assert.equal(lab.infra.verdict,'APROVADO')
 assert.equal(lab.infra.synthetic,true);assert.equal(lab.infra.isolated,true)
 assert.equal(lab.infra.cloneClean,true);assert(Date.parse(lab.infra.expires)>Date.now())
 const barrier={pending:new Set(),reconciled:new Set()}
 const stage=async(name,seconds,fn)=>{
  const clock=scenario(lab.run,name,seconds,lab.emit,barrier)
  const ticket=clock.operation()
  const result=await ticket.bounded('cenario',seconds*1000,signal=>fn(signal,clock))
  assert.equal(barrier.pending.size,0)
  return result
 }
 let results,closed=false
 try{
  for(const [name,limit] of [['origem',90],['inventario',60],['CLI39',900],
   ['cadastro',45],['contencao_pre40',90],['fundacao',90],['mapa40_45',900],
   ['DB1',900],['DB2',900],['antes19',180],['dry19',60],['instalar19',60],['auditar19',90]]){
   await stage(name,limit,(signal,clock)=>lab.historical(name,clock,signal))
  }
  const dry=await stage('dry20',45,s=>install(lab,true,s))
  const applied=await stage('instalar20',45,s=>install(lab,false,s))
  assert.deepEqual(applied,dry)
  await stage('auditar20',60,(s,c)=>lab.catalogAndRoutes(applied,c,s))
  for(const name of ['dominio','regimes']){
   const source=compose(lab,name)
   await stage(name,600,(s,c)=>lab.runFragment(name,source,c,s))
  }
  results=await execute(lab)
  for(const label of ['regimes_pausa_6B_COM18','sessoes_por_rpc','relacoes','COM22A','check18','plus18','catalogoFinal']){
   await stage(label,600,(s,c)=>lab.regression(label,c,s))
  }
  closed=true
 }finally{
  // Fluxo de contenção independente, inclusive após timeout. Sem nova tentativa de negócio.
  const clock=scenario(lab.run,'fechamento',180,lab.emit,{pending:new Set(),reconciled:new Set()})
  await clock.operation().bounded('cenario',180000,s=>lab.closeAndInspect({closed,clock,signal:s}))
 }
 const ledger=await lab.assemble(results)
 validate(ledger,lab.plan)
 adversaries(ledger,lab.plan)
 return ledger
}
module.exports={replay,compose}
