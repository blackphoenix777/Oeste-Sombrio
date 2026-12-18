const ok=require('node:assert/strict'),{randomUUID:U,createHmac}=require('node:crypto')
const vm=require('node:vm'),fs=require('node:fs'),{isDeepStrictEqual:eq}=require('node:util')
const read=p=>fs.readFileSync('dist/js/'+p+'.js','utf8')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const origin='http://tauri.localhost'
function client(send,token){
 const v=vm.createContext({WebSocket:class{constructor(){throw Error('WebSocket proibido')}},Headers,Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,fetch:send,AbortController,
  AbortSignal,FormData,Blob,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,crypto:globalThis.crypto})
 vm.runInContext(read('vendor/supabase'),v,{timeout:3000})
 const api=v.supabase.createClient('http://127.0.0.1:1','synthetic',{accessToken:async()=>token,global:{fetch:send},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 for(const name of ['rules/skill-progression','sheetRevision']){
  vm.runInContext(read(name).replace(/^import [^;]+;$/gm,'').replace(/^export /gm,''),v,{timeout:2000})
 }
 return (row,data,columns)=>v.writeSheet(api,row,data,columns)
}
function localURL(url){
 const u=new URL(url)
 ok.equal(u.origin,'http://127.0.0.1:1')
 ok(u.pathname.startsWith('/rest/v1/'))
 return u.pathname.slice(8)+u.search
}
async function offline(){
 let count=0
 const row={id:U(),usuario_id:U(),mesa_id:U(),updated_at:'2026-12-18T12:00:00.234567+00:00',dados:{inventoryItems:[{id:'a'}]}}
 const data={inventoryItems:[]}
 const write=client(async(url,init)=>{
  const u=new URL(localURL(url),'http://127.0.0.1')
  ok.equal(u.pathname,'/fichas')
  ok.equal(u.searchParams.get('updated_at'),'eq.'+row.updated_at)
  ok.equal(new Headers(init.headers).get('x-plat02-revision'),row.id+'/'+row.updated_at)
  ok.deepEqual(JSON.parse(init.body).dados,data)
  count++
  return new Response(JSON.stringify([{...row,dados:data}]),{status:200,headers:{'Content-Type':'application/json'}})
 },'synthetic')
 const result=await write(row,data)
 ok.equal(count,1);ok.equal(result.data?.id,row.id)
 console.log('VM e cliente distribuído OK, transporte simulado')
}
if(require.main===module)offline().catch(e=>{console.log(e.name,e.stack?.match(/http.cjs:\d+/g),e.message.slice(0,96));process.exitCode=1})
module.exports=async ctx=>{
 const {test,report,phase,guard,user,jwt,ports,trad:r,sheet,npcs,npc,med,one,audit,room,live,q,race,sleep}=ctx
 const base='http://127.0.0.1:'+ports[1]
 const sign=who=>{
   const p=enc({typ:'JWT',alg:'HS256'})+'.'+enc({role:'authenticated',sub:user[who],exp:Math.floor(Date.now()/1000)+240})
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
 test('livre',(await readMode(r)).protegido===false)
 if(process.argv[2]!=='--pending'){
 phase('inventario-A')
 const first=await sheet(r.p),empty={...first.dados,inventoryItems:[]}
 for(const [caseName,h] of [['ausente',false],['nula',r.p+'/null'],['formato','x'],['data',r.p+'/2026-99-45T00:00:00Z'],['divergente',r.b+'/'+first.updated_at]]){
   const res=await patch(first,empty,h)
   test(caseName,res.code==='PT409'&&eq(await sheet(r.p),first),compact(res))
 }
 for(const who of ['b','gm','ex','out',null]){
   const res=await call(endpoint(r.p),who,{dados:empty},'PATCH',{'x-plat02-revision':rev(first)})
   test('ficha-'+(who||'anon'),denied(res)&&eq(await sheet(r.p),first),compact(res))
 }
 let cors=false
 const write=client(async(url,init)=>{
   const path=localURL(url),headers=new Headers(init.headers)
   ok.equal(headers.get('x-plat02-revision'),rev(first))
   const keys=[...headers.keys()].filter(k=>!['accept','accept-language','content-language'].includes(k))
   const pre=await send(path,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'PATCH','Access-Control-Request-Headers':keys.join(',')}})
   await pre.arrayBuffer()
   const allowed=key=>(pre.headers.get('access-control-allow-'+key)||'').toLowerCase().split(/,\s*/)
   const o=pre.headers.get('access-control-allow-origin')
   cors=pre.ok&&[origin,'*'].includes(o)&&allowed('methods').includes('patch')&&keys.every(k=>allowed('headers').includes(k))
   report.cors={keys,status:pre.status,origin:o,headers:allowed('headers'),methods:allowed('methods')}
   headers.set('Origin',origin)
   const response=await send(path,{...init,headers})
   cors=cors&&[origin,'*'].includes(response.headers.get('access-control-allow-origin'))
   return response
 },sign('p'))
 const result=await write(first,empty)
 test('cors',cors)
 const last=await sheet(r.p)
 test('A',result.data?.id===r.p&&eq(last.dados,empty)&&last.updated_at!==first.updated_at&&last.nome_personagem===first.nome_personagem,[result.status,result.error?.code,last.dados.inventoryItems.length])
 const noHeader=await patch(last,first.dados,false)
 test('contexto',noHeader.code==='PT409'&&eq(await sheet(r.p),last),compact(noHeader))
 phase('inventario-B-C')
 const next={...last.dados,inventoryItems:[med],dinheiro:'798','pericia-blefe-d6':false,'pericia-blefe-d12':true,'pericia-blefe-d12-2':true,'pericia-blefe-ret01':U()}
 const tz=(await one("select to_char($1::timestamptz at time zone 'America/Sao_Paulo','YYYY-MM-DD\"T\"HH24:MI:SS.US')||'-03:00' v",[last.updated_at])).v
 const got=await patch(last,next,r.p+'/'+tz),fresh=await sheet(r.p)
 test('fuso-RET01',got.rows===1&&eq(fresh.dados,next)&&fresh.updated_at>last.updated_at,compact(got))
 const old=await patch(last,{...last.dados,nome:'Outro'})
 test('B-obsoleta',old.code==='PT409'&&eq(await sheet(r.p),fresh),compact(old))
 const rename={...fresh.dados,nome:'Outro'}
 const edit=await patch(fresh,rename),renamed=await sheet(r.p)
 test('B-nome',edit.rows===1&&eq(renamed.dados,rename),compact(edit))
 const bad=await patch(renamed,{...rename,'pericia-blefe-ret01':U()})
 test('selo',bad.code==='PT409'&&eq(await sheet(r.p),renamed),compact(bad))
 const consumed={...rename,inventoryItems:[]}
 const removed=await patch(renamed,consumed),clean=await sheet(r.p)
 const stale=await patch(fresh,fresh.dados)
 test('C',removed.rows===1&&eq(clean.dados,consumed)&&stale.code==='PT409'&&eq(await sheet(r.p),clean),compact(stale))
 const restored=await patch(clean,rename)
 test('intencional',restored.rows===1&&eq((await sheet(r.p)).dados,rename),compact(restored))
 phase('npc-http')
 const cas=(from,to,who='gm')=>rpc('gravar_npcs_se_iguais',{p_mesa:r.m,p_antes:from,p_depois:to},who)
 const changed=[npc[0],{...npc[1],nome:'Novo',inventoryItems:[med]}]
 for(const who of ['p','b','ex','out','']){
   const res=await cas(npc,changed,who)
   test('npc-'+(who||'anon'),denied(res)&&eq(await npcs(r.m),npc),compact(res))
 }
 const updated=await cas(npc,changed)
 test('npc-uuid',updated.status===200&&eq(await npcs(r.m),changed),compact(updated))
 const wanted=[{...npc[0],nome:'Outra'},npc[1]]
 const out=await cas(npc,wanted)
 test('npc-obsoleta',out.code==='PT409'&&eq(await npcs(r.m),changed),compact(out))
 const blind=await call('/mesas?id=eq.'+r.m,'gm',{npcs_mesa:wanted},'PATCH')
 const now=await npcs(r.m)
 test('npc-legado',denied(blind)&&eq(now,changed),[...compact(blind),now[1].inventoryItems.length])
 const absent=await cas(now,undefined),nil=await cas(now,null),nullBefore=await cas(null,[])
 test('npc-nulo',absent.status>=400&&nil.code==='22023'&&nullBefore.code==='PT409'&&eq(await npcs(r.m),now),[compact(absent),compact(nil),compact(nullBefore)])
 const erased=await cas(now,[])
 test('npc-vazia',erased.status===200&&eq(await npcs(r.m),[]),compact(erased))
 const back=await cas([],npc)
 test('npc-recriada',back.status===200&&eq(await npcs(r.m),npc),compact(back))
 test('isolamento',eq(await npcs(live.m),npc)&&eq((await sheet(live.p)).dados.inventoryItems,[med]))
 }
 {
 phase('avulsa')
 const single=U()
 await q("insert into fichas(id,usuario_id,nome_personagem,dados) values($1,$2,'Eco',$3)",[single,user.p,ctx.data])
 const avulsa=await sheet(single),solo={...avulsa.dados,inventoryItems:[]}
 const res=await patch(avulsa,solo,false)
 test('avulsa',res.rows===1&&eq((await sheet(single)).dados,solo),compact(res))
 }
 {
 phase('null-antigo')
 const nullable=r.p
 await q('update fichas set updated_at=null where id=$1',[nullable])
 const noTime=await sheet(nullable)
 const drop={...noTime.dados,inventoryItems:[]}
 const changedNull=await patch(noTime,drop)
 const timed=await sheet(nullable)
 test('null-antigo',noTime.updated_at===null&&changedNull.rows===1&&!!timed.updated_at&&eq(timed.dados,drop),compact(changedNull))
 phase('recriacao')
 const gone=await call(endpoint(nullable),'p',undefined,'DELETE')
 const absent=await sheet(nullable)
 if(gone.rows===1&&!absent){
   const recreate=await call('/fichas','p',{id:nullable,usuario_id:user.p,mesa_id:r.m,nome_personagem:'Eco',dados:noTime.dados})
   const replay=await sheet(nullable)
   test('DELETE+INSERT-reposicao',!replay?.dados.inventoryItems.length,[compact(gone),compact(recreate),replay?.dados.inventoryItems.length])
 }else test('DELETE-restrito',denied(gone)&&eq(absent,timed),compact(gone))
 }
 {
 const live=await room(true)
 phase('entrega')
 const delivery=U()
 const sendItem=()=>call('/rpc/enviar_item_para_jogador','gm',{p_mesa_id:live.m,p_ficha_id:live.p,p_item_data:{nome:'Lab',group:'equipamentos',listId:'equipamentos_comuns',volume:1},p_quantidade:1,p_entrega_id:delivery})
 const dispatched=await sendItem()
 const prior=await sheet(live.p)
 const received={...prior.dados,receivedDeliveryIds:[delivery],inventoryItems:[...prior.dados.inventoryItems,{id:delivery,name:'Lab',group:'equipamentos',listId:'equipamentos_comuns',attrs:{volume:1},qty:1,storageLocation:'solto'}]}
 const receive=await patch(prior,received)
 if(receive.rows===1){
  const confirmation=await call('/rpc/confirmar_entrega_item','p',{p_entrega_id:delivery})
  const duplicate=await sendItem()
  const verified=await sheet(live.p)
  test('entrega',dispatched.status<300&&confirmation.status<300&&duplicate.status<300&&eq(verified.dados,received)&&verified.dados.inventoryItems.filter(i=>i.id===delivery).length===1,[compact(dispatched),compact(receive),compact(confirmation),compact(duplicate)])
 }else test('entrega',false,[compact(dispatched),compact(receive)])
 }
 {
 phase('6b')
 const automated=await room(true,true),start=await sheet(automated.p)
 const cost=await call('/rpc/operar_6b_individual','p',{p_mesa:automated.m,p_ficha:automated.p,p_versao:0,p_op:U(),p_tipo:'CONSUMO',p_indices:[5]})
 const after=await sheet(automated.p)
 test('6b',cost.status===200&&after.dados.versao6B===1&&after.dados.usedChambers.includes(5)&&eq(after.dados.inventoryItems,start.dados.inventoryItems),[compact(cost),after.dados.versao6B,after.dados.usedChambers,after.updated_at!==start.updated_at])
 const reset=await patch(after,start.dados)
 const checked=await sheet(automated.p)
 test('cilindro',cost.status===200&&eq(checked.dados,after.dados),[compact(reset),checked.dados.versao6B,checked.dados.usedChambers])
 }
 {
 const live=await room(true)
 phase('pausa')
 await q("select com13_integridade.plat02_disponibilidade($1,false,$2,(select versao_acesso from com13_integridade.stash_controle where mesa=$1),false,true)",[live.m,U()])
 const paused=await readMode(live)
 const pre=await sheet(live.p)
 const personal=(p_acao,p_args,t)=>rpc('pessoal',{p_mesa:live.m,p_op:U(),p_ficha:live.p,p_acao,p_atualizada:t,p_args})
 const buy=await personal('comprar',{lista:'equipamentos_comuns',modelo:'Velas comuns',quantidade:2},pre.updated_at)
 const bought=await sheet(live.p)
 const oldPhoto=await patch(pre,pre.dados)
 report.purchase={newItems:bought.dados.inventoryItems.length-pre.dados.inventoryItems.length,delta:+bought.dados.dinheiro-Number(pre.dados.dinheiro),stale:compact(oldPhoto)}
 test('pausa-compra',paused.protegido&&!paused.habilitado&&buy.status===200&&+bought.dados.dinheiro<+pre.dados.dinheiro&&bought.dados.inventoryItems.length===2&&denied(oldPhoto)&&eq(await sheet(live.p),bought),[compact(buy),compact(oldPhoto)])
 if(buy.status===200){
   const use=await personal('consumir',{item:buy.value.item,versao:1,quantidade:1},bought.updated_at)
   const used=await sheet(live.p)
   test('consumo',use.status===200&&used.dados.inventoryItems.find(i=>i.id===buy.value.item)?.qty===1&&used.dados.dinheiro===bought.dados.dinheiro,compact(use))
 }
 }
 phase('stash')
 const blocked=await readMode(live)
 test('bloqueado',blocked.protegido&&blocked.habilitado&&!blocked.liberado&&!blocked.acessoEfetivo)
 const access=await rpc('acesso',{p_mesa:live.m,p_op:U(),p_acao:'liberar',p_versao:blocked.versaoAcesso},'gm')
 const mode=await readMode(live)
 test('liberado',access.status===200&&mode.acessoEfetivo,compact(access))
 const move=(s,who,dir,item)=>({p_mesa:live.m,p_op:U(),p_direcao:dir,p_ficha:live[who],p_item:item.id,p_quantidade:1,p_versao_item:item.versao,p_versao_acesso:s.versaoAcesso,p_ficha_atualizada:s.fichaAtualizada})
 const count=async op=>(await one("select count(*)::int n from com13_integridade.movimentos_equipamento where mesa=$1 and op=$2",[live.m,op],audit)).n
 ok(mode.acessoEfetivo&&mode.pessoais?.length===1)
 const terms=move(mode,'p','depositar',mode.pessoais[0])
 const initial=await sheet(live.p)
 await rpc('movimentar',terms,'p',true)
 const deposited=await sheet(live.p)
 const receipt=await rpc('recibo',{p_mesa:live.m,p_op:terms.p_op,p_encerrar:false})
 if(receipt.value?.situacao!=='confirmado'||await count(terms.p_op)!==1){
   report.uncertain=[compact(receipt),await count(terms.p_op),deposited.dados.inventoryItems.length]
   throw Error('reconcile')
 }
 const again=await rpc('movimentar',terms)
 const diverge=await rpc('movimentar',{...terms,p_quantidade:2})
 const lock=await patch(initial,initial.dados)
 const stock=await readMode(live)
 report.stashEffects={personal:deposited.dados.inventoryItems.length,stock:stock.estoque.length,cashUnchanged:deposited.dados.dinheiro===initial.dados.dinheiro,stampAdvanced:deposited.updated_at>initial.updated_at}
 const effects=await count(terms.p_op)
 test('D-recibo',receipt.value?.situacao==='confirmado'&&eq(receipt.value,again.value)&&diverge.code==='PT409'&&effects===1&&
  eq(await sheet(live.p),deposited)&&deposited.dados.dinheiro===initial.dados.dinheiro&&stock.estoque.length===1&&deposited.dados.inventoryItems.length===0&&deposited.updated_at>initial.updated_at,
  [compact(receipt),compact(again),compact(diverge),effects,stock.estoque.length])
 test('deposito-obsoleto',denied(lock)&&eq(await sheet(live.p),deposited),compact(lock))
 const left=move(stock,'p','retirar',stock.estoque[0])
 const right=move(await readMode(live,'b'),'b','retirar',stock.estoque[0])
 const raceResult=await race('ultima-unidade','p','b','select plat02_movimentar($1,$2,$3,$4,$5,$6,$7,$8,$9) v',Object.values(left),Object.values(right))
 const final=await readMode(live)
 const ledger=await one("select sum((estado->>'qty')::int)::int qty from com13_integridade.equipamentos where mesa=$1 and not retirado",[live.m],audit)
 const units=[(await sheet(live.p)).dados.inventoryItems.length,(await sheet(live.b)).dados.inventoryItems.length,final.estoque.length]
 const counts=[await count(left.p_op),await count(right.p_op)]
 test('ultima-unidade',raceResult.barrier==='nowait'&&eq(units,[1,0,0])&&eq(counts,[1,0])&&ledger.qty===1,[raceResult,units,counts,ledger.qty])
 phase('combate')
 // Mesmo preparo de tests/plat02/test.cjs. O UPDATE direto do clone anterior
 // deu 42501 antes de qualquer movimentação. Não representa prova do bloqueio.
 const map=U(),token=U()
 await q("update mesas set mapas=$2,mapa_ativo_jogadores_id=$3 where id=$1",[live.m,JSON.stringify([{id:map,slot:1,nome:'Lab',grid_cols:24}]),map])
 await q("insert into mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,iniciativa,visible_to_players) values($1,$2,$3,'player',$4,$5,'Lab',65,true)",[token,live.m,map,live.p,user.p])
 const fight=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'iniciar',p_participantes:[{token_id:token,modo:'ficha',prioridade:1}]})
 ok(fight.status===200&&fight.value?.combate?.id)
 const combat=await readMode(live)
 const snapshot=await sheet(live.p)
 const request=move(combat,'p','depositar',combat.pessoais[0])
 const during=await rpc('movimentar',request)
 test('combate',combat.combate&&!combat.acessoEfetivo&&during.code==='PT409'&&during.value.message==='COMBATE_ATIVO'&&
   await count(request.p_op)===0&&eq(snapshot,await sheet(live.p))&&(await readMode(live)).estoque.length===0,compact(during))
 const closed=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'encerrar',p_versao:fight.value.combate.versao,p_combate_id:fight.value.combate.id})
 ok(closed.status===200&&!(await readMode(live)).combate)
}
