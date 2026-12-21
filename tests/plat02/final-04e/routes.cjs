const ok=require('node:assert/strict'),{randomUUID:U,createHmac}=require('node:crypto')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const origin='http://tauri.localhost'
module.exports=async (ctx,f)=>{
 const {report,phase,guard,jwt,ports,sleep,hash}=ctx
 const {user,sheet,npcs,one,audit,q,target:t,control:c,data}=f
 const read=(s,v)=>one(s,v,audit)
 const check=(name,value,result)=>{report.tests.push({name,pass:!!value,result});ok(value,name)}
 const base='http://127.0.0.1:'+ports[1]
 const sign=who=>{
   const p=enc({typ:'JWT',alg:'HS256'})+'.'+enc({role:'authenticated',sub:user[who],session_id:U(),exp:Math.floor(Date.now()/1000)+240})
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
 const state=async(who='p')=>{
  const r=await rpc('ler_stash',{p_mesa:t.m,p_ficha:t[who]},who)
  ok.equal(r.status,200)
  return r.value
 }
 const fingerprint=async r=>hash(JSON.stringify(await read(`select
 (select to_jsonb(m) from public.mesas m where id=$1) m,
 (select jsonb_agg(f order by id) from public.fichas f where mesa_id=$1) f,
 (select jsonb_agg(u order by usuario_id) from public.membros_mesa u where mesa_id=$1) u,
 (select jsonb_agg(e order by arma) from com13_integridade.equipamentos e where mesa=$1) e,
 (select jsonb_agg(v order by op) from com13_integridade.movimentos_equipamento v where mesa=$1) v,
 (select to_jsonb(s) from public.mesa_combate_sinais s where mesa_id=$1) s,
 (select to_jsonb(k) from com13_integridade.stash_controle k where mesa=$1) k`,[r.m])))
 phase('provision')
 const controlBefore=await fingerprint(c)
 const pack=(await read("select jsonb_object_agg(id::text,jsonb_build_object('titular',usuario_id,'itens',dados->'inventoryItems')) v from fichas where mesa_id=$1",[t.m])).v
 ok.equal(pack[t.p].itens[0].id,'med')
 ok.equal(pack[t.b].itens.length,0)
 await q('select com13_integridade.plat02_provisionar($1,$2,$3,false,true,true)',[t.m,U(),pack])
 const initial=await state()
 check('closed',initial.habilitado&&initial.protegido&&!initial.liberado&&!initial.combate,initial.versaoAcesso)
 const grant=who=>rpc('acesso',{p_mesa:t.m,p_op:U(),p_acao:'liberar',p_versao:initial.versaoAcesso},who)
 const before=await fingerprint(t),refusal=await grant('p')
 check('player',refusal.status===403&&refusal.code==='42501'&&before===await fingerprint(t),compact(refusal))
 const granted=await grant('gm')
 check('sheriff',granted.status===200&&granted.value.liberado&&(await state()).liberado,compact(granted))
 async function verify(expected,version){
  const a=await sheet(t.p),b=await sheet(t.b)
  const inventory=row=>row.dados.inventoryItems.reduce((n,item)=>{ok.equal(item.id,'med');return n+Number(item.qty)},0)
  const ledger=await q("select arma,versao::int,em_stash,ficha,(estado->>'qty')::int qty,estado->>'id' id from com13_integridade.equipamentos where mesa=$1 and not retirado",[t.m],audit)
  ok.equal(ledger.length,1)
  const [l]=ledger,counts=[inventory(a),l.em_stash?l.qty:0,inventory(b)]
  ok.deepEqual(counts,expected)
  ok(l.arma==='med'&&l.id==='med'&&l.qty===1&&l.versao===version&&l.ficha===(counts[0]?t.p:counts[2]?t.b:null))
  check('custody-'+version,true,{counts,id:l.id,version})
 }
 await verify([1,0,0],1)
 const ops=[]
 for(const [dir,who,n] of [['depositar','p',2],['retirar','b',3]]){
  phase(dir)
  const st=await state(who),item=(n===2?st.pessoais:st.estoque).find(i=>i.id==='med')
  ok(item&&st.liberado)
  const body={p_mesa:t.m,p_op:U(),p_direcao:dir,p_ficha:t[who],p_item:'med',p_quantidade:1,p_versao_item:item.versao,p_versao_acesso:st.versaoAcesso,p_ficha_atualizada:st.fichaAtualizada}
  const response=await rpc('movimentar',body,who)
  check(dir,response.status===200&&response.value.op===body.p_op&&response.value.destino==='med'&&response.value.situacao==='confirmado'&&response.value.quantidade===1,compact(response))
  ops.push(body.p_op)
  const snap=await fingerprint(t)
  const retry=await rpc('movimentar',body,who)
  const receipt=await rpc('recibo',{p_mesa:t.m,p_op:body.p_op,p_encerrar:false},who)
  ok.deepEqual(retry.value,response.value);ok.deepEqual(receipt.value,response.value)
  const sql=await read("select count(*)::int n from com13_integridade.movimentos_equipamento where mesa=$1 and op=$2 and ator=$3 and resposta-'xerife'=$4::jsonb",[t.m,body.p_op,user[who],response.value])
  check(dir+'-repeat',snap===await fingerprint(t)&&sql.n===1&&retry.status===200&&receipt.status===200,{operationHash:hash(body.p_op),receipt:receipt.status,rows:sql.n})
  await verify(n===2?[0,1,0]:[0,0,1],n)
 }
 const total=await read("select count(*)::int n,count(distinct op)::int ids from com13_integridade.movimentos_equipamento where mesa=$1 and pedido#>>'{stash,tipo}' in ('depositar','retirar')",[t.m])
 const controlAfter=await fingerprint(c)
 check('two movements and control unchanged',total.n===2&&total.ids===2&&ops[0]!==ops[1]&&controlBefore===controlAfter,{total,controlBefore,controlAfter})
 phase('npc')
 const prev=await npcs(t.m)
 const edit=name=>rpc('gravar_npcs_se_iguais',{p_mesa:t.m,p_antes:prev,p_depois:[{...prev[0],nome:name},prev[1]]},'gm')
 const results=await Promise.all([edit('one'),edit('two')])
 const winner=results.findIndex(r=>r.status===200)
 const now=await npcs(t.m)
 check('NPC CAS',winner>=0&&results[1-winner].code==='PT409'&&now[0].nome===['one','two'][winner],results.map(compact))
 const bypass=await call('/mesas?id=eq.'+t.m,'gm',{npcs_mesa:prev},'PATCH')
 check('NPC direct',bypass.code==='PT409'&&hash(JSON.stringify(now))===hash(JSON.stringify(await npcs(t.m))),compact(bypass))
 phase('recreation')
 const id=U(),create=nome=>call('/fichas','p',{id,usuario_id:user.p,nome_personagem:nome,dados:{...data,nome,inventoryItems:[]}})
 ok.equal((await create('Old')).rows,1)
 const old=await sheet(id)
 ok.equal((await call(endpoint(id),'p',undefined,'DELETE')).rows,1)
 ok.equal((await create('New')).rows,1)
 const fresh=await sheet(id)
 ok.notEqual(fresh.created_at,old.created_at)
 const scoped=(row,notas)=>call(endpoint(id)+'&usuario_id=eq.'+user.p+'&mesa_id=is.null&created_at=eq.'+encodeURIComponent(row.created_at)+'&updated_at=eq.'+encodeURIComponent(row.updated_at),'p',{dados:{...row.dados,notas}},'PATCH',{'x-plat02-revision':rev(row)})
 const obsolete=await scoped(old,'obsolete')
 ok.deepEqual(await sheet(id),fresh)
 const valid=await scoped(fresh,'accepted')
 check('same UUID',obsolete.rows===0&&obsolete.status===200&&valid.rows===1&&(await sheet(id)).dados.notas==='accepted',[compact(obsolete),compact(valid)])
 phase('ret01')
 const src=await sheet(c.p),seal=U()
 const marked={...src.dados,'pericia-blefe-d6':false,'pericia-blefe-d12':true,'pericia-blefe-d12-2':true,'pericia-blefe-ret01':seal}
 ok.equal((await patch(src,marked)).rows,1)
 const updated=await sheet(c.p)
 ok.equal((await patch(updated,{...updated.dados,notas:'RET'})).rows,1)
 const unmarked=await patch(await sheet(c.p),src.dados)
 const end=await sheet(c.p)
 const unprotected=await read('select count(*)::int n from com13_integridade.stash_controle where mesa=$1',[c.m])
 check('double d12',end.dados['pericia-blefe-d12-2']&&end.dados['pericia-blefe-d12']&&end.dados['pericia-blefe-ret01']===seal&&end.dados.notas==='RET'&&unmarked.code==='PT409'&&!unprotected.n,compact(unmarked))
}
