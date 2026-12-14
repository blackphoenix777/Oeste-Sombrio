const {file}=require('./pg.cjs'),{randomUUID:U}=require('crypto'),ok=require('node:assert/strict')
module.exports=async(x,y)=>{
const checks=[],q=async(s,p=[],c=x)=>(await c.query(s,p)).rows
const one=async(...p)=>(await q(...p))[0]
const ev=(s,label,result=true)=>checks.push([s,label,result])
const no=async(s,label,fn,pattern=/42501|PT409|22023|55000/)=>{
 try{await fn()}catch(e){if(!pattern.test(e.code+' '+e.message))throw e
 ev(s,label,e.code+' '+e.message.slice(0,85));return}
 throw Error('aceito indevidamente '+label)
}
const ids={gm:U(),p:U(),b:U(),out:U()}
for(const id of Object.values(ids))await q('insert into auth.users(id) values($1)',[id])
const claims=async(a,c=x)=>{
 await q("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:ids[a],role:'authenticated',is_anonymous:false})],c)
 await q('set local role authenticated',[],c)
}
async function as(a,s,p=[]){
 await q('begin')
 try{await claims(a);const r=await one(s,p);await q('commit');return r?.v}
 catch(e){await q('rollback');throw e}
}
const rpc=(a,n,...p)=>as(a,'select public.'+n+'('+p.map((_,i)=>'$'+(i+1)).join(',')+') v',p)
let m,f
function gear(id,list,qty=1,extra={}){
 const row=Object.values(JSON.parse(file('dist/data/equip/catalog-index.json'))).flat().find(x=>x?.id===list)
 const src=JSON.parse(file('dist/data/equip/'+row.path)),{nome,...attrs}=(src.itens||src)[0]
 return {id,name:nome||attrs.modelo||list,group:row.group,listId:list,attrs,qty,originalAttrs:null,upgraded:false,storageLocation:'solto',equipped:false,...extra}
}
async function setup(com=false,guard=true){
 m=U();f={p:U(),b:U(),gm:U()}
 await q("insert into mesas(id,nome,mestre_id,codigo_convite) values($1,'A2',$2,$3)",[m,ids.gm,U().slice(0,8)])
 for(let a of Object.keys(f)){
 await q('insert into membros_mesa(mesa_id,usuario_id,cargo) values($1,$2,$3)',[m,ids[a],a==='gm'?'mestre':'jogador'])
 const items=a==='p'?[gear('med','equipamentos_comuns',7),gear('parcial','revolveres',1,{ammoCurrent:2,ammoMax:6,autoReloadCount:1}),gear('single','equipamentos_avancados'),gear('eq','equipamentos_comuns',1,{equipped:true})]:[gear(a+'1','equipamentos_comuns',2)]
 await q("insert into fichas(id,mesa_id,usuario_id,nome_personagem,dados) values($1,$2,$3,'A2',$4)",[f[a],m,ids[a],{tipo_ficha:'jogador',dinheiro:'800',firstPurchaseDiscountUsed:com,inventoryItems:items,originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],iniciativa:'65',...Object.fromEntries([8,6,4,3,2,1].map((v,i)=>['chamber-'+i,String(v)]))}])
 }
 if(com)await adhere()
 if(guard)await q("select com13_integridade.plat02_provisionar($1,$2,(select jsonb_object_agg(id::text,jsonb_build_object('titular',usuario_id,'itens',dados->'inventoryItems')) from fichas where mesa_id=$1),$3,true,true)",[m,U(),com])
}
async function adhere(){await q('insert into com13_integridade.mesas_6b_ativo(mesa_id) values($1)',[m]);await q('insert into com13_integridade.mesas_com18(mesa) values($1)',[m])}
const inv=(a='p',owner=a)=>rpc(a,'plat02_inventario',m,f[owner])
const sheet=(a='p')=>as(a,'select dados v from public.fichas where id=$1',[f[a]])
const patch=d=>as('p','update public.fichas set dados=$2 where id=$1 returning id v',[f.p,d])
const exec=(a,p)=>rpc(a,'plat02_pessoal',...p)
const params=async(t,args={},a='p',op=U(),owner=a==='gm'?'p':a)=>[m,op,f[owner],t,(await inv(a,owner)).atualizada,args]
const cmd=async(...p)=>exec(p[2]||'p',await params(...p))
const get=async(id,a='p')=>(await sheet(a)).inventoryItems.find(i=>i.id===id)
const read=(a='p')=>rpc(a,'plat02_ler_stash',m,f[a])
const access=async()=>rpc('gm','plat02_acesso',m,U(),'liberar',(await read()).versaoAcesso)
const move=async(item,dir='depositar',a='p')=>{
 const r=await read(a)
 return rpc(a,'plat02_movimentar',m,U(),dir,f[a],item,1,[...r.pessoais,...r.estoque].find(i=>i.id===item)?.versao||1,r.versaoAcesso,r.fichaAtualizada)
}
const buy={lista:'equipamentos_comuns',modelo:'Velas comuns',quantidade:2}
const craft={lista:'tonicos',modelo:'Cheeta Menor',pericia:'alquimia'}
const decision=(intencao,resultado='sucesso')=>({intencao,resultado,motivo:'A2',dificuldade:10,total:5,ferramentas:true,receita:true})
const approve=(op,extra={})=>cmd('decidir',{...decision(op),...extra},'gm')
await setup()
const p=await params('comprar',buy),old=await sheet()
let b=await exec('p',p)
ok.equal(b.custo,0.15);ok.equal(b.saldo,799.85);ok.equal((await get(b.item)).qty,2)
ok.deepEqual(await exec('p',p),b)
ok.deepEqual(await cmd('consultar',{},'p',b.op),b)
await no('S10','outro titular',()=>exec('b',p))
await no('S10','mesmo UUID outros termos',()=>exec('p',[...p.slice(0,-1),{...buy,quantidade:3}]))
await no('S21','foto antiga',()=>patch(old))
let c=await cmd('comprar',buy)
ok.equal(c.custo,0.2)
ev('S23','compra e desconto único',[b.custo,b.saldo,c.custo,c.saldo])
const job=await cmd('fabricar',craft)
ok.equal(job.situacao,'pendente')
ok((await inv('gm','p')).pendentes.some(r=>r.op===job.op))
let a=await approve(job.op)
ok.equal(a.custo,1.5);ok.equal(a.dias,1);ok.equal((await get(a.item)).qty,4)
await no('S10','reuso autorização',()=>approve(job.op))
ok.equal((await cmd('consultar',{},'p',job.op)).situacao,'resolvido')
ev('S23','alquimia',[a.quantidade,a.custo,a.saldo,a.dias])
const med={item:'med',versao:1},mod={item:'parcial',versao:1,alteracoes:{tambor:8}}
let r=await cmd('consumir',{...med,quantidade:2});ok.equal((await get('med')).qty,5)
let before=await get('parcial'),req=await cmd('modificar',mod)
await approve(req.op,{total:10})
let changed=await get('parcial')
ok.equal(changed.ammoMax,8);ok.equal(changed.ammoCurrent,2);ok.deepEqual(changed.originalAttrs,before.attrs)
ev('S23','consumo e melhoria',[r.restante,changed.ammoMax,changed.ammoCurrent])
await no('S23','saldo insuficiente',()=>cmd('comprar',{...buy,quantidade:99999}),/SALDO_INSUFICIENTE/)
await no('S23','preço fornecido',()=>cmd('comprar',{...buy,preco:0}))
await no('S23','modelo inexistente',()=>cmd('comprar',{...buy,modelo:'XXXXX'}),/22023|55000|P0002|PT409/)
await no('S23','atributo de identidade',()=>cmd('modificar',{...mod,versao:2,alteracoes:{nome:'X'}}))
await no('S25','equipado',()=>cmd('consumir',{item:'eq',versao:1,quantidade:1}))
await no('S15','quantidade excedente',()=>cmd('consumir',{item:'med',versao:2,quantidade:6}))
await no('S16','externo',()=>inv('out','p'))
await no('S16','outro membro',()=>inv('b','p'))
const lost=U()
ok.equal((await cmd('consultar',{},'p',lost)).situacao,'desconhecido')
await cmd('encerrar',{},'p',lost)
ok.equal((await cmd('consultar',{},'p',lost)).situacao,'encerrado')
await no('S12','tardio',()=>cmd('comprar',buy,'p',lost))
await cmd('retirar',{item:'med',versao:2});ok(!(await get('med')))
await cmd('repor',{item:'med',versao:3});ok.equal((await get('med')).qty,5)
ev('S23','retirada e reposição')
await access()
let offer={item:'med',versao:4,destino:f.b}
let o=await cmd('oferecer',offer)
await no('S21','dupla oferta',()=>cmd('oferecer',offer),/OFERTA_VIGENTE/)
await no('S21','reserva de oferta',()=>move('med'),/OFERTA_VIGENTE/)
await cmd('cancelar',{intencao:o.op})
await no('S21','cancelada',()=>cmd('aceitar',{intencao:o.op},'b'))
o=await cmd('oferecer',offer)
await patch({...await sheet(),nota:'nova'})
await move('med')
await no('S21','oferta velha',()=>cmd('aceitar',{intencao:o.op},'b'))
await move((await read()).estoque[0].id,'retirar')
o=await cmd('oferecer',{...offer,versao:5})
ok((await inv('b')).pendentes.some(i=>i.op===o.op))
const balance=Number((await sheet('b')).dinheiro)
await cmd('aceitar',{intencao:o.op},'b')
ok(!(await get('med')));ok.equal((await get('med','b')).qty,4)
ok.equal(Number((await sheet('b')).dinheiro),balance)
ev('S23','aceite sem compra e divisão conservativa')
await move('parcial')
await no('S14','consumo sob custódia coletiva',()=>cmd('consumir',{item:'parcial',versao:3,quantidade:1}))
await move('parcial','retirar')
ok.deepEqual(await get('parcial'),changed)
ev('S13/S14','ida e volta exata com melhoria')
const unit={item:'single',versao:1,quantidade:1}
await cmd('consumir',unit)
await no('S08','reposição de consumido',()=>cmd('repor',{item:'single',versao:2}))
await no('S21','saldo forjado',async()=>patch({...await sheet(),dinheiro:1000}))
await no('S21','desconto reaberto',async()=>patch({...await sheet(),firstPurchaseDiscountUsed:false}))
for(const key of ['id','attrs','qty','ammoCurrent']){
 let d=await sheet()
 d.inventoryItems.find(i=>i.id==='parcial')[key]=key==='attrs'?{}:key==='id'?U():50
 await no('S21','foto '+key,()=>patch(d))
}
const pay=await cmd('ajuste',{valor:3,motivo:'recompensa'})
await no('S17','autoaprovação',()=>cmd('decidir',decision(pay.op,'autorizado')))
const reward=await approve(pay.op,{resultado:'autorizado'})
ok.equal(reward.saldo,801.15)
ev('S23','recompensa confirmada uma vez',reward.saldo)
const pause=v=>q('select com13_integridade.plat02_disponibilidade($1,$2,$3,(select versao_acesso from com13_integridade.stash_controle where mesa=$1),false,true)',[m,v,U()])
await pause(false)
ok((await cmd('comprar',buy)).item)
await no('S30','proteção na pausa',async()=>patch({...await sheet(),inventoryItems:[]}))
await pause(true)
ev('S30','pausa com compra e retomada')
for(let com of [false,true]){
 await setup(com);await access()
 const did=U(),send=()=>rpc('gm','enviar_item_para_jogador',m,f.p,{nome:'Lab',group:'equipamentos',listId:'equipamentos_comuns',volume:1},1,did)
 await send();await send()
 let d=await sheet()
 let received={...d,receivedDeliveryIds:[did],inventoryItems:[...d.inventoryItems,{id:did,name:'Lab',group:'equipamentos',listId:'equipamentos_comuns',attrs:{volume:1},qty:1,storageLocation:'solto'}]}
 await patch(received)
 await no('S25','entrega pendente '+com,()=>move(did))
 await rpc('p','confirmar_entrega_item',did);await move(did);await send()
 await no('S21','recibo velho '+com,()=>patch(received))
 ok.equal((await read()).estoque.filter(i=>i.id===did).length,1)
 ev('S23','entrega única COM18='+com)
}
await no('S30','regime aderido',()=>cmd('comprar',buy),/USAR_COM21/)
const eq=(t,id,v,args={},a='p')=>rpc(a,'operar_equipamento',m,U(),t,f.p,id,v,args)
ok((await rpc('p','adquirir_arma_catalogo',m,f.p,U(),buy.lista,buy.modelo,1,'solto','compra',800,false,0)).arma)
await eq('retirar','med',1);await eq('repor','med',2);await eq('consumir_pilha','med',3,{quantidade:1})
const cancelled=await eq('oferecer','med',4,{destino:f.b})
await cmd('cancelar',{intencao:cancelled.op})
await no('S21','cancelamento COM18',()=>eq('aceitar','med',4,{solicitacao:cancelled.op},'b'),/Oferta indisponível/)
const of=await eq('oferecer','med',4,{destino:f.b})
await no('S25','reserva com nulos COM18',()=>move('med'),/EQUIPAMENTO_INDISPONIVEL/)
await eq('aceitar','med',4,{solicitacao:of.op},'b')
ok.equal((await get('med','b')).qty,6)
await eq('melhoria_excepcional','parcial',1,{motivo:'lab',capacidade:7},'gm')
const work=async(u,t,d)=>rpc(u,'operar_oficio_mesa',m,f.p,U(),t,(await sheet()).revisaoDinheiro||0,d)
const rule=await work('gm','parametrizar',{motivo:'lab',pericia:'engenharia',lista:buy.lista,modelo:buy.modelo,dificuldade:4,ferramentas:'lab'})
const proc=await work('p','fabricar',{regra:rule.op})
await work('gm','avancar_tempo',{dias:7,dia:0,motivo:'laboratório'})
let fin=await work('p','concluir',{processo:proc.op})
if(fin.situacao==='falha_comum')fin=await work('p','complementar',{processo:proc.op})
if(fin.situacao==='critico_pendente')fin=await work('gm','critico',{processo:proc.op,motivo:'lab',escolha:'tempo'})
if(fin.arma)ok(await get(fin.arma))
ev('S23','COM18 compra retirada reposição consumo oferta melhoria fabricação',fin.situacao)
await setup()
await access()
const photograph=async()=>one(`select
 (select jsonb_agg(to_jsonb(e) order by arma) from com13_integridade.equipamentos e where mesa=$1) itens,
 (select jsonb_agg(to_jsonb(z) order by id) from fichas z where mesa_id=$1) fichas,
 (select jsonb_agg(to_jsonb(r) order by op) from com13_integridade.movimentos_equipamento r where mesa=$1) recibos,
 (select to_jsonb(c) from com13_integridade.stash_controle c where mesa=$1) ctl,
 (select to_jsonb(s) from mesa_combate_sinais s where mesa_id=$1) sinal`,[m])
const pre=await photograph()
await q("create function public.a2_rollback() returns trigger language plpgsql set search_path='' as $$begin raise exception 'interrupcao_a2'; end$$")
for(const [table,event] of [['com13_integridade.equipamentos','insert'],['com13_integridade.movimentos_equipamento','insert'],['public.mesa_combate_sinais','update'],['public.fichas','update']]){
 await q('create constraint trigger a2_abort after '+event+' on '+table+' deferrable initially deferred for each row execute function public.a2_rollback()')
 await no('S11','rollback '+table,()=>cmd('comprar',buy),/interrupcao_a2/)
 await q('drop trigger a2_abort on '+table)
 ok.deepEqual(await photograph(),pre)
}
await q('drop function public.a2_rollback()')
ev('S11','quatro comparações integrais após abortos')
let prior=await inv()
let fresh=await cmd('comprar',buy)
const post=await photograph()
ok.equal(+post.sinal.revisao,+pre.sinal.revisao+1)
ok.equal((await inv()).itens.filter(i=>i.id===fresh.item).length,1)
ok.deepEqual((await as('gm','select dados v from public.fichas where id=$1',[f.p])),await sheet())
ok.equal(await as('out','select dados v from public.fichas where id=$1',[f.p]),undefined)
ev('S19','sinal agrupado e releitura RLS',[pre.sinal.revisao,post.sinal.revisao,Object.keys(post.sinal)])
const sql='select public.plat02_pessoal($1,$2,$3,$4,$5,$6) v'
async function hold(label,actor,s,p,run,commit=false){
 await y.query('begin')
 try{
 if(actor)await claims(actor,y)
 await y.query(s,p)
 await no('S22',label,run,/55P03|OCUPADO/)
 if(commit)await y.query('commit')
 else await y.query('rollback')
 }catch(e){await y.query('rollback');throw e}
}
await hold('salvar x comprar','p',"update fichas set dados=dados||'{\"nota\":1}'::jsonb where id=$1",[f.p],()=>cmd('comprar',buy),true)
await no('S21','versão antiga após salvar',()=>exec('p',[m,U(),f.p,'comprar',prior.atualizada,buy]),/ESTADO_DESATUALIZADO/)
await hold('autoridade x compra',null,'update mesas set mestre_id=$2 where id=$1',[m,ids.b],()=>cmd('comprar',buy))
await hold('vínculo x consumo',null,'delete from membros_mesa where mesa_id=$1 and usuario_id=$2',[m,ids.p],()=>cmd('consumir',unit))
await hold('retirada x modificação','p',sql,await params('retirar',{item:'parcial',versao:1}),()=>cmd('modificar',mod))
await hold('modificação x oferta','p',sql,await params('modificar',mod),()=>cmd('oferecer',{item:'parcial',versao:1,destino:f.b}))
const pending=await cmd('fabricar',craft)
await hold('fabricação x transferência','gm',sql,await params('decidir',decision(pending.op),'gm'),()=>move('med'))
await hold('última unidade x depósito','p',sql,await params('consumir',unit),()=>move('single'),true)
await no('S08','depósito após consumo',()=>move('single'))
await no('S21','aprovação após mudança da ficha',()=>approve(pending.op))
await cmd('cancelar',{intencao:pending.op})
let pen=await cmd('fabricar',craft)
await q('update mesas set mestre_id=$2 where id=$1',[m,ids.b])
await no('S17','ex-Xerife',()=>approve(pen.op),/42501/)
await exec('b',await params('decidir',decision(pen.op),'b',U(),'p'))
await q('delete from membros_mesa where mesa_id=$1 and usuario_id=$2',[m,ids.p])
await no('S17','removido',()=>inv(),/42501/)
await no('S17','removido recibo',()=>exec('p',[m,fresh.op,f.p,'consultar',null,{}]),/42501/)
await setup()
const map=U(),token=U()
await q('update mesas set mapas=$2,mapa_ativo_jogadores_id=$3 where id=$1',[m,JSON.stringify([{id:map,slot:1,nome:'Lab',grid_cols:24}]),map])
await q("insert into mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,iniciativa,visible_to_players) values($1,$2,$3,'player',$4,$5,'Lab',65,true)",[token,m,map,f.p,ids.p])
const battle=await as('gm',"select gerenciar_combate(p_mesa_id=>$1,p_acao=>'iniciar',p_participantes=>$2) v",[m,JSON.stringify([{token_id:token,modo:'ficha',prioridade:1}])])
await no('S25','combate',()=>cmd('comprar',buy),/COMBATE_ATIVO/)
await as('gm',"select gerenciar_combate(p_mesa_id=>$1,p_acao=>'encerrar',p_versao=>$2,p_combate_id=>$3) v",[m,battle.combate.versao,battle.combate.id])
await cmd('comprar',buy)
await q('insert into com13_integridade.mesas_6b_ativo(mesa_id) values($1)',[m])
await hold('adesão x compra',null,'insert into com13_integridade.mesas_com18(mesa) values($1)',[m],()=>cmd('comprar',buy),true)
await no('S30','adesão posterior',()=>cmd('comprar',buy),/USAR_COM21/)
ok.equal((await sheet()).firstPurchaseDiscountUsed,true)
for(const com of [true,false]){
 await setup(com,false)
 ok.equal((await inv()).protegido,false)
 await no('S30','sem controle '+com,()=>cmd('comprar',buy),/NAO_PROVISIONADA/)
 if(!com){
 let d=await sheet()
 await patch({...d,dinheiro:'790',inventoryItems:[...d.inventoryItems,gear('legacy','tonicos',2)]})
 ok(await get('legacy'))
 }else ok((await rpc('p','adquirir_arma_catalogo',m,f.p,U(),buy.lista,buy.modelo,1,'solto','compra',800,false,0)).arma)
 ev('S30','sem stash COM18='+com)
}
const loose=U()
await as('p',"insert into fichas(id,usuario_id,dados) values($1,$2,$3) returning id v",[loose,ids.p,{tipo_ficha:'jogador',inventoryItems:[]}])
ok.equal(await as('p','update fichas set dados=$2 where id=$1 returning id v',[loose,{tipo_ficha:'jogador',inventoryItems:[gear('livre','tonicos')],dinheiro:'15'}]),loose)
ev('S30','avulsa SQL')
await setup()
const record=await cmd('fabricar',{...craft,pericia:'engenharia'})
await no('S23','teste não comprovado',()=>approve(record.op,{receita:false}),/RESULTADO_INCOMPATIVEL/)
await no('S23','ferramentas ausentes',()=>approve(record.op,{ferramentas:false}),/RESULTADO_INCOMPATIVEL/)
const proof=await params('decidir',decision(record.op),'gm')
const once=await exec('gm',proof)
ok.deepEqual(await exec('gm',proof),once)
ok.equal((await get(once.item)).qty,1)
ok.equal((await sheet()).inventoryItems.filter(i=>i.id===once.item).length,1)
ev('S23','engenharia emissão única',[once.custo,once.dias,once.quantidade])
for(const [resultado,complementar,custo,dias,quantidade] of [
 ['falha',false,1.5,1,0],['falha',true,3,1,4],['falha_critica',true,1.5,1,0],['critico_materiais',false,0.75,1,4],['critico_tempo',false,1.5,0.5,4]]){
 const before=await sheet()
 const intent=await cmd('fabricar',{...craft,complementar})
 const decision=await approve(intent.op,{resultado,total:resultado.startsWith('falha')?0:15})
 const after=await sheet()
 ok.deepEqual([decision.custo,decision.dias,decision.quantidade],[custo,dias,quantidade])
 ok.equal(after.downtimeDays-before.downtimeDays,dias)
 ok.equal(+before.dinheiro- +after.dinheiro,custo)
 ok.equal(after.inventoryItems.length-before.inventoryItems.length,quantidade?1:0)
 ev('S23',resultado+(complementar?' com opção':''),[custo,dias,quantidade])
}
let intent=await cmd('fabricar',craft)
const denied=await approve(intent.op,{resultado:'recusado'})
ok.equal(denied.resultado,'recusado')
await no('S23','parecer terminal',()=>approve(intent.op))
const self=await cmd('ajuste',{valor:2,motivo:'lab'},'gm',U(),'gm')
await no('S17','Xerife sobre a própria ficha',()=>cmd('decidir',decision(self.op,'autorizado'),'gm',U(),'gm'),/42501/)
await cmd('cancelar',{intencao:self.op},'gm',U(),'gm')
await cmd('comprar',buy)
for(const [lista,modelo,custo] of [['equipamentos_comuns','Baralhos e outros jogos',0.5],['componentes_quimicos','Carvão Eterno',1],['arcos_e_bestas','ARMA IMPROVISADA',0]]){
 const rec=await cmd('comprar',{lista,modelo,quantidade:1})
 ok.equal(rec.custo,custo)
 ev('S23','preço composto ou X '+lista,rec.custo)
}
const values=[U(),ids.p,m,{tipo_ficha:'jogador',inventoryItems:[gear('inventado','tonicos')]}]
const insert='insert into fichas(id,usuario_id,mesa_id,dados) values($1,$2,$3,$4)'
await no('S21','INSERT',()=>as('p',insert,values))
await no('S21','UPSERT',()=>as('p',insert+' on conflict(id) do update set dados=excluded.dados',[f.p,...values.slice(1)]))
await no('S27','desvincular',()=>as('p','update fichas set mesa_id=null where id=$1',[f.p]))
const alien=f.p
await setup()
await no('S16','outra mesa',()=>rpc('p','plat02_inventario',m,alien))
await no('S16','destino de outra mesa',()=>cmd('oferecer',{...med,destino:alien}))
for(const committed of [false,true]){
 const attempt=await params('comprar',buy)
 const conn=await require('./pg.cjs').connect(x.database)
 conn.on('error',()=>{})
 await conn.query('begin')
 await claims('p',conn)
 const receipt=await one(sql,attempt,conn)
 const lost=conn.query((committed?'commit;':'')+'select pg_sleep(0.3)').catch(()=>{})
 const start=Date.now()
 if(committed)while(!(await one('select 1 from com13_integridade.movimentos_equipamento where mesa=$1 and op=$2',[m,attempt[1]]))){
 if(Date.now()-start>2000)throw Error('commit não observado')
 }
 conn.connection.stream.destroy()
 await lost;await conn.end()
 let seen
 for(let count=0;count<50;count++){
 try{seen=await cmd('consultar',{},'p',attempt[1]);break}catch(e){if(e.message!=='OCUPADO')throw e;await new Promise(r=>setTimeout(r,40))}
 }
 ok.equal(seen.situacao,committed?'confirmado':'desconhecido')
 if(committed){ok.deepEqual(seen,receipt.v);ok.deepEqual(await exec('p',attempt),seen)}
 else ok.equal((await cmd('encerrar',{},'p',attempt[1])).situacao,'encerrado')
 ev('S12','perda de conexão '+(committed?'após':'antes')+' commit',seen.situacao)
}
const timeout=await params('comprar',buy)
await y.query('begin')
try{
 await claims('p',y)
 await y.query("set local statement_timeout='100ms'")
 await y.query(sql,timeout)
 await no('S12','timeout na transação',()=>y.query('select pg_sleep(0.3)'),/57014/)
}finally{await y.query('rollback')}
ok.equal((await cmd('consultar',{},'p',timeout[1])).situacao,'desconhecido')
ok((await exec('p',timeout)).item)
ev('S12','retry idêntico após timeout')
if(process.env.A2_HTTP==='1'){
 await setup()
 ev('S04/S20/S23','PostgREST 16.8',await require('./rest.cjs')(x,{...ids,guest:ids.p},m,f,buy,craft))
}
return checks
}
