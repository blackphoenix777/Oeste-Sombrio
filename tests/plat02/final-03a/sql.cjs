const ok=require('node:assert/strict'),{isDeepStrictEqual:eq}=require('node:util')
module.exports=async ctx=>{
 const {test,q,one,a,b,begin,phase,audit,guard,patch,empty,before,r,sheet,npcs,npc,sleep,room}=ctx
 // A deixa efeito pendente. B deve aguardar A ou responder NOWAIT ainda sob a trava.
 async function race(name,u,v,sql,left,right,revision){
   phase(name);await guard()
   await begin(a,u,revision);await begin(b,v,revision)
   const winner=await one(sql,left,a)
   ok(winner)
   let settled
   const pending=one(sql,right,b).then(value=>settled={value},e=>settled={code:e.code,occupied:e.code==='PT409'&&e.message==='OCUPADO'})
   let blocked=false
   for(let i=0;i<40&&!settled;i++){
     if((await one("select $1=any(pg_blocking_pids($2)) as waiting",[a.processID,b.processID],audit)).waiting){blocked=true;break}
     await sleep(25)
   }
   const barrier=blocked?'wait':(settled?.code==='55P03'||settled?.occupied)?'nowait':'unproven'
   await q('commit',[],a)
   const result=await pending
   await q(result.code?'rollback':'commit',[],b)
   return {barrier,loser:result.code||'accepted',occupied:result.occupied}
 }
 ctx.race=race
 const rev=before.id+'/'+before.updated_at
 const s=await race('duas-sessoes','p','p',patch,[r.p,empty],[r.p,{...before.dados,inventoryItems:[{...ctx.med,qty:2}]}],rev)
 const row=await sheet(r.p)
 test('duas-sessoes',s.barrier==='wait'&&s.loser==='PT409'&&eq(row.dados,empty)&&row.updated_at!==before.updated_at,s)
 const rpc="select plat02_gravar_npcs_se_iguais($1,$2,$3) v"
 const next=[{...npc[0],nome:'Novo'},npc[1]]
 const n=await race('npc-concorrencia','gm','gm',rpc,[r.m,JSON.stringify(npc),JSON.stringify(next)],[r.m,JSON.stringify(npc),'[]'])
 test('npc-concorrencia',n.barrier==='wait'&&n.loser==='PT409'&&eq(await npcs(r.m),next),n)
 ctx.trad=await room()
 phase('provisao')
 ctx.live=await room(true)
}
