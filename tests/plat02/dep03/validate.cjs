const fs=require('fs'),ok=require('assert/strict'),cp=require('child_process'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const git=(...args)=>cp.execFileSync('git',args,{maxBuffer:128e6}),rev=k=>git('rev-parse',k).toString().trim()
const d='database/plat02-stash/',read=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
const ref='ec11e15e00d4ece4f172ffb0f7365145a20d1a38'
const expected={main:'8a82f38fddc10b550ce53809fe8339ae7e0f6c51','HEAD:dist':'8951c9b285e6545872a37019480775ca6515942b','HEAD:supabase/migrations':'58cebb071ae983dd8aec703192e025487041c472',['HEAD:'+d+'migracoes-candidatas']:'3a50daf684b994be7cfd83fc19da56db7e91eb3c','v1.4.10^{commit}':'b2dbc5a477c01cb8d430b6358686b8b4e7700048'}
for(const [k,v] of Object.entries(expected))ok.equal(rev(k),v)
for(const [n,total] of [[12,20],[13,396],[14,26],[15,null]]){
 const manifest=d+n+'-manifesto-sha256.tsv',records=read(manifest).trim().split('\n').slice(1).map(l=>l.split('\t'))
 ok.equal(new Set(records.map(l=>l[2])).size,records.length)
 if(total)ok.equal(records.length,total)
 const bytes=gitBatch(records.map(([,len,p,r])=>(n<14?'55184a53f8616084119716e11e96fbebee24b03d':r||ref)+':'+p))
 for(const [i,[sha,len,p]] of records.entries()){
 const b=bytes[i];ok.equal(b.length,+len,p);ok.equal(hash(b),sha,p)
 if(n>=14)ok.equal(hash(read(p)),sha,p)
 }
 console.log(n,records.length,hash(read(manifest)))
}
function gitBatch(paths){
 const b=cp.execFileSync('git',['cat-file','--batch'],{input:paths.join('\n')+'\n',maxBuffer:128e6})
 let i=0
 return paths.map(p=>{const e=b.indexOf(10,i),n=+b.subarray(i,e).toString().split(' ')[2];ok(Number.isInteger(n),p);i=e+2+n;return b.subarray(e+1,i-1)})
}
const evidence=JSON.parse(read(d+'15-evidencias.json')),provenance=JSON.parse(read(d+'15-proveniencia.json'))
ok.equal(evidence.controls.length,8)
for(const r of evidence.controls)ok(['APROVADO','REPROVADO','INCONCLUSIVO','NÃO EXECUTADO'].includes(r))
ok.equal(evidence.matrix.length,8)
ok.equal(provenance.base,ref)
ok.equal(evidence.decision,'NO-GO')
for(const p of git('diff','--name-only',ref,'HEAD').toString().trim().split('\n'))ok(/^(database\/plat02-stash\/15-|tests\/plat02\/dep03\/)/.test(p),p)
ok.equal(evidence.steps.length,45)
const map=read(d+'14-mapa-migracoes.tsv').trim().split('\n').slice(1).map(l=>l.split('\t'))
for(const [i,step] of evidence.steps.entries()){
 ok.equal(step.exit,0)
 ok.equal(step.name,map[i][2])
 ok.deepEqual(evidence.run.migration.checked[i],[step.name,map[i][7]])
 ok.equal(step.history,map[i][20])
}
const cases=new Map(evidence.matrix.map(r=>[r.run+r.client,r]))
ok.equal(cases.size,8)
for(const k of ['a','b','c','candidate'])for(const n of ['39','45']){
 const m=cases.get(n+k)
 ok(m.login&&m.upgrades>=2)
 ok.equal(m.cases.length,n==='39'?3:6)
 ok(m.cases.every(r=>r.flow==='OK'&&r.gm&&r.other==='OK'))
 if(n==='45')ok(m.cases.slice(3).every(r=>r.inventoryWrite==='PT409'&&r.legacy==='PT409'))
}
ok(cases.get('39a').cases[1].reduced)
ok(!cases.get('45a').cases[1].reduced)
ok.equal(cases.get('45c').cases.filter(r=>!r.loaded).length,3)
const {log,run}=evidence
for(const k of ['a','b','c']){
 ok.equal(log['kept-'+k].sha,log['seed-'+k].sha)
 ok.equal(log['loop-'+k].trials.valid.stage,'none')
 ok.equal(log['reopened-'+k].v,'91.3.11')
}
for(const [k,v] of Object.entries(provenance.hashes)){
 ok(v.artifacts.exe.valid&&!v.artifacts.exe.changedValid)
 ok(v.artifacts.bin.local&&!v.artifacts.bin.flags.some(Boolean))
 ok(evidence.events.some(e=>e.hash?.toLowerCase()===v.nsis),k)
}
ok.equal(log.interruption.installed.toLowerCase(),provenance.hashes.candidate.nsis)
ok.equal(log.interruption.hash.toLowerCase(),provenance.hashes.next.artifacts.exe.sha256)
ok(log.interruption.blocked)
ok.equal(log.recovery.sha,log['second-before'].sha)
ok.deepEqual(log['levels-write'].hashes,log['levels-recovery'].hashes)
ok.equal(log['negative-c'].trials.valid.stage,'verified')
for(const k of ['wrong','changed','invalid','partial','missing'])ok(log['negative-c'].trials[k].error)
ok(run.suite.length===7&&run.suite.every(v=>v.exit===0))
ok(run.clean.state.every(v=>v.stop))
ok.equal(evidence.cleanup.installation.exe,provenance.build.installation)
ok(evidence.cleanup.removedKeys&&evidence.cleanup.programAbsent)
console.log('45 posições, oito combinações, três origens, assinaturas, recuperação e limpeza conferidas')
