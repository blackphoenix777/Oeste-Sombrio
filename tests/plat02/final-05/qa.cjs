'use strict'
// Executar da raiz com o diretório privado já criado, antes dos comandos descritos no roteiro.
const fs=require('node:fs'),p=require('node:path'),ok=require('node:assert/strict')
const root=p.resolve(process.argv[2]),id=p.basename(root),mode=process.argv[3]
const loc=f=>p.join(root,f)
ok(/^os4b-[0-9a-f]{12}$/.test(id)&&fs.readFileSync(loc('owner'),'utf8')===id&&fs.realpathSync.native(root)===root)
function src(f){return fs.readFileSync('tests/plat02/final-04b-retomada/'+f,'utf8')}
function save(f,s){
 const file=loc(f)
 if(fs.existsSync(file)){
  ok(!fs.lstatSync(file).isSymbolicLink())
  if(fs.readFileSync(file,'utf8')===s)return
  ok(fs.readFileSync(file,'utf8')===src(f))
 }
 fs.writeFileSync(file,s)
}
if(mode==='pack'){
 for(const f of ['tools.ps1','env.ps1','tls.ps1','gate.ps1','probe.js'])save(f,src(f))
 const check=`const audit=JSON.parse(fs.readFileSync('tests/plat02/final-04c/audit.json'))
ok.equal(sha(fs.readFileSync('dist/js/main.js','utf8').replaceAll('\\r\\n','\\n')),audit.mainLF)
ok.equal(git('diff','--name-only','937c20d','HEAD','--','dist','src-tauri','scripts','package.json','package-lock.json','.github/workflows/release.yml').toString().trim(),'dist/js/main.js')`
 save('inputs.cjs',src('inputs.cjs').replace('ok.equal(sha(JSON.stringify(all)),reference.sources.sha256OfInputs)',check))
 const single=s=>s.replace("['1.4.11','1.4.12']","['1.4.11']").replaceAll('packs[1]','packs[0]')
 save('pair.cjs',single(src('pair.cjs')).replace("pass=crypto.randomBytes(32).toString('hex')","pass=''").replace(".replaceAll(pass,'[redacted]')",""))
 save('validate.cjs',single(src('validate.cjs')))
 return
}
ok.equal(mode,'test')
const old=src('driver.cjs').replaceAll('\r\n','\n')
function section(a,b){const i=old.indexOf(a),j=old.indexOf(b,i+1);ok(i>=0&&j>i);return old.slice(i,j)}
const driver=section("'use strict'","async function serve()")
 +section('async function wait(',' const eligible=await call(')
 +' return owner\n}\n'
 +section('const call=s=>','function inventory(root)')
 +section('function characters()','async function profile(')
 +`async function main(){
 log('supervisor',{pid:process.pid,mode})
 ok(!B)
 for(const i of [0,1,2])checked(A,i)
`+section(" if(mode==='install'){"," if(mode==='visible'){")
 +` ok(mode==='cache')
 const pids=new Set()
 let linked,draft,width,expected
 const cache=async()=>client.evaluate('localStorage.getItem(window.OesteSombrio.STORAGE_KEY)')
 async function read(edited){
  const ui=await call("profile()"),disk=characters()
  log('profile',{phase,ui,disk})
  ok(ui.field&&ui.name==='QA Local'&&ui.notes===disk.notes&&ui.cacheMatches&&ui.linked&&ui.author)
  ok(disk.notes===(edited?'edição posterior':'trilha azul'))
  ok(ui.draft===draft&&ui.width===width&&disk.hashes[1]===linked)
 }
 for(const step of ['seed','reopen','readback']){
  phase=step
  await boot(A)
  ok(!pids.has(client.owner.pid));pids.add(client.owner.pid)
  await sleep(2400)
  const raw=await cache()
  if(step==='seed'){
   if(!fs.existsSync(L('base.json'))){
    ok(!raw)
    const ui=await call('seed()'),disk=characters()
    log('profile',{phase,ui,disk})
    ok(ui.linked&&ui.author&&ui.field&&ui.cacheMatches&&ui.name==='QA Local'&&ui.notes==='trilha azul')
    fs.writeFileSync(L('base.json'),JSON.stringify({ui,disk}),{flag:'wx'})
   }else{
    ok(!raw)
    ok.deepEqual(characters(),json(L('base.json')).disk)
    await client.evaluate("window.OesteSombrio.openCharacter('QA_Local.json','QA Local')")
   }
   const {ui,disk}=json(L('base.json'))
   draft=ui.draft;width=ui.width;linked=disk.hashes[1]
   await call('save(false)')
  }else{
   ok(raw===expected,'cache after restart')
   log('survived',{phase,hash:sha(raw),delay:2400,pid:client.owner.pid})
   await read(step==='readback')
   log('open-file',{phase,cleared:(await cache())===null})
   if(step==='reopen'){
    const debounce=await client.evaluate("(()=>{const n=document.getElementById('notas');n.value='edição posterior';n.dispatchEvent(new Event('input',{bubbles:true}));return window.OesteSombrio.SAVE_DEBOUNCE_MS})()")
    ok(debounce===400)
    await sleep(1800)
    ok(await client.evaluate('window.OesteSombrio._lastSheetSavePromise'))
    ok(characters().notes==='edição posterior')
    log('auto-edit',{debounce,waited:1800})
   }else{
    await close()
    continue
   }
  }
  await sleep(1600)
  expected=await cache()
  const data=JSON.parse(expected)
  ok(data.nome==='QA Local'&&data.notas===(step==='seed'?'trilha azul':'edição posterior'))
  log('cache',{phase,hash:sha(expected)})
  await close()
 }
 log('finished',{processes:pids.size})
}
`+old.slice(old.indexOf('main().catch('))
save('driver.cjs',driver)
save('uninstall.ps1',src('uninstall.ps1').replaceAll('1.4.12','1.4.11').replaceAll('$packs[1]','$packs[0]'))
save('cleanup.ps1',src('cleanup.ps1').replaceAll('1.4.12','1.4.11').replace('foreach($leaf in $bundle,"$bundle.original")','foreach($leaf in $bundle)').replace('$key.ValueCount -ne 2','$key.ValueCount -ne 1').replace(/\$key\.GetValue\('Installer Language'\) -notmatch '[^']+'/, "$key.GetValueNames()[0] -ne ''"))
