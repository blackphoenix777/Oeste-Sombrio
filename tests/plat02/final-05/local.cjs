'use strict'
const cp=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const H=x=>crypto.createHash('sha256').update(x).digest('hex'),enc=x=>Buffer.from(x).toString('base64')
const Q=x=>"'"+String(x).replaceAll("'","''")+"'",I=x=>'"'+String(x).replaceAll('"','""')+'"',F=x=>x.split('.').map(I).join('.')
const img='sha256:8630950b489ecc70563300180287a98c192a4a48f5ae00b4febdaeea1abe85de'
const state=path.join(__dirname,'cluster.json')
const docker=(args,input)=>cp.spawnSync('docker.exe',['-H','npipe:////./pipe/dockerDesktopLinuxEngine',...args],{input,windowsHide:true,encoding:'utf8',maxBuffer:64*1024*1024,timeout:90000})
function d(args,input){
 const p=docker(args,input)
 if(p.status!==0)throw Error('engine '+args[0])
 return p.stdout.trim()
}
function identity(){
 const x=JSON.parse(fs.readFileSync(state))
 assert(/^[a-f0-9]{64}$/.test(x.id)&&/^os05-[a-f0-9]{16}$/.test(x.name))
 const a=JSON.parse(d(['inspect','--type=container',x.id]))[0],h=a.HostConfig
 assert(a.Id===x.id&&a.Created===x.created&&a.Name==='/'+x.name&&a.Config.Labels['oeste.final05']===x.name&&a.Image===img)
 assert(h.NetworkMode==='none'&&h.ReadonlyRootfs&&!h.Privileged&&h.RestartPolicy.Name==='no'&&h.LogConfig.Type==='none')
 assert(!h.Binds?.length&&!h.Mounts?.length&&!Object.keys(h.PortBindings||{}).length&&h.Memory===640*1048576&&h.MemorySwap===h.Memory)
 assert(h.Tmpfs['/lab'].includes('size=360m')&&Object.keys(h.Tmpfs).length===1&&a.Mounts.every(m=>m.Type==='tmpfs'&&m.Destination==='/lab'))
 assert(!a.State.Paused&&!a.RestartCount)
 return a
}
function guard(){
 const a=identity()
 assert(a.State.Running&&!a.State.OOMKilled&&Object.keys(a.NetworkSettings.Networks).every(k=>k==='none'))
 assert(d(['ps','-q']).split('\n').filter(Boolean).length<=2)
 return a.Id
}
function execute(args,input){
 return d(['exec','-i','-u','postgres',guard(),...args],input)
}
function sql(db,text){
 assert(['postgres','clone133qa'].includes(db))
 assert(!/^\s*\\(?!echo PASSO )/mi.test(text))
 const p=docker(['exec','-i','-u','postgres',guard(),'psql','-X','-qAt','-h','/lab','-p','5433','-U','postgres','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-d',db],text)
 if(p.status!==0){
  const last=p.stdout.split('\n').filter(l=>l.startsWith('PASSO ')).at(-1)||''
  console.error('SQL',p.stderr.match(/ERROR:\s+[A-Z0-9]{5}/)?.[0],last.replace(/[^a-z0-9_ .]/ig,'').slice(0,63),p.stderr.match(/(?:does not exist|already exists|not available|syntax error|permission denied|not supported|must be owner|invalid input)/i)?.[0])
  throw Error('SQL')
 }
 return p.stdout.trim()
}
module.exports={fs,cp,path,crypto,assert,H,enc,I,Q,F,docker,guard,execute,sql,img,state,d,identity}
