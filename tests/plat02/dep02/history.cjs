// Só leitura. Projeções em memória não são gravadas no histórico.
const {db,hash}=require('./env.cjs'),{save}=require('./cli.cjs'),{rows}=require('./stage.cjs'),fs=require('fs'),crypto=require('crypto'),ok=require('assert/strict')
;(async()=>{
const x=await db()
try{
const a=await rows(x,"select version,name,statements,jsonb_build_array(version,name,statements)::text fulltext from supabase_migrations.schema_migrations order by version")
const m=require('./map.json')
const fmt=([v,n,s])=>'['+JSON.stringify(v)+', '+JSON.stringify(n)+', ['+s.map(t=>JSON.stringify(t)).join(', ')+']]'
const options=a.map(({version,name,statements,fulltext},i)=>{
 const text=fs.readFileSync('plan/supabase/migrations/'+m[i].name,'utf8')
 ok.equal(fmt([version,name,statements]),fulltext)
 const opt={cli:statements,cliCRLF:statements.map(s=>s.replaceAll('\n','\r\n')),blob:[text],trim:[text.trimEnd()],crlf:[text.replaceAll('\n','\r\n')],trimCRLF:[text.trimEnd().replaceAll('\n','\r\n')]}
 return Object.fromEntries(Object.entries(opt).map(([k,v])=>[k,fmt([version,name,v])]))
})
const ref='116dc05e72ba0cd3163e250268d727b12bbd828aa6fbb572f444cb54d71a69a6'
const variants=Object.keys(options[0])
let hit
outer:for(let b of ['cli','cliCRLF'])for(let b2 of ['cli','cliCRLF'])for(let c of ['trim','blob'])for(let d of variants)for(let e of ['cli','cliCRLF','blob','trim']){
 const choice=a.map((r,i)=>i<16?'blob':i===16?b:i<19?b2:i===19?c:i<28?d:i<35?e:'cli')
 const agg=n=>hash('['+options.slice(0,n).map((o,j)=>o[choice[j]]).join(', ')+']')
 if(agg(35)===ref){hit={choice:choice.slice(0,39),sha35:agg(35),sha39:agg(39)};break outer}
}
const n=a.slice(0,39).map(v=>v.statements.length)
console.log(hit,n)
save('projection',{n,hit:hit||null,ref,documentedSingle:16})
}finally{await x.end()}
})()
