'use strict'
const {query,ref,H,root,cli}=require('./read.cjs'),{base,catalog,meta}=require('./catalog.cjs')
const ok=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process'),crypto=require('node:crypto')
const hist='cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b'
const stamp=process.argv[2]
ok(/^prod-plat02-[a-f0-9]{12}$/.test(stamp))
const paths=[path.join(process.env.LOCALAPPDATA,'OesteSombrio/backups',stamp),path.join('F:/',stamp)]
function dp(b,reverse=false){
 const code=`$ErrorActionPreference="Stop"; $s=[IO.MemoryStream]::new();[Console]::OpenStandardInput().CopyTo($s); $r=[Security.Cryptography.ProtectedData]::${reverse?'Unprotect':'Protect'}($s.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::OpenStandardOutput().Write($r,0,$r.Length)`
 const p=cp.spawnSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',code],{input:b,maxBuffer:96*1024*1024,timeout:45000,windowsHide:true})
 ok(p.status===0&&p.stdout.length>0)
 return p.stdout
}
function pathGuard(){
 for(const d of paths){
  ok(path.resolve(d).toLowerCase()===fs.realpathSync.native(d).toLowerCase())
  ok(!fs.lstatSync(d).isSymbolicLink())
  ok(fs.readFileSync(path.join(d,'owner'),'utf8')===stamp)
 }
}
function protect(name,b){
 pathGuard()
 ok(/^(db|objects|manifest)\.dpapi$/.test(name))
 const sealed=dp(b)
 for(const d of paths)fs.writeFileSync(path.join(d,name),sealed,{flag:'wx'})
 const spec={name,size:b.length,sha:H(b),cipher:H(sealed)}
 for(const d of paths)ok(open(d,spec).equals(b))
 return spec
}
function open(d,spec){
 pathGuard()
 ok(paths.includes(d)&&/^(db|objects|manifest)\.dpapi$/.test(spec.name))
 const file=path.join(d,spec.name)
 ok(!fs.lstatSync(file).isSymbolicLink())
 const b=fs.readFileSync(file)
 ok(H(b)===spec.cipher)
 const v=dp(b,true)
 ok(v.length===spec.size&&H(v)===spec.sha)
 return v
}
module.exports={paths,open,stamp}
if(require.main!==module)return
const started=new Date().toISOString(), t=performance.now()
pathGuard()
const tableList=query(base+" select fullname from r where relkind='r' and has_table_privilege(oid,'select') and not row_security_active(oid) order by fullname").map(x=>x.fullname)
ok(tableList.length===76&&tableList.every(x=>/^[a-z0-9_]+\.[a-z0-9_]+$/.test(x)))
const sub=tableList.map(name=>"select '"+name+"' k,coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text collate \"C\"),'[]'::jsonb) v from "+name.split('.').map(n=>'"'+n+'"').join('.')+" z").join(' union all ')
const sig="encode(sha256(convert_to(v::text,'UTF8')),'hex')"
const body=base+", content as materialized ("+sub+"), state as materialized (select "+meta+" as m,"+catalog+" as c, (select jsonb_object_agg(k,"+sig+") from content) h from cfg)"
function snapshot(){
 const rows=query(body+", doc as materialized (select jsonb_build_object('meta',m,'catalog',c,'hashes',h,'data',(select jsonb_object_agg(k,v) from content))::text str from state) select i,substr(str,i,24000) piece,encode(sha256(convert_to(str,'UTF8')),'hex') digest from doc cross join lateral generate_series(1,length(str),24000) i order by i")
 const buf=Buffer.from(rows.map(r=>r.piece).join(''))
 ok(H(buf)===rows[0].digest)
 return buf
}
const valid=m=>m.ro==='on'&&m.primary&&m.tls&&m.ref===ref&&m.pg==='17.12'&&m.history===hist&&m.locks==='2s'
function check(doc){
 const row=query(body+" select m,h,c from state")[0]
 ok(valid(row.m))
 const eq=require('node:util').isDeepStrictEqual
 const same=eq(doc.hashes,row.h)&&eq(doc.catalog,row.c)
 if(!same)console.error('drift groups',Object.keys(doc.catalog).filter(k=>!eq(doc.catalog[k],row.c[k])).length,'data',Object.keys(doc.hashes).filter(k=>doc.hashes[k]!==row.h[k]).length)
 ok(same)
 return row.m.utc
}
async function objects(doc){
 const buckets=doc.data['storage.buckets'],list=doc.data['storage.objects']
 const assets=[]
 let key
 if(list.some(x=>!buckets.find(b=>b.id===x.bucket_id)?.public)){
  // Credencial existente da API exclusivamente em memória para GET dos objetos privados.
  const a=cli(['projects','api-keys'])
  key=(Array.isArray(a)?a:a.data)?.find(k=>k.name==='service_role')?.api_key
  ok(key&&/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key)&&JSON.parse(Buffer.from(key.split('.')[1],'base64url')).ref===ref)
 }
 for(const o of list){
  const bucket=buckets.find(b=>b.id===o.bucket_id);ok(bucket)
  const parts=[bucket.id,...o.name.split('/')]
  ok(parts.every(x=>x&&x!=='.'&&x!=='..'&&!x.includes('\\')))
  const url='https://'+ref+'.supabase.co/storage/v1/object/'+(bucket.public?'public/':'authenticated/')+parts.map(encodeURIComponent).join('/')
  const etag=o.metadata.eTag.replaceAll('"','')
  const headers={'Accept-Encoding':'identity','If-Match':'"'+etag+'"'}
  if(!bucket.public)Object.assign(headers,{apikey:key,Authorization:'Bearer '+key})
  const res=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(18000)})
  if(res.status!==200)console.error('storage',res.status)
  ok(res.status===200)
  const b=Buffer.from(await res.arrayBuffer())
  ok(b.length===o.metadata.size&&res.headers.get('etag')?.replaceAll('"','')===etag)
  ok(crypto.createHash('md5').update(b).digest('hex')===etag)
  ok(res.headers.get('content-type')?.split(';')[0]===o.metadata.mimetype)
  assets.push({id:o.id,bucket:o.bucket_id,path:o.name,version:o.version,public:bucket.public,size:b.length,sha:H(b),bytes:b.toString('base64')})
 }
 return assets
}
;(async()=>{
 console.log('read',started)
 const resume=process.argv[3]
 let db,bytes
 if(resume){
  ok(/^[a-f0-9]{64}$/.test(resume))
  const sealed=fs.readFileSync(path.join(paths[0],'db.dpapi'))
  bytes=dp(sealed,true)
  ok(H(bytes)===resume)
  db={name:'db.dpapi',sha:resume,cipher:H(sealed),size:bytes.length}
  for(const d of paths)ok(open(d,db).equals(bytes))
 }else bytes=snapshot()
 const doc=JSON.parse(bytes)
 ok(valid(doc.meta)&&Object.keys(doc.data).length===76&&doc.catalog.relations.filter(r=>r.relkind==='r').length===76)
 console.log('snapshot',bytes.length,doc.meta.utc)
 if(!resume)db=protect('db.dpapi',bytes)
 console.log('db protected',db.sha)
 const files=await objects(doc)
 console.log('objects checked',files.length)
 const end=check(doc)
 const storage=protect('objects.dpapi',Buffer.from(JSON.stringify(files)))
 const manifest=protect('manifest.dpapi',Buffer.from(JSON.stringify({ref,stamp,db,storage,from:doc.meta.utc,to:end,files:files.map(({bytes,...r})=>r)})))
 const proof={stamp,started,from:doc.meta.utc,to:end,history:hist,tables:tableList.length,rows:Object.values(doc.data).reduce((n,r)=>n+r.length,0),data:H(JSON.stringify(doc.hashes)),catalog:H(JSON.stringify(doc.catalog)),buckets:doc.data['storage.buckets'].length,objects:files.length,private:files.filter(x=>!x.public).length,size:files.reduce((n,x)=>n+x.size,0),db,storage,manifest,verified:2,ms:Math.round(performance.now()-t),ended:new Date().toISOString()}
 fs.writeFileSync(path.join(root,stamp+'.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'})
 console.log(proof)
})()
