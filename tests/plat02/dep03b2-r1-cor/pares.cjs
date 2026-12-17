'use strict'
const assert=require('node:assert/strict')
const {send,uuid,hash,root,tag}=require('./transporte.cjs')
const {rpc}=require('./validar.cjs')
const {randomUUID}=require('node:crypto')
const technicalCalls=Object.freeze({
 medir:['r1_verificador','select r1.medir($1,$2,$3,$4,$5,$6,$7,$8,$9)',9],
 drenar:['cor_manutencao','select r1.drenar($1,$2,$3,$4)',4],
 atestar_ausencia:['r1_verificador','select r1.atestar_ausencia($1,$2,$3,$4,$5,$6)',6],
 publicar_sinal:['cor_sonda','select r1.publicar_sinal($1,$2,$3,$4,$5,$6,$7,$8)',8]
})
async function technical(E,name,args,allowed=true){
 assert.equal(process.cwd(),root);assert.equal(E.tag,tag)
 assert(Object.hasOwn(technicalCalls,name))
 const [role,sql,n]=technicalCalls[name]
 assert.equal(args.length,n);assert(uuid.test(args[0]))
 const values=args.slice()
 if(name!=='medir'){
  assert.match(values[n-1],/^[0-9a-f]{64}$/)
  values[n-1]=Buffer.from(values[n-1],'hex')
 }
 const c=await E.db('supabase_admin')
 try{
  await c.query('begin')
  await c.query("set local statement_timeout='4s'")
  await c.query('set local role '+(allowed?role:'authenticated'))
  await c.query(sql,values)
  await c.query('commit')
 }catch(e){await c.query('rollback');throw e}
 finally{await c.end()}
}
async function pair(a,clock,k,n){
 const yes=n!=='nao'
 if(!rpc.includes(k)){
  const terms=await a.technicalTerms(k)
  // Mesmo argumento semanticamente válido. Só muda o papel efetivo.
  return technical(a.E,k,terms,yes)
 }
 const {mesa,ficha,mapa}=a.scope
 const o=clock.operation(a.operationId)
 const params={
  descobrir:()=>({mesa,ficha,visita:randomUUID(),protocolo:2}),
  perfil:()=>({titular:a.actor('owner'),nome:'Perfil COR'}),
  modelo:()=>({alvo:ficha,nome:'Modelo COR',nivel:2}),
  mesa:()=>({alvo:mesa,nome:'Mesa COR',descricao:null}),
  nota:()=>({acao:'incluir',alvo:a.noteId,pai:null,tipo:'pasta',nome:'Pasta COR',conteudo:null,confirmar:false}),
  preparar:()=>({mapa,extensao:'png',digest:hash(a.png),tamanho:a.png.length}),
  vincular:()=>({intencao:a.intent}),
  retirar:()=>({intencao:a.intent,modo:'excluir',confirmar:true}),
  retomar:()=>({intencao:a.intent,retirada:a.removal})
 }
 const args=params[k]()
 if(k!=='descobrir'){
  args.ctx=await a.context()
  args.operacao=o.op
  if(n.startsWith('licenca'))await a.transition(n)
 }
 // Terceiro autenticado, sessão vigente, mesma chamada do titular ou Xerife.
 const r=await send(o,{port:56383,path:'/rpc/r1_'+k,method:'POST',
  body:Buffer.from(JSON.stringify(args)),auth:a.token(yes?'owner':'third')},k==='descobrir')
 const reply=JSON.parse(r.data)
 if(r.status!==200)throw Object.assign(Error('PAR'),{code:reply.code||String(r.status)})
 if(k==='descobrir')assert.equal(reply.visita,args.visita)
 else assert.equal(reply.op,o.op)
}
module.exports={technical,pair}
