const fs=require('fs'),path=require('path'),ok=require('assert/strict'),{execFile}=require('child_process')
const {pwd,verify,hash,tag}=require('./env.cjs')
const lab=process.cwd(),plan=path.resolve('plan'),folder=plan+'/supabase/migrations',exe=path.resolve('package/bin/supabase.exe')
ok.equal(hash(fs.readFileSync(exe)),require('./infra.json').cliSha.toLowerCase())
const env={HOME:lab,USERPROFILE:lab,APPDATA:lab+'/tmp',LOCALAPPDATA:lab+'/tmp',TEMP:lab+'/tmp',TMP:lab+'/tmp',SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,NO_PROXY:'127.0.0.1,localhost',SUPABASE_TELEMETRY_DISABLED:'true',SUPABASE_DISABLE_UPDATE_CHECK:'true',HTTPS_PROXY:'http://127.0.0.1:1',HTTP_PROXY:'http://127.0.0.1:1',NO_COLOR:'1'}
const cli=async(cmd,port=56381)=>{
 verify('db');ok([56381,56386].includes(port))
 const args=cmd.split(' ').concat(['--workdir',plan])
 if(!cmd.startsWith('migration new')) args.push('--remote=postgresql://postgres:'+pwd+'@127.0.0.1:'+port+'/postgres?sslmode=disable')
 const start=new Date()
 return new Promise(resolve=>execFile(exe,args,{cwd:plan,env,windowsHide:true,maxBuffer:10e6,timeout:60000},(err,s,t)=>{
  const scrub=v=>v.replaceAll(pwd,'***').replace(/\x1b\[[0-9;]*m/g,'').trim()
  resolve({cmd,start,ms:Date.now()-start,exit:err?err.code||-1:0,out:scrub(s),err:scrub(t)})
 }).stdin.end())
}
const save=(n,a)=>fs.writeFileSync(n+'.json',JSON.stringify(a,null,2))
const push='db push --skip-vault --yes',dry=push+' --dry-run',list='migration list'
if(require.main===module)(async()=>{
 const {all,sources}=require('./verify.cjs')
 fs.mkdirSync(folder,{recursive:true})
 fs.writeFileSync(plan+'/supabase/config.toml','project_id = "'+tag+'"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n',{flag:'wx'})
 for(const r of all.slice(0,39))fs.writeFileSync(folder+'/'+r.name,sources[r.pos-1],{flag:'wx'})
 save('map',all)
 for(const c of [list,dry]){const a=await cli(c);console.log(a.exit,a.out.slice(0,250),a.err.slice(-350));save(c===list?'list0':'dry0',a);ok.equal(a.exit,0)}
})()
module.exports={cli,folder,save,push,dry,list}
