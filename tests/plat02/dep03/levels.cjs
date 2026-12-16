const {connect}=require('./client.cjs'),{sha,L}=require('./distribute.cjs'),fs=require('fs'),ok=require('assert/strict')
;(async()=>{
 const {b,p,v}=await connect()
 try{
 const phase=process.argv[2]
 const result=await p.evaluate(async phase=>{
 const u=await import('/js/rules/skill-progression.js')
 const rows=[],k='pericia-profissao'
 const capture=async (name,data)=>{
 if(phase==='write')await app.saveCharacterFile(name+'.json',data)
 const recovered=await app.loadCharacterFile(name+'.json')
 rows.push(recovered)
 }
 for(let i=0;i<=10;i++){
 const dice=u.levelToDice(i)
 const d={nome:'Nível '+i,tipo_ficha:'jogador'}
 for(const face of dice)d[k+'-'+face]=true
 if(i===10){d[k+'-d12-2']=true;d[k+'-ret01']=crypto.randomUUID()}
 await capture('level'+i,d)
 if(u.diceToLevel(u.skillDice(rows[i],k))!==i)throw Error('nível '+i)
 }
 for(const [i,legacy] of [{[k]:'d12'},{[k+'-d12']:'true'},{[k+'-d12']:true,[k+'-d8']:true}].entries())
 await capture('legacy'+i,{nome:'Histórico',...legacy})
 const scene={nome:'Lab',npcs:[{...rows[10],nome:'Lab',tipo_ficha:'npc'}]}
 await capture('scene',{meta:{name:'Lab'},data:scene})
 let conflict=false
 const copy={...rows[10]};delete copy[k+'-ret01'];delete copy[k+'-d12-2']
 try{await app.saveCharacterFile('level10.json',copy)}catch{conflict=true}
 return {rows,conflict,read:await app.loadCharacterFile('level10.json')}
 },phase)
 ok.deepEqual(result.rows[10],result.read);ok(result.conflict)
 const evidence={phase,v,when:new Date(),hashes:result.rows.map(d=>sha(JSON.stringify(d))),conflict:result.conflict}
 fs.writeFileSync(L+'logs/levels-'+phase+'.json',JSON.stringify(evidence,null,2))
 if(phase!=='write')ok.deepEqual(evidence.hashes,JSON.parse(fs.readFileSync(L+'logs/levels-write.json')).hashes)
 console.log(v,phase,evidence.hashes.length,sha(JSON.stringify(evidence.hashes)),evidence.conflict)
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,180));process.exitCode=1})
