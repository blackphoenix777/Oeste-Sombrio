'use strict'
const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const {setTimeout:wait}=require('node:timers/promises')
const {hash}=require('./transporte.cjs')
const {duty,picture,bin}=require('./sonda.cjs')
const {fixture}=require('./fixtures.cjs')
const {accept}=require('./cenarios.cjs')
const no=(p,codes=['42501'])=>ok.rejects(p,e=>codes.includes(e.code))
const sid=a=>JSON.parse(Buffer.from(a.access_token.split('.')[1],'base64url')).session_id
const stamp=v=>hash(JSON.stringify(v))
async function denied(L,label,run,codes,projection){
 const before=await projection()
 await no(run(),codes)
 const after=await projection()
 ok.equal(before,after)
 L.put(label,{before,after,codes})
}
async function discovery(L,clock){
 const bucket='mesa-maps'
 const {mesa,mapa}=await L.room()
 const domain=L.legacy.mapa.old
 ok.equal((await L.one('select id from storage.objects where id=$1',[domain.id])).id,domain.id)
 const ctx=()=>L.photo('gm',mesa,null,true)
 const bytes=picture(),op=U()
 const attempt=(d,actor='gm')=>L.call(actor,'r1_preparar',{ctx:d,operacao:op,mapa,extensao:'png',digest:hash(bytes),tamanho:bytes.length})
 const snapshot=async()=>stamp(await L.one(`select to_jsonb(m) mesa,
  (select count(*) from db2.recibos where op=$2) r,(select count(*) from r1.versoes where op=$2) v,
  (select count(*) from db2.arquivos where op=$2) b from public.mesas m where m.id=$1`,[mesa,op]))
 const check=async(state)=>{
  const h=(await ctx()).r1.capacidades.objetos
  ok.equal(h.catalogo,'instalado');ok.equal(h.operacao,state)
 }
 await check('desconhecida')
 const initial=await ctx()
 await denied(L,'sem_sinais',()=>attempt(initial),['55000'],snapshot)
 const count=async()=>Number((await L.one('select count(*) n from cor2.ciclos where destino=$1',[bucket])).n)
 const before=await count()
 L.forbidden=domain.key
 const [x,y]=await Promise.all([L.sonda.ensure(clock,bucket),L.sonda.ensure(clock,bucket)])
 delete L.forbidden
 ok.equal(x,y);ok.equal(await count(),before+1)
 await check('comprovada')
 await no(duty(L,'publicar',[L.run,x]),['55000'])
 await no(duty(L,'publicar',[L.run,x],true))
 await no(duty(L,'publicar',[U(),x]),['P0002'])
 const fresh=await ctx()
 await denied(L,'adulterado',()=>attempt({...fresh,geracao:U()}),['42501'],snapshot)
 await denied(L,'troca',()=>attempt(fresh,'out'),['42501'],snapshot)
 for(const response of [undefined,null,{code:'PGRST202'},{status:404},{...fresh,r1:null},fresh]){
  const current={...fresh,visita:U(),cap:'objetos'}
  ok.throws(()=>accept(response,current),e=>e.code==='CONTEXTO')
 }
 await L.outage(clock,async proof=>{
  await duty(L,'invalidar',[L.run,bucket,'storage','indisponivel',bin(proof)])
  await check('indisponivel')
  await denied(L,'quedaReal',()=>attempt(fresh),['55000'],snapshot)
 })
 const old=await L.one("select (db1.ler()).ep::text ep,geracao from db2.servico")
 await L.one('update db2.servico set geracao=gen_random_uuid() returning geracao')
 ok.notEqual((await ctx()).geracao,old.geracao)
 await denied(L,'geracao',()=>attempt(fresh),['55000'],snapshot)
 await check('desconhecida')
 await L.sonda.qualify(clock,['perfil',bucket])
 const live=await ctx()
 // Perda da testemunha na fixture. Não se fabricam registros positivos.
 await L.one("delete from r1.sinais where geracao=$1 and ep=$2 and bucket=$3 and fonte='verificador' returning seq",[live.geracao,live.epoca,bucket])
 await check('desconhecida')
 await denied(L,'verificador',()=>attempt(live),['55000'],snapshot)
 for(const state of ['indisponivel','ausente','contraditoria']){
  // Prova negativa do contrato de admissão, separada da interrupção real do serviço.
  await duty(L,'invalidar',[L.run,bucket,'storage',state,bin(stamp([L.run,live.geracao,bucket,state,op]))])
  await check(state)
  await denied(L,state,()=>attempt(live),['55000'],snapshot)
  if(state==='indisponivel'){
   const p=await L.photo('p',null,null,true)
   const r=await L.call('p','r1_perfil',{ctx:p,operacao:U(),titular:p.ator,nome:'Parcial'})
   ok.equal((await L.one('select nome from public.usuarios where id=$1',[p.ator])).nome,'Parcial')
   ok.equal((await L.call('p','comprovante',{mesa:null,operacao:r.op})).situacao,'confirmado')
  }
 }
 await wait(30500)
 await check('expirada')
 await denied(L,'expirada',()=>attempt(live),['55000'],snapshot)
 const obsolete=await ctx()
 await L.phase('fechado')
 await no(L.sonda.open(bucket,bytes),['55000'])
 await L.phase('conciliar');await L.phase('mediado')
 for(const k of ['gm','p','b','out'])await L.auth(k)
 await denied(L,'epoca',()=>attempt(obsolete),['42501','55000'],snapshot)
 await L.bind(clock)
 const t=await L.one("select op,etapa from cor2.ciclos where destino='perfil' order by seq desc limit 1")
 ok.equal(t.etapa,'publicado')
 await no(duty(L,'ensaio',[t.op],true))
 await L.sonda.qualify(clock,['character-portraits',bucket])
 await check('comprovada')
}
async function pairs(L,clock){
 const {mesa}=await L.room(),id=U()
 await L.act('p','criar_ficha',{id,nome:'Modelo',tipo:'npc'})
 await L.sonda.qualify(clock,['perfil','modelo','mesa','nota'])
 for(const [k,actor,room,model,terms] of [
  ['perfil','p',null,null,{titular:L.accounts.p.user.id,nome:'Dupla'}],
  ['modelo','p',null,id,{alvo:id,nome:'Modelo II',nivel:2}],
  ['mesa','gm',mesa,null,{alvo:mesa,nome:'Mesa II',descricao:null}],
  ['nota','gm',mesa,null,{acao:'incluir',alvo:U(),pai:null,tipo:'pasta',nome:'Pasta',conteudo:null,confirmar:false}]
 ]){
  const d=await L.photo(actor,room,model,true),o=U()
  const run=a=>L.call(a,'r1_'+k,{ctx:d,operacao:o,...terms})
  const state=async()=>stamp(await L.one(`select
   (select to_jsonb(u) from public.usuarios u where id=$1) u,(select to_jsonb(f) from public.fichas f where id=$2) f,
   (select to_jsonb(m) from public.mesas m where id=$3) m,(select count(*) from db2.recibos where op=$4) r`,[d.ator,id,mesa,o]))
  await denied(L,k+'.terceiro',()=>run('out'),['42501'],state)
  const before=await state(),z=await run(actor)
  ok.equal(z.op,o);ok.notEqual(await state(),before)
  const after=await state();ok.deepEqual(await run(actor),z);ok.equal(await state(),after)
  await denied(L,k+'.divergente',()=>L.call(actor,'r1_'+k,{ctx:d,operacao:o,...terms,nome:'Outro'}),['PT409'],state)
  L.put(k,{before,after})
 }
 await no(L.photo('out',mesa,null,true))
 // O autor perdeu a licença. O comprovante continua mínimo e não readmite a escrita.
 const d=await L.photo('gm',mesa,null,true),o=U()
 await L.call('gm','r1_mesa',{ctx:d,operacao:o,alvo:mesa,nome:'Recibo',descricao:null})
 await L.one('update db1.sessoes set revogada=clock_timestamp() where sid=$1 returning sid',[d.sessao])
 ok.deepEqual(await L.call('gm','comprovante',{mesa,operacao:o}),{op:o,situacao:'confirmado'})
 await no(L.call('gm','r1_mesa',{ctx:d,operacao:U(),alvo:mesa,nome:'Sem licença',descricao:null}))
 await L.auth('gm')
}
async function licenses(L,clock,kind,k,mode){
 const isFile=['preparar','vincular','retirar','retomar'].includes(k)
 const actor=['perfil','modelo'].includes(k)?'p':'gm'
 const user=L.accounts[actor].user.id,op=U()
 let m=null,f=null,fixtureState,terms,d
 if(isFile){
  fixtureState=await fixture(L,clock,'mapa','licenca')
  const {a,c}=fixtureState
  m=a.scope.mesa
  if(k==='preparar')terms={mapa:a.scope.mapa,extensao:'png',digest:hash(a.png),tamanho:a.png.length}
  if(k==='vincular'){
   const t=await c.prepare(await c.discover(),a.png)
   await c.upload(t,a.png);await c.verify(t.op,a.png);terms={intencao:t.op}
  }
  if(k==='retirar'||k==='retomar'){
   const x=await a.original();await c.verify(x.op,a.png)
   terms={intencao:x.op,modo:'excluir',confirmar:true}
   if(k==='retomar'){
    const rm=await c.remove(await c.discover(),x.op,'excluir')
    const drain=await a.drain({op:x.op,action:rm.op,bucket:a.scope.bucket,key:x.key})
    await a.technical('drenado',[x.op,rm.op,drain.utc,drain.hash])
    await c.verify(x.op,a.png)
    terms={intencao:x.op,retirada:rm.op}
   }
  }
 }else{
  if(k==='modelo'){f=U();await L.act('p','criar_ficha',{id:f,nome:'Modelo',tipo:'npc'})}
  if(['mesa','nota'].includes(k))m=(await L.room()).mesa
  terms={perfil:{titular:user,nome:'Alterado'},modelo:{alvo:f,nome:'Teste',nivel:3},
   mesa:{alvo:m,nome:'Teste',descricao:null},nota:{acao:'incluir',alvo:U(),pai:null,tipo:'pasta',nome:'P',conteudo:null,confirmar:false}}[k]
  await L.sonda.ensure(clock,k)
 }
 d=await L.photo(actor,m,f,true)
 const args={ctx:d,operacao:op,...terms}
 const projection=async()=>stamp(await L.one(`select
 (select to_jsonb(u) from public.usuarios u where id=$1) u,(select to_jsonb(m) from public.mesas m where id=$2) m,
 (select to_jsonb(f) from public.fichas f where id=$3) f,(select count(*) from db2.recibos where op=$4) n,
 (select jsonb_agg(to_jsonb(x) order by x.op) from db2.arquivos x where mesa=$2) b`,[user,m,f,op]))
 await denied(L,kind+'.terceiro',()=>L.call('out','r1_'+k,args),['42501'],projection)
 await L.one(mode==='licencaRevogada'?'update db1.sessoes set revogada=clock_timestamp() where sid=$1 returning sid':
  "update db1.sessoes set limite=clock_timestamp()-interval '1 second' where sid=$1 returning sid",[d.sessao])
 await denied(L,kind,()=>L.call(actor,'r1_'+k,args),['42501'],projection)
 await L.auth(actor)
 if(k==='retomar'){
  const {a,c}=fixtureState
  await c.resume(await c.discover(),terms.intencao,terms.retirada)
  await c.erase({op:terms.intencao},{op:terms.retirada,resultado:{caminho:(await c.observe(terms.intencao)).caminho}})
 }
 if(fixtureState)await fixtureState.a.finish()
}
module.exports={discovery,pairs,licenses}
