const ok=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util')
const {randomUUID:U}=require('node:crypto')
const {fixture}=require('./check.cjs')

// Laço real storage → editor → SDK. DOM, autenticação e gravação local em memória.
function editor(ctx,api){
 const c=fixture(),o=c.OS
 c.clearInterval=clearInterval
 c.document.body={classList:{remove(){}}}
 c.mesa();c.load('storage')
 o.authSession={userId:ctx.user.p}
 c.crypto.randomUUID=U
 let form={},intercept
 const effects=[]
 const client=api.sdk(async(path,init,forward)=>{
   const url=new URL(path,'http://127.0.0.1')
   if(url.pathname!=='/fichas')return forward()
   const method=init.method
   const event={method}
   effects.push(event)
   if(method==='PATCH'){
     const body=JSON.parse(init.body)
     ok(!Object.hasOwn(body,'created_at'))
     for(const key of ['id','usuario_id','mesa_id','created_at','updated_at'])ok(url.searchParams.has(key))
     event.identity=url.searchParams.get('created_at').slice(3)
     event.revision=url.searchParams.get('updated_at').slice(3)
   }
   if(intercept?.method===method){
     const fn=intercept.fn
     intercept=null
     await fn(event)
   }
   const res=await forward()
   event.status=res.status
   if(event.discard){
     await res.arrayBuffer()
     throw new TypeError('Confirmação descartada pelo adaptador')
   }
   if(res.ok&&['PATCH','POST'].includes(method)){
     const rows=await res.clone().json()
     event.rows=Array.isArray(rows)?rows.length:Number(!!rows)
   }
   return res
 })
 Object.assign(o,{getSupabaseClient:()=>client,collectState:()=>structuredClone(form),
  showHomeScreen(){},resetMapCamera(){},teardownMesaRealtimeChannel(){},setMesaRealtimeStatusUi(){},
  switchMesaSidebarTab(){},setFreeEditMode(){},setReadOnlyMode(){},clearForm(){},applyState:d=>{form=structuredClone(d)},initCylinder(){},toCharacterFilename:s=>s,
  wrapCharacterPayload:data=>({meta:{},data}),saveCharacterFile:async()=>{},sanitizeCreature6BData:()=>({}),
  loadCustomNpcs:async()=>{},showMesaToast(){},$:()=>null})
 const open=async row=>{
   form=structuredClone(row.dados)
   if(row.mesa_id){
     o.activeMesaState={mesaId:row.mesa_id,currentUserId:ctx.user.p,playerFichaId:null,isMestre:false,playerSheets:[]}
     ok(await o.loadPlayerSheetForMesa(row.mesa_id,ctx.user.p))
     ok(c.sameCreation(row,o.activeMesaState._playerOrigin))
   }else{
     o.activeMesaState={gmEditingSheet:{mode:'custom',owner:ctx.user.p,customId:row.id,
       created_at:row.created_at,form:structuredClone(form),original:structuredClone(form),
       _uploadSuffix:encodeURIComponent(row.created_at)+'-'+U(),tipoFicha:'npc'}}
   }
 }
 const save=async nome=>{
   form.nome=nome
   ok(o.saveToStorage())
   return await o._lastSheetSavePromise
 }
 const drafts=()=>Object.keys(c.localStorage).filter(k=>k.startsWith('oeste.rascunho.')).map(k=>[k,c.localStorage[k]])
 return {c,o,client,effects,open,save,drafts,trap:(method,fn)=>{intercept={method,fn}}}
}

module.exports=async(ctx,api)=>{
 const {test,room,phase,user,sheet,report,data,one,audit}=ctx
 const {call,endpoint}=api
 const evidence=report.identity=[]
 async function remove(id){
   const del=await call(endpoint(id),'p',undefined,'DELETE')
   ok(del.rows===1&&!await sheet(id))
 }
 for(const linked of [false,true])for(const variant of ['rebase','intervalo','ausente']){
   const name='final-'+(linked?'tradicional':'avulsa')+'-'+variant
   phase(name)
   const r=linked?await room():null
   if(r)await remove(r.p)
   const id=U(),m=r?.m||null,model={freeEdit:true,isBestiaryCustom:true,tipo_ficha:'npc'}
   const payload={id,usuario_id:user.p,mesa_id:m,nome_personagem:'Eco',dados:{...data,mesa_id:m,...linked?{}:model}}
   const create=async()=>{
     const res=await call('/fichas','p',payload)
     ok(res.rows===1&&res.status===201&&res.value[0].id===id)
     return res.value[0]
   }
   const first=await create(),ed=editor(ctx,api)
   await ed.open(first)
   const log={name,created:first.created_at,events:ed.effects}
   evidence.push(log)
   let second,before
   const replace=async event=>{
     if(event){
       ok(ed.c.sameStamp(event.identity,first.created_at)&&ed.c.sameStamp(event.revision,first.updated_at))
       log.patchHeld=true
     }
     // Segunda sessão e auditoria SQL concluídas antes de liberar o PATCH.
     await remove(id)
     log.deleted=true
     if(variant==='ausente')return
     second=await create()
     before=await sheet(id)
     log.recreated=second.created_at
     ok(first.id===second.id&&!ed.c.sameStamp(first.created_at,second.created_at))
     ok(ed.c.sameCreation(before,second)&&eq(before.dados,payload.dados))
     log.before=ctx.hash(JSON.stringify(before))
   }
   const draft='Atrasada'
   if(variant==='intervalo')ed.trap('PATCH',replace)
   else await replace()
   const start=ed.effects.length
   const accepted=await ed.save(draft)
   const after=await sheet(id)
   const requests=ed.effects.slice(start)
   let kept=ed.drafts()
   const intended=kept.length===1&&kept[0][0].includes(user.p)&&kept[0][0].includes(id)&&
     (JSON.parse(kept[0][1]).state||JSON.parse(kept[0][1])).nome===draft
   const writes=requests.filter(x=>x.method!=='GET')
   const refused=variant==='intervalo'?log.patchHeld&&writes.length===1&&writes[0].rows===0:writes.length===0
   const intact=eq(after,before)
   log.after=after?ctx.hash(JSON.stringify(after)):null
   test(name,accepted===false&&intended&&refused&&intact&&requests.some(e=>e.method==='GET'&&e.status===200),
    {accepted,intended,refused,intact})
   ok(!accepted&&intended&&refused&&intact)
   // O diálogo é simulado. A transição e a persistência são do produto.
   let confirmations=0
   ed.c.window.confirm=()=>{confirmations++;return true}
   if(linked)await ed.o.leaveMesaScreen()
   else await ed.o.onStandaloneFreeEditClosed()
   const archived=ed.drafts()
   const originalKept=archived.some(([key,raw])=>key===kept[0][0]&&raw===kept[0][1])
   const copy=archived.find(([key])=>key.includes('.conflito.'))
   const doc=copy&&JSON.parse(copy[1])
   const exitOk=confirmations===1&&originalKept&&doc?.state.nome===draft&&
     ed.c.sameStamp(doc.origin?.created_at||doc.created_at,first.created_at)&&
     !(linked?ed.o.activeMesaState.mesaId:ed.o.activeMesaState.gmEditingSheet)
   test(name+'-saida',exitOk&&eq(await sheet(id),before),{confirmations,originalKept})
   kept=archived
   if(second){
     await ed.open(second)
     const saved=await ed.save('Nova')
     const fresh=await sheet(id)
     test(name+'-edicao-B',saved===true&&ed.c.sameCreation(fresh,second)&&
       fresh.updated_at!==before.updated_at&&fresh.nome_personagem==='Nova'&&
       eq(fresh.dados,{...before.dados,nome:'Nova'})&&eq(ed.drafts(),kept),
       {saved,preserved:eq(ed.drafts(),kept),nameChanged:fresh.nome_personagem==='Nova'})
   }
 }
 phase('mesma-criacao')
 const r=await room()
 const row=(await call(endpoint(r.p),'p',undefined,'GET')).value[0]
 const ed=editor(ctx,api)
 await ed.open(row)
 const gained={...row.dados,dinheiro:'798',nota:'outra',inventoryItems:[...row.dados.inventoryItems,{...ctx.med,id:'extra'}]}
 ok((await api.patch(row,gained)).rows===1)
 const saved=await ed.save('Mesmo')
 const acquired=await sheet(row.id)
 test('mesma-criacao',saved&&eq(acquired.dados,{...gained,nome:'Mesmo'})&&ed.c.sameCreation(row,acquired),saved)
 for(const n of [1,0]){
   const latest=await ed.c.latestSheet(ed.client,row)
   ok.equal(latest.dados.inventoryItems.length,n+1)
   const intended={...latest.dados,inventoryItems:latest.dados.inventoryItems.slice(0,n)}
   const res=await ed.c.writeSheet(ed.client,latest,intended,{},row)
   const actual=await sheet(r.p)
   // Comparar conteúdo, inclusive os arrays da VM que têm outro protótipo.
   const proof={status:res.status,rows:ed.effects.at(-1).rows,confirmed:ed.c.confirmedSheet(res.data,row,intended),
     sameRealmComparison:eq(actual.dados,intended),contents:eq(actual.dados,structuredClone(intended)),
     qty:actual.dados.inventoryItems.length,stamp:!ed.c.sameStamp(actual.updated_at,latest.updated_at),
     sql:(await one('select dados=$2::jsonb and created_at=$3::timestamptz and usuario_id=$4 and mesa_id=$5 as exact from fichas where id=$1',
       [r.p,JSON.stringify(intended),row.created_at,user.p,r.m],audit)).exact}
   test(n?'remocao-parcial':'remocao',proof.confirmed&&proof.status===200&&proof.rows===1&&proof.contents&&proof.sql&&proof.qty===n&&proof.stamp,proof)
 }
 report.models=[]
 for(const mode of ['normal','existente','excluido','recriado']){
   phase('modelo-'+mode)
   const ed=editor(ctx,api),source={mode:'custom',tipoFicha:'npc',owner:user.p,_uploadSuffix:U()}
   ed.o.activeMesaState={gmEditingSheet:source}
   if(mode!=='normal')ed.trap('POST',e=>{e.discard=true})
   const initial=await ed.save('Modelo')
   const id=source.insertId,first=await sheet(id)
   const log={mode,initial,events:ed.effects}
   report.models.push(log)
   ok(first&&first.usuario_id===user.p&&!first.mesa_id&&first.dados.nome==='Modelo'&&first.dados.isBestiaryCustom)
   if(mode==='normal'){
     const edited=await ed.save('Editado')
     const updated=await sheet(id)
     test('modelo-normal',initial&&edited&&ed.c.sameCreation(first,updated)&&updated.dados.nome==='Editado'&&!ed.drafts().length,edited)
     const copy=await ed.o.saveCustomNpcToSupabase(first.dados,null,'npc')
     test('copia-intencional',!!copy&&copy.id!==id&&(await sheet(copy.id)).dados.nome==='Modelo'&&eq(await sheet(id),updated),!!copy)
     continue
   }
   ok(!initial&&ed.drafts().length===1)
   if(mode!=='existente')await remove(id)
   if(mode==='recriado'){
     const created=await call('/fichas','p',{id,usuario_id:user.p,mesa_id:null,nome_personagem:'Modelo',dados:first.dados})
     ok(created.rows===1&&!ed.c.sameStamp(created.value[0].created_at,first.created_at))
   }
   const count=async()=>Number((await one('select count(*) n from fichas where usuario_id=$1 and mesa_id is null',[user.p],audit)).n)
   const before=await sheet(id),n=await count(),i=ed.effects.length
   const retry=await ed.save('Rascunho')
   const kept=ed.drafts(),reads=ed.effects.slice(i)
   test('modelo-'+mode,retry===false&&reads.length===1&&reads[0].method==='GET'&&reads[0].status===200&&
     eq(await sheet(id),before)&&n===await count()&&kept.length===1&&JSON.parse(kept[0][1]).nome==='Rascunho'&&
     source.insertId===id&&!source.customId,{retry,reads:reads.length,kept:kept.length})
 }
}
