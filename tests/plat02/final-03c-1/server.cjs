'use strict'
const ok=require('assert/strict'),http=require('node:http'),fs=require('fs'),path=require('path')
const {randomUUID:uuid}=require('crypto'),{hash}=require('./build.cjs')
const ua=()=>performance.now()
module.exports=async(ctx,info,tokens)=>{
 const {report,user}=ctx,{site}=info
 const port=+new URL(site).port
 ok.equal(site,'http://127.0.0.1:'+port)
 const host='127.0.0.1',base=path.resolve('dist'),pin=uuid()
 const served=report.served={},state={site,mode:'equal'}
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
  else if(p==='/js/supabaseConfig.js')b=Buffer.from("import {OS} from './app.js'; OS.SUPABASE_URL=location.origin; OS.SUPABASE_ANON_KEY='lab'; import {probe} from './qa-native.js';addEventListener('load',()=>probe('"+seed+"'));")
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
 const {paths}=require('./build.cjs')
 const {signature,legacy}=JSON.parse(fs.readFileSync(path.join(paths(info.id).root,'qa.json')))
 const bytes=require('./fixture.cjs').payload()
 report.payload=hash(bytes)
 const hits=report.hits=[]
 const edge=http.createServer((req,res)=>handle(req,res,false,true))
 const cdn='http://127.0.0.1:'+info.cdn
 const alternate=http.createServer((req,res)=>handle(req,res,true))
 report.forbiddenConnections=[]
 alternate.on('connection',()=>report.forbiddenConnections.push(state.mode))
 const app=http.createServer((req,res)=>handle(req,res,false))
 const bind=(s,n)=>new Promise((resolve,reject)=>s.once('error',reject).listen(n,host,resolve))
 state.close=async()=>{state.reset();for(const s of [app,alternate,edge])if(s.listening){
  const done=new Promise(resolve=>s.close(resolve));s.closeAllConnections();await done
 }}
 try{await bind(app,port);await bind(edge,info.cdn);await bind(alternate,0)}catch(e){await state.close();throw e}
 const other='http://127.0.0.1:'+alternate.address().port
 report.ports=[port,alternate.address().port,info.cdn]
 async function handle(req,res,alt,delivery=false){
  try{
   const origin=delivery?cdn:alt?other:site
   ok(req.headers.host===new URL(origin).host)
   const u=new URL(req.url,origin),p=u.pathname,m=state.mode
   ok(u.origin===origin)
   if(!alt&&!delivery&&p.startsWith('/_native/'))return await state.bridge(req,res,u)
   ok(req.method==='GET')
   const redirect=dest=>{res.writeHead(302,{Location:dest});res.end()}
   const version=m==='equal'?'1.4.10':m==='older'?'1.4.9':m==='mismatch'?'1.4.12':'1.4.11'
   const asset='/blackphoenix777/Oeste-Sombrio/releases/download/v'+version+'/Dark.West.Character.Sheet_'+version+'_x64-setup.exe'
   const initial='/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json'
   const tag='/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.11/latest.json'
   const edgePath='/github-production-release-asset/1454462930/12345678-1234-1234-1234-123456789abc'
   const dst=file=>cdn+edgePath+'?response-content-disposition=attachment%3B%20filename%3D'+file
   if(alt){
    hits.push([m,'forbidden'])
    if(p===asset)return res.end(bytes)
    if(p==='/hop')return redirect(site+'/return')
    res.setHeader('content-type','application/json')
    return res.end(JSON.stringify({version,platforms:{'windows-x86_64-nsis':{url:site+asset,signature}}}))
   }
   if(p===initial||p===tag||p==='/return'||(delivery&&p===edgePath&&u.search.endsWith('latest.json'))){
    hits.push([m,delivery?'edgeManifest':p===tag?'tag':'manifest'])
    if(m==='firstHop'&&p===initial)return redirect(other+'/hop')
    if(m==='manifestRedirect')return redirect(other+'/latest.json')
    if(m==='loop')return redirect(site+initial)
    if(p===initial&&['hop','chain','excess'].includes(m))return redirect(tag)
    if(p===tag)return redirect(m==='hop'?other+'/hop':dst('latest.json'))
    if(delivery&&m==='excess')return redirect(other+'/fourth')
    const platform=m==='otherArch'?'windows-aarch64-nsis':m==='generic'?'windows-x86_64':m==='msi'?'windows-x86_64-msi':'windows-x86_64-nsis'
    const data={url:(m==='foreign'?other:site)+(m==='wrongFile'?asset.replace('-setup.exe','.msi'):asset),signature:m==='legacy'?legacy:m==='invalid'?'invalid':m==='missing'?undefined:signature}
    res.setHeader('content-type','application/json')
    return res.end(JSON.stringify({version,...(m==='dynamic'?data:{platforms:{[platform]:data}})}))
   }
   if(p===asset||delivery&&p===edgePath&&u.search.endsWith('setup.exe')){
    hits.push([m,delivery?'edgeAsset':'asset'])
    if(!delivery&&m==='chain')return redirect(dst(asset.split('/').pop()))
    if(!alt&&m==='assetRedirect')return redirect(other+asset)
    const b=Buffer.from(bytes)
    if(m==='changed')b[0]++
    if(m==='short')return res.end(b.subarray(0,1024))
    if(m!=='unknown')res.setHeader('content-length',bytes.length)
    res.setHeader('content-type','application/octet-stream')
    for(let i=0;i<b.length&&!res.destroyed;i+=8192){
     res.write(b.subarray(i,i+8192))
     await require('timers/promises').setTimeout(['slow','late','unknown'].includes(m)?190:18)
     if(m==='cut'&&i>=16384)return res.destroy()
    }
    return res.end()
   }
   if(alt||p.startsWith('/rest/')||p.startsWith('/auth/'))throw Error()
   assets(res,p)
  }catch{faults.push('denied');res.destroy()}
 }
 return state
}
