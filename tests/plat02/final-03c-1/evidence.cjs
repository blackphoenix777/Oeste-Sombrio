'use strict'
// Extrato de QA. A execução histórica completa a reprodução adversa, não aprova o canal.
const ok=require('assert/strict'),fs=require('fs'),path=require('path'),cp=require('child_process')
const {paths,hash}=require('./build.cjs')
const id=process.argv[2],p=paths(id)
const read=f=>fs.readFileSync(path.join(p.root,f))
ok.equal(read('owner').toString(),id)
const runs=fs.readdirSync(p.root).filter(n=>/^run-\d+\.json$/.test(n)).sort().map(n=>JSON.parse(read(n)))
const old=runs.find(r=>r.finished&&!r.info.cdn)
const cli=runs.find(r=>r.cliComplete)
const x=runs.at(-1)
const record=(r,mode)=>{
 const a=r.cases.filter(e=>e.mode===mode)
 ok.equal(a.length,1)
 const {network,audit,progress,offer,detail}=a[0]
 return {network,audit,progress,offer,detail}
}
ok(x.finished&&x.info.id===id&&x.oldIPCBlocked&&x.info.sha256===hash(fs.readFileSync(p.exe)))
ok.deepEqual(x.forbiddenConnections,[])
ok.equal(x.transportErrors.length,0)
ok.equal(x.boots.length,3)
ok.equal(x.secondExit,0)
ok.equal(x.account.other.calls,0)
ok(x.account.restart.preserved&&x.account.offline.preserved&&x.account.desconhecido.preserved)
ok.equal(x.account.confirmado.archived,'confirmado')
ok.equal(x.account.confirmado.reason,'clean')
const entry='09894ec0f46c8fa2499981a2d393897ae71f6936'
const git=f=>cp.execFileSync('git',['cat-file','blob',entry+':'+f])
ok.equal(hash(git('tests/plat02/final-03c/evidence.json')),'2da161cdf836deb1729cdb4859515541e4badcc9ce23f280e81b7e19e23a37b3')
ok.equal(x.info.entry,entry)
const product={}
for(const f of 'dist/js/updater.js src-tauri/Cargo.toml src-tauri/Cargo.lock src-tauri/capabilities/default.json src-tauri/src/lib.rs src-tauri/src/update_channel.rs src-tauri/src/update_http.rs src-tauri/src/update_origin.rs'.split(' ')){
 const h=product[f]=hash(fs.readFileSync(f))
 if(f.startsWith('dist/')){
  ok.equal(h,x.served[f.slice(4)])
  ok.equal(old.served[f.slice(4)],hash(git(f)))
 }else{
  ok.equal(hash(read('prod/'+f.slice(10))),h)
  if(!/update_\w+\.rs|tauri.conf/.test(f))ok.equal(hash(read('src-tauri/'+f.slice(10))),h)
 }
}
ok.equal(x.info.lock,product['src-tauri/Cargo.lock'])
const positive=['called','verified','inert']
const base={}
for(const m of ['manifestRedirect','hop','assetRedirect','slow']){
 const q=base[m]=record(old,m)
 if(m!=='slow')ok(q.network.some(n=>n.startsWith('other')))
 ok.deepEqual(q.audit,['slow','assetRedirect'].includes(m)?positive:[])
}
const cases={}
for(const row of x.cases){
 const a=cases[row.mode]=record(x,row.mode)
 ok(!a.network.includes('forbidden'))
 if(row.mode==='layout')a.detail=row.detail
 ok.deepEqual(a.audit,['chain','unknown','slow'].includes(row.mode)?positive:row.mode==='refusal'?positive.slice(0,2):[])
}
for(const m of ['firstHop','manifestRedirect','foreign','loop'])ok.deepEqual(cases[m].network,['manifest'])
ok.deepEqual(cases.hop.network,['manifest','tag'])
ok.deepEqual(cases.excess.network,['manifest','tag','edgeManifest'])
ok.deepEqual(cases.assetRedirect.network,['manifest','asset'])
ok.deepEqual(cases.slow.network,['manifest','asset'])
ok.deepEqual(cases.chain.network,['manifest','tag','edgeManifest','asset','edgeAsset'])
ok.deepEqual(record(cli,'cli').audit,[])
ok(record(cli,'cli').detail.includes('versão anunciada'))
const rounds=runs.map(r=>{
 ok(r.boots.every(b=>b.exit===0&&b.rustIsolated))
 return {ports:r.ports,start:r.boots[0].start[0],end:r.boots.at(-1).stopped[0],qa: r.info.sha256,
  finished:!!(r.finished||r.cliComplete),exits:r.boots.map(b=>b.exit),samples:r.memory.length,
  minMiB:Math.min(...r.memory.map(m=>m[1])),maxCommit:Math.max(...r.memory.map(m=>m[2]))}
})
const evidence={entry,product,rounds,base,history:JSON.parse(read('history.json')),cli:record(cli,'cli'),
 inertHash:x.payload,webview:x.boots[0].runtime.v,tauri:x.boots[0].tauri,
 oldIPCBlocked:x.oldIPCBlocked,forbiddenConnections:x.forbiddenConnections.length,cases,
 synthetic:x.account,duplicateExit:x.secondExit,reopen:x.reopened}
const s=JSON.stringify(evidence,null,2)
ok(!/Bearer |PRIVATE KEY|password|[a-z]:\\\\Users|https?:/i.test(s))
process.stdout.write(s+'\n')
