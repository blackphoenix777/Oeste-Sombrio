'use strict'
// Read-only verification when run without --collect. Only collect in the lab.
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict'),cp=require('node:child_process')
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const dir=__dirname,read=f=>fs.readFileSync(path.join(dir,f)),json=f=>JSON.parse(read(f))
const base='937c20ddaefaf0af2f95d837176ec3cd007999c8'
const pins=['e2cf0dfa80e4c70c95638b05c991330d30cad54f8e04c7424518e98e62f00074','fff68ee1cc16b0124c4d4e9d0ca69e6c0516a6cf33aa3a23d21c5908a5f77a33']
for(const [i,n] of ['a','b'].entries()){
 const f='tests/plat02/final-04'+n+'/evidence.json'
 ok.equal(sha(fs.readFileSync(f)),pins[i])
 ok.equal(sha(cp.execFileSync('git',['show',base+':'+f])),pins[i])
}
const scripts=['zip.ps1','tools.ps1','inputs.cjs','env.ps1','tls.ps1','pair.cjs','validate.cjs','gate.ps1','driver.cjs','probe.js','visible.js','uninstall.ps1','cleanup.ps1','evidence.cjs']
const files=Object.fromEntries(scripts.map(f=>[f,sha(read(f).toString().replaceAll('\r\n','\n'))]))
function collect(){
 const id=path.basename(dir)
 ok(/^os4b-[0-9a-f]{12}$/.test(id)&&read('owner').toString()===id)
 const packs=json('packs.json')
 const timeline=read('timeline.ndjson').toString().trim().split('\n').map(JSON.parse)
 const first=json('before.json'),end=json('cleaned.json'),removed=json('uninstalled.json')
 const all=timeline.filter(x=>x.event==='sample'),inventory=json('backup.json')
 const backup=inventory.map(a=>({count:a.length,bytes:a.reduce((r,f)=>r+f.size,0),aggregate:sha(JSON.stringify(a))}))
 const ref=timeline.find(x=>x.event==='backup')
 ok.deepEqual(ref.aggregates,backup.map(b=>b.aggregate))
 const trace=[]
 for(const r of timeline){
  if(r.event==='sample'||r.event==='closed')continue
  if(r.event==='gate'){
   ok(r.sessionOwner)
   ok.deepEqual(r.inv.official,first.inv.official)
   for(const k of Object.keys(first.inv.views))ok.deepEqual(first.inv.views[k].official,r.inv.views[k].official)
   if(!r.apps.length)continue
   ok.equal(r.apps.length,1)
   const p=packs.find(p=>p.v===r.stage)
   ok(p&&r.binary===p.exe&&r.browser)
   trace.push({utc:r.utc,ms:r.ms,event:'instance',...r.apps[0],browser:r.browser,binary:r.binary})
   continue
  }
  if(r.event==='ui'&&'progress' in r&&r.progress!==0&&r.progress!==r.total)continue
  if(r.event==='offer')delete r.detail
  trace.push(r)
 }
 const asset=packs[1].files[0]
 const transfers=timeline.filter(x=>x.event==='served'&&x.kind==='package').map(x=>{
  const progress=timeline.filter(y=>y.event==='ui'&&y.phase===x.phase&&'progress' in y)
  ok(progress.length>2&&progress.every((r,i)=>r.total===asset.size&&(!i||r.progress>=progress[i-1].progress)))
  return {phase:x.phase,points:progress.length,received:progress.at(-1).progress}
 })
 const steps=Object.fromEntries(Array.from({length:8},(_,i)=>['B'+(i+1),'APROVADO']))
 const a=JSON.parse(fs.readFileSync('tests/plat02/final-04a/evidence.json'))
 const tools={cli:'2.12.4',native:a.cli.nativeSHA256,plugin:'2.14.1',...a.tools,
  zip:'download HTTPS 302 / 200',zipBytes:2363925,zipSHA1:'db14f8af2ea346b786c6ae19343f61aaf5e09b8e',
  makensis:sha(read('nsis-3.13/makensis.exe')),dll:sha(read('checkun/nsis_tauri_utils.dll')),npmOffline:13,cargoOffline:317}
 const data={stage:'FINAL-04B retomada',base,pins,id,inputs:a.sources.sha256OfInputs,files,tools,
  packs,backup,transfers,sampling:{samples:all.length,minFreeMiB:Math.min(...all.map(r=>r.free)),intervalMs:300},
  first,installed:json('installed.json'),updated:timeline.find(x=>x.event==='gate'&&x.stage==='1.4.12'),
  removed,end,trace,steps,variants:{genericCache:'REPROVADO',manualUpdate:'NÃO EXECUTADO',offeredRestart:'NÃO EXECUTADO',
   manualRecovery:'NÃO EXECUTADO',nsisBExitCode:'INCONCLUSIVO',historical:'NÃO EXECUTADO'}}
 const raw=JSON.stringify(data,null,2)+'\n'
 ok(!/Users[\\/]|S-1-5-|BEGIN .*KEY|[?&]sig=|password|pubkey/i.test(raw))
 fs.writeFileSync(path.join(dir,'evidence.json'),raw,{flag:'wx'})
}
if(process.argv[2]==='--collect')collect()
const d=json('evidence.json')
ok.equal(d.base,base)
ok.deepEqual(d.files,files)
ok.deepEqual(d.pins,pins)
const rows=e=>d.trace.filter(x=>x.event===e)
const one=e=>{const a=rows(e);ok.equal(a.length,1,e);return a[0]}
const [a,b]=d.packs
ok.equal(a.publicHash,b.publicHash)
for(const p of d.packs)ok.equal(p.verify,'Update::verify OK '+p.v)
ok.equal(d.installed.binary,a.exe)
ok.equal(d.updated.binary,b.exe)
ok.deepEqual(d.first.inv,d.end.after.inv)
ok(d.end.noListeners&&d.end.registryRemoved&&d.end.removedTrees===4&&!d.end.after.wv.length)
ok.equal(d.removed.exit,0)
ok.equal(d.updated.uninstaller,d.removed.uninstaller)
ok(rows('runtime').every(x=>!x.external))
ok(rows('classifier').every(x=>x.eligible===(x.version===a.v?b.v:'current')))
ok.deepEqual(rows('blocked').map(r=>r.code),['LOCAL_SAVE','STASH_PENDING','STASH_PROFILE','STASH_PENDING'])
ok.equal(one('move').moves,1)
ok.deepEqual(one('other').pending,[one('move').op])
ok.deepEqual(one('bad').pending,one('other').pending)
ok.equal(one('other').receipts,0)
ok(!one('author').pending.length&&one('author').block==='safe')
ok.equal(rows('ui').filter(x=>x.movement).length,1)
ok.equal(rows('ui').filter(x=>x.receipt===one('move').op).length,2)
ok.equal(one('recovery-ok').event,'recovery-ok')
ok.deepEqual(one('backup').aggregates,d.backup.map(r=>r.aggregate))
ok.deepEqual(d.transfers.map(t=>t.phase),['quota','pending','other','author-pending','positive'])
ok(d.transfers.every(x=>x.received===b.files[0].size))
ok(rows('served').every(x=>x.hash===b.files[x.kind==='package'?0:2].sha256))
ok.deepEqual(rows('ui').filter(x=>x.handoff&&x.denied).map(x=>x.phase),['positive'])
const chain=rows('watch').filter(x=>x.hash)
ok.deepEqual(chain.map(x=>x.hash),[a.exe,b.files[0].sha256,b.exe])
ok(chain.every(x=>x.owner)&&chain[1].update&&chain[1].restart&&chain[1].marker&&chain[2].marker)
ok.equal(chain[1].parent,chain[0].pid)
ok.equal(chain[2].parent,chain[1].pid)
ok(one('receipt-A').matches&&one('reopened').pid===chain[2].pid)
ok(rows('screen').some(x=>x.status.status==='A nova versão está aberta.'&&x.version===b.v))
const profile=name=>rows('profile').find(r=>r.phase===name)
ok.deepEqual(profile('seed').disk,profile('restored').disk)
ok.deepEqual(profile('reconciled').disk,profile('continuity').disk)
ok.equal(profile('readback').disk.notes,'edição posterior')
ok(rows('profile').every(r=>r.ui.draft===one('visible').draft&&r.ui.author))
ok(one('visible').visible&&one('visible').name&&one('visible').notes&&one('accounts').denied)
one('finished')
console.log('FINAL-04B OK',d.id,d.sampling,sha(read('evidence.json')))
