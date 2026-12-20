// Consumidor de laboratório no WebView. Nenhum comando de rede do domínio.
export async function probe(seed){
 const {OS:o,__TAURI__:t}=window
 const safety=await import('./updateSafety.js')
 const uid=n=>'a0000000-0000-4000-8000-00000000000'+n
 const opId=uid(3),key='oeste.plat02.pendente.'+uid(1)+'.'+uid(4)+'.'+opId,raw=JSON.stringify({op:opId,name:'depositar',sheet:uid(5)})
 let calls=0,finish,answer
 const action=async({op,sel,v})=>{
  const el=sel&&document.querySelector(sel)
  if(op==='acl'){
   try {await t.core.invoke('plugin:updater|check',{target:'windows-x86_64-nsis'});return false}
   catch(e){return /not allowed|denied|forbidden|permission/i.test(String(e))}
  }
  if(op==='auth'){
    const user={id:uid(v),email_confirmed_at:'2026-01-01'}
    o.getSupabaseClient=()=>({auth:{getSession:async()=>({data:{session:{user,expires_at:Date.now()/1000+600}}}),
      getUser:async()=>({data:{user}}),signOut:async()=>{}},
      rpc:async(name,args)=>{
        calls++
        if(v!==1||name!=='plat02_estado_autor'||args.p_op!==opId||args.p_mesa!==uid(4))throw Error()
        if(answer==='offline')throw TypeError()
        return {data:{op:opId,situacao:answer}}
      }})
    return o.verifyAuthSession()
  }
  if(op==='logout'){await o.logoutLocalSession();return !o.isAuthenticated()}
  if(op==='seed'){if(localStorage.getItem(key)!==null)throw Error();localStorage.setItem(key,raw)}
  if(op==='reconcile'){
   answer=v
   // Isolate the actual handler from navigation. Synthetic confirmation in QA only.
   const old=window.confirm
   try{
    window.confirm=()=>true
    const b=document.getElementById('btn-stash-reconcile')
    b.click()
    for(let i=0;b.disabled&&i<50;i++)await new Promise(r=>setTimeout(r,30))
   } finally{window.confirm=old}
  }
  if(op==='wait')safety.observeSave('qa',new Promise(r=>finish=r))
  if(op==='finish'){finish(true);await Promise.resolve()}
  if(op==='draft')safety.cacheResult('qa',v)
  if(op==='safe'||['wait','finish','seed','draft','reconcile'].includes(op)){
   let reason='clean'
   try{safety.assertSafe()}catch(e){reason=e.code||e.message}
   return {reason,preserved:localStorage.getItem(key)===raw,calls,
    archived:JSON.parse(localStorage.getItem('oeste.plat02.arquivo.'+uid(1)+'.'+opId)||'null')?.situacao}
  }
  if(op==='check'){
   const a=o.checkForUpdates(),b=o.checkForUpdates()
   return a===b
  }
  if(op==='status'){
   const d=document.querySelector('#os-update[open]')
   if(!d)return null
   const b=d.querySelector('progress'),a=d.querySelector('[data-accept]')
   return {status:d.querySelector('#update-status').textContent,detail:d.querySelector('#update-detail').textContent,
    value:b.getAttribute('value'),max:b.max,count:d.querySelector('.update-count').textContent,
    accept:a.hidden?'':a.textContent,ready:!d.querySelector('[data-dismiss]').disabled}
  }
  if(op==='runtime')return {tauri:await t.app.getTauriVersion(),appId:await t.app.getIdentifier(),
   version:await t.app.getVersion(),data:await t.path.appDataDir(),local:await t.path.appLocalDataDir(),
   origin:location.origin,ua:navigator.userAgent.match(/Edg\/[\d.]+/)?.[0],scale:devicePixelRatio,w:innerWidth,h:innerHeight}
  if(op==='dimensions')return [innerWidth,innerHeight,devicePixelRatio]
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
