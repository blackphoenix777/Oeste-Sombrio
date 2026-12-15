const fs=require('fs'),ok=require('assert/strict'),{hash}=require('./env.cjs')
const {save,folder}=require('./cli.cjs'),map=require('./map.json')
const p=require('./orig40.json')
ok(p.exit&&p.pre.catalog!==p.post.catalog&&p.post.n===39)
for(const r of map.slice(39)){
 const f='hold/'+r.name
 const s=fs.readFileSync(f,'utf8')
 ok.equal(hash(s),r.sha)
 ok.equal(s.match(/^begin;$/gm)?.length,1);ok.equal(s.match(/^commit;$/gm)?.length,1)
 const t=s.replace(/^begin;$/m,'').replace(/^commit;$/m,'')
 const i=s.indexOf('\nbegin;')+1,j=s.lastIndexOf('\ncommit;')+1
 const add=(v,k,z)=>v.slice(0,k)+z+v.slice(k)
 ok.equal(hash(add(add(t,i,'begin;'),j,'commit;')),r.sha)
 ok(t.includes('set local search_path')&&t.includes('lock_timeout')&&t.includes("'3s'"))
 r.inverse={beginByte:Buffer.byteLength(s.slice(0,i)),commitByteAfterBegin:Buffer.byteLength(s.slice(0,j))}
 r.op=hash(t);r.size=Buffer.byteLength(t)
 fs.writeFileSync(f,t)
}
save('map',map)
