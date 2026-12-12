// Somente no banco descartável do BL-COM-05, após a proposta 7.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { query, args } = require("./bl-com03-postgres.cjs");
const { seed, room, gm, player, other, extern, sheet, pc, q, as, check, refuse } = require("./com19-confirmacao-pg17.cjs");

const R = q(room), admin = "reset role;";
const ids = Array.from({length:4}, () => randomUUID());
const presence = as(player)+"select public.presenca_6b_xerife("+[R,q(randomUUID()),q(sheet),false]+");"+admin;
const setup = seed + presence;
const roll = (pool,id=ids[0],version=0) => "public.rolar_6b_xerife("+[R,q(pool),version,q(id)]+")";
const consume = (pool,indices,id=ids[1]) => "public.consumir_6b_xerife("+[R,q(pool),1,"array["+indices+"]",q(id)]+")";
const renew = pool => "public.renovar_6b_xerife("+[R,q(pool),2,q(ids[2])]+")";
const reconcile = (pool,id) => "public.reconciliar_6b_xerife("+[R,q(pool),q(id)]+")";
const history = pool => "public.historico_6b_xerife("+[R,q(pool)]+")";
const count = "(select count(*) from xerife_6b.conjunto_operacoes where mesa_id="+R+")";
const sql = ["begin;",setup];
function scenario(...statements) {
  sql.push("savepoint caso;",...statements,"rollback to caso;release caso;");
}
scenario("delete from com13_integridade.ataques_confirmados where mesa="+R+";delete from com13_integridade.mesas_com19 where mesa="+R+";delete from com13_integridade.mesas_com18 where mesa="+R+";",
  as(gm),"select "+reconcile("secreto",ids[3])+";",admin,
  "do $$begin delete from com13_integridade.mesas_6b_ativo where mesa_id="+R+";raise exception 'Saída incompatível';exception when sqlstate 'PT409' then null;end$$;",
  as(gm),refuse(roll("secreto",ids[3]),"PT409"),refuse("public.rolar_6b_xerife("+R+",'aberto',0)","55000"),
  admin,"delete from public.mesas where id="+R+";",check(count+"=0","cascata legítima"));
const source = randomUUID(), dest = randomUUID(), weapon = "arma-com21b";
const oficio=(ficha,acao,rev,args={},op=randomUUID())=>"public.operar_oficio_mesa("+[R,q(ficha),q(op),q(acao),rev,q(JSON.stringify(args))+"::jsonb"]+")";
const rpcItem = (acao,id,versao,dados) => "public.operar_equipamento("+[R,q(id),q(acao),q(source),q(weapon),versao,q(JSON.stringify(dados))+"::jsonb"]+")";
for (const saldo of [0,3]) {
  const item={id:weapon,name:"Colt Padrão",group:"armas",listId:"revolveres",qty:1,equipped:false,storageLocation:"solto",
    ammoCurrent:saldo,ammoMax:6,attrs:{tambor:6,recarga:"3 ações"}};
  const reconhecer=rpcItem("reconhecer",randomUUID(),0,{estado:item,motivo:"Conferido com o inventário da mesa"});
  const melhorar=rpcItem("melhoria_excepcional",randomUUID(),1,{motivo:"Exceção documentada",capacidade:8});
  const offer=randomUUID(), aceitar=rpcItem("aceitar",randomUUID(),2,{solicitacao:offer});
  const fixture=[
    "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+[q(source),"null",q(player),"'Origem'",4,"'Atirador'",q(JSON.stringify({inventoryItems:[item]}))+"::jsonb"]+");",
    "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+[q(dest),R,q(other),"'Destino'",4,"'Atirador'","'{}'::jsonb"]+");",
    as(gm),admin,"update public.fichas set mesa_id="+R+" where id="+q(source)+";",
    as(player),refuse(reconhecer,"42501"),as(gm),"select "+reconhecer+";",as(player),refuse(melhorar,"42501"),
    as(gm),"select "+melhorar+";",as(player),"select "+rpcItem("oferecer",offer,2,{destino:dest})+";",refuse(aceitar,"42501")];
  scenario(...fixture,as(other),"select "+aceitar+";select "+aceitar+";",admin,
    check("(select jsonb_array_length(dados->'inventoryItems')=0 from public.fichas where id="+q(source)+")","remoção única"),
    check("(select jsonb_array_length(dados->'inventoryItems')=1 and dados#>>'{inventoryItems,0,ammoCurrent}'="+q(saldo)+
      " and dados#>>'{inventoryItems,0,ammoMax}'='8' from public.fichas where id="+q(dest)+")","transferência conserva munição e melhoria"));
  const staleSource = itemCopy => "do $$begin update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',"+
    q(JSON.stringify([itemCopy]))+"::jsonb) where id="+q(source)+";raise exception 'Restauração obsoleta aceita';exception when sqlstate 'PT409' then null;end$$;";
  scenario(...fixture,as(other),"select "+aceitar+";",as(player),staleSource(item),staleSource({...item,id:randomUUID()}),
    admin,check("(select jsonb_array_length(dados->'inventoryItems')=0 from public.fichas where id="+q(source)+")","origem continua vazia"));
  scenario(...fixture,admin,"create function pg_temp.recusar_destino() returns trigger language plpgsql as $$begin raise exception 'falha' using errcode='P7021';end$$;",
    "create trigger falhar_entrada before update of dados on public.fichas for each row when(new.id="+q(dest)+") execute function pg_temp.recusar_destino();",
    as(other),refuse(aceitar,"P7021"),admin,check("(select ficha="+q(source)+" from com13_integridade.equipamentos where mesa="+R+" and arma="+q(weapon)+")","rollback da troca de titular"),
    check("(select dados#>>'{inventoryItems,0,id}'="+q(weapon)+" from public.fichas where id="+q(source)+")","rollback da remoção"));
}
// A mesma fixture e a mesma transação do BL-COM-05. Nenhum serviço adicional.
let disputarReliquias;
if(process.argv.includes("--reliquias")){
  const {map,npc,j}=require("./com19-confirmacao-pg17.cjs");
  const id=randomUUID(),weapon={id:randomUUID(),name:"Revólveres de Brasa",group:"armas",listId:"revolveres",ammoCurrent:1,ammoMax:6,qty:1};
  const roomRow=" from public.mesas where id="+R;
  const put=as(gm)+"select public.salvar_cena_6b("+R+","+q(map)+",versao_cena_6b,"+q(randomUUID())+
    ",(select jsonb_agg(case when e->>'instanceId'="+q(npc)+" then jsonb_set(e,'{data,inventoryItems}',"+j([weapon])+") else e end order by n) from jsonb_array_elements(cena_ativa) with ordinality x(e,n)))"+roomRow+";";
  const fixture=[put,admin,"insert into com13_integridade.armas_instancia(mesa,instancia,arma,estado) values("+[R,q(npc),q(weapon.id),j(weapon)]+");"];
  const grant=(op,model,seconds)=>"public.operar_reliquia("+[R,q(op),q(npc),q(map),q(weapon.id),"(select versao_cena_6b"+roomRow+")",q(model),1,seconds??"null","null"]+")";
  const burn=grant(id,"morgan_revolveres_brasa",null);
  for(const [lista,modelo] of [["revolveres","Revólveres de Brasa"],["armas_corpo_a_corpo","Baioneta Maculada"]]){
    const buy=mode=>"public.adquirir_arma_catalogo("+[R,q(sheet),q(randomUUID()),q(lista),q(modelo),1,"'solto'",q(mode),0,false,0]+")";
    scenario(as(player),refuse(buy("compra"),"55000"),refuse(buy("loot"),"42501"),
      refuse(oficio(sheet,"pedir_saque",0,{lista,modelo,quantidade:1}),"22023"),as(gm),
      refuse(oficio(sheet,"parametrizar",0,{lista,modelo,pericia:"engenharia",dificuldade:0,ferramentas:"Oficina",motivo:"Catálogo"}),"22023"),
      admin,check("not exists(select from com13_integridade.armas_instancia where mesa="+R+" and reliquia is not null)","sem emissão por via comum"),
      check("com13_integridade.saldo_apos_disparo("+[R,q(sheet),q(modelo),1,6]+")=0","nome sem procedência consome munição"));
  }
  scenario(...fixture,as(player),refuse(burn,"42501"),as(gm),"select "+burn+";select "+burn+";",
    refuse(grant(randomUUID(),"morgan_revolveres_brasa",null),"PT409"),admin,
    check("(select count(*) from com13_integridade.movimentos_equipamento where mesa="+R+" and op="+q(id)+")=1","recibo único"));
  const sceneVersion="(select versao_cena_6b"+roomRow+")";
  const copied="(select jsonb_agg(e order by n)||jsonb_build_array((select src||jsonb_build_object('instanceId',"+q(randomUUID())+"::text) from jsonb_array_elements(m.cena_ativa) src where src->>'instanceId'="+q(npc)+")) from public.mesas m,jsonb_array_elements(m.cena_ativa) with ordinality x(e,n) where m.id="+R+" group by m.id)";
  scenario(...fixture,as(gm),"select "+burn+";",refuse("public.salvar_cena_6b("+[R,q(map),sceneVersion,q(randomUUID()),copied]+")","PT409"));
  const sibling="(select (e->>'instanceId')::uuid from public.mesas m,jsonb_array_elements(m.cena_ativa) e where m.id="+R+" and e->>'sourceId'='molde' and e->>'instanceId'<>"+q(npc)+")";
  const change=grant(randomUUID(),"silas_baioneta_maculada",3).replace(/null\)$/i,sibling+")");
  scenario(...fixture,as(gm),"select "+grant(id,"silas_baioneta_maculada",3)+";",admin,
    "update com13_integridade.armas_instancia set retornos=array[statement_timestamp()+interval '3 seconds'] where mesa="+R+" and arma="+q(weapon.id)+";",
    "create temporary table prazos as select retornos from com13_integridade.armas_instancia where mesa="+R+" and arma="+q(weapon.id)+";",
    as(gm),"select "+change+";",admin,check("(select instancia="+sibling+" and segundos_recuperacao=3 and retornos=(select retornos from prazos) from com13_integridade.armas_instancia where mesa="+R+" and arma="+q(weapon.id)+")","transferência conserva identidade e prazo"));
  const relFicha=(model,seconds,origin,version,op)=>"public.entregar_reliquia_ficha("+[R,q(op),q(sheet),q(player),
    "(select instante from alvo_reliquia)",q(weapon.id),q(model),1,seconds??"null",version,origin?q(npc):"null",origin?q(map):"null"]+")";
  const stamp="create temp table alvo_reliquia as select updated_at as instante from public.fichas where id="+q(sheet)+";grant select on alvo_reliquia to authenticated;";
  const transfer=relFicha("silas_baioneta_maculada",2,true,sceneVersion,randomUUID());
  const initialScene="create temp table versao_transferencia as select versao_cena_6b as v"+roomRow+";grant select on versao_transferencia to authenticated;";
  const deliver=transfer.replace(sceneVersion,"(select v from versao_transferencia)");
  const ledger=" from com13_integridade.armas_instancia where mesa="+R+" and arma="+q(weapon.id);
  const holder=" from public.fichas where id="+q(sheet);
  const tagged="(select count(*)=1 and bool_and(ficha_portadora="+q(sheet)+" and segundos_recuperacao=2)"+ledger+")";
  const fixtureTransfer=[...fixture,as(gm),"select "+grant(id,"silas_baioneta_maculada",2)+";",admin,stamp,initialScene];
  const proj="public.ler_municao_sobrenatural("+R+")";
  scenario(...fixtureTransfer,as(player),refuse(deliver,"42501"),as(gm),"select "+deliver+";select "+deliver+";",admin,
    check(tagged,"identidade única depois de replay"),
    check("(select count(*)=1 from jsonb_array_elements((select dados->'inventoryItems'"+holder+")) i where i->>'id'="+q(weapon.id)+")","mesma arma na ficha"),
    as(player),check("jsonb_array_length("+proj+")=1","titular lê a sua arma"),as(other),check("jsonb_array_length("+proj+")=0","outro jogador não recebe a arma"),admin,
    check("com13_integridade.saldo_apos_disparo("+[R,q(sheet),q(weapon.id),1,6]+")=0","primeiro disparo"),
    as(player),check("("+proj+"->0->>'recuperadas')::int=0","antes do prazo"),"select pg_sleep(2.1);",
    check("("+proj+"->0->>'recuperadas')::int=1","após espera real no PostgreSQL"));
  scenario(...fixtureTransfer,"create function pg_temp.falhar_entrega() returns trigger language plpgsql as $$begin raise exception 'falha controlada' using errcode='P7021';end$$;",
    "create trigger falhar_entrega before update of dados on public.fichas for each row when(new.id="+q(sheet)+") execute function pg_temp.falhar_entrega();",
    as(gm),refuse(deliver,"P7021"),admin,check("(select instancia="+q(npc)+" and ficha_portadora is null"+ledger+")","rollback conserva procedência"),
    check("not exists(select from com13_integridade.equipamentos where mesa="+R+" and arma="+q(weapon.id)+")","rollback sem cópia na ficha"));
  const direct=relFicha("morgan_revolveres_brasa",null,false,1,randomUUID());
  scenario("insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values("+[R,q(weapon.id),q(sheet),j(weapon)]+");",
    "update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',coalesce(dados->'inventoryItems','[]')||"+j([weapon])+") where id="+q(sheet)+";",
    stamp,
    as(player),refuse(direct,"42501"),as(gm),"select "+direct+";select "+direct+";",admin,
    check("com13_integridade.saldo_apos_disparo("+[R,q(sheet),q(weapon.id),0,6]+")=0","Brasa em ficha conserva saldo zero"));
  disputarReliquias=async function(){
    const ids=Array.from({length:3},()=>randomUUID());
    const send=(cmd,user=gm)=>query("begin;"+as(user)+"select "+cmd+";commit;");
    for(const id of ids){
      const i={...weapon,id};
      query("begin;insert into com13_integridade.equipamentos(mesa,arma,ficha,estado) values("+[R,q(id),q(sheet),j(i)]+");"+
        "update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',com13_integridade.inventario(dados)||"+j([i])+") where id="+q(sheet)+";commit;");
    }
    const stamp=query("select updated_at from public.fichas where id="+q(sheet));
    const ops=ids.map(()=>randomUUID());
    const grantPlayer=(index,slot)=>"public.entregar_reliquia_ficha("+[R,q(ops[index]),q(sheet),q(player),q(stamp),q(ids[index]),"'morgan_revolveres_brasa'",slot,"null",1,"null","null"]+")";
    const pair=await Promise.all([worker(grantPlayer(0,1)),worker(grantPlayer(1,2))]);
    for(let i=0;i<2;i++){if(pair[i].code)assert.match(pair[i].err,/55P03/);send(grantPlayer(i,i+1));}
    const extra=await worker(grantPlayer(2,1));assert.match(extra.err,/23505/);
    const exemplares=query("select json_agg(json_build_object('arma',arma,'exemplar',exemplar) order by exemplar) from com13_integridade.armas_instancia where mesa="+R+" and reliquia='morgan_revolveres_brasa'");
    assert.equal(JSON.parse(exemplares).length,2);
    console.log(JSON.stringify({caso:"emissão concorrente",mesa:room,autor:gm,versao:1,ops,concorrentes:pair.map(x=>x.code?"55P03":"00000"),terceiro:"23505",exemplares:JSON.parse(exemplares)}));
    query("begin;"+fixture.join("\n")+"commit;");
    const intervalo=18;
    send(grant(id,"silas_baioneta_maculada",intervalo));
    const sceneBefore=query("select cena_ativa"+roomRow);
    query("select com13_integridade.registrar_disparo_instancia("+[R,q(npc),q(weapon.id)]+");");

    const outraFicha=randomUUID();
    query("insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+[q(outraFicha),R,q(other),"'Destino relíquia'",4,"'Atirador'","'{}'::jsonb"]+");");
    const version=query("select versao_cena_6b"+roomRow),after=query("select updated_at from public.fichas where id="+q(sheet));
    const competingOps=[randomUUID(),randomUUID()],holders=[sheet,outraFicha];
    const commands=holders.map((h,i)=>"public.entregar_reliquia_ficha("+[R,q(competingOps[i]),q(h),q(i?other:player),
      q(i?query("select updated_at from public.fichas where id="+q(outraFicha)):after),q(weapon.id),"'silas_baioneta_maculada'",1,intervalo,version,q(npc),q(map)]+")");
    if(process.argv.includes("--save-concorrente")){
      const stale=query("select dados from public.fichas where id="+q(sheet));
      const writer=spawn("docker",args,{windowsHide:true});let output="",errors="";
      writer.stderr.on("data",b=>errors+=b);
      const exited=new Promise((res,rej)=>{writer.on("error",rej);writer.on("close",code=>code?rej(Error(errors)):res())});
      try{
        await new Promise((ready,reject)=>{const timer=setTimeout(()=>reject(Error("barreira da transferência")),15000);
          writer.stdout.on("data",b=>{output+=b;if(output.includes("TRANSFERIDA")){clearTimeout(timer);ready()}});
          writer.stdin.write("begin;"+as(gm)+"select "+commands[0]+";select 'TRANSFERIDA';\n");});
        const app="qa-save-"+competingOps[1];
        const oldSave=spawn("docker",args,{windowsHide:true});let err="";
        oldSave.stderr.on("data",b=>err+=b);oldSave.stdout.resume();
        const result=new Promise((res,rej)=>{oldSave.on("error",rej);oldSave.on("close",code=>res({code,err}))});
        oldSave.stdin.end("begin;set local application_name="+q(app)+";"+as(player)+"update public.fichas set dados="+q(stale)+"::jsonb where id="+q(sheet)+";commit;");
        let waiting=false;
        for(let i=0;i<12&&!waiting;i++){waiting=query("select exists(select from pg_stat_activity where application_name="+q(app)+" and wait_event_type='Lock')")==="t";if(!waiting)await new Promise(r=>setTimeout(r,80));}
        writer.stdin.end("commit;\n");await exited;const rejected=await result;
        assert.ok(waiting);assert.notEqual(rejected.code,0);assert.match(rejected.err,/PT409/);
        assert.equal(query("select ficha_portadora"+ledger),sheet);assert.equal(query("select count(*) from public.fichas f cross join lateral jsonb_array_elements(com13_integridade.inventario(f.dados)) i where f.mesa_id="+R+" and i->>'id'="+q(weapon.id)),"1");
        console.log(JSON.stringify({caso:"transferência contra save",mesa:room,op:competingOps[0],correlacaoSave:app,autor:gm,titular:player,aguardouLock:waiting,sqlstate:["00000","PT409"],versaoInicial:version,versaoFinal:query("select versao_cena_6b"+roomRow),portador:sheet,quantidadeFinal:1}));return;
      }finally{if(writer.exitCode===null&&!writer.stdin.writableEnded)writer.stdin.end("rollback;\n")}
    }
    const before=query("select jsonb_build_object('origem',instancia,'retornos',retornos,'exemplar',exemplar)"+ledger);
    const transferPair=await Promise.all(commands.map(c=>worker(c)));assert.equal(transferPair.filter(x=>x.code===0).length,1);
    const win=transferPair.findIndex(x=>x.code===0);assert.match(transferPair[1-win].err,/55P03|PT409/);
    send(commands[win]);assert.equal(query("select ficha_portadora"+ledger),holders[win]);
    const receipts=query("select json_agg(op) from com13_integridade.movimentos_equipamento where mesa="+R+" and op in ("+competingOps.map(q)+")");
    assert.deepEqual(JSON.parse(receipts),[competingOps[win]]);
    console.log(JSON.stringify({caso:"transferência concorrente",mesa:room,autor:gm,versao:version,ops:competingOps,antes:JSON.parse(before),
      sqlstate:transferPair.map(x=>x.code?x.err.match(/55P03|PT409/)[0]:"00000"),portador:holders[win],recibos:JSON.parse(receipts),versaoFinal:query("select versao_cena_6b"+roomRow)}));

    const afterLedger=query("select jsonb_build_object('origem',instancia,'retornos',retornos,'exemplar',exemplar)"+ledger);
    assert.deepEqual(JSON.parse(afterLedger).retornos,JSON.parse(before).retornos);
    const staleScene="public.salvar_cena_6b("+[R,q(map),"(select versao_cena_6b"+roomRow+")",q(randomUUID()),q(sceneBefore)+"::jsonb"]+")";
    const restored=await worker(staleScene);assert.match(restored.err,/PT409/);
    const user=win?other:player;
    const project=()=>JSON.parse(send("public.ler_municao_sobrenatural("+R+")",user)).find(r=>r.arma===weapon.id);
    assert.equal(project().recuperadas,0);
    const waitMs=Number(query("select greatest(0,ceil(extract(epoch from(retornos[1]-clock_timestamp()))*1000))"+ledger));
    assert.ok(waitMs>0);
    await new Promise(resolve=>setTimeout(resolve,waitMs+100));
    assert.equal(project().recuperadas,1);
    console.log(JSON.stringify({caso:"reconexões psql independentes",arma:weapon.id,intervalo,esperaMs:waitMs,
      vencimento:JSON.parse(afterLedger).retornos[0],antes:0,depois:1,restauracaoObsoleta:"PT409"}));
  };
  const secondsArg=process.argv.find(x=>x.startsWith("--segundos-teste="));
  const intervals=secondsArg?[Number(secondsArg.split("=")[1])]:[3,7];
  if(intervals.some(n=>!Number.isSafeInteger(n)||n<=0))throw Error("Intervalo de teste inválido");
  console.log("Mesa sintética",room,"intervalos em segundos",intervals.join(","));
  for(const seconds of intervals)scenario(...fixture,as(gm),refuse(grant(id,"silas_baioneta_maculada",null),"22023"),
    "select "+grant(id,"silas_baioneta_maculada",seconds)+";",admin,check("(select segundos_recuperacao from com13_integridade.armas_instancia where mesa="+R+" and arma="+q(weapon.id)+")="+seconds,"intervalo da concessão"));
}
let disputaCriatura;
if(process.argv.includes("--criaturas")){
  const {map,npc,tokenNpc,j}=require("./com19-confirmacao-pg17.cjs");
  const fs=require("node:fs"),path=require("node:path");
  const panel="public.painel_habilidades_criatura("+R+","+q(npc)+")";
  const rpc=(op,body)=>"public.operar_habilidade_criatura("+[R,q(op),q(npc),body]+")";
  const before="(select pedido from fotografia_criatura)";
  const id=randomUUID(), resistId=randomUUID();
  const fixture=(model)=>{
    const data=JSON.parse(fs.readFileSync(path.join(__dirname,"../dist/data/bestiario/"+model+".json"),"utf8")).data;
    const patch=j({sourceId:model,sourceType:"oficial",sourceCategory:"Criatura",name:data.nome,data});
    return [as(gm),"select public.salvar_cena_6b("+R+","+q(map)+",versao_cena_6b,"+q(randomUUID())+
      ",(select jsonb_agg(case when e->>'sourceId'='molde' then e||"+patch+" else e end order by i) from jsonb_array_elements(cena_ativa) with ordinality z(e,i))) from public.mesas where id="+R+";",
      "select public.gerenciar_combate("+R+",'iniciar',null,"+j([{token_id:tokenNpc,modo:"ficha",prioridade:1}])+");",
      "create temporary table fotografia_criatura as select "+panel+" - array['instancia','nome','saldo','habilidades','intervalos','resistencias','ultimoUso'] as pedido;"];
  };
  const body=(h,target,snapshot=before)=>"("+snapshot+"||"+j({acao:"usar_habilidade",habilidade:h,alvo:target})+")";
  disputaCriatura=async()=>{
    const photo=JSON.parse(query(["begin;",...fixture("verme_do_carvao"),"select pedido from fotografia_criatura;","commit;"].join("\n")).split(/\r?\n/).at(-1));
    const payload=j({...photo,acao:"usar_habilidade",habilidade:"quebrar_objeto",alvo:{tipo:"objeto",descricao:"Porta da fixture"}});
    const before=photo.versaoAcao;
    const outcomes=await Promise.all([worker(rpc(randomUUID(),payload)),worker(rpc(randomUUID(),payload))]);
    assert.equal(outcomes.filter(x=>x.code===0).length,1);
    const loser=outcomes.find(x=>x.code!==0);assert.match(loser.err,/55P03|PT409|55000/);
    const after=JSON.parse(query("begin;"+as(gm)+"select "+panel+";rollback;"));
    assert.equal(after.saldo,1);
    console.log(JSON.stringify({instancia:npc,saldoAntes:3,saldoDepois:after.saldo,versaoAntes:before,versaoDepois:after.versaoAcao,recusado:loser.err.match(/55P03|PT409|55000/)[0]}));
  };
  const object=body("quebrar_objeto",{tipo:"objeto",descricao:"Corrente presa ao vagão"});
  const use=rpc(id,object),worm=fixture("verme_do_carvao");
  scenario(...worm,check(panel+"->>'saldo'='3'","três ações antes do uso"),
    refuse(rpc(id,body("quebrar_objeto",{tipo:"area",tokens:[pc]})),"22023"),
    "select "+use+";select "+use+";",check(panel+"->>'saldo'='1'","duas ações debitadas uma vez"),
    as(player),refuse(panel,"42501"),refuse(use,"42501"),as(gm),
    check("public.reconciliar_equipamento("+R+","+q(id)+")->>'situacao'='confirmado'","reconciliação do uso"),
    "update fotografia_criatura set pedido=pedido||jsonb_build_object('versaoAcao',"+panel+"->'versaoAcao','versaoCombate',"+panel+"->'versaoCombate');",
    refuse(rpc(randomUUID(),object),"55000"),admin,
    check("(select count(*) from com13_integridade.movimentos_equipamento where mesa="+R+" and pedido->>'acao'='usar_habilidade')=1","uso único entre irmãs"),
    check("(select bool_and(danos_bloqueados=0 and six_b_total=1) from public.mesa_token_status where mesa_id="+R+
      " and owner_type='creature' and owner_ref in (select (e->>'instanceId')::uuid from public.mesas m,jsonb_array_elements(m.cena_ativa)e where m.id="+R+" and e->>'sourceId'='verme_do_carvao'))","objeto conserva vitalidade das duas instâncias"));
  scenario(...worm,admin,
    "create function pg_temp.falha_uso() returns trigger language plpgsql as $$begin raise exception 'Ensaio' using errcode='P7023';end$$;",
    "create trigger falha_uso before insert on com13_integridade.movimentos_equipamento for each row when(new.pedido->>'acao'='usar_habilidade') execute function pg_temp.falha_uso();",
    as(gm),refuse(use,"P7023"),check(panel+"->>'saldo'='3'","rollback do orçamento e recibo"));
  const coal=rpc(id,body("consumir_carvao",{tipo:"carvao",descricao:"Reserva de Carvão Eterno"}));
  scenario(...worm,"select "+coal+";select "+coal+";",check("jsonb_array_length("+panel+"->'intervalos')=2","dois intervalos independentes"),
    check("not exists(select from jsonb_array_elements("+panel+"->'intervalos') i where (i->>'quantidade')::int not between 1 and 4 or i->>'unidade' not in ('turnos','horas'))","unidades e rolagens preservadas"),
    check("(select x->>'disponivel' from jsonb_array_elements("+panel+"->'habilidades') x where x->>'habilidade'='consumir_carvao')='false'","reutilização bloqueada"));
  const tokens="(select jsonb_agg(id::text order by id) from public.mesa_tokens where mesa_id="+R+" and id<>"+q(tokenNpc)+")";
  const wave=rpc(id,"("+before+"||jsonb_build_object('acao','usar_habilidade','habilidade','onda_de_dejetos','alvo',jsonb_build_object('tipo','area','tokens',"+tokens+")))");
  const resistance=j({acao:"registrar_resistencia",uso:id,token:pc,resultado:"resistiu"});
  const settle=op=>rpc(op,"("+resistance+"||jsonb_build_object('versaoCena',"+before+"->'versaoCena'))");
  scenario(...fixture("gosma_eterna"),"select "+wave+";select "+wave+";",check(panel+"->>'saldo'='0'","custo único da onda"),
    "select "+settle(resistId)+";select "+settle(resistId)+";",refuse(settle(randomUUID()),"PT409"),
    check("jsonb_array_length("+panel+"->'resistencias')=jsonb_array_length("+tokens+")-1","demais alvos ainda pendentes"));
  scenario(as(extern),refuse(panel,"42501"),admin,
    check("not has_function_privilege('anon','public.operar_habilidade_criatura(uuid,uuid,uuid,jsonb)','execute')","ACL da operação"),
    check("not exists(select from pg_publication_tables where schemaname='com13_integridade')","registros privados fora da publicação"));
}

// Exercitar com --origem-ampliada na mesma instalação do BL-COM-05.
if (process.argv.includes("--origem-ampliada")) {
  const knife={id:weapon,name:"FOICE",group:"armas",listId:"armas_corpo_a_corpo",attrs:{dano:"d8"},qty:1,equipped:false};
  const offer=randomUUID(), acquisition=randomUUID();
  const buy=(list,name,op,mode="compra",qty=1)=>"public.adquirir_arma_catalogo("+[R,q(source),q(op),q(list),q(name),qty,"'solto'",q(mode),10000,false]+")";
  const forged=item=>"do $$begin update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',"+
    q(JSON.stringify([item]))+"::jsonb) where id="+q(source)+";raise exception 'Fotografia inválida aceita';exception when sqlstate 'PT409' then null;end$$;";
  const setup=[
    "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+
    [q(source),"null",q(player),"'Origem'",4,"'Atirador'",q(JSON.stringify({dinheiro:"0",firstPurchaseDiscountUsed:true,inventoryItems:[knife]}))+"::jsonb"]+"),("+
    [q(dest),R,q(other),"'Destino'",4,"'Atirador'","'{}'::jsonb"]+");",
    as(gm),admin,"update public.fichas set mesa_id="+R+" where id="+q(source)+";",as(gm),
    "select "+rpcItem("reconhecer",randomUUID(),0,{estado:knife,motivo:"Equipamento original"})+";",
    as(player),"select "+rpcItem("oferecer",offer,1,{destino:dest})+";"];
  const accept=rpcItem("aceitar",randomUUID(),1,{solicitacao:offer});
  const transferred=[...setup,as(other),"select "+accept+";",as(gm),"select "+oficio(source,"premio",0,{valor:10000,motivo:"Fundo da fixture"})+";",as(player)];
  const purchased=buy("armas_corpo_a_corpo","FOICE",acquisition,"compra");
  const otherRoom=randomUUID();
  scenario(...transferred,admin,"insert into public.mesas(id,nome,codigo_convite,mestre_id) values("+
    [q(otherRoom),"'Isolamento'",q(otherRoom.slice(0,6)),q(extern)]+");",as(player),
    refuse(purchased.replace(R,q(otherRoom)),"42501"));
  scenario(...transferred,forged(knife),forged({...knife,id:randomUUID()}),
    forged({...knife,id:randomUUID(),listId:"bolsas",group:"equipamentos"}),
    "select "+purchased+";select "+purchased+";",admin,
    check("(select (dados->>'dinheiro')::numeric=9993 and jsonb_array_length(dados->'inventoryItems')=1 and dados#>>'{inventoryItems,0,id}'<>"+q(weapon)+" from public.fichas where id="+q(source)+")","segunda aquisição única e cobrada"),
    check("(select dados#>>'{inventoryItems,0,id}'="+q(weapon)+" from public.fichas where id="+q(dest)+")","destinatário conserva a original"));
  scenario(...setup,admin,"do $$begin update public.fichas set usuario_id="+q(other)+" where id="+q(source)+";exception when insufficient_privilege then null;end$$;",
    as(other),"do $$begin if exists(select from public.fichas where id="+q(source)+" and usuario_id="+q(other)+") then begin perform "+accept+";raise exception 'Aceite após mudança de titular';exception when sqlstate 'PT409' then null;end;end if;end$$;",
    admin,check("(select ficha="+q(source)+" from com13_integridade.equipamentos where mesa="+R+" and arma="+q(weapon)+")","oferta não transfere após tentativa de mudança de titular"));
  const catalog=require("../dist/data/equip/catalog-index.json");
  for(const list of catalog.files){
    const raw=require("../dist/data/equip/"+list.path);
    const first=(Array.isArray(raw)?raw:raw.itens)[0], model=first.variantes?.[0]||first;
    const cmd=buy(list.id,model.nome||model.kit,randomUUID());
    const itemOffer=randomUUID();
    const transfer=(action,op,details)=>"public.operar_equipamento("+[R,q(op),q(action),q(source),"(select id from item_catalogo)",1,q(JSON.stringify(details))+"::jsonb"]+")";
    scenario(...transferred,"create temp table item_catalogo as select "+cmd+"->>'arma' as id;grant select on item_catalogo to authenticated;",
      "select "+transfer("oferecer",itemOffer,{destino:dest})+";",as(other),
      "select "+transfer("aceitar",randomUUID(),{solicitacao:itemOffer})+";",admin,
      check("(select ficha="+q(dest)+" from com13_integridade.equipamentos where mesa="+R+" and arma=(select id from item_catalogo))","transferência de "+list.id));
    scenario(...transferred,forged({id:randomUUID(),name:"Cópia",group:list.group,listId:list.id,qty:1,attrs:{}}),
      as(extern),refuse(cmd,"42501"),as(player),"select "+cmd+";select "+cmd+";",admin,
      check("(select count(*)=1 from com13_integridade.equipamentos where mesa="+R+" and ficha="+q(source)+")","uma aquisição confirmada em "+list.id));
  }
  const common=require("../dist/data/equip/equipamentos/equipamentos_comuns.json")[0];
  const stack=buy("equipamentos_comuns",common.nome,randomUUID(),"compra",4);
  const stackId="(select dados#>>'{inventoryItems,0,id}' from public.fichas where id="+q(source)+")";
  const pile=(id,act,op,v,details)=>"public.operar_equipamento("+[R,q(op),q(act),q(source),id,v,details]+")";
  const split=pile(stackId,"mover_pilha",randomUUID(),1,q('{"quantidade":2,"destino":"mochila"}')+"::jsonb");
  scenario(...transferred,"select "+stack+";select "+split+";select "+split+";",admin,
    check("(select jsonb_array_length(dados->'inventoryItems')=2 and dados#>>'{inventoryItems,0,qty}'='2' and dados#>>'{inventoryItems,1,qty}'='2' from public.fichas where id="+q(source)+")","divisão conserva quatro unidades"));
  const secondId="(select dados#>>'{inventoryItems,1,id}' from public.fichas where id="+q(source)+")";
  const merge=pile(secondId,"mover_pilha",randomUUID(),1,"jsonb_build_object('quantidade',2,'destino','solto','fundir',"+stackId+",'versaoDestino',2)");
  const use=pile(stackId,"consumir_pilha",randomUUID(),3,q('{"quantidade":1}')+"::jsonb");
  scenario(...transferred,"select "+stack+";select "+split+";select "+merge+";select "+use+";select "+use+";",admin,
    check("(select jsonb_array_length(dados->'inventoryItems')=1 and dados#>>'{inventoryItems,0,qty}'='3' from public.fichas where id="+q(source)+")","fusão e consumo debitados uma vez"));
  scenario(...transferred,"select "+purchased+";",as(player),
    "do $$begin update public.fichas set dados=jsonb_set(dados-'revisaoDinheiro','{dinheiro}',to_jsonb('20'::text)) where id="+q(source)+
    ";raise exception 'Saldo antigo aceito';exception when sqlstate 'PT409' then null;end$$;");
  scenario(...transferred,admin,"create function pg_temp.recusar_compra() returns trigger language plpgsql as $$begin raise exception 'falha' using errcode='P7021';end$$;",
    "create trigger falhar_compra before insert on com13_integridade.movimentos_equipamento for each row execute function pg_temp.recusar_compra();",
    as(player),refuse(purchased,"P7021"),admin,check("(select (dados->>'dinheiro')::numeric=10000 and jsonb_array_length(dados->'inventoryItems')=0 from public.fichas where id="+q(source)+")","rollback do custo e do item"));

}
// DEC-06/07, dentro dos mesmos savepoints do BL-COM-05. NÃO EXECUTADOS.
if(process.argv.includes("--oficios")){
  const grant=oficio(sheet,"premio",0,{valor:20,motivo:"Missão concluída"});
  const purchase=(id,mode="compra",saldo=20,desconto=true)=>"public.adquirir_arma_catalogo("+[R,q(sheet),q(id),"'armas_corpo_a_corpo'","'FOICE'",1,"'solto'",q(mode),saldo,desconto,1]+")";
  const authorized=[as(gm),"select "+grant+";select "+grant+";",as(player)],buy=purchase(randomUUID());
  const money="(select (dados->>'dinheiro')::numeric from public.fichas where id="+q(sheet)+")";
  const restore=revision=>"do $$begin update public.fichas set dados=dados||jsonb_build_object('dinheiro','20','revisaoDinheiro',"+revision+") where id="+q(sheet)+";raise exception 'Crédito sem recibo';exception when sqlstate 'PT409' then null;end$$;";
  scenario(as(player),refuse(grant,"42501"),...authorized,refuse(purchase(randomUUID(),"loot"),"42501"),
    refuse(purchase(randomUUID(),"compra",25),"PT409"),refuse(purchase(randomUUID(),"compra",20,false),"PT409"),
    "select "+buy+";select "+buy+";",restore(2),restore(1),
    "update public.fichas set dados=dados||jsonb_build_object('nota','edição independente') where id="+q(sheet)+";",check(money+"=16.5","preço e desconto confirmados"));
  scenario(...authorized,admin,"update public.mesas set mestre_id="+q(other)+" where id="+R+";",as(gm),refuse(grant,"42501"));
  const lootId=randomUUID(), loot=oficio(sheet,"pedir_saque",1,{lista:"armas_corpo_a_corpo",modelo:"FOICE",quantidade:2},lootId);
  const release=id=>oficio(sheet,"autorizar_saque",1,{processo:lootId,motivo:"Recompensa"},id);
  const approve=release(randomUUID());
  scenario(...authorized,"select "+loot+";",refuse(approve,"42501"),as(gm),"select "+approve+";select "+approve+";",refuse(release(randomUUID()),"PT409"),admin,
    check("(select count(*)=1 from public.itens_entregues_pendentes where ficha_id="+q(sheet)+" and quantidade=2)","um envelope autorizado"));
  const die="create or replace function com13_integridade.dado_ataque(lados integer) returns integer language sql volatile strict set search_path='' as $$select 2$$;";
  for(const kind of ["trabalhar","renda_alternativa","fabricar","falhar","excepcional"]){
    const job=randomUUID(), rule=randomUUID(), profession=["renda_alternativa","trabalhar"].includes(kind), custom=kind==="excepcional";
    const params=kind==="renda_alternativa"?{pericia:"sobrevivencia",atividade:"renda"}:profession?{pericia:"profissao"}:{pericia:"engenharia",lista:custom?"itens_criados":"armas_corpo_a_corpo",modelo:custom?"Molde de ensaio":"FOICE",
      ferramentas:"Oficina reconhecida",dificuldade:kind==="falhar"?20:1,...(custom?{objeto:{nome:"Molde de ensaio",_grupo:"equipamentos",preco:7}}:{})};
    const profile=oficio(sheet,"parametrizar",1,{...params,motivo:"Cenário de tempo livre"},rule);
    const start=oficio(sheet,profession?"trabalhar":"fabricar",1,{regra:rule},job),v=profession?1:2;
    const advance=oficio(sheet,"avancar_tempo",v,{dia:0,dias:profession?7:1,motivo:"Período cumprido"});
    const finish=oficio(sheet,"concluir",v,{processo:job});
    scenario(...authorized,admin,die,as(gm),"select "+profile+";",as(player),"select "+start+";select "+start+";",
      refuse(finish,"PT409"),refuse(oficio(sheet,"concluir",v,{processo:job,resultado:99}),"22023"),as(gm),"select "+advance+";",
      as(player),"select "+finish+";select "+finish+";",admin,
      check(money+"="+(kind==="renda_alternativa"?23:profession?26:16.5),"saldo após "+kind),
      check("(select count(*) from com13_integridade.equipamentos where ficha="+q(sheet)+")="+(profession||kind==="falhar"?0:1),"emissão conforme teste"));
  }
  scenario(...authorized,refuse(purchase(randomUUID()).replace("'FOICE'","'ARMA IMPROVISADA'"),"22023"));
  const revoked=randomUUID(),ruleArgs={pericia:"profissao",motivo:"Parâmetros de teste"};
  scenario(...authorized,as(gm),"select "+oficio(sheet,"parametrizar",1,ruleArgs,revoked)+";",
    "select "+oficio(sheet,"revogar_regra",1,{regra:revoked,motivo:"Condições encerradas"})+";",as(player),
    refuse(oficio(sheet,"trabalhar",1,{regra:revoked}),"PT409"));
  const unpaid=randomUUID(), week=randomUUID(), credited=randomUUID(), done=oficio(sheet,"concluir",1,{processo:week},credited);
  scenario(...authorized,admin,die,as(gm),"select "+oficio(sheet,"parametrizar",1,{pericia:"profissao",bonus:-12,motivo:"Condição narrativa da fixture"},unpaid)+";",
    as(player),"select "+oficio(sheet,"trabalhar",1,{regra:unpaid},week)+";",as(gm),"select "+oficio(sheet,"avancar_tempo",1,{dia:0,dias:7,motivo:"Semana completa"})+";",
    as(player),"select "+done+";select "+done+";",check("public.reconciliar_equipamento("+R+","+q(credited)+")#>>'{recibo,situacao}'='renda'","recuperar crédito zero"),
    refuse(oficio(sheet,"concluir",2,{processo:week}),"PT409"),admin,check(money+"=20","sem rendimento negativo nem segundo crédito"));
  const plan=randomUUID(), workshop=randomUUID(), last=randomUUID();
  const setupCraft=[...authorized,admin,die,as(gm),"select "+oficio(sheet,"parametrizar",1,{pericia:"engenharia",lista:"armas_corpo_a_corpo",modelo:"FOICE",ferramentas:"Oficina",dificuldade:20,motivo:"Falha comum"},workshop)+";",
    as(player),"select "+oficio(sheet,"fabricar",1,{regra:workshop},plan)+";",as(gm),"select "+oficio(sheet,"avancar_tempo",2,{dia:0,dias:1,motivo:"Dia de fabricação"})+";",
    as(player),"select "+oficio(sheet,"concluir",2,{processo:plan})+";"];
  const complete=oficio(sheet,"complementar",2,{processo:plan},last);
  scenario(...setupCraft,admin,
    "create function pg_temp.falha_emissao() returns trigger language plpgsql as $$begin raise exception 'Falha de ensaio' using errcode='P0003';end$$;",
    "create trigger falha_emissao after update of dados on public.fichas for each row execute function pg_temp.falha_emissao();",
    as(player),refuse(complete,"P0003"),admin,check(money+"=16.5","rollback do complemento"),
    check("not exists(select from com13_integridade.movimentos_equipamento where mesa="+R+" and op="+q(last)+")","rollback do recibo"),
    check("not exists(select from com13_integridade.equipamentos where ficha="+q(sheet)+")","rollback da emissão"),
    "drop trigger falha_emissao on public.fichas;",as(player),"select "+complete+";select "+complete+";",admin,check(money+"=13","complemento cobrado uma vez"),
    "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+[q(dest),R,q(other),"'Destino'",4,"'Atirador'","'{}'::jsonb"]+");",
    "create temporary table produto_emitido as select arma from com13_integridade.equipamentos where ficha="+q(sheet)+";grant select on produto_emitido to authenticated;",
    as(player),"select public.operar_equipamento("+[R,q(ids[3]),"'oferecer'",q(sheet),"(select arma from produto_emitido)",1,q(JSON.stringify({destino:dest}))+"::jsonb"]+");",
    as(other),"select public.operar_equipamento("+[R,q(randomUUID()),"'aceitar'",q(sheet),"(select arma from produto_emitido)",1,q(JSON.stringify({solicitacao:ids[3]}))+"::jsonb"]+");",
    admin,check("exists(select from com13_integridade.equipamentos where ficha="+q(dest)+" and arma=(select arma from produto_emitido))","transferência do produto emitido"));
  const ended=randomUUID();
  scenario(as(gm),"select public.reconciliar_equipamento("+R+","+q(ended)+");",refuse(oficio(sheet,"ajuste",0,{valor:2,motivo:"tardio"},ended),"PT409"));
}
const closeItem = id => "public.reconciliar_equipamento("+[R,q(id)]+")";
const closedItem = randomUUID();
scenario(as(player),check(closeItem(closedItem)+"->>'situacao'='encerrado'","encerra sob lock"),
  check(closeItem(closedItem)+"->>'situacao'='encerrado'","segunda perda conserva UUID"),
  refuse("public.adquirir_arma_catalogo("+[R,q(sheet),q(closedItem),"'revolveres'","'Colt Padrão'",1,"'solto'","'loot'",0,false]+")","PT409"),
  as(extern),refuse(closeItem(closedItem),"42501"),admin,
  check("(select count(*) from com13_integridade.movimentos_equipamento where mesa="+R+" and op="+q(closedItem)+")=1","nenhum novo efeito"));
const entity="(select instance_id from public.mesa_6b_instancia where mesa_id="+R+" limit 1)";
const oldOp=randomUUID();
const fatigue="public.ajustar_fadiga_6b_instancia("+[R,entity,1,1,q(oldOp)]+")";
scenario(as(gm),"select "+fatigue+";",admin,
  "update xerife_6b.instancia_operacoes set created_at=now()-interval '2 days' where mesa_id="+R+" and op_id="+q(oldOp)+";",
  "do $$begin for n in 1..65 loop perform xerife_6b.registrar_operacao_instancia("+R+","+entity+",'historico-'||n,'SET_FATIGUE',1,2,'{}');end loop;end$$;",
  check("(select count(*) from xerife_6b.instancia_operacoes where mesa_id="+R+" and op_id="+q(oldOp)+")=1","UUID anterior à janela preservado"),
  "update xerife_6b.instancia_operacoes set response_snapshot=null,pedido=null where mesa_id="+R+" and op_id="+q(oldOp)+";",
  as(gm),refuse(fatigue,"PT410"),refuse(fatigue.replace(",1,1,",",1,2,"),"PT409"),admin,
  check("(select versao from public.mesa_6b_instancia where mesa_id="+R+" and instance_id="+entity+")=2","resultado indisponível não reaplica a operação"));
const modo=(destino,versao,id=randomUUID())=>"public.alterar_automacao("+[R,q(id),q(destino),versao]+")";
const drenar=modo("drenando",0), suspender=modo("suspensa",1);
scenario(as(player),refuse(drenar,"42501"),as(gm),"select "+drenar+";select "+drenar+";",refuse(suspender,"PT409"),
  check("public.estado_automacao("+R+")->>'estado'='drenando'","ferimentos mantêm a drenagem"),
  "select "+modo("ativa",1)+";",check("public.estado_automacao("+R+")->>'versao'='2'","retomada sem apagar o histórico"));
scenario("delete from com13_integridade.ataques_confirmados where mesa="+R+";",as(gm),"select "+drenar+";select "+suspender+";",
  "select "+modo("ativa",2)+";",check("public.estado_automacao("+R+")->>'versao'='3'","suspensão e reativação"));

// Combate encerrado, projeção transitória vazia. A prova mínima pertence ao produtor.
for (const [produtor, funcao, operacao, args] of [
  ["mira","gerenciar_mira_combate","clear","null,null,null,false,false,null,null,null,null,null,null,null"],
  ["reacao","gerenciar_reacao_combate","deny_early_reaction","'reacao',null,null,null,null,null,false,null,null,false,null,null,null,null,null,null"]
]) {
  const op=randomUUID(), token=pc;
  const cmd="public."+funcao+"("+[R,R,q(token),q(operacao),q(op)]+")";
  const receipt="insert into com13_integridade.recibos_orcamento(mesa,combate,token,op,ator,impressao,resumo,versao,produtor,mestre) values("+
    [R,R,q(token),q(op),q(gm),"sha256(convert_to(jsonb_build_array("+q(operacao)+","+args+")::text,'UTF8'))","'{}'",1,q(produtor),true]+");";
  scenario(receipt,as(gm),check(cmd+"#>>'{result,idempotentReplay}'='true'","replay sem histórico do turno"),
    admin,"update com13_integridade.recibos_orcamento set resumo=null where op="+q(op)+";",as(gm),refuse(cmd,"PT410"),
    as(extern),refuse(cmd,"42501"),admin,
    check("(select count(*) from com13_integridade.recibos_orcamento where mesa="+R+" and op="+q(op)+")=1","prova durável única"));
}
for (const pool of ["secreto","aberto"]) {
  const indices = pool==="secreto" ? [0] : [0,1,2,3,4,5];
  const commands = [roll(pool),consume(pool,indices),renew(pool)];
  scenario(as(gm),...commands.map((cmd,i)=>"create temp table original"+i+" as select "+cmd+" as resposta;"),
    ...commands.map((cmd,i)=>check(cmd+"=(select resposta from original"+i+")","Replay exato da versão "+(i+1))),
    refuse(roll(pool,ids[0],3),"PT409"),refuse(consume(pool,indices,ids[0]),"PT409"),
    refuse(roll(pool==="aberto"?"secreto":"aberto"),"PT409"),
    refuse(consume(pool,[1],ids[1]),"PT409"),
    check(reconcile(pool,ids[0])+"->'resultado'=(select resposta->'resultado' from original0)","Recibo original"),
    check("jsonb_array_length("+history(pool)+")=3","Consulta sem UUID"),
    check(reconcile(pool,ids[3])+"->>'confirmado'='false'","Pedido tardio encerrado"),
    refuse(roll(pool,ids[3],3),"PT409"),admin,
    check(count+"=4","Três resultados e um encerramento"),
    check("(select versao from xerife_6b.conjuntos where mesa_id="+R+" and tipo="+q(pool)+")=3","Versão após replay"),
    check(pool==="secreto" ? "not exists(select from public.mesa_6b_aberto where mesa_id="+R+")" :
      "(select versao from public.mesa_6b_aberto where mesa_id="+R+")=3","Projeção correspondente"),
    as(player),refuse(history(pool),"42501"),refuse(reconcile(pool,ids[0]),"42501"),refuse(roll(pool),"42501"),
    as(extern),refuse(history(pool),"42501"),admin,"update public.mesas set mestre_id="+q(other)+" where id="+R+";",
    as(gm),refuse(roll(pool),"42501"),as(other),refuse(roll(pool),"PT409"),check(history(pool)+"='[]'::jsonb","Histórico do próprio autor"));
}
scenario(as(gm),refuse("public.rolar_6b_xerife("+R+",'aberto',0)","55000"),
  as(player),refuse("public.ler_6b_xerife("+R+",'secreto')","42501"));
scenario("create function pg_temp.falhar_recibo() returns trigger language plpgsql as $$begin raise exception 'falha injetada' using errcode='P7021';end$$;",
  "create trigger falhar_recibo before insert on xerife_6b.conjunto_operacoes for each row execute function pg_temp.falhar_recibo();",
  as(gm),refuse(roll("aberto"),"P7021"),admin,check(count+"=0 and not exists(select from public.mesa_6b_aberto where mesa_id="+R+
    ") and not exists(select from xerife_6b.conjuntos where mesa_id="+R+")","Rollback de versão, recibo e projeção"));
sql.push(check("not exists(select from pg_publication_tables where schemaname='xerife_6b')","Publicação privada"),
  check("not exists(select from pg_class where oid in ('xerife_6b.conjunto_operacoes'::regclass,'xerife_6b.conjuntos'::regclass) and not relrowsecurity)","RLS"),
  check("not exists(select from pg_roles r cross join (values ('xerife_6b.conjuntos'),('xerife_6b.conjunto_operacoes')) t(nome) "+
    "where r.rolname in ('anon','authenticated','service_role') and has_table_privilege(r.oid,t.nome,'select,insert,update,delete,truncate'))","ACL efetiva das tabelas"),
  check("not exists(select from pg_roles r cross join (values ('xerife_6b.rolar(uuid,text,bigint)'),('xerife_6b.consumir(uuid,text,bigint,integer[])'),"+
    "('xerife_6b.renovar(uuid,text,bigint)'),('xerife_6b.operar_conjunto(uuid,text,bigint,uuid,text,integer[],boolean)')) f(nome) "+
    "where r.rolname in ('anon','authenticated','service_role') and has_function_privilege(r.oid,f.nome,'execute'))","ACL efetiva dos produtores"),"rollback;");

function worker(cmd,user=gm) {
  return new Promise((resolve,reject)=>{
    const child=spawn("docker",args,{windowsHide:true});
    let err=""; child.stdout.resume(); child.stderr.on("data",b=>err+=b);
    child.on("error",reject); child.on("close",code=>resolve({code,err}));
    child.stdin.end("begin;"+as(user)+"select "+cmd+";commit;");
  });
}
async function race() {
  query("begin;"+setup+"commit;");
  try {
    if(process.argv.includes("--origem-ampliada")){
      query("insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+
        [q(dest),R,q(other),"'Destino concorrente'",4,"'Atirador'","'{}'::jsonb"]+");");
      query("begin;"+as(gm)+"select "+oficio(sheet,"premio",0,{valor:100,motivo:"Compra concorrente"})+";commit;");
      const purchase="public.adquirir_arma_catalogo("+[R,q(sheet),q(randomUUID()),"'armas_corpo_a_corpo'","'FOICE'",1,"'solto'","'compra'",100,true]+")";
      const id=query("begin;"+as(player)+"select "+purchase+"->>'arma';commit;");
      const offer=randomUUID(), payload=(action,op,details)=>"public.operar_equipamento("+[R,q(op),q(action),q(sheet),q(id),1,q(JSON.stringify(details))+"::jsonb"]+")";
      query("begin;"+as(player)+"select "+payload("oferecer",offer,{destino:dest})+";commit;");
      const accepts=await Promise.all([1,2].map(()=>worker(payload("aceitar",randomUUID(),{solicitacao:offer}),other)));
      assert.equal(accepts.filter(result=>result.code===0).length,1);
      assert.equal(query("select count(*) from public.fichas f cross join lateral jsonb_array_elements(f.dados->'inventoryItems') i where f.mesa_id="+R+" and i->>'id'="+q(id)+";"),"1");
      assert.equal(query("select ficha from com13_integridade.equipamentos where mesa="+R+" and arma="+q(id)+";"),dest);
    }
    if(process.argv.includes("--oficios")){
      // Ficha distinta mantém os cenários de procedência e as versões independentes.
      const wallet=randomUUID(),rule=randomUUID(),job=randomUUID();
      query("insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) select "+q(wallet)+",mesa_id,usuario_id,'Ofício concorrente',nivel,classe,dados-array['inventoryItems','dinheiro','revisaoDinheiro','firstPurchaseDiscountUsed'] from public.fichas where id="+q(sheet)+";");
      const send=(user,cmd)=>query("begin;"+as(user)+"select "+cmd+";commit;");
      const balance=()=>Number(query("select dados->>'dinheiro' from public.fichas where id="+q(wallet)+";"));
      const version=()=>Number(query("select dados->>'revisaoDinheiro' from public.fichas where id="+q(wallet)+";"));
      const buy=(v,price,discount)=>"public.adquirir_arma_catalogo("+[R,q(wallet),q(randomUUID()),"'armas_corpo_a_corpo'","'FOICE'",1,"'solto'","'compra'",price,discount,v]+")";
      send(gm,oficio(wallet,"premio",0,{valor:50,motivo:"Saldo do cenário"}));
      const first=await Promise.all([worker(buy(1,50,true),player),worker(buy(1,50,true),player)]);
      assert.equal(first.filter(x=>x.code===0).length,1);assert.equal(balance(),46.5);
      const competing=await Promise.all([worker(buy(2,46.5,false),player),worker(oficio(wallet,"ajuste",2,{valor:1,motivo:"Ajuste simultâneo"}),gm)]);
      assert.equal(competing.filter(x=>x.code===0).length,1);assert.equal(version(),3);
      send(gm,oficio(wallet,"parametrizar",3,{pericia:"engenharia",lista:"armas_corpo_a_corpo",modelo:"FOICE",dificuldade:0,
        ferramentas:"Oficina",motivo:"Concorrência"},rule));
      const start=v=>oficio(wallet,"fabricar",v,{regra:rule},job);
      const rival=await Promise.all([worker(buy(3,balance(),false),player),worker(start(3),player)]);
      assert.equal(rival.filter(x=>x.code===0).length,1);
      if(rival[1].code!==0)send(player,start(version()));
      const v=version();send(gm,oficio(wallet,"avancar_tempo",v,{dia:0,dias:1,motivo:"Dia de fabricação"}));
      const ends=await Promise.all([1,2].map(()=>worker(oficio(wallet,"concluir",v,{processo:job}),player)));
      assert.equal(ends.filter(x=>x.code===0).length,1);
      assert.equal(query("select count(*) from com13_integridade.movimentos_equipamento where mesa="+R+" and pedido->>'acao'='concluir' and pedido#>>'{args,processo}'="+q(job)+";"),"1");
    }
    const pair=await Promise.all([worker(roll("secreto")),worker(roll("secreto"))]);
    assert.ok(pair.some(x=>x.code===0));
    for (const x of pair.filter(x=>x.code!==0)) assert.match(x.err,/55P03|PT409/);
    query("begin;"+as(gm)+"select "+roll("secreto")+";commit;");
    assert.equal(query("select "+count+";"),"1");
    assert.equal(query("select versao from xerife_6b.conjuntos where mesa_id="+R+" and tipo='secreto';"),"1");
    if(disputaCriatura)await disputaCriatura();
    if(disputarReliquias)await disputarReliquias();
  } finally {
    if(disputaCriatura)query("begin;"+as(gm)+"select public.gerenciar_combate("+R+",'encerrar',(combate_ativo->>'versao')::bigint,p_combate_id=>(combate_ativo->>'id')::uuid) from public.mesas where id="+R+" and combate_ativo->>'ativo'='true';commit;");
    query("begin;delete from public.mesas where id="+R+";delete from auth.users where id in ("+[gm,player,other,extern].map(q)+");commit;");
  }
}
if (process.argv.includes("--concorrencia")) race().catch(err=>{console.error(err);process.exitCode=1;});
else query(sql.join("\n"));
