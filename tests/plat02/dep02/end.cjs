const {verify,D,id}=require('./env.cjs'),fs=require('fs'),ok=require('assert/strict')
verify('rest')
const raw=fs.readFileSync('clean.cjs','utf8')
const patched=raw.replace("const write=()=>",`
 const obs={op:'GET /',utc:new Date(),status:(await fetch('http://127.0.0.1:56383/')).status,signal:list[3].Config.StopSignal||'SIGTERM (default)',running:list[3].State.Running}
 ok.equal(obs.status,200)
 const write=()=>`).replace('{state,counts,at','{state,counts,obs,at')
.replace("D('stop','--timeout'", "state[i].requested=new Date(); D('stop','--timeout'")
.replace('state[i].stop=t.FinishedAt',`state[i].stop=t.FinishedAt
  if(i===3){
   obs.oom=t.OOMKilled
   const r=require('child_process').spawnSync('docker',['--context','desktop-linux','logs','--timestamps','--tail','40',uid],{encoding:'utf8'})
   obs.lines=(r.stdout+'\\n'+r.stderr).split('\\n').filter(Boolean).slice(-12).map(l=>[l.slice(0,30),l.includes('GET / HTTP')?'GET /':l.match(/(shut[td]ing down|SIGTERM|terminated|stopping|(?:received |terminating due to )?signal(?: [A-Za-z0-9]+)?|schema cache|listening|database connection|graceful|exiting|server started)/i)?.[0]||'omitida'])
  }`)
fs.writeFileSync('finish.cjs',patched)
require('./finish.cjs')
