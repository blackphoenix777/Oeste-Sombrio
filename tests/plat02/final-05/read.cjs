'use strict'
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const ref='jxxhdqoyblykqiiyptsp',H=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const bin=path.join(process.env.LOCALAPPDATA,'npm-cache/_npx/aa8e5c70f9d8d161/node_modules/@supabase/cli-windows-x64/bin/supabase.exe')
ok.equal(H(fs.readFileSync(bin)),'8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa')
const root=__dirname
ok(fs.readFileSync(path.join(root,'owner'),'utf8')===path.basename(root)&&!fs.lstatSync(root).isSymbolicLink())
function cli(args){
 const r=spawnSync(bin,[...args,'--remote='+ref,'--output','json','--workdir',root],{cwd:root,windowsHide:true,encoding:'utf8',maxBuffer:80*1024*1024,timeout:35000,env:{...process.env,SUPABASE_TELEMETRY_DISABLED:'true',SUPABASE_DISABLE_UPDATE_CHECK:'true'}})
 if(r.status!==0){
  const codes=(r.stderr||'').match(/(?:SQLSTATE [A-Z0-9]{5}|\b(?:400|401|403|404|500|502|503|504)\b|syntax error|time[od]ut|does not exist|ambiguous|invalid input|not allowed|read-only|permission denied|too many|truncat\w*|not supported|flag provided|exceeded|cannot cast|too large|missing FROM|must appear|cannot be matched)/gi)
  console.error('CLI',r.status,codes?.slice(0,5),r.error?.code)
  throw Error('CLI')
 }
 return JSON.parse(r.stdout)
}
function query(s){
 ok(/^with |^select /i.test(s)&&!s.includes(';'))
 const file=path.join(root,'query.sql')
 // Only SQL templates. No data or credentials.
 try{
  fs.writeFileSync(file,s,{flag:'wx'})
  const o=cli(['db','query','--read-only','--file',file])
  ok(Array.isArray(o.rows))
  return o.rows
 }finally{if(fs.existsSync(file)&&fs.readFileSync(file,'utf8')===s)fs.unlinkSync(file)}
}
function safe(e){
 console.error('stage failed',e.name,e.code||'',e.stack?.match(/[a-z0-9-]+\.cjs:\d+:\d+/gi)?.slice(0,3))
 process.exitCode=1
}
process.on('uncaughtException',safe)
process.on('unhandledRejection',safe)
module.exports={query,ref,H,root,cli}
if(require.main===module){
 const {base,catalog,meta}=require('./catalog.cjs')
 const x=query(base+', j as materialized (select '+meta+' m,'+catalog+" c from cfg) select m, (select jsonb_object_agg(key,jsonb_array_length(value)) from jsonb_each(c)) counts,octet_length(c::text) bytes from j")[0]
 ok(x.m.ref===ref&&x.m.ro==='on'&&x.m.tls&&x.m.primary)
 console.log(x)
}
