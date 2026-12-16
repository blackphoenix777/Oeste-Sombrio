const fs=require('fs'),ok=require('node:assert/strict'),{file,tag,db,D,id}=require('./env.cjs')
ok.equal(tag,'plat02db1-74d9a1')
const prev=file('tests/plat02/dep03/promote.cjs').replaceAll('dep03db-f0c736',tag)
const replacement=`const health=()=>{
 const check=k=>D('inspect',id(k),'--format','{{index .Config.Labels "suite"}} {{.State.Running}}')
 for(const k of ['rest','auth','storage','rt'])ok.equal(check(k),tag+' false')
 for(const k of ['db','peer'])ok.equal(check(k),tag+' true')
 return 'quarentena 4/4 parados + 2/2 ativos'
}
`
const stage=fs.readFileSync('stage.cjs','utf8')
const body=stage.slice(0,stage.indexOf('const health='))+replacement+stage.slice(stage.indexOf('const migrate='))
const guard=`ok.equal((await x.query("select count(*) n from pg_roles where rolcanlogin and rolname not in ('postgres','supabase_admin')")).rows[0].n,'0')
 ok.equal((await x.query("select count(*) n from pg_stat_activity where backend_type='client backend' and usename not in ('postgres','supabase_admin')")).rows[0].n,'0')
 health()`
fs.writeFileSync('gated.cjs',body.replace('const pre=await snap(x),r=map[i-1]',guard+'\n const pre=await snap(x),r=map[i-1]'))
fs.writeFileSync('promoting.cjs',prev.replace("readFileSync('stage.cjs'","readFileSync('gated.cjs'"))
;(async()=>{
const x=await db('supabase_admin')
try{ok.equal((await x.query('select fase from db1.ler()')).rows[0].fase,'fechado')}finally{await x.end()}
require('./promoting.cjs')
})()
