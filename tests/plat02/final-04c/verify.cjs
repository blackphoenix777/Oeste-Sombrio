'use strict'
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const exec=require('node:child_process').execFileSync
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8')
const json=file=>JSON.parse(read(file))
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const evidence=json('evidence.json'),audit=json('audit.json')
for(const [file,digest] of Object.entries(evidence.lf))ok.equal(hash(read(file).replaceAll('\r\n','\n')),digest,file)
ok.deepEqual(JSON.parse(exec(process.execPath,[path.join(__dirname,'audit.cjs')])),audit)
for(const [file,ref,expected] of [['before.json',audit.base,false],['after.json',audit.fix,true]]){
 const a=json(file)
 const blob=exec('git',['show',ref+':dist/js/main.js'])
 ok.equal(hash(blob.toString().replaceAll('\n','\r\n')),a.main)
 ok.deepEqual(a.errors,[])
 ok.equal(a.external,0)
 ok.deepEqual(a.starts.map(x=>x.label),['seed','cacheOnly'])
 for(const x of a.starts){
  ok.equal(x.files+x.drafts,0)
  ok.equal(x.timer,false)
  ok.equal(x.equal,expected)
  ok.equal(x.beforeHash===x.afterHash,expected)
  const first=x.trace[0],event=x.trace.find(t=>t.kind==='input')
  ok(first.kind==='beforeModules'&&first.nome&&first.notas)
  ok(!event.trusted&&event.field==='equipamentos'&&event.bubbles===!expected)
  ok(event.source[0].startsWith('main.js:'))
  const writes=x.trace.filter(t=>['setItem','removeItem','schedule','fire'].includes(t.kind))
  if(expected)ok.deepEqual(writes,[])
  else{
   ok.deepEqual(writes.map(t=>t.kind),['schedule','fire','setItem'])
   ok(writes[0].ms>=event.ms&&writes[1].ms>=writes[0].ms+390&&writes[2].ms>=writes[1].ms)
   ok.equal(writes[2].source[0],'storage.js:1027')
   ok.equal(writes[2].nome+writes[2].notas,'')
  }
 }
 ok(a.edit.some(t=>t.kind==='input'&&t.trusted&&t.field==='notas'))
 ok(a.edit.some(t=>t.kind==='setItem'&&t.notas===a.starts[1].trace[0].notas))
 ok.equal(a.checks.length,expected?15:0)
}
console.log('OK: fontes, mapas, eventos, duas perdas anteriores e duas preservações após a correção')
