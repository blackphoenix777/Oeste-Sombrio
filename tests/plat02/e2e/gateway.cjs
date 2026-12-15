// Servidor descartável, sem destinos externos nem respostas de backend fabricadas.
const {root,ports,verify,jwt}=require('./env.cjs')
const http=require('node:http'),net=require('node:net'),fs=require('node:fs'),path=require('node:path'),crypto=require('crypto')
const host='127.0.0.1',port=56999,origin='http://'+host+':'+port,dir=path.join(root,'dist')
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const header=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'anon',iss:'supabase',exp:Math.floor(Date.now()/1000)+3600})
const key=header+'.'+crypto.createHmac('sha256',jwt).update(header).digest('base64url')
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.ttf':'font/ttf','.otf':'font/otf','.mp3':'audio/mpeg','.ico':'image/x-icon'}
module.exports=async function start(native=null){
 for(const k of ['db','auth','rest','rt'])verify(k)
 const g={origin,fault:null,events:[],errors:{},sockets:new Set(),requests:0,upgrades:0,offline:false}
 const server=http.createServer(async(req,res)=>{
  const deny=(status=403)=>{res.writeHead(status);res.end()}
  if(native&&req.headers['user-agent']!==native.agent)return deny()
  if(req.headers.host!==host+':'+port || req.headers.origin && req.headers.origin!==origin)return deny()
  if(!req.url.startsWith('/')||req.url.includes('..'))return deny()
  const u=new URL(req.url,origin),p=u.pathname
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:56999 ipc: http://ipc.localhost https://ipc.localhost; frame-src 'none'; object-src 'none'")
  const auth=p.startsWith('/auth/v1/'),rest=p.startsWith('/rest/v1/')
  if(auth||rest){
   if(g.offline)return req.socket.destroy()
   const route=p.split('/').pop()
   const fault=g.fault?.route===route&&(!g.fault.method||req.method===g.fault.method)?g.fault:null
   if(fault){fault.hit=true;fault.calls=(fault.calls||0)+1;if(fault.mode==='hold')g.fault=null;if(route==='plat02_movimentar'){
      fault.ids??=new Set()
      const observe=raw=>fault.ids.add(JSON.parse(raw).p_op)
      if(fault.mode==='before'||fault.calls>1){let raw='';for await(const part of req)raw+=part;observe(raw);return req.socket.destroy()}
      let raw='';req.on('data',buf=>raw+=buf);req.on('end',()=>observe(raw))
    }else if(fault.mode==='before')return req.socket.destroy()}
   const headers={...req.headers,host:host+':'+(auth?ports.auth:ports.rest)}
   const r=http.request({host,port:auth?ports.auth:ports.rest,method:req.method,path:p.slice(8)+u.search,headers},async b=>{
    g.requests++
    if(b.statusCode>=400){const name=route+' '+b.statusCode;g.errors[name]=(g.errors[name]||0)+1}
    if(fault){
     fault.status=b.statusCode
     if(fault.mode==='after'){b.resume();return req.socket.destroy()}
     if(fault.mode==='hold')await fault.release
    }
    if(res.destroyed)return b.resume()
    res.writeHead(b.statusCode,b.headers);b.pipe(res)
   })
   r.on('error',()=>res.destroy());req.pipe(r);return
  }
  if(p==='/__report'&&native&&req.method==='POST'){
   let chunks='';for await(const part of req)chunks+=part
   if(chunks.length>1500)return deny()
   try{native.record(JSON.parse(chunks))}catch{return deny()}
   res.end('ok');return
  }
  if(req.method!=='GET')return deny()
  if(p==='/js/supabaseConfig.js'){
   res.setHeader('Content-Type',types['.js'])
   return res.end("import {OS} from './app.js';OS.SUPABASE_URL='"+origin+"';OS.SUPABASE_ANON_KEY='"+key+"';")
  }
  if(p==='/__native.js'&&native){res.setHeader('Content-Type',types['.js']);return res.end(native.code)}
  let f=path.resolve(dir,'.'+decodeURIComponent(p==='/'?'/index.html':p))
  if(!f.startsWith(dir+path.sep)||!types[path.extname(f)]||/supabaseconfig/i.test(f)||!fs.existsSync(f))return deny(404)
  if(g.legacy&&(p.startsWith('/js/')||p==='/'||p==='/style.css')){
    f=path.resolve(__dirname,'old/dist',path.relative(dir,f))
    if(!fs.existsSync(f))return deny(404)
  }
  const data=fs.readFileSync(f)
  if(data.includes('jxxhdqoyblykqiiyptsp'))return deny()
  res.setHeader('Content-Type',types[path.extname(f)])
  if(native&&p==='/')return res.end(data.toString().replace('</body>','<script type="module" src="/__native.js"></script></body>'))
  res.end(data)
 })
 server.on('upgrade',(req,s,head)=>{
  if(g.offline||req.headers.origin!==origin||req.headers.host!==host+':'+port||!req.url.startsWith('/realtime/v1/websocket?'))return s.destroy()
  const t=net.connect(ports.rt,host);g.upgrades++
  for(const socket of [s,t]){
    g.sockets.add(socket)
    const end=()=>{s.destroy();t.destroy();g.sockets.delete(socket)}
    socket.on('error',end);socket.on('close',end)
  }
  t.write('GET '+req.url.replace('/realtime/v1/','/socket/')+' HTTP/1.1\r\nHost: realtime-dev.supabase-realtime:4000\r\n'+Object.entries(req.headers).filter(([k])=>k!=='host').map(([k,v])=>k+': '+v).join('\r\n')+'\r\n\r\n')
  if(head.length)t.write(head)
  s.pipe(t);t.pipe(s)
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(port,host,resolve))
 g.cut=()=>{g.offline=true;for(const s of g.sockets)s.destroy();server.closeAllConnections()}
 g.stop=()=>{g.cut();server.close()}
 return g
}
