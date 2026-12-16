const {read,sha,L}=require('./distribute.cjs'),fs=require('fs'),ok=require('assert/strict')
const a=read('art/candidate.bin'),b=read('art/repeat.bin'),out={}
const sections=t=>{
 const h=t.readUInt32LE(60),base=h+24+t.readUInt16LE(h+20),n=t.readUInt16LE(h+6)
 let parts=[['headers',0,base+n*40]]
 for(let j=0;j<n;j++){
 const o=base+40*j,name=t.subarray(o,o+8).toString().split('\0')[0]
 const p=t.readUInt32LE(o+20),size=t.readUInt32LE(o+16)
 if(size)parts.push([name,p,p+size])
 }
 return parts
}
out.input=JSON.stringify(JSON.parse(read('art/candidate.json')).files)===JSON.stringify(JSON.parse(read('art/repeat.json')).files)
out.equal=a.equals(b);out.sizes=[a.length,b.length]
out.sections=[]
for(const [name,start,end] of sections(a)){
 const s=a.subarray(start,end),t=b.subarray(start,end)
 let changed=0,first=-1,last=-1
 for(let i=0;i<s.length;i++)if(s[i]!==t[i]){if(!changed)first=i+start;last=i+start;changed++}
 out.sections.push({name,start,end,changed,first,last,sha:[sha(s),sha(t)]})
}
const int=JSON.parse(read('integrity.json'))
out.timestamps=[int.candidate,int.repeat].map(r=>new Date(r.artifacts.bin.timestamp*1000))
out.rawTag=['candidate','repeat'].map(k=>{
 const pos=int[k].bundleDiff[0][0]
 return read('art/'+k+'.bin').subarray(pos,pos+3).toString()
})
out.inputs={}
for(const k of ['candidate','a','b','c']){
 const f=JSON.parse(read('art/'+k+'.json')).files
 const t=JSON.parse(read(k+'/src-tauri/capabilities/default.json'))
 out.inputs[k]={files:f,permissions:t.permissions}
}
console.log(out.input,out.sections.map(s=>[s.name,s.changed]),out.timestamps,out.rawTag)
fs.writeFileSync(L+'comparison.json',JSON.stringify(out,null,2))
