'use strict'
const fs=require('fs'),crypto=require('crypto'),path=require('path'),ok=require('assert/strict')
const b64=x=>Buffer.from(x).toString('base64')
exports.payload=()=>Buffer.alloc(131072,65)
exports.prepare=({cfg,src,root,site,cdn,cli})=>{
 const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519'),id=crypto.randomBytes(8)
 const packet=(kind,b)=>b64(Buffer.concat([Buffer.from(kind),id,b]))
 const sign=x=>crypto.sign(null,x,privateKey)
 const sig=sign(crypto.createHash('blake2b512').update(exports.payload()).digest())
 const comment='timestamp:1800000000\tfile:inert.txt\tversion:1.4.11'
 const global=sign(Buffer.concat([sig,Buffer.from(comment)]))
 const signature=b64('untrusted comment: QA\n'+packet('ED',sig)+'\ntrusted comment: '+comment+'\n'+b64(global)+'\n')
 const old=comment.split('\tversion:')[0]
 const legacy=b64('untrusted comment: QA\n'+packet('ED',sig)+'\ntrusted comment: '+old+'\n'+b64(sign(Buffer.concat([sig,Buffer.from(old)])))+'\n')
 fs.writeFileSync(path.join(root,'qa.json'),JSON.stringify({signature,legacy}))
 const updater=cfg.plugins.updater
 ok(updater.requireSignedVersion===true)
 updater.pubkey=b64('untrusted comment: QA\n'+packet('Ed',publicKey.export({format:'der',type:'spki'}).subarray(-32))+'\n')
 if(cli){
  updater.pubkey=fs.readFileSync(path.join(root,'sign/ephemeral.pub'),'utf8').trim()
  const file=path.join(root,'sign/Dark West Character Sheet_1.4.10_x64-setup.exe')
  ok(fs.readFileSync(file).equals(exports.payload()))
  fs.writeFileSync(path.join(root,'qa.json'),JSON.stringify({signature:fs.readFileSync(file+'.sig','utf8').trim()}))
 }
 const initial='/blackphoenix777/Oeste-Sombrio/releases/latest/download/latest.json'
 ok.deepEqual(updater.endpoints,['https://github.com'+initial])
 updater.endpoints=[site+initial]
 const adapt=(name,before,after)=>{
  const f=path.join(src,'src',name+'.rs'),s=fs.readFileSync(f,'utf8').replace(/\r/g,'')
  ok.equal(s.split(before).length,2,name)
  fs.writeFileSync(f,s.replace(before,after))
 }
 adapt('update_http','"https://github.com"','"'+site+'"')
 adapt('update_http','"https://release-assets.githubusercontent.com"','"http://127.0.0.1:'+cdn+'"')
 adapt('update_origin','windows::inspect(version).unwrap_or(false)',String.raw`{
        let exe = r"C:\QA\DarkWest.exe";
        let record = Entry { name:NAME.into(),publisher:"stefano".into(),version:"1.4.10".into(),
            dir:r"C:\QA".into(),product_dir:r"C:\QA".into(),icon:exe.into(),
            uninstall:r"C:\QA\uninstall.exe".into(),msi:false };
        let allowed = !std::path::Path::new("unknown-layout").exists();
        classify(version, exe, allowed, true, &[Some(record),None,None,None])
    }`)
 const sink=fs.readFileSync(path.join(__dirname,'sink.rs'),'utf8')
 adapt('update_channel','update\n        .install(&bytes)\n        .map_err(|_| "Installer refused".into())',sink)
 ok(!fs.readFileSync(path.join(src,'src/update_channel.rs'),'utf8').includes('.install('))
}
