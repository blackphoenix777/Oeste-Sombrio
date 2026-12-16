const fs=require('fs'),ok=require('assert/strict'),cp=require('child_process'),hash=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const git=(...a)=>cp.execFileSync('git',a,{maxBuffer:150e6}),str=(...a)=>git(...a).toString().trim()
const d='database/plat02-stash/',base='a05b77a0eba627693f26ead780a999966f39fc0f',refs={main:'8a82f38fddc10b550ce53809fe8339ae7e0f6c51','HEAD:supabase/migrations':'58cebb071ae983dd8aec703192e025487041c472','HEAD:database/plat02-stash/migracoes-candidatas':'3a50daf684b994be7cfd83fc19da56db7e91eb3c','HEAD:dist':'8951c9b285e6545872a37019480775ca6515942b','HEAD:src-tauri':'aefc54c6e8d0dcd90729f2a28272937421e0c365','v1.4.10^{commit}':'b2dbc5a477c01cb8d430b6358686b8b4e7700048'}
ok.equal(str('branch','--show-current'),'feature/plat02-stash-backend')
for(let [ref,v] of Object.entries(refs))ok.equal(str('rev-parse',ref),v)
const checks=[]
for(const n of [12,13,14,15,16,17]){
 const m=git('show',base+':'+d+n+'-manifesto-sha256.tsv')
 const rows=m.toString().trim().split('\n').slice(1).map(l=>l.split('\t'))
 const b=cp.execFileSync('git',['cat-file','--batch'],{input:rows.map(([h,l,p,r])=>(r||(n<14?'55184a53f8616084119716e11e96fbebee24b03d':'277c456edc34656770fdbf860daa364492ac32a9'))+':'+p).join('\n')+'\n',maxBuffer:150e6})
 let off=0
 for(let [h,l,p] of rows){let end=b.indexOf(10,off);ok.equal(+b.subarray(off,end).toString().split(' ')[2],+l,p);ok.equal(hash(b.subarray(end+1,end+1+Number(l))),h,p);off=end+2+Number(l)}
 ok.equal(off,b.length);checks.push([n,rows.length,hash(m)])
}
ok.equal(checks.at(-1)[2],'52aa9b447b485b0e413b3a28b4bff29a7210a2192f2612a07190645ee781939a')
ok.equal(str('rev-parse',base+'^{commit}'),base)
const prev=str('diff','--name-only',base,'HEAD').split('\n').filter(Boolean)
ok(prev.every(p=>/^(database\/plat02-stash\/(18-|experimentais-dep03b2\/)|tests\/plat02\/dep03b2\/)/.test(p)))
console.log(checks)
const docs=str('ls-tree','-r','--name-only',base,'database','tests/plat02','tests/plat03').split('\n').filter(f=>/^database\/(plat02-stash|com18-|com21-|com22a-|plat03-|ret01-)|^tests\//.test(f)&&/\.(md|sql|json|tsv|txt|cjs|ps1|js)$/.test(f))
let stats={},dec=new Set(),rows=[]
for(let p of docs){let data=fs.readFileSync(p,'utf8'),k=p.split('/').slice(0,2).join('/');stats[k]??=[0,0];stats[k][0]++;stats[k][1]+=data.length
 if(p.endsWith('.json'))JSON.parse(data)
 for(const m of data.matchAll(/DEC-PLAT02-(\d\d)/g))dec.add(m[1])
 if(p.endsWith('17-inventario-escritores.tsv')) rows=data.trim().split('\n').slice(1).map(l=>l.split('\t'))
}
ok.equal(rows.length,933);ok(rows.every(r=>r.length===14));ok.equal(dec.size,15);console.log(stats)
