'use strict'
// Copy only frontend files and two historical tests. Reconstitute the single changed source.
const fs=require('node:fs'),path=require('node:path'),ok=require('node:assert/strict')
const git=(...a)=>require('node:child_process').execFileSync('git',a)
const lab=path.resolve(process.argv[2]),base='715a9bbe488e3482477a51d9ecd8868cdc691b6a'
ok(/^os4c-[a-f0-9]{12}$/.test(path.basename(lab))&&fs.readFileSync(path.join(lab,'owner'),'utf8')===path.basename(lab))
ok.equal(fs.realpathSync.native(lab),lab)
const dest=path.join(lab,'baseline')
fs.mkdirSync(dest)
const scope=['dist','tests/browser-harness.cjs','tests/plat03/persistence.cjs']
ok(git('diff','--name-only',base,'--',...scope).toString().trim()==='dist/js/main.js')
for(const file of git('ls-files','-z','--',...scope).toString().split('\0').filter(Boolean)){
 const output=path.resolve(dest,file)
 ok(output.startsWith(dest+path.sep)&&fs.realpathSync.native(file)===path.resolve(file))
 fs.mkdirSync(path.dirname(output),{recursive:true})
 if(file==='dist/js/main.js'){
  const raw=git('show',base+':'+file).toString()
  fs.writeFileSync(output,fs.readFileSync(file,'utf8').includes('\r\n')?raw.replace(/\r?\n/g,'\r\n'):raw)
 }else fs.copyFileSync(file,output,fs.constants.COPYFILE_EXCL)
}
