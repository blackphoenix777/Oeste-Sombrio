const fs=require('fs'),path=require('path'),ok=require('assert/strict'),hash=v=>require('crypto').createHash('sha256').update(v).digest('hex')
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n'),get=f=>JSON.parse(read(f+'.json'))
ok.equal(path.basename(process.cwd()),'plat02dep-7a6dfc12')
const dst=process.argv[2],map=get('map'),refs=get('refs'),indices=map.slice(39).map(m=>m.pos)
const by=k=>indices.map(i=>get(k+i))
const before=get('prior'),inventory=Object.fromEntries(Object.entries(before).map(([k,v])=>[k,{n:v.length,sha:hash(JSON.stringify(v))}]))
const clean=map.map(m=>get((m.pos<=39?'base':'clean')+m.pos))
const plans={}
for(const f of ['list0','dry0',...fs.readdirSync('.').filter(n=>/^plan.*json$/.test(n)).map(n=>n.slice(0,-5))]){
 const r=get(f)
 plans[f]=[r].flat().map(a=>({start:a.start,cmd:a.cmd,ms:a.ms,exit:a.exit,sha:hash(a.out+'\n'+a.err),pending:a.cmd.includes('push')?((a.err+a.out).match(/\d{14}_[\w-]+\.sql/g)||[]):undefined,matches:a.cmd.includes('list')?a.out.split('\n').filter(l=>/\d{14}.+\d{14}/.test(l)).length:undefined}))
}
const tests=get('suite'),observations={}
for(const name of fs.readdirSync('.').filter(n=>/(-evidence|-results|^paired|^api|^race|^smoke|^pairs|^readback)\.json$/.test(n))){
 const o=get(name.slice(0,-5))
 observations[name]=['api.json','race.json','smoke.json'].includes(name)?o.map(([reg,id,k,z])=>[reg,id,k,z?.code||((typeof z==='number'||typeof z==='boolean')?z:null)]):o
}
const compare=get('compare')
const cycles=['probe','fault'].map(c=>map.slice(0,39).map((m,j)=>{
 const a=get(c+'/base'+m.pos),b=clean[j];ok.deepEqual(a.after,b.after);ok.deepEqual(a.unit,b.unit)
 return {i:a.i,start:a.start,ms:a.ms,exit:a.exit,services:a.services,after:a.after.catalog,history:a.after.history}
}))
const evidence={etapa:'PLAT-02 DEP-02',laboratorio:'plat02dep-7a6dfc12',fuso:'America/Sao_Paulo (UTC-03)',base:refs.base,refs:refs.refs,manifestos:{...refs.docs,hist:refs.checks},bootstrap:refs.bootstrap,infra:get('infra'),cli:{source:'npm _npx/aa8e5c70f9d8d161 @supabase/cli-windows-x64 3.4.0',help:read('help.txt'),target:'127.0.0.1:56381/postgres',proxy:56386,creation:by('name')},inventory,plans,map,clean,cycles,original:get('orig40'),guard:by('guard'),register:by('reg'),fault:by('fault'),prefixes:{fault:by('breakfault'),clean:by('breakclean')},lock:get('lock'),lostBefore:get('lostBefore'),indexes:by('index'),security:get('security'),tests,observations,plat03:read('safety.log'),compare,projection:get('projection'),contracts:[36,37,38,39,40].map(i=>get('cat'+i)),shutdown:['probe/clean','fault/clean','clean'].map(get),inventoryCheck:read('matched.txt').trim()}
let text=JSON.stringify(evidence,null,2)
for(const f of ['.lab-local','.secret-probe','.secret-fault'])for(const v of Object.values(JSON.parse(read(f))))ok(!text.includes(v))
ok(!/eyJ[A-Za-z0-9_-]+\.|@example\.org|Qa4!|postgres(?:ql)?:\/\/postgres:/.test(text))
const uuids=[...new Set(text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)||[])]
for(const [i,u] of uuids.entries())text=text.replaceAll(u,'id-'+i)
console.log('ids',uuids.length,'entries',tests.length,clean.length,plans.dry0[0].pending.length)
const lines=['posicao\torigem\toperacional\ttimestamp\tbytes_original\tsha256_original\tbytes_operacional\tsha256_operacional\ttransformacao\tbegin_offset\tcommit_offset_restaurado\tcomandos\tsha256_pg_jsonb\tsha256_json_compacto\tinicio_utc\tms\tsaida\tcatalogo_antes\tcatalogo_depois\thistorico_antes\thistorico_depois']
for(const [j,r] of map.entries()){
 const a=clean[j],u=compare.units[j]
 ok(a.unit.n===u.n&&a.unit.version===u.version&&a.unit.name===u.name&&a.exit===0&&a.after.n===j+1)
 ok.equal(hash(fs.readFileSync('plan/supabase/migrations/'+r.name)),r.op||r.sha)
 lines.push([r.pos,r.file,r.name,u.version,r.bytes,r.sha,r.size||r.bytes,r.op||r.sha,r.op?'retirar begin; e commit;':path.basename(r.file)===r.name?'nenhuma':'nome COM-22A',r.inverse?.beginByte,r.inverse?.commitByteAfterBegin,u.n,u.sha,a.unit.sha,a.start,a.ms,a.exit,a.before.catalog,a.after.catalog,a.before.history,a.after.history].join('\t'))
}
fs.writeFileSync(path.join(dst,'14-evidencias.json'),text+'\n')
fs.writeFileSync(path.join(dst,'14-mapa-migracoes.tsv'),lines.join('\n')+'\n')
