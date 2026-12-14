const fs=require('fs'),path=require('path'),{Client}=require('pg'),{createHash}=require('crypto')
const root=process.env.PLAT02_ROOT||path.resolve(__dirname,'../../..')
const dir='F:/plat02a2-d8646',file=p=>fs.readFileSync(path.join(root,p),'utf8').replaceAll('\r','')
const hash=s=>createHash('sha256').update(s).digest('hex')
const out=(p,o)=>fs.writeFileSync(path.join(__dirname,p+'.json'),JSON.stringify(o,null,2))
async function connect(database='postgres'){
 if(!/^(postgres|a2_[a-f0-9]{12})$/.test(database))throw Error('not disposable')
 const pid=fs.readFileSync(dir+'/data/postmaster.pid','utf8').split(/\r?\n/)
 if(pid[1]!==dir+'/data'||pid[3]!=='56492'||pid[5]!=='127.0.0.1')throw Error('wrong cluster')
 const x=new Client({host:'127.0.0.1',port:56492,user:'postgres',database,application_name:'PLAT02_A2',password:fs.readFileSync(dir+'/secret','utf8'),connectionTimeoutMillis:4000,ssl:false,statement_timeout:30000})
 await x.connect()
 let t=(await x.query("select current_setting('data_directory') as dir,inet_server_addr()::text addr,inet_server_port() port,current_database() db,current_setting('server_version') ver")).rows[0]
 if(t.dir!==pid[1]||t.port!==56492||t.addr!=='127.0.0.1/32'&&t.addr!=='127.0.0.1'||t.db!==database||!t.ver.startsWith('17.12'))throw Error('unexpected local database')
 return x
}
module.exports={connect,file,root,out,hash,dir}
