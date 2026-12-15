const {db,file,verify}=require('./env.cjs'),fs=require('fs')
verify('db')
const base=file('tests/plat02/e2e/base.txt')
fs.writeFileSync('readback.cjs',base.slice(0,base.indexOf(' if(run===\'legacy\')')).replace(/ room=\{map:U[\s\S]*? const firearm=/,' const firearm=')+`
 const rows=await q("select dados from fichas where dados->>'nome'='nome antigo' and dados->>'nota'='texto' order by created_at")
 ok.equal(rows.length,3)
 const equal=require('util').isDeepStrictEqual
 const evidence=rows.map(({dados},i)=>{
 const was=i===1?[]:items, now=dados.inventoryItems||[]
 const changes=was.map((v,j)=>{
 const v2=now.find(a=>a.id===v.id)
 if(!v2)return {j,missing:true}
 const keys=[...new Set([...Object.keys(v),...Object.keys(v2)])].filter(k=>!equal(v[k],v2[k]))
 return {j,delta:Object.fromEntries(keys.map(k=>[k,[v[k]??null,v2[k]??null]]))}
 })
 return {counts:[was.length,now.length],sameIds:equal(was.map(t=>t.id),now.map(t=>t.id)),changes}
 })
 console.log(JSON.stringify(evidence).slice(0,1450))
 save('readback.json',evidence)
 console.log(await one('select (select count(*) from auth.sessions) s,(select count(*) from storage.objects) o'))
}
;(async()=>{x=await db();try{await prepare(false)}finally{await x.end()}})()
`)
require('./readback.cjs')
