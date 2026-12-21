async function qaProbe(){
 const OS=window.OesteSombrio,t=window.__TAURI__,safety=await import('/js/updateSafety.js')
 const {panel}=await import('/js/stashPanel.js')
 const $=s=>document.querySelector(s),check=(v,msg)=>{if(!v)throw Error(msg)}
 const author='a1111111-1111-4111-8111-111111111111',other='b2222222-2222-4222-8222-222222222222'
 const room='c3333333-3333-4333-8333-333333333333',sheet='d4444444-4444-4444-8444-444444444444'
 const stamp='2026-12-20T10:00:00Z',file='QA_Local.json'
 const seat=user=>({mesaId:room,currentUserId:user,playerFichaId:user===author?sheet:other,isMestre:false})
 const keys=()=>Object.keys(localStorage)
 const pending=()=>keys().filter(k=>k.startsWith('oeste.plat02.pendente.')).map(k=>JSON.parse(localStorage[k]).op)
 const report=x=>window.qaRecord(JSON.stringify(x))
 const status=()=>({status:$('#update-status')?.textContent,detail:$('#update-detail')?.textContent,version:$('.update-version')?.textContent,accept:$('#os-update [data-accept]')?.textContent})
 let last='',progress=-1
 new MutationObserver(()=>{
  const state=status(),bar=$('#os-update progress')
  if(state.status&&state.status!==last){
   last=state.status
   const handoff=safety.handingOff()
   report({label:last,handoff,denied:handoff?OS.saveToStorage()===false:undefined})
  }
  if(bar?.max>1&&bar.value!==progress){
   progress=bar.value
   report({progress,total:bar.max})
  }
 }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['value']})
 const side=$('#mesa-sidebar-feed'),handle=$('#mesa-sidebar-resizer')
 OS.bindMesaSidebarResize()
 const block=()=>{try{safety.assertSafe();return 'safe'}catch(e){return e.code||'error'}}
 function view(which){
  for(const name of ['home-screen','mesa-screen','ficha','login-screen']){
   const el=OS.$(name)
   el.style.display=name===which?'flex':'none'
  }
 }
 async function save(edited){
  OS.activeCharacterFilename=file
  view('ficha')
  $('#nome').value='QA Local'
  $('#notas').value=edited?'edição posterior':'trilha azul'
  $('#notas').dispatchEvent(new Event('input',{bubbles:true}))
  $('#btn-salvar').click()
  check(await OS._lastSheetSavePromise,'save')
  view('home-screen')
  await safety.confirmSaves()
 }
 async function profile(){
  const f=await OS.loadCharacterFile(file),link=await OS.loadCharacterFile('mesa_'+sheet+'.json')
  const drafts=keys().filter(k=>k.startsWith('oeste.rascunho.'))
  check(drafts.length===1&&drafts[0].startsWith(['oeste.rascunho',author,room,sheet,''].join('.')),'draft association')
  const data=JSON.parse(localStorage[drafts[0]]).state
  check(link.meta.usuario_id===author&&link.meta.mesa_id===room&&link.meta.ficha_id===sheet,'author')
  check(link.data.nome==='QA Proprietária'&&data.nome==='QA em revisão'&&data.notas==='rascunho da criação','linked')
  const cache=JSON.parse(localStorage[OS.STORAGE_KEY])
  const cacheMatches=cache.nome===f.data.nome&&cache.notas===f.data.notas
  const emptyForm=!cache.nome&&!cache.notas
  view('mesa-screen')
  const width=side.style.getPropertyValue('--mesa-sheet-panel-width'),visible=side.getBoundingClientRect().width
  check(width===localStorage['oesteSombrio.mesa.sheetPanelWidth']+'px','preference')
  await OS.openCharacter(file,'QA Local')
  check(OS.activeCharacterFilename===file,'opened')
  const result={cacheMatches,emptyForm,width,visible,name:$('#nome').value,notes:$('#notas').value,field:$('#nome').getClientRects().length>0,draft:drafts[0].split('.').at(-1),author:true,linked:true,pending:pending()}
  view('home-screen')
  return result
 }
 async function different(){
  OS.authSession={userId:other}
  let denied=false
  try{await OS.persistConfirmedSheet(seat(other),sheet,{nome:'Troca indevida'})}
  catch(e){denied=/outra ficha/.test(e.message)}
  finally{OS.authSession={userId:author}}
  check(denied,'author overwrite')
  return {denied,otherDraft:keys().some(k=>k.startsWith('oeste.rascunho.'+other+'.'))}
 }
 async function stash(phase,expected){
  const user=phase==='other'?other:author
  OS.authSession={userId:user}
  const state={habilitado:true,protegido:true,xerife:false,tradicional:true,combate:false,liberado:true,acessoEfetivo:true,versaoAcesso:1,revisaoEstoque:1,estoque:[],pessoais:[],fichaAtualizada:stamp}
  let moves=0,receipts=0,op,ui
  const service={
   async rpc(name,args){
    check(args.p_mesa===room,'room')
    if(name==='plat02_ler_stash')return {data:state}
    if(name==='plat02_inventario')return {data:{protegido:true,tradicional:true,atualizada:stamp,itens:[],pendentes:[]}}
    if(name==='plat02_movimentar'){
     moves++
     op=args.p_op
     report({movement:op,direction:args.p_direcao,quantity:args.p_quantidade})
     throw Error('QA acknowledgement lost')
    }
    if(name==='plat02_recibo'){
     receipts++
     check(user===author&&args.p_op===expected&&args.p_encerrar===false,'receipt')
     report({receipt:expected,phase})
     return {data:{op:phase==='bad'?other:expected,situacao:'confirmado'}}
    }
    throw Error('rpc')
   },
   from(table){
    check(table==='fichas','table')
    return {select(){return this},eq(){return this},async maybeSingle(){
     return {data:{id:user===author?sheet:other,usuario_id:user,mesa_id:room,updated_at:stamp,dados:{}}}
    }}
   }
  }
  const prior=OS.activeMesaState,render=panel.render
  const hooks={getSupabaseClient:OS.getSupabaseClient,prepareStashWrite:OS.prepareStashWrite,applyStashSnapshot:OS.applyStashSnapshot}
  try{
   Object.assign(OS,{activeMesaState:seat(user),getSupabaseClient:()=>service,prepareStashWrite:async()=>true,applyStashSnapshot:()=>true})
   panel.render=(c,refs,actions,...extra)=>{ui={c,refs,actions};return render(c,refs,actions,...extra)}
   await OS.stash.refresh(()=>true,true)
   check(ui?.c?.data&&!ui.c.error,'refresh')
   if(phase==='move'){
    check(!pending().length,'existing operation')
    await ui.actions.move(ui.c,'depositar',{id:'qa-item',versao:1},1)
    check(moves===1&&op&&pending()[0]===op,'movement')
   }
  }finally{
   panel.render=render
   OS.stash.reset()
   OS.activeMesaState=prior
   Object.assign(OS,hooks)
  }
  return {op,moves,receipts,pending:pending(),block:block()}
 }
 async function unsaved(){
  OS.activeCharacterFilename=file
  const orig=Storage.prototype.setItem
  const old=$('#notas').value
  try{
   $('#notas').value='rascunho ainda não salvo'
   Storage.prototype.setItem=function(k,v){if(k===OS.STORAGE_KEY)throw Error('QA quota');return orig.call(this,k,v)}
   check(!OS.saveToStorage(),'write refusal')
   return block()
  }finally{Storage.prototype.setItem=orig;$('#notas').value=old}
 }
 window.qa={profile,stash,status,block,pending,different,unsaved,save,
  async seed(){
   view('mesa-screen')
   handle.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}))
   handle.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))
   view('home-screen')
   const own=seat(author)
   await OS.persistConfirmedSheet(own,sheet,{nome:'QA Proprietária'})
   OS.saveLinkedDraft(own,{nome:'QA em revisão',notas:'rascunho da criação'})
   await save(false)
   return profile()
  },
  async classify(){
   const offer=await t.core.invoke('channel_check')
   if(offer)await t.core.invoke('plugin:resources|close',{rid:offer.rid})
   return offer?.version||'current'
  },
  menu(){const b=$('#btn-home-check-updates');check(b.getClientRects().length,'menu');b.click();return true},
  accept(){const b=$('#os-update [data-accept]');check(b.textContent==='Baixar e instalar'&&!b.disabled,'offer');b.click();return true},
  dismiss(){const b=$('#os-update [data-dismiss]');check(b&&!b.disabled,'dismiss');b.click();return true}
 }
 return {origin:location.origin,version:await t.app.getVersion(),identifier:await t.app.getIdentifier(),local:await t.path.appLocalDataDir(),roaming:await t.path.appDataDir(),status:status(),tauri:OS.isTauri(),block:block()}
}
