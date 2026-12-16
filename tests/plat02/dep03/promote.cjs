const fs=require('fs'),ok=require('assert/strict'),{hash,file,db,tag}=require('./env.cjs')
ok.equal(tag,'dep03db-f0c736')
const {folder,save}=require('./cli.cjs'),map=require('./map.json')
const rows=file('database/plat02-stash/14-mapa-migracoes.tsv').trim().split('\n').slice(1).map(l=>l.split('\t'))
ok.equal(rows.length,45)
for(let i=0;i<45;i++){
 const [n,f,name,,size,sha,len,op]=rows[i],r=map[i]
 ok.deepEqual([r.file,r.sha,r.pos],[f,sha,+n])
 if(i<39){ok.equal(r.name,name);continue}
 const s=file(f)
 ok.equal(hash(s),sha)
 const v=s.replace(/^begin;$/m,'').replace(/^commit;$/m,'')
 ok.equal(hash(v),op);ok.equal(Buffer.byteLength(v),+len)
 Object.assign(r,{name,op})
 if(!fs.existsSync('hold/'+name)&&!fs.existsSync(folder+'/'+name))fs.writeFileSync('hold/'+name,v,{flag:'wx'})
}
save('map',map)
const orig=fs.readFileSync('stage.cjs','utf8')
const runner=orig.replace('ok(Object.values(post.summary.adh).every(v=>v===0))',`ok.deepEqual(post.summary.adh,{...pre.summary.adh,stash_controle:0})
 for(const k of Object.keys(pre.data).filter(k=>/mesas_6b_ativo|mesas_com18/.test(k)))ok.deepEqual(pre.data[k],post.data[k])`)
ok.notEqual(orig,runner)
fs.writeFileSync('stage3.cjs',runner)
const {snap,migrate,checkPlan,audit}=require('./stage3.cjs')
;(async()=>{
 const x=await db()
 try{
 const pre=await snap(x);const n=pre.summary.n;ok(n>=39&&n<=45);ok.equal(pre.summary.history,rows[n-1][20])
 const add=r=>fs.renameSync('hold/'+r.name,folder+'/'+r.name)
 map.slice(n).forEach(add)
 await checkPlan(n,45-n,'six'+n)
 for(const r of map.slice(n))fs.renameSync(folder+'/'+r.name,'hold/'+r.name)
 for(let i=n+1;i<=45;i++){
 add(map[i-1]);await migrate(x,i,'step')
 ok.equal(require('./step'+i+'.json').after.history,rows[i-1][20])
 }
 await checkPlan(45,0,'end')
 save('migration',{before:require('./step40.json').before,after:(await snap(x)).summary,checked:map.map(({name,op,sha})=>[name,op||sha])})
 audit(45)
 }finally{await x.end()}
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1})
