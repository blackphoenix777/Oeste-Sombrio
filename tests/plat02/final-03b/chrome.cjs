'use strict'
const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const options={headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
 args:['--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update',
 '--disable-gpu','--disable-quic','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']}
const settings={serviceWorkers:'block',viewport:{width:1390,height:900}}
async function isolate(ctx,origin,traffic){
 ok.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
 const base=path.resolve('dist')
 await ctx.routeWebSocket('**/*',ws=>{traffic.blocked++;ws.close()})
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=decodeURIComponent(u.pathname),f=path.resolve(base,'.'+p)
  if(u.origin===origin&&p.startsWith('/rest/v1/')&&traffic.server)return route.continue()
  if(u.origin!==origin||!f.startsWith(base+path.sep)||p.includes('..')||
   !/^\/(?:index\.html|style\.css|stash\.css|(?:js|css|data|assets|fonts|vendor|img)\/[\w.\/ -]+)$/.test(p)){
    traffic.blocked++;return route.abort()
  }
  if(p==='/js/supabaseConfig.js'||p==='/js/updater.js')
   return route.fulfill({contentType:'application/javascript',body:p.includes('Config')?'export {}':
    'import {OS} from "./app.js";OS.initAuthGate=()=>{};OS.startUpdater=()=>{};'})
  if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:''})
  return route.fulfill({path:f,headers:p==='/index.html'?{'Content-Security-Policy':
   "default-src 'self' data: blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'"}:{}})
 })
}
async function point(page,id,expected=id){
 const pos=await page.evaluate(id=>{
  const r=document.getElementById(id).getBoundingClientRect()
  const x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2)
  return {x,y,target:document.elementFromPoint(x,y)?.id}
 },id)
 ok.equal(pos.target,expected)
 await page.mouse.click(pos.x,pos.y)
 return pos
}
async function access(page,before,folder){
 const rows=[],pause=()=>page.waitForTimeout(320)
 const panel=page.locator('#stash-panel')
 for(const width of [1280,1390,1920]){
  await page.setViewportSize({width,height:900});await pause()
  const row={width};rows.push(row)
  await point(page,'btn-mesa-tab-fichas');await pause()
  ok(await page.locator('#mesa-sidebar-feed.is-fichas-expanded').count())
  if(folder)await page.screenshot({clip:{x:width-1100,y:0,width:1100,height:76},
    path:path.join(folder,(before?'antes-':'depois-')+width+'.png')})
  if(before){
   row.intercept=await point(page,'btn-stash','btn-mesa-tab-fichas')
   ok(await panel.isHidden())
  }else{
   ok.equal(await page.locator('#btn-stash-fichas').count(),1)
   row.expanded=await point(page,'btn-stash-fichas')
   await close('btn-stash-fichas')
   await page.keyboard.press('Enter');await close('btn-stash-fichas')
   row.keyboard=true
  }
  await point(page,'btn-mesa-tab-chat');await pause()
  ok(await page.locator('#btn-stash-fichas').isHidden())
  row.original=await point(page,'btn-stash')
  await close('btn-stash')
 }
 async function close(id){
  await panel.waitFor()
  ok.equal(await panel.count(),1)
  await page.waitForFunction(()=>!document.querySelector('#stash-panel [role=status]').textContent.includes('Carregando'))
  await panel.locator('[data-dismiss]').click()
  await page.waitForFunction(id=>document.activeElement.id===id,id)
 }
 return rows
}
module.exports={chromium,options,settings,isolate,point,access}
