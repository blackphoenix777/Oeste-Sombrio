'use strict'
// Valida o registro histórico da interrupção e o controle independente.
// Não emite aprovação dos controles de domínio.
const ok=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {hash}=require('./build.cjs')
const file=f=>fs.readFileSync(path.join(__dirname,f))
function data(f){
 const raw=file(f).toString()
 ok(!/eyJ[\w-]{20,}\.|PRIVATE KEY|@example|Bearer |[A-Z]:\\\\Users|password/i.test(raw))
 return JSON.parse(raw)
}
const first=data('ensaio.json'),main=data('ensaio-2.json'),control=data('controle.json')
const prior=require('../final-03b/ensaio-8.json')
for(const j of [first,main]){
 ok(j.clean&&j.failure&&j.samples.length>=12)
 ok.deepEqual(j.before,j.after)
 ok.deepEqual(j.restart,prior.restart)
 ok.deepEqual(j.images,prior.images)
 const samples=j.samples.slice(0,12)
 ok.equal(samples.filter(x=>x[4]!==null&&x[4]<=5000).length,3)
}
ok(first.peak===0&&first.failure.stage==='admission'&&first.samples.some(x=>x[1]<1536))
ok(main.samples.slice(0,12).every(x=>x[1]>=1536&&x[2]<85))
ok(main.peak===2&&main.map===45&&main.triggers.length===5&&main.triggers.every(x=>x.tgenabled==='O'))
ok(main.facts.private&&main.facts.rls&&main.cleanup.length===2&&main.cleanup.every(x=>!x[1]&&!x[2]))
ok.deepEqual(main.sources,prior.sources)
ok(main.connectionIssue.ended&&main.failure.stage==='T1'&&!main.complete&&!main.tests.length)
const a=main.attempts[0]
ok(!a.pass&&a.problem.state.login&&!a.syntheticAuth.length&&!a.httpNative.length&&!a.clicks.length)
ok(a.steps[0].gm[0][0]==='liberar'&&a.steps[0].gm[0][1]===200)
// A suíte evoluiu depois do registro da interrupção.
const historic=f=>require('child_process').execFileSync('git',['cat-file','blob',
 'e869511218302055ab3bcbce16214e113e6d3f5b:tests/plat02/final-03b-tauri/'+f])
ok.equal(hash(historic('suite.cjs')),a.source)
ok.deepEqual(main.build,control.build)
ok.equal(hash(fs.readFileSync('src-tauri/Cargo.lock')),main.build.lock)
for(const x of [a,control]){
 ok(x.portFree&&!x.transportErrors.length)
 for(const b of x.boots)ok(b.rustIsolated&&b.exit===0&&b.origin===main.build.site&&b.appId===main.build.identifier)
 const expected=['/js/updater.js','/js/supabaseConfig.js','/js/qa-native.js']
 const keys=Object.keys(x.served)
 ok(keys.length===111&&expected.every(p=>keys.includes(p)))
 for(const p of keys)if(!expected.includes(p)){
  ok(!p.includes('..')&&p.startsWith('/')&&!p.includes('\\'))
  ok.equal(hash(fs.readFileSync('dist'+p)),x.served[p])
 }
}
ok(control.done&&control.markerReturned&&!control.httpNative.length&&control.boots.length===2)
ok.notEqual(control.boots[0].pid,control.boots[1].pid)
ok.equal(hash(historic('probe.mjs')),control.served['/js/qa-native.js'])
ok.deepEqual(control.dialogs.map(d=>d.result),[false,true])
ok(control.dialogs.every(d=>d.via==='uia'))
console.log('Integridade do registro parcial confirmada. Nenhuma aprovação T1–T7.')
