'use strict'
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),net=require('net'),ok=require('assert/strict')
const hash=x=>require('crypto').createHash('sha256').update(x).digest('hex')
const entry='09894ec0f46c8fa2499981a2d393897ae71f6936'
const flags=['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
 '--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update',
 '--disable-quic','--disable-domain-reliability','--disable-breakpad','--disable-crash-reporter',
 '--disable-default-apps','--no-first-run','--no-pings',
 '--disable-features=msEdgeShoppingAssistant,OptimizationHints,MediaRouter,Translate,AutofillServerCommunication',
 '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;ipc.localhost',
 '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ipc.localhost"'].join(' ')
function paths(id){
 ok(/^os3c-[a-f0-9]{14}$/.test(id))
 const root=path.join(os.tmpdir(),id),src=path.join(root,'src-tauri')
 return {root,src,exe:path.join(root,'target/debug/app.exe'),profile:path.join(root,'wv'),rust:path.join(root,'rust'),local:path.join(root,'local'),meta:path.join(root,'lab.json')}
}
async function build(){
 ok.equal(process.argv[2],'--dev-local')
 const git=(...cmd)=>cp.execFileSync('git',cmd,{encoding:'utf8'}).trim()
 ok.equal(git('rev-parse','--abbrev-ref','HEAD'),'feature/plat02-stash-backend')
 ok.equal(git('diff','--numstat',entry,'--','src-tauri/Cargo.lock'),'1\t0\tsrc-tauri/Cargo.lock')

 const id=process.argv[3]||'os3c-'+require('crypto').randomBytes(7).toString('hex')
 const {root,src,exe,meta,rust,local}=paths(id)
 console.log(id)
 if(!process.argv[3]){
 fs.mkdirSync(root)
 fs.writeFileSync(path.join(root,'owner'),id,{flag:'wx'})
 for(const d of [src,rust,local,path.join(root,'dist')])fs.mkdirSync(d)
 for(const part of ['build.rs','Cargo.toml','Cargo.lock','src','icons','capabilities'])
  fs.cpSync(path.join('src-tauri',part),path.join(src,part),{recursive:true,errorOnExist:true,force:false})
 }else{
  ok(fs.readFileSync(path.join(root,'owner'),'utf8')===id&&!fs.lstatSync(root).isSymbolicLink())
 }
 for(const part of ['build.rs','Cargo.toml','Cargo.lock','src','icons','capabilities'])
  fs.cpSync(path.join('src-tauri',part),path.join(src,part),{recursive:true,force:true})
 const findPort=()=>new Promise((yes,no)=>{
  const server=net.createServer()
  server.on('error',no).listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>yes(p))})
 })
 const port=await findPort(),cdn=await findPort()
 ok.notEqual(port,cdn)
 const site='http://127.0.0.1:'+port,identifier='com.oeste.qa.'+id
 const cfg=JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json'))
 cfg.identifier=identifier;cfg.productName='Oeste QA '+id
 cfg.build.devUrl=site
 cfg.app.appDirectoriesOverride=rust
 Object.assign(cfg.app.windows[0],{label:'main',title:id,url:site+'/',width:1280,height:820,additionalBrowserArgs:flags})
 const cli=process.argv[4]==='--cli'
 require('./fixture.cjs').prepare({cfg,src,root,site,cdn,cli})
 cfg.bundle.active=false;cfg.bundle.createUpdaterArtifacts=false
 fs.writeFileSync(path.join(src,'tauri.conf.json'),JSON.stringify(cfg))
 const lock=hash(fs.readFileSync('src-tauri/Cargo.lock'))
 const env={...process.env,CARGO_NET_OFFLINE:'true',CARGO_BUILD_JOBS:'2',CARGO_PROFILE_DEV_DEBUG:'0',
 CARGO_INCREMENTAL:'0',CARGO_TARGET_DIR:path.join(root,'target')}
 for(const k of Object.keys(env))if(/^TAURI_|TOKEN|SECRET|PASSWORD|PROXY|^RUSTFLAGS|^RUSTC_WRAPPER/i.test(k))delete env[k]
 const log=fs.openSync(path.join(root,'compile-'+Date.now()+'.txt'),'wx')
 let r
 try{r=cp.spawnSync('cargo',['build','--offline','--locked','-j','2','--bin','app'],{cwd:src,env,windowsHide:true,timeout:1000000,stdio:['ignore',log,log]})}finally{fs.closeSync(log)}
 if(r.status!==0)throw Error('Cargo '+r.status)
 ok.equal(lock,hash(fs.readFileSync(path.join(src,'Cargo.lock'))))
 const info={id,identifier,site,cdn,cli,lock,entry,sha256:hash(fs.readFileSync(exe)),config:hash(fs.readFileSync(path.join(src,'tauri.conf.json')))}
 fs.writeFileSync(meta,JSON.stringify(info))
 console.log(info)
}
module.exports={paths,flags,hash}
if(require.main===module)build().catch(e=>{console.error(e.message.slice(0,120));process.exitCode=1})
