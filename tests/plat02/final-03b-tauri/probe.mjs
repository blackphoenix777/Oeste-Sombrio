// Consumidor de laboratório no WebView. Nenhum comando de rede do domínio.
export async function probe(seed){
 const {OS:o,__TAURI__:t}=window
 const ops=[]
 new PerformanceObserver(list=>{
  for(const e of list.getEntries())if(new URL(e.name,location.href).pathname==='/rest/v1/rpc/plat02_movimentar')
    ops.push([e.startTime,e.duration,e.responseStatus,e.transferSize])
 }).observe({type:'resource',buffered:true})
 const action=async({op,sel,v})=>{
  const el=sel&&document.querySelector(sel)
  if(op==='qa-marker'){
   // Controle de infraestrutura independente. Nunca toca as chaves do aplicativo.
   const key='qa-native.'+v.id
   if(v.write){if(localStorage.getItem(key)!==null)throw Error();localStorage.setItem(key,v.value)}
   return localStorage.getItem(key)===v.value
  }
  if(op==='attempts')return ops
  if(op==='runtime')return {tauri:await t.app.getTauriVersion(),appId:await t.app.getIdentifier(),
   version:await t.app.getVersion(),data:await t.path.appDataDir(),local:await t.path.appLocalDataDir(),
   origin:location.origin,ua:navigator.userAgent.match(/Edg\/[\d.]+/)?.[0],scale:devicePixelRatio,w:innerWidth,h:innerHeight}
  if(op==='dimensions')return [innerWidth,innerHeight,devicePixelRatio]
  if(op==='test-confirm')return window.confirm('Teste de entrada local')
  if(op==='info')return {user:o.authSession?.userId||null,m:o.activeMesaState?.mesaId||null,id:o.activeMesaState?.playerFichaId||null,
   mode:o.stash.mode(),busy:o.stash.busy(),focus:document.activeElement?.id||'',panel:!!o.$('stash-panel').open,
   count:document.querySelectorAll('#stash-panel').length,status:o.$('stash-panel').querySelector('[role=status]').textContent,
   save:o.$('save-status').textContent,timer:!!o.saveTimer,login:!!o.$('login-username').getClientRects().length}
  if(op==='archive')return Object.keys(localStorage).filter(k=>k.startsWith('oeste.rascunho.'+v.uid+'.conflito.'+v.id+'.'))
   .map(k=>{const d=JSON.parse(localStorage.getItem(k));return [d.origin?.id,d.origin?.usuario_id,d.origin?.created_at,d.state?.nome]})
  if(op==='personal')return {name:o.$('nome').value,items:o.collectState().inventoryItems.map(x=>x.id),
    leak:document.body.innerText.includes(v),operations:Object.keys(localStorage).filter(k=>k.startsWith('oeste.plat02.pendente.'+o.authSession.userId+'.')).length}
  if(op==='best')return !!await o.openBestiarioModal({tab:'custom'})
  if(op==='saved')return !!await o._lastSheetSavePromise
  if(op==='read')return el?{visible:!!el.getClientRects().length,value:el.id==='nome'?el.value:null,disabled:el.disabled||false,
   text:el.innerText?.slice(0,600),selected:[el.selectionStart,el.selectionEnd],checked:el.checked}:null
  if(!el)return null
  if(op==='fill'){
   el.focus();el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));return true
  }
  if(op==='select'){el.focus();el.select();return true}
  if(op==='locate'){
   let b=v?[...el.querySelectorAll('button')].find(x=>x.textContent.trim()===v):el
   if(!b||!b.getClientRects().length)return null
   b.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
   const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
   return {id:b.id,hit:b.contains(document.elementFromPoint(x,y)),disabled:b.disabled||false,x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio)}
  }
 }
 let result={ready:true}
 const events=[]
 addEventListener('click',e=>{if(e.isTrusted)events.push(['click',e.target.closest('button')?.id||e.target.id||''])},true)
 addEventListener('keydown',e=>{if(e.isTrusted&&['Enter','Escape'].includes(e.key))events.push(['key',e.key])},true)
 addEventListener('error',e=>events.push(['error',e.lineno]))
 for(;;){
  const reply=await fetch('/_native/'+seed,{method:'POST',cache:'no-store',body:JSON.stringify({result,events:events.splice(0)})})
  if(!reply.ok)return
  const command=await reply.json()
  try{result={data:await action(command)}}catch(e){result={fail:e.name}}
 }
}
