const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict'),crypto=require('node:crypto'),cp=require('node:child_process')
const lab=__dirname, out=path.join(lab,'clean'),sha=b=>crypto.createHash('sha256').update(b).digest('hex')
ok.equal(fs.readFileSync(path.join(lab,'owner'),'utf8'),path.basename(lab))
const check=process.argv[2]==='--check'
const git=(...args)=>cp.execFileSync('git',args)
const reference=JSON.parse(fs.readFileSync('tests/plat02/final-04a/evidence.json'))
const list=git('ls-tree','-r','-z','HEAD','--','dist','src-tauri','package.json','package-lock.json','.github/workflows/release.yml','scripts/build-release.ps1','scripts/verify-release.rs','scripts/release.cjs').toString().split('\0').filter(Boolean)
ok.equal(list.length,196)
const all={}
let crlf=0
for(const record of list){
 const [meta,f]=record.split('\t'),source=fs.readFileSync(f)
 const oid=meta.split(' ')[2],blob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
 if(blob(source)!==oid){ok.equal(blob(Buffer.from(source.toString().replaceAll('\r\n','\n'))),oid,f);crlf++}
 const dest=path.join(out,f)
 if(!check){
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.copyFileSync(f,dest,fs.constants.COPYFILE_EXCL)
 }
 ok(fs.readFileSync(dest).equals(source),f)
 all[f]=sha(source)
}
ok.equal(sha(JSON.stringify(all)),reference.sources.sha256OfInputs)
console.log(sha(JSON.stringify(all)),crlf)
if(check)return
const cache=require('C:/Program Files/nodejs/node_modules/npm/node_modules/cacache')
;(async()=>{
 for(const [n,p] of Object.entries(JSON.parse(fs.readFileSync('package-lock.json')).packages)){
 if(!n||p.os&&!p.os.includes('win32')||p.cpu&&!p.cpu.includes('x64')) continue
 ok(p.resolved.startsWith('https://registry.npmjs.org/'))
 const k='make-fetch-happen:request-cache:'+p.resolved
 const r=await cache.get(path.join(process.env.LOCALAPPDATA,'npm-cache/_cacache'),k)
 ok.equal('sha512-'+crypto.createHash('sha512').update(r.data).digest('base64'),p.integrity)
 await cache.put(path.join(lab,'cache/_cacache'),k,r.data,{metadata:r.metadata,integrity:p.integrity})
 }
})()
