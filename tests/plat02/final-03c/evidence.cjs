'use strict'
// Somente leitura do ensaio recém-encerrado. Não arquivar o relatório bruto.
const {paths,hash}=require('./build.cjs'),fs=require('fs'),path=require('path'),ok=require('assert/strict')
const id=process.argv[2],p=paths(id)
ok.equal(fs.readFileSync(path.join(p.root,'owner'),'utf8'),id)
const runs=fs.readdirSync(p.root).filter(f=>/^run-\d+\.json$/.test(f)).sort().map(f=>JSON.parse(fs.readFileSync(path.join(p.root,f))))
const x=runs.at(-1)
ok(x.finished&&x.info.id===id&&x.info.sha256===hash(fs.readFileSync(p.exe)))
ok(x.boots.length===3&&x.boots.every(b=>b.exit===0&&b.rustIsolated))
const product={}
for(const f of ['dist/js/updater.js','dist/js/updateSafety.js','dist/js/storage.js','dist/js/stash.js','dist/js/updateDialog.js','src-tauri/src/lib.rs','src-tauri/tauri.conf.json']){
 const value=hash(fs.readFileSync(f))
 if(f.startsWith('dist/'))ok.equal(x.served[f.slice(4)],value)
 else ok.equal(hash(fs.readFileSync(path.join(p.root,'prod-check',f.slice(10)))),value)
 product[f]=value
}
ok.equal(x.info.lock,hash(fs.readFileSync('src-tauri/Cargo.lock')))
const evidence={
 entry:x.info.entry,product,lock:x.info.lock,qaBinary:x.info.sha256,inert:x.payload,
 iterations:runs.map(r=>({ports:r.ports,complete:!!r.finished,last:r.cases.at(-1)?.mode,
  exits:r.boots.map(b=>b.exit),samples:r.memory.length,minMiB:r.memory.length?Math.min(...r.memory.map(m=>m[1])):null,
  maxCommit:r.memory.length?Math.max(...r.memory.map(m=>m[2])):null})),
 boots:x.boots.map(b=>({start:b.start[0],exit:b.exit,stop:b.stopped[0],runtime:b.runtime.v,tauri:b.tauri,version:b.version})),
 adapter:hash(fs.readFileSync(path.join(p.src,'src/lib.rs'))),inputs:x.inputs.length,
 cases:x.cases,syntheticReceipts:x.account,secondExit:x.secondExit,syntheticReopen:x.reopened
}
const out=JSON.stringify(evidence,null,2)
ok(!/Bearer |password|PRIVATE KEY|@example|[a-z]:\\\\Users|https?:/i.test(out))
process.stdout.write(out+'\n')
