const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const {isDeepStrictEqual:eq}=require('node:util')
exports.npcs=async(ctx,api,fixed)=>{
 const {test,phase,room,npcs,med,q,user,begin,a}=ctx
 const {call,compact,denied,rpc}=api
 phase(fixed?'F01-final':'F01-original')
 await q("insert into mesas(id,nome,mestre_id,codigo_convite) values($1,'Outra',$2,$3)",[U(),user.out,U().slice(0,8)])
 const base=[0,1].map(()=>({mesaNpcId:U(),nome:'Eco',data:{nome:'Eco',inventoryItems:[]}}))
 const rename=(obj,nome,items=[])=>({...obj,nome,data:{nome,inventoryItems:items}})
 const changed=[base[0],rename(base[1],'Segundo',[med])]
 const stale=[rename(base[0],'Primeiro'),base[1]]
 for(const path of fixed?['rpc','patch']:['original']){
   const {m}=await room()
   const url='/mesas?id=eq.'+m
   const cas=(p_antes,p_depois,who='gm')=>rpc('gravar_npcs_se_iguais',{p_mesa:m,p_antes,p_depois},who)
   const direct=(list,who='gm')=>call(url,who,{npcs_mesa:list},'PATCH')
   ok.equal((await cas(await npcs(m),base)).status,200)
   ok(eq(await npcs(m),base))
   const update=await cas(base,changed)
   ok(update.status===200&&eq(await npcs(m),changed))
   if(!fixed){
     const refused=await cas(base,stale),preserved=eq(await npcs(m),changed)
     const lost=await direct(stale)
     ctx.report.baselineNpc={rpc:compact(refused),preserved,patch:compact(lost),lost:eq(await npcs(m),stale)}
     ok(refused.code==='PT409'&&preserved&&lost.rows===1&&ctx.report.baselineNpc.lost)
     continue
   }
   const fail=path==='rpc'?await cas(base,stale):await direct(stale)
   const fresh=await npcs(m)
   test('F01-'+path,fail.code==='PT409'&&eq(fresh,changed),[compact(fail),fresh[1].data.inventoryItems.length])
   const reconciled=[stale[0],fresh[1]]
   const saved=await cas(fresh,reconciled)
   test('F01-reler-'+path,saved.status===200&&eq(await npcs(m),[stale[0],changed[1]]),compact(saved))
   if(path==='patch'){
     for(const who of ['p','out']){
       const f=await cas(reconciled,[],who),g=await direct([],who)
       test('F01-autor-'+who,denied(f)&&denied(g)&&eq(await npcs(m),reconciled),[compact(f),compact(g)])
     }
     const note=await call(url,'gm',{descricao:'Nota'},'PATCH')
     test('F01-omissao',note.rows===1&&(await ctx.one('select descricao from mesas where id=$1',[m],ctx.audit)).descricao==='Nota'&&eq(await npcs(m),reconciled),compact(note))
     const nil=await direct(null)
     test('F01-null',nil.code==='PT409'&&eq(await npcs(m),reconciled),compact(nil))
     await begin(a,'gm')
     await q("select set_config('plat02.antes_npcs',$1,true)",[JSON.stringify([m,false,base])],a)
     let code
     try{await q("update mesas set npcs_mesa='[]' where id=$1",[m],a)}catch(e){code=e.code}
     await q('rollback',[],a)
     test('F01-expectativa-antiga',code==='PT409'&&eq(await npcs(m),reconciled),code)
   }
 }
}

// Mesmo titular em sessões distintas. O ensaio anterior conserva o resultado adverso.
exports.traditional=async(ctx,api,fixed)=>{
 const {test,phase,room,sheet,user,data,med,report}=ctx
 const {call,endpoint,compact,real}=api
 for(const linked of fixed?[false,true]:[true]){
   const name=(fixed?'final-':'original-')+(linked?'tradicional':'avulsa')
   phase(name)
   const m=linked?(await room()).m:null
   const id=U(),target={id,usuario_id:user.p,mesa_id:m}
   const payload={...target,nome_personagem:'Eco',dados:{...data,mesa_id:m}}
   const created=await call('/fichas','p',payload)
   ok(created.rows===1)
   const original=created.value[0]
   const empty={...original.dados,inventoryItems:[]}
   const removed=await real(original,empty)
   ok(removed.data?.id===id&&eq((await sheet(id)).dados,empty))
   const gone=await call(endpoint(id),'p',undefined,'DELETE')
   ok(gone.rows===1&&!await sheet(id))
   const late=await real(original,{...original.dados,nome:'Atrasada'})
   let rejected=false
   try{await real.latest(original)}catch(e){rejected=e.message.includes('concorrente')}
   test(name+'-exclusao',!late.error&&!late.data&&rejected&&!await sheet(id),[compact(created),removed.status,compact(gone),late.status,!!late.data,rejected])
   const restore=await call('/fichas','p',payload)
   const back=await sheet(id)
   const evidence={insert:compact(restore),qty:back?.dados.inventoryItems[0]?.qty}
   ;(report.manualRestore??={})[name]=evidence
   ok(restore.rows===1&&eq(back.dados.inventoryItems,[med]))
   if(!fixed)continue
   const delayed=await real(original,{...original.dados,nome:'Atrasada'})
   test(name+'-patch',!delayed.error&&!delayed.data&&eq(await sheet(id),back),[delayed.status,!!delayed.data])
   const fake=await call(endpoint(id),'p',{created_at:original.created_at},'PATCH')
   test(name+'-imutavel',fake.code==='PT409'&&eq(await sheet(id),back),compact(fake))
   // Confronta também o rebase utilizado pelo editor, sem simular a interface.
   let mergeResult,conflict=false
   try{
     const latest=await real.latest(original)
     const intended=real.merge(original.dados,{nome:'Atrasada'},latest.dados)
     mergeResult=await real(latest,intended,{nome_personagem:'Atrasada'})
   }catch(e){if(!e.message.includes('concorrente'))throw e;conflict=true}
   const final=await sheet(id)
   test(name+'-rebase',conflict&&eq(final,back),{conflict,status:mergeResult?.status,changed:final.dados.nome==='Atrasada'})
   const second=await call(endpoint(id),'p',undefined,'DELETE')
   ok(second.rows===1&&!await sheet(id))
   const forged=await call('/fichas','p',{...payload,created_at:original.created_at,updated_at:original.updated_at})
   const newer=await sheet(id)
   const retry=await real(original,empty)
   test(name+'-carimbo',forged.rows===1&&newer.created_at!==original.created_at&&newer.updated_at!==original.updated_at&&!retry.error&&!retry.data&&eq(await sheet(id),newer),[compact(forged),retry.status,!!retry.data])
 }
}

function service(ctx,api,r){
 const {one,audit,sheet}=ctx
 const {readMode,rpc}=api
 const read=(who='p')=>readMode(r,who)
 async function open(){
   const s=await read()
   ok(s.protegido&&s.habilitado&&!s.combate)
   if(!s.liberado){
     const grant=await rpc('acesso',{p_mesa:r.m,p_op:U(),p_acao:'liberar',p_versao:s.versaoAcesso},'gm')
     ok.equal(grant.status,200)
   }
   ok((await read()).acessoEfetivo)
 }
 async function move(dir,who='p',id='med'){
   const s=await read(who)
   const item=(dir==='depositar'?s.pessoais:s.estoque).find(i=>i.id===id)
   ok(item?.versao&&s.fichaAtualizada&&s.liberado)
   const terms={p_mesa:r.m,p_op:U(),p_direcao:dir,p_ficha:r[who],p_item:id,p_quantidade:1,p_versao_item:item.versao,
     p_versao_acesso:s.versaoAcesso,p_ficha_atualizada:s.fichaAtualizada}
   const response=await rpc('movimentar',terms,who)
   const proof=await one("select count(*)::int n from com13_integridade.movimentos_equipamento where mesa=$1 and op=$2",[r.m,terms.p_op],audit)
   return {id,dir,actor:who,op:terms.p_op,access:s.versaoAcesso,version:item.versao,status:response.status,code:response.code,
    combat:response.value?.message==='COMBATE_ATIVO',receipts:proof.n}
 }
 async function snapshot(){
   const state=await one(`select com13_integridade.plat02_combate(combate_ativo) active,combate_ativo->>'id' fight,
    c.liberado,c.habilitado,c.versao_acesso,c.revisao_estoque,
    (select jsonb_agg(jsonb_build_array(e.arma,e.versao,e.estado->'qty',case when e.em_stash then 'stock'
      when e.ficha=$2 then 'p' when e.ficha=$3 then 'b' else '?' end,com13_integridade.plat02x_ofertado(e))
      order by e.arma) from com13_integridade.equipamentos e where e.mesa=m.id and not retirado) ledger,
    (select count(*)::int from com13_integridade.recargas_em_combate where mesa=m.id and estado='pendente') loads,
    (select count(*)::int from com13_integridade.movimentos_equipamento where mesa=m.id) movements,
    (select md5(string_agg(to_jsonb(t)::text,'|' order by op,ator)) from com13_integridade.movimentos_equipamento t where mesa=m.id) receipts,
    (select md5(string_agg(to_jsonb(f)::text,'|' order by id)) from fichas f where f.mesa_id=m.id) sheets,
    (select md5(string_agg(to_jsonb(e)::text,'|' order by arma)) from com13_integridade.equipamentos e where mesa=m.id) equipment
    from mesas m join com13_integridade.stash_controle c on m.id=c.mesa where m.id=$1`,[r.m,r.p,r.b],audit)
   for(const who of ['p','b']){
     const row=await sheet(r[who])
     ok(row?.mesa_id===r.m&&row.usuario_id===ctx.user[who])
     state[who]=row.dados.inventoryItems.map(x=>[x.id,x.qty])
     state[who+'Cash']=row.dados.dinheiro
   }
   return state
 }
 return {read,move,snapshot,open}
}
const success=x=>x.status===200&&x.receipts===1
function conserved(state,owner){
 return state.ledger.length===1&&state.ledger[0][0]==='med'&&state.ledger[0][2]===1&&state.ledger[0][3]===owner&&
   state.ledger[0][4]===false&&state.loads===0&&eq(state.p,owner==='p'?[['med',1]]:[])&&eq(state.b,owner==='b'?[['med',1]]:[])
}
exports.custody=async(ctx,api)=>{
 const {test,phase,room,user,sheet,q,report}=ctx
 const {patch,call,endpoint,compact}=api
 report.custody=[]
 for(const paused of [false,true]){
   const label=paused?'pausada':'ativa'
   phase('F02-'+label)
   const r=await room(true),{read,move,snapshot,open}=service(ctx,api,r)
   await open()
   const before=await snapshot(),original=await sheet(r.p)
   const deposit=await move('depositar')
   const stock=await snapshot()
   ok(success(deposit)&&conserved(before,'p')&&conserved(stock,'stock')&&stock.movements===before.movements+1)
   if(paused)await q("select com13_integridade.plat02_disponibilidade($1,false,$2,(select versao_acesso from com13_integridade.stash_controle where mesa=$1),false,true)",[r.m,U()])
   const mode=await read()
   ok(mode.protegido&&mode.habilitado===!paused)
   const current=await snapshot(),snapshotOld={id:r.p,usuario_id:user.p,mesa_id:r.m,nome_personagem:'Eco',dados:original.dados}
   const log={label,before,deposit,stock,current,attempts:[]}
   report.custody.push(log)
   const check=async(name,operation,expected=current)=>{
     const res=await operation()
     const after=await snapshot()
     const intact=eq(after,expected)
     log.attempts.push([name,compact(res),intact])
     test(label+'-'+name,['PT409','42501','23505','55000'].includes(res.code)&&intact,compact(res))
     ok(intact)
   }
   await check('delete',()=>call(endpoint(r.p),'p',undefined,'DELETE'))
   await check('insert',()=>call('/fichas','p',snapshotOld))
   await check('upsert',()=>call('/fichas?on_conflict=id','p',snapshotOld,'POST',{Prefer:'resolution=merge-duplicates,return=representation'}))
   await check('foto',()=>patch(original,original.dados))
   await check('desvincular',()=>call(endpoint(r.p),'p',{mesa_id:null},'PATCH'))
   const other=U()
   await check('copia',()=>call('/fichas','p',{...snapshotOld,id:other}))
   const solo=await call('/fichas','p',{...snapshotOld,id:other,mesa_id:null})
   ok(solo.rows===1)
   const loose=await sheet(other)
   await check('vincular',()=>call(endpoint(other),'p',{mesa_id:r.m},'PATCH'))
   ok(eq(loose,await sheet(other)))
   if(!paused){
     log.withdraw=await move('retirar','b')
     log.final=await snapshot()
     test('destinatario',success(log.withdraw)&&conserved(log.final,'b')&&log.final.movements===current.movements+1&&
       log.final.pCash===before.pCash&&log.final.bCash===before.bCash&&!(await read()).estoque.length,log.withdraw)
     await check('delete-pos-retirada',()=>call(endpoint(r.p),'p',undefined,'DELETE'),log.final)
   }
 }
}

exports.combat=async(ctx,api)=>{
 const {test,phase,room,user,q,report}=ctx
 const {call,compact}=api
 phase('L01-preparo')
 const live=await room(true,false,true),{move,snapshot,read,open}=service(ctx,api,live)
 const log=report.combat={}
 const map=U(),token=U()
 await q("update mesas set mapas=$2,mapa_ativo_jogadores_id=$3 where id=$1",[live.m,JSON.stringify([{id:map,slot:1,nome:'Lab',grid_cols:24}]),map])
 await q("insert into mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,iniciativa,visible_to_players) values($1,$2,$3,'player',$4,$5,'Lab',65,true)",[token,live.m,map,live.p,user.p])

 // A troca de mapa fecha a liberação. Liberar só depois de preparar o mapa.
 await open()
 log.before=await snapshot()
 log.valid=[await move('depositar'),await move('retirar'),await move('depositar')]
 log.ready=await snapshot()
 const split=s=>s.ledger.length===2&&s.ledger[0][3]==='stock'&&s.ledger[1][3]==='p'&&
   s.ledger.every(([id,v,n,where,reserved])=>n===1&&!reserved)&&!s.loads&&eq(s.p,[['reserva2',1]])&&!s.b.length
 test('L01-fora',log.valid.every(success)&&split(log.ready)&&log.ready.liberado&&!log.ready.active,log.valid.map(x=>x.status))
 phase('L01-iniciar')
 const fight=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'iniciar',p_participantes:[{token_id:token,modo:'ficha',prioridade:1}]})

 log.start=compact(fight)
 ok(fight.status===200&&fight.value?.combate?.id)
 const active=log.active=await snapshot()
 const s=await read(),b=await read('b')
 ok(active.active&&active.fight===fight.value.combate.id&&active.liberado&&split(active))
 ok(s.combate&&b.combate&&!s.acessoEfetivo&&!b.acessoEfetivo&&s.liberado)
 phase('L01-bloqueio')
 log.denials=[]
 for(const [dir,actor,item] of [['depositar','p','reserva2'],['retirar','p','med'],['retirar','b','med']]){
   const attempt=await move(dir,actor,item)
   const intact=eq(await snapshot(),active)
   log.denials.push({...attempt,intact})
   test('L01-'+dir+'-'+actor,attempt.status===409&&attempt.combat&&attempt.code==='PT409'&&
     !attempt.receipts&&intact&&String(attempt.access)===active.versao_acesso,attempt)
 }
 phase('L01-encerrar')
 const closed=await call('/rpc/gerenciar_combate','gm',{p_mesa_id:live.m,p_acao:'encerrar',p_versao:fight.value.combate.versao,p_combate_id:fight.value.combate.id})
 log.end=compact(closed)
 ok(closed.status===200&&!(await snapshot()).active)
 await open()
 log.after=[await move('depositar','p','reserva2'),await move('retirar','p','med')]
 const final=log.final=await snapshot()
 const all=[...log.valid,...log.denials,...log.after]
 test('L01-retorno',log.after.every(success)&&!final.active&&eq(final.p,[['med',1]])&&final.ledger[0][3]==='p'&&
   final.ledger[1][3]==='stock'&&final.pCash===log.before.pCash&&new Set(all.map(x=>x.op)).size===all.length,log.after.map(x=>x.status))
}
