'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),ok=require('node:assert/strict')
const source=__dirname, file=f=>path.join(source,f),read=f=>fs.readFileSync(file(f),'utf8'),json=f=>JSON.parse(read(f))
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const id=path.basename(source)
ok(/^os4b-[a-f0-9]{12}$/.test(id)&&read('owner')===id)
const [stamp,attempt,final]=process.argv.slice(2)
ok(/^prod-plat02-[a-f0-9]{12}$/.test(stamp)&&[attempt,final].every(k=>/^os05-[a-f0-9]{16}$/.test(k)))
const capture=json(stamp+'.json'),assessment=json('assessment.json'),first=json(attempt+'.json'),restore=json(final+'.json')
ok(first.clean&&restore.clean&&restore.complete)
const events=read('timeline.ndjson').trim().split(/\r?\n/).map(x=>JSON.parse(x))
const list=n=>events.filter(r=>r.event===n)
const [{v,before,ms,pid,inputs,publicHash,receipt,files,verify,exe,offset,bytes,nsi}]=json('packs.json')
const initial=json('prebuild.json'),installed=json('installed.json'),removed=json('uninstalled.json'),end=json('cleaned.json')
ok(removed.exit===0&&removed.uninstaller===installed.uninstaller&&installed.binary===exe)
ok(end.inventoryEqual&&end.noListeners&&end.registryRemoved&&end.removedTrees===2)
ok.deepEqual(initial,end.after.inv)
const timeline=events.filter(e=>['process','runtime','cache','survived','auto-edit','open-file','finished'].includes(e.event))
const profiles=list('profile').map(r=>({phase:r.phase,cache:r.ui.cacheMatches,author:r.ui.author,linked:r.ui.linked,field:r.ui.field,draftHash:hash(r.ui.draft),files:r.disk.hashes}))
ok(profiles.every(r=>r.author&&r.cache&&r.field&&r.linked&&r.draftHash===profiles[0].draftHash&&r.files[1]===profiles[0].files[1]))
ok(list('runtime').every(r=>!r.external))
const scripts=Object.fromEntries(['qa.cjs','plan.cjs','read.cjs','catalog.cjs','capture.cjs','assessment.cjs','local.cjs','recover.cjs','compare.cjs','collect.cjs'].map(f=>[f,hash(read(f).replaceAll('\r\n','\n'))]))
const generated=Object.fromEntries(['inputs.cjs','tools.ps1','env.ps1','tls.ps1','pair.cjs','validate.cjs','gate.ps1','driver.cjs','probe.js','uninstall.ps1','cleanup.ps1'].map(f=>[f,hash(read(f).replaceAll('\r\n','\n'))]))
const qa={id,cacheFix:'2cc99132aa8e5014666e37c114d8475b9c0083f2',sourceCount:196,sourceSHA:'7fed711f8312cc3314863524aeff795c3d2d8bbf27ec66a45fc6acf372919827',
 toolchain:{tauri:'2.12.4',updater:'2.14.1',nsis:'3.13',zip:'ba63dffc4410ee89193e1cb5a41989991bd77c61068da17e3156d136b7b0b3d8',webview:initial.webview},
 v,before,ms,pid,inputs,publicHash,receipt,files,verify,exe,offset,bytes,nsi,installed:installed.utc,installedHash:installed.binary,
 perUser:true,noElevation:initial.nonElevated,session:installed.sessionOwner,identityFree:!Object.values(initial.qa).some(Boolean),timeline,profiles,
 incidents:list('incident').map(({utc,phase,line})=>({utc,phase,line})),uninstall:{utc:removed.utc,pid:removed.pid,exit:removed.exit,ms:removed.ms,hash:removed.uninstaller},
 cleanup:{utc:end.after.utc,noListeners:end.noListeners,ports:end.ports.length,profiles:end.removedTrees,registry:end.registryRemoved,inventoryEqual:end.inventoryEqual}}
const evidence={base:'258a9bc3d094dcd298802f009177614046bd6407',scripts,generated,service:'Oeste Sombrio',ref:'jxxhdqoyblykqiiyptsp',controlPlane:'ACTIVE_HEALTHY',cli:'3.4.0',exe:'8a8c5c9f630881ac2dc943236e3aa905d7336bd0e4ed3a978bad08d3def8c7aa',
 manifest:hash(fs.readFileSync('database/plat02-stash/final-05/manifest.json')),capture,assessment,firstRestore:{start:first.start,ms:first.ms,rows:first.database.rows,diff:first.database.diff,clean:first.clean},restore,qa}
const data=JSON.stringify(evidence,null,2)+'\n'
ok(!/(?:[a-z]:[\\/]|@example|eyJ[\w-]{18}|postgres(?:ql)?:\/\/|\b[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\b|sb_secret_|sbp_[a-z0-9]{20})/i.test(data))
fs.writeFileSync(file('evidence.json'),data,{flag:'wx'})
console.log(hash(data),evidence.manifest,qa.before,qa.cleanup.utc,qa.timeline.length)
