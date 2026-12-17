'use strict'
const assert=require('node:assert/strict')
const {createHmac,randomBytes,randomUUID}=require('node:crypto')
const {deflateSync}=require('node:zlib')
const {uuid,hash,route,send}=require('./transporte.cjs')
const {observer}=require('./observador.cjs')
const bin=s=>{assert.match(s,/^[a-f0-9]{64}$/);return Buffer.from(s,'hex')}
// PNG RGB válido, com desafio aleatório no próprio conteúdo.
function picture(){
 const int=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b}
 function block(k,b){
  const bytes=Buffer.concat([Buffer.from(k),b])
  let crc=-1
  for(const ch of bytes){
   crc^=ch
   for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return Buffer.concat([int(b.length),bytes,int(~crc)])
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  block('IHDR',Buffer.concat([int(8),int(1),Buffer.from([8,2,0,0,0])])),
  block('IDAT',deflateSync(Buffer.concat([Buffer.from([0]),randomBytes(24)]))),block('IEND',Buffer.alloc(0))])
}
const duties={
 novo:['cor_sonda','select * from cor2.novo($1,$2,$3,$4)'],
 publicar:['cor_sonda','select cor2.publicar($1,$2) seq'],
 invalidar:['cor_sonda','select cor2.invalidar($1,$2,$3,$4,$5)'],
 ensaio:['cor21_sql','select cor2.ensaio($1)'],
 conferir:['cor21_testemunha','select cor2.conferir($1,$2,$3,$4,$5,$6)'],
 ausente:['cor21_testemunha','select cor2.ausente($1,$2,$3,$4,$5)'],
 isolar:['cor_manutencao','select cor2.isolar($1,$2)::text limite'],
 classificar:['cor_manutencao','select cor2.classificar($1,$2)'],
 drenado:['cor_manutencao','select cor2.drenado($1,$2,$3,$4)'],
 reconciliar:['cor_manutencao','select * from cor2.reconciliar($1,$2)'],
 encerrar:['cor_manutencao','select cor2.encerrar_resgate($1,$2)'],
 medir:['r1_verificador','select r1.medir($1,$2,$3,$4,$5,$6,$7,$8,$9)'],
 atestar_ausencia:['r1_verificador','select r1.atestar_ausencia($1,$2,$3,$4,$5,$6)']
}
async function duty(lab,k,values,deny=false){
 assert(Object.hasOwn(duties,k))
 const [role,sql]=duties[k]
 const c=await lab.E.db(k==='ensaio'?'authenticator':'supabase_admin')
 try{
  await c.query('begin')
  await c.query("set local statement_timeout='4s'")
  await c.query('set local role '+(deny?'authenticated':role))
  if(k==='ensaio')await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(lab.claims)])
  const z=(await c.query(sql,values)).rows[0]
  await c.query('commit')
  return z
 }catch(e){await c.query('rollback');throw e}finally{await c.end()}
}
// Nenhuma chave de serviço no cliente. O emissor é exclusivo do processo supervisor local.
function issue(lab,x,read){
 assert.equal(x.run,lab.run);assert(uuid.test(x.op)&&uuid.test(x.autor)&&uuid.test(x.leitor))
 assert.equal(x.chave,'cor21/'+lab.run+'/'+x.op+'.png')
 const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
 const text=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:read?'cor21_ler':'cor21_gravar',
  sub:read?x.leitor:x.autor,jti:x.op,run:x.run,iss:'supabase',exp:Math.floor(new Date(x.ate).getTime()/1000)})
 return text+'.'+createHmac('sha256',lab.E.jwt).update(text).digest('base64url')
}
const openDuplicate=(lab,x)=>duty(lab,'novo',[lab.run,x.destino,x.esperado,x.tamanho])
async function physicalCycle(lab,clock,x,body){
 const {op,destino:bucket,chave:key}=x,o=clock.operation(op)
 const inspect=observer(lab,clock)
 const wire=(method,data)=>send(o,{port:56385,path:route(bucket,key).replace('/object/',
   method==='GET'?'/object/authenticated/':'/object/'),method,auth:issue(lab,x,method==='GET'),
   mime:'image/png',body:data},method==='GET')
 const row=()=>lab.one('select * from cor2.ciclos where op=$1 and run=$2',[op,lab.run])
 const state=async target=>{const y=await row();assert.equal(y.etapa,target);return y}
 if(x.etapa==='inicio'){
  assert.equal(hash(body),x.esperado.toString('hex'))
  const bad=await send(o,{port:56385,method:'GET',auth:issue(lab,x,true),
   path:route(bucket,'cor21/'+lab.run+'/'+randomUUID()+'.png').replace('/object/','/object/authenticated/')},true)
  assert([400,401,403,404].includes(bad.status))
  if(lab.forbidden&&bucket==='mesa-maps'){
   const foreign=await send(o,{port:56385,method:'GET',auth:issue(lab,x,true),
    path:route(bucket,lab.forbidden).replace('/object/','/object/authenticated/')},true)
   assert([400,401,403,404].includes(foreign.status))
  }
  await assert.rejects(openDuplicate(lab,x),e=>e.code==='55000')
  assert.equal((await wire('POST',body)).status,200)
  x=await state('enviado')
 }
 if(x.etapa==='enviado'){
  await assert.rejects(duty(lab,'publicar',[lab.run,op]),e=>e.code==='55000')
  const res=await wire('GET')
  assert.equal(res.status,200)
  const z=await inspect.physicalRead({op,bucket,key,id:x.obj,version:x.versao})
  assert.equal(hash(res.data),z.hash);assert.equal(z.size,res.data.length)
  assert.equal(x.esperado.toString('hex'),z.hash);assert.equal(z.version,x.versao)
  await assert.rejects(duty(lab,'conferir',[op,x.obj,x.versao,z.size,bin(z.hash),z.utc],true),e=>e.code==='42501')
  await duty(lab,'conferir',[op,x.obj,x.versao,z.size,bin(z.hash),z.utc])
  x=await state('medido')
 }
 if(x.etapa==='medido'){
  const again=await inspect.physicalRead({op,bucket,key,version:x.versao})
  assert.equal(again.hash,x.esperado.toString('hex'))
  assert.equal((await wire('DELETE')).status,200)
  x=await state('excluido')
 }
 assert.equal(x.etapa,'excluido')
 const missing=await inspect.physicalAbsence({op,bucket,key,action:op})
 assert(missing.authoritative&&missing.entries===0)
 await duty(lab,'ausente',[op,bucket,key,missing.utc,bin(hash([lab.run,op,bucket,key,x.versao,0].join('/')))])
 await state('provado')
}
function producer(lab){
 const busy=new Map()
 const open=async(dest,png)=>duty(lab,'novo',[lab.run,dest,png?bin(hash(png)):null,png?.length??null])
 async function resume(clock,o){
  const x=await duty(lab,'reconciliar',[lab.run,o])
  await physicalCycle(lab,clock,x)
  await duty(lab,'encerrar',[lab.run,o])
 }
 async function cycle(clock,dest){
  const img=['character-portraits','mesa-maps'].includes(dest)?picture():null
  const c=await open(dest,img)
  try{
   if(img)await physicalCycle(lab,clock,c,img)
   else await duty(lab,'ensaio',[c.op])
   const result=await duty(lab,'publicar',[lab.run,c.op])
   assert.equal(result.seq,c.seq)
   const row=await lab.one('select etapa,seq from cor2.ciclos where op=$1',[c.op])
   assert.equal(row.etapa,'publicado');assert.equal(row.seq,c.seq)
   return c.op
  }catch(e){
   const y=await lab.one('select etapa,ate from cor2.ciclos where op=$1',[c.op])
   clock.operation(c.op).mark('sonda.'+y.etapa)
   if(img&&['enviado','medido','excluido'].includes(y.etapa)&&clock.remaining()>23000){
    const delay=new Date(y.ate).getTime()-Date.now()+100
    if(delay<clock.remaining()-22000){
     if(delay>0)await require('node:timers/promises').setTimeout(delay)
     await resume(clock,c.op)
    }
   }
   throw e
  }
 }
 function ensure(clock,dest){
  if(busy.has(dest))return busy.get(dest)
  const job=(async()=>{
   const r=await lab.one("select r1.capacidade($1,$2) d",dest.includes('-')?['objetos',dest]:[dest,null])
   if(r.d.operacao==='comprovada'&&Date.parse(r.d.validade)-Date.now()>10000)return
   return clock.operation().bounded('sonda',20000,()=>cycle(clock,dest))
  })().finally(()=>busy.delete(dest))
  busy.set(dest,job);return job
 }
 async function qualify(clock,targets){
  for(const k of targets)await ensure(clock,k)
 }
 return {qualify,ensure,open,resume}
}
module.exports={duty,producer,picture,bin}
