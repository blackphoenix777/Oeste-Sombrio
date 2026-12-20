'use strict'
// Only the anonymous public updater route. Never print errors, headers, URLs or bodies.
const {run,record,config,hash}=require('./check.cjs')
const https=require('node:https')
const start='https://github.com/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json'
const edge='release-assets.githubusercontent.com',platform='windows-x86_64-nsis'
const chain={manifest:[]},report={hops:[]}
function stop(code){throw Object.assign(new Error(),{safe:code})}
function request(url,method,row){
 return new Promise((resolve,reject)=>{
  const fail=code=>reject({safe:code})
  const req=https.request(url,{agent:false,method,rejectUnauthorized:true,minVersion:'TLSv1.2',
    signal:AbortSignal.timeout(15000),maxHeaderSize:32768,
    headers:{Accept:method==='GET'?'application/json':'*/*','Accept-Encoding':'identity','User-Agent':'Oeste-Channel-QA'}},res=>{
   row.status=res.statusCode
   res.on('error',()=>fail('response interrupted'))
   if(row.status>=300&&row.status<400){
    const next=res.headers.location
    res.destroy()
    return resolve({next})
   }
   if(row.status!==200){res.destroy();return fail('HTTP status')}
   if(method==='HEAD'){
    const length=Number(res.headers['content-length'])
    if(Number.isSafeInteger(length)&&length>0)row.length=length
    res.destroy()
    return resolve({})
   }
   if(Number(res.headers['content-length'])>65536){res.destroy();return fail('manifest too large')}
   const parts=[]
   let size=0
   res.on('data',chunk=>{
    size+=chunk.length
    if(size>65536){fail('manifest too large');res.destroy()}
    else parts.push(chunk)
   })
   res.on('end',()=>res.complete?resolve({bytes:Buffer.concat(parts)}):fail('incomplete'))
  })
  req.on('error',e=>fail(['ENOTFOUND','ETIMEDOUT','ECONNRESET','ECONNREFUSED','ABORT_ERR','EAI_AGAIN',
   'UNABLE_TO_VERIFY_LEAF_SIGNATURE','CERT_HAS_EXPIRED','SELF_SIGNED_CERT_IN_CHAIN'].includes(e.code)?e.code:'TLS or transport'))
  req.end()
 })
}
async function visit(kind,first){
 const method=kind==='manifest'?'GET':'HEAD'
 let url=new URL(first),from=0
 for(let i=0;i<4;i++){
  chain[kind].push({url:url.href,from})
  const allowed=run('qa::policy',chain)===true
  const cdn=url.hostname===edge
  const host=cdn||url.hostname==='github.com'?url.hostname:'other'
  const row={utc:new Date().toISOString(),method,host,from,
   path:allowed?(cdn?'/github-production-release-asset/1454462930/<uuid>':url.pathname):'<withheld>',
   allowed,reason:!allowed?'policy denied':cdn?'repository object and exact attachment':
    kind==='package'?'tag, version and NSIS asset':i?'tag and latest.json':'configured endpoint'}
  report.hops.push(row)
  if(!allowed)stop(from&&from!==302?'only 302 accepted':'blocked before connection')
  const {next,bytes}=await request(url,method,row)
  if(row.status===200)return bytes
  if(!next)stop('missing Location')
  url=new URL(next,url)
  from=row.status
 }
 stop('hop limit')
}
async function main(){
 if(process.argv[3]!=='--public-read-only'||config.endpoints.length!==1||config.endpoints[0]!==start)stop('endpoint or mode')
 const bytes=await visit('manifest',start)
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
 report.manifestSHA256=hash(bytes)
 if(typeof data.version!=='string'||!/^\d{1,12}\.\d{1,12}\.\d{1,12}$/.test(data.version))stop('version')
 chain.version=report.version=data.version
 if(!data.platforms||Object.keys(data.platforms).length!==1||!Object.hasOwn(data.platforms,platform))stop('platform')
 const entry=data.platforms[platform]
 if(typeof entry.signature!=='string'||!entry.signature.trim()||typeof entry.url!=='string')stop('asset fields')
 report.platform=platform
 report.signatureSHA256=hash(entry.signature)
 chain.package=[]
 await visit('package',entry.url)
 report.status='GET manifest and HEAD package complete'
}
main().catch(e=>{report.status=e.safe||'invalid response or verifier failure';process.exitCode=1})
 .finally(()=>record('channel.json',report))
