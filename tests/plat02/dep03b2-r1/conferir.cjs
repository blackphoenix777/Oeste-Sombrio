const fs=require('fs'),ok=require('node:assert/strict'),cp=require('child_process')
const sha=b=>require('crypto').createHash('sha256').update(b).digest('hex')
const git=(...a)=>cp.execFileSync('git',a,{maxBuffer:50e6})
const str=(...a)=>git(...a).toString().trim()
const rev='33daddce5a57fae61a5eace170d271a3bbdda0f3',p='database/plat02-stash/',m=p+'19-manifesto-sha256.tsv'
const file=f=>fs.readFileSync(p+f,'utf8').replaceAll('\r\n','\n')
const data=file('19-evidencias.json'),e=JSON.parse(data),a=e.replay||e.componente
ok(!/Bearer |eyJ[a-zA-Z0-9_-]{16}|postgres:\/\/|@example[.]org|password|access_token|refresh_token|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(data))
const stages=file('14-mapa-migracoes.tsv').trim().split('\n').slice(1).map(l=>l.split('\t'))
ok.equal(a.linha.length,45)
a.linha.forEach(([i,n,start,ms,exit,history,unit,services],j)=>{
 const b=stages[j]
 ok.deepEqual([i,n,exit,history,unit],[j+1,b[2],0,b[20],b[13]])
 if(i>=40)ok(services.includes('4/4 parados'))
})
ok.deepEqual(a.fundacao.map(r=>r.status),Array(10).fill('APROVADO'))
const priv=a[e.replay?'privilegios-fim':'privilegios-instalado']
ok.equal(priv.report.filter(r=>r[3]).length,27)
ok.equal(priv.report.length,80)
ok(priv.report.every(r=>r[1]==='leitura pura'?r[3]:!r.slice(2,6).some(Boolean)))
ok.equal(priv.state.fase,'fechado')
ok.deepEqual([priv.state.ingressos,priv.state.passagens,priv.state.objetos,a.sessoes.final,a.matched.same],['0','0','0',0,true])
ok.equal(priv.pubs.filter(p=>p.pubname==='supabase_realtime').length,9)
ok(!priv.pubs.some(p=>p.tablename==='fichas'))
ok.equal(priv.direct.length,0)
ok.equal(a.encerramento.state.length,6)
for(const [name,h] of Object.entries(a.installed19.hashes))ok.equal(sha(file('experimentais-dep03b2-r1/'+name)),h)
const dom=Object.fromEntries(a.dominio19),obj=Object.fromEntries(a.objetos19||[])
ok.equal(dom['RET 0–10–9 perda e repetição'],200)
ok.equal(dom['sinal após retirada'].neg.events.length,0)
ok.equal(dom['sinal após retirada'].pos.events.length,1)
if(e.replay){
ok.equal(obj['arquivos e metadados finais'],0)
for(let n=1;n<=15;n++){
 const s='S'+String(n).padStart(2,'0')
 ok(Object.keys(obj).some(k=>k.includes(s)),s)
}
console.log('DB1',a.fundacao.length,'regressões',a['checks18-regressao'].length,a['extra18-regressao'].length,'registros',a.dominio19.length,a.regimes19.length,a.objetos19.length)
}else{
 ok.equal(e.replay,null)
 ok.equal(a.files,0)
 ok.equal(a.final17.fase,'fechado')
 ok.equal(a.final17.passagens,'0')
 ok.equal(a.final17.objetos,'0')
 ok.equal(a.dominio19.at(-1)[0],'domínio fechado')
 ok.equal(a.anterior.checks.length,68)
 ok.equal(a.anterior.extra.length,15)
 ok.equal(e.parecer,'NO-GO')
 console.log('Apenas componentes. DB1',a.fundacao.length,'domínio',a.dominio19.length)
}
if(process.argv.includes('--manifesto')){
 const files=str('diff','--name-only',rev,'HEAD').split('\n').filter(f=>f!==m).sort()
 ok(files.every(f=>f.startsWith(p+'19-')||f.startsWith(p+'experimentais-dep03b2-r1/')||f.startsWith('tests/plat02/dep03b2-r1/')))
 const index=files.map(f=>{const c=str('log','-1','--format=%H','--',f);const b=git('show',c+':'+f);ok(b.equals(git('show','HEAD:'+f)));return [sha(b),b.length,f,c].join('\t')})
 const txt=['sha256\tbytes\tarquivo\tcommit_local',...index].join('\n')+'\n'
 if(process.argv.includes('--gerar'))fs.writeFileSync(m,txt,{flag:'wx'})
 else ok.equal(git('show','HEAD:'+m).toString(),txt)
 console.log(files.length,sha(txt))
}
