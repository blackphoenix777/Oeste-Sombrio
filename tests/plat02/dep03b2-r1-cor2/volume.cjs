'use strict'
// Programa isolado de leitura para o volume sintético. Sem listagem na saída.
// Recebe layout previamente qualificado por imagem. Qualquer outra forma é inconclusiva.
const fs=require('node:fs'),path=require('node:path').posix
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const [tenant,bucket,key,version]=process.argv.slice(1)
assert(/^[a-z0-9_-]{1,64}$/.test(tenant))
assert(['character-portraits','mesa-maps'].includes(bucket))
assert(/^(?:cor21\/[a-f0-9-]{36}\/|[a-f0-9-]{36}\/(?:mapas\/[a-f0-9-]{36}\/)?)[a-z0-9_-]+\.(png|gif|jpg|jpeg|webp)$/.test(key))
assert(version==='-'||/^[a-zA-Z0-9_-]{1,128}$/.test(version))
const root='/var/lib/storage'
assert.equal(fs.realpathSync(root),root)
const dir=path.join(root,tenant,bucket,key)
let entries=0,seen=0
function inspect(p,depth){
 assert(depth<=9&&++seen<=4096)
 const stat=fs.lstatSync(p)
 assert(!stat.isSymbolicLink())
 if(stat.isDirectory()){
  for(const name of fs.readdirSync(p))inspect(path.join(p,name),depth+1)
  return
 }
 assert(stat.isFile())
 if(p===dir||p.startsWith(dir+'/')){
  entries++
  if(version==='-')return
  assert.equal(p,path.join(dir,version))
  assert(stat.size>0&&stat.size<=42*1024*1024)
  const data=fs.readFileSync(p)
  assert.equal(data.length,stat.size)
  console.log(stat.size,createHash('sha256').update(data).digest('hex'))
 }
}
assert(fs.statSync(root).isDirectory())
inspect(root,0)
if(version==='-'){assert.equal(entries,0);console.log('AUSENTE')}
else assert.equal(entries,1)
