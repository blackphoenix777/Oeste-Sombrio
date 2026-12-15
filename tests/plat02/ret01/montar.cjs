// Mesmo adaptador restrito de A2 e fixtures de C/CC.
const fs = require('node:fs'), path = require('node:path')
const dir = 'F:/plat02ret-73b67ce'
if (process.cwd().replaceAll('\\','/') !== dir || !process.env.PLAT02_ROOT) throw Error('pasta')
const read = name => fs.readFileSync(path.join(process.env.PLAT02_ROOT,'tests/plat02',name),'utf8').replaceAll('\r','')
const save = (key, text) => fs.writeFileSync(key+'.cjs',text,{flag:'wx'})
const flow = read('a2/flow.cjs')
if (!flow.includes('\nawait setup()')) throw Error('fixture')
const base = flow.slice(0,flow.indexOf('\nawait setup()'))+'\n'
const half = base.replace("dinheiro:'800'","dinheiro:'800',downtimeDays:0.5,'downtime-days':'0.5'")
save('pg',read('a2/pg.cjs').replaceAll('plat02a2-d8646','plat02ret-73b67ce'))
save('env',String.raw`const pg=require('./pg.cjs');module.exports={...pg,db:pg.connect,verify:()=>{if(process.cwd().replaceAll('\\','/')!==pg.dir||!require('fs').existsSync('data/postmaster.pid'))throw Error('dir')},cand:'database/plat02-stash/migracoes-candidatas/A-stash-coletivo.sql'}`)
for (const [id,p] of Object.entries({base:'a2',run:'c',stage:'c',stage09:'ret01'})) save(id,read(p+'/'+id+'.cjs'))
for (const [id,p] of Object.entries({prof3:'cc',positivo:'cc',money:'c',aim:'c',browser09:'ret01',attack09:'ret01',server09:'ret01'})) {
  const fixture = ['prof3','browser09','server09'].includes(id) ? half : base
  save(id,fixture+read(p+'/'+id+'.txt'))
}
