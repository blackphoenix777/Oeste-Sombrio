const fs=require('fs'),path=require('path'),ok=require('assert/strict'),cp=require('child_process')
const {verify,root,file,tag,db}=require('./env.cjs')
verify('db');ok.equal(path.basename(process.cwd()),tag)
const src=n=>file('tests/plat02/'+n)
const put=(f,v)=>fs.writeFileSync(f+'.cjs',v)
const e=n=>src('e2e/'+n+'.txt')
if(process.argv[2]==='build'){
 require('./montar.cjs')
 const c=src('c/montar.cjs').replace("['run','stage','rtNeg']","['run','rtNeg']").replace("path.join(__dirname,name+'.txt')","path.join(root,'tests/plat02/c',name+'.txt')")
 put('generate',c);require('./generate.cjs')
 const flow=src('a2/flow.cjs')
 const fixture=flow.slice(0,flow.indexOf('\nawait setup()'))+'\n'
 for(const n of ['server09','positivo','attack09'])put(n,(n==='server09'?fixture.replace("dinheiro:'800'","dinheiro:'800',downtimeDays:0.5,'downtime-days':'0.5'"):fixture)+src((n==='positivo'?'cc/':'ret01/')+n+'.txt'))
 for(const n of ['server09','positivo','attack09','aim','reload2','money','flow3']){
 const raw=fs.readFileSync(n+'.cjs','utf8')
 put(n,raw.replace("insert into auth.users(id) values($1)","insert into auth.users(id,email) values($1,$1::uuid::text||'@example.org')".replaceAll("'","\\'")))
 }
 for(const n of ['cas','extra','old','work','regimes','stale','fault','second'])put('ui-'+n,e('base')+e(n)+e('fim'))
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,maxBuffer:20e6})
 const paths=git('ls-tree','-r','--name-only','v1.4.10','dist/index.html','dist/style.css','dist/js').toString().trim().split('\n').filter(p=>!p.toLowerCase().includes('supabaseconfig'))
 ok(paths.length>10)
 for(const p of paths){
 ok(/^dist\/(index.html|style.css|js\/[\w./-]+)$/.test(p)&&!p.includes('..'))
 fs.mkdirSync('old/'+path.dirname(p),{recursive:true})
 fs.writeFileSync('old/'+p,git('show','v1.4.10:'+p))
 }
 console.log('histórico web',paths.length)
}else{
 const cases=process.argv.slice(2)
 const log=fs.existsSync('suite.json')?require('./suite.json'):[]
 for(const test of cases){
 const [cmd,...args]=test.split(':')
 const start=new Date(),r=cp.spawnSync(process.execPath,[cmd+'.cjs',...(args.length?args:[cmd])],{encoding:'utf8',windowsHide:true,timeout:180000})
 const output=(r.stdout+' '+r.stderr).replace(/[a-f\d-]{30,}|[\w.-]{38,}|[\w.-]+@[\w.-]+/gi,'…').trim()
 console.log(test,r.status,output.slice(-460))
 log.push({test,start,ms:Date.now()-start,exit:r.status})
 fs.writeFileSync('suite.json',JSON.stringify(log,null,2))
 if(r.status!==0)process.exit(1)
 }
}
