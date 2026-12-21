'use strict'
// Local Chrome, fresh persistent profile per run. Same origin and profile across browser restarts.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),ok=require('node:assert/strict')
const {chromium}=require('playwright-core'),sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const lab=path.resolve(process.argv[2]),root=path.resolve('dist'),key='oesteSombrioFicha_v1'
ok(/^os4c-[0-9a-f]{12}$/.test(path.basename(lab))&&fs.readFileSync(path.join(lab,'owner'),'utf8')===path.basename(lab))
ok.equal(fs.realpathSync.native(lab),lab)
const profile=fs.mkdtempSync(path.join(lab,'chrome-'))
const report={main:sha(fs.readFileSync(path.join(root,'js/main.js'))),starts:[],checks:[],external:0}
const seed={nome:'Marca anterior',notas:'Caderno índigo'}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1')
 if(req.method!=='GET'||req.headers.host!==server.address().address+':'+server.address().port)return res.writeHead(403).end()
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'none'")
 if(u.pathname==='/blank')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>QA</title>')
 const f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)))
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()||fs.realpathSync.native(f)!==f)return res.writeHead(404).end()
 const type={'.css':'text/css','.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png'}[path.extname(f)]
 res.setHeader('Content-Type',(type||'application/octet-stream')+'; charset=utf-8')
 if(f===path.join(root,'js/supabaseConfig.js'))return res.end('import {OS} from "./app.js"; OS.SUPABASE_URL=""; OS.SUPABASE_ANON_KEY="";')
 res.end(fs.readFileSync(f))
})
let context,page,origin
const issues=[]
async function browser(){
 if(context)await context.close()
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
  serviceWorkers:'block',args:['--disable-background-networking','--disable-sync','--disable-component-update','--disable-quic','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
 report.browser=context.browser().version()
 await context.route('**/*',route=>{
  if(new URL(route.request().url()).origin===origin)return route.continue()
  report.external++
  return route.abort()
 })
 page=context.pages()[0]
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>issues.push(e.message.slice(0,100)))
 await page.goto(origin+'/blank')
}
function instrument(key){
 const get=Storage.prototype.getItem,raw=()=>get.call(localStorage,key)
 const log=window.trace=[]
 function mark(kind,extra={}){
  const v=JSON.parse(raw()||'null')
  log.push({kind,ms:Math.round(performance.now()),nome:v?.nome,notas:v?.notas,...extra})
 }
 mark('beforeModules')
 const source=()=>new Error().stack.split('\n').map(l=>l.match(/\/js\/([\w-]+\.js:\d+)/)?.[1]).filter(Boolean).slice(0,3)
 for(const fn of ['setItem','getItem','removeItem']){
  const native=Storage.prototype[fn]
  Storage.prototype[fn]=function(k,...rest){
   if(k===key&&fn==='setItem'&&window.quota)throw new DOMException('QA','QuotaExceededError')
   const r=native.call(this,k,...rest)
   if(k===key)mark(fn,{source:source()})
   return r
  }
 }
 const timer=window.setTimeout
 window.setTimeout=function(fn,ms,...args){
  if(ms!==400||!source().some(s=>s.startsWith('storage.js')))return timer(fn,ms,...args)
  mark('schedule',{source:source()})
  return timer(function(...a){mark('fire');return fn.apply(this,a)},ms,...args)
 }
 document.addEventListener('input',e=>mark('input',{field:e.target.id,trusted:e.isTrusted,bubbles:e.bubbles,source:source()}),true)
 document.addEventListener('DOMContentLoaded',()=>mark('DOM'))
 window.addEventListener('load',()=>mark('load'))
}
async function start(label,expected){
 await browser()
 const raw=await page.evaluate(k=>localStorage.getItem(k),key)
 ok.equal(raw,expected,'same origin before '+label)
 await page.addInitScript(instrument,key)
 await page.goto(origin+'/')
 await page.waitForFunction(()=>window.OS?.init&&document.readyState==='complete')
 await page.evaluate(()=>new Promise(done=>setTimeout(done,OS.SAVE_DEBOUNCE_MS*2)))
 const info=await page.evaluate(k=>({trace,after:localStorage.getItem(k),timer:!!OS.saveTimer,form:[OS.$('nome').value,OS.$('notas').value],files:OS.listCharactersLocal().length,drafts:Object.keys(localStorage).filter(k=>k.startsWith('oeste.rascunho.')).length}),key)
 const {after,...observed}=info
 report.starts.push({label,...observed,beforeHash:sha(raw),afterHash:after&&sha(after),equal:raw===after})
 ok.deepEqual(info.form,['',''],'no implicit import')
 ok.equal(info.timer,false)
 ok.equal(info.files,0)
 ok.equal(info.drafts,0)
 ok(info.trace.some(x=>x.kind==='input'&&x.field==='equipamentos'&&!x.trusted))
}
async function edit(){
 await page.evaluate(()=>{OS.isAuthenticated=()=>true;OS.authSession={userId:'A'};OS.showSheetScreen()})
 await page.locator('#nome').fill('Nova sem arquivo')
 await page.locator('#tab-btn-historia').click()
 await page.locator('#notas').fill('Registro único')
 await page.waitForFunction(()=>!OS.saveTimer&&JSON.parse(localStorage[OS.STORAGE_KEY]||'null')?.notas==='Registro único')
 const x=await page.evaluate(async()=>({raw:localStorage[OS.STORAGE_KEY],files:(await OS.listCharacters()).length,trace:trace.slice(-9),saved:await OS._lastSheetSavePromise}))
 ok(x.saved&&x.files===0&&x.trace.some(t=>t.trusted&&t.field==='notas'))
 report.edit=x.trace
 return x.raw
}
async function controls(){
 const control=await page.evaluate(async()=>{
  const safety=await import('/js/updateSafety.js'),rev=await import('/js/sheetRevision.js')
  const list=[],verify=(v,k)=>{if(!v)throw Error(k);list.push(k)}
  const login=async id=>{
   const user={id,email_confirmed_at:'2026-12-21'}
   OS.getSupabaseClient=()=>({auth:{getSession:async()=>({data:{session:{user,expires_at:Date.now()/1000+600}}}),getUser:async()=>({data:{user}}),signOut:async()=>{}}})
   if(!await OS.verifyAuthSession())throw Error('login')
  }
  const block=()=>{try{safety.assertSafe();return 'safe'}catch(e){return e.code}}
  await login('A')
  OS.showSheetScreen()
  OS.$('notas').value='Pendente'
  OS.$('notas').dispatchEvent(new Event('input',{bubbles:true}))
  OS.showHomeScreen({tab:'fichas'})
  verify(OS.saveTimer&&block()==='WRITING','debounce blocks handoff')
  window.quota=true
  verify(!OS.saveToStorage()&&block()==='LOCAL_SAVE'&&JSON.parse(localStorage[OS.STORAGE_KEY]).notas==='Registro único','quota keeps previous')
  window.quota=false
  verify(OS.saveToStorage()&&await OS._lastSheetSavePromise,'retry')
  const hook=OS.onSheetSavedHook
  let finish,reason
  OS.onSheetSavedHook=()=>new Promise(resolve=>{finish=resolve})
  if(!OS.saveToStorage())throw Error('save')
  try{safety.beginHandoff()()}catch(e){reason=e.code}
  verify(reason==='WRITING'&&!safety.handingOff(),'in-flight save blocks handoff')
  finish(true)
  OS.onSheetSavedHook=hook
  await safety.confirmSaves()
  const release=safety.beginHandoff()
  try{verify(!OS.saveToStorage(),'handoff denies write')}finally{release()}
  OS.showSheetScreen()
  OS.$('nome').value=OS.$('notas').value=''
  OS.$('btn-salvar').click()
  const empty=JSON.parse(localStorage[OS.STORAGE_KEY])
  verify(empty.nome===''&&empty.notas===''&&await OS._lastSheetSavePromise,'intentional empty fields')
  OS.$('btn-limpar').click()
  OS.$('modal-confirm').click()
  verify(localStorage.getItem(OS.STORAGE_KEY)===null,'confirmed clear')
  const original=OS.openInitialSkillsModal
  let create
  window.prompt=()=> 'Nova local'
  OS.openInitialSkillsModal=cb=>{create=cb}
  await OS.createNewCharacter({})
  await create()
  OS.openInitialSkillsModal=original
  verify(await OS._lastSheetSavePromise&&(await OS.loadCharacterFile('Nova_local.json')).data.nome==='Nova local','new local file')
  await OS.saveCharacterFile('Outra.json',OS.wrapCharacterPayload({nome:'Outra',notas:'Do documento'},'Outra'))
  await OS.openCharacter('Outra.json','Outra')
  verify(OS.$('nome').value==='Outra'&&OS.$('notas').value==='Do documento','selected JSON wins')
  await OS.logoutLocalSession()
  verify(!OS.authSession&&!OS.activeCharacterFilename&&!OS.saveTimer,'logout')
  const id='d4444444-4444-4444-8444-444444444444',room='c3333333-3333-4333-8333-333333333333'
  const row=(user,us)=>({id,usuario_id:user,mesa_id:room,created_at:'2026-01-01T00:00:00.'+us+'Z',updated_at:'2026-01-02T00:00:00Z',dados:{}})
  const a=row('A','123001'),b=row('B','123001'),again=row('A','123002')
  const open=async r=>{
   await login(r.usuario_id)
   const st=Object.assign(OS.activeMesaState,{mesaId:room,currentUserId:r.usuario_id,playerFichaId:id,isMestre:false})
   rev.openPlayerOrigin(st,r,OS.mesaSessionKey())
   return st
  }
  const st=await open(a)
  OS.saveLinkedDraft(st,{nome:'Rascunho A',notas:'Apenas A'})
  const draft=Object.keys(localStorage).find(k=>k.startsWith('oeste.rascunho.A.'+room+'.'+id+'.')&&k.endsWith(st._draftId))
  const saved=localStorage[draft]
  verify(saved&&JSON.parse(saved).state.notas==='Apenas A','scoped draft')
  const leave=async()=>{OS.activeMesaState.mesaId=null;await OS.logoutLocalSession()}
  await leave()
  const second=await open(b)
  OS.saveLinkedDraft(second,{nome:'Rascunho B'})
  verify(!rev.sameCreation(b,a)&&localStorage[draft]===saved&&OS.$('nome').value!=='Rascunho A','other account')
  await leave()
  const back=await open(a)
  verify(rev.sameCreation(back._playerOrigin,a)&&localStorage[draft]===saved,'return to A')
  // Explicit inspection in the harness, never a product auto-restore.
  OS.applyState(JSON.parse(saved).state,{readOnlyMode:true})
  verify(OS.$('nome').value==='Rascunho A'&&OS.$('notas').value==='Apenas A','explicit scoped readback')
  OS.clearForm()
  const next=await open(again)
  const client={from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:again}}}}}
  let conflict=false
  try{await rev.latestSheet(client,a)}catch(e){conflict=e.missingCreation===true}
  verify(conflict&&OS.$('nome').value!=='Rascunho A'&&!rev.sameCreation(next._playerOrigin,a)&&!draft.endsWith(next._draftId)&&localStorage[draft]===saved,'F02 same UUID new creation')
  await leave()
  return list
 })
 report.checks=control
}
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 origin='http://127.0.0.1:'+server.address().port
 const raw=JSON.stringify(seed)
 await browser()
 await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,raw])
 await start('seed',raw)
 const edited=await edit()
 await start('cacheOnly',edited)
 if(report.starts.every(x=>x.equal))await controls()
 ok.deepEqual(issues,[])
 ok.equal(report.external,0)
 ok(report.starts.every(x=>x.equal&&!x.trace.some(t=>['setItem','removeItem'].includes(t.kind))),'startup changed generic cache')
}
run().catch(e=>{process.exitCode=1;console.error(e.message.slice(0,180))}).finally(async()=>{
 if(context)await context.close()
 server.close()
 report.errors=issues
 console.log(JSON.stringify(report,null,2))
})
