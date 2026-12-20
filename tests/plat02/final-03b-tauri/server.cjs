'use strict'
const ok=require('assert/strict'),http=require('node:http'),fs=require('fs'),path=require('path')
const {randomUUID:uuid}=require('crypto'),{hash}=require('./build.cjs')
const ua=()=>performance.now()
function pool(){
 const ids=new WeakMap()
 let last=0
 return socket=>{
  if(!ids.has(socket))ids.set(socket,{id:++last,times:0})
  const entry=ids.get(socket)
  return {id:entry.id,n:++entry.times}
 }
}
module.exports=async(ctx,info,tokens)=>{
 const {report,user}=ctx,{site}=info
 const port=+new URL(site).port
 ok.equal(site,'http://127.0.0.1:'+port)
 const host='127.0.0.1',base=path.resolve('dist'),pin=uuid()
 const actorOf=req=>Object.keys(tokens).find(k=>req.headers.authorization==='Bearer '+tokens[k])
 const agent=new http.Agent({keepAlive:true,maxSockets:5,maxFreeSockets:4,timeout:12000})
 const downstream=pool(),upstream=pool(),trace=report.httpNative=[],served=report.served={}
 const state={trace,site,pin,cut:null,terms:null}

 let waiting,reply,previous
 const seed=uuid()
 state.seed=seed
 state.events=report.inputs=[]
 state.bridge=async(req,res,u)=>{
  ok(req.method==='POST'&&u.pathname==='/_native/'+seed&&req.headers.origin===site)
  let text=''
  for await(const d of req){text+=d;ok(text.length<20000)}
  const {result,events}=JSON.parse(text)
  state.events.push(...events)
  if(result.ready){state.ready=true}
  if(reply&&!result.ready){const done=reply;reply=null;done(result)}
  waiting=res
  const send=()=>{if(previous){const x=previous;previous=null;waiting=null;res.end(JSON.stringify(x))}}
  state.send=send
  send()
 }
 state.probe=(op,sel,v)=>new Promise((yes,no)=>{
  if(reply||previous)return no(Error('overlap'))
  const timer=setTimeout(()=>no(Error('probe-'+op)),12000)
  reply=r=>{clearTimeout(timer);r.fail?no(Error('probe-'+r.fail)):yes(r.data)}
  previous={op,sel,v}
  state.send?.()
 })
 state.reset=()=>{state.ready=false;waiting?.destroy();waiting=null;reply=null;previous=null;state.send=null}
 const faults=report.transportErrors=[],auth=report.syntheticAuth=[]
 const headers={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; connect-src 'self' ipc: http://ipc.localhost; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'self'"}
 function assets(res,p){
  if(p==='/')p='/index.html'
  if(p==='/favicon.ico'){res.writeHead(204);return res.end()}
  const f=path.resolve(base,'.'+p)
  ok(f.startsWith(base+path.sep)&&!p.includes('..')&&/^\/(?:index\.html|style\.css|stash\.css|(?:js|css|data|assets|fonts|vendor|img)\/[^:\\]+)$/.test(p))
  const type={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf'}[path.extname(f)]
  let b
  if(p==='/js/qa-native.js')b=fs.readFileSync(path.join(__dirname,'probe.mjs'))
  else if(p==='/js/supabaseConfig.js')b=Buffer.from("import {OS} from './app.js'; OS.SUPABASE_URL=location.origin; OS.SUPABASE_ANON_KEY='lab';")
  else if(p==='/js/updater.js')b=Buffer.from("import {OS} from './app.js'; OS.startUpdater=()=>{}; OS.subscribeMesaRealtimeChannel=()=>{}; OS.teardownMesaRealtimeChannel=async()=>{}; OS.scheduleMesaRealtimeReconnect=()=>{};import {probe} from './qa-native.js';addEventListener('load',()=>probe('"+seed+"'));")
  else{
   if(!type||!fs.existsSync(f)){res.writeHead(404);return res.end()}
   ok(fs.realpathSync(f).startsWith(fs.realpathSync(base)+path.sep))
   b=fs.readFileSync(f)
  }
  const digest=hash(b)
  if(served[p])ok.equal(served[p],digest)
  served[p]=digest
  res.writeHead(200,{...headers,'Content-Type':type});res.end(b)
 }
 function session(req,res,u,args){
  const email=k=>user[k]+'@example.invalid'
  const k=u.pathname==='/auth/v1/token'?['p','b'].find(k=>args.email===email(k)&&args.password===pin):actorOf(req)
  ok(k&&tokens[k])
  const account={id:user[k],aud:'authenticated',role:'authenticated',email:email(k),
   email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{},app_metadata:{provider:'email'}}
  auth.push([k,req.method,u.pathname.split('/').pop()])
  if(u.pathname==='/auth/v1/logout'&&req.method==='POST'){res.writeHead(204);return res.end()}
  const login=u.pathname==='/auth/v1/token'&&req.method==='POST'&&u.searchParams.get('grant_type')==='password'
  ok(login||u.pathname==='/auth/v1/user'&&req.method==='GET')
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(JSON.stringify(login?{access_token:tokens[k],refresh_token:uuid(),token_type:'bearer',expires_in:1200,user:account}:account))
 }
 const receive=async(req,res)=>{
  ok(req.headers.host===new URL(site).host&&(!req.headers.origin||req.headers.origin===site))
  const u=new URL(req.url,site),method=req.method
  ok(u.origin===site)
  if(u.pathname.startsWith('/_native/'))return state.bridge(req,res,u)
  const down=downstream(req.socket)
  if(method==='GET'&&!/^\/(auth|rest)\//.test(u.pathname))return assets(res,decodeURIComponent(u.pathname))
  const parts=[];let size=0
  for await(const part of req){size+=part.length;ok(size<2000000);parts.push(part)}
  const buf=Buffer.concat(parts),args=buf.length?JSON.parse(buf):{}
  if(u.pathname.startsWith('/auth/v1/'))return session(req,res,u,args)
  const actor=actorOf(req)
  ok(actor&&ctx.alive()&&/^\/rest\/v1\/(rpc\/)?[a-z0-9_]+$/.test(u.pathname))
  const route=u.pathname.slice(8),name=route.split('/').pop()
  ok(method==='GET'||(method==='POST'&&route.startsWith('/rpc/'))||
     (route==='/fichas'&&['POST','PATCH'].includes(method))||
     (route==='/usuarios'&&method==='POST'&&args.id===user[actor]&&req.headers.prefer.includes('resolution=ignore-duplicates')))
  const entry={step:ctx.step,actor,method,name,down,received:ua(),op:args.p_op,dir:args.p_direcao}
  trace.push(entry)
  const movement=name==='plat02_movimentar'
  const cut=movement&&state.cut
  if(cut){
   ok(actor==='p'&&args.p_mesa===cut.m&&args.p_ficha===cut.p&&args.p_direcao==='depositar'&&args.p_item==='med'&&args.p_quantidade===1)
   if(!state.terms)state.terms=structuredClone(args)
   ok.deepEqual(args,state.terms)
   ok(++cut.received<=2)
  }
  const forward={}
  for(const h of ['authorization','content-type','accept','prefer','x-plat02-revision','range'])
    if(req.headers[h])forward[h]=req.headers[h]
  if(buf.length)forward['content-length']=buf.length
  const {code,body,meta}=await new Promise((resolve,reject)=>{
   const out=http.request({agent,host,port:ctx.ports[1],path:route+u.search,method,headers:forward},r=>{
    const chunks=[]
    r.on('data',b=>chunks.push(b));r.on('error',reject)
    r.on('end',()=>resolve({code:r.statusCode,body:Buffer.concat(chunks),meta:r.headers}))
   })
   out.once('socket',socket=>{entry.up=upstream(socket);entry.sent=ua()})
   out.on('error',reject)
   const timer=setTimeout(()=>out.destroy(Error('timeout')),12500)
   out.once('close',()=>clearTimeout(timer))
   out.end(buf)
  })
  entry.status=code;entry.end=ua()
  const result=body.length&&meta['content-type']?.includes('json')?JSON.parse(body):null
  if(result?.code&&/^[A-Z0-9_]+$/.test(result.code))entry.code=result.code
  if(result?.op){entry.reply=result.op;entry.situation=result.situacao}
  res.once('finish',()=>{entry.delivered=ua()})
  if(name==='fichas'&&method!=='GET'){
   const row=Array.isArray(result)?result[0]:result
   entry.rows=Array.isArray(result)?result.length:Number(!!row?.id)
   if(row?.id){entry.id=row.id;entry.updated=row.updated_at}
  }
  if(cut&&!cut.fired){
   ok(code===200&&result.op===args.p_op&&result.situacao==='confirmado'&&!res.headersSent)
   cut.fired=true
   await cut.audit(args.p_op)
   ok(!res.headersSent&&!res.writableEnded)
   entry.destroyed=ua()
   res.socket.destroy()
   return
  }
  res.statusCode=code
  for(const h of ['content-type','content-range','preference-applied'])if(meta[h])res.setHeader(h,meta[h])
  res.end(body)
 }
 const server=http.createServer((req,res)=>receive(req,res).catch(e=>{
  const route=req.url.split('?')[0]
  faults.push({method:req.method,route:/^\/(rest|auth)\/v1\/[a-z0-9_\/]+$/.test(route)?route:'local',site:e.stack?.match(/server\.cjs:\d+/)?.[0],code:e.code||e.name})
  res.destroy()
 }))
 server.requestTimeout=16000
 await new Promise((yes,no)=>{server.on('error',no);server.listen(port,host,yes)})
 state.close=async()=>{
  agent.destroy()
  await new Promise(done=>{server.close(done);server.closeAllConnections()})
  const probe=http.createServer()
  await new Promise((yes,no)=>{probe.on('error',no);probe.listen(port,host,()=>probe.close(yes))})
  report.portFree=true
 }
 return state
}
