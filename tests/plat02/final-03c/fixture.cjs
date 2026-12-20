'use strict'
const fs=require('fs'),crypto=require('crypto'),path=require('path'),ok=require('assert/strict')
const b64=x=>Buffer.from(x).toString('base64')
exports.payload=()=>Buffer.alloc(131072,65)
exports.prepare=({cfg,src,root,site})=>{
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
 updater.endpoints=[site+'/latest.json']
 const cap=JSON.parse(fs.readFileSync('src-tauri/capabilities/default.json'))
 cap.permissions=['core:default','updater:allow-check']
 fs.writeFileSync(path.join(src,'capabilities/default.json'),JSON.stringify(cap))
 const lib=fs.readFileSync('src-tauri/src/lib.rs','utf8')
 const asset=lib.slice(lib.indexOf('fn official_asset('),lib.indexOf('#[cfg_attr(mobile'))
 const origin='url.scheme() == "https" && url.host_str() == Some("github.com") && url.port().is_none()'
 ok(asset.includes(origin)&&lib.includes('nsis_layout() && official_asset(&release)'))
 const lab=asset.replace('fn official_asset','fn lab_asset').replace(origin,
   'url.scheme() == "http" && url.host_str() == Some("127.0.0.1") && url.port() == Some('+new URL(site).port+')')
 const modified=lib.replace('nsis_layout() && official_asset(&release)','lab_asset(&release)')
   .replace('tauri::generate_handler![','tauri::generate_handler![qa::qa_download, qa::qa_install,')
 fs.writeFileSync(path.join(src,'src/lib.rs'),'mod qa;\n'+modified+'\n'+lab)
 fs.copyFileSync(path.join(__dirname,'qa.rs'),path.join(src,'src/qa.rs'))
}
