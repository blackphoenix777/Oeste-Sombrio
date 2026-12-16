const fs=require('fs'),{file,tag,verify}=require('./env.cjs')
require('assert/strict').equal(tag,'plat02db1-74d9a1')
verify('db')
const e=n=>file('tests/plat02/e2e/'+n+'.txt')
for(const name of process.argv.slice(2)){
 if(!/^[a-z0-9]+$/.test(name))throw Error('nome')
 fs.writeFileSync(name+'.cjs',e('base')+'\n'+file('tests/plat02/dep03b1/'+name+'.txt')+'\n'+e('fim'))
}
