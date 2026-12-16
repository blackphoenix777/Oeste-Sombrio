// Lê somente saídas explicitamente previstas. Nunca copiar o diretório de trabalho.
const fs=require('fs'),ok=require('assert/strict'),cp=require('child_process')
const {tag,root,file,hash}=require('./env.cjs')
ok.equal(tag,'plat02db1-74d9a1')
const git=(...a)=>cp.execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const get=k=>JSON.parse(fs.readFileSync(k+'.json'))
const base='277c456edc34656770fdbf860daa364492ac32a9',d='database/plat02-stash/'
const refs={base,main:git('rev-parse','main'),oficiais:git('rev-parse','HEAD:supabase/migrations'),candidatas:git('rev-parse','HEAD:'+d+'migracoes-candidatas'),dist:git('rev-parse','HEAD:dist'),publica:git('rev-parse','v1.4.10^{commit}'),sql:git('log','-1','--format=%H','--',d+'experimentais-dep03b1'),testes:git('log','-1','--format=%H','--','tests/plat02/dep03b1')}
const sql=Object.fromEntries(['01-fundacao.sql','02-fronteira.sql'].map(n=>[n,hash(file(d+'experimentais-dep03b1/'+n))]))
const manifestos=[12,13,14,15,16].map(n=>{const data=file(d+n+'-manifesto-sha256.tsv');return {n,linhas:data.trim().split('\n').length-1,sha:hash(data)}})
const keys='infra migration inventory17 refresh39 journal effects17 routes17 suite clean final17 sessions matched'.split(' ')
const tests='corte fixtures witness probe race audit17 incidents security12 objects12 privacy12 com2112 boundary12 rev absent ret'.split(' ')
const output={escopo:'PLAT-02 DEP-03B.1 / clone isolado / B01–B03',refs,manifestos,sql,cli:'3.4.0'}
for(const k of keys)output[k]=get(k)
ok(output.matched.same)
output.runs=Object.fromEntries(tests.map(k=>[k,get(k+'-evidence')]))
for(const k of ['server09','attack09'])output.runs[k]=get(k+'-results')
if(fs.existsSync('incidents-initial.json'))output.runs.incidentsInitial=get('incidents-initial')
output.steps=Array.from({length:45},(_,j)=>{
 const i=j+1,{name,start,ms,exit,before,after,unit,services}=get((i<40?'base':'step')+i)
 return {i,name,start,ms,exit,before:before.history,after:after.history,catalogo:after.catalog,adesao:after.adh,unit,services}
})
const map=file(d+'14-mapa-migracoes.tsv').trim().split('\n').slice(1)
for(const [j,row] of map.entries()){
 const col=row.split('\t'),r=output.steps[j]
 ok.deepEqual(output.migration.checked[j],[col[2],col[7]])
 ok.deepEqual([r.name,r.exit,r.unit.sha,r.before,r.after],[col[2],0,col[13],col[19],col[20]],'mapa '+r.i)
}
const data=JSON.stringify(output,null,2)+'\n'
ok(!/Bearer |eyJ[a-zA-Z0-9_-]{16}|postgres:\/\/|@example[.]org|password|access_token|refresh_token|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(data),'rever campos')
fs.writeFileSync('out17.json',data)
console.log(refs,manifestos,sql,output.steps.filter((r,j)=>r.catalogo!==map[j].split('\t')[18]).map(r=>r.i),output.steps.reduce((n,r)=>n+r.ms,0))
