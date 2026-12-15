const {file,verify}=require('./env.cjs'),fs=require('fs')
verify('db')
const read=n=>file('tests/plat02/e2e/'+n+'.txt')
const old=read('old')
const start=old.slice(old.indexOf(' g=await'),old.indexOf(' g.legacy'))
fs.writeFileSync('delayed.cjs',read('base')+`
await prepare(false)
const base=await sheet()
`+start+`
p=await openPage('p')
let hits=0
const rule=/\\/rpc\\/plat02_(ler_stash|inventario)$/
const delay=async route=>{
 hits++
 const name=route.request().url().split('/').pop()
 await route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({code:'PGRST202',message:'Could not find the function public.'+name+' in the schema cache'})})
}
await p.route(rule,delay)
await enter(p,'unprotected')
record('duas ausências sintéticas',{hits,mode:(await snap(p)).mode,protection:(await read()).protegido})
ok(hits>=2)
await neg('cache','escrita divergente',()=>patch({...base.dados,inventoryItems:[]}),/PT409|55000|42501/)
ok.deepEqual((await sheet()).dados,base.dados)
await p.unroute(rule)
await p.evaluate(()=>app.leaveMesaScreen())
await enter(p)
record('releitura',{mode:(await snap(p)).mode,items:inv(await sheet()).length})
await p.evaluate(()=>app.leaveMesaScreen())
await p.route(rule,delay)
await p.evaluate(m=>app.openMesa(m),room.m)
await wait(800)
const known=(await snap(p)).mode
record('perfil conhecido',{known,hits})
ok.notEqual(known,'unprotected')
`+read('fim'))
fs.writeFileSync('writers.cjs',read('base')+`
await prepare(false,false)
const k='pericia-profissao'
for(const [kind,d] of Object.entries({simples:{[k+'-d12']:true},esparsa:{},marcada:{[k+'-d12']:true,[k+'-d12-2']:true,[k+'-ret01']:U()}})){
 const id=U()
 await q('insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,dados) values($1,$2,$3,$4,$5)',[id,room.m,acc.p.user.id,'autor',{tipo_ficha:'jogador',nome:'nome',...d}])
 room.p=id
 const r=await sheet()
 const next={...r.dados,nome:'livre',nota:'texto preservado'}
 await patch(next,'p','&updated_at=eq.'+encodeURIComponent(r.updated_at))
 ok.deepEqual((await sheet()).dados,next)
 record(kind,{patch:true,provisioned:false,seal:!!next[k+'-ret01']})
 if(kind==='marcada'){
 const old={...next};delete old[k+'-ret01'];delete old[k+'-d12-2']
 const a=await neg('writer','antigo',()=>patch(old),/PT409|22023/)
 ok.deepEqual((await sheet()).dados,next)
 record('substituição',{code:a.code,unchanged:true})
 }
}
`+read('fim'))
