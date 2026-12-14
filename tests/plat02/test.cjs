const {db,ports,hash,file,root,cand,jwt}=require('./env.cjs'),fs=require('fs'),path=require('path'),{randomUUID:U}=require('crypto'),ok=require('node:assert/strict')
const save=(n,v)=>fs.writeFileSync(path.join(__dirname,n),JSON.stringify(v,null,2)), log=[], run=process.argv[2]||'smoke'
let x,who=['gm','p','b','out','guest'],acc={},room,mode,items
const ev=(s,n,result)=>{log.push([mode,s,n,result]);if(result?.error)console.log(s,n,result.error)}
const q=async(sql,args=[],cx=x)=>(await cx.query(sql,args)).rows
const one=async(...args)=>(await q(...args))[0]
async function http(k,url,actor,data,method,headers={}){
 const r=await fetch('http://127.0.0.1:'+ports[k]+url,{method:method||(data?'POST':'GET'),headers:{'Content-Type':'application/json',...actor?{Authorization:'Bearer '+acc[actor].access_token}:{},...headers},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(7000)})
 const t=await r.text();let v=t?JSON.parse(t):null
 if(!r.ok)throw Object.assign(Error(v?.message||v?.msg||v?.error_description||r.status+''),{code:v?.code,status:r.status,details:v?.details})
 return v
}
const rpc=(n,a,p)=>http('rest','/rpc/'+n,a,p), call=(n,a,p)=>rpc('plat02_'+n,a,{p_mesa:room.m,...p})
const read=(a='p',f=room[a])=>call('ler_stash',a,{p_ficha:f}),history=(a='gm',p={})=>call('historico',a,p)
const access=async(acao='liberar',a='gm',v,op=U())=>call('acesso',a,{p_versao:v??(await read(a)).versaoAcesso,p_acao:acao,p_op:op})
const receipt=(op,close=false,a='p')=>call('recibo',a,{p_op:op,p_encerrar:close})
const sheet=async(a='p')=>(await http('rest','/fichas?id=eq.'+room[a],a))[0]
const patch=async(d,a='p',filter='')=>{let v=await http('rest','/fichas?id=eq.'+room[a]+filter,a,{dados:d,updated_at:new Date().toISOString()},'PATCH',{Prefer:'return=representation'});ok.equal(v.length,1);return v[0]}
const params=async(id,dir='depositar',qty=1,a='p',merge=null)=>{
 let r=await read(a), ls=[...r.pessoais,...r.estoque]
 return {p_mesa:room.m,p_op:U(),p_direcao:dir,p_ficha:room[a],p_item:id,p_quantidade:qty,p_versao_item:ls.find(i=>i.id===id)?.versao||1,p_versao_acesso:r.versaoAcesso,p_ficha_atualizada:r.fichaAtualizada,p_fundir:merge,p_versao_destino:merge?ls.find(i=>i.id===merge)?.versao||1:null}
}
const move=(p,a='p')=>call('movimentar',a,p)
async function neg(s,name,fn,pattern){
 try{await fn()}catch(e){if(!pattern.test(e.code+' '+e.message))throw e;ev(s,name,{code:e.code,http:e.status,msg:e.message.slice(0,104)});return e}
 throw Error('aceito inesperadamente '+name)
}
const inv=a=>a.dados.inventoryItems
function gear(id,list,qty=1,extra={}){
 let idx=JSON.parse(file('dist/data/equip/catalog-index.json')),row=Object.values(idx).flat().find(x=>x?.id===list)
 const src=JSON.parse(file('dist/data/equip/'+row.path)),{nome,...attrs}=(src.itens||src)[0]
 return {id,name:nome||attrs.modelo||list,group:row.group,listId:list,attrs,qty,originalAttrs:null,upgraded:false,storageLocation:'solto',equipped:false,...extra}
}
const units=async()=>Number((await one("select sum(coalesce((estado->>'qty')::int,1)) n from com13_integridade.equipamentos where mesa=$1 and not retirado",[room.m])).n)
const stock=async()=> (await read()).estoque
async function prepare(enabled,provision=true,empty=false){
 mode=enabled?'com18':'sem18'
 room={map:U(),token:U(),m:U(),p:U(),gm:U(),b:U()}
 await q("insert into public.mesas(id,nome,mestre_id,codigo_convite) values($1,'PLAT02',$2,$3)",[room.m,acc.gm.user.id,U().slice(0,8)])
 await q("update mesas set mapas=$2,mapa_ativo_jogadores_id=$3 where id=$1",[room.m,JSON.stringify([{id:room.map,slot:1,nome:'Lab',grid_cols:24},{id:room.next=U(),slot:2,nome:'Lab2',grid_cols:24}]),room.map])
 for(let a of ['p','b','gm','guest'])await q('insert into public.membros_mesa(mesa_id,usuario_id,cargo) values($1,$2,$3)',[room.m,acc[a].user.id,a==='gm'?'mestre':'jogador'])
 const firearm=gear('parcial','revolveres',1,{ammoCurrent:2,ammoMax:6,autoReloadCount:1})
 items=[firearm,gear('melee','armas_corpo_a_corpo'),gear('ammo','municoes',10),gear('med','equipamentos_comuns',7),{...firearm,id:'mod',upgraded:true,originalAttrs:firearm.attrs,attrs:{...firearm.attrs,tambor:8},ammoMax:8},{...firearm,id:'loaded',qty:2},gear('eq','equipamentos_comuns',1,{equipped:true}),gear('single','equipamentos_avancados'),gear('tonic','tonicos',3)]
 if(run==='legacy')delete items[3].originalAttrs
 if(run==='smoke')items.push(gear('completo','revolveres',1,{ammoCurrent:6,ammoMax:6,autoReloadCount:0}),gear('semCarga','municoes_alquimicas',2))
 if(!empty)for(let a of ['p','b','gm'])await q('insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,dados) values($1,$2,$3,$4,$5)',[room[a],room.m,acc[a].user.id,'PLAT02-'+a,{tipo_ficha:'jogador',originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],...Object.fromEntries([8,6,4,3,2,1].map((v,i)=>['chamber-'+i,String(v)])),iniciativa:'65',dinheiro:'800',firstPurchaseDiscountUsed:true,inventoryItems:a==='p'?items:[gear(a+'1','equipamentos_comuns',2)]}])
 if(enabled){await q('insert into com13_integridade.mesas_6b_ativo(mesa_id) values($1)',[room.m]);await q('insert into com13_integridade.mesas_com18(mesa) values($1)',[room.m])}
 if(provision)await setup(enabled)
}
const pack=async()=> (await one("select coalesce(jsonb_object_agg(id::text,jsonb_build_object('titular',usuario_id,'itens',dados->'inventoryItems')),'{}') v from fichas where mesa_id=$1",[room.m])).v
const provision=(enabled,v,c=x,att=true)=>q('select com13_integridade.plat02_provisionar($1,$2,$3,$4,$5,true)',[room.m,U(),v,enabled,att],c)
async function setup(enabled){
 let v=await pack()
 await neg('S01','atestado',()=>provision(enabled,v,x,false),/42501/)
 await neg('S01','foto',()=>provision(enabled,{}),/CONFERENCIA_DESATUALIZADA/)
 await provision(enabled,v)
 const info=await read();ok(!info.liberado&&info.estoque.length===0);ok.equal(info.pessoais.length,items.length)
 ev('S01','reconhecidos',[info.pessoais.length,info.estoque.length,info.liberado])
}
async function users(){
 for(let a of who){
 const creds={email:'lab'+U()+'@example.org',password:'Qa4!'+U()}
 const u=await http('auth','/signup',null,a==='guest'?{data:{}}:creds)
 acc[a]=a==='guest'?u:await http('auth','/token?grant_type=password',null,creds)
 ok(acc[a].access_token);ok.equal(!!acc[a].user.is_anonymous,a==='guest')
 }
}
async function special(){
 const m=room.m
 for(let [label,t,cols,bind] of [
 ['recarga','recargas_em_combate',"(mesa,op,combate,token,ficha,titular,arma,modalidade,total,pagas,rodada,saldo,alvo,capacidade,estado) values($1,$2,$3,$4,$5,$6,'parcial','lab',2,1,1,1,3,6,'pendente')",[m,U(),U(),room.token,room.p,acc.p.user.id]],
 ['reserva de reação','intencoes_reacao',"(intencao,mesa,combate,mapa,rodada,token,entidade,alvo,entidade_alvo,aprovador,controlador,solicitacao,reserva,custo,oportunidade,pedido,resposta) values($2,$1,$3,$4,1,$5,$6,$7,$8,$9,$10,'lab','lab',1,true,'{}','{}')",[m,U(),U(),room.map,room.token,room.p,U(),room.b,acc.gm.user.id,acc.p.user.id]],
 ['instância','armas_instancia',"(mesa,instancia,arma,estado) values($1,$2,'parcial','{}')",[m,U()]]]){
 await q('insert into com13_integridade.'+t+cols,bind)
 await neg('S25',label,async()=>move(await params('parcial')),/EQUIPAMENTO_INDISPONIVEL/)
 await q('delete from com13_integridade.'+t+' where mesa=$1',[m])
 }
}
async function smoke(enabled){
 await prepare(enabled)
 await access()
 await special()
 for(const it of items.filter(i=>i.id!=='eq')){
 let before=await units()
 try{
 let r=await move(await params(it.id,'depositar',it.qty));ok.equal(await units(),before)
 await move(await params(it.id,'retirar',it.qty));ok.equal(await units(),before)
 ok.deepEqual(inv(await sheet()).find(i=>i.id===it.id),it)
 ev('S13','roundtrip '+it.id,{identityAndData:true,amount:before,sha:hash(JSON.stringify(it)),version:(await read()).pessoais.find(v=>v.id===it.id).versao})
 }catch(e){ev('S13','roundtrip '+it.id,{error:e.code+' '+e.message});throw e}
 }
 console.log(mode,log.filter(i=>i[0]===mode).length)
}
async function main(){
 x=await db()
 try{
 await users()
 ev('S04','sessions',who.length)
 for(let enabled of (process.argv[3]?[process.argv[3]==='com18']:[false,true]))await (run==='smoke'?smoke:suite)(enabled)
 }catch(e){console.log('FAIL',mode,e.code,e.status,e.message.slice(0,220),e.where?.slice(0,180),e.details?.slice(0,145),e.stack.split('\n').filter(l=>l.includes('test.cjs')).slice(0,4),log.slice(-2));process.exitCode=1}
 finally{
 for(let a of Object.keys(acc))try{await http('auth','/logout',a,null,'POST')}catch{}
 await x.end()
 save(run+'.json',log);console.log(log.length+' registros')
 }
}
main()
async function suite(enabled){
 await prepare(enabled)
 let fn={extra:extra,rt:realtime,api:api,race:race,legacy:legacy}[run]
 await fn(enabled)
 console.log(enabled?'com18':'sem18',run,'OK')
}
async function realtime(){
 let rev=async()=>Number((await one('select revisao from mesa_combate_sinais where mesa_id=$1',[room.m])).revisao)
 for(let i=0;i<2;i++){
 if(i)acc.p=await http('auth','/token?grant_type=refresh_token',null,{refresh_token:acc.p.refresh_token})
 let b=await rev()
 let val=await require('./rt.cjs')(acc.p.access_token,room.m,async()=>{if(!i)await access();else await move(await params('single'))},b)
 ok.equal(await rev(),b+1);ok.equal(Number(val.events[0][1]),b+1)
 ok.equal((await read()).estoque.length,i)
 ev(i?'S18':'S19','rt',val)
 }
}
async function api(enabled){
 const deny=/42501|PGRST202/,conflict=/PT409/,m=room.m,origin=await units()
 async function forbidden(a,sc,p){
 for(let [n,params] of Object.entries({ler_stash:{},historico:{},acesso:{p_op:U(),p_acao:'liberar',p_versao:1},movimentar:p,recibo:{p_op:p.p_op}}))
 await neg(sc,(a||'anon')+' '+n,()=>call(n,a,params),deny)
 }
 let p=await params('single')
 for(let a of ['out','guest',null])await forbidden(a,'S04',p)
 for(let a of ['p','b']){
 await neg('S04','historico '+a,()=>history(a),deny)
 for(let cmd of ['liberar','bloquear'])await neg('S04',cmd+' '+a,()=>access(cmd,a,1),deny)
 }
 await neg('S04','privado',()=>http('rest','/stash_controle','p',null,'GET',{'Accept-Profile':'com13_integridade'}),/PGRST106/)
 await neg('S04','alheia',()=>move(p,'gm'),deny)
 await neg('S16','outra mesa',()=>move({...p,p_mesa:U()}),deny)
 await neg('S07','bloqueado',()=>move(p),/ACESSO_BLOQUEADO/)
 await neg('S07','bloqueado gm',async()=>move(await params('gm1','depositar',2,'gm'),'gm'),/ACESSO_BLOQUEADO/)
 let cmd=U(),released=await access('liberar','gm',1,cmd)
 ok.deepEqual(await access('liberar','gm',1,cmd),released);ev('S02','versao',released.versaoAcesso)
 await neg('S03','versao antiga',()=>move(p),/ESTADO_DESATUALIZADO/)
 p=await params('single')
 let r=await move(p);ok.deepEqual(r,await move(p));ok.deepEqual(r,await receipt(p.p_op))
 ev('S10','confirmado',r.situacao)
 await neg('S10','parametros',()=>move({...p,p_quantidade:2}),/OPERACAO_INCOMPATIVEL/)
 await neg('S10','ator',()=>move({...p,p_ficha:room.b},'b'),/OPERACAO_INCOMPATIVEL/)
 let late=await params('single','retirar')
 ok.equal((await receipt(late.p_op)).situacao,'desconhecido')
 ok.equal((await receipt(late.p_op)).situacao,'desconhecido')
 ok.equal((await receipt(late.p_op,true)).situacao,'encerrado')
 await neg('S12','tardio',()=>move(late),/OPERACAO_INCOMPATIVEL/)
 await access('bloquear')
 for(let a of ['p','gm','b']){
 let info=await read(a);ok(!info.liberado&&info.estoque[0].quantidade===1)
 await neg('S07','retirada '+a,async()=>move(await params('single','retirar',1,a),a),/ACESSO_BLOQUEADO/)
 }
 ev('S03','bloqueio',true);await access()
 await neg('S25','equipado',async()=>move(await params('eq')),/EQUIPAMENTO_INDISPONIVEL/)
 await neg('S14','carga parcial',async()=>move(await params('loaded')),/PILHA_INCOMPATIVEL/)
 for(let n of [0,-1,0.5,2147483648,8])await neg('S15','limite '+n,async()=>move(await params('med','depositar',n)),/22023|22P02|22003|ESTOQUE_INSUFICIENTE/)
 let id
 for(let [src,d,qty,merge] of [['med','depositar',2,null],['med','depositar',5,'first'],['first','retirar',2,null],['first','retirar',5,'second']]){
 let pa=await params(src==='first'?id:src,d,qty,'p',merge==='first'?id:merge==='second'?room.partial:null)
 let rp=await move(pa)
 if(!id){id=rp.destino;ok.notEqual(id,'med');await neg('S15','incompativel',async()=>move(await params('tonic','depositar',1,'p',id)),/PILHA_INCOMPATIVEL/)}
 if(d==='retirar'&&!room.partial)room.partial=rp.destino
 ok.equal(await units(),origin)
 ev('S15',d,[qty,(await stock()).find(i=>i.id===id)?.quantidade||0,origin,rp.revisaoEstoque])
 }
 ok.equal(inv(await sheet()).find(i=>i.id===room.partial).qty,7)
 await token()
 let c=await start()
 let combat=await read();ok(combat.liberado&&combat.combate&&!combat.acessoEfetivo&&combat.estoque.length===1)
 await neg('S25','combate',async()=>move(await params('single','retirar')),/COMBATE_ATIVO/)
 await end(c.combate);ok((await read()).acessoEfetivo)
 await q('update mesas set mapa_ativo_jogadores_id=mapa_ativo_jogadores_id where id=$1',[m]);ok((await read()).liberado)
 await q('update mesas set mapa_ativo_jogadores_id=$2 where id=$1',[m,room.next]);ok(!(await read()).liberado)
 await access();await access('encerrar_sessao_narrativa');ok(!(await read()).liberado)
 ev('S26','combate, mapa, fim',true)
 await access()
 const pause=async val=>q('select com13_integridade.plat02_disponibilidade($1,$2,$3,(select versao_acesso from com13_integridade.stash_controle where mesa=$1),$4,true)',[m,val,U(),enabled])
 await pause(false);ok.deepEqual(await read(),{habilitado:false})
 await neg('S30','pausa',()=>move({...late,p_op:U()}),/NAO_HABILITADO/)
 await pause(true);ok(!(await read()).liberado);ok.equal((await stock()).length,1)
 if(enabled)await neg('S30','saida COM18',()=>q("delete from com13_integridade.mesas_com18 where mesa=$1",[m]),conflict)
 else{await q("insert into com13_integridade.mesas_6b_ativo values($1)",[m]);await q("insert into com13_integridade.mesas_com18(mesa) values($1)",[m]);await neg('S30','guarda mantida',()=>move({...late,p_op:U()}),/ACESSO_BLOQUEADO/)}
 for(let stmt of ['delete from fichas where id=$2 and mesa_id=$1','update fichas set mesa_id=null where id=$2 and mesa_id=$1','delete from mesas where id=$1 and $2::uuid is not null'])await neg('S27',stmt.split(' where')[0],()=>q(stmt,[m,room.p]),/PT409|23503|42501|55000/)
 ok.equal(await units(),origin)
 let h=await history('gm',{p_limite:100})
 let entry=h.find(t=>t.op===p.p_op)
 ok(entry.responsavel===acc.p.user.id&&entry.evento.personagem===room.p&&entry.evento.origem==='single'&&entry.evento.quantidade===1&&entry.evento.tipo==='depositar')
 let panel=await rpc('painel_equipamento','p',{p_mesa:m,p_ficha:room.p})
 ok(!JSON.stringify(panel).includes('plat02_stash'))
 let other=await rpc('reconciliar_equipamento','b',{p_mesa:m,p_op:p.p_op})
 ok(!JSON.stringify(other).includes('single'))
 await q("update com13_integridade.movimentos_equipamento set instante='2026-12-14 12:00:00+00' where mesa=$1 and pedido->>'acao'='plat02_stash'",[m])
 h=await history('gm',{p_limite:100});let page=[],cursor={}
 for(let i=0;i<30;i++){let arr=await history('gm',{...cursor,p_limite:3});if(!arr.length)break;page.push(...arr);cursor={p_antes:arr.at(-1).instante,p_antes_op:arr.at(-1).op}}
 ok.deepEqual(h,page);ok.deepEqual(h.map(i=>i.op),h.map(i=>i.op).sort().reverse());ev('S28','empate, cursor, painel',h.length)
 await q('update mesas set mestre_id=$2 where id=$1',[m,acc.b.user.id])
 ok(!(await read()).liberado);ok((await history('b')).length>0)
 await neg('S17','ex-Xerife histórico',()=>history(),deny)
 await neg('S17','ex-Xerife recibo',()=>receipt(cmd,false,'gm'),deny)
 await neg('S17','ex-Xerife acesso',()=>access('liberar','gm',1),deny)
 await q('delete from membros_mesa where mesa_id=$1 and usuario_id=$2',[m,acc.p.user.id])
 await forbidden('p','S17',p);ok.equal(await units(),origin)
}
async function race(enabled){
 let m=room.m,initial=await units()
 await token();await access()
 let y=await db()
 const ctl=async(a='p')=>{await y.query('begin');await y.query("set local role authenticated");await y.query("select set_config('request.jwt.claims',$1,true)",[Buffer.from(acc[a].access_token.split('.')[1],'base64url').toString()])}
 const direct=async(p,c=y)=>one("select public.plat02_movimentar($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) v",Object.values(p),c)
 const mark=async()=> (await one("select clock_timestamp()::text ts")).ts
 const commit=async n=>{await y.query('commit');ev('S09',n,await mark())}
 try{
 let p=await params('single'),second=await params('b1','depositar',2,'b')
 await ctl();await direct(p)
 await neg('S09','depósitos',()=>move(second,'b'),/OCUPADO/)
 await neg('S22','movimento primeiro',()=>access('bloquear','gm',p.p_versao_acesso),/55P03|OCUPADO/)
 await neg('S22','save concorrente',async()=>{await x.query("begin");try{await x.query("set local lock_timeout='100ms'");await x.query("update fichas set updated_at=now() where id=$1",[room.p])}finally{await x.query("rollback")}},/55P03/)
 await commit('depósito p');await move(second,'b');ev('S09','depósito b',await mark())
 let mine=await params('single','retirar'),other=await params('single','retirar',1,'b'),dist=await params('b1','retirar',2,'b')
 await ctl();await direct(mine)
 for(let pa of [other,dist])await neg('S09','retirada '+pa.p_item,()=>move(pa,'b'),/OCUPADO/)
 await commit('retirada p')
 let reread=await read('b');ok(!reread.estoque.find(i=>i.id==='single'))
 await neg('S08','perdedor após releitura',()=>move(other,'b'),/ESTOQUE_INSUFICIENTE/)
 await move(dist,'b');ev('S08','única + retirada distinta',await mark())
 ok.equal(await units(),initial);ok.equal((await stock()).length,0)
 let a=await params('med','depositar',1)
 await ctl('gm');await y.query("select public.plat02_acesso($1,$2,'bloquear',$3)",[m,U(),a.p_versao_acesso])
 await neg('S22','bloqueio primeiro',()=>move(a),/OCUPADO/);await commit('bloqueio')
 await neg('S22','após bloqueio',()=>move(a),/ACESSO_BLOQUEADO/);await access()
 for(let [label,sql,values] of [
 ['mapa','update mesas set mapa_ativo_jogadores_id=$2 where id=$1',[m,room.next]],
 ['xerife','update mesas set mestre_id=$2 where id=$1',[m,acc.b.user.id]],
 ['participante','delete from membros_mesa where mesa_id=$1 and usuario_id=$2',[m,acc.p.user.id]],
 ['ficha','update fichas set updated_at=clock_timestamp() where id=$1',[room.p]],
 ['combate',"select public.gerenciar_combate($1,'iniciar',null,$2::jsonb)",[m,JSON.stringify([{token_id:room.token,modo:'ficha',prioridade:1}])]]]){
 let t=await params('med')
 if(label==='combate')await ctl('gm');else await y.query("begin")
 await y.query(sql,values)
 await neg('S22','concorrência '+label,()=>move(t),/OCUPADO/)
 if(label==='ficha'){await commit('save');await neg('S22','save antigo',()=>move(t),/ESTADO_DESATUALIZADO/)}
 else {await y.query('rollback');ev('S22','abortado '+label,await mark())}
 }
 await failures()
 for(let committed of [false,true]){
 let p=await params('single',committed?'depositar':'depositar')
 let loss=await db();loss.on('error',()=>{})
 await loss.query("begin");await loss.query("set local role authenticated")
 await loss.query("select set_config('request.jwt.claims',$1,true)",[Buffer.from(acc.p.access_token.split('.')[1],'base64url').toString()])
 await direct(p,loss)
 let wait=loss.query((committed?'commit;':'')+'select pg_sleep(2)').catch(()=>{})
 let start=Date.now()
 if(committed)while(!(await one("select 1 from com13_integridade.movimentos_equipamento where mesa=$1 and op=$2",[m,p.p_op]))){if(Date.now()-start>2500)throw Error('commit delayed')}
 loss.connection.stream.destroy();await wait;await loss.end()
 let r
 for(let i=0;i<40;i++){try{r=await receipt(p.p_op);break}catch(e){if(e.code!=='55P03')throw e;await new Promise(r=>setTimeout(r,80))}}
 ok.equal(r.situacao,committed?'confirmado':'desconhecido')
 if(!committed)ok.equal((await receipt(p.p_op,true)).situacao,'encerrado')
 else ok.deepEqual(r,await move(p))
 ev('S12','socket interrompido '+(committed?'pós':'pré'),r.situacao)
 }
 ok.equal(await units(),initial)
 await prepare(enabled,false,true)
 const pack0=await pack()
 await y.query('begin')
 await provision(enabled,pack0,y)
 await neg('S01','concorrente',()=>provision(enabled,pack0),/55P03/)
 await commit('nova mesa')
 await neg('S01','repetir',()=>provision(enabled,pack0),/MESA_NAO_CONCILIADA/)
 ok.equal((await one("select count(*) n from com13_integridade.stash_controle where mesa=$1",[room.m])).n,'1')
 ok.deepEqual((await call('ler_stash','p',{})).estoque,[])
 if(enabled)return
 await prepare(false,false)
 let dup=(await sheet()).dados;dup.inventoryItems.push(dup.inventoryItems[1])
 await patch(dup)
 await neg('S01','ambígua',async()=>provision(false,await pack()),/INVENTARIO_AMBIGUO|PT409/)
 }finally{await y.end()}
}
async function failures(){
 let m=room.m,p=await params('med','depositar',1)
 const snapshot=async()=>hash(JSON.stringify((await one(`select
 (select jsonb_agg(e order by arma) from com13_integridade.equipamentos e where mesa=$1) itens,
 (select jsonb_agg(f order by id) from fichas f where mesa_id=$1) fichas,
 (select jsonb_agg(r order by op) from com13_integridade.movimentos_equipamento r where mesa=$1) mov,
 (select to_jsonb(c) from com13_integridade.stash_controle c where mesa=$1) controle,
 (select revisao from mesa_combate_sinais where mesa_id=$1) sinal,
 (select transacao from com13_integridade.com22a_ultima_revisao where mesa_id=$1) xid`,[m]))))
 let b=await snapshot()
 await x.query("create function com13_integridade.qa_stop() returns trigger language plpgsql set search_path='' as $$begin raise exception 'QA_%',tg_argv[0];end$$; revoke all on function com13_integridade.qa_stop() from public,anon,authenticated,service_role")
 try{
 for(let [name,t,operation] of [['recibo','com13_integridade.movimentos_equipamento','insert'],['origem','com13_integridade.equipamentos','update'],['destino','com13_integridade.equipamentos','insert'],['ficha','public.fichas','update'],['revisao','com13_integridade.stash_controle','update'],['sinal','public.mesa_combate_sinais','update'],['diferido','public.fichas','update']]){
 let def=name==='diferido'
 await q("create "+(def?'constraint ':'')+'trigger zzzzqa after '+operation+' on '+t+(def?' deferrable initially deferred':'')+" for each row execute function com13_integridade.qa_stop('"+name+"')")
 try{
 await neg('S11',name,()=>move(p),new RegExp('QA_'+name))
 ok.equal(await snapshot(),b)
 }finally{await q('drop trigger zzzzqa on '+t)}
 }
 ev('S11','7 fotografias iguais',b)
 }finally{await q('drop function com13_integridade.qa_stop()')}
}
async function legacy(enabled){
 await access()
 let m=room.m,old=await sheet(), orig=old.dados
 let eq=(acao,id,versao,detalhes={},actor='p')=>rpc('operar_equipamento',actor,{p_mesa:m,p_ficha:room.p,p_acao:acao,p_arma:id,p_op:U(),p_versao:versao,p_detalhes:detalhes})
 let offer
 if(enabled){
 offer=await eq('oferecer','single',1,{destino:room.b})
 await neg('S25','oferta vigente',async()=>move(await params('single')),/EQUIPAMENTO_INDISPONIVEL/)
 await patch({...orig,nota:'sintetica'})
 }
 let deposited=await params('single'), r=await move(deposited)
 if(enabled)await neg('S21','aceite antigo',()=>eq('aceitar','single',1,{solicitacao:offer.op},'b'),/PT409|P0002|42501/)
 let now=await sheet()
 for(let [label,d] of [['1.4.8 UPDATE',orig],['id alterado',{...orig,inventoryItems:orig.inventoryItems.map(i=>i.id==='single'?{...i,id:U()}:i)}],['legado',{...now.dados,inventoryItems:undefined,inventario:'antigo'}],['1.4.10 snapshot',orig]]){
 await neg('S21',label,()=>patch(d),/PT409|42501|22023/)
 }
 let cond=await http('rest','/fichas?id=eq.'+room.p+'&updated_at=eq.'+encodeURIComponent(old.updated_at),'p',{dados:orig},'PATCH',{Prefer:'return=representation'})
 ok.equal(cond.length,0);ev('S20','1.4.9 CAS anterior',cond.length)
 for(let up of [false,true])await neg('S21',up?'UPSERT':'INSERT',()=>http('rest','/fichas','p',{id:up?room.p:U(),mesa_id:m,usuario_id:acc.p.user.id,dados:orig,nome_personagem:'Lab'},'POST',{Prefer:up?'resolution=merge-duplicates':'return=representation'}),/PT409|42501|22023/)
 await patch({...now.dados,nota:'legitima'},'p','&updated_at=eq.'+encodeURIComponent(now.updated_at))
 ok.equal((await sheet()).dados.nota,'legitima');ok.deepEqual(await move(deposited),r)
 ok.equal((await stock()).length,1);ev('S20','1.4.10 CAS atual',true)
 let did=U(),send=()=>rpc('enviar_item_para_jogador','gm',{p_mesa_id:m,p_ficha_id:room.p,p_entrega_id:did,p_item_data:{nome:'Lab',group:'equipamentos',listId:'equipamentos_comuns',volume:1},p_quantidade:1})
 await send();await send()
 let d=(await sheet()).dados
 let received={...d,receivedDeliveryIds:[did],inventoryItems:[...d.inventoryItems,{id:did,name:'Lab',group:'equipamentos',listId:'equipamentos_comuns',attrs:{volume:1},qty:1,storageLocation:'solto'}]}
 await patch(received)
 await neg('S25','aguarda entrega',async()=>move(await params(did)),/EQUIPAMENTO_INDISPONIVEL/)
 await rpc('confirmar_entrega_item','p',{p_entrega_id:did});await move(await params(did))
 await send()
 await neg('S21','recibo antigo',()=>patch(received),/PT409|42501/)
 ok.equal((await stock()).filter(i=>i.id===did).length,1);ev('S23','entrega repetida',true)
 const buy=()=>rpc('adquirir_arma_catalogo','p',{p_mesa:m,p_ficha:room.p,p_op:U(),p_grupo:'equipamentos_comuns',p_modelo:'Velas comuns',p_quantidade:1,p_destino:'solto',p_modo:'compra',p_saldo:800,p_desconto:false,p_revisao:0})
 const job=async(a,acao,args)=>rpc('operar_oficio_mesa',a,{p_mesa:m,p_ficha:room.p,p_op:U(),p_acao:acao,p_args:args,p_revisao:(await sheet()).dados.revisaoDinheiro||0})
 if(enabled){
 let b=await buy();ok(b.arma);let count=await units()
 await eq('retirar','med',1);await eq('repor','med',2);ok.equal(await units(),count)
 await eq('consumir_pilha','med',3,{quantidade:1});ok.equal(await units(),count-1)
 let of=await eq('oferecer','med',4,{destino:room.b});await eq('aceitar','med',4,{solicitacao:of.op},'b')
 ok(inv(await sheet('b')).some(i=>i.id==='med'));ev('S23','compra, retirar, repor, consumo, aceite',true)
 await eq('melhoria_excepcional','parcial',1,{motivo:'lab',capacidade:7},'gm')
 let rule=await job('gm','parametrizar',{motivo:'lab',pericia:'engenharia',lista:'equipamentos_comuns',modelo:'Velas comuns',dificuldade:4,ferramentas:'lab'})
 let prod=await job('p','fabricar',{regra:rule.op});ok(prod.op);ev('S23','melhoria e fabricação iniciada',true)
 await job('gm','avancar_tempo',{dias:7,dia:0,motivo:'laboratório'})
 let finish=await job('p','concluir',{processo:prod.op})
 if(finish.situacao==='falha_comum')finish=await job('p','complementar',{processo:prod.op})
 if(finish.situacao==='critico_pendente')finish=await job('gm','critico',{processo:prod.op,motivo:'lab',escolha:'tempo'})
 ev('S23','fabricação final',finish.situacao)
 if(finish.arma)ok(inv(await sheet()).some(i=>i.id===finish.arma))
 }else{
 for(let [k,f] of Object.entries({buy,retirar:()=>eq('retirar','med',1),oferta:()=>eq('oferecer','med',1,{destino:room.b}),consumo:()=>eq('consumir_pilha','med',1,{quantidade:1}),reconhecer:()=>eq('reconhecer','med',1,{},'gm'),fabricar:()=>job('p','fabricar',{})}))await neg('S23','RPC '+k,f,/55000/)
 await localWrites(true)
 }
 await prepare(enabled,false)
 ok.equal((await read()).habilitado,false)
 await patch({...((await sheet()).dados),nota:'controle'})
 await neg('S30','não provisionada',()=>access('liberar','gm',1),/55000/)
 if(!enabled)await localWrites(false)
 else {ok((await rpc('operar_equipamento','gm',{p_mesa:room.m,p_op:U(),p_acao:'reconhecer',p_ficha:room.p,p_arma:'med',p_versao:0,p_detalhes:{estado:items[3],motivo:'lab'}})).op);ev('S23','reconhecimento controle',true)}
 let av=U()
 await http('rest','/fichas','p',{id:av,mesa_id:null,usuario_id:acc.p.user.id,nome_personagem:'Avulsa',dados:{inventoryItems:[]}})
 room.p=av;await patch({inventoryItems:[gear('local','equipamentos_comuns')]});ok.equal(inv(await sheet()).length,1);ev('S20','avulsa',true)
}
async function localWrites(protectedRoom){
 for(let [n,fn] of Object.entries({
 'compra local':d=>{d.dinheiro='799.90';d.inventoryItems.push(gear(U(),'equipamentos_comuns'))},
 'fabricação local':d=>{d.dinheiro='798.50';d.inventoryItems.push(gear(U(),'tonicos'))},
 'consumo local':d=>{d.inventoryItems.find(i=>i.id==='med').qty--},
 'atributo local':d=>{d.inventoryItems.find(i=>i.id==='med').attrs.detalhes='Lab'},
 'localização pessoal':d=>{d.inventoryItems.find(i=>i.id==='med').storageLocation='mochila'}
 })){
 let d=(await sheet()).dados;fn(d)
 try{await patch(d);ev('S23',n,{protectedRoom,aceito:true})}catch(e){ev('S23',n,{protectedRoom,aceito:false,motivo:e.message});if(!protectedRoom)throw e}
 }
}

async function token(){await q("insert into mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,iniciativa,visible_to_players) values($1,$2,$3,'player',$4,$5,'Lab',65,true)",[room.token,room.m,room.map,room.p,acc.p.user.id])}
async function start(){return rpc('gerenciar_combate','gm',{p_mesa_id:room.m,p_acao:'iniciar',p_participantes:[{token_id:room.token,modo:'ficha',prioridade:1}]})}
async function end(c){return rpc('gerenciar_combate','gm',{p_mesa_id:room.m,p_acao:'encerrar',p_versao:c.versao,p_combate_id:c.id})}

async function extra(enabled){
 const m=room.m
 await access()
 await move(await params('gm1','depositar',2,'gm'),'gm')
 await neg('S27','ficha só com histórico',()=>q('delete from fichas where id=$1',[room.gm]),/PT409/)
 await move(await params('gm1','retirar',2,'gm'),'gm')
 ok.equal(inv(await sheet('gm'))[0].id,'gm1')
 let a=await params('ammo','depositar',4),u=await units()
 let r=await move(a);ok.equal(await units(),u);ok.equal((await stock())[0].quantidade,4)
 let b=await params(r.destino,'retirar',4,'p','ammo')
 await neg('S15','versão destino',()=>move({...b,p_versao_destino:55}),/ESTADO_DESATUALIZADO/)
 await move(b);ok.equal(await units(),u);ok.equal(inv(await sheet()).find(i=>i.id==='ammo').qty,10)
 ev('S15','munições: separação e fusão',[10,4,6,10])
 let param=await params('parcial')
 let original=await sheet(),t=original.updated_at
 await q("update fichas set updated_at=date_trunc('second',clock_timestamp())+interval '123456 microseconds' where id=$1",[room.p])
 let updated=await params('parcial');ok(updated.p_ficha_atualizada.includes('123456'))
 await neg('S21','milissegundos',()=>move({...updated,p_ficha_atualizada:new Date(updated.p_ficha_atualizada).toISOString()}),/ESTADO_DESATUALIZADO/)
 await move(updated);ok.equal((await receipt(updated.p_op)).situacao,'confirmado')
 let c=await read()
 await q("update mesas set mestre_id=$2 where id=$1",[m,acc.b.user.id]);ok(!(await read()).liberado)
 await access('liberar','b')
 await token();let fight=await rpc('gerenciar_combate','b',{p_mesa_id:room.m,p_acao:'iniciar',p_participantes:[{token_id:room.token,modo:'ficha',prioridade:1}]})
 await access('encerrar_sessao_narrativa','b')
 await rpc('gerenciar_combate','b',{p_mesa_id:room.m,p_acao:'encerrar',p_versao:fight.combate.versao,p_combate_id:fight.combate.id})
 ok(!(await read()).acessoEfetivo);ok.deepEqual((await read()).estoque,c.estoque)
 ev('S26','fim narrativo durante combate',true)
 await access('liberar','b')
 await neg('S16','ficha alheia',()=>read('p',room.b),/42501/)
 await neg('S28','cursor incompleto',()=>history('b',{p_antes_op:U()}),/22023/)
 await neg('S28','limite',()=>history('b',{p_limite:101}),/22023/)
 await neg('S27','retitular',()=>q('update fichas set usuario_id=$2 where id=$1',[room.p,acc.b.user.id]),/42501|PT409|22023/)
 const old=room
 await prepare(enabled,false,true)
 await neg('S16','outra mesa real',()=>call('ler_stash','out',{}),/42501/)
 await provision(enabled,await pack())
 await neg('S16','destino de outra sala',()=>move({...updated,p_mesa:room.m,p_op:U()}),/42501/)
 await neg('S27','exclusão vazia',()=>q('delete from mesas where id=$1',[room.m]),/23503|PT409/)
 room=old
 ok.equal(await units(),u)
}
