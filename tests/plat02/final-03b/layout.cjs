// Prova geométrica independente. O adaptador só fornece uma mesa sem provisão.
const {chromium,options,settings,isolate,access}=require('./chrome.cjs')
const ok=require('node:assert/strict')
async function main(){
 const before=process.argv[2]==='antes'
 ok(before||process.argv[2]==='depois')
 const browser=await chromium.launch(options)
 try{
  const ctx=await browser.newContext({...settings,offline:true})
  const origin='http://127.0.0.1:18750',traffic={blocked:0}
  await isolate(ctx,origin,traffic)
  const page=await ctx.newPage()
  page.setDefaultTimeout(4500)
  page.on('pageerror',()=>traffic.blocked++)
  await page.goto(origin+'/index.html',{timeout:12000})
  await page.evaluate(async()=>{
   const o=window.OS,U=crypto.randomUUID(),M=crypto.randomUUID()
   Object.defineProperty(navigator,'onLine',{get:()=>true})
   const row={id:crypto.randomUUID(),usuario_id:U,mesa_id:M,nome_personagem:'Eco',
    created_at:'2026-01-01T00:00:00.000001Z',updated_at:'2026-01-01T00:00:00.000001Z',
    dados:{nome:'Eco','pericia-blefe-d6':true,inventoryItems:[]}}
   window.audit=[]
   const api={rpc:async n=>{
    window.audit.push(n)
    return {status:200,data:n==='plat02_ler_stash'?{habilitado:false,protegido:false,xerife:false}:null}
   },from:t=>({select(){return this},eq(){return this},order(){return this},limit(){return this},
     maybeSingle(){return {data:{mesa_id:M,usuario_id:U,cargo:'jogador'}}},
     then(resolve){resolve({data:t==='fichas'?[row]:[]})}})}
   o.authSession={userId:U};o.isAuthenticated=()=>true;o.verifyAuthSession=async()=>true
   o.getCurrentUserId=async()=>U;o.getSupabaseClient=()=>api
   o.readAccessibleMesa=async()=>({data:{id:M,nome:'Lab',mestre_id:crypto.randomUUID()}})
   for(const k of ['loadMesaTokens','initMesaNotes','initXerife6B','refreshInstanceOwn6B','loadMesaFeedEvents',
     'loadMesaCombat','subscribeMesaRealtimeChannel','teardownMesaRealtimeChannel'])o[k]=async()=>{}
   o.processMesaDeliveries=null
   if(!await o.openMesa(M))throw Error('mesa')
  })
  const rows=await access(page,before,__dirname)
  const reads=await page.evaluate(()=>window.audit.filter(n=>n.startsWith('plat02_')))
  ok.equal(traffic.blocked,0);ok(reads.every(n=>n==='plat02_ler_stash'))
  ok.equal(reads.length,before?4:10)
  console.log(JSON.stringify({before,rows,reads:reads.length,movements:0}))
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1})
