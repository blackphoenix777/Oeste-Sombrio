const fs=require('fs'),path=require('path'),ok=require('assert/strict'),cp=require('child_process'),sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const L=process.cwd(),root=process.env.PLAT02_ROOT,k=process.argv[2]
ok.equal(path.basename(L),'oeste-dep03-f0c736')
const [ref,version]=({candidate:['9a2b600','91.3.11'],repeat:['9a2b600','91.3.11'],next:['9a2b600','91.3.12'],a:['v1.4.8','91.3.8'],b:['v1.4.9','91.3.9'],c:['v1.4.10','91.3.10']})[k]
const git=(...args)=>cp.execFileSync('git',args,{cwd:root,maxBuffer:45e6})
const files=git('-c','core.quotepath=false','ls-tree','-r','--name-only',ref,'dist','src-tauri','package.json','package-lock.json').toString().trim().split('\n')
const data=cp.execFileSync('git',['cat-file','--batch'],{cwd:root,input:files.map(f=>ref+':'+f+'\n').join(''),maxBuffer:60e6})
const dir=k+'/src-tauri',read=f=>fs.readFileSync(f,'utf8'),write=(p,b)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b)}
const id='org.oestelab.dep03f0c736',prod='OesteDEP03f0c736'
const meta={ref:git('rev-parse',ref+'^{commit}').toString().trim(),dist:git('rev-parse',ref+':dist').toString().trim(),version,files:{},config:{id,prod},transport:{}}
const key=read('lab.key.pub').trim()
let pos=0
for(const f of files){
 const e=data.indexOf(10,pos),size=+data.subarray(pos,e).toString().split(' ')[2]
 let b=data.subarray(e+1,e+1+size);pos=e+2+size
 ok(Number.isInteger(size),f); const original=sha(b)
 if(f==='dist/js/supabaseConfig.js')b=Buffer.from('import { OS } from "./app.js";\nOS.SUPABASE_URL="http://127.0.0.1:18494";\nOS.SUPABASE_ANON_KEY="dep03-synthetic-anonymous";\n')
 if(f==='src-tauri/tauri.conf.json'){
 const t=JSON.parse(b);ok(t.plugins.updater.pubkey!==key)
 Object.assign(t,{identifier:id,productName:prod,mainBinaryName:prod,version})
 t.app.windows[0].title=prod
 t.plugins.updater.pubkey=key;t.plugins.updater.endpoints=['https://127.0.0.1:18493/latest.json']
 t.bundle.publisher='OesteLabF0c736'
 t.bundle.windows={webviewInstallMode:{type:'skip'},nsis:{installMode:'currentUser'}}
 t.app.security.csp="default-src 'self' data: blob: asset: http://asset.localhost; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' ipc: http://ipc.localhost http://127.0.0.1:18494 ws://127.0.0.1:18494; object-src 'none'; frame-src 'none'"
 b=Buffer.from(JSON.stringify(t,null,2));meta.config.csp=t.app.security.csp
 }
 if(f==='src-tauri/Cargo.toml'||f==='src-tauri/Cargo.lock'){
 const s=b.toString(),p=s.replace(/(name = "app"\r?\nversion = ")[^"]+/,(_,a)=>a+version)
 ok.notEqual(p,s);b=Buffer.from(p)
 }
 ok(!b.includes('jxxhdqoyblykqiiyptsp')&&!b.includes('github.com/blackphoenix777/Oeste-Sombrio/releases/latest'))
 write(k+'/'+f,b);meta.files[f]=[original,sha(b)]
}
write(dir+'/.cargo/config.toml','paths = ["F:/oeste-dep03-f0c736/labtools/updater"]\n[net]\noffline = true\n')
for(const f of ['lab.key.pub','local.crt','labtools/updater/src/updater.rs'])meta.transport[f]=sha(fs.readFileSync(f))
write('art/'+k+'.json',JSON.stringify(meta,null,2))
console.log(k,files.length,version,meta.dist)
