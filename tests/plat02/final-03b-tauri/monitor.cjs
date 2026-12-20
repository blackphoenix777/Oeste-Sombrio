'use strict'
const execFile=require('node:util').promisify(require('node:child_process').execFile)
const assert=require('node:assert/strict')
exports.measure=async function measure(){
 const start=Math.round(performance.now()),at=new Date().toISOString()
 const r=await execFile('pwsh.exe',['-NoProfile','-NonInteractive','-Command',
  '$ErrorActionPreference="Stop";Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory -OperationTimeoutSec 4 | Select-Object AvailableMBytes,PercentCommittedBytesInUse,PagesPersec | ConvertTo-Json -Compress'],
  {timeout:6000,windowsHide:true,encoding:'utf8'})
 const m=JSON.parse(r.stdout),a=m.AvailableMBytes,b=m.PercentCommittedBytesInUse
 assert(Number.isFinite(a)&&Number.isFinite(b))
 return [at,a,b,m.PagesPersec,null,start,Math.round(performance.now()-start)]
}
exports.record=function record(name){
 const fs=require('fs'),path=require('path')
 assert(/^\d\d-[a-z0-9-]+$/.test(name))
 const base=path.join(__dirname,'retomada')
 if(!fs.existsSync(base))fs.mkdirSync(base)
 assert(!fs.lstatSync(base).isSymbolicLink())
 const dir=path.join(base,name)
 fs.mkdirSync(dir)
 return (obj,part)=>{
  assert(!fs.lstatSync(dir).isSymbolicLink())
  const dest=part?path.join(dir,'passo-'+Number(part)):dir
  if(part)fs.mkdirSync(dest)
  const data=JSON.stringify(obj)
  assert(!/eyJ[\w-]{20,}\.|PRIVATE KEY|@example|Bearer |[A-Z]:\\\\Users|password/i.test(data))
  fs.writeFileSync(path.join(dest,'evidencia.json'),data+'\n',{flag:'wx'})
 }
}
exports.clock=()=>[new Date().toISOString(),Math.round(performance.now())]
