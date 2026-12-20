'use strict'
// Conferência offline dos registros originais da retomada de 20/12. Não sobe o laboratório.
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const {hash}=require('./build.cjs')
const file=f=>fs.readFileSync(path.join(__dirname,f))
function read(dir){
 const data=file('retomada/'+dir+'/evidencia.json').toString()
 ok(!/eyJ[\w-]{20,}\.|PRIVATE KEY|@example|Bearer |[A-Z]:\\\\Users|password/i.test(data))
 return JSON.parse(data)
}
const smoke=read('01-controle'),j=read('02-integrada')
const same=ok.deepEqual
const stamp=s=>new Date(s[0]).getTime()
const origin=require('../final-03b/ensaio-8.json')
same(smoke.build,j.build)
ok(smoke.done&&smoke.markerReturned&&smoke.portFree&&smoke.ticks>0&&smoke.samples.length>1)
same(smoke.dialogs.map(d=>d.result),[false,true])
same(j.sources,origin.sources)
same(j.before,j.after)
same(j.images,origin.images)
same(j.restart,origin.restart)
ok(j.clean&&j.complete&&!j.monitor&&!j.failure&&!j.residue&&!j.connectionIssue&&j.map===45)
ok(j.facts.private&&j.facts.rls&&j.triggers.length===5&&j.triggers.every(x=>x.tgenabled==='O'))
ok(j.peak===2&&j.cleanup.length===2&&j.cleanup.every(x=>!x[1]&&x[2]===0))
ok(j.samples.length>12&&j.samples.slice(0,12).every(s=>s[1]>=1536&&s[2]<85))
ok(j.samples.slice(0,12).filter(s=>s[4]!==null&&s[4]<=5000).length===3)
for(const record of [j,smoke]){
 record.samples.forEach((s,i,arr)=>{
  ok(s[1]>=768&&s[2]<=95&&s[6]>0)
  if(i)ok(s[5]>=arr[i-1][5]+arr[i-1][6])
 })
}
const link=k=>j.bridge.find(x=>x.role===k)
const idle=link('idle'),gap=idle.idle[1]-j.idle.start[1]
ok(idle.pid===j.idle.ended.pid&&gap>=24900&&gap<=30000&&j.idle.ended.ended)
const sessions=['executor','audit'].map(k=>[k,link(k).pid,link(k).port])
ok(sessions[0][1]!==sessions[1][1])
for(const p of j.pulse){
 same(p.sessions,p.label==='idle'||p.label==='post-idle'?sessions.slice(0,1):sessions)
 ok(p.ms>=0&&p.ms<25000)
}
const starts=[]
function checkBoot(b){
 ok(b.exit===0&&b.rustIsolated&&b.tauri==='2.12.5'&&b.runtime.v&&b.origin===j.build.site&&b.appId===j.build.identifier)
 ok(stamp(b.start)<=stamp(b.created)&&stamp(b.created)<=stamp(b.ready)&&stamp(b.ready)<stamp(b.stopped))
 if(starts.length)ok(stamp(starts.at(-1).stopped)<stamp(b.start))
 starts.push(b)
}
smoke.boots.forEach(checkBoot)
const evidence=['T4','T5','T6','T23','T1','T7']
same(j.tests,evidence.map(name=>({name,pass:true})))
same(j.attempts.map(x=>x.name),evidence)
const checked=new Set()
for(const [i,a] of j.attempts.entries()){
 same(read('02-integrada/passo-'+(i+1)),{run:j.run,part:i+1,rec:a})
 ok(a.pass&&!a.failure&&a.portFree&&!a.browserErrors.length&&!a.transportErrors.length)
 ok(a.clicks.length&&a.clicks.every(c=>c.trusted)&&a.dialogs.every(x=>x.via==='uia'))
 for(const [f,h] of Object.entries({...a.executor,'suite.cjs':a.source})){
  ok(/^[\w.-]+$/.test(f))
  ok(hash(file(f))===h||hash(file(f).toString().replaceAll('\r\n','\n'))===h)
 }
 for(const [f,h] of Object.entries(a.served)){
  if(['/js/updater.js','/js/supabaseConfig.js','/js/qa-native.js'].includes(f))continue
  ok(f.startsWith('/')&&!f.includes('..')&&!f.includes('\\'))
  ok.equal(hash(fs.readFileSync('dist'+f)),h)
  checked.add(f)
 }
 ok.equal(a.served['/js/qa-native.js'],a.executor['probe.mjs'])
 for(const [n,b] of a.boots.entries()){
  checkBoot(b)
  const time=prefix=>j.pulse.find(p=>p.label===prefix+'-'+a.name+'-'+n).start[1]
  ok(time('antes')<=b.start[1]&&b.start[1]<=time('abrindo')&&time('abrindo')<b.ready[1]&&time('depois')>b.ready[1])
  for(const [k] of sessions)ok(!link(k).idle&&link(k).end[1]>b.stopped[1])
  same(b.postcheck.slice(0,2),[200,1])
 }
 for(const x of a.sql){
  same(x.projection,[x.vector[0],x.vector[2]])
  ok(x.ledger.length===1&&x.ledger[0][1]===1&&x.vector[x.ledger[0][0]]===1)
 }
}
const [d,f,b,m,t,u]=j.attempts
const moves=a=>a.httpNative.filter(x=>x.name==='plat02_movimentar')
const effect=(a,x)=>same(a.sql.at(-1).receipts.filter(r=>r[0]===x.op),[[x.op,x.dir,'med','1','confirmado',x.op,true]])
ok(!moves(t).length&&t.inputs.filter(x=>x[1]==='btn-stash-fichas').length===3)
same(t.selection,[0,18]);same(t.boots[0].small,[800,601,1])
for(const key of ['Escape','Enter','btn-stash'])ok(t.inputs.some(x=>x[1]===key))
same(t.sql[0].ops,t.sql.at(-1).ops)
same(m.dialogs.map(x=>x.answer),[false,true,false,true,true,true])
same(m.denied,[403,'42501'])
same(moves(m).map(x=>x.step),['deposito','retirada','retomada'])
for(const x of moves(m))effect(m,x)
const {step,...cancelled}=m.sql[6]
same({...cancelled,step:m.sql[5].step},m.sql[5]);same(m.sql[3],m.sql[4]);same(m.sql[8],m.sql[10])
ok(!m.sql[8].liberado&&m.sql.at(-1).liberado&&m.sql.at(-1).vector[1]===1)
const list=moves(d),[first,repeat]=list.slice(2)
ok(list.length===4&&d.reused&&d.dialogs.length===3&&d.webview.length===3)
ok(d.httpNative.some(x=>x.down.id===first.down.id&&x.delivered<first.received))
ok(first.end<=d.beforeCut&&first.destroyed>=d.beforeCut&&!first.delivered)
ok(repeat.received>first.destroyed&&first.op===repeat.op&&repeat.delivered&&!repeat.destroyed)
ok(first.up.id===repeat.up.id&&first.up.n<repeat.up.n&&d.message.includes('Confirmado'))
for(const x of list){ok(x.reply===x.op&&x.status===200&&x.situation==='confirmado');effect(d,x)}
same(d.replay,[200,first.op,'confirmado'])
const {step:last,...end}=d.sql.at(-1)
same({...end,step:'corte'},d.sql[5])
same(end.vector,[0,1,0])
same(end.ops,[...d.sql[4].ops,first.op].sort())
ok(end.receipts.length===3&&Number(end.revisao_estoque)===Number(d.sql[4].revisao_estoque)+1)
ok(!d.httpNative.some(x=>x.name==='plat02_recibo'&&x.op===first.op))
ok(d.clicks.filter(c=>c.v==='Depositar'&&c.step==='corte').length===1)
ok(f.boots.length===2&&f.boots[0].pid!==f.boots[1].pid)
same(f.dialogs.map(x=>x.answer),[false,true])
ok(f.archive.length===1&&f.archive[0][0]===f.recreation[0]&&f.archive[0][3]==='Anotacao anterior')
ok(f.recreation[1]!==f.recreation[2]&&f.reopened==='Segunda'&&f.edit[0]===f.recreation[2]&&f.edit[1]!==f.edit[0]&&f.edit[2]==='Legitima')
same(f.httpNative.filter(x=>x.name==='fichas'&&x.method!=='GET').map(x=>[x.step,x.rows]),[['reinicio',1]])
ok(b.boots.length===1&&b.back&&!b.second.leak&&!b.second.items.length&&!b.second.operations)
same(b.syntheticAuth.filter(x=>x[1]==='POST').map(x=>[x[0],x[2]]),[['p','token'],['p','logout'],['b','token'],['b','logout'],['p','token']])
same(b.foreign,[403,'42501',200,'desconhecido'])
ok(moves(b).length===1&&b.sql[0].receipts.length===0&&b.sql.at(-1).receipts.length===1)
same(b.sql.at(-1).ops,[...b.sql[0].ops,moves(b)[0].op].sort())
same(b.sql.at(-1).vector,[0,1,0])
same(b.sql[2].vector,[1,0,0])
effect(b,moves(b)[0])
same(u.prior,u.after);same(u.optional,[[403,'42501']])
ok(u.prior.profiles===1&&u.prior.rls&&!u.prior.policies&&u.model[1]==='Criado')
same(u.httpNative.filter(x=>x.name==='fichas'&&x.method==='POST').map(x=>[x.status,x.rows,x.id]),[[201,1,u.model[0]]])
console.log('T1–T7 conferidos. Escrita auxiliar recusada 403/42501.',{checked:checked.size,gap,sessions,boots:starts.length})
