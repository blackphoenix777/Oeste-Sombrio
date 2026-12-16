const {open,read,L,sha}=require('./distribute.cjs'),fs=require('fs'),ok=require('assert/strict')
const {chromium}=require('playwright-core')
const sleep=n=>new Promise(r=>setTimeout(r,n))
const connect=async()=>{
 const url='http://127.0.0.1:18495'
 const list=await (await fetch(url+'/json/list')).json()
 ok(list.some(o=>o.type==='page'&&o.url.startsWith('http://tauri.localhost/')))
 const ws=(await (await fetch(url+'/json/version')).json()).webSocketDebuggerUrl
 ok(ws.startsWith('ws://127.0.0.1:18495/'))
 const b=await chromium.connectOverCDP(ws,{timeout:45000})
 let p
 for(let i=0;i<150&&!p;i++){p=b.contexts()[0].pages().find(p=>p.url().startsWith('http://tauri.localhost/'));if(!p)await sleep(300)}
 if(!p){await b.close();throw Error('Janela indisponível')}
 p.setDefaultTimeout(30000)
 const identity=await p.evaluate(async()=>[await __TAURI__.app.getName(),await __TAURI__.app.getVersion(),await __TAURI__.app.getIdentifier()])
 ok.equal(identity[0],'OesteDEP03f0c736')
 ok.equal(identity[2],'org.oestelab.dep03f0c736')
 await p.evaluate(async()=>{window.app=(await import('/js/main.js')).OS})
 return {p,b,v:identity[1]}
}
const check=(p,download=true)=>p.evaluate(async download=>{
 const invoke=__TAURI__.core.invoke
 let stage='check',size=0,len=null,finished=false,update,bytes,version
 const report=()=>({stage,version,size,len,finished})
 try{
 update=await invoke('plugin:updater|check',{timeout:20000})
 if(!update)return {stage:'none'}
 version=update.version
 if(!download)return {stage:'offer',version}
 const onEvent=new __TAURI__.core.Channel()
 onEvent.onmessage=e=>{
 if(e.event==='Started')len=e.data.contentLength??null
 if(e.event==='Progress')size+=e.data.chunkLength
 if(e.event==='Finished')finished=true
 }
 stage='download'
 bytes=await invoke('plugin:updater|download',{rid:update.rid,onEvent,timeout:45000})
 stage='verified';return report()
 }catch(e){return {...report(),error:String(e).replace(/[a-zA-Z0-9+\/=]{28,}/g,'…').slice(0,180)}}
 finally{for(const rid of [bytes,update?.rid])if(Number.isInteger(rid))await invoke('plugin:resources|close',{rid}).catch(()=>{})}
},download)
const base=process.argv[3]||'candidate'
async function go(){
 const cmd=process.argv[2],target=process.argv[4]||'candidate'
 const {p,b,v}=await connect()
 ok.equal(v,JSON.parse(read('art/'+base+'.json')).version)
 const r={cmd,base,v,when:new Date()},save=()=>fs.writeFileSync(L+'logs/'+cmd+'-'+base+'.json',JSON.stringify(r,null,2))
 let server
 try{
 r.visible=await p.evaluate(()=>['login-screen','home-screen','ficha'].filter(id=>document.getElementById(id)?.getClientRects().length))
 r.dialog=await p.locator('#os-update[open]').count()
 if(r.dialog)r.text=(await p.locator('#os-update').innerText()).slice(0,180)
 save()
 if(cmd==='inspect'){console.log(r);return}
 if(cmd==='dismiss'||r.dialog)await p.locator('#os-update [data-dismiss]').click()
 if(cmd==='dismiss')return
 if(cmd==='seed'||cmd==='verify'||cmd==='resave'||cmd==='marker'||cmd==='unmark'||cmd==='failure'){
 const file=base+'.json',seed='.seed'+base
 if(cmd==='seed'){
 const row={nome:'LAB'+base,'pericia-profissao-d12':true,'pericia-profissao-d12-2':true,'pericia-profissao-ret01':crypto.randomUUID(),inventoryItems:[{id:'dep03',equipped:true,qty:1,ammoCurrent:2,ammoMax:6}],originalChambers:[8,6,4,3,2,1]}
 const payload={meta:{name:'LAB'+base},data:row}
 fs.writeFileSync(L+seed,JSON.stringify(payload))
 await p.evaluate(async({file,payload})=>{
 await app.saveCharacterFile(file,payload)
 await app.saveCharacterFile('flat-'+file,{nome:'Plano','pericia-profissao-d12':true})
 localStorage.setItem('dep03.draft',JSON.stringify({npc:'Lab',scene:3,draft:'rascunho'}))
 localStorage.setItem('oesteSombrioRememberMe','false')
 },{file,payload})
 }
 if(cmd==='failure'){
 r.write=await p.evaluate(async()=>{
 const status=[]
 try{await app.saveCharacterFile('absent-dir/none.json',{nome:'falha'})}catch{status.push('io')}
 const u=await import('/js/updateSafety.js')
 try{await u.confirmSaves()}catch{status.push('blocked')}
 return status
 })
 }else if(cmd==='marker'||cmd==='unmark'){
 const ref=cmd==='marker'?{op:crypto.randomUUID(),name:'movimentar'}:JSON.parse(read('.marker'))
 if(cmd==='marker')fs.writeFileSync(L+'.marker',JSON.stringify(ref))
 r.marker=await p.evaluate(async({ref,cmd})=>{
 const k='oeste.plat02.pendente.sintetico.dep03.'+ref.op
 if(cmd==='marker')localStorage.setItem(k,JSON.stringify(ref))
 const present=localStorage.getItem(k)===JSON.stringify(ref)
 let blocked=false
 try{await (await import('/js/updateSafety.js')).confirmSaves()}catch{blocked=true}
 if(cmd==='unmark'&&present)localStorage.removeItem(k)
 return {present,blocked}
 },{ref,cmd})
 }else{
 const source=process.argv[4]||base
 const payload=JSON.parse(read('.seed'+source))
 const got=await p.evaluate(async({source,resave})=>{
 const f=source+'.json',d=await app.loadCharacterFile(f)
 if(resave){d.data.nome+='2';await app.saveCharacterFile(f,d)}
 return {envelope:await app.loadCharacterFile(f),flat:await app.loadCharacterFile('flat-'+f),draft:localStorage.getItem('dep03.draft'),remember:localStorage.getItem('oesteSombrioRememberMe')}
 },{source,resave:cmd==='resave'})
 if(cmd==='resave')payload.data.nome+='2'
 r.sha=sha(JSON.stringify(got));r.level10=got.envelope.data['pericia-profissao-d12-2'];r.remember=got.remember;r.draft=!!got.draft
 ok.deepEqual(got.envelope,payload);ok.equal(got.flat.nome,'Plano')
 }
 save();console.log(r);return
 }
 server=await open(target);r.server=server
 if(cmd==='negative'||cmd==='current'){
 r.trials={}
 for(const m of cmd==='current'?['valid','lower']:['lost','broken','unknown','msi','lower','missing','partial','invalid','wrong','changed','address','redirect','unknownLength','valid']){
 server.mode=m;r.trials[m]=await check(p,cmd==='negative')
 console.log(m,r.trials[m].stage,r.trials[m].error?.slice(0,95));save()
 }
 }else if(['cancel','upgrade','blocked'].includes(cmd)){
 server.mode='valid'
 ok.equal(server.sha,JSON.parse(read('integrity.json'))[target].artifacts.exe.sha256)
 if(['a','b'].includes(base))p.on('dialog',d=>cmd==='upgrade'&&d.type()==='confirm'?d.accept():d.dismiss())
 await p.evaluate(()=>{void app.checkForUpdates({silent:false})})
 if(!['a','b'].includes(base)){
 const offer=p.locator('#os-update [data-accept]')
 await offer.waitFor()
 await p.locator('#os-update '+(cmd==='cancel'?'[data-dismiss]':'[data-accept]')).click()
 }
 for(let i=0;i<250;i++){
 await sleep(500);save()
 if(!b.isConnected()||p.isClosed()){r.closed=true;break}
 if(cmd==='cancel'&&i>4)break
 const d=p.locator('#os-update[open]')
 if(await d.count().catch(()=>0)){
 const text=(await d.innerText().catch(()=>'' )).slice(0,220)
 if(text!==r.last){r.last=text;(r.changes??=[]).push(text)}
 if(i>5&&await d.locator('[data-dismiss]').isVisible())break
 }
 }
 console.log(r.closed,r.last)
 }
 }finally{save();server?.close();await b.close().catch(()=>{})}
}
if(require.main===module)go().catch(e=>{console.error(e.message.slice(0,250));process.exitCode=1})
module.exports={connect}
