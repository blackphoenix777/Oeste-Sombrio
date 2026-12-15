const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const {verify,tag,root}=require('./env.cjs')
ok.equal(path.basename(process.cwd()),tag)
verify('db')
const src=rel=>fs.readFileSync(path.join(root,'tests/plat02',rel),'utf8').replaceAll('\r\n','\n')
const e=n=>src('e2e/'+n+'.txt')
for(const name of ['ret','rev','absent','security12','privacy12','com2112','objects12','boundary12']){
 const test=['ret','rev','absent'].includes(name)?e(name):fs.readFileSync(name+'.txt','utf8')
 fs.writeFileSync(name+'.cjs',e('base')+'\n'+test+'\n'+e('fim'))
}
fs.writeFileSync('gateway.cjs',src('e2e/gateway.cjs'))
fs.writeFileSync('rt.cjs',src('rt.cjs'))
