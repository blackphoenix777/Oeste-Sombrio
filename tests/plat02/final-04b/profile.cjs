'use strict'
// Component checks only. This executor cannot open WebView2 or run an installer.
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const crypto = require('node:crypto'), cp = require('node:child_process')
const {Worker,workerData,parentPort}=require('node:worker_threads')
const os=require('node:os')
const start = performance.now()
const lab = path.resolve(process.argv[2]), id = path.basename(lab)
assert(/^os4b-[a-f0-9]{12}$/.test(id) && !fs.lstatSync(lab).isSymbolicLink())
assert.equal(fs.readFileSync(path.join(lab,'owner'),'utf8'), id)
const run = process.argv[3], phase = process.argv[4]
const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const read = f => JSON.parse(fs.readFileSync(f))
const author = 'a1111111-1111-4111-8111-111111111111', other = 'b2222222-2222-4222-8222-222222222222'
const room = 'c3333333-3333-4333-8333-333333333333', sheet = 'd4444444-4444-4444-8444-444444444444'
const op = 'e5555555-5555-4555-8555-555555555555', stamp = '2026-12-20T10:00:00Z'
const pending = 'oeste.plat02.pendente.'+author+'.'+room+'.'+op
const draft = 'oeste.rascunho.'+author+'.'+room+'.'+sheet+'.'
const width = 'oesteSombrio.mesa.sheetPanelWidth'
const character = 'QA_Local.json', linked = 'mesa_'+sheet+'.json'
const phases = ['seed','reopen','restored','uncertain','other','bad-receipt','author','edit','readback']
const source = name => fs.readFileSync(path.join('dist/js',name),'utf8')
function checkProfile(dir, edited=false) {
  const data = read(path.join(dir,'store.json')), file = read(path.join(dir,character))
  const keys = Object.keys(data).filter(k=>k.startsWith('oeste.rascunho.'))
  assert.equal(keys.length,1)
  assert(keys[0].startsWith(draft))
  assert.equal(JSON.parse(data[keys[0]]).state.nome,'QA em revisão')
  const bound=read(path.join(dir,linked))
  assert.equal(bound.meta.usuario_id,author)
  assert.equal(bound.meta.mesa_id,room)
  assert.equal(bound.meta.ficha_id,sheet)
  assert.equal(bound.data.nome,'QA Proprietária')
  assert.equal(data[width],'420')
  assert.equal(file.data.nome,'QA Local')
  assert.equal(file.data.notas,edited?'edição posterior':'trilha azul')
  assert.deepEqual(file.data,JSON.parse(data.oesteSombrioFicha_v1))
  return keys[0]
}
async function supervise() {
  const root = fs.mkdtempSync(path.join(lab,'model-'))
  const live = path.join(root,'live'), copy = path.join(root,'backup'), saved = path.join(root,'original')
  fs.mkdirSync(live)
  const files = [character,linked,'store.json']
  const inventory = base => {
    assert.deepEqual(fs.readdirSync(base).sort(),files)
    return files.map(f=>{
      const p=path.join(base,f)
      assert(fs.lstatSync(p).isFile())
      return {file:f,bytes:fs.statSync(p).size,sha256:hash(p)}
    })
  }
  const report = {kind:'Node / DOM, IPC, RPC and storage adapters',op,supervisor:process.pid,
    utc:new Date().toISOString(),steps:[]}
  const counters = {moves:0,receipts:0,installs:0}
  let key
  for (const name of phases) {
    const t = performance.now(), utc = new Date().toISOString()
    let samples=0, minFreeMiB=Infinity, maxGapMs=0, last=t
    function measure(){
      const now=performance.now()
      maxGapMs=Math.max(maxGapMs,now-last)
      minFreeMiB=Math.min(minFreeMiB,Math.floor(os.freemem()/1048576))
      last=now
      samples++
    }
    measure()
    const timer=setInterval(measure,20)
    const child=await new Promise((resolve,reject)=>{
      const launch=new Worker(__filename,{workerData:{root,name},argv:[lab]})
      let observed
      launch.on('message',r=>{observed=r})
      launch.once('error',reject)
      launch.once('exit',status=>status===0 && observed ? resolve(observed) : reject(Error('worker '+status)))
    }).finally(()=>{clearInterval(timer);measure()})
    const {exit,stderr,stdout}=child
    assert.equal(exit,0,name+' '+stderr.slice(-1200))
    const step = JSON.parse(stdout)
    report.steps.push({phase:name,pid:child.pid,utc,ms:Math.round(performance.now()-t),samples,minFreeMiB,maxGapMs:Math.round(maxGapMs),createdMs:child.createdMs,exit,...step})
    for (const k of Object.keys(counters)) counters[k]+=step[k]
    const current = checkProfile(live,['edit','readback'].includes(name))
    if (key) assert.equal(current,key)
    key=current
    if (name==='reopen') {
      report.backup=inventory(live)
      fs.cpSync(live,copy,{recursive:true,force:false,errorOnExist:true})
      assert.deepEqual(inventory(copy),report.backup)
      fs.renameSync(live,saved)
      assert(!fs.existsSync(live))
      fs.cpSync(copy,live,{recursive:true,force:false,errorOnExist:true})
      assert.deepEqual(inventory(live),report.backup)
    }
    if (name==='restored') assert.deepEqual(inventory(live),report.backup)
    if (['uncertain','other','bad-receipt'].includes(name)) {
      assert.equal(JSON.parse(read(path.join(live,'store.json'))[pending]).op,op)
    } else assert(!(pending in read(path.join(live,'store.json'))))
  }
  for(const base of [saved,copy]) assert.deepEqual(inventory(base),report.backup)
  assert.deepEqual(counters,{moves:1,receipts:2,installs:0})
  report.counts=counters
  report.final=inventory(live)
  report.ms=Math.round(performance.now()-start)
  report.endUtc=new Date().toISOString()
  console.log(JSON.stringify(report,null,2))
}

async function worker() {
  assert(/^model-[A-Za-z0-9_-]{6}$/.test(run) && phases.includes(phase))
  const dir=path.join(lab,run,'live'), store=path.join(dir,'store.json')
  assert(!fs.lstatSync(path.dirname(dir)).isSymbolicLink() && !fs.lstatSync(dir).isSymbolicLink())
  let quota=false
  const localStorage=Object.assign(Object.create({
    setItem(k,v){if(quota)throw Error('QA quota');this[k]=String(v);fs.writeFileSync(store,JSON.stringify(this))},
    getItem(k){return Object.hasOwn(this,k)?this[k]:null},
    removeItem(k){delete this[k];fs.writeFileSync(store,JSON.stringify(this))}
  }),phase==='seed'?{}:read(store))
  const user=phase==='other'?other:author, stats={moves:0,receipts:0,installs:0,blocks:[]}
  const state={habilitado:true,protegido:true,xerife:false,tradicional:true,combate:false,
    liberado:true,acessoEfetivo:true,versaoAcesso:1,revisaoEstoque:1,estoque:[],pessoais:[],fichaAtualizada:stamp}
  const service={
    async rpc(name,args) {
      assert.equal(args.p_mesa,room)
      if (name==='plat02_ler_stash') return {data:state}
      if (name==='plat02_inventario') return {data:{protegido:true,tradicional:true,atualizada:stamp,itens:[],pendentes:[]}}
      if (name==='plat02_movimentar') {
        stats.moves++
        assert.equal(args.p_op,op)
        assert.equal(args.p_direcao,'depositar')
        assert.equal(args.p_quantidade,1)
        throw Error('QA: acknowledgement lost')
      }
      if (name==='plat02_recibo') {
        stats.receipts++
        assert.equal(user,author)
        assert.equal(args.p_op,op)
        assert.equal(args.p_encerrar,false)
        return {data:{op:phase==='bad-receipt'?other:op,situacao:'confirmado'}}
      }
      throw Error('unexpected RPC')
    },
    from(table) {
      assert.equal(table,'fichas')
      return {select(){return this},eq(){return this},async maybeSingle(){
        return {data:{id:user===author?sheet:other,usuario_id:user,mesa_id:room,updated_at:stamp,dados:{}}}
      }}
    }
  }
  let panelState, modal=[], failedMessage, writeCount=0
  const panel={opened:()=>false,clear(){},busy(){},render(c,refs,actions){panelState={c,refs,actions}}}
  const dialog=()=>({render(s,offer,msg){modal.push(s); if(s==='failed')failedMessage=msg;return s==='available'},close(){},progress(){}})
  const invoke=async (command,args)=>{
    if(command==='list_characters')return [character,linked].filter(f=>fs.existsSync(path.join(dir,f))).map(filename=>({filename}))
    if(['load_character','save_character'].includes(command)){
      assert([character,linked].includes(args.filename))
      const target=path.join(dir,args.filename)
      if(command==='load_character')return fs.readFileSync(target,'utf8')
      writeCount++
      fs.writeFileSync(target,args.data)
      return
    }
    if(command==='channel_check')return {rid:1,currentVersion:'1.4.11',version:'1.4.12'}
    if(command==='channel_download'){
      const emit=args.onEvent.onmessage
      emit({event:'Started',data:{contentLength:1}})
      emit({event:'Progress',data:{chunkLength:1}})
      emit({event:'Finished'})
      return
    }
    if(['update_window_guard','plugin:resources|close'].includes(command))return
    if(command==='channel_install')stats.installs++
    throw Error('unexpected IPC '+command)
  }
  const window={innerWidth:1280,addEventListener(){},__TAURI__:{app:{getVersion:async()=>'1.4.11'},core:{invoke,Channel:class{}}}}
  const document={querySelector:()=>null,getElementById:id=>id==='home-screen'?{getClientRects:()=>[1]}:null}
  const context=vm.createContext({window,document,localStorage,sessionStorage:{},panel,dialog,
    navigator:{onLine:true,userAgent:'Windows'},crypto:{randomUUID:()=>phase==='uncertain'?op:crypto.randomUUID()},
    setTimeout,clearTimeout,structuredClone,requestAnimationFrame:setImmediate,cancelAnimationFrame:clearImmediate})
  const modules=new Map()
  const mocks={'stashPanel.js':'export const panel=globalThis.panel','updateDialog.js':'export const createUpdateDialog=globalThis.dialog'}
  function get(name) {
    assert(/^(app|config|storage|characterManager|rules\/skill-progression|stash(Rpc|Panel)?|update(Safety|Plugin|Dialog|r))\.js$/.test(name),name)
    if(!modules.has(name))modules.set(name,new vm.SourceTextModule(mocks[name]||source(name),{context,identifier:name}))
    return modules.get(name)
  }
  async function load(name) {
    const mod=get(name)
    if(mod.status==='unlinked')await mod.link((spec,m)=>get(path.posix.join(path.posix.dirname(m.identifier),spec)))
    await mod.evaluate()
    return mod.namespace
  }
  const {OS}=await load('app.js')
  for(const name of ['config','characterManager','storage','stash','updater'])await load(name+'.js')
  const safety=await load('updateSafety.js')
  const seat={mesaId:room,currentUserId:user,playerFichaId:user===author?sheet:other,isMestre:false}
  Object.assign(OS,{activeMesaState:{},authSession:{userId:user},isAuthenticated:()=>true,mesaSessionKey:()=>phase,
    setStatus(){},getSupabaseClient:()=>service,prepareStashWrite:async()=>true,applyStashSnapshot:()=>true})
  // Execute the sidebar's actual keyboard preference handler with DOM geometry simulated.
  const text=source('mesaScreen.js')
  const start=text.indexOf('OS.bindMesaSidebarResize = function'), end=text.indexOf('OS.switchMesaSidebarTab = function',start)
  assert(start>0 && end>start)
  let size='400px', keydown
  const sidebar={style:{getPropertyValue:()=>size,setProperty:(_,v)=>{size=v}},
    getBoundingClientRect:()=>({width:parseFloat(size)}),addEventListener(){}}
  const handle={setAttribute(){},addEventListener(k,fn){if(k==='keydown')keydown=fn}}
  OS.$=id=>id==='mesa-sidebar-feed'?sidebar:handle
  vm.runInContext('const OS=window.OS;\n'+text.slice(start,end),context)
  OS.bindMesaSidebarResize()
  if(phase==='seed')keydown({key:'ArrowLeft',preventDefault(){}})
  assert.equal(size,'420px')
  const local={nome:'QA Local',notas:phase==='edit'?'edição posterior':'trilha azul'}
  OS.collectState=()=>local
  OS.activeCharacterFilename=character
  async function save(){
    assert.equal(OS.saveToStorage(),true)
    assert.equal(await OS._lastSheetSavePromise,true)
    await safety.confirmSaves()
  }
  async function blocked(code){
    assert.throws(()=>safety.beginHandoff(),e=>e.code===code)
    assert(!safety.handingOff())
    modal=[];failedMessage=null
    await OS.checkForUpdates()
    assert.deepEqual(modal,['checking','available','downloading','verifying','saving','failed'])
    assert.equal(typeof failedMessage,'string')
    assert.equal(stats.installs,0)
    stats.blocks.push(code)
  }
  if(phase==='seed'){
    await OS.persistConfirmedSheet(seat,sheet,{nome:'QA Proprietária'})
    OS.saveLinkedDraft(seat,{nome:'QA em revisão',notas:'rascunho da criação'})
    OS.scheduleSave()
    await blocked('WRITING')
    quota=true
    assert.equal(OS.saveToStorage(),false)
    quota=false
    await blocked('LOCAL_SAVE')
    await save()
  } else {
    const file=await OS.loadCharacterFile(character)
    assert.equal(file.data.notas,phase==='readback'?'edição posterior':'trilha azul')
    if(phase==='edit')await save()
  }
  if(['uncertain','other','bad-receipt','author'].includes(phase)){
    if(phase!=='uncertain')await blocked(user===other?'STASH_PROFILE':'STASH_PENDING')
    OS.activeMesaState=seat
    await OS.stash.refresh()
    assert(panelState.c.data && !panelState.c.error)
    if(phase==='uncertain'){
      assert.equal(await panelState.actions.move(panelState.c,'depositar',{id:'qa-item',versao:1},1),null)
      assert.equal(stats.moves,1)
      assert.equal(panelState.refs[0].op,op)
    }
    if(phase==='other'){
      assert.equal(panelState.refs.length,0)
      await assert.rejects(OS.persistConfirmedSheet(seat,sheet,{nome:'Troca indevida'}),/outra ficha/)
      stats.wrongAuthorWriteDenied=true
    }
    OS.stash.reset()
    OS.activeMesaState={}
    if(phase!=='author')await blocked(user===other?'STASH_PROFILE':'STASH_PENDING')
    else {
      assert.equal(stats.receipts,1)
      assert.equal(localStorage.getItem(pending),null)
      await safety.confirmSaves()
      const release=safety.beginHandoff()
      try {assert(safety.handingOff());assert.equal(OS.saveToStorage(),false);assert.equal(writeCount,0)}
      finally {release()}
      stats.handoffWriteDenied=true
    }
  }
  stats.fileWrites=writeCount
  console.log(JSON.stringify(stats))
}
// Keep spawn and its I/O off the supervisor's sampling thread.
if(parentPort){
  const {root,name}=workerData
  const env={SystemRoot:process.env.SystemRoot,TEMP:root,TMP:root,USERPROFILE:root,HOME:root,APPDATA:root,LOCALAPPDATA:root}
  const begin=performance.now()
  const child=cp.spawn(process.execPath,['--experimental-vm-modules',__filename,lab,path.basename(root),name],
    {windowsHide:true,stdio:['ignore','pipe','pipe'],env})
  let stdout='',stderr='',createdMs
  child.once('spawn',()=>{createdMs=Math.round(performance.now()-begin)})
  child.stdout.on('data',b=>{stdout+=b})
  child.stderr.on('data',b=>{stderr+=b})
  child.once('close',exit=>parentPort.postMessage({exit,pid:child.pid,stdout,stderr,createdMs}))
}else{
  (phase?worker():supervise()).catch(e=>{console.error(e);process.exitCode=1})
}
