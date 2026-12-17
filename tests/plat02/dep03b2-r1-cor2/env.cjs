const {execFileSync:exec}=require("child_process"),{randomBytes,createHash}=require('crypto'),fs=require("fs"),path=require("path")
const root=process.env.PLAT02_ROOT||path.resolve(__dirname,'../..'), tag="plat02db1-74d9a1", id=k=>tag+'-'+k
if(!process.env.PLAT02_ROOT || path.resolve(__dirname)!==process.cwd() || path.basename(__dirname)!==tag || fs.existsSync('.git'))throw Error('use cópia isolada com PLAT02_ROOT')
const D=(...args)=>exec('docker',['--context','desktop-linux',...args],{timeout:25000,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
if(process.env.COR21_MODE!=='HOM-LOCAL' || process.cwd()!=='F:\\plat02db1-74d9a1')throw Error('escopo')
const where=path.join(__dirname,'.lab-local'),ports={db:56381,auth:56382,rest:56383,rt:56384,storage:56385}
const random=()=>randomBytes(32).toString('hex')
if(process.argv[2]==='init'&&require.main===module){
 if(!D('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}').endsWith('npipe:////./pipe/dockerDesktopLinuxEngine'))throw Error('local only')
 fs.writeFileSync(where,JSON.stringify({pwd:random(),jwt:random(),base:random()}),{flag:'wx',mode:0o600})
 D('network','create','--internal','--label','suite='+tag,tag)
}
const {pwd,jwt,base}=JSON.parse(fs.readFileSync(where))
const run=(k,img,internal,env,mem,args=[],cmd=[])=>{
 const dargs=['run','--pull=never','-d','--network',tag,'--label','suite='+tag,'--name',id(k),'--memory',mem+'m','--cpus','1.5','--log-opt','max-size=2m',...Object.keys(env).flatMap(n=>['-e',n]),...args,img,...cmd]
 const r=require('child_process').spawnSync('docker',['--context','desktop-linux',...dargs],{timeout:30000,encoding:'utf8',env:{...process.env,...env}})
 if(r.status!==0)throw Error('docker run')
 console.log(k,r.stdout.slice(0,12))
}
const verified=new Set();const verify=k=>{if(verified.has(k))return;if(D('context','inspect','desktop-linux','--format','{{.Endpoints.docker.Host}}')!=='npipe:////./pipe/dockerDesktopLinuxEngine')throw Error('endpoint');if(D('inspect',id(k),'--format','{{index .Config.Labels "suite"}} {{.HostConfig.NetworkMode}} {{.State.Running}}')!==tag+' '+tag+' true')throw Error('wrong lab '+k);verified.add(k)}
const pg=require('pg'),db=async(user='postgres')=>{verify('db');let x=new pg.Client({host:'127.0.0.1',port:ports.db,user,password:pwd,database:'postgres',ssl:false,application_name:tag,connectionTimeoutMillis:15000,statement_timeout:25000});await x.connect();return x}
const hash=s=>createHash('sha256').update(s).digest('hex'),file=p=>fs.readFileSync(path.join(root,p),'utf8').replaceAll('\r','')
const cand='database/plat02-stash/migracoes-candidatas/A-stash-coletivo.sql'
module.exports={D,root,tag,id,where,ports,pwd,jwt,base,run,verify,db,hash,file,cand}
if(require.main===module && process.argv[2]==='init')run('db','public.ecr.aws/supabase/postgres:17.12.0.000',5432,{POSTGRES_PASSWORD:pwd,JWT_SECRET:jwt,JWT_EXP:'3600',POSTGRES_DB:'postgres',POSTGRES_HOST:'/var/run/postgresql',POSTGRES_PORT:'5432'},640,['--tmpfs','/var/lib/postgresql/data:rw,size=420m'],['postgres','-c','config_file=/etc/postgresql/postgresql.conf','-c','wal_level=logical','-c','shared_buffers=48MB','-c','max_connections=75','-c','log_min_messages=warning'])
