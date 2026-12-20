'use strict'
const ok=require('node:assert/strict'),{randomUUID:U,createHmac}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {chromium,options,settings,isolate,point,access}=require('./chrome.cjs')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const origin='http://127.0.0.1'
module.exports=async ctx=>{
 const {test,report,phase,guard,user,jwt,ports,sheet,npcs,npc,med,one,audit,room,q,sleep}=ctx
 const base='http://127.0.0.1:'+ports[1]
 const sign=who=>{
   const p=enc({typ:'JWT',alg:'HS256'})+'.'+enc({role:'authenticated',sub:user[who],session_id:U(),exp:Math.floor(Date.now()/1000)+1200})
   return p+'.'+createHmac('sha256',jwt).update(p).digest('base64url')
 }
 const timings=report.http=[]
 async function send(path,init){
   const u=new URL(base+path)
   ok.equal(u.origin,base)
   const start=Date.now()
   const res=await fetch(u,{...init,redirect:'error',signal:AbortSignal.timeout(6500)})
   timings.push([init.method,res.status,Date.now()-start])
   return res
 }
 phase('api-ready')
 for(let i=0;i<10;i++){
   await sleep(800);await guard()
   try{
    const res=await send('/fichas?limit=0',{method:'GET',headers:{Authorization:'Bearer '+sign('p')}})
    await res.arrayBuffer()
    if(res.ok){report.server=res.headers.get('server');break}
    if(i===9)throw Error()
   }catch(e){if(i===9||e.name==='TimeoutError')throw e}
 }
 const call=async(path,who,body,method='POST',headers={},ignore=false)=>{
   await guard()
   const res=await send(path,{method,headers:{Origin:origin,...who?{Authorization:'Bearer '+sign(who)}:{},'Content-Type':'application/json',Prefer:'return=representation',...headers},body:JSON.stringify(body)})
   if(ignore){await res.arrayBuffer();return}
   const t=await res.text(),value=t?JSON.parse(t):null
   return {status:res.status,value,code:value?.code,rows:Array.isArray(value)?value.length:null}
 }
 const endpoint=id=>'/fichas?id=eq.'+id
 const rev=row=>row.id+'/'+(row.updated_at??'null')
 const patch=(row,dados,h=rev(row),who='p')=>call(endpoint(row.id),who,{dados},'PATCH',h===false?{}:{'x-plat02-revision':h})
 const compact=x=>[x.status,x.code||x.rows]
 const denied=x=>x.status===401||x.status===403||x.code==='PT409'||x.status===200&&x.rows===0
 const rpc=(name,body,who='p',ignore=false)=>call('/rpc/plat02_'+name,who,body,'POST',{},ignore)
 report.routes=await q(`select proname,proargnames,prosecdef,has_function_privilege('authenticated',oid,'execute') as app from pg_proc where pronamespace='public'::regnamespace and proname like 'plat02_%' order by 1`)
 const readMode=async(t,who='p')=>{
   const read=()=>rpc('ler_stash',{p_mesa:t.m,p_ficha:t[who]},who)
   let res=await read()
   if(res.code==='PGRST202'&&!report.reload){
     report.reload=true
     await q("notify pgrst, 'reload schema'")
     await sleep(1200)
     res=await read()
   }
   if(res.status!==200||typeof res.value?.protegido!=='boolean'){
     report.discoveryFailure=compact(res)
     throw Error('discovery')
   }
   return res.value
 }
 for(const route of ['plat02_movimentar','plat02_ler_stash','plat02_acesso','plat02_gravar_npcs_se_iguais'])
   ok(report.routes.some(r=>r.proname===route&&r.app))


 const tokens={p:sign('p'),b:sign('b'),gm:sign('gm')}
 const {site,requests,flags,barrier,close}=await require('./relay.cjs')(ctx,tokens)
 const traffic=report.traffic={blocked:0,server:true,errors:[],profiles:[],failed:[]}
 const events=report.steps=[]
 let actorA,other,gm,profile,owner,secondary
 function step(label){phase(label);events.push({label,offset:requests.length})}
 async function player(context,who){
  await isolate(context,site,traffic)
  const page=context.pages()[0]||await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>traffic.errors.push(e.stack?.match(/[\w-]+\.js:\d+:\d+/)?.[0]||e.name))
  page.on('request',r=>{
   if(r.method()==='POST'&&r.url().endsWith('/rpc/plat02_movimentar')){
    (traffic.posted??=[]).push(r.postDataJSON().p_op)
   }
  })
  page.on('requestfailed',r=>{
   if(r.url().startsWith(site+'/rest/v1/'))traffic.failed.push([who,r.method(),new URL(r.url()).pathname.split('/').pop(),r.failure()?.errorText?.slice(0,40)])
  })
  const s={who,page,accept:true,dialogs:[]}
  page.on('dialog',async d=>{s.dialogs.push([d.type(),s.accept]);await (s.accept?d.accept():d.dismiss())})
  s.init=async m=>{
   await guard()
   await page.goto(site+'/index.html',{timeout:17000})
   const opened=await page.evaluate(async({uid,token,m})=>{
    const o=window.OS
    o.SUPABASE_URL=location.origin
    const {inventoryResponse}=await import('/js/stashRpc.js')
    const {observeFetch}=await import('/js/updateSafety.js')
    const api=window.supabase.createClient(location.origin,'local-only',{
     auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:async()=>token,
     global:{fetch:(input,init)=>inventoryResponse(input,observeFetch(input,init))}})
    o.getSupabaseClient=()=>api
    o.authSession={userId:uid,email:uid+'@example.invalid',username:uid.slice(0,8)};o.isAuthenticated=()=>true;o.verifyAuthSession=async()=>true
    o.getCurrentUserId=async()=>uid
    o.subscribeMesaRealtimeChannel=()=>{}
    o.teardownMesaRealtimeChannel=async()=>{}
    o.hideAuthScreens?.()
    return m?await o.openMesa(m):true
   },{uid:user[who],token:tokens[who],m})
   ok(opened)
  }
  s.dialog=page.locator('#stash-panel')
  s.button=re=>s.dialog.getByRole('button',{name:re})
  s.text=()=>s.dialog.innerText()
  s.status=()=>s.dialog.locator('[role=status]').textContent()
  s.wait=async re=>{
   await s.dialog.locator('[role=status]').filter({hasText:re}).waitFor()
   events.at(-1).visible??=[]
   events.at(-1).visible.push([who,(await s.status()).slice(0,150)])
  }
  s.open=async(re,expanded=true)=>{
   if(expanded){
    await point(page,'btn-mesa-tab-fichas');await page.waitForTimeout(300)
   }
   await point(page,expanded?'btn-stash-fichas':'btn-stash')
   await s.wait(re)
  }
  s.close=async()=>{await s.dialog.locator('[data-dismiss]').click();await s.dialog.waitFor({state:'hidden'})}
  s.refresh=async re=>{
   const next=page.waitForResponse(r=>r.url().endsWith('/rpc/plat02_ler_stash'))
   await Promise.all([next,s.dialog.locator('[data-update]').click()])
   await s.wait(re)
  }
  s.mine=()=>s.button(/^Minha ficha$/i).click()
  s.stock=()=>s.button(/^Depósito$/i).click()
  s.openItem=async(re,id='med')=>{
   const card=s.dialog.locator('article[data-key="'+id+'"]')
   await card.waitFor()
   ok((await card.innerText()).includes('× 1'))
   return card.getByRole('button',{name:re})
  }
  s.act=async(re,id)=>{const b=await s.openItem(re,id);await b.click()}
  s.confirm=async(re,id)=>{await s.act(re,id);await s.wait(/Confirmado/)}
  return s
 }
 async function persistent(){
  owner=await chromium.launchPersistentContext(profile,{...options,...settings})
  const pid=await owner.browser().newBrowserCDPSession()
  const procs=await pid.send('SystemInfo.getProcessInfo')
  traffic.profiles.push(procs.processInfo.find(x=>x.type==='browser').id)
  await pid.detach()
  actorA=await player(owner,'p')
 }
 const statusLive=/Depósito liberado/,blocked=/Depósito bloqueado/,dep=/^Depositar$/i,take=/^Retirar$/i
 const moves=()=>requests.filter(x=>x.name==='plat02_movimentar')
 const count=(arr,id)=>arr.filter(e=>e.id===id).reduce((n,e)=>n+e.qty,0)
 const auditLog=report.sql=[]
 async function inspect(r,id='med'){
  const row=await one(`select c.habilitado,c.liberado,c.versao_acesso,c.revisao_estoque,
   com13_integridade.plat02_combate(m.combate_ativo) combat,
   (select jsonb_agg(jsonb_build_array(case when e.em_stash then 1 when e.ficha=$2 then 0 when e.ficha=$3 then 2 else -1 end,
      e.estado->'qty',e.versao::text)) from com13_integridade.equipamentos e where e.mesa=m.id and e.arma=$4 and not e.retirado) ledger,
   (select coalesce(jsonb_agg(op order by op),'[]') from com13_integridade.movimentos_equipamento where mesa=m.id) ops,
   (select md5(string_agg(to_jsonb(f)::text,'|' order by id)) from fichas f where f.mesa_id=m.id) sheets
   from mesas m join com13_integridade.stash_controle c on c.mesa=m.id where m.id=$1`,[r.m,r.p,r.b,id],audit)
  const projection=[]
  for(const k of ['p','b']){
   const f=await sheet(r[k])
   ok(f.usuario_id===user[k]&&f.mesa_id===r.m)
   projection.push(count(f.dados.inventoryItems,id))
  }
  const vector=[0,0,0]
  ok.equal(row.ledger.length,1)
  const [where,n]=row.ledger[0]
  ok(where>=0&&n===1)
  vector[where]=n
  auditLog.push({step:events.at(-1).label,m:r.m,id,...row,projection,vector})
  ok.deepEqual(projection,[vector[0],vector[2]])
  return {...row,vector}
 }
 async function verify(r,where,id){
  const state=await inspect(r,id)
  ok.equal(state.vector[where],1)
  return state
 }
 function receipt(state,x){
  ok(x.status===200&&x.op===x.replyOp&&x.op)
  ok.equal(state.ops.filter(v=>v===x.op).length,1)
 }
 const pause=(r,on)=>q("select com13_integridade.plat02_disponibilidade($1,$2,$3,(select versao_acesso from com13_integridade.stash_controle where mesa=$1),false,true)",[r.m,!on,U()])
 async function unlock(r){
  await gm.init(r.m);await gm.open(blocked,false)
  await gm.button(/^Liberar$/i).click();await gm.wait(/liberado.*Confirmado/)
  ok((await inspect(r)).liberado)
 }
 async function pair(r){
  await Promise.all([actorA.init(r.m),other.init(r.m)])
  await Promise.all([actorA.open(statusLive),other.open(statusLive)])
 }
 try{
  step('start')
  profile=fs.mkdtempSync(path.join(os.tmpdir(),'oeste-'+report.run+'-'))
  await persistent()
  secondary=owner.browser()
  other=await player(await secondary.newContext(settings),'b')
  gm=await player(await secondary.newContext(settings),'gm')
  const a=actorA,b=other


  step('layout')
  const free=await room(),isolated=await room(true),r=await room(true)
  const control=await verify(isolated,0)
  await a.init(free.m)
  const offset=requests.length
  report.layout=await access(a.page,false)
  ok.equal(requests.slice(offset).filter(x=>x.name==='plat02_ler_stash').length,9)
  ok.equal(moves().length,0)
  await a.open(/sem depósito provisionado/)
  ok.equal((await one('select count(*)::int n from com13_integridade.stash_controle where mesa=$1',[free.m],audit)).n,0)
  test('layout',true)
  step('A-pausa')
  await pause(r,true)
  await a.init(r.m);await a.open(/Pausa técnica/)
  await a.mine()
  ok(await (await a.openItem(dep)).isDisabled())
  ok(await a.button(/^Consumir$/i).isEnabled())
  ok(!(await verify(r,0)).habilitado)
  await pause(r,false)
  step('A-bloqueado')
  await a.refresh(blocked);await a.stock()
  ok.equal(await a.button(/^Liberar$/i).count(),0)
  const initial=await verify(r,0)
  const negative=await rpc('acesso',{p_mesa:r.m,p_op:U(),p_versao:initial.versao_acesso,p_acao:'liberar'})
  report.playerAccess=compact(negative)
  ok([401,403].includes(negative.status))
  ok.deepEqual(await inspect(r),initial)
  step('A-liberar')
  await unlock(r)
  await a.refresh(statusLive);await a.mine()
  ok(await (await a.openItem(dep)).isEnabled())
  await gm.button(/^Bloquear$/i).click();await gm.wait(/bloqueado.*Confirmado/)
  const locked=await verify(r,0);ok(!locked.liberado)
  step('A-desatualizado')
  await a.act(dep)
  await a.wait(blocked)
  ok.deepEqual(await inspect(r),locked)
  ok.equal(moves().length,0)
  await gm.button(/^Liberar$/i).click();await gm.wait(/liberado.*Confirmado/)
  await a.refresh(statusLive);await a.mine()
  await b.init(r.m);await b.open(statusLive)
  test('A',true)
  step('B-cancelado')
  const before=await verify(r,0)
  a.accept=false
  await a.act(dep)
  await sleep(150)
  ok.deepEqual(a.dialogs.at(-1),['confirm',false])
  a.accept=true
  ok.deepEqual(await inspect(r),before);ok.equal(moves().length,0)
  step('B-deposito')
  await a.confirm(dep)
  const held=await verify(r,1);receipt(held,moves()[0])
  ok.equal(held.ops.length,before.ops.length+1)
  await b.refresh(statusLive);await b.stock()
  ok(await (await b.openItem(take)).isEnabled())
  step('B-retirada')
  await b.confirm(take)
  const end=await verify(r,2);receipt(end,moves()[1])
  ok.equal(end.ops.length,held.ops.length+1)
  ok(moves().length===2&&moves()[0].op!==moves()[1].op)
  await a.refresh(statusLive);await a.stock()
  ok.match(await a.text(),/depósito está vazio/)
  await b.mine();ok(await (await b.openItem(dep)).isEnabled())
  ok.deepEqual(await inspect(isolated),control)
  test('B',true,{ops:moves().map(x=>x.op)})
  step('C-preparo')
  const c=await room(true)
  await unlock(c);await pair(c)
  await a.mine();await a.confirm(dep)
  const c0=await verify(c,1)
  await a.stock();await b.refresh(statusLive)
  const buttons=await Promise.all([a.openItem(take),b.openItem(take)])
  step('C-disputa')
  const countBefore=moves().length
  barrier(c.m)
  await Promise.all(buttons.map(btn=>btn.click()))
  await Promise.all([a,b].map(s=>s.wait(/Confirmado|mudou|ocupada|atualiz|indisponível|revogado|autorizad|confira/i)))
  const attempts=moves().slice(countBefore)
  ok.equal(attempts.length,2)
  ok.equal(new Set(attempts.map(e=>e.op)).size,2)
  const won=attempts.find(x=>x.status===200),lost=attempts.find(x=>x.status>=400)
  ok(won&&lost&&won.actor!==lost.actor&&['PT409','55P03','42501','55000','22023'].includes(lost.code))
  ok(Math.max(...attempts.map(x=>x.sent))<Math.min(...attempts.map(x=>x.end)))
  await (won.actor==='p'?a:b).wait(/Confirmado/)
  await (lost.actor==='p'?a:b).wait(/mudou|ocupada|desatualiz|confira os dados|indisponível/i)
  const c1=await verify(c,won.actor==='p'?0:2)
  receipt(c1,won);ok(!c1.ops.includes(lost.op)&&c1.ops.length===c0.ops.length+1)
  for(const s of [a,b]){
   await s.refresh(statusLive)
   await s.dialog.getByText(/depósito está vazio/).waitFor()
   ok.match(await s.text(),/depósito está vazio/)
   await s.mine()
   ok.equal(await s.dialog.locator('article[data-key="med"]').count(),s.who===won.actor?1:0)
  }
  test('C',true,{won:won.actor,refused:lost.code})
  step('D-corte')
  const d=await room(true)
  await unlock(d);await a.init(d.m);await a.open(statusLive);await a.mine()
  const d0=await verify(d,0),index=moves().length
  flags.auditCut=async op=>{
   const after=await verify(d,1)
   ok.equal(after.ops.filter(x=>x===op).length,1)
   report.cutConfirmed=op
  }
  flags.drop='plat02_movimentar'
  await a.act(dep)
  await a.dialog.getByText(/Resultado desconhecido · depositar/i).waitFor()
  await a.wait(/Resultado desconhecido/)
  const dx=moves()[index]
  ok(dx.cut&&traffic.posted.filter(x=>x===dx.op).length===1&&traffic.failed.some(([who,method,name])=>who==='p'&&name==='plat02_movimentar'&&method==='POST'))
  const d1=await verify(d,1);receipt(d1,dx);ok.equal(d1.ops.length,d0.ops.length+1)
  step('D-recibo')
  await a.close();await a.open(/Confirmado/)
  const look=requests.filter(x=>x.name==='plat02_recibo'&&x.op===dx.op)
  ok(look.length===1&&look[0].status===200&&look[0].replyOp===dx.op)
  ok.equal(moves().length,index+1);ok.equal(traffic.posted.filter(x=>x===dx.op).length,1)
  ok.deepEqual(await inspect(d),d1)
  await a.stock();ok(await (await a.openItem(take)).isEnabled())
  test('D',true,{op:dx.op})
  step('E-preparo')
  const live=await room(true,false,true)
  const map=U(),token=U()
  await q("update mesas set mapas=$2,mapa_ativo_jogadores_id=$3 where id=$1",[live.m,JSON.stringify([{id:map,slot:1,nome:'Lab',grid_cols:24}]),map])
  await q("insert into mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,iniciativa,visible_to_players) values($1,$2,$3,'player',$4,$5,'Lab',65,true)",[token,live.m,map,live.p,user.p])
  await unlock(live);await pair(live)
  await a.mine();await a.confirm(dep)
  await verify(live,1)
  step('E-combate')
  const fight=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'iniciar',p_participantes:[{token_id:token,modo:'ficha',prioridade:1}]})
  ok(fight.status===200&&fight.value?.combate?.id)
  const active=await verify(live,1),p0=moves().length
  ok(active.combat)
  await Promise.all([a,b].map(s=>s.refresh(/Combate.*suspensas/)))
  ok(await (await a.openItem(dep,'reserva2')).isDisabled())
  ok(await (await b.openItem(take)).isDisabled())
  const deniedCombat=report.deniedCombat=[]
  for(const [who,id,dir] of [['p','reserva2','depositar'],['b','med','retirar']]){
   const state=await readMode(live,who)
   ok(state.combate&&!state.acessoEfetivo&&state.liberado===active.liberado)
   const entry=(who==='p'?state.pessoais:state.estoque).find(x=>x.id===id)
   const attempt=await rpc('movimentar',{p_mesa:live.m,p_op:U(),p_direcao:dir,p_ficha:live[who],p_item:id,p_quantidade:1,p_versao_item:entry.versao,p_versao_acesso:state.versaoAcesso,p_ficha_atualizada:state.fichaAtualizada},who)
   deniedCombat.push([who,dir,...compact(attempt),attempt.value?.message==='COMBATE_ATIVO'])
   ok(attempt.code==='PT409'&&attempt.value.message==='COMBATE_ATIVO')
  }
  ok.deepEqual(await inspect(live),active);ok.equal(moves().length,p0)
  step('E-retorno')
  const closed=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'encerrar',p_versao:fight.value.combate.versao,p_combate_id:fight.value.combate.id})
  ok(closed.status===200&&!(await inspect(live)).combat)
  if(!(await readMode(live)).acessoEfetivo)await unlock(live)
  await b.refresh(statusLive);await b.confirm(take)
  receipt(await verify(live,2),moves().at(-1))
  test('E',true)


  step('F-origem')
  const f=await room(),original=await sheet(f.p)
  await a.init(f.m)
  await point(a.page,'btn-mesa-tab-fichas');await sleep(330)
  const result=report.draft={original:original.created_at}
  const del=await call(endpoint(f.p),'p',undefined,'DELETE')
  ok(del.rows===1&&!await sheet(f.p))
  const insert=await call('/fichas','p',{id:f.p,usuario_id:user.p,mesa_id:f.m,nome_personagem:'Segunda',dados:{...original.dados,nome:'Segunda',dinheiro:'900'}})
  ok(insert.status===201&&insert.rows===1)
  const replacement=await sheet(f.p)
  result.replacement=replacement.created_at
  ok(original.id===replacement.id&&original.created_at!==replacement.created_at)
  const save=async s=>{
   await s.page.locator('#btn-salvar').click()
   return s.page.evaluate(async()=>!!await OS._lastSheetSavePromise)
  }
  const draft='Anotacao anterior'
  await a.page.locator('#nome').fill(draft)
  ok(!await save(a))
  const name=a.page.locator('#nome')
  await name.focus()
  await a.page.keyboard.press('Control+a')
  const selection=()=>name.evaluate(el=>[el.value,el.selectionStart,el.selectionEnd])
  const range=await selection()
  ok.deepEqual(range,[draft,0,draft.length])
  await a.open(/sem depósito provisionado/)
  await a.close()
  ok.deepEqual(await selection(),range)
  result.keptSelection=true
  a.accept=false
  await a.page.locator('#btn-mesa-voltar').click()
  await sleep(500)
  ok.deepEqual(a.dialogs.at(-1),['confirm',false])
  ok.equal(await a.page.inputValue('#nome'),draft)
  a.accept=true
  await a.page.locator('#btn-mesa-voltar').click()
  await a.page.waitForFunction(()=>!OS.activeMesaState.mesaId)
  ok.deepEqual(a.dialogs.at(-1),['confirm',true])
  const archive=async s=>s.page.evaluate(([id,uid])=>{
    const keys=Object.keys(localStorage).filter(k=>k.startsWith('oeste.rascunho.'+uid+'.conflito.'+id+'.'))
    return keys.map(k=>JSON.parse(localStorage.getItem(k)))
  },[f.p,user.p])
  const saved=await archive(a)
  ok(saved.length===1&&saved[0].state.nome===draft&&saved[0].origin.created_at!==insert.value[0].created_at)
  ok(saved[0].origin.usuario_id===user.p&&saved[0].origin.id===f.p&&saved[0].origin.mesa_id===f.m)
  ok.equal((await one('select $1::timestamptz=$2::timestamptz same',[saved[0].origin.created_at,original.created_at],audit)).same,true)
  ok.deepEqual(await sheet(f.p),replacement)
  await b.init(f.m)
  ok.equal((await archive(b)).length,0)
  ok.notEqual(await b.page.inputValue('#nome'),draft)
  step('F-reinicio')
  await secondary.close();owner=null;secondary=null
  await persistent()
  ok.notEqual(traffic.profiles[0],traffic.profiles[1])
  const fresh=actorA
  await fresh.init(f.m)
  await point(fresh.page,'btn-mesa-tab-fichas');await sleep(950)
  ok.deepEqual(await archive(fresh),saved)
  ok.equal(await fresh.page.inputValue('#nome'),'Segunda')
  ok.deepEqual(await sheet(f.p),replacement)
  result.archive=true;result.intact=true
  await fresh.page.locator('#nome').fill('Legitima')
  ok(await save(fresh))
  const edited=await sheet(f.p)
  ok(edited.dados.nome==='Legitima'&&edited.created_at===replacement.created_at&&edited.updated_at!==replacement.updated_at)
  ok.deepEqual(edited.dados.inventoryItems,replacement.dados.inventoryItems)
  ok.deepEqual(await archive(fresh),saved)
  result.edited=true
  step('G-proximos')
  const pos=requests.length
  await fresh.page.locator('#nome').fill('Proxima')
  await fresh.page.waitForFunction(()=>OS.$('save-status').textContent==='Salvo na mesa'&&!OS.saveTimer)
  const automatic=await sheet(f.p)
  ok(automatic.dados.nome==='Proxima'&&automatic.updated_at!==edited.updated_at)
  ok(await save(fresh))
  const manual=await sheet(f.p)
  const writes=requests.slice(pos).filter(r=>r.method==='PATCH'&&r.name==='fichas')
  report.saves={count:writes.length,delta:writes.at(-1)?.sent-writes[0]?.sent,
   stamps:[edited.updated_at,automatic.updated_at,manual.updated_at],equal:ctx.hash(JSON.stringify(automatic.dados))===ctx.hash(JSON.stringify(manual.dados))}
  ok(writes.length===2&&writes.every(x=>x.rows===1&&x.id===f.p)&&manual.updated_at!==automatic.updated_at)
  ok.deepEqual(automatic.dados,manual.dados)
  test('G',true)
  step('F-modelos')
  // A fixture de baseline.cjs habilita RLS em usuarios sem política de INSERT.
  // A identidade deve existir pelo gatilho e a tentativa auxiliar não pode alterá-la.
  const profileState=async()=>one(`select c.relrowsecurity as rls,
    has_table_privilege('authenticated',c.oid,'INSERT') as grant_insert,
    (select count(*)::int from pg_policy where polrelid=c.oid and polcmd in ('a','*')) as policies,
    (select count(*)::int from public.usuarios where id=$1) as profiles,
    (select md5(to_jsonb(u)::text) from public.usuarios u where id=$1) as fingerprint
    from pg_class c where c.oid='public.usuarios'::regclass`,[user.p],audit)
  const prior=await profileState()
  ok(prior.rls&&prior.policies===0&&prior.profiles===1&&prior.fingerprint)
  const models=report.models=[]
  for(const lost of [false,true]){
   await fresh.init(null)
   await fresh.page.evaluate(()=>OS.openBestiarioModal({tab:'custom'}))
   await fresh.page.locator('#btn-bestiario-criar').click()
   const start=requests.length
   if(lost)flags.drop='fichas'
   await fresh.page.locator('#nome').fill(lost?'Incerta':'Criado')
   await fresh.page.locator('#save-status').filter({hasText:lost?/sem confirma/:/confirmada/}).waitFor()
   const changes=()=>requests.slice(start).filter(x=>x.name==='fichas'&&x.method!=='GET')
   const op=changes()[0]
   ok(changes().length===1&&op.status===201&&op.rows===1&&op.id)
   const model=await sheet(op.id)
   ok(model.usuario_id===user.p&&model.mesa_id===null&&model.dados.isBestiaryCustom)
   const effect={id:op.id,lost,created:true}
   models.push(effect)
   if(!lost)continue
   ok(op.cut&&traffic.failed.some(x=>x[1]==='POST'&&x[2]==='fichas'))
   const removed=await call(endpoint(op.id),'p',undefined,'DELETE')
   ok(removed.rows===1&&!await sheet(op.id))
   const boundary=requests.length
   ok(!await save(fresh))
   ok(requests.slice(boundary).some(x=>x.name==='fichas'&&x.method==='GET'&&x.status===200))
   ok(changes().length===1&&!await sheet(op.id))
   effect.removed=true
   effect.posts=changes().length
   effect.absent=!await sheet(op.id)
   ok.equal(await fresh.page.inputValue('#nome'),'Incerta')
   ok(await fresh.page.evaluate(()=>OS.activeMesaState.gmEditingSheet.creationConflict))
  }
  test('F',true)
  ok.deepEqual(await inspect(isolated),control)
  ok.equal(traffic.failed.length,2)
  const profileCalls=requests.filter(x=>x.name==='usuarios')
  report.profile={prior,after:await profileState(),attempts:profileCalls.length,
   writeSucceeded:profileCalls.some(x=>x.status>=200&&x.status<300)}
  ok.deepEqual(report.profile.after,prior)
  ok(profileCalls.length===3&&profileCalls.every(x=>x.actor==='p'&&x.status===403&&x.code==='42501'))
  ok(!traffic.blocked&&!traffic.errors.length&&!report.relayFaults.length)
 }catch(e){
  report.problem={type:e.name,step:events.at(-1)?.label,site:e.stack?.match(/[\w-]+\.cjs:\d+:\d+/g)?.slice(0,4)}
  for(const s of [actorA,other,gm])if(s&&!s.page.isClosed()){
   try{
    const status=await s.page.evaluate(()=>[OS.$('stash-panel')?.open,OS.$('stash-panel')?.querySelector('[role=status]')?.textContent?.slice(0,130),OS.$('save-status')?.textContent?.slice(0,100)])
    report.problem[s.who]=status
   }catch{}
  }
  throw e
 }finally{
  const closed=await Promise.allSettled([owner?.browser().close(),close()])
  traffic.closed=closed.every(x=>x.status==='fulfilled')
  if(profile&&closed[0].status==='fulfilled'){
   ok(path.dirname(profile)===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('oeste-'+report.run+'-')&&!fs.lstatSync(profile).isSymbolicLink())
   fs.rmSync(profile,{recursive:true,maxRetries:3,retryDelay:300})
   traffic.removed=!fs.existsSync(profile)
  }
  ok(traffic.closed&&traffic.removed)
 }
}
