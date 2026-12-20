'use strict'
const http=require('node:http'),ok=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
// Só o tráfego REST do SDK. Recursos estáticos são servidos dos arquivos por chrome.cjs.
module.exports=async function relay(ctx,tokens){
 const dest='http://127.0.0.1:'+ctx.ports[1]
 const requests=ctx.report.browser=[], faults=ctx.report.relayFaults=[]
 const flags={drop:null,pair:null}
 const cutOps=new Set()
 let site
 const server=http.createServer(async(req,res)=>{
  let log,route
  try{
   const actor=Object.keys(tokens).find(k=>req.headers.authorization==='Bearer '+tokens[k])
   const u=new URL(req.url,site), method=req.method
   ok(ctx.alive()&&actor&&u.origin===site&&req.headers.host===u.host)
   ok(!req.headers.origin||req.headers.origin===site)
   ok(/^\/rest\/v1\/(?:rpc\/[a-z0-9_]+|[a-z0-9_]+)$/.test(u.pathname))
   const path=u.pathname.slice(8),name=path.split('/').pop()
   route=name
   ok((method==='POST'&&path==='/usuarios'&&actor==='p'&&u.searchParams.get('on_conflict')==='id')||
    method==='GET'||(method==='POST'&&path.startsWith('/rpc/'))||
    (path==='/fichas'&&['POST','PATCH'].includes(method)))
   const parts=[];let n=0
   for await(const part of req){n+=part.length;ok(n<2000000);parts.push(part)}
   const body=Buffer.concat(parts),args=body.length?JSON.parse(body):{}
   if(method==='POST'&&path==='/usuarios'){
    ok(args.id===ctx.user.p&&args.email.endsWith('@example.invalid')&&req.headers.prefer.includes('resolution=ignore-duplicates'))
    ok.deepEqual(Object.keys(args).sort(),['email','id','username'])
   }
   const move=name==='plat02_movimentar',drop=flags.drop===name&&method==='POST'&&actor==='p'
   if(drop)flags.drop=null
   log={actor,method,name,op:args.p_op,action:args.p_direcao||args.p_acao,at:Date.now()}
   requests.push(log)
   if((move||name==='fichas'&&method==='POST')&&cutOps.has(args.p_op||args.id)){
    log.repeatedAfterCut=true
    res.destroy()
    return
   }
   if(move&&flags.pair){
    const pair=flags.pair
    ok(args.p_direcao==='retirar'&&pair.m===args.p_mesa&&!pair.actors.has(actor))
    pair.actors.add(actor)
    if(pair.actors.size===2){flags.pair=null;pair.resolve()}
    await pair.gate
   }
   ok(ctx.alive())
   const headers={}
   for(const h of ['authorization','content-type','accept','prefer','x-plat02-revision','range'])
    if(req.headers[h])headers[h]=req.headers[h]
   log.sent=performance.now()
   const response=await fetch(dest+path+u.search,{redirect:'error',headers,method,body:n?body:undefined,signal:AbortSignal.timeout(12000)})
   const bytes=Buffer.from(await response.arrayBuffer())
   log.end=performance.now();log.status=response.status
   const result=bytes.length&&response.headers.get('content-type')?.includes('json')?JSON.parse(bytes):null
   if(result?.code&&/^[A-Z0-9_]+$/.test(result.code))log.code=result.code
   if(result?.op)log.replyOp=result.op
   if(name==='fichas'&&method!=='GET'){
    const row=Array.isArray(result)?result[0]:result
    log.rows=Array.isArray(result)?result.length:Number(!!row?.id)
    if(response.ok){log.id=row?.id;log.revision=row?.updated_at}
   }
   if(drop){
    ok(response.ok&&!res.headersSent)
    if(move)ok(result.op===args.p_op&&result.situacao==='confirmado')
    else ok(name==='fichas'&&log.rows===1&&log.id===args.id)
    cutOps.add(args.p_op||args.id)
    log.cut=true
    if(move)await flags.auditCut(args.p_op)
    res.socket.destroy()
    return
   }
   // Socket novo por chamada. Evita a repetição de transporte em conexão ociosa reutilizada.
   res.setHeader('Connection','close')
   res.statusCode=response.status
   for(const h of ['content-type','content-range','preference-applied'])if(response.headers.has(h))res.setHeader(h,response.headers.get(h))
   res.end(bytes)
  }catch(e){
   faults.push({route,method:req.method,code:e.name,site:e.stack?.match(/relay\.cjs:\d+/)?.[0]})
   res.destroy()
  }
 })
 server.requestTimeout=15000
 await new Promise((yes,no)=>{server.on('error',no);server.listen(0,'127.0.0.1',yes)})
 const port=ctx.report.uiPort=server.address().port
 site='http://127.0.0.1:'+port
 return {site,requests,flags,barrier(m){
  let resolve,reject
  const gate=new Promise((r,j)=>{resolve=r;reject=j})
  const timer=setTimeout(()=>reject(Error('barreira')),7000)
  gate.then(()=>clearTimeout(timer),()=>{})
  flags.pair={m,gate,resolve,actors:new Set()}
 },async close(){
  await new Promise(done=>{server.close(done);server.closeAllConnections()})
  const check=http.createServer()
  await new Promise((yes,no)=>{check.on('error',no);check.listen(port,'127.0.0.1',()=>check.close(yes))})
  ctx.report.relayClosed=true
 }}
}
