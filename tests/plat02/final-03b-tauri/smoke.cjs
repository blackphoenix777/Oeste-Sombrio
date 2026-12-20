'use strict'
// Diagnóstico do perfil e do laço de eventos, sem servidor de domínio.
const ok=require('node:assert/strict'),{randomUUID}=require('node:crypto')
const {launch,validate}=require('./native.cjs')
const sleep=require('node:timers/promises').setTimeout
const {record,measure}=require('./monitor.cjs')
const writeReport=record(process.argv[3])
;(async()=>{
 const id=process.argv[2],{info}=validate(id),report={build:info,maxGapMs:0,dialogs:[]}
 const marker={id:randomUUID(),value:randomUUID()}
 report.samples=[await measure()]
 const ui=await require('./server.cjs')({user:{},report,alive:()=>false},info,{})
 let last=performance.now(),tick=0
 let sample,problem
 const sampler=setInterval(()=>{
  if(!sample&&!problem)sample=measure().then(row=>{
   report.samples.push(row)
   const last=report.samples.slice(-3)
   if(last.length===3)ok(!last.every(x=>x[1]<768)&&!last.every(x=>x[2]>95))
  }).catch(e=>{problem=e}).finally(()=>{sample=null})
 },5000)
 const beat=setInterval(()=>{
  const now=performance.now()
  report.maxGapMs=Math.max(report.maxGapMs,Math.round(now-last));last=now;tick++
 },250)
 try{
  for(const write of [true,false]){
   if(problem)throw problem
   const native=await launch(id,report,ui)
   try{
    ok(await ui.probe('qa-marker',null,{...marker,write}))
    if(!write){report.markerReturned=true;continue}
    await native.narrow()
    const point=await ui.probe('locate','#login-username')
    ok(point.hit&&await native.control('click',point.x,point.y))
    await sleep(300)
    ok.equal((await ui.probe('info')).focus,'login-username')
    ok(ui.events.some(e=>e[0]==='click'))
    for(const key of [27,13]){
     const decision=ui.probe('test-confirm')
     await sleep(600)
     const via=await native.control('dialog',key)
     const result=await decision
     report.dialogs.push({via,result})
     ok.equal(via,'uia');ok.equal(result,key===13)
    }
   }finally{await native.stop()}
  }
  ok.notEqual(report.boots[0].pid,report.boots[1].pid)
  ok(!report.httpNative.length&&!report.transportErrors.length)
  ok(!problem)
  report.done=true
 }finally{
  clearInterval(sampler);await sample
  clearInterval(beat);report.ticks=tick
  await ui.close()
  if(problem)report.done=false
  writeReport(report)
  console.log(report.done,report.samples.length,report.maxGapMs,report.boots.map(x=>[x.pid,x.exit,x.spawnMs]))
  if(problem)throw problem
 }
})().catch(e=>{console.error(e.name,e.stack?.match(/[\w-]+\.cjs:\d+/g));process.exitCode=1})
