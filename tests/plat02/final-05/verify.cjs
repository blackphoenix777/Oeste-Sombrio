'use strict'
// Conferência inteiramente offline. Não aciona a CLI, o Docker ou a instalação.
const ok=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const H=b=>crypto.createHash('sha256').update(b).digest('hex')
require('./plan.cjs')
const e=require('./evidence.json'),{capture:c,assessment:b,restore:r,qa:q}=e
for(const [f,h] of Object.entries(e.scripts)){
 const body=fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
 // O script ensaiado tinha um espaço em uma linha em branco. Conferir os dois formatos.
 if(f==='compare.cjs'&&H(body)!==h){
  const lines=body.split('\n')
  ok.equal(lines[55],'')
  lines[55]=' '
  ok.equal(H(lines.join('\n')),h)
 }else ok.equal(H(body),h)
}
ok.equal(H(fs.readFileSync('database/plat02-stash/final-05/manifest.json')),e.manifest)
ok.equal(e.ref,'jxxhdqoyblykqiiyptsp')
ok.equal(e.base,'258a9bc3d094dcd298802f009177614046bd6407')
ok(b.a.tls&&b.a.prim&&b.a.ro==='on'&&b.a.pg==='17.12'&&b.a.deps===11&&b.checks.length===11)
ok([c.history,r.history,b.a.history].every(h=>h==='cbc9d4556b06e86405adece5b121c8adab319371677fa71339da9030505aca6b'))
ok(b.signal&&!b.sheetsPublished&&b.publications.length===9&&b.com22===8&&b.rls&&b.partial===0&&b.unvalidated===0)
for(const k of ['combat','deliveries','reloads','scopes','reactions','profile_orphans','member_orphans','sheet_orphans','unlinked','duplicates','custody','tokens','prior_stash'])ok.equal(b.a[k],0)
ok.equal(c.verified,2)
ok(c.objects===b.a.objects&&r.storage.count===c.objects&&b.a.buckets===c.buckets&&r.database.tables===c.tables&&r.database.rows===c.rows)
ok(r.complete&&r.clean&&r.peak<=2&&r.database.diff.length===0)
ok.deepEqual(r.before,r.after)
for(const key of ['rights','bodies','policy','realtime','links'])ok.deepEqual(r[key],[0,0])
for(const key of ['acl','pol','seqstate','seq','defaults','event','idx'])ok.deepEqual(r.comparison[key],[0,0])
ok(q.identityFree&&q.noElevation&&q.session&&q.verify==='Update::verify OK '+q.v&&q.installedHash===q.exe)
const only=event=>q.timeline.filter(v=>v.event===event)
ok.equal(only('finished').length,1)
ok.equal(only('process').filter(v=>v.tag==='NSIS-A'&&v.exit===0).length,1)
ok(only('runtime').every(s=>s.external===0))
const saved=only('cache'),after=only('survived'),[edit]=only('auto-edit')
ok(after.length===2&&new Set(after.map(x=>x.pid)).size===2&&saved.length===2&&saved[0].hash!==saved[1].hash)
ok(after.every((v,i)=>v.delay>edit.debounce&&v.hash===saved[i].hash))
ok(edit.waited>edit.debounce&&edit.debounce===400)
ok(q.profiles.length===3&&q.profiles.every(p=>p.author&&p.cache&&p.linked&&p.field&&p.draftHash===q.profiles[0].draftHash&&p.files[1]===q.profiles[0].files[1]))
ok(q.profiles[1].files[0]!==q.profiles[2].files[0])
ok(q.uninstall.exit===0&&q.cleanup.noListeners&&q.cleanup.inventoryEqual&&q.cleanup.registry)
console.log('FINAL-05 OK',c.tables,c.rows,c.objects,q.v,H(fs.readFileSync(path.join(__dirname,'evidence.json'))))
