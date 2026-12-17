const http=require('node:http'),ok=require('assert/strict')
module.exports=async function perder(name,token,body){
 ok.equal(name,'editar_ficha')
 let status
 const s=http.createServer(async(req,res)=>{
 try{
 req.resume()
 const r=await fetch('http://127.0.0.1:56383/rpc/'+name,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
 await r.arrayBuffer()
 status=r.status
 }finally{res.destroy()}
 })
 await new Promise((resolve,reject)=>s.once('error',reject).listen(56999,'127.0.0.1',resolve))
 try{
 await ok.rejects(fetch('http://127.0.0.1:56999/',{method:'POST',signal:AbortSignal.timeout(24000)}))
 return status
 }finally{await new Promise(resolve=>s.close(resolve))}
}
