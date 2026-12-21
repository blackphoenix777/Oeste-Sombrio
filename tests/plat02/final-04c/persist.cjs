'use strict'
// Preserve historical assertions. Optional current mock schema, in memory only.
function current(html){
 function change(from,to){
  ok.equal(html.split(from).length,2,from)
  html=html.replace(from,to)
 }
 change('updated_at: "1"', 'usuario_id:"user",mesa_id:"room",created_at:"2026-01-01T00:00:00.000001Z",updated_at:"2026-01-01T00:00:01Z"')
 change('eq: () => q,','setHeader: () => q, eq: () => q,')
 change('    await OS.processMesaDeliveries();\n    check(ack',`
    const {openPlayerOrigin}=await import('/js/sheetRevision.js')
    openPlayerOrigin(s,remote,OS.mesaSessionKey())
    OS.rememberPlayerForm({})
    await OS.processMesaDeliveries();
    check(ack`)
 change('const map=s.activeMapId;', 'Object.assign(s.gmEditingSheet,{owner:"user",original:{},form:{}}); s._npcBase=structuredClone(s.npcsMesa); const map=s.activeMapId;')
 change('resolve({data:[]});','if(table==="mesas"&&!values)return resolve({data:{id:"room",mestre_id:"user",npcs_mesa:s._npcBase}}); resolve({data:[]});')
 change('if (name === "confirmar_entrega_item")',`if(name==="plat02_gravar_npcs_se_iguais"){
          npc=structuredClone(args.p_depois)
          return {data:{id:"room",mestre_id:"user",npcs_mesa:npc}}
        }
        if (name === "confirmar_entrega_item")`)
 return html
}
const path=require('node:path'),fs=require('node:fs'),ok=require('node:assert/strict')
const lab=path.resolve(process.argv[2])
ok(/^os4c-[a-f0-9]{12}$/.test(path.basename(lab))&&fs.readFileSync(path.join(lab,'owner'),'utf8')===path.basename(lab))
process.env.TMP=process.env.TEMP=lab
const harness=require.resolve(path.resolve('tests/browser-harness.cjs'))
require(harness)
require.cache[harness].exports=async(url,temp)=>{
 ok(new URL(url).hostname==='127.0.0.1'&&path.dirname(fs.realpathSync.native(temp))===lab)
 const ctx=await require('playwright-core').chromium.launchPersistentContext(temp,{executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,
  args:['--disable-background-networking','--disable-component-update','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
 try{
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===new URL(url).origin?route.continue():route.abort())
  if(process.argv[3]==='--current')await ctx.route(url,async route=>{
   const response=await route.fetch({maxRedirects:0})
   await route.fulfill({response,body:current((await response.text()).replaceAll('\r\n','\n'))})
  })
  const page=ctx.pages()[0]
  await page.goto(url)
  await page.waitForFunction(()=>/^(PASS|FAIL):/.test(document.querySelector('#result').textContent))
  return await page.locator('#result').textContent()
 }finally{await ctx.close()}
}
require(path.resolve('tests/plat03/persistence.cjs'))
