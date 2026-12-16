const {read,sha,L}=require('./distribute.cjs'),fs=require('fs'),crypto=require('crypto'),ok=require('assert/strict')
const raw=s=>Buffer.from(Buffer.from(s.toString().trim(),'base64').toString().split(/\r?\n/)[1],'base64')
const pub=raw(read('lab.key.pub'))
const key=crypto.createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),pub.subarray(10)]),type:'spki',format:'der'})
const verify=(b,s)=>{
 const t=raw(s)
 ok.equal(t.subarray(0,2).toString(),'ED')
 return t.subarray(2,10).equals(pub.subarray(2,10))&&crypto.verify(null,crypto.createHash('blake2b512').update(b).digest(),key,t.subarray(10))
}
const report={}
for(const k of ['candidate','repeat','a','b','c','next']){
 const f='art/'+k
 if(!fs.existsSync(L+f+'.bin'))continue
 const extracted=require('child_process').execFileSync('C:/Program Files/7-Zip/7z.exe',['e','-so',L+f+'.exe','OesteDEP03f0c736.exe'],{maxBuffer:80e6,windowsHide:true})
 const packed=read(f+'.bin')
 ok.equal(extracted.length,packed.length)
 const diff=[]
 for(let i=0;i<packed.length;i++)if(extracted[i]!==packed[i])diff.push([i,packed[i],extracted[i]])
 ok(diff.length<100)
 const m=JSON.parse(read(f+'.json')),r=report[k]={...m,files:undefined,bundleDiff:diff,nsis:sha(extracted),n:Object.keys(m.files).length,delta:{},artifacts:{}}
 for(const [p,[original,expected]] of Object.entries(m.files)){
 const actual=sha(read(k+'/'+p))
 if(original!==expected||expected!==actual)r.delta[p]={original,expected,actual}
 if(p.startsWith('dist/'))ok.equal(actual,expected)
 }
 for(const ext of ['bin','exe','msi']){
 const file=f+'.'+ext;if(!fs.existsSync(L+file))continue
 const b=read(file),meta=r.artifacts[ext]={bytes:b.length,sha256:sha(b)}
 if(ext!=='msi'){
 const pe=b.readUInt32LE(60)
 ok.equal(b.readUInt16LE(pe),0x4550)
 meta.machine=b.readUInt16LE(pe+4).toString(16)
 meta.timestamp=b.readUInt32LE(pe+8)
 meta.certificateSize=b.readUInt32LE(pe+24+(b.readUInt16LE(pe+24)===523?112:96)+36)
 }
 if(ext==='bin'){
 const findings=['jxxhdqoyblykqiiyptsp','Oeste-Sombrio/releases/latest','PRIVATE KEY-----',read('lab.key').toString().trim(),read('other.key').toString().trim()].map(v=>b.includes(v))
 meta.flags=findings;meta.local=b.includes('127.0.0.1:18493')
 ok(findings.every(v=>!v))
 }else{
 const s=read(file+'.sig')
 meta.signature=sha(s)
 meta.valid=verify(b,s);ok(meta.valid)
 b[b.length-10]^=1;meta.changedValid=verify(b,s);ok(!meta.changedValid)
 }
 }
}
fs.writeFileSync(L+'integrity.json',JSON.stringify(report,null,2))
console.log(Object.keys(report),Object.values(report).map(o=>[o.version,o.nsis,o.bundleDiff.length,o.artifacts.bin.local]))
