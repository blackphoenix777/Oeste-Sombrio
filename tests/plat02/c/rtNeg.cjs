const net=require('net'),{ports}=require('./env.cjs'),ok=require('node:assert/strict')
module.exports=async(token,m,action,prior)=>{
 const sockets=new Set(), proxy=net.createServer(s=>{
  const t=net.connect(ports.rt,'127.0.0.1')
  for(let c of [s,t]){sockets.add(c);c.on('error',()=>{s.destroy();t.destroy()})}
  let h=''
  function head(b){
    h+=b.toString('latin1')
    if(!h.includes('\r\n\r\n'))return
    s.off('data',head)
    t.write(h.replace(/^host: [^\r]+/im,'Host: realtime-dev.supabase-realtime:4000'),'latin1')
    t.pipe(s);s.pipe(t)
  }
  s.on('data',head)
 })
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r))
 let ws=new WebSocket('ws://127.0.0.1:'+proxy.address().port+'/socket/websocket?vsn=1.0.0&apikey='+token)
 let out={joined:false,extension:false,events:[]},timer
 try{
 await new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('Realtime timeout '+JSON.stringify(out))),15500)
  ws.onopen=()=>ws.send(JSON.stringify({topic:'realtime:plat02-'+m,event:'phx_join',ref:'1',join_ref:'1',payload:{access_token:token,config:{broadcast:{self:false,ack:false},presence:{key:''},postgres_changes:[{schema:'public',table:'mesa_combate_sinais',event:'*',filter:'mesa_id=eq.'+m}]}}}))
  ws.onerror=()=>reject(Error('Realtime websocket'))
  ws.onmessage=e=>{
   let {event,payload:p}=JSON.parse(e.data)
   if(event==='phx_reply')out.joined=p.status==='ok'&&p.response?.postgres_changes?.length===1
   if(event==='system'&&p.extension==='postgres_changes'&&p.status==='ok')out.extension=true
   if(p.status==='error')return reject(Error('Realtime '+event+' '+String(p.message||p.response?.reason).slice(0,86)))
   if(out.joined&&out.extension&&!out.started){out.started=true;action().then(()=>setTimeout(resolve,1400)).catch(reject)}
   if(event==='postgres_changes'){
     let r=p.data.record
     if(Number(r.revisao)<=prior){(out.anteriores??=[]).push(r.revisao);return}
     out.events.push([r.mesa_id===m,r.revisao,Object.keys(r).sort()])
     setTimeout(resolve,450)
   }
  }
 })
 ok(out.started&&out.extension&&out.joined&&ws.readyState===1);ok.equal(out.events.length,0)
 return out
 }finally{clearTimeout(timer);ws.close();for(let s of sockets)s.destroy();proxy.close()}
}
