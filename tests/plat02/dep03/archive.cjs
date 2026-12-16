const {connect}=require('./client.cjs'),{L,sha}=require('./distribute.cjs'),fs=require('fs')
;(async()=>{
const {b,p,v}=await connect()
try{
 const result=await p.evaluate(()=>({pending:Object.keys(localStorage).filter(k=>k.startsWith('oeste.plat02.pendente.')).length,archived:Object.keys(localStorage).filter(k=>k.startsWith('oeste.plat02.arquivo.')).map(k=>JSON.parse(localStorage.getItem(k)))}))
 const expected=JSON.parse(fs.readFileSync('F:/dep03db-f0c736/lost-evidence.json')).find(r=>r[0]==='fault')[1].uuid
 const out={v,pending:result.pending,archived:result.archived.map(o=>({match:sha(JSON.stringify(o.op))===expected,status:o.situacao}))}
 fs.writeFileSync(L+'logs/archive-'+v+'.json',JSON.stringify(out))
 console.log(out)
}finally{await b.close()}
})()
