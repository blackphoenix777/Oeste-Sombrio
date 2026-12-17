'use strict'
const fs=require('node:fs'),ok=require('node:assert/strict'),path=require('node:path')
const {execFile}=require('node:child_process'),exec=require('node:util').promisify(execFile)
const {hash,root,uuid}=require('./transporte.cjs')
const run=process.env.COR21_RUN,contract=process.env.COR21_HASH
ok(process.env.COR21_MODE==='HOM-LOCAL'&&process.argv[2]==='HOM-LOCAL'&&process.cwd()===root)
ok(uuid.test(run)&&/^[a-f0-9]{64}$/.test(contract))
const E=require('./env.cjs'),{rig}=require('./laboratorio.cjs')
const {catalog}=require('./catalogo.cjs'),{legacy,fixture}=require('./fixtures.cjs')
const {storage,rpc}=require('./validar.cjs'),{storageCase}=require('./cenarios.cjs')
const {discovery,pairs,licenses}=require('./qualificacao.cjs')
const {observer}=require('./observador.cjs')
const stamp=v=>hash(JSON.stringify(v))
async function install(L,first,dry){
 const c=await E.db('supabase_admin'),units=[]
 try{
  const list=JSON.parse(fs.readFileSync('unidades21.json')).filter(x=>x.pos>=first&&x.pos<first+4)
  ok.deepEqual(list.map(x=>x.pos),[first,first+1,first+2,first+3])
  await c.query('begin')
  for(const x of list){
   ok.match(x.name,/^1[2-9]-[a-z0-9-]+\.sql$/)
   const src=fs.readFileSync(path.join('tmp',x.name))
   ok.equal(hash(src),x.sha);ok.equal(src.length,x.size)
   await c.query(src.toString('utf8'));units.push(x)
  }
  if(first===16)ok.equal((await c.query('update cor2.lab set run=$1 returning run',[run])).rows[0].run,run)
  await c.query("notify pgrst,'reload schema'")
  await c.query(dry?'rollback':'commit')
  L.put('instalacao.'+first+'.'+dry,units)
 }catch(e){await c.query('rollback').catch(()=>{});throw e}finally{await c.end()}
}
async function open(L){
 await L.phase('conciliar');await L.phase('mediado')
 for(const k of ['gm','p','b','out'])await L.auth(k)
}
async function close(L){
 if((await L.one('select (db1.ler()).fase fase')).fase!=='fechado')await L.phase('fechado')
 await L.closeSessions(L.sessions.splice(0))
 const row=await L.one(`select (db1.ler()).fase fase,(select count(*)::int from db1.passagem) passagens,
 (select count(*)::int from db2.execucao) execucoes`)
 ok.deepEqual(row,{fase:'fechado',passagens:0,execucoes:0})
 return row
}
async function exercise(L,k,n){
 const name=k+'.'+n
 await L.stage(name,async(clock,barrier)=>{
  const {a,c,snap,rows}=await fixture(L,clock,k,n)
  const before=await snap()
  const context=await c.discover(),actor=a.actor('owner')
  const trace=await storageCase(n,a,c,clock)
  if(n==='S08.antes'){
   ok.deepEqual(trace,{forwarded:0,completed:false,delivered:false,lookup:'desconhecido'})
   ok.equal(barrier.pending.size,1)
   const [lost]=barrier.pending
   const z=await L.one(`select (select count(*)::int from db2.recibos where op=$1) r,
    (select count(*)::int from db2.auditoria where op=$1) e,
    (select count(*)::int from db2.execucao where op=$1) x`,[lost])
   ok.deepEqual(z,{r:0,e:0,x:0})
   // Somente a testemunha do NÃO encaminhamento permite resolver este caso sem reenvio.
   ok.equal((await c.receipt(lost)).situacao,'desconhecido');barrier.pending.delete(lost)
  }
  ok.equal(barrier.pending.size,0)
  const proof=await a.after(trace),observed=await rows()
  const after=await snap()
  await a.finish()
  const terminal=await rows()
  ok(terminal.every(x=>x.estado==='removido'&&x.encerrado))
  ok.equal(terminal.length,observed.length)
  const ids=observed.map(x=>x.op)
  const journal=await L.rows(`select op,comando,encode(sha256(convert_to(termos::text,'UTF8')),'hex') termos
   from db2.recibos where sala=$1 order by op`,[a.scope.mesa])
  ok(ids.every(o=>journal.some(j=>j.op===o&&j.comando==='r1_preparar')))
  const row={name,run,contract,epoch:context.epoca,generation:context.geracao,phase:context.fase,
   resource:a.scope.mapa||a.scope.ficha,actor,ids,before,after,trace,proof,journal,
   observations:observed.map(x=>[x.op,x.estado,x.objeto,x.versao,x.digest]),closed:stamp(terminal)}
  fs.appendFileSync('casos21.ndjson',JSON.stringify(row)+'\n')
 })
}
async function verifyLegacy(L,clock){
 const protectedRows=[]
 for(const {s,old} of Object.values(L.legacy)){
  const q=await L.one(`select o.id,o.version,o.bucket_id,o.name from storage.objects o join r1.historico h
   on (h.bucket,h.caminho,h.objeto,h.versao)=(o.bucket_id,o.name,o.id,o.version)
   where o.id=$1 and o.version=$2`,[old.id,old.version])
  ok.equal(q.name,old.key);ok.equal(q.bucket_id,s.bucket)
  const m=await observer(L,clock).physicalRead({op:old.op,bucket:q.bucket_id,key:old.key,version:q.version})
  ok.equal(m.hash,old.hash);ok.equal(m.size,old.size)
  protectedRows.push({...q,hash:m.hash})
 }
 ok.equal(protectedRows.length,2);ok.equal(await L.files(clock),2)
 return protectedRows
}
async function main(){
 const L=await rig(E);L.run=run;L.legacy={}
 let installed=false
 try{
  await L.stage('historico19',async clock=>{
   await open(L)
   for(const k of ['mapa','retrato'])L.legacy[k]=await legacy(L,clock,k)
   await close(L)
  })
  for(const first of [12,16]){
   await install(L,first,true);await install(L,first,false)
   if(first===16)installed=true
   await catalog(L,first===12?'antes':'instalado')
  }
  for(const n of ['dominio-21','regimes-21','regressoes']){
   await L.stage(n,clock=>require('./'+n+'.cjs')(L,clock),600)
   await close(L)
  }
  fs.copyFileSync('extra18.json','extra18-base.json',fs.constants.COPYFILE_EXCL)
  await exec(process.execPath,['extra18.cjs'],{timeout:300000,windowsHide:true})
  ok(fs.statSync('extra18.json').size>2)
  await close(L)
  await L.stage('partida',async clock=>{await open(L);await L.bind(clock);await discovery(L,clock);await pairs(L,clock)})
  for(const k of rpc.slice(1))for(const m of ['licencaExpirada','licencaRevogada']){
   const name='RPC.'+k+'.'+m
   await L.stage(name,c=>licenses(L,c,name,k,m))
  }
  for(const k of ['mapa','retrato'])for(const n of storage)await exercise(L,k,n)
  const retained=await L.stage('legado',clock=>verifyLegacy(L,clock))
  const final=await close(L)
  await L.one('update cor2.lab set fechado=true where run=$1 returning run',[run])
  const summary=await L.one(`select (select count(*)::int from cor2.ciclos where publicado is null or resgate) ciclos,
   (select count(*)::int from cor2.pendencias where bloqueada) incertos,
   (select count(*)::int from db2.arquivos where feito is null) abertos,
   (select count(*)::int from r1.versoes where estado<>'removido') versoes`)
  ok.deepEqual(summary,{ciclos:0,incertos:0,abertos:0,versoes:0})
  const catalogHash=await catalog(L,'final')
  fs.writeFileSync('final21.json',JSON.stringify({run,contract,final,summary,retained,catalogHash,
   sources:hash(fs.readFileSync('fontes21.ndjson')),cases:hash(fs.readFileSync('casos21.ndjson')),events:hash(fs.readFileSync('tempos21.ndjson'))}),{flag:'wx'})
 }catch(e){
  try{
   await close(L)
   if(installed){
    await L.one('update cor2.lab set fechado=true where run=$1 returning run',[run])
    const uncertain=await L.rows(`select op,estado from r1.versoes where estado<>'removido'
     union all select op,etapa from cor2.ciclos where publicado is null`)
    fs.writeFileSync('incerto21.json',JSON.stringify({run,uncertain}),{flag:'wx'})
   }
  }finally{process.exitCode=1}
  throw e
 }
}
main().catch(e=>{process.exitCode=1;console.error('COR21',/^[A-Z0-9_]{2,20}$/.test(e.code)?e.code:'INCONCLUSIVO')})
