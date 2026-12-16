const E=require('./env.cjs'),fs=require('fs'),ok=require('node:assert/strict')
const {db,tag,id,D,file,hash}=E
ok.equal(tag,'plat02db1-74d9a1')
;(async()=>{
const a=await db('supabase_admin'),k=id('rest')
try{
 ok.equal(D('inspect',k,'--format','{{index .Config.Labels "suite"}}'),tag)
 const b=file('database/plat02-stash/experimentais-dep03b1/02-fronteira.sql')
 if(D('inspect',k,'--format','{{.State.Running}}')==='true')D('stop','--timeout','8',k)
 await a.query(b)
 D('start',k)
 console.log('02',hash(b))
}finally{await a.end()}
})().catch(e=>{console.log(e.code,e.message.slice(0,190),e.position,e.where?.slice(0,120));process.exitCode=1})
