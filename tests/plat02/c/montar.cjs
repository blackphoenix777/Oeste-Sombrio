// Somente em cópia descartável do laboratório, com env.cjs e db local já criado.
const fs=require('node:fs'),path=require('node:path')
const {file,verify,root}=require(path.resolve('env.cjs'))
if(!process.env.PLAT02_ROOT||process.cwd().startsWith(path.resolve(root)))throw Error('use pasta temporária')
verify('db')
const save=(name,src)=>fs.writeFileSync(name+'.cjs',src,{flag:'wx'})
function adapt(fileName,pairs){
 let s=file('tests/plat02/'+fileName+'.cjs')
 for(const [a,b] of pairs){
  if(s.split(a).length!==2)throw Error('Base incompatível '+fileName)
  s=s.replace(a,()=>b)
 }
 return s
}
const flow=adapt('a2/flow',[
 [
  "ok.deepEqual(await exec('p',p),b)",
  "ok.deepEqual(await exec('p',p),{...b,repetido:true})"
 ],
 [
  "ok.deepEqual(await cmd('consultar',{},'p',b.op),b)",
  "ok.deepEqual(await cmd('consultar',{},'p',b.op),{...b,repetido:true})"
 ],
 [
  "ok.deepEqual(await exec('gm',proof),once)",
  "ok.deepEqual(await exec('gm',proof),{...once,repetido:true})"
 ],
 [
  " if(committed){ok.deepEqual(seen,receipt.v);ok.deepEqual(await exec('p',attempt),seen)}",
  " if(committed){ok.deepEqual(seen,{...receipt.v,repetido:true});ok.deepEqual(await exec('p',attempt),seen)}"
 ],
 [
  " await y.query(\"set local statement_timeout='100ms'\")",
  " await y.query(\"set local statement_timeout='2000ms'\")"
 ],
 [
  " await no('S12','timeout na transação',()=>y.query('select pg_sleep(0.3)'),/57014/)",
  " await no('S12','timeout na transação',()=>y.query('select pg_sleep(2.5)'),/57014/)"
 ]
])
const api=adapt('test',[
 [
  " await pause(false);ok.deepEqual(await read(),{habilitado:false})",
  " await pause(false);ok.deepEqual(await read(),{habilitado:false,protegido:true,xerife:false,tradicional:!enabled,combate:false})"
 ],
 [
  " let updated=await params('parcial');ok(updated.p_ficha_atualizada.includes('123456'))",
  " let updated=await params('parcial');ok.equal(updated.p_ficha_atualizada,(await sheet()).updated_at);ok(!updated.p_ficha_atualizada.endsWith('000+00:00') && new Date(updated.p_ficha_atualizada).toISOString()!==updated.p_ficha_atualizada)"
 ]
])
save('api-c',api)
save('flow3',flow)
save('pg',`const env=require('./env.cjs')
module.exports={...env,connect:async d=>{if(d!=='postgres')throw Error('db');return env.db()}}`)
const head=flow.slice(0,flow.indexOf('\nawait setup()'))+'\n'
const begin=api.slice(0,api.indexOf('async function special()'))+";(async()=>{require('./env.cjs').verify('db');x=await db();try{await users();await prepare(false);await access()\n"
const end="}finally{for(let a of Object.keys(acc))await http('auth','/logout',a,null,'POST');await x.end()}})().catch(e=>{console.log(e.code,e.status,e.message.slice(0,160),e.stack.split('\\n').filter(l=>l.includes('.cjs')).slice(0,3));process.exitCode=1})"
const part=name=>fs.readFileSync(path.join(__dirname,name+'.txt'),'utf8')
save('focus',head+part('focus'))
save('money',head+part('money'))
save('aim',head+part('aim'))
save('loss',head+part('loss'))
save('reload2',head+part('reload2'))
save('inc',head+part('inc'))
save('six',head+part('six'))
save('scope2',head+part('scope2'))
save('rider3',head+part('rider3'))
save('narr2',head+part('narr2'))
save('real',begin+part('real')+end)
save('gm2',begin+part('gm2')+end)
save('reverse',head+part('reverse'))
save('ui',begin+part('ui')+end)
save('uncertain',begin+part('uncertain')+end)
save('revoked2',begin+part('revoked2')+end)
for(const s of ['run','stage','rtNeg'])save(s,file('tests/plat02/c/'+s+'.cjs'))
