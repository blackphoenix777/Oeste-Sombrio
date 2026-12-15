const {verify,file}=require('./env.cjs'),fs=require('fs')
verify('db')
const e=n=>file('tests/plat02/e2e/'+n+'.txt')
const script=e('old'),head=script.slice(script.indexOf(' g=await'),script.indexOf('await p.evaluate(m'))
fs.writeFileSync('legacy14.cjs',e('base')+head+`
const k='pericia-profissao'
for(const kind of ['simples','esparsa','marcada']){
 await prepare(false,false)
 const r=await sheet()
 let d={...r.dados,[k+'-d8']:false,nota:'texto'}
 if(kind==='esparsa')d={nome:'esparsa',tipo_ficha:'jogador',nota:'texto'}
 if(kind==='marcada'){d[k+'-d12-2']=true;d[k+'-ret01']=U()}
 await patch(d)
 const before=(await sheet()).dados
 await p.evaluate(m=>app.openMesa(m),room.m)
 await live(p)
 const user=await p.evaluate(async k=>{
 const state=app.collectState()
 app.$('nome').value='nome antigo'
 app.saveToStorage()
 return {second:!!state[k+'-d12-2'],saved:await app._lastSheetSavePromise}
 },k)
 const after=(await sheet()).dados
 record(kind,{...user,renamed:after.nome==='nome antigo',note:after.nota===before.nota,seal:after[k+'-ret01']===before[k+'-ret01'],secondPreserved:after[k+'-d12-2']===before[k+'-d12-2'],items:JSON.stringify(after.inventoryItems)===JSON.stringify(before.inventoryItems)})
 ok.equal(after.nota,before.nota)
 if(kind==='marcada'){ok.equal(after[k+'-ret01'],before[k+'-ret01']);ok(after[k+'-d12-2'])}
 await p.evaluate(()=>app.leaveMesaScreen())
}
`+e('fim'))
