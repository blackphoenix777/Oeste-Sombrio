const fs=require('fs'),E=require('./env.cjs'),{randomUUID:U}=require('crypto'),ok=require('node:assert/strict')
ok.equal(E.tag,'plat02db1-74d9a1')
const report=[],put=(k,v)=>{report.push([k,v]);fs.writeFileSync('checks18.json',JSON.stringify(report));console.log(k)}
const wait=n=>new Promise(r=>setTimeout(r,n))
const auths=JSON.parse(fs.readFileSync('.actors')),acc={},sessions=[]
const request=async(service,name,actor,body,verb='POST',extra={})=>{
 const response=await fetch('http://127.0.0.1:'+E.ports[service]+'/'+name,{method:verb,headers:{'Content-Type':'application/json',...(actor?{Authorization:'Bearer '+acc[actor].access_token}:{}),...extra},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)})
 const text=await response.text(),v=text?JSON.parse(text):null
 if(!response.ok)throw Object.assign(Error(v?.message||'HTTP '+response.status),{code:v?.code||response.status,status:response.status})
 return v
}
const rpc=(k,a,p)=>request('rest','rpc/'+k,a,p)
const get=(k,a)=>request('rest',k,a,null,'GET',{'Accept-Profile':'public'})
const sid=k=>JSON.parse(Buffer.from(acc[k].access_token.split('.')[1],'base64url')).session_id
const ctx=(a,mesa=null,ficha=null)=>rpc('fotografia',a,{mesa,ficha,visita:U(),protocolo:2})
const act=(name,a,c,p,op=U())=>rpc(name,a,{ctx:c,operacao:op,...p})
const cmd=(name,a,c,p,op=p.p_op||U())=>act('cmd_'+name,a,c,p,op)
let admin,step='boot',cx
const q=async(s,p=[],c=admin)=>(await c.query(s,p)).rows
const one=async(...args)=>(await q(...args))[0]
const state=async()=>one('select * from db1.ler()')
const phase=async target=>+(await one("select db1.transitar($1,$2,'DB2') ep",[(await state()).ep,target])).ep
const login=async(k,enable=true)=>{
 acc[k]=await request('auth','token?grant_type=password',null,auths[k])
 sessions.push(acc[k])
 if(enable)await q('select db1.habilitar($1)',[sid(k)])
}
let queryHash
const snap=async()=>{
 if(!queryHash){
 const rel=await q("select format('%I.%I',n.nspname,c.relname) k from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','com13_integridade','xerife_6b','com14','db2','storage') and c.relkind='r' order by 1")
 queryHash="select encode(sha256(convert_to(jsonb_agg(d order by k)::text,'UTF8')),'hex') h from ("+
 rel.map(({k},j)=>"select "+j+" k,coalesce(jsonb_agg(v order by v),'[]') d from (select to_jsonb(t) v from "+k+" t) v").join(' union all ')+") z"
 }
 return (await one(queryHash)).h
}
const denied=async(label,fn,pattern,check=true)=>{
 const h=check?await snap():null
 let err;try{await fn()}catch(e){err=e}
 ok(err,'aceito '+label)
 if(!pattern.test(String(err.code)))throw err
 if(check)ok.equal(await snap(),h,'delta '+label)
 put(label,{status:err.status,code:err.code,hash:h})
}
const sheet=id=>one("select *,updated_at::text foto from public.fichas where id=$1",[id])
const authClaim=k=>JSON.stringify(JSON.parse(Buffer.from(acc[k].access_token.split('.')[1],'base64url')))
const begin=async(c,k)=>{await c.query('begin;set local role authenticated');await c.query("select set_config('request.jwt.claims',$1,true)",[authClaim(k)])}
async function run(){
 E.verify('auth');E.verify('rest')
 admin=await E.db('supabase_admin')
 ok.equal((await state()).fase,'fechado')
 const base=JSON.parse(fs.readFileSync('.case17'))
 const m=base.room.m,gm=base.room.gm
 await login('p',false)
 await login('gm',false)
 const closed=await ctx('gm',m,gm)
 ok.equal(closed.fase,'fechado')
 ok.equal(closed.custodia,'pessoal_protegido')
 const write=(c,op=U(),k='p',nome='Novo')=>act('editar_ficha',k,c,{alterar:{nome},remover:[]},op)
 await denied('fechado',()=>write(closed,U(),'gm'),/55000/)
 await denied('versao',()=>rpc('fotografia','gm',{mesa:m,ficha:gm,visita:U(),protocolo:77}),/22023/)
 const conc=await phase('conciliar')
 step='terminal'
 const terminal={mesa:m,operacao:U(),epoca:conc,familia:'coletivo',tipo:null,confirmar:true}
 const term=await rpc('terminal','gm',terminal)
 ok.equal(term.situacao,'encerrado')
 ok.deepEqual(await rpc('terminal','gm',terminal),term)
 const query={mesa:m,operacao:terminal.operacao,familia:'equipamento',tipo:null}
 ok.equal((await rpc('prova_historica','gm',query)).situacao,'encerrado')
 await denied('terminal sem confirmação',()=>rpc('terminal','gm',{...terminal,confirmar:false}),/22023/)
 await denied('livro indevido',()=>rpc('prova_historica','gm',{...query,familia:'todos'}),/22023/)
 const lookup={mesa:m,operacao:terminal.operacao,ficha:null}
 ok.equal((await rpc('consultar','gm',lookup)).situacao,'encerrado')
 await denied('consulta de removido',()=>rpc('consultar','p',lookup),/42501/)
 put('terminal confirmado',true)
 const ep=await phase('mediado')
 await denied('sessão anterior',()=>q('select db1.habilitar($1)',[sid('gm')]),/42501/)
 for(const k of ['p','gm','b','out','guest'])await login(k)
 const user=k=>acc[k].user.id
 step='descoberta'
 const gmctx=await ctx('gm',m,gm)
 ok.equal(gmctx.papel,'xerife')
 ok.equal(gmctx.epoca,String(ep))
 ok.equal(gmctx.provisao,true)
 await denied('ex-membro',()=>ctx('p',m,base.room.p),/42501/)
 await denied('recurso alheio',()=>ctx('gm',m,base.room.b),/42501/)
 await denied('foto truncada',()=>write({...gmctx,protocolo:0},U(),'gm'),/42501/)
 await denied('troca',()=>write(gmctx),/42501/)
 await denied('terminal mediado',()=>rpc('terminal','gm',terminal),/55000/)
 step='cadastro'
 const newCred={email:'lab'+U()+'@example.org',password:'Qa4!'+U()}
 const signup=await request('auth','signup',null,newCred)
 acc.new=signup;sessions.push(signup)
 ok.equal((await one('select count(*) n from public.usuarios where id=$1',[user('new')])).n,'1')
 await denied('cadastro sem licença',async()=>act('criar_mesa','new',await ctx('new'),{id:U(),nome:'Sem',descricao:null}),/42501/)
 put('cadastro e perfil',true)
 step='mesa'
 const id=U(),f=U(),m0=await ctx('gm'),create={id,nome:'Teste',descricao:null}
 await denied('mesa sem nome',()=>act('criar_mesa','gm',m0,{...create,nome:''}),/22023/)
 await act('criar_mesa','gm',m0,create)
 const room=await one('select * from mesas where id=$1',[id])
 ok.equal(room.mestre_id,user('gm'))
 await denied('convite errado',async()=>cmd('entrar_na_mesa_por_codigo','p',await ctx('p'),{p_codigo:'invalido'}),/22023/)
 await cmd('entrar_na_mesa_por_codigo','p',await ctx('p'),{p_codigo:room.codigo_convite})
 const p0=await ctx('p',id)
 ok.equal(p0.coletivo,'ausente');ok.equal(p0.provisao,false)
 put('mesa e ingresso',p0.papel)
 step='ficha'
 const novo={id:f,nome:'Inicial',tipo:'jogador'}
 await denied('tipo não reconhecido',()=>act('criar_ficha','p',p0,{...novo,tipo:'estranho'}),/22023/)
 await act('criar_ficha','p',p0,novo)
 const foto=()=>ctx('p',id,f)
 const original=await foto(),a=U()
 ok.equal((await get('fichas?select=id&id=eq.'+f,'p')).length,1)
 ok.equal((await get('fichas?select=id&id=eq.'+f,'out')).length,0)
 ok.equal((await get('fichas?select=id&id=eq.'+f,'gm')).length,1)
 await denied('foto livre',()=>act('editar_ficha','p',original,{alterar:{inventoryItems:[]},remover:[]}),/22023/)
 const first=await write(original,a)
 ok.deepEqual(await write(original,a),first)
 await denied('divergência',()=>write(original,a,'p','Outro'),/PT409/)
 await denied('CAS obsoleto',()=>write(original),/PT409/)
 ok.equal((await rpc('comprovante','p',{mesa:id,operacao:a})).situacao,'confirmado')
 ok.equal((await rpc('comprovante','out',{mesa:id,operacao:a})).situacao,'desconhecido')
 await denied('comprovante vazio',()=>rpc('comprovante','p',{mesa:id,operacao:null}),/22023/)
 await act('editar_ficha','p',await foto(),{alterar:{nota:null,descricao:'Outra'},remover:[]})
 ok.equal((await sheet(f)).dados.nota,null)
 await act('editar_ficha','p',await foto(),{alterar:{},remover:['nota']})
 ok(!('nota' in (await sheet(f)).dados))
 ok.equal((await sheet(f)).dados.descricao,'Outra')
 put('campos, CAS e replay',true)
 step='RET'
 const pericia='pericia-medicina',levels=[]
 for(let nivel=0;nivel<=10;nivel++){
 const v=await act('progressao','p',await foto(),{pericia,nivel})
 const faces=nivel===0?null:nivel<=5?[2+2*nivel]:[2+2*(nivel-5),12]
 ok.deepEqual(v.resultado.faces,faces)
 const d=(await sheet(f)).dados
 ok.equal([4,6,8,10,12].reduce((n,t)=>n+(d[pericia+'-d'+t]?(t-2)/2:0),d[pericia+'-d12-2']?5:0),nivel)
 levels.push(faces)
 }
 const mark=(await sheet(f)).dados[pericia+'-ret01']
 ok(mark)
 await write(await foto())
 ok.equal((await sheet(f)).dados[pericia+'-d12-2'],true)
 await act('progressao','p',await foto(),{pericia,nivel:9})
 ok.equal((await sheet(f)).dados[pericia+'-ret01'],mark)
 await denied('perícia desconhecida',async()=>act('progressao','p',await foto(),{pericia:'x',nivel:5}),/22023/)
 await denied('slot inválido',()=>q("select com13_integridade.ret01_faces($1,$2)",[{[pericia+'-d12-2']:true},pericia]),/PT409/)
 put('RET 0–10 e 10–9',levels)
 step='DML'
 const old={p_mesa:m,p_acao:'bloquear',p_op:U(),p_versao:gmctx.acesso}
 await denied('DML HTTP',()=>request('rest','fichas?id=eq.'+f,'p',{nome_personagem:'antigo'},'PATCH',{'Content-Profile':'public'}),/42501|PGRST205/)
 await denied('RPC HTTP',()=>request('rest','rpc/plat02_acesso','gm',old,'POST',{'Content-Profile':'public','User-Agent':'1.4.10','X-Version':'999'}),/42501|PGRST202/)
 cx=await E.db('authenticator')
 await begin(cx,'gm')
 await denied('RPC SQL',()=>q('select public.plat02_acesso($1,$2,$3,$4)',[m,old.p_op,old.p_acao,old.p_versao],cx),/42501/)
 await cx.query('rollback')
 await begin(cx,'p')
 await denied('DML SQL',()=>q("update public.fichas set nome_personagem='old' where id=$1",[f],cx),/42501/)
 await cx.query('rollback')
 step='licenças'
 const b0=await ctx('b',m,base.room.b)
 await q("update db1.sessoes set limite=clock_timestamp()-interval '1 second' where sid=$1",[sid('b')])
 await denied('expirada',()=>write(b0,U(),'b'),/42501/)
 await login('b')
 const current=await ctx('b',m,base.room.b)
 await q('update db1.sessoes set revogada=clock_timestamp() where sid=$1',[sid('b')])
 await denied('revogada',()=>write(current,U(),'b'),/42501/)
 await login('b')
 step='movimentos'
 const bf=base.room.b
 const bctx=()=>ctx('b',m,bf)
 const total=async()=>+(await one("select sum(coalesce((estado->>'qty')::int,1)) n from com13_integridade.equipamentos where mesa=$1 and not retirado",[m])).n
 const ler=()=>request('rest','rpc/plat02_ler_stash','b',{p_mesa:m,p_ficha:bf},'POST',{'Content-Profile':'public'})
 const args=async(dir,item)=>{
 const x=await ler()
 const obj=(dir==='depositar'?x.pessoais:x.estoque).find(t=>t.id===item)
 ok(obj)
 return {p_mesa:m,p_ficha:bf,p_op:U(),p_direcao:dir,p_item:item,p_quantidade:2,p_versao_item:obj.versao,p_versao_acesso:x.versaoAcesso,p_ficha_atualizada:x.fichaAtualizada,p_fundir:null,p_versao_destino:null}
 }
 const change=async(tipo,k)=>{let c=await ctx(k,m);return cmd('plat02_acesso',k,c,{p_mesa:m,p_op:U(),p_acao:tipo,p_versao:c.acesso})}
 await denied('participante sem controle',()=>change('bloquear','b'),/42501/)
 const oldctx=await bctx()
 await change('bloquear','gm')
 await denied('mudança de regime',()=>write(oldctx,U(),'b'),/PT409/)
 await change('liberar','gm')
 const dep=await args('depositar','b1'),c0=await bctx()
 await denied('quantidade divergente',()=>cmd('plat02_movimentar','b',c0,{...dep,p_quantidade:3}),/PT409|22023|55000/)
 const n=await total()
 const confirmed=await cmd('plat02_movimentar','b',c0,dep)
 const delta=await snap()
 ok.deepEqual(await cmd('plat02_movimentar','b',c0,dep),confirmed)
 ok.equal(await total(),n);ok.equal(delta,await snap())
 const withdraw=await args('retirar','b1')
 await cmd('plat02_movimentar','b',await bctx(),withdraw)
 ok.equal(n,await total())
 put('custódia e repetição',{n,efeitos:1,identidade:withdraw.p_item==='b1'})
 const cents=v=>BigInt(String(v).split('.')[0])*100n+BigInt((String(v).split('.')[1]||'').padEnd(2,'0'))
 const opening=cents((await sheet(bf)).dados.dinheiro)
 const personal={p_mesa:m,p_op:U(),p_ficha:bf,p_acao:'comprar',p_atualizada:(await sheet(bf)).foto,p_args:{lista:'equipamentos_comuns',modelo:'Velas comuns',quantidade:1}}
 const c1=await bctx()
 await denied('pessoal ação mista',()=>cmd('plat02_pessoal','b',c1,{...personal,p_acao:'encerrar'}),/22023/)
 const sale=await cmd('plat02_pessoal','b',c1,personal)
 ok.deepEqual(await cmd('plat02_pessoal','b',c1,personal),sale)
 ok.equal(cents((await sheet(bf)).dados.dinheiro),opening-10n)
 const priorPersonal=await snap()
 ok.deepEqual(await rpc('consultar','b',{mesa:m,operacao:personal.p_op,ficha:bf}),{...sale.resultado,repetido:true})
 ok.equal(await snap(),priorPersonal)
 put('saldo exato',true)
 step='modelo'
 const mod=U()
 await act('criar_ficha','p',await ctx('p'),{id:mod,nome:'Modelo',tipo:'npc'})
 const model=await ctx('p',null,mod)
 await denied('modelo sem vínculo',()=>act('vinculo','p',model,{destino:id}),/42501/)
 await denied('exclusão ambígua',()=>act('excluir_ficha','p',model,{confirmar:false}),/22023/)
 await act('excluir_ficha','p',model,{confirmar:true})
 ok(!(await sheet(mod)))
 await act('vinculo','p',await foto(),{destino:null})
 ok.equal((await sheet(f)).mesa_id,null)
 await act('vinculo','p',await ctx('p',null,f),{destino:id})
 ok.equal((await sheet(f)).mesa_id,id)
 put('modelo, desvínculo e vínculo',true)
 step='concorrência'
 const w=await foto()
 const race=await Promise.allSettled([write(w,U(),'p','A'),write(w,U(),'p','B')])
 ok.equal(race.filter(t=>t.status==='fulfilled').length,1)
 const failure=race.find(t=>t.status==='rejected').reason
 ok(['PT409','55P03'].includes(failure.code))
 put('dois autores concorrentes da mesma conta',failure.code)
 const ev=await foto()
 await denied('visibilidade inválida',()=>act('registrar_evento','p',ev,{mensagem:'e',visibilidade:'outro'}),/22023/)
 await act('registrar_evento','p',ev,{mensagem:'e',visibilidade:'mestre'})
 ok.equal((await get('eventos_mesa?mesa_id=eq.'+id,'out')).length,0)
 put('evento e privacidade',true)
 step='entidades'
 const master=()=>ctx('gm',id)
 const mapa=room.mapa_ativo_jogadores_id
 for(const grupo of ['nota','npc','cena']){
 const entry={grupo,acao:'incluir',alvo:U(),nome:'Entrada',conteudo:grupo==='nota'?'teste':null,mapa,versao:grupo==='nota'?'1':grupo==='cena'?'0':null}
 await denied(grupo+' sem cargo',async()=>act('entidade','p',await foto(),entry),/42501/)
 const ret=await act('entidade','gm',await master(),entry)
 ok.equal(ret.resultado.id,entry.alvo)
 const update=await act('entidade','gm',await master(),{...entry,acao:'editar',nome:'Outro',versao:ret.resultado.versao})
 await act('entidade','gm',await master(),{...entry,acao:'excluir',versao:update.resultado.versao})
 put(grupo+' CRUD por UUID',true)
 }
 const tok={acao:'incluir',id_token:U(),mapa,referencia:f,especie:'player',x:1,y:1,revisao:null}
 await denied('token sem cargo',async()=>act('token','p',await foto(),tok),/42501/)
 const createToken=await act('token','gm',await master(),tok)
 const moved=await act('token','p',await foto(),{...tok,acao:'mover',x:2,revisao:createToken.resultado.versao})
 await denied('token CAS',async()=>act('token','gm',await master(),{...tok,acao:'mover',revisao:createToken.resultado.versao}),/PT409/)
 await act('token','gm',await master(),{...tok,acao:'excluir',revisao:moved.resultado.versao})
 put('token',true)
 const addMap={p_mesa_id:id,p_acao:'adicionar',p_mapa_id:null,p_dados:{}}
 await denied('mapa participante',async()=>cmd('gerenciar_mapas','p',await foto(),addMap),/42501/)
 await cmd('gerenciar_mapas','gm',await master(),addMap)
 ok.equal((await one('select jsonb_array_length(mapas) n from mesas where id=$1',[id])).n,2)
 put('mapa',true)
 const sessao={p_mesa_id:id}
 await denied('sessão narrativa de jogador',async()=>cmd('iniciar_nova_sessao_mesa','p',await foto(),sessao),/42501/)
 const sessOp=U()
 const sessionRes=await cmd('iniciar_nova_sessao_mesa','gm',await master(),sessao,sessOp)
 const hashSess=await snap()
 ok.deepEqual(await cmd('iniciar_nova_sessao_mesa','gm',await master(),sessao,sessOp),sessionRes)
 ok.equal(await snap(),hashSess)
 put('sessão narrativa',true)
 await cmd('entrar_na_mesa_por_codigo','guest',await ctx('guest'),{p_codigo:room.codigo_convite})
 const rev=await ctx('guest',id)
 const remove={membro:user('guest'),confirmar:true}
 await denied('remoção alheia',async()=>act('retirar_membro','p',await foto(),remove),/42501/)
 await act('retirar_membro','gm',await master(),remove)
 await denied('revogação de participação',()=>act('registrar_evento','guest',rev,{mensagem:'e',visibilidade:'todos'}),/42501/)
 put('revogação de participação',true)
 step='storage'
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",'base64')
 const upload=async(key,k,method)=>{
 const res=await fetch('http://127.0.0.1:56385/object/'+(method==='GET'?'authenticated/':'')+key,{method,body:method==='POST'?png:undefined,headers:{Authorization:'Bearer '+acc[k].access_token,'Content-Type':'image/png'},signal:AbortSignal.timeout(30000)})
 const buf=Buffer.from(await res.arrayBuffer())
 if(method==='GET'&&res.ok)ok(buf.equals(png))
 return res.status
 }
 const reserve=(c,metodo,k,map)=>act('objeto',k,c,{mapa:map,extensao:'png',metodo})
 await denied('mapa sem titularidade',async()=>reserve(await foto(),'enviar','p',mapa),/42501/)
 for(const k of ['gm','p']){
 const map=k==='gm'?mapa:null
 const resource=k==='gm'?master:foto
 const key=k==='gm'?'mesa-maps/'+id+'/slot_1.png':'character-portraits/'+user(k)+'/'+f+'.png'
 ok((await upload(key,k,'POST'))>=400)
 const perm=await reserve(await resource(),'enviar',k,map)
 ok.equal(perm.resultado.bucket+'/'+perm.resultado.caminho,key)
 const status=await upload(key,k,'POST')
 put('upload '+k,status)
 ok.equal(status,200)
 ok.equal(await upload(key,k,'GET'),200)
 if(map)ok((await upload(key,'out','GET'))>=400)
 ok.equal((await one('select count(*) n from storage.objects')).n,'1')
 await reserve(await resource(),'excluir',k,map)
 ok.equal(await upload(key,k,'DELETE'),200)
 ok.equal((await one('select count(*) n from storage.objects')).n,'0')
 put('excluir '+k,true)
 }
 step='fechar'
 const pending=await foto()
 await begin(cx,'p')
 const queryEdit="select db2api.editar_ficha($1,$2,$3,'{}') r"
 const testOp=U()
 const before=await snap()
 await cx.query(queryEdit,[pending,testOp,{nome:'interrompida'}])
 await cx.query('rollback')
 ok.equal(await snap(),before)
 ok.equal((await rpc('comprovante','p',{mesa:id,operacao:testOp})).situacao,'desconhecido')
 await begin(cx,'p')
 const admitted=U()
 await cx.query(queryEdit,[pending,admitted,{nome:'admitida'}])
 const drain=phase('fechado')
 drain.catch(()=>{})
 for(let n=0;n<100;n++){
 if((await one("select exists(select from pg_locks where pid=pg_backend_pid() and not granted) waiting",[],cx)).waiting)break
 if((await one("select exists(select from pg_locks where pid=$1 and not granted) waiting",[admin.processID],cx)).waiting)break
 await wait(20)
 }
 await denied('drenagem',()=>write(pending),/55P03/,false)
 await cx.query('commit');await drain
 ok.equal((await sheet(f)).dados.nome,'admitida')
 ok.equal((await rpc('comprovante','p',{mesa:id,operacao:admitted})).situacao,'confirmado')
 await denied('época antiga',()=>write(pending),/55000/)
 put('corte confirmado',await state())
}
run().catch(e=>{
 console.error('FAIL',step,e.code,e.message.slice(0,160).replace(/[a-f\d-]{24,}/gi,'…'),e.where?.slice(0,160),e.stack?.split('\n').filter(t=>t.includes('check18.cjs')).slice(0,2))
 process.exitCode=1
}).finally(async()=>{
 if(cx)await cx.end().catch(()=>{})
 if(admin){
 const f=(await state()).fase
 if(f!=='fechado')await phase('fechado')
 await admin.end()
 }
 for(const a of sessions)await fetch('http://127.0.0.1:56382/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+a.access_token}}).catch(()=>{})
})
