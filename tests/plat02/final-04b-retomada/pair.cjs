'use strict'
const fs=require('node:fs'), path=require('node:path'), cp=require('node:child_process')
const ok=require('node:assert/strict'), crypto=require('node:crypto')
const lab=__dirname, id=path.basename(lab), qa='OesteQA'+id.slice(5)
const read=f=>fs.readFileSync(f,'utf8'), hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
ok(/^os4b-[a-f0-9]{12}$/.test(id)&&read(path.join(lab,'owner'))===id&&!fs.lstatSync(lab).isSymbolicLink())
ok.equal(process.cwd(),path.join(lab,'clean'))
ok.equal(process.env.HOME,path.join(lab,'home'))
ok.equal(process.env.CARGO_TARGET_DIR,path.join(lab,'target'))
ok.equal(process.env.CARGO_NET_OFFLINE,'true')
ok(!process.env.TAURI_SIGNING_PRIVATE_KEY&&!process.env.GITHUB_ACTIONS)
const cli='node_modules/@tauri-apps/cli/tauri.js'
ok.equal(hash('node_modules/@tauri-apps/cli-win32-x64-msvc/cli.win32-x64-msvc.node'),'1362ea4e49f3468e2991ecb08b3b2f27491cbeb6f3eec5fa83e5c1589d8c62d7')
const conf='src-tauri/tauri.conf.json', http='src-tauri/src/update_http.rs'
const files=[conf,'package.json','package-lock.json','src-tauri/Cargo.toml','src-tauri/Cargo.lock','scripts/release.cjs','scripts/verify-release.rs','scripts/build-release.ps1',http,'src-tauri/src/update_origin.rs','dist/js/main.js','dist/js/supabaseConfig.js','dist/index.html']
const orig=Object.fromEntries(files.map(f=>[f,read(f)]))
const port=read(path.join(lab,'port'))
ok(/^\d{4,5}$/.test(port))
const endpoint='https://127.0.0.1:'+port
const flags=['--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',
 '--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update',
 '--disable-quic','--disable-domain-reliability','--disable-breakpad','--disable-crash-reporter',
 '--disable-default-apps','--no-first-run','--no-pings','--metrics-recording-only',
 '--disable-features=msEdgeShoppingAssistant,OptimizationHints,MediaRouter,Translate,AutofillServerCommunication',
 '--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1;ipc.localhost;tauri.localhost',
 '--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE ipc.localhost, EXCLUDE tauri.localhost"'].join(' ')
const root=Array.from(fs.readFileSync(path.join(lab,'root.der'))).join(',')
function prepare(v,pub){
 for(const f of files){
  let s=orig[f]
  if(f===conf){
   const c=JSON.parse(s)
   ok(c.version==='1.4.10'&&c.plugins.updater.requireSignedVersion&&pub&&pub!==c.plugins.updater.pubkey)
   c.version=v
   c.productName=c.mainBinaryName=c.bundle.publisher=qa
   c.identifier='local.qa.'+id
   c.bundle.windows={webviewInstallMode:{type:'skip'},nsis:{installMode:'currentUser'}}
   c.app.windows[0].title='EXPERIMENTAL '+qa+' '+v
   c.app.windows[0].additionalBrowserArgs=flags
   c.plugins.updater.pubkey=pub
   c.plugins.updater.endpoints=[c.plugins.updater.endpoints[0].replace('https://github.com',endpoint)]
   s=JSON.stringify(c,null,2)
  }else if(f==='src-tauri/Cargo.lock')s=s.replace(/(name = "app"\r?\nversion = )"1\.4\.10"/,'$1"'+v+'"')
  else if(f==='dist/js/supabaseConfig.js') s='import { OS } from "./app.js"; OS.SUPABASE_URL="'+endpoint+'"; OS.SUPABASE_ANON_KEY="";\n'
  else if(f==='dist/js/main.js')s=s.replace('  OS.init();','  OS.initAuthGate=()=>{OS.authSession={userId:"a1111111-1111-4111-8111-111111111111"}; OS.isAuthenticated=()=>true; OS.getSupabaseClient=()=>null; OS.$("login-screen").style.display="none"; OS.$("home-screen").style.display="flex";};\n  OS.init();')
  else if(f==='dist/index.html') s=s.replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">`)
  else if(f.startsWith('scripts/')||f.endsWith('.rs')){
   s=s.replaceAll('Dark West Character Sheet',qa).replaceAll('Dark.West.Character.Sheet',qa).replaceAll('DarkWest',qa).replaceAll('https://github.com',endpoint)
   if(f.endsWith('origin.rs'))s=s.replaceAll('stefano',qa)
   if(f===http)s=s.replace('https://release-assets.githubusercontent.com',endpoint).replace('.no_proxy()', '.https_only(true).tls_certs_only([reqwest::Certificate::from_der(&['+root+']).unwrap()]).no_proxy()').replace(/\.redirect\(Policy::custom[\s\S]*?\}\)\)/,'.redirect(Policy::none())')
   if(f.endsWith('.ps1'))s=s.replace('Set-StrictMode','if (!$SkipPublish) { throw "QA only" }\nSet-StrictMode')
  }else s=s.replaceAll('"1.4.10"','"'+v+'"')
  if(f===http)ok(s.includes('Policy::none()')&&s.includes('.tls_certs_only('))
  ok.notEqual(s,orig[f],f)
  fs.writeFileSync(f,s)
 }
 return Object.fromEntries(files.map(f=>[f,hash(f)]))
}
const key=path.join(lab,'sign-'+crypto.randomUUID()),pass=crypto.randomBytes(32).toString('hex')
const opts={windowsHide:true,encoding:'utf8'}
const release=path.join(lab,'target/release')
try{
 const result=cp.spawnSync(process.execPath,[cli,'signer','generate','--ci','-w',key,'-p',pass],opts)
 ok.equal(result.status,0,'generation')
 for(const v of ['1.4.11','1.4.12']){
  const before=new Date().toISOString(), t=performance.now()
  const dest=path.join(lab,v)
  fs.mkdirSync(dest)
  const inputs=prepare(v,read(key+'.pub').trim())
  const args=['-NoProfile','-NonInteractive','-File','scripts/build-release.ps1','-SkipPublish','-TagName','v'+v,'-ReleaseNotes','EXPERIMENTAL '+qa]
  const child=cp.spawnSync('pwsh.exe',args,{...opts,maxBuffer:16*1024*1024,env:{...process.env,TAURI_SIGNING_PRIVATE_KEY:key,TAURI_SIGNING_PRIVATE_KEY_PASSWORD:pass}})
  const logs=(child.stdout+'\n'+child.stderr).replaceAll(pass,'[redacted]').replaceAll(key,'[key]')
  fs.writeFileSync(path.join(dest,'build.log'),logs)
  ok.equal(child.status,0,'release '+v)
  const rid=logs.match(/Validated v[\d.]+ .*(release-[a-f0-9]{32})/)[1]
  ok(logs.includes('NSIS empty before build')&&logs.includes('Update::verify OK '+v)&&logs.includes('tauri-cli 2.12.4'))
  for(const f of files)ok.equal(hash(f),inputs[f],f)
  const verified=path.join(lab,'home',rid)
  for(const f of ['assets','receipt.json'])fs.cpSync(path.join(verified,f),path.join(dest,f),{recursive:true,errorOnExist:true,force:false})
  for(const f of [qa+'.exe','verify-release.exe',conf.split('/').pop()])fs.copyFileSync(f==='tauri.conf.json'?conf:path.join(release,f),path.join(dest,f))
  ok.equal(fs.realpathSync(release),release)
  for(const f of ['bundle','nsis']){
   const dir=path.join(release,f)
   ok(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir)
   fs.renameSync(dir,path.join(dest,f))
  }
  const proof={v,before,ms:Math.round(performance.now()-t),pid:child.pid,inputs,publicHash:hash(key+'.pub'),receipt:hash(path.join(dest,'receipt.json'))}
  fs.writeFileSync(path.join(dest,'proof.json'),JSON.stringify(proof))
  console.log('validated',v,proof.ms)
 }
} finally {
 for(const f of files)fs.writeFileSync(f,orig[f])
 for(const f of [key,key+'.pub'])if(fs.existsSync(f))fs.unlinkSync(f)
}
