'use strict'
// Run inside the private folder after a clean, successful lab.
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const lab=__dirname
ok(/^os4e-[a-f0-9]{12}$/.test(path.basename(lab))&&fs.readFileSync(path.join(lab,'owner'),'utf8')===path.basename(lab))
const n=Number(process.argv[2])
ok(Number.isSafeInteger(n)&&n>0)
const reports=Array.from({length:n},(_,i)=>JSON.parse(fs.readFileSync(path.join(lab,'run'+(i+1)+'.json'))))
for(const r of reports){
 ok(r.clean&&r.peak<=2)
 ok.deepEqual(r.before,r.after)
 ok.deepEqual(r.before.counts,reports[0].before.counts)
 for(const i of [0,2,3])ok.equal(r.before.groups[i],reports[0].before.groups[i])
}
const a=reports.pop()
ok(a.complete&&a.recovery.equal&&!a.failure)
const file=path.join(lab,'plan/supabase/migrations',a.compound.file)
ok.equal(hash(fs.readFileSync(file)),a.compound.sha)
const sources={}
for(const name of ['lab','base','snapshot','restore','migration','faults','flow','routes','verify','collect']){
 sources[name+'.cjs']=hash(fs.readFileSync(path.join(lab,name+'.cjs'),'utf8').replaceAll('\r\n','\n'))
}
const aBridge=a.before.bridge
const attempts=reports.map(r=>({start:r.start,end:r.end,networkChanged:r.before.bridge!==aBridge,stage:r.recovery?.failure?'restore39':r.failure?.stage,code:r.failure?.code,site:r.failure?.site,clean:r.clean,peak:r.peak,checks:r.failures?.map(f=>f.found),recovery:r.recovery?.failure,drift:r.recovery?.drift?.map(x=>x.length)}))
const {ids,network,run,ports,restart,...proof}=a
const data=JSON.stringify({stage:'FINAL-04E',head:'6ab10892c3c46da118ae0e736249215ae9804d5f',sources,attempts,...proof},null,2)+'\n'
ok(!/(?:[a-z]:[\\/]|@example|eyJ[\w-]{18}|postgres(?:ql)?:\/\/|\b[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\b)/i.test(data))
fs.writeFileSync(path.join(lab,'evidence.json'),data,{flag:'wx'})
fs.copyFileSync(file,path.join(lab,'revisao-guarda.sql'),fs.constants.COPYFILE_EXCL)
console.log(hash(data),a.compound.sha)
