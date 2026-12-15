const fs=require('fs'), path=require('path'),ok=require('assert/strict'),cp=require('child_process')
const lab=process.cwd(),root=process.env.PLAT02_ROOT
ok.equal(path.basename(lab),'plat02dep-7a6dfc12')
process.chdir(root)
const {report,hash,sources,git}=require(lab+'/ver12.cjs')
const rev=(r)=>git('rev-parse',r).toString().trim()
const dir='database/plat02-stash/', base='55184a53f8616084119716e11e96fbebee24b03d'
const refs={main:'8a82f38fddc10b550ce53809fe8339ae7e0f6c51','HEAD:dist':'8951c9b285e6545872a37019480775ca6515942b','HEAD:supabase/migrations':report.tree,'HEAD:database/plat02-stash/migracoes-candidatas':'3a50daf684b994be7cfd83fc19da56db7e91eb3c',[base+'^']:'9a2b600a688b8b5c767605546a31b344ccc904b4',[base+'^^{tree}']:'f14ffa881696b4a103495aec329216c9ecee3380'}
for(let [k,v] of Object.entries(refs))ok.equal(rev(k),v)
ok.equal(git('branch','--show-current').toString().trim(),'feature/plat02-stash-backend')
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n')
let docs={},refsRead={}
for(const id of ['12','13']){
 const lines=read(dir+id+'-manifesto-sha256.tsv').trim().split('\n').slice(1).map(l=>l.split('\t'))
 const data=cp.execFileSync('git',['cat-file','--batch'],{input:lines.map(l=>base+':'+l[2]+'\n').join(''),maxBuffer:100e6})
 let i=0
 for(const [sha,len,file] of lines){
  const e=data.indexOf(10,i);ok(data.subarray(i,e).toString().endsWith(' blob '+len),file)
  const b=data.subarray(e+1,e+1+Number(len));i=e+2+Number(len)
  ok.equal(hash(b),sha,file)
  if(/^database\/plat02-stash\/(0[1-9]|1[0-3])-.+\.(md|tsv|json)$/.test(file)){
   const s=b.toString()
   refsRead[file]={sha,lines:s.split('\n').length,sections:file.endsWith('json')?Object.keys(JSON.parse(s)):s.split('\n').filter(l=>/^## /.test(l))}
  }
 }
 docs[id]=lines.length
}
const map=read('database/com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv').trim().split('\n').slice(1).map(l=>l.split('\t'))
ok.equal(map.length,39)
let all=report.official.concat(report.proposals).map((r,i)=>{
 ok(read(dir+'13-manifesto-sha256.tsv').includes([r.sha,r.bytes,r.file].join('\t')))
 if(i<39){const [pos,old,n,sha,size]=map[i];ok.deepEqual([+pos,old,sha,+size],[i+1,path.basename(r.file),r.sha,r.bytes])}
 return {...r,pos:i+1,name:map[i]?.[2]}
})
ok.equal(all.filter(r=>r.name&&path.basename(r.file)!==r.name).length,9)
process.chdir(lab)
fs.writeFileSync('refs.json',JSON.stringify({base,refs,docs,refsRead,checks:report.docs,bootstrap:report.recovered}))
if(require.main===module)console.log(docs,refs,Object.keys(refsRead).length)
module.exports={all,sources,hash}
