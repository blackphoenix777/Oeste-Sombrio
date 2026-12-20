'use strict'
// Run after the offline QA build. Read package bytes only.
const fs=require('fs'),path=require('path'),cp=require('child_process'),ok=require('assert/strict')
const {paths,hash}=require('./build.cjs')
const id=process.argv[2],{root}=paths(id)
ok.equal(fs.readFileSync(path.join(root,'owner'),'utf8'),id)
const repo='database/com22a-privacidade-privilegios/'
const dist=path.join(process.env.USERPROFILE,'.codex/worktrees/release-1410/Oeste-Sombrio',repo,'artefatos-1410/nsis-exclusivo')
const name='Dark.West.Character.Sheet_1.4.10_x64-setup.exe'
const binary=path.join(dist,name)
const bytes=fs.readFileSync(binary),sig=fs.readFileSync(binary+'.sig')
const get=rev=>cp.execFileSync('git',['cat-file','blob',rev])
const meta=get('09894ec0f46c8fa2499981a2d393897ae71f6936:'+repo+'12-latest-publicado.json')
const publicKey=JSON.parse(get('v1.4.10:src-tauri/tauri.conf.json')).plugins.updater.pubkey
ok.equal(publicKey,JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json')).plugins.updater.pubkey)
ok.equal(hash(meta),'eb2dd17992af881e34da5633467ca1c6842e695e98420c37617542b85271ffc1')
ok.equal(hash(bytes),'167a5c9c732b16097983ed8d2c86c71b05ec0d2c7a0c17294483d45c3222b469')
ok.equal(hash(sig),'f2b4ba50903e6710c70b16a0a0fbc36d888fef73d9d089905196714f86398b82')
const published=JSON.parse(meta),draft=JSON.parse(fs.readFileSync(path.join(dist,'latest.json')))
ok.equal(published.version,'1.4.10')
ok.deepEqual({...draft,pub_date:published.pub_date},published)
ok.deepEqual(Object.keys(published.platforms),['windows-x86_64-nsis'])
ok(sig.equals(Buffer.from(published.platforms['windows-x86_64-nsis'].signature)))
const dep=path.join(root,'target/debug/deps')
const libs=fs.readdirSync(dep).filter(x=>/^libminisign_verify-\w+\.rlib$/.test(x))
ok.equal(libs.length,1)
const verifier=path.join(root,'check-history.exe')
cp.execFileSync('rustc',['--edition','2021',path.resolve(__dirname,'history.rs'),'-L',dep,'--extern','minisign_verify='+path.join(dep,libs[0]),'-o',verifier],{cwd:root,windowsHide:true,timeout:45000})
const out=cp.execFileSync(verifier,[binary],{input:[publicKey,sig.toString()].map(x=>Buffer.from(x,'base64').toString()).join('\0'),cwd:root,windowsHide:true,timeout:15000,encoding:'utf8'}).trim()
ok.equal(out,'signedVersion=false')
const report={manifest:hash(meta),artifact:hash(bytes),signatureHash:hash(sig),size:bytes.length,version:'1.4.10',verified:true,signedVersion:false}
console.log(JSON.stringify(report))
fs.writeFileSync(path.join(root,'history.json'),JSON.stringify(report))
