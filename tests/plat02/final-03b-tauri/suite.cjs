'use strict'
const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const fs=require('node:fs'),path=require('node:path')
const {launch,validate}=require('./native.cjs')
module.exports=async function suite(ctx,shared,report){
 const {guard,user,one,audit,sheet,room,sleep}=ctx
 const {id,tokens,infra:{rpc,readMode,call,endpoint}}=shared
 const {info,p}=validate(id)
 const events=report.steps=[],dialogs=report.dialogs=[],clicks=report.clicks=[]
 report.browserErrors=[]
 const ui=await require('./server.cjs')({...ctx,report,get step(){return events.at(-1)?.label}},info,tokens)
 const requests=ui.trace,probe=ui.probe,read=sel=>probe('read',sel),state=()=>probe('info')
 function step(label){ctx.phase(label);ctx.step=label;events.push({label,offset:requests.length})}
 let instance,who,r
 const nav='#stash-panel',deposit='Depositar',withdraw='Retirar',mine='Minha ficha',stock='Depósito'
 const live=/Depósito liberado/,blocked=/Depósito bloqueado/,off=/sem depósito provisionado/
 const card=(id='med')=>nav+' article[data-key="'+id+'"]'
 async function wait(check,name){
  const end=Date.now()+11000
  while(Date.now()<end){
   ok(ctx.alive())
   const value=await check()
   if(value)return value
   await sleep(100)
  }
  throw Object.assign(Error('waiting'),{condition:name})
 }
 async function boot(){
  await guard()
  const tag=report.name+'-'+(report.boots?.length||0)
  await ctx.readProbe('antes-'+tag)
  const launchPromise=launch(id,report,ui)
  const during=ctx.readProbe('abrindo-'+tag).then(()=>null,e=>e)
  instance=await launchPromise
  const failed=await during
  if(failed)throw failed
  await ctx.readProbe('depois-'+tag)
  const check=await call(endpoint(r.p),'p',undefined,'GET')
  const independent=await sheet(r.p)
  ok(check.status===200&&check.rows===1&&check.value[0].id===independent.id)
  instance.log.postcheck=[check.status,check.rows,r.p]
  await guard()
 }
 async function locate(sel,v){
  return wait(async()=>{
   const b=await probe('locate',sel,v)
   return b?.hit&&b
  },'hit '+sel+' '+(v||''))
 }
 async function click(sel,v,answer){
  const b=await locate(sel,v)
  ok(!b.disabled)
  const at=ui.events.length
  ok(await instance.control('click',b.x,b.y))
  const log={sel,v,target:b.id,x:b.x,y:b.y,step:ctx.step}
  clicks.push(log)
  if(answer!==undefined){
   await sleep(450)
   const via=await instance.control('dialog',answer?13:27)
   dialogs.push({action:v||sel,answer,via})
   ok.equal(via,'uia')
  }
  await wait(async()=>{await state();return ui.events.slice(at).some(x=>x[0]==='click')},'trusted '+sel)
  log.trusted=true
 }
 async function login(k){
  who=k
  await wait(async()=>(await state()).login,'login')
  await probe('fill','#login-username',user[k]+'@example.invalid')
  await probe('fill','#login-password',ui.pin)
  if((await read('#login-remember-me')).checked)await click('#login-remember-me')
  await click('#btn-login-submit')
  await wait(async()=>(await state()).user===user[k]&&(await read('#btn-logout-home')).visible,'home')
 }
 async function enter(t=r){
  await click('article[data-mesa-id="'+t.m+'"] .btn-entrar-mesa-card')
  await wait(async()=>{
   const a=await state()
   return a.m===t.m&&a.id===t[who]&&a.mode!=='unknown'&&!a.busy
  },'visit')
  await sleep(480)
 }
 async function logout(){
  await click('#btn-mesa-voltar')
  await wait(async()=>(await read('#btn-logout-home')).visible,'exit')
  await click('#btn-logout-home')
  await wait(async()=>{const x=await state();return !x.user&&x.login&&!x.m},'logout')
 }
 async function visible(re){
  const label=await wait(async()=>{
   const x=await state()
   return x.panel&&x.count===1&&!x.busy&&re.test(x.status)&&x.status
  },'panel '+String(re))
  ;(events.at(-1).visible??=[]).push(label.slice(0,180))
 }
 async function expand(){await click('#btn-mesa-tab-fichas');await sleep(350)}
 async function open(re=live,expanded=true){
  if(expanded)await expand()
  await click(expanded?'#btn-stash-fichas':'#btn-stash')
  await visible(re)
 }
 async function close(id,key=false){
  if(key){ok(await instance.control('key',27));await sleep(250)}
  else await click(nav+' [data-dismiss]')
  await wait(async()=>{const x=await state();return !x.panel&&x.focus===id},'focus '+id)
 }
 const tab=v=>click(nav,v)
 const item=async action=>{
  const pos=await locate(card(),action)
  ok(!pos.disabled)
  ok((await read(card())).text.includes('× 1'))
 }
 async function move(action,yes=true,cut=false){
  await item(action)
  const n=moves().length
  await click(card(),action,yes)
  if(!yes){await sleep(330);ok.equal(moves().length,n);return}
  if(cut)return
  await wait(()=>moves().length>n&&moves().at(-1).end,'move')
  await visible(/Confirmado/)
  ok.equal(moves().length,n+1)
  const x=await verify(r,action===deposit?1:0)
  receipt(x,moves().at(-1))
  return x
 }
 async function gm(enable){
  const a=await readMode(r)
  const command={p_mesa:r.m,p_acao:enable?'liberar':'bloquear',p_versao:a.versaoAcesso,p_op:U()}
  const x=await rpc('acesso',command,'gm')
  ;(events.at(-1).gm??=[]).push([command.p_acao,x.status,command.p_op])
  ok(x.status===200&&x.value.op===command.p_op)
  ok.equal((await inspect(r)).liberado,enable)
 }
 const archive=()=>probe('archive',null,shared.draft)
 async function save(){
  await click('#btn-salvar')
  return probe('saved')
 }
 const moves=()=>requests.filter(x=>x.name==='plat02_movimentar')
 const count=(arr,id)=>arr.filter(e=>e.id===id).reduce((n,e)=>n+e.qty,0)
 const auditLog=report.sql=[]
 async function inspect(r,id='med'){
  const row=await one(`select c.habilitado,c.liberado,c.versao_acesso,c.revisao_estoque,
   com13_integridade.plat02_combate(m.combate_ativo) combat,
   (select jsonb_agg(jsonb_build_array(case when e.em_stash then 1 when e.ficha=$2 then 0 when e.ficha=$3 then 2 else -1 end,
      e.estado->'qty',e.versao::text)) from com13_integridade.equipamentos e where e.mesa=m.id and e.arma=$4 and not e.retirado) ledger,
   (select coalesce(jsonb_agg(op order by op),'[]') from com13_integridade.movimentos_equipamento where mesa=m.id) ops,
   (select coalesce(jsonb_agg(jsonb_build_array(op,pedido#>>'{stash,tipo}',pedido#>>'{stash,argumentos,origem}',
    pedido#>>'{stash,argumentos,quantidade}',resposta->>'situacao',resposta->>'op',ator=(select usuario_id from fichas where id=$2)) order by op),'[]')
    from com13_integridade.movimentos_equipamento where mesa=m.id and pedido#>>'{stash,tipo}' in ('depositar','retirar')) receipts,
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
  ok(x.status===200&&x.op===x.reply&&x.op)
  ok.equal(state.ops.filter(v=>v===x.op).length,1)
  ok.deepEqual(state.receipts.filter(v=>v[0]===x.op),[[x.op,x.dir,'med','1','confirmado',x.op,true]])
 }

 try{
  step(report.name)
  r=await room(!['T5','T7'].includes(report.name),false,report.name==='T6')
  if(['T1','T4','T6'].includes(report.name))await gm(true)
  await boot()
  await login('p')
  if(report.name!=='T7')await enter()

  if(report.name==='T1'){
   const initial=await verify(r,0)
   await open(live,false)
   await close('btn-stash')
   await expand()
   await probe('fill','#nome','Rascunho de acesso')
   await probe('select','#nome')
   const before=await read('#nome')
   ok.equal(before.selected[1],before.value.length)
   await click('#btn-stash-fichas')
   await visible(live)
   await close('btn-stash-fichas',true)
   await sleep(300)
   const after=await read('#nome')
   ok.equal(after.value,before.value)
   ok.deepEqual(after.selected,before.selected)
   report.selection=after.selected
   await instance.narrow()
   ok(instance.log.small[0]<=820)
   await click('#btn-stash-fichas');await visible(live)
   await close('btn-stash-fichas')
   ok(await instance.control('key',13))
   await visible(live)
   await close('btn-stash-fichas')
   ok(ui.events.some(x=>x[0]==='key'&&x[1]==='Enter'))
   ok(ui.events.some(x=>x[0]==='key'&&x[1]==='Escape'))
   const end=await verify(r,0)
   ok.deepEqual(end.ops,initial.ops)
   ok.equal(moves().length,0)
  }
  if(report.name==='T23'){
   await open(blocked)
   const initial=await verify(r,0)
   ok(!/\bLiberar\b/i.test((await read(nav)).text))
   const denied=await rpc('acesso',{p_mesa:r.m,p_op:U(),p_acao:'liberar',p_versao:initial.versao_acesso})
   report.denied=[denied.status,denied.code]
   ok.deepEqual(report.denied,[403,'42501'])
   ok.deepEqual(await inspect(r),initial)
   await gm(true)
   await click(nav+' [data-update]');await visible(live);await tab(mine)
   step('cancelar-deposito')
   const first=await verify(r,0)
   await move(deposit,false)
   ok.deepEqual(await inspect(r),first)
   step('deposito')
   const mid=await move(deposit)
   ok.equal(mid.ops.length,first.ops.length+1)
   await tab(stock)
   step('cancelar-retirada')
   await move(withdraw,false)
   ok.deepEqual(await inspect(r),mid)
   step('retirada')
   const end=await move(withdraw)
   ok.equal(end.ops.length,mid.ops.length+1)
   await tab(mine);await item(deposit)
   step('bloqueio')
   await gm(false)
   const locked=await inspect(r)
   await click(card(),deposit,true)
   await visible(blocked)
   ok.equal(moves().length,2)
   ok.deepEqual(await inspect(r),locked)
   step('retomada')
   await gm(true)
   await click(nav+' [data-update]');await visible(live);await tab(mine)
   await move(deposit)
   ok.equal(moves().length,3)
  }
  if(report.name==='T4'){
   await open();await tab(mine)
   const initial=await verify(r,0)
   ok(!initial.receipts.length)
   await move(deposit)
   await tab(stock);await move(withdraw)
   await tab(mine)
   step('corte')
   const before=await verify(r,0)
   ui.cut={m:r.m,p:r.p,received:0,audit:async op=>{
    const after=await verify(r,1)
    ok.equal(after.ops.length,before.ops.length+1)
    ok.equal(after.ops.filter(x=>x===op).length,1)
    receipt(after,moves()[2]);report.beforeCut=performance.now()
   }}
   await move(deposit,true,true)
   await wait(()=>moves()[2]?.destroyed,'corte')
   await visible(/Resultado desconhecido|Confirmado/)
   await sleep(700)
   const first=moves()[2],op=first.op
   ok(report.beforeCut<=first.destroyed)
   report.reused=first.down.n>1&&requests.some(x=>x!==first&&x.down.id===first.down.id&&x.end<first.received)
   const after=await verify(r,1)
   receipt(after,first)
   report.message=(await state()).status
   if(/Resultado desconhecido/.test(report.message)){
    step('consulta')
    await close('btn-stash-fichas')
    await open(/Confirmado/)
    const proof=requests.filter(x=>x.name==='plat02_recibo'&&x.op===op)
    ok(proof.length===1&&proof[0].reply===op&&proof[0].status===200)
   }else{
    ok.equal(moves().length,4)
    receipt(after,moves()[3])
    ok(!moves()[3].destroyed)
   }
   await tab(stock);await item(withdraw)
   report.webview=await probe('attempts')
   ok(report.webview.length>=3)
   ok(moves().slice(2).every(x=>x.op===op&&x.sent&&x.end&&x.reply===op))
   ok.equal(ui.cut.received,moves().length-2)
   ok.deepEqual(await inspect(r),after)
   step('executor')
   const replay=await rpc('movimentar',ui.terms)
   report.replay=[replay.status,replay.value.op,replay.value.situacao]
   ok.deepEqual(report.replay,[200,op,'confirmado'])
   ok.deepEqual(await inspect(r),after)
   ok(report.reused)
  }
  const draft='Anotacao anterior'
  if(report.name==='T5'){
   await expand()
   const original=await sheet(r.p)
   const del=await call(endpoint(r.p),'p',undefined,'DELETE')
   ok(del.rows===1&&!await sheet(r.p))
   const insert=await call('/fichas','p',{id:r.p,usuario_id:user.p,mesa_id:r.m,nome_personagem:'Segunda',dados:{...original.dados,nome:'Segunda',dinheiro:'900'}})
   ok(insert.status===201&&insert.rows===1)
   const replacement=await sheet(r.p)
   ok(original.id===replacement.id&&original.created_at!==replacement.created_at)
   report.recreation=[original.id,original.created_at,replacement.created_at,del.status,insert.status]
   await probe('fill','#nome',draft)
   ok(!await save())
   await click('#btn-mesa-voltar',undefined,false)
   await sleep(550)
   ok((await state()).m===r.m&&(await read('#nome')).value===draft)
   await click('#btn-mesa-voltar',undefined,true)
   await wait(async()=>!(await state()).m,'exit')
   shared.draft={uid:user.p,id:r.p}
   const saved=await archive()
   ok(saved.length===1&&saved[0][0]===r.p&&saved[0][1]===user.p&&saved[0][3]===draft)
   ok((await one('select $1::timestamptz=$2::timestamptz same',[saved[0][2],original.created_at],audit)).same)
   ok.deepEqual(await sheet(r.p),replacement)
   report.archive=saved
   step('reinicio')
   await instance.stop();instance=null
   await boot()
   ok.notEqual(report.boots[0].pid,instance.log.pid)
   ok.deepEqual(await archive(),saved)
   await login('p');await enter();await expand();await sleep(950)
   ok.deepEqual(await archive(),saved)
   report.reopened=(await read('#nome')).value
   ok.equal(report.reopened,'Segunda')
   ok.deepEqual(await sheet(r.p),replacement)
   await probe('fill','#nome','Legitima')
   ok(await save())
   const edited=await sheet(r.p)
   ok(edited.dados.nome==='Legitima'&&edited.created_at===replacement.created_at&&edited.updated_at!==replacement.updated_at)
   ok.deepEqual(edited.dados.inventoryItems,replacement.dados.inventoryItems)
   ok.deepEqual(await archive(),saved)
   report.edit=[replacement.updated_at,edited.updated_at,edited.dados.nome]
  }
  if(report.name==='T6'){
   const saved=await archive()
   ok.equal(saved[0][3],draft)
   await open();await tab(mine);await move(deposit)
   const op=moves()[0].op
   await close('btn-stash-fichas')
   step('troca-B')
   await logout();await login('b');await enter()
   const second=report.second=await probe('personal',null,draft)
   ok(!requests.some(x=>x.actor==='b'&&x.op===op))
   ok(!second.leak&&second.name==='Eco'&&!second.items.length&&!second.operations)
   ok.deepEqual(await archive(),saved)
   await open();await tab(stock);await item(withdraw)
   await tab(mine)
   ok(!await read(card())&&!await read(card('reserva2')))
   const foreign=await rpc('inventario',{p_mesa:r.m,p_ficha:r.p},'b')
   const proof=await rpc('recibo',{p_mesa:r.m,p_op:op,p_encerrar:false},'b')
   report.foreign=[foreign.status,foreign.code,proof.status,proof.value?.situacao]
   ok(foreign.status===403&&foreign.code==='42501')
   ok(proof.status===200&&proof.value.situacao==='desconhecido')
   await close('btn-stash-fichas')
   step('volta-A')
   await logout();await login('p');await enter()
   ok.deepEqual(await archive(),saved)
   await open();await tab(mine)
   ok((await read(card('reserva2'))).text.includes('× 1'))
   await verify(r,0,'reserva2')
   const back=await verify(r,1)
   ok.equal(back.ops.filter(v=>v===op).length,1)
   ok.deepEqual(back.ops,report.sql.find(x=>x.step==='T6'&&x.vector[1]===1).ops)
   const own=await rpc('recibo',{p_mesa:r.m,p_op:op,p_encerrar:false})
   ok(own.value.situacao==='confirmado'&&own.value.op===op)
   ok.equal(report.boots.length,1)
   report.back=true
  }
  if(report.name==='T7'){
   const profileState=async()=>one(`select c.relrowsecurity as rls,
    has_table_privilege('authenticated',c.oid,'INSERT') as grant_insert,
    (select count(*)::int from pg_policy where polrelid=c.oid and polcmd in ('a','*')) as policies,
    (select count(*)::int from public.usuarios where id=$1) as profiles,
    (select md5(to_jsonb(u)::text) from public.usuarios u where id=$1) as fingerprint
    from pg_class c where c.oid='public.usuarios'::regclass`,[user.p],audit)
  const prior=await profileState()
  ok(prior.rls&&prior.policies===0&&prior.profiles===1&&prior.fingerprint)
   report.prior=prior
   await probe('best')
   await click('#btn-bestiario-criar')
   await wait(async()=>(await read('#nome')).visible,'editor')
   await probe('fill','#nome','Criado')
   await wait(async()=>/confirmada/.test((await state()).save),'modelo')
   const changes=requests.filter(x=>x.name==='fichas'&&x.method!=='GET')
   const op=changes[0]
   ok(changes.length===1&&op.status===201&&op.rows===1&&op.id)
   const model=await sheet(op.id)
   ok(model.usuario_id===user.p&&model.mesa_id===null&&model.dados.isBestiaryCustom&&model.dados.nome==='Criado')
   report.model=[op.id,model.dados.nome,model.created_at]
   report.after=await profileState()
   ok.deepEqual(report.after,prior)
   const aux=requests.filter(x=>x.name==='usuarios'&&x.method==='POST')
   report.optional=aux.map(x=>[x.status,x.code])
   ok.deepEqual(report.optional,[[403,'42501']])
  }
 }catch(e){
  report.problem={condition:e.condition,state:instance?await state().catch(()=>null):null}
  if(ctx.alive()&&r&&instance){
   if(!['T5','T7'].includes(report.name))await inspect(r)
   else report.problem.stamp=(await sheet(r.p))?.updated_at
  }
  throw e
 }finally{
  try{await instance?.stop()}finally{await ui.close()}
  report.browserErrors=ui.events.filter(x=>x[0]==='error')
 }
}
