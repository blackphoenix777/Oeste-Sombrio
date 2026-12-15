const fs=require('fs')
const exec=require('node:child_process').execFileSync,git=(...args)=>exec('git',args,{maxBuffer:35e6})
const entry="cb7cca840dc5f11247d46aee0f9e2c9fcaf43a95",prefix="database/plat02-stash/"
const data=JSON.parse(fs.readFileSync(prefix+'11-estruturas.json'))
const crypto=require('crypto'),assert=require('node:assert/strict')
const hash=x=>crypto.createHash("sha256").update(x).digest("hex")
const check=(a,b)=>{if(a!==b)throw Error('divergencia de hashes')}
const root='database/plat02-stash/',cc='database/com22a-privacidade-privilegios/'
const cat=JSON.parse(fs.readFileSync(cc+'14-evidencias-f1-f2.json')).cat0.fn
const f1=fs.readFileSync("supabase/migrations/20261214025821_com22a_f1.sql","utf8").replaceAll('\r','')
const f2=fs.readFileSync("supabase/migrations/20261214025824_com22a_f2.sql","utf8").replaceAll('\r','')
check(hash(f1),'d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce')
check(hash(f2),'3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5')
const delta=" SET search_path TO 'pg_catalog', 'public', 'pg_temp'\n"
const recovered=[]
for(const {assinatura,definicao} of data.extracao.fontes){
 const c=data.metadados.contratos.find(t=>t.assinatura===assinatura)
 const ref=cat.find(t=>t.proname===c.proname)
 const body=definicao.split('AS $function$')[1].split('$function$')[0]
 check(hash(body),c.corpo);check(hash(body),ref.corpo);check(hash(definicao),c.ddl)
 if(!f1.includes(ref.ddl)||!f1.includes(ref.corpo))throw Error('guard')
 let original=definicao
 if(c.proname==='handle_new_user'||c.proname==='iniciar_nova_sessao_mesa'){
   const header=definicao.split("AS $function$")[0]
   check(header.split(delta).length,2)
   const pre=c.proname==='handle_new_user'?'':" SET search_path TO 'public', 'pg_temp'\n"
   original=header.replace(delta,pre)+definicao.slice(header.length)
   check(original.replace(pre+"AS $function$",delta+"AS $function$"),definicao)
 }
 check(hash(original),ref.ddl)
 recovered.push({original,crlf:(body.match(/\r\n/g)||[]).length,assinatura,bytes_corpo:Buffer.byteLength(body),bytes_ddl:Buffer.byteLength(definicao),bytes_anterior:Buffer.byteLength(original),sha256_anterior:hash(original)})
}
check(recovered.length,5)

const tree=git('rev-parse',entry+':supabase/migrations').toString().trim()
assert.equal(tree,'58cebb071ae983dd8aec703192e025487041c472')
const index=new Map()
function blobs(rev,names){
 let cache=index.get(rev)
 if(!cache){cache=new Map(git('ls-tree','-r',rev).toString().trim().split('\n').map(x=>{const [s,f]=x.split('\t');return [f,s.split(' ')[2]]}));index.set(rev,cache)}
 const ids=names.map(f=>{if(!cache.has(f))throw Error(f);return cache.get(f)})
 let a=exec('git',['cat-file','--batch'],{input:ids.join('\n')+'\n',maxBuffer:40e6}),i=0
 return names.map((f,j)=>{const e=a.indexOf(10,i),[id,type,n]=a.subarray(i,e).toString().split(' ');assert.equal(id,ids[j]);let b=a.subarray(e+1,e+1+Number(n));i=e+2+Number(n);return b})
}
let docs=[],proposals=[],manifests={}
for(let k of ['08','09','10','11','14','15','16']){
 const path=(+k<14?root:cc)+k+'-manifesto-sha256.tsv',rev=git('rev-parse',({ '08':'73b67ce','09':'2b376df','10':'dcaccb3' })[k]||entry).toString().trim()
 const mf=blobs(rev,[path])[0]
 const lines=mf.toString().trim().split('\n').slice(1).map(l=>l.split('\t'))
 const list=blobs(rev,lines.map(l=>l[2]))
 let dif=[]
 lines.forEach(([sha,size,f],i)=>{if(hash(list[i])!==sha||list[i].length!=size){const w=fs.readFileSync(f);if(f!=='tests/rls-table-isolation.sql'||hash(w)!==sha||w.length!=size||!list[i].equals(Buffer.from(w.toString().replaceAll('\r\n','\n'))))dif.push(f)}})
 if(dif.length)throw Error(k+': '+dif.join(','))
 manifests[k]=lines
 docs.push({path,rev,sha:hash(mf),n:lines.length})
}
const files=git('ls-tree','--name-only',entry+':supabase/migrations').toString().trim().split('\n').filter(f=>f.endsWith('.sql')).sort().map(f=>'supabase/migrations/'+f)
assert.equal(files.length,39)
const proposalsNames=['A-stash-coletivo','A2-inventario-pessoal','B-integracao','B2-continuidade-funcional','C-correcoes-integradas','RET01-pericias'].map(n=>root+'migracoes-candidatas/'+n+'.sql')
const all=[...files,...proposalsNames]
const sources=blobs(entry,all)
const official=[]
all.forEach((f,i)=>{
 const bytes=sources[i],sha=hash(bytes),disk=fs.readFileSync(f)
 if(hash(disk)!==sha && hash(disk.toString().replaceAll('\r\n','\n'))!==sha)throw Error('working '+f)
 let a={file:f,bytes:bytes.length,sha}
 if(i<39)official.push(a)
 else{assert(manifests['10'].some(l=>l[2]===f&&l[0]===sha),f);proposals.push(a)}
})
assert.deepEqual(files.slice(-4).map(n=>n.split('/').pop()),['20261213155349_com22a_a.sql','20261214025821_com22a_f1.sql','20261214025824_com22a_f2.sql','20261214112618_com22a_b.sql'])
const report={tree,docs,recovered:recovered.map(({original,...r})=>r),official,proposals}
if(require.main===module||!process.argv[1])console.log(JSON.stringify(report))
module.exports={data,cat,recovered,report,sources,hash,git}
