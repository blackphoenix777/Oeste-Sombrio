'use strict'
// Verificação pós-ensaio, sem contato com o Engine ou com o banco.
const fs=require('node:fs'),ok=require('node:assert/strict'),path=require('node:path')
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,name)))
const j=read(process.argv[2])
ok(j.complete&&j.clean&&j.map===45&&j.peak===2&&!j.monitor&&!j.failure&&!j.residue)
ok.deepEqual(j.before,j.after)
ok.deepEqual(j.cleanup,[['running',false,0],['running',false,0]])
ok(j.relayClosed&&j.traffic.closed&&j.traffic.removed&&!j.traffic.blocked&&!j.traffic.errors.length&&!j.relayFaults.length)
ok(j.samples.length>12&&j.samples.slice(0,12).every(([,mb,p])=>mb>=1536&&p<85))
ok.equal(j.samples.slice(0,12).filter(x=>x[4]!=null&&x[4]<=5000).length,3)
for(const [name,row] of Object.entries(j.sources)){
 if(!row.raw)continue
 const file=name.includes('.')?'dist/'+name:'dist/js/'+name+'.js'
 ok.equal(hash(fs.readFileSync(file)),row.raw,file)
}
const previous=read('../final-03a-2/ensaio-2.json')
for(const key of ['sheetRevision','homeScreen','mesaScreen','guard','revision'])ok.deepEqual(j.sources[key],previous.sources[key])
for(const key of ['avulsa','tradicional'])for(const kind of ['rebase','intervalo']){
 const name='final-'+key+'-'+kind
 const e=previous.identity.find(x=>x.name===name)
 ok(e.before&&e.before===e.after)
 for(const suffix of ['','-edicao-B'])ok(previous.tests.find(x=>x.name===name+suffix)?.pass)
}
ok.deepEqual(j.tests.map(x=>x.name).sort(),['A','B','C','D','E','F','G','layout'])
ok(j.tests.every(x=>x.pass))
for(const [i,width] of [1280,1390,1920].entries()){
 const a=read('antes.json').rows[i],b=read('depois.json').rows[i]
 ok(a.width===width&&a.intercept.target==='btn-mesa-tab-fichas')
 ok(b.keyboard&&b.expanded.target==='btn-stash-fichas'&&b.original.target==='btn-stash')
 ok.deepEqual(b,j.layout[i])
}
const rows=step=>j.sql.filter(x=>x.step===step)
const take=step=>rows(step)[0]
for(const item of j.sql){
 ok.deepEqual(item.projection,[item.vector[0],item.vector[2]])
 ok.equal(item.vector.reduce((a,b)=>a+b),1)
 ok.equal(item.ledger.length,1)
}
ok.deepEqual(j.playerAccess,[403,'42501'])
ok.deepEqual(['B-cancelado','B-deposito','B-retirada'].map(k=>take(k).vector),[[1,0,0],[0,1,0],[0,0,1]])
const move=j.browser.filter(x=>x.name==='plat02_movimentar')
ok.equal(new Set(move.map(x=>x.op)).size,move.length)
for(const e of move)ok.equal(j.sql.some(x=>x.ops.includes(e.op)),e.status===200)
const c=move.filter(x=>x.action==='retirar'&&x.at>=j.browser[j.steps.find(x=>x.label==='C-disputa').offset].at&&x.at<j.browser[j.steps.find(x=>x.label==='D-corte').offset].at)
ok.equal(c.length,2)
ok.equal(c.filter(x=>x.status===200).length,1)
ok(Math.max(...c.map(x=>x.sent))<Math.min(...c.map(x=>x.end)))
const d=move.filter(x=>x.cut)
ok.equal(d.length,1)
ok.equal(j.cutConfirmed,d[0].op)
ok.deepEqual(j.traffic.posted.slice().sort(),move.map(x=>x.op).sort())
ok.deepEqual(j.traffic.failed.map(x=>x.slice(0,3)),[['p','POST','plat02_movimentar'],['p','POST','fichas']])
ok.equal(j.traffic.profiles.length,2)
ok.notEqual(...j.traffic.profiles)
ok(j.draft.keptSelection)
const models=j.browser.filter(x=>x.name==='fichas'&&x.method==='POST')
ok.equal(models.length,2)
ok(models.every(x=>x.rows===1&&x.status===201)&&models[0].id!==models[1].id&&models[1].cut)
ok(j.profile.attempts===3&&!j.profile.writeSucceeded&&j.profile.prior.rls&&j.profile.prior.policies===0)
ok.deepEqual(j.profile.prior,j.profile.after)
ok.equal(j.browser.filter(x=>x.name==='usuarios'&&x.status===403&&x.code==='42501').length,3)
ok(j.models[1].absent&&j.models[1].posts===1&&j.models[1].removed)
ok(j.browser.every(x=>!x.repeatedAfterCut))
ok.equal(j.browser.filter(x=>x.name==='plat02_recibo'&&x.replyOp===d[0].op).length,1)
ok.deepEqual(take('D-corte').vector,[1,0,0])
ok.deepEqual(rows('D-corte').at(-1).ops,take('D-recibo').ops)
ok(j.deniedCombat.length===2&&j.deniedCombat.every(x=>x[4])&&take('E-combate').combat)
ok(j.draft.intact&&j.draft.archive&&j.draft.edited&&j.draft.original!==j.draft.replacement)
ok(j.saves.equal&&j.saves.count===2&&new Set(j.saves.stamps).size===3)
console.log('OK',j.run,j.tests.length,'controles',j.browser.length,'requisições da interface')
