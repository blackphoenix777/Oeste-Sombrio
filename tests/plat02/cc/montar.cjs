// Monta somente os roteiros na pasta descartável já inicializada conforme A2.
const fs=require('node:fs'),path=require('node:path')
const dir='F:/plat02cc-0ea604f'
if(process.cwd().replaceAll('\\','/')!==dir || !process.env.PLAT02_ROOT)throw Error('pasta')
const folder=path.join(process.env.PLAT02_ROOT,'tests/plat02')
const read=name=>fs.readFileSync(path.join(folder,name),'utf8').replaceAll('\r','')
const save=(k,s)=>fs.writeFileSync(k+'.cjs',s,{flag:'wx'})
const flow=read('a2/flow.cjs')
if(!flow.includes('\nawait setup()'))throw Error('pré-condição')
const head=flow.slice(0,flow.indexOf('\nawait setup()'))+'\n'
save('pg',read('a2/pg.cjs').replaceAll('plat02a2-d8646','plat02cc-0ea604f'))
save('env',"const pg=require('./pg.cjs');module.exports={...pg,db:pg.connect,verify:()=>{if(process.cwd().replaceAll('\\\\','/')!==pg.dir||!require('fs').existsSync('data/postmaster.pid'))throw Error('dir')},cand:'database/plat02-stash/migracoes-candidatas/A-stash-coletivo.sql'}")
save('base',read('a2/base.cjs'))
save('stage',read('c/stage.cjs'))
save('run',read('c/run.cjs'))
save('cg',read('cc/catalogo.cjs'))
for(const [id,k] of Object.entries({mount:'rider3',money:'money',focus:'focus'}))save(id,head+read('c/'+k+'.txt'))
for(const k of ['positivo','prof3','cap3','sess','ccvis','hist']){
 let setup=head
 if(k==='cap3')setup=setup.replace("gear('med','equipamentos_comuns',7)","gear('ammo','municoes',10),gear('med','equipamentos_comuns',7)")
 if(k==='prof3')setup=setup.replace("dinheiro:'800'","dinheiro:'800',downtimeDays:0.5,'downtime-days':'0.5'")
 save(k,setup+read('cc/'+k+'.txt'))
}
