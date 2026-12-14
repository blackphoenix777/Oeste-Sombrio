// Processo portátil, JWTs sintéticos locais. Sem login GoTrue.
const {spawn}=require('child_process'),{once}=require('events'),fs=require('fs')
const {dir,hash}=require('./pg.cjs'),{randomBytes,createHmac,randomUUID}=require('crypto')
const ok=require('node:assert/strict')
module.exports=async(x,ids,m,f,buy,craft)=>{
 const exe=dir+'/postgrest.exe'
 ok.equal(hash(fs.readFileSync(exe)),'f98c15b8c726548179917a5e72d418cf35b0b413e0c3a4348243eff57c02bce2')
 const secret=randomBytes(32).toString('hex'),pw=randomBytes(24).toString('hex')
 const base='http://127.0.0.1:56493'
 const gate=require('net').createServer()
 gate.listen(56493,'127.0.0.1')
 await once(gate,'listening');await new Promise(r=>gate.close(r))
 await x.query("alter role authenticator login noinherit password '"+pw+"'; grant authenticated,anon to authenticator")
 let child
 const records=[]
 try{
 const env={SystemRoot:process.env.SystemRoot,Path:dir+'/package/native/bin;'+process.env.SystemRoot+'/System32',TEMP:dir,TMP:dir,
 PGRST_DB_URI:'postgresql://authenticator:'+pw+'@127.0.0.1:56492/'+x.database+'?sslmode=disable',
 PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:secret,
 PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:'56493',PGRST_DB_POOL:'3',PGRST_LOG_LEVEL:'error'}
 child=spawn(exe,[],{env,cwd:dir,windowsHide:true,stdio:'ignore'})
 await once(child,'spawn')
 for(let i=0;i<120;i++){
 if(child.exitCode!==null)throw Error('PostgREST saiu '+child.exitCode)
 try{if((await fetch(base,{signal:AbortSignal.timeout(1000),redirect:'error'})).ok)break}catch{}
 await new Promise(r=>setTimeout(r,90))
 }
 const part=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
 const jwt=a=>{
 const payload=part({alg:'HS256',typ:'JWT'})+'.'+part({sub:ids[a],role:'authenticated',is_anonymous:a==='guest',exp:Math.floor(Date.now()/1000)+120})
 return payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url')
 }
 async function call(a,body,status=200){
 const action=body.p_acao||'inventario'
 const r=await fetch(base+'/rpc/plat02_'+(body.p_acao?'pessoal':'inventario'),{method:'POST',headers:{'Content-Type':'application/json',...a==='anon'?{}:{Authorization:'Bearer '+jwt(a)}},body:JSON.stringify({p_mesa:m,p_ficha:f.p,...body}),signal:AbortSignal.timeout(3000),redirect:'error'})
 const data=await r.json()
 records.push([a,action,r.status,data.code||data.situacao||'leitura'])
 ok.equal(r.status,status,JSON.stringify(records))
 return data
 }
 const foto=async a=>(await call(a,{})).atualizada
 await call('anon',{},401);await call('out',{},403);await call('b',{},403)
 await call('guest',{},403)
 const ask=async(t,args,a='p')=>({p_op:randomUUID(),p_acao:t,p_atualizada:await foto(a),p_args:args})
 const p=await ask('comprar',buy)
 const receipt=await call('p',p)
 ok.deepEqual(await call('p',p),receipt)
 await call('p',{...p,p_op:randomUUID()},409)
 await call('p',await ask('consumir',{item:receipt.item,versao:1,quantidade:1}))
 const pend=await call('p',await ask('fabricar',craft))
 const done=await call('gm',await ask('decidir',{intencao:pend.op,resultado:'sucesso',total:10,dificuldade:8,motivo:'A2',receita:false,ferramentas:true},'gm'))
 ok((await call('p',{})).itens.some(i=>i.id===done.item))
 return records
 }finally{
 if(child?.pid&&child.exitCode===null){const end=once(child,'exit');child.kill('SIGTERM');await end}
 await x.query('revoke authenticated,anon from authenticator;alter role authenticator nologin password null')
 }
}
