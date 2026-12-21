'use strict'
// Offline, from the worktree root. No Docker, CLI, SQL or network calls.
const ok=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs')
const {hash,map,plan,candidate}=require('./base.cjs')
const e=require('./evidence.json'),dir='database/plat02-stash/'
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')
for(const [name,h] of Object.entries(e.sources))ok.equal(hash(read(path.join(__dirname,name))),h)
const b=read(dir+'final-03a-1/guarda.sql')
const body=read(dir+'final-04e/revisao-guarda.sql')
ok.equal(body,candidate+'\n'+b)
ok.equal(hash(body),'1b04f981ac15753e0c1b84c363ad012b77e2e0393f47143de521960497001019')
ok.equal(hash(body),e.compound.sha)
ok.equal(hash(candidate),e.compound.first)
ok.equal(hash(b),e.compound.second)
ok.equal(Buffer.byteLength(candidate)+1,e.compound.offset)
ok.equal(Buffer.byteLength(body),e.compound.bytes)
ok.equal(e.base39.n,39)
ok(e.facts.private&&e.facts.signal&&e.facts.pub===9&&e.facts.triggers===8)
const rows=map.trimEnd().split('\n').slice(1).map(l=>l.split('\t'))
ok.equal(e.sequence.length,6)
for(const [j,s] of e.sequence.entries()){
 const i=j+39
 ok.equal(s.position,i+1)
 ok.equal(s.n,i+1)
 ok.equal(s.hash,hash(plan[i]))
 ok.equal(s.record.file,rows[i][2])
 ok.equal(s.record.h,rows[i][12])
 ok.equal(s.adh.stash_controle,0)
 ok(e.cli.some(c=>c.pending?.length===1&&c.pending[0]===s.record.file))
}
const state=e.sequence.at(-1)
ok.deepEqual(e.failures.map(a=>a.kind),['prerequisite','middle','journal'])
for(const a of e.failures){
 ok.equal(a.exit,1);ok.deepEqual(a.before,a.after)
 for(const key of ['n','history','catalog','acl','data'])ok.equal(a.clean[key],state[key])
}
ok.equal(e.listed,46)
ok.deepEqual(e.failures.map(f=>f.found),['42710','QA_BETWEEN_FRAGMENTS','QA_JOURNAL_BOTH'])
ok.deepEqual(e.active.map(r=>r.tgname),['plat02_cas_npcs','plat02_criacao_ficha','zzz_plat02_revisao'])
ok(e.active.every(r=>r.tgenabled==='O'&&!r.prosecdef))
ok.equal(e.final.data,state.data)
ok.equal(e.final.n,46)
ok.equal(e.final.record.file,e.compound.file)
ok.deepEqual(e.cli.filter(c=>c.pending).at(-1).pending,[])
ok(e.recovery.equal&&e.recovery.sameHistory)
ok.deepEqual({...e.base39,catalog:e.recovery.predictedCatalog},e.recovery.destination)
ok.deepEqual(e.recovery.drift[1],[])
ok.deepEqual(e.recovery.drift[0].slice().sort(),e.recovery.transforms.map(t=>t.object).sort())
ok(e.recovery.transforms.length<=5)
ok(e.complete&&e.clean&&e.peak<=2&&!e.monitor&&!e.residue)
ok.deepEqual(e.before,e.after)
ok.deepEqual(e.tests.map(t=>t.name),[
 'closed','player','sheriff','custody-1','depositar','depositar-repeat','custody-2',
 'retirar','retirar-repeat','custody-3','two movements and control unchanged',
 'NPC CAS','NPC direct','same UUID','double d12'
])
ok(e.tests.every(t=>t.pass))
const r=Object.fromEntries(e.tests.map(t=>[t.name,t.result]))
ok.equal(r.closed,1)
ok.deepEqual(r.player,[403,'42501'])
for(const name of ['sheriff','depositar','retirar'])ok.equal(r[name][0],200)
for(const name of ['depositar-repeat','retirar-repeat']){
 ok.equal(r[name].receipt,200);ok.equal(r[name].rows,1)
}
ok.notEqual(r['depositar-repeat'].operationHash,r['retirar-repeat'].operationHash)
for(const n of [1,2,3]){
 ok.equal(r['custody-'+n].id,'med');ok.equal(r['custody-'+n].version,n)
}
const control=r['two movements and control unchanged']
ok.deepEqual(control.total,{n:2,ids:2});ok.equal(control.controlBefore,control.controlAfter)
ok.deepEqual(r['NPC CAS'].slice().sort((a,b)=>a[0]-b[0]),[[200,null],[409,'PT409']])
for(const k of ['NPC direct','double d12'])ok.deepEqual(r[k],[409,'PT409'])
ok.deepEqual(r['same UUID'],[[200,0],[200,1]])
ok.deepEqual(e.tests.filter(t=>t.name.startsWith('custody-')).map(t=>t.result.counts),[[1,0,0],[0,1,0],[0,0,1]])
console.log('FINAL-04E OK',e.compound.sha,e.tests.length)
