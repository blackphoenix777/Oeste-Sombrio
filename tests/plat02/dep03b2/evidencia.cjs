const fs=require('fs'),ok=require('assert/strict'),E=require('./env.cjs')
ok.equal(E.tag,'plat02db1-74d9a1')
const get=k=>JSON.parse(fs.readFileSync(k+'.json'))
const evidence={}
for(const k of ['fundacao','refresh18','installed18','checks18','extra18','post18','delta18','clean','matched','sessions'])evidence[k]=get(k)
const {post18:p,checks18:t,extra18:x,delta18:d,fundacao:f}=evidence
ok.equal(f.results.length,10)
ok.equal(t.at(-1)[0],'corte confirmado')
ok.equal(x.at(-1)[0],'resolução COM18 sem reexecução')
ok(p.final.fase==='fechado'&&[p.final.objects,p.final.tickets,p.final.passage].every(n=>n==='0'))
ok(p.report.length===80&&p.api.length===57&&p.leaks.length===0&&p.tables.length===0)
ok.equal(d.sha,E.hash(fs.readFileSync('inventory18.tsv')))
const v=get('out17')
evidence.versao=[v.final17.version,v.final17.node,v.final17.pg,v.cli]
evidence.arquivos=v.final17.files
evidence.linha=v.steps.map(s=>[s.i,s.name,s.start,s.ms,s.exit,s.after,s.unit.sha,s.services])
evidence.hashesPerfil={base:E.hash(fs.readFileSync('out17.json')),anterior:v.inventory17.sha}
if(process.argv[2]!=='componentes'){
 const entry=get('entrada18')
 for(const k of ['pubs','report','tables','edges','leaks','api'])ok.deepEqual(entry[k],p[k])
 for(const [n,h] of Object.entries(evidence.installed18.hashes))ok.equal(h,E.hash(E.file('database/plat02-stash/experimentais-dep03b2/'+n)))
}else evidence.installed18={nota:'Montagem incremental com diagnóstico. Ver hashes da execução integral.'}
const s=JSON.stringify(evidence,null,2)+'\n'
ok(!/Bearer |eyJ[a-zA-Z0-9_-]{16}|postgres:\/\/|@example[.]org|password|access_token|refresh_token|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(s),'rever campos')
fs.writeFileSync('resumo18.json',s)
console.log(s.length,E.hash(s),t.length,x.length)
