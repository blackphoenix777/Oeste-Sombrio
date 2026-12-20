'use strict'
const assert=require('assert/strict')
const evidence=require('./evidence.json')
for (const mode of ['cancel','manifestRedirect','hop','assetRedirect','foreign','slow']){
 const rows=evidence.cases.filter(x=>x.mode===mode)
 assert.equal(rows.length,1)
 const {network,audit}=rows[0]
 assert.equal(network[0],'manifest')
 if(mode==='slow'){
  assert.deepEqual(network,['manifest','asset'])
  assert.deepEqual(audit,['called','verified','inert'])
 }else if(network.some(dest=>dest.startsWith('other'))||audit.length){
  console.error('D03.7 REPROVADO',mode,network,audit)
  process.exitCode=1
 }
}
