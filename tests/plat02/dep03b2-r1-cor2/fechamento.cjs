'use strict'
const fs=require('node:fs'),ok=require('node:assert/strict')
const {hash,uuid,root}=require('./transporte.cjs')
const {storage,validate}=require('./validar.cjs')
const {adversaries}=require('./adversarios.cjs')
const run=process.env.COR21_RUN,contract=process.env.COR21_HASH
ok.equal(process.env.COR21_MODE,'HOM-LOCAL');ok.equal(process.cwd(),root);ok(uuid.test(run))
const get=f=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
const lines=f=>fs.readFileSync(f+'.ndjson','utf8').trim().split('\n').map(x=>JSON.parse(x))
const sha=x=>ok.match(x,/^[0-9a-f]{64}$/)
function verifyNative(results,events,f,sources){
 ok.equal(f.contract,contract);ok.equal(f.run,run)
 ok.deepEqual(f.final,{fase:'fechado',passagens:0,execucoes:0})
 ok.deepEqual(f.summary,{ciclos:0,incertos:0,abertos:0,versoes:0})
 ok.equal(f.retained.length,2);ok.equal(new Set(f.retained.map(x=>x.bucket_id)).size,2)
 for(const x of f.retained){ok(uuid.test(x.id)&&x.version);sha(x.hash)}
 ok(Array.isArray(sources)&&sources.length>0)
 for(const e of sources){
  ok(e.run===run&&uuid.test(e.op)&&Number.isFinite(Date.parse(e.utc)))
  ok(['api','volume','banco','proxy'].includes(e.source))
  ok(results.some(r=>r.name===e.scope&&r.resource===e.resource))
 }
 const set=new Set(),keys=new Set()
 ok.equal(results.length,storage.length*2)
 ok(events.length>0&&events.every(e=>e.run===run&&Number.isFinite(Date.parse(e.utc))))
 for(const kind of ['mapa','retrato'])for(const n of storage){
  const name=kind+'.'+n
  const [r,...dups]=results.filter(t=>t.name===name)
  ok(r&&!dups.length);ok.equal(r.run,run);ok.equal(r.contract,contract)
  ok(uuid.test(r.resource)&&uuid.test(r.actor)&&uuid.test(r.generation))
  ok.equal(r.phase,'mediado');ok(BigInt(r.epoch)>0n)
  ok(!keys.has(r.resource));keys.add(r.resource)
  for(const h of [r.before,r.after,r.closed,r.proof.db,...r.proof.proofs])sha(h)
  ok(Number.isInteger(r.proof.physical)&&r.proof.physical>=2)
  const ev=events.filter(e=>e.name===name)
  ok.equal(ev.filter(e=>e.event==='cenario.inicio').length,1)
  ok.equal(ev.filter(e=>e.event==='cenario.fim').length,1)
  ok.equal(ev.filter(e=>e.event==='cenario.falha').length,0)
  ok.equal(r.ids.length,r.observations.length)
  for(const op of r.ids){
   ok(uuid.test(op)&&!set.has(op));set.add(op)
   ok(ev.some(x=>x.op===op))
   const [receipt,...others]=r.journal.filter(x=>x.op===op)
   ok.equal(others.length,0);ok.equal(receipt.comando,'r1_preparar');sha(receipt.termos)
   ok.equal(r.observations.filter(x=>x[0]===op).length,1)
  }
  const src=sources.filter(e=>e.scope===name)
  for(const [op,state,id,version,digest] of r.observations){
   const found=src.filter(e=>e.op===op)
   if(state==='removido'){
    ok(found.some(e=>e.source==='volume'&&e.facts.entries===0))
    ok(found.some(e=>e.source==='banco'&&e.facts.state==='removido'&&!e.facts.id))
   }
   if(id){
    const m=found.find(e=>e.source==='banco'&&e.facts.id===id&&e.facts.version===version)?.facts
    ok(m&&m.receipts===1&&m.versions===1)
    for(const srcName of ['api','volume'])ok(found.some(e=>e.source===srcName&&e.facts.hash===digest&&
     e.facts.key===m.key&&e.facts.size===Number(m.bytes)&&(srcName==='api'||e.facts.version===version)))
   }
  }
  const count=state=>r.observations.filter(x=>x[1]===state).length
  if(n==='S03'){ok.equal(r.ids.length,0);ok.equal(r.before,r.after)}
  else ok(r.ids.length>0)
  if(n.startsWith('S04')||n==='S05'){
   ok.equal(count('ativo'),1)
   ok.equal(count('superado'),n==='S04.legado'?0:1)
   ok.equal(r.ids.length,n==='S04.legado'?1:2)
   ok.equal(new Set(r.observations.map(x=>x[4])).size,r.ids.length)
   if(n.startsWith('S04'))ok(r.proof.proofs.length>0)
  }
  if(n.startsWith('S08')){
   const proxies=src.filter(e=>e.source==='proxy')
   ok.equal(proxies.length,1);ok(r.ids.includes(proxies[0].facts.original))
   const {original,...delivery}=proxies[0].facts
   ok.deepEqual(delivery,r.trace)
   const pre=n==='S08.antes',got=n==='S08.recebida'
   ok.deepEqual(r.trace,{forwarded:pre?0:1,completed:!pre,delivered:got,
    lookup:pre?'desconhecido':n==='S08.envio'?'metadados':'confirmado'})
   ok.equal(count('ativo'),pre?0:1)
   ok.equal(r.journal.filter(x=>x.comando.startsWith('r1_vincular')).length,pre?0:1)
  }
  if(/^S(06|10|11)/.test(n))ok.equal(count('removido'),1)
  if(n.startsWith('S14')||['S01','S02','S07','S09','S12','S13','S15'].includes(n))ok.equal(count('ativo'),1)
 }
}
function main(){
 const f=get('final21'),clean=get('clean'),matched=get('matched')
 ok.equal(get('sessions').final,0)
 ok.equal(clean.state.length,6);ok(clean.state.every(x=>x.stop&&!x.oom))
 ok.equal(matched.run,run);ok.equal(matched.same,true);ok.equal(matched.portsFree.length,7)
 ok.equal(get('fundacao').results.length,10)
 ok.equal(f.cases,hash(fs.readFileSync('casos21.ndjson')))
 ok.equal(f.events,hash(fs.readFileSync('tempos21.ndjson')))
 ok.equal(f.catalogHash,hash(fs.readFileSync('catalogo21-final.json')))
 ok.equal(f.sources,hash(fs.readFileSync('fontes21.ndjson')))
 const sources=lines('fontes21')
 const rows=lines('casos21'),events=lines('tempos21')
 verifyNative(rows,events,f,sources)
 for(const breakOne of [
  a=>a.pop(),a=>{a[0]=a[1]},a=>{a[0].run=null},a=>{a[1].proof.db=null},
  a=>{a.find(x=>x.name==='mapa.S08').trace.delivered=true},
  a=>{a.find(x=>x.name==='retrato.S05').observations.pop()},
  a=>{a.find(x=>x.name==='mapa.S04.legado').proof.proofs=[]}
 ]){
  const copy=structuredClone(rows);breakOne(copy)
  ok.throws(()=>verifyNative(copy,events,f,sources))
 }
 ok.throws(()=>verifyNative(rows,[],f,sources))
 ok.throws(()=>verifyNative(rows,events,{...f,summary:{...f.summary,incertos:1}},sources))
 ok.throws(()=>verifyNative(rows,events,f,sources.filter(e=>e.source!=='volume')))
 // O livro independente da série 20 não pode ser deduzido do resultado nativo.
 // Nunca sintetizar os três testemunhos a partir de um só resumo.
 if(!fs.existsSync('livro21.json')||!fs.existsSync('plano21.json'))throw Error('ATESTACOES_INDEPENDENTES_PENDENTES')
 const book=get('livro21'),plan=get('plano21')
 ok.equal(plan.run,run);ok.equal(plan.contract,contract)
 for(const row of rows){
  const p=plan.contexts[row.name]
  ok.equal(row.generation,p.generation);ok.equal(row.epoch,p.epoch)
  const b=book.results.find(x=>x.name===row.name)
  ok.equal(b.resource,row.resource)
  ok(events.some(e=>e.name===row.name&&e.op===b.op))
 }
 plan.artifact=(label,source='controle')=>{
  ok.match(label,/^[A-Za-z0-9_.-]+$/);ok(['controle','dbProof','clientProof','observerProof'].includes(source))
  const file='prova-'+label+'-'+source+'.json'
  ok(fs.lstatSync(file).isFile())
  return fs.readFileSync(file)
 }
 ok(validate(book,plan));ok(adversaries(book,plan)>20)
}
main()
