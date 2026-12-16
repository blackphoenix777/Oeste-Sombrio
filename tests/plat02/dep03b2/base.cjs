const fs=require('fs'),path=require('path'),ok=require('assert/strict')
ok.equal(process.cwd(),'F:\\plat02db1-74d9a1')
const get=n=>JSON.parse(fs.readFileSync(n+'.json'))
const runs=Object.fromEntries(['corte','probe','race','audit17','incidents','boundary12','security12','com2112','privacy12','rev','absent'].map(k=>[k,Object.fromEntries(get(k+'-evidence'))]))
const results=[]
function check(n,pass,evidence){ok(pass,'DB1.'+n);results.push({id:'DB1.'+n,status:'APROVADO',evidence})}
const inv=get('inventory17'),f=get('final17'),j=get('journal'),s=get('suite'),rr=get('refresh39')
const {corte:c,probe:p,race:r,audit17:a,incidents:i,boundary12:b,com2112:m}=runs
check(1,inv.rows===933&&inv.permissions.length===0&&inv.d45.corpos.length===0&&f.service.length===51&&f.service.every(t=>t.code==='42501'),inv.stages)
const steps=Array.from({length:45},(_,j)=>get((j<39?'base':'step')+(j+1)))
const map=fs.readFileSync(path.join(process.env.PLAT02_ROOT,'database/plat02-stash/14-mapa-migracoes.tsv'),'utf8').trim().split(/\r?\n/).slice(1)
for(const [index,t] of steps.entries()){
 const v=map[index].split('\t')
 ok.deepEqual([t.i,t.name,t.exit,t.after.history,t.after.catalog,t.unit.sha],[+v[0],v[2],0,v[20],v[18],v[13]])
 ok.deepEqual(get('migration').checked[index],[v[2],v[7]])
}
check(2,c.corte39.confirmed<steps[39].start&&c.quarentena.newLoginDenied&&c['Storage interrompido'].objects===0&&steps.slice(39).every(v=>v.services.includes('4/4 parados')),c)
check(3,r['snapshot antigo'].code==='40001'&&r['durante drenagem'].code==='55P03'&&r['operador concorrente'].code==='55P03',r.drenagem)
check(4,j.every((v,k)=>+v.ep===k+1)&&rr.sameSession&&rr.renew===200&&r.revogada.code==='42501'&&r['regressão época'].code==='55000'&&r.ausente.code==='55000',rr)
check(5,Object.keys(get('routes17')).length===128&&p['RPC autorizada antiga via pool'].code==='42501'&&r['declaração falsa com licença'].code==='22023'&&i['web 1.4.10 em mediado'].erro==='PGRST106',i['web 1.4.10 em mediado'])
check(6,a['ex-membro completo'].code==='42501'&&a['ex-Xerife'].minimo&&a['depois da revogação'].hash===i.refechamento.hash&&p.pura.pendente==='pendente',p.pura)
check(7,r.terminais.confirmado&&r['chegada primeiro'].confirmada&&r['chegada tardia'].code==='PT409'&&r['termos divergentes'].code==='PT409',get('effects17'))
check(8,new Map(s.map(t=>[t.test,t.exit])).size===10&&[...new Map(s.map(t=>[t.test,t.exit])).values()].every(v=>v===0)&&m['COM-21'].compraUnica&&m['com18 custódia'].total===31&&b.sinal.pos.events.length===1&&b.sinal.negRt.events.length===0&&f.pubs.filter(v=>v.pubname==='supabase_realtime').length===9&&!f.pubs.some(v=>v.tablename==='fichas'),s)
check(9,r['queda antes do commit'].efeitos===0&&r['queda depois do commit'].forwarded===1&&i['transição perdida depois'].ready&&r['conciliação indisponível'].code==='55P03',i)
if(process.argv[2]==='qualificar')check(10,get('sessions').final===0&&get('matched').same&&f.state.fase==='fechado'&&+f.state.passagens===0&&f.files===0,get('matched'))
fs.writeFileSync('fundacao.json',JSON.stringify({results,state:f.state,ms:steps.map(t=>t.ms),images:process.argv[2]==='qualificar'?get('clean').state:undefined,infra:get('infra')}))
console.log(results.map(r=>r.id))
