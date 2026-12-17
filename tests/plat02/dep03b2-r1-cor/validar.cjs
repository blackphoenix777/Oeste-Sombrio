'use strict'
const assert=require('node:assert/strict')
const {uuid,hash}=require('./transporte.cjs')
// O resultado de um caso é calculado das testemunhas. Não existe flag "passou".
const storage=[
 'S01','S02','S03','S04','S04.gif','S04.legado','S04.compartilhado','S05',
 'S06','S06.expirada','S06.tardia','S07','S07.semBytes','S07.semMeta',
 'S08.envio','S08','S08.antes','S08.recebida','S09','S10','S10.tardia',
 'S11','S11.retomada','S12','S13','S14','S14.compartilhado','S14.corrida','S15'
]
const denials={
 S03:['42501'],S09:['PT409'],S10:['42501'],'S10.tardia':['42501','PT409'],
 S12:['42501'],S14:['PT409'],'S14.compartilhado':['PT409'],'S14.corrida':['PT409','55P03'],
 'S06.tardia':['42501','PT409'],'S07.semMeta':['PT409','55000'],'S07.semBytes':['PT409','55000'],
 servico:['55000'],verificador:['55000'],vencida:['55000'],contradicao:['55000'],ausente:['55000'],
 geracao:['42501','55000'],adulterado:['42501'],expirada:['401','42501','55000'],revogada:['42501'],
 conta:['42501'],removido:['42501'],bloqueio:['55P03'],visita:['CONTEXTO'],atraso:['CONTEXTO'],anterior:['CONTEXTO'],incompleto:['CONTEXTO'],timeout:['CONTEXTO'],pgrst202:['CONTEXTO'],http404:['CONTEXTO'],catalogo:['55000']
}
const availability={servico:'indisponivel',verificador:'desconhecida',vencida:'expirada',contradicao:'contraditoria',ausente:'ausente'}
const rpc=['descobrir','perfil','modelo','mesa','nota','preparar','vincular','retirar','retomar']
const expected=[
 ...['mapa','retrato'].flatMap(k=>storage.map(s=>[k+'.'+s,s,k])),
 ...Object.keys(denials).filter(n=>!n.startsWith('S')).map(n=>['D.'+n,n,'contexto']),
 ['D.parcial','parcial','perfil'],['D.recibo','recibo','revogado'],
 ...rpc.flatMap(n=>(n==='descobrir'?['sim','nao']:['sim','nao','licencaExpirada','licencaRevogada']).map(a=>['RPC.'+n+'.'+a,a,n])),
 ...['medir','drenar','atestar_ausencia','publicar_sinal'].flatMap(n=>['sim','nao'].map(a=>['interno.'+n+'.'+a,a,n]))
]
const digest=x=>assert(typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)&&!/^0+$/.test(x))
function id(x){assert(typeof x==='string'&&uuid.test(x))}
function instant(x){assert(typeof x==='string'&&x.endsWith('Z')&&Number.isFinite(Date.parse(x)));return Date.parse(x)}
function byteState(s){
 digest(s.key);digest(s.sha);digest(s.version);id(s.id)
 assert(Number.isSafeInteger(s.size)&&s.size>0)
 assert.equal(s.storage,s.sha);assert.equal(s.physical,s.sha)
 assert.equal(s.metaSize,s.size);assert.equal(s.metaVersion,s.version)
 assert.equal(s.metaId,s.id);assert.equal(s.physicalKey,s.key)
 assert(['png','gif'].includes(s.format))
}
function absent(s){
 digest(s.key)
 assert.deepEqual([s.meta,s.physical,s.references,s.pending,s.inFlight],[0,0,0,0,0])
 digest(s.drain);digest(s.observation);assert.notEqual(s.drain,s.observation)
}
function negative(r,allowed){
 assert(allowed.includes(r.code));assert.equal(r.effects,0);assert.equal(r.receipts,0)
 assert.equal(r.before,r.after)
 if(r.code==='55P03'){
  // Hash da projeção da operação perdedora, separado de qualquer efeito legítimo do vencedor.
  digest(r.unlocked);assert.equal(r.unlocked,r.after)
  assert(instant(r.unlockedAt)>instant(r.releasedAt));assert.equal(r.loserRows,0)
 }
}
function check(r,[name,n,k],session){
 assert.equal(r.name,name);assert.equal(r.scope,k);assert.equal(r.run,session.run)
 assert.equal(r.phase,'mediado');id(r.generation);assert.equal(r.generation,session.contexts[name].generation)
 assert.equal(r.epoch,session.contexts[name].epoch)
 assert.equal(r.op,session.contexts[name].op)
 assert.equal(r.contract,session.contract);assert.match(r.epoch,/^[1-9][0-9]*$/)
 id(r.op);id(r.actor);id(r.resource)
 assert(instant(r.started)>=instant(session.started)&&instant(r.ended)>=instant(r.started))
 assert(instant(r.ended)<=instant(session.closedAt))
 for(const h of [r.args,r.before,r.after,r.unrelatedBefore,r.unrelatedAfter,r.dbProof,r.clientProof])digest(h)
 assert.notEqual(r.clientProof,r.dbProof);assert.equal(r.unrelatedBefore,r.unrelatedAfter)
 assert.equal(r.preconditions,true)
 assert.equal(r.observedOp,r.op)
 assert(Number.isSafeInteger(r.effects)&&Number.isSafeInteger(r.receipts))
 if(denials[n])negative(r,denials[n])
 if(['nao','licencaRevogada','licencaExpirada'].includes(n))negative(r,['42501'])
 if(n==='catalogo'){assert.equal(r.catalog,'contraditoria');assert.equal(r.newTickets,0)}
 if(n==='anterior'){digest(r.legacyProof);assert.equal(r.classification,'anterior')}
 if(['incompleto','timeout','pgrst202','http404'].includes(n))assert.equal(r.classification,'desconhecida')
 if(n==='sim'||n==='recibo'||n==='parcial'){
  const read=k==='descobrir'||n==='recibo'
  assert.equal(r.effects,read?0:1)
  assert.equal(r.receipts,read||name.startsWith('interno.')?0:1)
  if(read)assert.equal(r.before,r.after);else assert.notEqual(r.before,r.after)
  if(n==='recibo')assert.deepEqual(r.fields,['op','situacao'])
  if(n==='parcial')assert.deepEqual(r.capacities,['perfil:comprovada','objetos:indisponivel'])
  assert.equal(r.code,'OK')
 }
 if(availability[n]){
  assert.equal(r.catalog,'instalado');assert.equal(r.operational,availability[n])
  assert.equal(r.newTickets,0)
 }
 if(n==='geracao'){id(r.oldGeneration);assert.notEqual(r.oldGeneration,r.generation)}
 if(denials[n]?.includes('CONTEXTO')){assert.equal(r.sent,0);assert.equal(r.discarded,1)}
 if(!storage.includes(n))return
 digest(r.observerProof);assert(![r.dbProof,r.clientProof].includes(r.observerProof))
 assert.equal(r.bucket,k==='mapa'?'mesa-maps':'character-portraits')
 if(!denials[n]){
  const count=['S02','S06','S06.expirada','S08.antes'].includes(n)?0:1
  assert.equal(r.effects,count);assert.equal(r.receipts,count)
  assert.equal(r.code,n==='S08.antes'||n==='S06'?'ECONNRESET':'OK')
  if(count)assert.notEqual(r.before,r.after)
 }
 if(['S01','S02','S07','S15','S08','S08.recebida','S08.envio'].includes(n))byteState(r.current)
 if(n==='S02')assert.equal(r.before,r.after)
 if(n==='S03'){assert.equal(r.newTickets,0);assert.equal(r.newFiles,0)}
 if(n.startsWith('S04')){
  byteState(r.old);byteState(r.untilSwap);byteState(r.current)
  assert.deepEqual(r.old,r.untilSwap)
  assert.equal(r.old.format,'png');assert.equal(r.current.format,n==='S04.gif'||(k==='mapa'&&n!=='S04')?'gif':'png')
  for(const f of ['key','sha','id'])assert.notEqual(r.old[f],r.current[f])
  assert.equal(r.link,r.current.key);assert.equal(r.previous,r.old.key)
  assert.equal(r.logicalBefore,r.resource);assert.equal(r.logicalAfter,r.resource)
  digest(r.revisionBefore);digest(r.revisionAfter);assert.notEqual(r.revisionBefore,r.revisionAfter)
  if(k==='mapa'){assert([1,2,3,4].includes(r.slot));assert.equal(r.slot,r.slotAfter)}
  if(n==='S04.legado')assert.equal(r.priorVersions,0)
  if(n==='S04.compartilhado')assert(r.priorRefs>1&&r.refsAfter>=1)
  assert.equal(r.previousState,n==='S04.legado'?'preservado':'superado')
  assert.deepEqual(r.old,r.oldAfter)
 }
 if(n==='S05'){
  id(r.loser);assert.notEqual(r.op,r.loser);assert.equal(r.winner,r.op)
  assert.deepEqual([r.commits,r.loserReceipt,r.loserVersions,r.loserFiles],[1,0,0,0])
  assert(['PT409','55P03'].includes(r.conflict))
  assert.equal(r.confirmedOp,r.winner);byteState(r.current)
  if(r.conflict==='55P03'){digest(r.loserBefore);assert.equal(r.loserAfterUnlock,r.loserBefore)}
 }
 if(n.startsWith('S06')||n.startsWith('S07')||n.startsWith('S10')||n==='S15'){
  assert(instant(r.recoveredAt)>instant(r.faultAt));digest(r.recoveryProof)
  if(!['S07.semBytes','S07.semMeta'].includes(n))assert.equal(r.pendingAfter,0)
  if(n==='S06')assert(r.sent===24&&r.total>r.sent)
  if(n.startsWith('S06')||n.startsWith('S10'))absent(r.residue)
  if(n.endsWith('tardia'))assert.equal(r.lateAdmitted,false)
  if(n==='S15'){assert(r.newStart!==r.oldStart);instant(r.oldStart);instant(r.newStart);assert.equal(r.pendingAtRestart,1)}
  if(n==='S07'||n==='S15'){byteState(r.staged);assert.deepEqual(r.current,r.staged);assert.equal(r.linkBeforeRecovery,r.originalKey);digest(r.originalKey)}
  if(n.startsWith('S07.sem'))assert.deepEqual([r.metadata,r.bytes,r.decision],n==='S07.semMeta'?[0,1,'incerto']:[1,0,'incerto'])
 }
 if(n.startsWith('S08')){
  const pre=n==='S08.antes',sent=n==='S08.recebida'
  assert.equal(r.layer,n==='S08.envio'?'storage':'vinculo')
  assert.equal(r.delivered,sent);assert.equal(r.forwarded,pre?0:1);assert.equal(r.completed,!pre)
  assert.equal(r.queried,r.op);assert.equal(r.lookup,pre?'desconhecido':r.layer==='storage'?'metadados':'confirmado')
  assert(instant(r.queryAt)>instant(r.faultAt))
  assert.deepEqual([r.versions,r.duplicates,r.orphans],[1,0,0])
  if(!pre){assert.equal(r.divergent,'PT409');assert.equal(r.sameIdentity,true);assert.equal(r.confirmedOp,r.op)}
  if(n==='S08.envio'){assert.equal(r.uploads,1);id(r.linkOp);assert.notEqual(r.linkOp,r.op)}
  if(pre){byteState(r.staged);assert.equal(r.linkBefore,r.linkAfter);digest(r.linkBefore)}
  assert.equal(r.versionRows,1);assert.equal(r.receiptRows,pre?0:1)
  if(n==='S08')assert(instant(r.retryAt)>instant(r.queryAt))
 }
 if(n==='S11'||n==='S11.retomada'||n==='S13'){
  byteState(r.old);absent(r.residue);assert.equal(r.old.key,r.residue.key)
  assert.equal(r.refsAtDelete,0);assert.equal(r.deletes,1)
  if(n==='S11.retomada'){id(r.initial);assert.equal(r.resumed,r.initial);assert.equal(r.expired,true)}
  if(n==='S13'){byteState(r.current);assert.notEqual(r.old.key,r.current.key)}
 }
 if(n.startsWith('S14')||n==='S12'||n==='S09'){
  byteState(r.old);assert.deepEqual(r.old,r.oldAfter);assert.equal(r.deletes,0)
  if(n.startsWith('S14'))assert(r.refsAfter>=(n==='S14.compartilhado'?2:1))
 }
}
function validate(x,planned){
 assert.equal(x.kind,'integral-limpo');id(x.run);id(x.generation);digest(x.contract)
 assert.equal(x.run,planned.run);assert.equal(x.contract,planned.contract)
 assert.equal(x.results.length,expected.length)
 assert.deepEqual(x.contexts,planned.contexts);assert.equal(x.generation,planned.generation)
 const ids=new Set()
 for(const spec of expected){
  const matches=x.results.filter(r=>r.name===spec[0]);assert.equal(matches.length,1,spec[0])
  check(matches[0],spec,x);assert(!ids.has(matches[0].op));ids.add(matches[0].op)
 }
 assert.deepEqual(x.cleanup,{phase:'fechado',sessions:0,tickets:0,files:0,objects:0,passages:0,pending:0,owned:0,ports:0})
 digest(x.inventoryBefore);assert.equal(x.inventoryBefore,x.inventoryAfter)
 assert.equal(x.replay,true);assert.equal(x.interrupted,false)
 for(const label of ['origem','CLI39','corte','mapa45','DB1','DB2','A11','RET21','COM18','COM21','COM22A','PLAT03','relacoes','privacidade','CAS','regimes_pausa_6B_COM18','sessoes_por_rpc','check18','plus18','catalogoFinal','limpeza']){
  const p=x.proofs[label];assert.equal(p.run,x.run);digest(p.hash)
  const independent=JSON.parse(planned.artifact(label))
  assert.deepEqual([independent.run,independent.label,independent.contract,independent.verdict],
   [x.run,label,x.contract,'APROVADO'])
  assert(independent.checks.length>0)
  for(const c of independent.checks){digest(c.proof);assert.equal(c.verdict,'APROVADO')}
  assert.equal(p.verdict,'APROVADO');assert.equal(hash(planned.artifact(label)),p.hash)
 }
 for(const r of x.results)for(const source of ['dbProof','clientProof',...(storage.includes(r.name.slice(r.name.indexOf('.')+1))?['observerProof']:[])]){
  const raw=planned.artifact(r.name,source)
  assert.equal(hash(raw),r[source])
  const obs=JSON.parse(raw)
  assert.deepEqual([obs.run,obs.name,obs.phase,obs.op,obs.source,obs.actor,obs.resource,obs.epoch],
   [x.run,r.name,r.phase,r.op,source,r.actor,r.resource,r.epoch])
  assert.equal(obs.effects,r.effects);assert.equal(obs.receipts,r.receipts)
  assert.equal(obs.before,r.before);assert.equal(obs.after,r.after)
  assert.equal(obs.code,r.code);assert.equal(obs.generation,r.generation)
  assert.equal(obs.contract,x.contract);assert.equal(obs.args,r.args)
  const {dbProof,clientProof,observerProof,...statement}=r
  assert.deepEqual(obs.statement,statement)
 }
 return true
}
module.exports={expected,storage,denials,availability,rpc,validate,check}
