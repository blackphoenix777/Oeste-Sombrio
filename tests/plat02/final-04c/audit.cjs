'use strict'
// Read Git objects and the archived reports only. No SQL execution or release commands.
const fs=require('node:fs'),ok=require('node:assert/strict')
const git=(...args)=>require('node:child_process').execFileSync('git',args,{maxBuffer:8*1024**2})
const id=(ref)=>git('rev-parse',ref).toString().trim()
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const lf=b=>Buffer.from(b.toString().replaceAll('\r\n','\n'))
const live=file=>{
 const blob=git('show','HEAD:'+file)
 ok(lf(fs.readFileSync(file)).equals(blob),file)
 return blob
}
const dir='database/plat02-stash/',test='tests/plat02/'
const base='715a9bbe488e3482477a51d9ecd8868cdc691b6a',fix='2cc99132aa8e5014666e37c114d8475b9c0083f2'
ok.equal(id(fix+'^'),base)
ok.equal(id(base+'^'),'937c20ddaefaf0af2f95d837176ec3cd007999c8')
ok.equal(git('diff','--name-only',base,fix).toString().trim(),'dist/js/main.js')
ok.equal(id('HEAD:dist'),id(fix+':dist'))
const prior=test+'final-04b-retomada/evidence.json'
const prev=sha(git('show',base+':'+prior))
ok.equal(prev,'c214b58a5cc71390c5fcc8d1489226b9a295f63a0c767947b7b59c3f72fa80f7')
ok.equal(sha(fs.readFileSync(prior)),prev)
const table=file=>{
 const [head,...lines]=live(file).toString().trimEnd().split('\n')
 const names=head.split('\t')
 return lines.map((line,i)=>{
  const values=line.split('\t')
  ok.equal(names.length,values.length)
  ok.equal(+values[0],i+1)
  return Object.fromEntries(names.map((k,j)=>[k,values[j]]))
 })
}
const hist=table(dir+'12-migracoes.tsv'),map=table(dir+'14-mapa-migracoes.tsv')
const com=table('database/com22a-privacidade-privilegios/18-migracoes-consolidadas.tsv')
const official=git('ls-files','supabase/migrations').toString().trim().split('\n')
ok.deepEqual([official.length,hist.length,com.length,map.length],[39,39,39,45])
const tree=id('HEAD:supabase/migrations'),candidates=id('HEAD:'+dir+'migracoes-candidatas')
ok.equal(tree,'58cebb071ae983dd8aec703192e025487041c472')
ok.equal(candidates,'3a50daf684b994be7cfd83fc19da56db7e91eb3c')
ok.equal(sha(live(dir+'14-mapa-migracoes.tsv')),'46342fffaff265629cfd251ec06be740a730dc25f3a72007be28dc59154461b6')
const names=[],units=[]
for(const [i,row] of map.entries()){
 const file=row.origem,raw=live(file)
 ok.equal(row.timestamp,row.operacional.split('_')[0])
 if(i)ok(row.timestamp>map[i-1].timestamp)
 ok.equal(row.saida,'0')
 const check=(buf,size,digest)=>{ok.equal(buf.length,+size,file);ok.equal(sha(buf),digest,file)}
 check(raw,row.bytes_original,row.sha256_original)
 let op=raw
 if(i<39){
  const h=hist[i],c=com[i]
  ok.equal(file,official[i])
  ok.equal(file,h.arquivo)
  ok.equal(file,'supabase/migrations/'+c.local)
  ok.equal(c.conciliado,row.operacional)
  ok.equal(id('HEAD:'+file),c.git_blob_sha1)
  check(raw,h.bytes,h.sha256_blob)
  check(raw,c.bytes,c.sha256_blob_lf)
  if(c.local!==c.conciliado)names.push(i+1)
 }else{
  ok(file.startsWith(dir+'migracoes-candidatas/'))
  const text=raw.toString()
  for(const re of [/^begin;$/gm,/^commit;$/gm])ok.equal(text.match(re)?.length,1)
  op=Buffer.from(text.replace(/^begin;$/m,'').replace(/^commit;$/m,''))
  const add=(buf,n,s)=>Buffer.concat([buf.subarray(0,n),Buffer.from(s),buf.subarray(n)])
  ok(add(add(op,+row.begin_offset,'begin;'),+row.commit_offset_restaurado,'commit;').equals(raw))
  units.push({position:i+1,file,source:sha(raw),operational:sha(op)})
 }
 check(op,row.bytes_operacional,row.sha256_operacional)
}
ok.deepEqual(names,[20,21,22,23,24,25,26,27,28])
const sources=JSON.parse(live(test+'final-03a-2/ensaio-2.json')).sources
const corrections=['final-02/revisao.sql','final-03a-1/guarda.sql'].map((file,i)=>{
 const hash=sha(live(dir+file))
 ok.equal(hash,i?sources.guard:sources.revision)
 return {file,hash,blob:id('HEAD:'+dir+file)}
})
for(const stage of ['final-03a-2','final-03b-tauri']){
 ok(live(test+stage+'/cases.cjs').toString().match(/await q\('begin'\)\s+await q\(candidate\)\s+await q\(sql\)\s+await q\('commit'\)/))
}
const conf='src-tauri/tauri.conf.json',config=JSON.parse(live(conf))
const tags=['v1.4.9','v1.4.10'].map(tag=>{
 const c=JSON.parse(git('show',tag+':'+conf))
 ok.equal(config.plugins.updater.pubkey,c.plugins.updater.pubkey)
 ok.equal(c.identifier,config.identifier)
 ok.equal(c.version,tag.slice(1))
 return {tag,commit:id(tag+'^{}'),signedVersionRequired:c.plugins.updater.requireSignedVersion===true}
})
ok.equal(config.version,'1.4.10')
ok(config.plugins.updater.requireSignedVersion&&config.bundle.createUpdaterArtifacts)
const lock=JSON.parse(live('package-lock.json'))
for(const pkg of ['cli','cli-win32-x64-msvc'])ok.equal(lock.packages['node_modules/@tauri-apps/'+pkg].version,'2.12.4')
const marker='database/com16-fadiga-dano/BLOQUEIO-PUBLICACAO'
const workflow=live('.github/workflows/release.yml').toString()
ok(workflow.includes(marker)&&workflow.indexOf('-SkipPublish')>0&&workflow.indexOf('-WorkflowDraft')>workflow.indexOf('-SkipPublish'))
ok(live('scripts/build-release.ps1').toString().includes('--verify-tag --draft'))
console.log(JSON.stringify({base,fix,previousEvidence:prev,mainLF:sha(live('dist/js/main.js')),tree,candidates,official:official.length,names,units,corrections,tags,com16Marker:fs.existsSync(marker)},null,2))
