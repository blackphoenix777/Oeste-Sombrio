'use strict'
const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {client}=require('./cliente.cjs'),{observer}=require('./observador.cjs')
const {duty,picture,bin}=require('./sonda.cjs')
const {hash,active,versioned,send,route,uuid,scenario}=require('./transporte.cjs')
const gif=Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==','base64')
const sid=a=>JSON.parse(Buffer.from(a.access_token.split('.')[1],'base64url')).session_id
const digest=r=>hash(JSON.stringify(r))
async function scope(L,k){
 const s=await L.room()
 if(k==='mapa')return s
 const ficha=U()
 await L.act('p','criar_ficha',{id:ficha,nome:'Retrato',tipo:'jogador'},s.mesa)
 return {...s,ficha,mapa:null,bucket:'character-portraits'}
}
// Somente no intervalo de preparação após 11 e antes de 12.
async function legacy(L,clock,k){
 const s=await scope(L,k),png=picture(),{mesa,ficha,mapa,bucket}=s,a=mapa?'gm':'p'
 const r=await L.act(a,'objeto',{mapa,extensao:'png',metodo:'enviar'},mesa,ficha)
 const key=r.resultado.caminho
 const response=await fetch('http://127.0.0.1:56385'+route(bucket,key),{
  method:'POST',headers:{Authorization:'Bearer '+L.accounts[a].access_token,'Content-Type':'image/png'},
  body:png,signal:AbortSignal.timeout(10000),redirect:'error'})
 ok.equal(response.status,200)
 if(mapa){
  // A fachada de 05 só aceita nome e grade. Preparação sintética anterior à fronteira.
  await L.one(`update public.mesas set mapas=jsonb_set(mapas,'{0}',(mapas->0)||
   jsonb_build_object('storage_path',$1::text,'url',$1::text||'?t=1'))
   where id=$2 and mestre_id=$3 and mapas->0->>'id'=$4 and mapas->0->>'storage_path' is null
   returning id`,[key,mesa,L.accounts.gm.user.id,mapa])
 }
 else{
  // Inserir unicamente a representação histórica da fixture de laboratório, nunca metadados.
  const url='http://127.0.0.1:56385/object/public/'+bucket+'/'+key
  await L.one(`update public.fichas set retrato_url=$1,dados=dados||jsonb_build_object('retrato_url',$1::text)
   where id=$2 and usuario_id=$3 and mesa_id=$4 and retrato_url is null returning id`,
   [url,ficha,L.accounts[a].user.id,mesa])
 }
 const z=await L.one('select id,version from storage.objects where bucket_id=$1 and name=$2 and owner_id=$3',[bucket,key,L.accounts[a].user.id])
 const read=await observer(L,clock).physicalRead({op:r.op,bucket,key,version:z.version})
 ok.equal(read.hash,hash(png))
 return {s,png,old:{op:r.op,key,id:z.id,version:z.version,size:png.length,hash:read.hash}}
}
async function fixture(L,clock,k,n){
 const prior=n==='S04.legado'?L.legacy[k]:null
 const s=prior?.s||await scope(L,k),{mesa,mapa,ficha,bucket}=s
 const own=mapa?'gm':'p',who={owner:own,reader:'b',visitor:'b',third:'out'}
 const png=prior?.png||picture(),otherPng=picture()
 const files=new Map([png,gif,otherPng].map(b=>[hash(b),b]))
 const actor=w=>L.accounts[who[w]].user.id,token=w=>L.accounts[who[w]].access_token
 const origin=observer(L,clock)
 const write=(source,op,facts)=>require('node:fs').appendFileSync('fontes21.ndjson',JSON.stringify({
  source,run:L.run,scope:k+'.'+n,op,resource:mapa||ficha,utc:new Date().toISOString(),facts
 })+'\n')
 const observe={}
 for(const fn of ['physicalRead','physicalAbsence'])observe[fn]=async x=>{
  const r=await origin[fn](x)
  write('volume',x.op,{fn,key:hash(x.key),version:r.version,size:r.size,hash:r.hash,entries:r.entries})
  return r
 }
 const rows=()=>L.rows(`select v.op,v.estado,v.digest,v.caminho,v.objeto,v.versao,c.retirada,c.encerrado
   from r1.versoes v join r1.controle c using(op) where v.mesa=$1 and v.ator=$2 order by v.op`,[mesa,actor('owner')])
 const data=()=>L.one(`select m.xmin::text rev,m.mapas,(select revisao::text from public.mesa_mapa_sinais where mesa_id=m.id) sinal,m.mapa_ativo_jogadores_id ativo,m.cena_ativa cena,
  f.retrato_url retrato,f.dados-'retrato_url' outros,f.xmin::text revf,
  (select jsonb_agg(to_jsonb(t) order by t.id) from public.mesa_tokens t where t.mesa_id=m.id) tokens
  from public.mesas m left join public.fichas f on f.id=$2 where m.id=$1`,[mesa,ficha])
 const keyOf=d=>mapa?active(mesa,d.mapas.find(x=>x.id===mapa)):d.retrato?.split('/character-portraits/')[1]
 const stable=d=>digest([d.ativo,d.cena,d.tokens,d.outros,d.mapas.map(({url,storage_path,...rest})=>rest)])
 const snap=async()=>digest([await data(),await rows(),await L.rows('select op,comando from db2.recibos where sala=$1 order by op',[mesa])])
 const project=async op=>digest(await L.one(`select (select count(*) from db2.recibos where op=$1) r,
 (select count(*) from db2.auditoria where op=$1) a,(select count(*) from r1.versoes where op=$1) v,
 (select count(*) from db2.arquivos where op=$1) t`,[op]))
 const ensure=()=>L.sonda.ensure(clock,bucket)
 await ensure()
 let old,baseline,shared,start,recoveryClock,seenFault,other,held,restore
 const proofs=[]
 const technical=async(name,args)=>{
  if(['drenado','atestar_ausencia'].includes(name))args[args.length-1]=bin(args.at(-1))
  if(name==='atestar_ausencia')await L.sonda.ensure(recoveryClock||clock,bucket)
  await ok.rejects(duty(L,name,args,true),e=>e.code==='42501')
  return duty(L,name,args)
 }
 const get=async z=>{
  const m=await L.one("select id,version,metadata->>'size' size from storage.objects where bucket_id=$1 and name=$2",[bucket,z.key])
  const res=await send(clock.operation(z.op),c.physical(z.key,'GET'),true)
  ok.equal(res.status,200);ok.equal(hash(res.data),z.hash)
  const read=await observe.physicalRead({op:z.op,bucket,key:z.key,version:m.version})
  ok.equal(read.hash,z.hash)
  return {op:z.op,id:m.id,key:z.key,version:m.version,hash:read.hash,size:+m.size}
 }
 const share=async value=>{
  if(!shared){shared=U();await L.act('p','criar_ficha',{id:shared,nome:'Vizinha',tipo:'jogador'},mesa)}
  await L.act('p','editar_ficha',{alterar:{anotacoes:value},remover:[]},mesa,shared)
 }
 const seed=async(bytes,prev=null)=>{
  const t=await c.prepare(await c.discover(),bytes,bytes===gif?'gif':'png')
  await c.upload(t,bytes)
  const z=await c.verify(t.op,bytes,prev)
  await c.link(await c.discover(),t.op)
  return {...z,op:t.op}
 }
 const a={write,scope:s,png,otherPng,gif,actor,token,technical,reader:'reader',...observe,
  owned:L.owned,storageId:L.storageId,independent:()=>L.E.db('supabase_admin'),
  projection:project,independentProjection:project,loser:U(),snapshot:snap,
  visitor:()=>mapa?c.discover('visitor'):c.discover(),previousOrNull:async()=>old||null,readOriginal:()=>get(old),
  async original(opts={}){
   if(!old)old=prior?prior.old:await seed(png)
   if(opts.legacy)ok.equal((await rows()).length,0)
   if(opts.shared)await share('http://127.0.0.1:56385/object/authenticated/'+bucket+'/'+old.key)
   if(opts.superseded)other=await seed(gif,old)
   baseline=await data()
   if(!opts.superseded)ok.equal(keyOf(baseline),old.key)
   return old
  },
  async requireSwap(v,z,prev){
   const d=await data(),next=await c.discover()
   ok.equal(stable(d),stable(baseline));ok.equal(keyOf(d),z.key)
   ok.notEqual(mapa?next.revMesa:next.revisaoFicha,mapa?v.revMesa:v.revisaoFicha)
   if(mapa){
    ok(versioned.test(z.key));ok.equal(BigInt(d.sinal),BigInt(baseline.sinal)+1n)
    ok.throws(()=>active(mesa,d.mapas.find(e=>e.id===mapa),true),e=>e.code==='INCOMPATIVEL')
    const q=await send(clock.operation(),c.physical(z.key,'GET',null,'reader'),true)
    ok.equal(q.status,200);ok.equal(hash(q.data),z.hash)
   }
   const all=await rows()
   ok.equal(all.filter(x=>x.estado==='ativo'&&x.caminho===z.key).length,1)
   if(prior)ok.equal((await L.rows('select 1 from r1.historico where bucket=$1 and caminho=$2',[bucket,prev.key])).length,1)
   else ok.equal(all.find(x=>x.op===prev.op).estado,'superado')
   proofs.push(digest([z,prev,stable(d)]))
  },
  async requireUniqueWinner(w,l){
   const all=await rows()
   ok.equal(all.filter(x=>x.estado==='ativo').length,1)
   ok.equal(all.find(x=>x.estado==='ativo').op,w)
   ok(!all.some(x=>x.op===l));ok.deepEqual(await get(old),old)
   ok.equal((await L.rows('select 1 from db2.arquivos where op=$1',[l])).length,0)
   ok.equal(keyOf(await data()),all.find(x=>x.op===w).caminho)
   ok.equal(await L.files(clock),initialFiles+2)
  },
  async requireOtherIntact(){ok.deepEqual(await get(other),other);ok.equal(keyOf(await data()),other.key)},
  async hold(){
   held=await L.E.db('supabase_admin')
   await held.query('begin')
   await held.query('select id from public.mesas where id=$1 for update',[mesa])
   return {release:async()=>{try{await held.query('rollback')}finally{await held.end();held=null}}}
  },
  async effectsOfLoser(){return (await L.rows('select 1 from db2.auditoria where op=$1',[a.loser])).length},
  async waitExpiry(op){
   const z=await L.one('select extract(epoch from limite-clock_timestamp())*1000 ms from db2.arquivos where op=$1',[op])
   ok(+z.ms<clock.remaining()-20000)
   await wait(Math.max(0,Math.ceil(+z.ms))+50)
  },
  async inspectInFlight(op){ok.equal((await c.observe(op)).estado,'reservado')},
  async recovery(op){
   const x=await c.observe(op)
   if(x.id){
    const result=await observe.physicalRead({op,bucket,key:x.caminho,version:x.version}).catch(()=>null)
    if(!result||result.hash!==x.digest)await duty(L,'classificar',[op,result?'divergencia':'inconclusivo'])
    throw Error('CHEGADA_PENDENTE')
   }
   recoveryClock=scenario(L.run,k+'.'+n+'.retorno',Math.max(1,Math.floor(clock.remaining()/1000)),L.emit,{pending:new Set(),reconciled:new Set()})
  },
  async drain(x){return L.drain(recoveryClock||clock,x)},
  async absentAfterDrain(op){
   const z=await c.observe(op);ok.equal(z.estado,'removido');ok.equal(z.id,null)
   ok.equal((await observe.physicalAbsence({bucket,key:z.caminho,op,action:op})).entries,0)
  },
  async lateDenied(t){
   const r=await send(clock.operation(),c.physical(t.resultado.caminho,'POST',png))
   ok([400,401,403,409].includes(r.status))
  },
  async injectObservationFault(label,op){
   const z=await c.observe(op);ok(z.id&&z.version)
   const physical=await observe.physicalRead({bucket,key:z.caminho,version:z.version,op})
   // Perda de uma fonte no consumidor. Não produzir metadados falsos nem adulterar o volume.
   const meta=label==='S07.semMeta'?undefined:z
   const bytes=label==='S07.semBytes'?undefined:physical
   ok(!meta||!bytes);seenFault={op,unavailable:!meta?'meta':'bytes',physical:physical.hash}
  },
  async proveUncertain(op){
   ok.equal(seenFault.op,op);ok.equal((await c.observe(op)).estado,'reservado')
   await c.verify(op,png);proofs.push(digest(seenFault))
  },
  async disconnectBeforeLink(op){
   const conn=await L.E.db('supabase_admin')
   try{ok.equal((await conn.query("select count(*)::int n from r1.versoes where op=$1 and estado='reservado'",[op])).rows[0].n,1)}
   finally{await conn.end()}
   start=await L.start()
  },
  async waitReadyWithProof(){await L.ready(clock,start);await ensure()},
  async requirePreviousPointer(){ok.equal(keyOf(await data()),old.key);ok.deepEqual(await get(old),old)},
  async revoke(){await L.one('update db1.sessoes set revogada=clock_timestamp() where sid=$1 returning sid',[sid(L.accounts[own])])},
  async reenter(){await L.auth(own);await ensure()},
  async logoutAndRenew(){
   const previous=L.accounts[own]
   await L.closeSessions([previous]);await a.reenter()
   ok.notEqual(sid(previous),sid(L.accounts[own]))
  },
  async secondIntent(){
   const t=await c.prepare(await c.discover(),otherPng)
   await c.upload(t,otherPng)
   const priorRow=(await rows()).find(x=>x.estado==='ativo')
   await c.verify(t.op,otherPng,await get({key:priorRow.caminho,hash:priorRow.digest,op:priorRow.op}))
   return t.op
  }
 }
 const c=client(L.E,a,s,clock),initialFiles=await L.files(clock)
 if(['S07','S09','S15'].includes(n))await a.original()
 a.after=async trace=>{
  if(trace)proofs.push(digest(trace))
  const all=await rows(),post=await data()
  if(old&&!n.startsWith('S11')&&n!=='S13')ok.deepEqual(await get(old),old)
  for(const x of all){
   if(x.estado==='ativo'){
    ok.equal(keyOf(post),x.caminho)
    await c.verify(x.op,files.get(x.digest),null,false)
   }
   ok.equal((await L.rows('select 1 from db2.recibos where op=$1',[x.op])).length,1)
  }
  return {db:digest([all,post]),proofs,physical:await L.files(clock)}
 }
 a.finish=async()=>{
  if(held){await held.query('rollback');await held.end()}
  if(shared)await share('')
  for(const x of (await rows()).sort((u,v)=>Number(u.estado==='ativo')-Number(v.estado==='ativo'))){
   if(x.estado==='removido')continue
   await ensure()
   const mode={superado:'coletar',ativo:'excluir',verificado:'abandonar'}[x.estado]
   ok(mode,'PENDENTE')
   const p=await c.observe(x.op)
   const original=await L.one('select anterior,anterior_id,anterior_versao from r1.controle where op=$1',[x.op])
   let ante
   if(mode==='abandonar'&&original.anterior){
    const y=(await rows()).find(z=>z.caminho===original.anterior)
    ante=await get({op:y.op,key:y.caminho,hash:y.digest})
   }
   await c.verify(x.op,files.get(p.digest),ante)
   const rm=await c.remove(await c.discover(),x.op,mode)
   await c.erase(x,rm)
  }
  ok.equal(await L.files(clock),initialFiles)
 }
 return {a,c,rows,data,snap}
}
module.exports={fixture,scope,legacy}
