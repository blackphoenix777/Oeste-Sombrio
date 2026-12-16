const E=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
ok.equal(E.tag,'plat02db1-74d9a1')
E.verify('rt')
;(async()=>{
 const c=await E.db('supabase_admin')
 try{
 for(let i=0;i<180;i++){
 const {rows:[t]}=await c.query("select count(*) n from pg_trigger where tgrelid=to_regclass('realtime.subscription') and tgname='tr_check_filters' and tgenabled='O'")
 if(t.n==='1'){
 fs.writeFileSync('pronto.json',JSON.stringify({utc:new Date(),tentativas:i+1}))
 console.log('Realtime pronto antes da primeira posição',i+1)
 return
 }
 await new Promise(r=>setTimeout(r,1000))
 }
 throw Error('Realtime indisponível')
 }finally{await c.end()}
})().catch(e=>{console.error('prontidão',e.code||e.name);process.exitCode=1})
