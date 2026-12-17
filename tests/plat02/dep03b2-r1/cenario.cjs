// Reutiliza a infraestrutura de sessão e comparação de 18. Apenas o corpo de cada cenário é novo.
const E=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
ok.equal(E.tag,'plat02db1-74d9a1')
const step=process.argv[2]
ok(['antes','dominio','objetos','regimes'].includes(step))
const old=E.file('tests/plat02/dep03b2/check18.cjs').replaceAll('\r','')
let header=old.slice(0,old.indexOf(' const base=JSON')).replace('checks18.json',step+'19.json').replace("'db2','storage'","'db2','storage','r1'")
header=header.replace("headers:{'Content-Type'", "headers:{Connection:'close','Content-Type'")
const end=old.slice(old.indexOf('\n}\nrun().catch')).replace('check18.cjs',step+'19.cjs').replace('step,e.code','step,e.cause?.code,e.code')
const load=n=>E.file('tests/plat02/dep03b2-r1/'+n+'.txt')
const prog=header+load('comum')+'\n'+load(step)+end
fs.writeFileSync(step+'19.cjs',prog)
require('./'+step+'19.cjs')
