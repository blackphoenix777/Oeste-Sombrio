'use strict'
const {open,paths,stamp}=require('./capture.cjs')
const {fs,cp,path,crypto,assert:ok,H,guard,execute,sql,img,state,d,identity}=require('./local.cjs')
const {base,catalog}=require('./catalog.cjs')
const lab=__dirname,p=f=>path.join(lab,f),read=f=>fs.readFileSync(p(f),'utf8')
const start=performance.now(),proof={start:new Date().toISOString()}
function inventory(){
 const states=d(['ps','-a','--no-trunc','--format','{{.ID}} {{.State}} {{.Image}} {{.Ports}}']).split('\n').filter(Boolean).sort()
 const active=states.filter(l=>!l.includes(' exited ')).length
 const groups=[states,...[['network','ls'],['volume','ls'],['image','ls']].map(args=>d([...args,'-q']).split('\n').filter(Boolean).sort())]
 return {active,counts:groups.map(g=>g.length),hash:H(JSON.stringify(groups))}
}
const original=path.join(process.env.LOCALAPPDATA,'OesteSombrio/backups/prod-pre-b-20261214-7ecf48d3/recuperacao/restore2.cjs')
const bytes=fs.readFileSync(original)
ok(H(bytes)==='f85ea731c5ece5233c2e0fbdbf530114b89d164575365749d68b01d5b4ce3643')
let code=bytes.toString().replace('for(const t of c.trg){',`for(const v of c.relations.filter(x=>x.relkind==='v')){
 assert(v.name==='com13_integridade.situacoes_com20'&&v.reloptions.join(',')==='security_invoker=true')
 add('view','create view '+F(v.name)+' with (security_invoker=true) as '+v.def+'; alter view '+F(v.name)+' owner to '+I(v.owner))
}
for(const t of c.trg){`)
code=code.replace("const aclCode=",`for(const n of c.namespaces)if(!c.acl.some(x=>x.k==='SCHEMA'&&x.obj===n.name))add('schema','REVOKE ALL ON SCHEMA '+I(n.name)+' FROM PUBLIC')
const aclCode=`)
ok(code.includes("add('view'"))
const src=p('restore-live.cjs')
if(fs.existsSync(src))ok(read('restore-live.cjs')===code)
else fs.writeFileSync(src,code,{flag:'wx'})
proof.restoreScript=H(code)
const record=JSON.parse(read(stamp+'.json'))
const manifest=JSON.parse(open(paths[0],record.manifest))
ok(manifest.ref==='jxxhdqoyblykqiiyptsp'&&manifest.stamp===stamp)
const recovered=JSON.parse(open(paths[1],manifest.storage))
const unique=new Set()
for(const [i,{bytes,...info}] of recovered.entries()){
 const b=Buffer.from(bytes,'base64')
 ok(JSON.stringify(info)===JSON.stringify(manifest.files[i])&&info.sha===H(b)&&b.length===info.size)
 unique.add(info.id)
}
ok(unique.size===manifest.files.length)
proof.storage={count:unique.size,sha:H(JSON.stringify(recovered.map(x=>x.sha))),ms:Math.round(performance.now()-start)}
console.log('storage',proof.storage)
const input=open(paths[0],manifest.db),doc=JSON.parse(input),c=doc.catalog
ok(doc.meta.history===record.history&&doc.meta.ro==='on'&&doc.meta.primary&&doc.meta.tls)
ok(c.seq.length===1&&c.seq[0].sequencename==='refresh_tokens_id_seq'&&c.seqstate.length===1)
const image=JSON.parse(d(['image','inspect',img]))[0]
ok(image.Id===img&&image.Descriptor.digest===img&&image.Os==='linux'&&!Object.keys(image.Config.Volumes||{}).length)
ok(!fs.existsSync(state))
const free=()=>Math.floor(require('os').freemem()/1048576)
proof.free=[free()]
proof.before=inventory()
ok(proof.before.active<2&&free()>1100)
const name='os05-'+crypto.randomBytes(8).toString('hex')
const id=d(['create','--pull=never','--network','none','--read-only','--log-driver','none','--restart=no','--tmpfs','/lab:rw,size=360m,mode=1777','--memory','640m','--memory-swap','640m','--name',name,'--label','oeste.final05='+name,'--entrypoint','sleep',img,'infinity'])
ok(/^[a-f0-9]{64}$/.test(id))
const created=d(['inspect','--format','{{.Created}}',id])
fs.writeFileSync(state,JSON.stringify({id,name,created}),{flag:'wx'})
try{
 ok(!identity().State.Running&&inventory().active<=2)
 d(['start',id]);guard()
 proof.peak=inventory().active
 proof.instance=H(id+name+created)
 console.log('tmpfs',proof.peak)
 const init='umask 077; initdb -D /lab/cluster --no-locale -E UTF8 --auth-local=peer --auth-host=scram-sha-256 >/dev/null && pg_ctl -D /lab/cluster -l /lab/cluster/server.log -o "-p 5433 -k /lab -c listen_addresses= -c shared_buffers=16MB -c max_connections=12 -c wal_level=logical -c shared_preload_libraries=pg_net,pg_stat_statements -c pg_net.database_name=postgres -c log_statement=none -c log_min_error_statement=panic -c log_error_verbosity=terse" -w start'
 execute(['bash','-ceu',init])
 ok(sql('postgres',"select current_setting('server_version') like '17.12%' and current_setting('listen_addresses')=''")==='t')
 sql('postgres','create database clone133qa template template0;')
 proof.free.push(free())
 ok(free()>=768)
 const t=performance.now()
 const child=cp.spawnSync(process.execPath,[src,'clone133qa'],{cwd:lab,input:input.toString('base64'),windowsHide:true,timeout:150000,encoding:'utf8',maxBuffer:4e6})
 if(child.status!==0){
  console.error(child.status,child.stderr.split('\n').filter(s=>s.startsWith('SQL ')).slice(-1),child.stderr.match(/restore-live.cjs:\d+/)?.[0])
  throw Error('restore')
 }
 const data=JSON.parse(child.stdout)
 ok(data.tables===record.tables&&data.rows===record.rows&&!data.diff.length)
 proof.database={...data,ms:Math.round(performance.now()-t)}
 console.log('rows',data.tables,data.rows)
 require('./compare.cjs')({doc,proof,sql,base,catalog,H})
 proof.free.push(free())
 execute(['pg_ctl','-D','/lab/cluster','-m','fast','-w','stop'])
 proof.complete=true
}finally{
 if(identity().State.Running)d(['stop','-t','10',id])
 ok(!identity().State.Running)
 d(['rm',id])
 proof.after=inventory()
 proof.clean=JSON.stringify(proof.before)===JSON.stringify(proof.after)
 proof.ms=Math.round(performance.now()-start)
 proof.end=new Date().toISOString()
 fs.renameSync(state,p(name+'.closed'))
 fs.writeFileSync(p(name+'.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'})
 console.log('clean',proof.clean,proof.ms,name)
 ok(proof.clean)
}
