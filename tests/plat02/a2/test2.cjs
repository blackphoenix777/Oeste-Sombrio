// Um clone local do template sintético por revisão. Nunca apontar para um banco hospedado.
const {connect,hash,out}=require('./pg.cjs'),fs=require('fs')
;(async()=>{
 const admin=await connect(),db='a2_'+require('crypto').randomBytes(6).toString('hex')
 let x,y,created=false
 try{
 const s=fs.readFileSync(process.argv[2]||__dirname+'/A2-inventario-pessoal.sql','utf8')
 await admin.query('create database '+db+' template postgres');created=true
 x=await connect(db)
 const sec=require('./security.cjs'),before=await sec.snapshot(x)
 await x.query(s)
 const after=await sec.snapshot(x)
 require('node:assert/strict').deepEqual(after,before)
 const security=await sec.check(x,db)
 console.log(after.acl.length,after.published.length,after.functions,after.policies,after.triggers,security.advisor)
 y=await connect(db)
 const checks=await require('./flow.cjs')(x,y)
 out('resultA2',{utc:new Date(),candidate:hash(s),before,after,security,checks})
 console.log('OK',checks.length,hash(s))
 }catch(e){
 console.error(e.message,e.code,e.where?.slice(0,760),e.internalQuery?.slice(0,360),e.stack?.slice(0,600))
 process.exitCode=1
 }finally{
 if(x)await x.end()
 if(y)await y.end()
 if(created)await admin.query('drop database '+db)
 await admin.end()
 }
})()
