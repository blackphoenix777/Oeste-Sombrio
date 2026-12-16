const fs=require('fs'),assert=require('node:assert/strict'),path=require('path'),cp=require('child_process'),H=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const B='F:/dep03db-f0c736/',L='F:/oeste-dep03-f0c736/',p=process.env.PLAT02_ROOT
assert.equal(path.basename(process.cwd()),'dep03db-f0c736')
const json=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\ufeff/,''))
const select=(dir,re)=>Object.fromEntries(fs.readdirSync(dir).filter(n=>re.test(n)&&n.endsWith('.json')).map(f=>[f.slice(0,-5),json(dir+f)]))
const log=select(L+'logs/',/^(?!.*-build\.|.*-msi\.)/),msi=select(L+'logs/',/-msi\./)
const run=select(B,/^(suite\.|retry[14]\.|first-|migration\.|clean\.|.*-evidence\.|rights\.|step4\d\.|sessions\.|priorCounts\.)/)
const read=f=>fs.readFileSync(f,'utf8').replace(/\r/g,'')
const matrix=Object.values(select(B,/^matrix-(39|45)/))
const events=read(L+'logs/install.jsonl').trim().split('\n').map(l=>JSON.parse(l))
const steps=Array.from({length:45},(_,i)=>json(B+(i<39?'base':'step')+(i+1)+'.json')).map(({i,name,start,ms,exit,after,services})=>({i,name,start,ms,exit,history:after.history,services}))
const base='ec11e15e00d4ece4f172ffb0f7365145a20d1a38'
const provenance={base,build:json(L+'infra.json'),backend:json(B+'infra.json'),hashes:json(L+'integrity.json'),msi,comparison:json(L+'comparison.json'),builds:select(L+'logs/',/-build\./)}
for(const meta of Object.values(provenance.builds))meta.files=meta.files.filter(f=>!f.name.endsWith('.json'))
const proofs={decision:'NO-GO',controls:process.argv.slice(2),matrix,events,log,run,steps}
for(const [src,f] of [[proofs,'15-evidencias.json'],[provenance,'15-proveniencia.json']]){
 const raw=JSON.stringify(src,null,2)+'\n'
 assert(!/eyJ[\w-]{18,}\.|-----BEGIN |postgres(?:ql)?:\/\/|private_key|access_token|refresh_token|@example\.org|[A-Z]:\\\\Users\\\\/i.test(raw),'revisar')
 fs.writeFileSync(path.join(process.env.OUT,f),raw)
 console.log(f,raw.length,H(raw))
}
