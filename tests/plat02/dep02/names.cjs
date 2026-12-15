const {cli,folder,save}=require('./cli.cjs'),fs=require('fs'),ok=require('assert/strict'),path=require('path')
const {all,sources,hash}=require('./verify.cjs')
;(async()=>{
 let prev='20261214112618'
 for(const [j,s] of ['a_stash','a2_inventario','b_integracao','b2_continuidade','c_correcoes','ret01_pericias'].entries()){
  const r=all[j+39]
  const a=await cli('migration new dep02_'+s)
  save('name'+r.pos,a);ok.equal(a.exit,0,a.err)
  const [name]=fs.readdirSync(folder).filter(n=>n.endsWith('_dep02_'+s+'.sql'))
  const stamp=name.slice(0,14);ok(stamp>prev);prev=stamp
  ok.equal(fs.statSync(folder+'/'+name).size,0)
  fs.writeFileSync(folder+'/'+name,sources[j+39])
  ok.equal(hash(fs.readFileSync(folder+'/'+name)),r.sha)
  console.log(name);r.name=name
  await new Promise(res=>setTimeout(res,1100))
 }
 save('map',all)
 await require('./stage.cjs').checkPlan(39,6,'all')
 for(const r of all.slice(40))fs.renameSync(folder+'/'+r.name,'hold/'+r.name)
 await require('./stage.cjs').checkPlan(39,1,'onlyA')
})()
