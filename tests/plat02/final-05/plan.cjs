'use strict'
// Execução a partir da raiz. Somente leitura, ou criação local com --prepare.
const fs=require('node:fs'),cp=require('node:child_process'),ok=require('node:assert/strict')
const {plan,map,hash}=require(process.cwd()+'/tests/plat02/final-04e/base.cjs')
const base='258a9bc3d094dcd298802f009177614046bd6407',dir='database/plat02-stash/',out=dir+'final-05/'
const git=(...args)=>cp.execFileSync('git',args)
const get=f=>{const a=git('show',base+':'+f);ok.equal(hash(a),hash(fs.readFileSync(f)));return a}
const saved=(n,h)=>{const b=get('tests/plat02/final-04e/'+n+'.json');ok.equal(hash(b),h);return JSON.parse(b)}
const e=saved('evidence','e243c37527ac449f4dd78d2b3e3efd3562682a6d418dd2ccbeaf9510f41d347b')
saved('reconferencia','b7bc17cef0b5488e56e77d92ef0c555b21c215cb19f081e6dc12322a8d2b38c9')
ok.equal(hash(get(dir+'14-mapa-migracoes.tsv')),hash(map))
const rows=map.trimEnd().split('\n').slice(1).map(l=>l.split('\t'))
const compound=get(dir+'final-04e/revisao-guarda.sql')
ok.equal(hash(compound),'1b04f981ac15753e0c1b84c363ad012b77e2e0393f47143de521960497001019')
const parts=[...plan.slice(39).map(s=>Buffer.from(s)),compound]
const checks=['Controle sem adesão e guardas de custódia','Inventário pessoal e RPCs','Projeção e integração','Continuidade funcional','Correções e autorizações','Segundo dado e selo mesmo sem Depósito','Revisão, criação e comparação de NPCs']
const units=parts.map((buf,i)=>{
 const rec=i===6?e.final:e.sequence[i],name=rec.record.file,position=i+40
 ok(name.match(/^\d{14}_\w+\.sql$/)&&!name.toLowerCase().includes('r1'))
 ok(!/^\s*(begin|commit|rollback);/im.test(buf.toString())&&!buf.includes(13))
 ok.equal(hash(buf),i===6?e.compound.sha:rows[position-1][7])
 if(i<6)ok.equal(name,rows[position-1][2])
 ok.equal(rec.n,position)
 return {position,unit:['A','A2','B','B2','C','RET-01','46'][i],name,version:name.slice(0,14),bytes:buf.length,sha256:hash(buf),commandHashLab:rec.record.h,check:checks[i]}
})
ok(units.every((u,i)=>u.version>(i?units[i-1].version:'20261214112618')))
const manifest={base,proof:'2e84db97c891872c13fa10740c5980001aaeec4f',cli:'3.4.0',target:'jxxhdqoyblykqiiyptsp',history39:'cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b',units,sha256:hash(JSON.stringify(units))}
const output=JSON.stringify(manifest,null,2)+'\n'
if(process.argv[2]==='--prepare'){
 fs.mkdirSync(out+'units')
 for(const [i,u] of units.entries())fs.writeFileSync(out+'units/'+u.name,parts[i],{flag:'wx'})
 fs.writeFileSync(out+'manifest.json',output,{flag:'wx'})
}
ok.deepEqual(fs.readdirSync(out+'units').sort(),units.map(u=>u.name))
ok.equal(fs.readFileSync(out+'manifest.json','utf8'),output)
for(const [i,u] of units.entries())ok(fs.readFileSync(out+'units/'+u.name).equals(parts[i]))
console.log('7/7',manifest.sha256)
