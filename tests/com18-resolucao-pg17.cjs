// Usa exclusivamente o PostgreSQL 17 descartável identificado pelo executor do BL-COM-03.
// Executar após as duas propostas do BL-COM-03. Toda a fixture e o DDL de teste sofrem rollback.
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");
const {query} = require("./bl-com03-postgres.cjs");
const quote = s => "'" + String(s).replaceAll("'", "''") + "'";
const json = s => quote(JSON.stringify(s))+"::jsonb";
const [room,map,sheet,actor,target,instance,gm,player,other,outsider,op,generation] =
  Array.from({length:12},()=>randomUUID());
const qRoom=quote(room), qOp=quote(op);
const runAs = user => "set local role authenticated; set local request.jwt.claim.sub="+quote(user)+";";
const admin = "reset role;";
const check = (predicate,why) => "do $$begin if ("+predicate+") is distinct from true then raise exception "+
  quote("COM-18 · "+why)+"; end if; end$$;";
const refuse = (expr,code) => "do $$begin perform "+expr+"; raise exception 'Pedido aceito indevidamente'; "+
  "exception when sqlstate '"+code+"' then null; end$$;";
const read=(id=qOp)=>"public.ler_resolucao_ataque("+qRoom+","+id+")";
const call=req=>"public.resolver_ataque("+qRoom+","+qOp+","+req+")";
const c="(select combate_ativo from public.mesas where id="+qRoom+")";
const script=["begin;"];
if (query("select to_regprocedure('public.resolver_ataque(uuid,uuid,jsonb)') is null")==="t") {
  const proposal=fs.readFileSync(path.join(__dirname,"../database/com18-resolucao-ataque/02-proposta-resolucao-ataque.sql"),"utf8");
  script.push(proposal.replace(/^begin;\s*$/im,"").replace(/commit;\s*$/i,""));
}
script.push(check("not has_table_privilege('authenticated','com13_integridade.ataques_confirmados','select')","resultado privado"),
  check("not has_function_privilege('anon','public.resolver_ataque(uuid,uuid,jsonb)','execute')","ACL anônima"),
  check("not exists(select from pg_publication_tables where schemaname='com13_integridade' and tablename='ataques_confirmados')","Realtime"));
for (const [margin,first,explode,expected] of [[-1,2,false,"falha"],[0,4,false,"acerto"],[2,3,false,"acerto"],
  [9,6,true,"acerto"],[10,6,true,"acerto_critico"],[10,3,false,"acerto"],[-9,1,false,"falha"],
  [-10,1,false,"falha_critica"],[-10,2,false,"falha"]]) {
  script.push(check("com13_integridade.classificar_ataque("+[margin,first,explode]+")="+quote(expected),"classificação "+margin));
}
for (const u of [gm,player,other,outsider]) {
  const email=u+"@example.invalid";
  script.push("insert into auth.users(id,email) values("+[u,email].map(quote)+");",
    "insert into public.usuarios(id,username,email) values("+[u,u.slice(0,8),email].map(quote)+") on conflict(id) do nothing;");
}
const knife={id:"faca",name:"Faca",group:"armas",equipped:true,listId:"armas_corpo_a_corpo",attrs:{dano:"1d6",alcance:"corpo-a-corpo"}};
const gun={id:"pistola",name:"Pistola",group:"armas",equipped:true,listId:"pistolas",ammoMax:6,ammoCurrent:3,
  equippedCategory:"arma_curta",attrs:{dano:"1d6",alcance:"15 m",tambor:"6",subtipo:"arma_curta"}};
if(process.argv.includes("--disparo-portador"))gun.listId="revolveres";
if(process.argv.includes("--ataque-recarga"))Object.assign(gun,{name:"Volcanic Padrão",ammoMax:8,ammoCurrent:7,
  attrs:{dano:"d8",alcance:"5m",tambor:8,recarga:"2 ações"}});
const data={tipo_ficha:"jogador",originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],
  iniciativa:"65",defesa:"6",activeConditions:[],activeBuffs:[{tipo_efeito:"buff_geral",nome:"Bônus",flatValue:2}],
  hasPerformedInitialReload:true,"combate-corpo-a-corpo-d6":true,"combate-arma-curta-d6":true,inventoryItems:[knife,gun]};
data.originalChambers.forEach((v,i)=>data["chamber-"+i]=String(v));
script.push("insert into public.mesas(id,nome,codigo_convite,mestre_id,mapas,mapa_ativo_jogadores_id,cena_ativa) values("+
  [qRoom,"'COM18'",quote(room.slice(0,6)),quote(gm),json([{id:map,slot:1,nome:"COM18",grid_cols:24}]),quote(map),
    json([{instanceId:instance,data:{defesa:"18",iniciativa:"4"}}])]+");",
  "insert into public.membros_mesa(mesa_id,usuario_id,cargo) values("+[qRoom,quote(player),"'jogador'"]+"),("+[qRoom,quote(other),"'jogador'"]+");",
  "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+
    [quote(sheet),qRoom,quote(player),"'COM18'",4,"'Atirador'",json(data)]+");",
  "insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,grid_x,grid_y,iniciativa,visible_to_players) values("+
    [quote(actor),qRoom,quote(map),"'player'",quote(sheet),quote(player),"'Atacante'",2,2,65,true]+"),("+
    [quote(target),qRoom,quote(map),"'creature'",quote(instance),"null","'Alvo'",3,2,4,true]+");",
  admin);
const startCombat=[runAs(gm),"select public.gerenciar_combate("+qRoom+",'iniciar',null,"+
    json([{token_id:actor,modo:"ficha",prioridade:1},{token_id:target,modo:"ficha",prioridade:2}])+");",admin,
  "create temporary table pedido as select "+json({mapa:map,rodada:1,atacante:actor,alvo:target,ficha:sheet,instancia:instance,
    arma:"__unarmed__",modalidade:"corpo_a_corpo",indices:[0,1],versao6B:0,posicoes:[2,2,3,2],linhaDeVisao:false})+
    "|| jsonb_build_object('combate',"+c+"->'id','versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,0,action_state,version}') as p;",
  "grant select on pedido to authenticated;"];
const seedStatements=script.slice();
const req="(select p from pg_temp.pedido)";
const attack=call(req);
script.push("savepoint sem_adesao;",...startCombat,runAs(player),refuse(attack,"55000"),admin,"rollback to sem_adesao;release sem_adesao;","insert into com13_integridade.mesas_6b_ativo values("+qRoom+");",
  "insert into com13_integridade.mesas_com18 values("+qRoom+");",
  ...startCombat,runAs(other),refuse(attack,"42501"),runAs(outsider),refuse(read(),"42501"),runAs(player),
  refuse(call(req+"||'{\"total\":999}'::jsonb"),"22023"),refuse(call(req+"||'{\"versaoCombate\":-1}'::jsonb"),"PT409"),
  refuse(call(req+"||'{\"reacao\":true}'::jsonb"),"22023"),refuse(call(req+"||'{\"oportunidade\":true}'::jsonb"),"22023"),
  refuse(call(req+"||'{\"indices\":[0,0]}'::jsonb"),"22023"),admin);
// Cada cenário retoma o mesmo combate e os mesmos recursos.
const focusedRelics=process.argv.includes("--somente-reliquias");
if(focusedRelics&&!process.argv.includes("--com23"))throw Error("Use --com23 para o ensaio das relíquias");
const scenario=(parts,relic=false)=>{if(!focusedRelics||relic)script.push("savepoint caso;",...parts,"rollback to caso; release caso;");};
scenario(["update public.mesa_tokens set visible_to_players=false where id="+quote(target)+";",runAs(player),refuse(attack,"42501")]);
scenario(["update public.mesas set combate_ativo=jsonb_set(combate_ativo,'{ordem,0,action_state,reservedActions}','1') where id="+qRoom+";",
  runAs(player),refuse(attack,"55000")]);
const snapshot="create temporary table anterior as select "+c+" as combate,dados from public.fichas where id="+quote(sheet)+";";
scenario([snapshot,"create function pg_temp.recusar() returns trigger language plpgsql as $$begin raise exception 'simulado' using errcode='P7018'; end$$;",
  "create trigger ensaio_com18 before insert on com13_integridade.ataques_confirmados for each row execute function pg_temp.recusar();",
  runAs(player),refuse(attack,"P7018"),admin,
  check(c+"=(select combate from anterior) and (select dados from public.fichas where id="+quote(sheet)+")=(select dados from anterior)","reversão de custos"),
  check("not exists(select from com13_integridade.recibos_6b_ficha where op_id="+qOp+")","reversão do recibo")]);
// Substituição só dentro da transação do laboratório. Um máximo em dado não explosivo nunca consome a próxima face.
script.push("create temporary sequence faces;",
  "create or replace function com13_integridade.dado_ataque(lados integer) returns integer language plpgsql volatile strict set search_path='' as $$"+
  "declare n integer:=nextval('pg_temp.faces'); begin return case when n in (1,3,4) then lados when n=2 then 2 else 1 end; end$$;");
for (const [def,expected] of [[18,"acerto_critico"],[99,"falha"]]) {
  const aim=json({status:"active",generation,weaponId:"arma-do-alvo",actionsInvested:1,dieSides:4});
  scenario(["alter sequence pg_temp.faces restart with 1;",
    runAs(gm),"select public.salvar_cena_6b("+[qRoom,quote(map),0,quote(randomUUID()),json([{instanceId:instance,data:{defesa:String(def),iniciativa:"4"}}]),quote(instance),quote(target)]+");",admin,
    "update public.mesas set combate_ativo=jsonb_set(combate_ativo,'{ordem,1,action_state,aimState}',"+aim+") where id="+qRoom+";",
    runAs(player),"select "+attack+";",check(read()+"#>>'{resultado,classificacao}'="+quote(expected),"resultado original"),
    check(read()+"#>'{resultado,pericia,faces}'='[6,2]'::jsonb and "+read()+"#>'{resultado,esforco,faces}'='[4]'::jsonb","explosão restrita"),
    check(read()+"#>>'{resultado,total}'='28' and not (("+read()+"->'resultado') ?| array['defesa','margem','interrupcao'])","composição e privacidade"),
    check("("+attack+"->>'recuperado')::boolean","repetição"),
    refuse(call(req+"||'{\"indices\":[1]}'::jsonb"),"PT409"),runAs(other),check(read()+"->'resultado'='null'::jsonb","sigilo do resultado"),
    runAs(gm),check(read()+"#>>'{resultado,defesa}'="+quote(def),"projeção do Xerife"),admin,
    check("(select count(*) from com14.interrupcoes where mesa="+qRoom+" and operacao="+qOp+")=1","uma interrupção mesmo na falha"),
    check("(select count(*) from com13_integridade.recibos_6b_ficha where op_id="+qOp+")=1 and (select last_value from pg_temp.faces)=3","custos e rolagem únicos")]);
}
scenario(["alter sequence pg_temp.faces restart with 1;",
  "update public.fichas set dados=dados-'combate-corpo-a-corpo-d6' where id="+quote(sheet)+";",runAs(player),"select "+attack+";",
  check(read()+"#>'{resultado,pericia,faces}'='[4]'::jsonb and ("+read()+"#>'{resultado,modificadores}') @> '[{\"valor\":-2}]'::jsonb","perícia sem treino")]);
scenario(["alter sequence pg_temp.faces restart with 1;",
  "update public.fichas set dados=dados||'{\"combate-corpo-a-corpo-d4\":true}'::jsonb where id="+quote(sheet)+";",
  runAs(player),"select "+attack+";",check(read()+"#>'{resultado,pericia,faces}'='[6,6,1]'::jsonb and "+
    read()+"#>>'{resultado,pericia,candidatos,0,total}'='6' and "+read()+"#>>'{resultado,pericia,total}'='13'","maior total após explosões")]);
scenario([runAs(gm),"select public.gerenciar_reacao_combate("+[qRoom,"("+c+"->>'id')::uuid",quote(actor),"'open_opportunity'",quote(randomUUID()),"'ataque_oportunidade'"]+
    ",p_opportunity_id=>'opp-ficha',p_target_token_id=>"+quote(target)+",p_passive_skill_confirmed=>true);",admin,
  "update pedido set p=p||jsonb_build_object('oportunidade','opp-ficha','versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,0,action_state,version}');",
  runAs(player),...(process.argv.includes("--com21") ? [refuse("public.gerenciar_reacao_combate("+qRoom+",("+c+"->>'id')::uuid,"+quote(actor)+",'execute_opportunity_reaction','avulsa',p_opportunity_id=>'opp-ficha')","55000")] : []),"select "+attack+";",check(read()+"#>>'{resultado,custos,oportunidade}'='opp-ficha'","reação com 6B individual"),
  admin,check("(select versao from com13_integridade.recibos_6b_ficha where op_id="+qOp+")=1","uma transição individual")]);
const recognizeGun = process.argv.includes("--com21") ? [runAs(gm),
  "select public.operar_equipamento("+qRoom+","+quote(randomUUID())+",'reconhecer',"+quote(sheet)+",'pistola',0,"+
    "(select jsonb_build_object('estado',dados#>'{inventoryItems,1}','motivo','Arma conferida na fixture') from public.fichas where id="+quote(sheet)+"));",admin] : [];
if (process.argv.includes("--com21")) {
  const sheetRow=" where id="+quote(sheet);
  const setInventory=expr=>"update public.fichas set dados=jsonb_set(dados,'{inventoryItems}',"+expr+")"+sheetRow;
  const inventory="(dados->'inventoryItems')";
  const stale=statement=>"do $$begin "+statement+";raise exception 'Save incompatível aceito';exception when sqlstate 'PT409' then null;end$$;";
  const gunAttack=call(req+"||"+json({arma:"pistola",modalidade:"arma_curta"}));
  if(process.argv.includes("--disparo-portador")){
    for(const model of ["morgan_revolveres_brasa","silas_baioneta_maculada"]){
      const brasa=model==="morgan_revolveres_brasa";
      const initial=brasa?0:1;
      // O revólver da fixture tem origem reconhecida antes de receber o exemplar.
      const setupGun=JSON.stringify({...gun,listId:"revolveres",ammoCurrent:initial});
      const grant="public.entregar_reliquia_ficha("+[qRoom,quote(randomUUID()),quote(sheet),quote(player),
        "(select updated_at from public.fichas"+sheetRow+")","'pistola'",quote(model),1,brasa?"null":2,1,"null","null"]+")";
      scenario([setInventory("jsonb_set("+inventory+",'{1}',"+quote(setupGun)+"::jsonb)")+";",...recognizeGun,
        runAs(gm),"select "+grant+";",runAs(player),"select "+gunAttack+";select "+gunAttack+";",admin,
        check("(select dados#>>'{inventoryItems,1,ammoCurrent}'='0' and (dados->>'versao6B')::int=1 from public.fichas"+sheetRow+")","saldo e 6B após replay"),
        check("(select count(*)=1 from com13_integridade.recibos_6b_ficha where op_id="+qOp+")","recibo único"),
        check("(select cardinality(retornos)="+(brasa?0:1)+" from com13_integridade.armas_instancia where mesa="+qRoom+" and ficha_portadora="+quote(sheet)+")","recuperação por disparo")],true);
    }
  }
  const weaponId=randomUUID(), reloadId=randomUUID();
  const shotgun={...gun,id:weaponId,name:"PUMP ACTION",listId:"escopetas",equippedCategory:"arma_longa",slotCategory:"arma_longa",
    qty:1,ammoMax:7,ammoCurrent:7,attrs:{dano:"d10",alcance:"30m/20q",tambor:7,recarga:"1 ação / cartucho"}};
  const origin={nome:shotgun.name,group:"armas",listId:shotgun.listId,...shotgun.attrs};
  const shoot=[runAs(gm),admin,
    "insert into public.itens_entregues_pendentes(id,mesa_id,ficha_id,destinatario_user_id,item_data,quantidade,entregue) values("+
      [quote(weaponId),qRoom,quote(sheet),quote(player),json(origin),1,false]+");",
    setInventory("jsonb_set("+inventory+",'{1}',"+json(shotgun)+")")+";",
    "update public.itens_entregues_pendentes set entregue=true where id="+quote(weaponId)+";",runAs(player),
    "select "+call(req+"||"+json({arma:weaponId,modalidade:"arma_longa"}))+";",admin];
  const reload=(active,id=reloadId,version=1)=>"public.recarregar_arma_ficha("+[qRoom,quote(sheet),quote(id),version,quote(weaponId),"'arma_longa'",
    ...(active?["(select combate from rec_context)",quote(actor),1,"(select va from rec_context)","(select vc from rec_context)"]:Array(5).fill("null"))]+")";
  const ctx="create temp table rec_context as select ("+c+"->>'id')::uuid combate,("+c+"->>'versao')::bigint vc,("+c+
    "#>>'{ordem,0,action_state,version}')::bigint va;grant select on rec_context to authenticated;";
  const full="(select dados#>>'{inventoryItems,1,ammoCurrent}'='7' from public.fichas"+sheetRow+")";
  const pistol={...shotgun,name:"Volcanic Padrão",listId:"pistolas",ammoMax:8,ammoCurrent:8,equippedCategory:"arma_curta",slotCategory:"arma_curta",
    attrs:{dano:"d8",alcance:"5m",tambor:8,recarga:"2 ações"}};
  const numericShot=shoot.map(line=>line.replace(json(shotgun),json(pistol))
    .replace(json(origin),json({nome:pistol.name,group:"armas",listId:pistol.listId,...pistol.attrs}))
    .replace(json({arma:weaponId,modalidade:"arma_longa"}),json({arma:weaponId,modalidade:"arma_curta"})));
  const aimId=randomUUID();
  const invest="public.gerenciar_mira_combate("+[qRoom,"("+req+"->>'combate')::uuid",quote(actor),"'invest'",quote(aimId),"'arma_curta'","'pistola'"]+")";
  scenario([runAs(player),"select "+invest+";",admin,runAs(gm),
    "select public.gerenciar_combate("+qRoom+",'encerrar',("+c+"->>'versao')::bigint,p_combate_id=>("+c+"->>'id')::uuid);",
    runAs(player),check(invest+"#>>'{result,idempotentReplay}'='true'","mira recuperada após encerramento"),
    admin,"update com13_integridade.recibos_orcamento set resumo=null where mesa="+qRoom+" and op="+quote(aimId)+";",
    runAs(player),refuse(invest,"PT410"),admin,check("(select count(*)=1 from com13_integridade.recibos_orcamento where mesa="+qRoom+" and op="+quote(aimId)+")","investimento único")]);
  const startReload=reload(true).replace("'arma_longa'","'arma_curta'");
  const oneLeft="update public.mesas set combate_ativo=jsonb_set(combate_ativo,'{ordem,0,action_state,initialBudget}','2') where id="+qRoom+";";
  const advance="select public.gerenciar_combate("+qRoom+",'proximo',("+c+"->>'versao')::bigint,p_combate_id=>("+c+"->>'id')::uuid);";
  const progress="(select pagas from com13_integridade.recargas_em_combate where mesa="+qRoom+" and op="+quote(reloadId)+")";
  scenario([...numericShot,oneLeft,ctx,runAs(player),check(startReload+"->>'pendente'='true'","uma de duas ações"),
    check(startReload+"->>'replay'='true'","segunda sessão reutiliza início"),admin,check(progress+"=1","uma ação paga"),
    runAs(gm),advance,advance,admin,check(progress+"=2","próximo turno próprio completa"),
    check("(select dados#>>'{inventoryItems,1,ammoCurrent}'='8' from public.fichas"+sheetRow+")","recarga integral concluída")]);
  scenario([...numericShot,oneLeft,ctx,runAs(player),"select "+startReload+";",
    check("public.abandonar_recarga("+qRoom+","+quote(reloadId)+")='abandonada'","abandono"),admin,check(progress+"=1","sem devolução")]);
  scenario([...shoot,ctx,runAs(player),check(reload(true)+"->>'custo'='1'","um cartucho, uma ação"),
    check(reload(true)+"->>'replay'='true'","replay após débito"),check(full,"capacidade atingida"),
    refuse(reload(true,randomUUID(),2),"PT409"),admin,
    check(c+"#>>'{ordem,0,action_state,spentActions}'='2'","disparo e recarga sem débito repetido")]);
  scenario([...shoot,ctx,runAs(gm),"select public.gerenciar_combate("+qRoom+",'encerrar',(select vc from rec_context),p_combate_id=>(select combate from rec_context));",
    runAs(player),stale(setInventory("jsonb_set("+inventory+",'{1,ammoCurrent}','7')")),
    check(reload(false)+"->>'custo'='0'","recarga fora do combate"),check(full,"recarga persistida após encerramento"),
    stale(setInventory("jsonb_set("+inventory+",'{1,ammoCurrent}','6')")),
    stale(setInventory("jsonb_set("+inventory+",'{1,id}',"+json(randomUUID())+")"))]);
  scenario([...shoot,"update public.mesas set combate_ativo=jsonb_set(combate_ativo,'{ordem,0,action_state,initialBudget}','1') where id="+qRoom+";",
    ctx,runAs(player),refuse(reload(true),"22023"),admin,check("not "+full+" and not exists(select from com13_integridade.recibos_6b_ficha where op_id="+quote(reloadId)+")","sem ação preserva saldo e recibos")]);
  scenario([...recognizeGun,runAs(player),"select "+gunAttack+";",admin,ctx,runAs(player),
    refuse(reload(true).replace(quote(weaponId),"'pistola'").replace("'arma_longa'","'arma_curta'"),"55000")]);
  scenario([...shoot,ctx,"create function pg_temp.falhar_recarga() returns trigger language plpgsql as $$begin raise exception 'falha de recibo' using errcode='P7021';end$$;",
    "create trigger falha_recarga before insert on com13_integridade.recibos_6b_ficha for each row execute function pg_temp.falhar_recarga();",
    runAs(player),refuse(reload(true),"P7021"),admin,check(c+"#>>'{ordem,0,action_state,spentActions}'='1' and not "+full,"rollback de ação e munição")]);
  scenario([setInventory("jsonb_set("+inventory+",'{1,ammoCurrent}','1')")+";",...recognizeGun,runAs(player),"select "+gunAttack+";",
    check("(select dados#>>'{inventoryItems,1,autoReloadCount}'='0' and dados#>>'{inventoryItems,1,ammoCurrent}'='0' from public.fichas"+sheetRow+")","último cartucho deixa saldo zero"),
    stale(setInventory("jsonb_set("+inventory+",'{1,ammoCurrent}','1')")),
    stale(setInventory("jsonb_set("+inventory+",'{0,name}',"+json("Outro modelo")+")")),
    setInventory("jsonb_set("+inventory+",'{0,equipped}','false')")+";",
    stale(setInventory(inventory+"||jsonb_build_array("+inventory+"->1)")),
    stale(setInventory("jsonb_set("+inventory+",'{1,ammoMax}','8')")),
    stale(setInventory("jsonb_set("+inventory+",'{1,upgraded}','true')")),
    stale(setInventory("jsonb_set("+inventory+",'{1,qty}','2')")),
    "create temp table arma_retirada as select dados#>'{inventoryItems,1}' item from public.fichas"+sheetRow+";",
    stale(setInventory(inventory+"-1")),
    "select public.operar_equipamento("+qRoom+","+quote(randomUUID())+",'retirar',"+quote(sheet)+",'pistola',2);",
    stale(setInventory(inventory+"||jsonb_build_array((select jsonb_set(item,'{ammoCurrent}','1') from arma_retirada))")),
    "select public.operar_equipamento("+qRoom+","+quote(randomUUID())+",'repor',"+quote(sheet)+",'pistola',3);",
    check("(select dados#>>'{inventoryItems,0,equipped}'='false' and dados#>>'{inventoryItems,1,ammoCurrent}'='0' from public.fichas"+sheetRow+")","mesmo ID reintroduzido")]);
  scenario([...recognizeGun,runAs(player),"select "+call(req+"||"+json({arma:"pistola",modalidade:"arma_curta"}))+";",
    "do $$begin update public.fichas set dados=jsonb_set(dados,'{inventoryItems,1,ammoCurrent}','3') where id="+quote(sheet)+";raise exception 'Escrita obsoleta aceita';exception when sqlstate 'PT409' then null;end$$;",
    "update public.fichas set nome_personagem='Edição independente' where id="+quote(sheet)+";",
    admin,check("(select nome_personagem='Edição independente' and dados#>>'{inventoryItems,1,ammoCurrent}'='2' from public.fichas where id="+quote(sheet)+")","edição independente e munição preservada")]);
}
for (const [weapon,slot] of [["faca","corpo_a_corpo"],["pistola","arma_curta"]]) {
  scenario([...recognizeGun,"alter sequence pg_temp.faces restart with 1;",runAs(player),"select "+call(req+"||"+json({arma:weapon,modalidade:slot}))+";",
    check(read()+"#>'{resultado,dadoArma,faces}'='[6]'::jsonb","dado da arma sem explosão"),admin,
    check("(select dados#>>'{inventoryItems,1,ammoCurrent}' from public.fichas where id="+quote(sheet)+")="+quote(slot==="arma_curta"?2:3),"munição")]);
}
scenario([...recognizeGun,"alter sequence pg_temp.faces restart with 1;",runAs(player),
  "select public.gerenciar_mira_combate("+[qRoom,req+"->>'combate'",quote(actor),"'invest'",quote(randomUUID()),"'arma_curta'","'pistola'"].map((v,i)=>i===1?"("+v+")::uuid":v).join(",")+");",admin,
  "update pedido set p=p||jsonb_build_object('arma','pistola','modalidade','arma_curta','versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,0,action_state,version}');",
  runAs(player),refuse(attack,"55000"),admin,"alter sequence pg_temp.faces restart with 1;",runAs(player),
  "select "+call(req+"||'{\"linhaDeVisao\":true}'::jsonb")+";",
  check(read()+"#>'{resultado,mira,faces}'='[4]'::jsonb and "+read()+"#>>'{resultado,custos,mira}'='1'","mira de um investimento"),
  admin,check(c+"#>>'{ordem,0,action_state,spentActions}'='2'","investimento e ataque debitados uma vez")]);
// O mesmo defensor enfrenta instâncias com origens de recursos diferentes.
const clone=randomUUID();
for (const [category,own,creature] of [["npc",false,false],["veterano",false,false],["npc",false,true],["monstro",true,true],["miniboss",true,true],["boss",true,true]]) {
  const npcData={tipo_ficha:category==="monstro" ? "monstro" : "npc",isVeterano:category==="veterano",isCriatura:creature,
    hasOwn6B:own,acoes_por_turno:3,defesa:"18","corpo-a-corpo-arma":"Garras",
    equipamentos:"⚙ Garras — Perícia d8 + Dano 2d4 + 2",activeConditions:[]};
  const scene=[instance,clone].map(instanceId=>({instanceId,sourceId:"molde-com18",sourceType:category==="monstro"?"oficial":"custom",data:npcData}));
  const gmRequest={mapa:map,atacante:target,alvo:actor,instancia:instance,ficha:sheet,modalidade:"corpo_a_corpo",arma:"natural-0",
    versaoCena:1,indices:own?[6,0]:[0,1],fonte:own?"instancia":"aberto",versao6B:1,posicoes:[3,2,2,2],linhaDeVisao:false};
  const aim=json({status:"active",generation,weaponId:"pistola",actionsInvested:1,dieSides:4});
  const setup=[runAs(gm),"select public.gerenciar_combate("+qRoom+",'encerrar',("+c+"->>'versao')::bigint,null,null,("+c+"->>'id')::uuid);",
    "select public.salvar_cena_6b("+[qRoom,quote(map),0,quote(randomUUID()),json(scene)]+");",
    "select public.gerenciar_combate("+qRoom+",'iniciar',null,"+json([{token_id:actor,modo:"ficha",prioridade:1},{token_id:target,modo:"ficha",prioridade:2}])+");",
    "select public.gerenciar_combate("+qRoom+",'proximo',("+c+"->>'versao')::bigint,null,null,("+c+"->>'id')::uuid);",admin,
    "update public.mesas set combate_ativo=jsonb_set(combate_ativo,'{ordem,0,action_state,aimState}',"+aim+") where id="+qRoom+";",
    "insert into xerife_6b.conjuntos(mesa_id,tipo,versao,dados,resultados) values("+qRoom+",'aberto',1,'{6,6,6,6,6,6}','{4,1,1,1,1,1}');"];
  if (own) for(const i of [instance,clone]) setup.push(
    "insert into public.mesa_6b_instancia(mesa_id,instance_id,mapa_id,enabled,versao,dados,resultados_originais,resultados,fadiga,fadiga_absorvida) values("+
    [qRoom,quote(i),quote(map),true,1,"'{8,8,8,8,8,8,8}'","'{3,3,3,3,3,3,8}'","'{3,3,3,3,3,3,4}'",4,0]+");");
  setup.push("update pedido set p="+json(gmRequest)+"||jsonb_build_object('combate',"+c+"->'id','rodada',"+c+"->'round','versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,1,action_state,version}');");
  scenario([...setup,runAs(player),refuse(attack,"42501"),runAs(gm),
    refuse(call(req+"||"+json({fonte:own?"aberto":"instancia"})),"PT409"),"select "+attack+";",
    check(read()+"#>'{resultado,esforco}'='null'::jsonb and "+read()+"#>>'{resultado,defesa}'='6'","defesa da ficha e esforço exclusivo"),
    check(read()+"#>'{resultado,valores}'="+json(own?[4,3]:[4,1])+" and jsonb_array_length("+read()+"#>'{resultado,dadoArma,faces}')=2","origem do bônus e expressão composta"),
    check("("+attack+"->>'recuperado')::boolean","replay do Xerife"),
    runAs(player),check("("+read()+"->'resultado') - array['operacao','confirmadoEm','estado','perspectiva','alvo','rodada','combate','classificacao','consequencia']='{}'::jsonb and "+read()+"#>>'{resultado,perspectiva}'='defensor'","projeção mínima do defensor"),
    runAs(other),check(read()+"->'resultado'='null'::jsonb","isolamento da mesa"),admin,
    check("(select count(*) from com14.interrupcoes where mesa="+qRoom+" and operacao="+qOp+")=1","interrupção do jogador"),
    check("(select versao from xerife_6b.conjuntos where mesa_id="+qRoom+" and tipo='aberto')="+(own?1:2),"somente o saldo escolhido"),
    ...(own?[check("(select versao from public.mesa_6b_instancia where mesa_id="+qRoom+" and instance_id="+quote(clone)+")=1","isolamento do clone")]:[])]);
  if(category==="npc" && !creature) {
    const res="(select e->>'reservationId' from jsonb_array_elements("+c+"#>'{ordem,1,action_state,ledger}') e where e->>'status'='reserved')";
    scenario([...setup,runAs(gm),"select public.gerenciar_acao_combate("+[qRoom,"("+c+"->>'id')::uuid",quote(target),"'reserve'",quote(randomUUID()),"'atacar'"]+");",
      admin,"update pedido set p=p||jsonb_build_object('reserva',"+res+",'versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,1,action_state,version}');",
      runAs(gm),"select "+attack+";",admin,check(c+"#>>'{ordem,1,action_state,spentActions}'='1' and "+c+"#>>'{ordem,1,action_state,reservedActions}'='0'","reserva prévia confirmada uma vez")]);
    const grantId=randomUUID();
    scenario([...setup,runAs(gm),"select public.gerenciar_reacao_combate("+[qRoom,"("+c+"->>'id')::uuid",quote(target),"'open_opportunity'",quote(randomUUID()),"'ataque_oportunidade'"]+
      ",p_opportunity_id=>"+quote(grantId)+",p_target_token_id=>"+quote(actor)+",p_passive_skill_confirmed=>true);",admin,
      "update pedido set p=p||jsonb_build_object('oportunidade',"+quote(grantId)+",'versaoCombate',"+c+"->'versao','versaoAcao',"+c+"#>'{ordem,1,action_state,version}');",
      runAs(gm),"select "+attack+";",check(read()+"#>>'{resultado,custos,oportunidade}'="+quote(grantId),"vínculo à oportunidade"),
      admin,check(c+"#>>'{ordem,1,action_state,spentActions}'='1'","oportunidade com débito único")]);
  }
  if(category==="npc" && !creature && process.argv.includes("--com23")){
    const supplied=process.argv.find(v=>v.startsWith("--segundos-maculada="))?.split("=")[1];
    if(supplied!==undefined && !/^[1-9][0-9]*$/.test(supplied))throw Error("Intervalo oficial inválido");
    const variants=[[null,null,false],["morgan_revolveres_brasa",null,true],["silas_baioneta_maculada",null,false]];
    if(supplied)variants.push(["silas_baioneta_maculada",Number(supplied),true]);
    for(const [relic,seconds,canFire] of variants){
      const weapon={...gun,listId:"revolveres",name:"Revólveres de Brasa",ammoCurrent:0};
      const equipped=scene.map(e=>({...e,data:{...e.data,inventoryItems:e.instanceId===instance?[weapon]:[]}}));
      const rifleSetup=setup.map(line=>line.replace(json(scene),()=>json(equipped)));
      const recognized="insert into com13_integridade.armas_instancia(mesa,instancia,arma,estado) values("+[qRoom,quote(instance),quote(weapon.id),json(weapon)]+");";
      const grantOp=randomUUID();
      const grant=(op)=>"public.operar_reliquia("+[qRoom,quote(op),quote(instance),quote(map),quote(weapon.id),
        "(select versao_cena_6b from public.mesas where id="+qRoom+")",quote(relic),1,seconds??"null","null"]+")";
      const binding=[recognized];
      if(relic){
        binding.push(runAs(player),refuse(grant(grantOp),"42501"),runAs(gm));
        if(canFire){
          binding.push("select "+grant(grantOp)+"; select "+grant(grantOp)+";",refuse(grant(randomUUID()),"PT409"));
        }else binding.push(refuse(grant(grantOp),"22023"));
        binding.push(admin);
        if(seconds)binding.push("update com13_integridade.armas_instancia set retornos=array[statement_timestamp()-interval '1 second'] where mesa="+qRoom+" and arma="+quote(weapon.id)+";");
      }
      scenario([...rifleSetup,...binding,"update pedido set p=p||"+json({arma:weapon.id,modalidade:"arma_curta"})+";",runAs(gm),
        ...(canFire?["select "+attack+";select "+attack+";",check(read()+"#>>'{resultado,custos,municao}'="+quote(seconds?1:0),"munição sobrenatural"),
          admin,check(c+"#>>'{ordem,1,action_state,spentActions}'='1'","ação preservada e replay"),
          check("(select versao from xerife_6b.conjuntos where mesa_id="+qRoom+" and tipo='aberto')=2","investimento confirmado"),
          check("(select cardinality(retornos) from com13_integridade.armas_instancia where mesa="+qRoom+" and instancia="+quote(instance)+")="+(seconds?1:0),"uma recuperação agendada somente com prazo")]
          :[refuse(attack,"PT409"),admin,check(c+"#>>'{ordem,1,action_state,spentActions}'='0'","nome editável e intervalo ausente conservam saldo")])],true);
    }
  }
  if(category==="boss" || category==="npc" && !creature) {
    scenario([...setup,snapshot,"create function pg_temp.falhar_npc() returns trigger language plpgsql as $$begin raise exception 'falha após débito' using errcode='P7018'; end$$;",
      "create trigger falhar_npc before insert on com13_integridade.ataques_confirmados for each row execute function pg_temp.falhar_npc();",
      runAs(gm),refuse(attack,"P7018"),admin,check(c+"=(select combate from anterior)","rollback do turno e da mira"),
      check(own?"(select versao from public.mesa_6b_instancia where mesa_id="+qRoom+" and instance_id="+quote(instance)+")=1":
        "(select versao from xerife_6b.conjuntos where mesa_id="+qRoom+" and tipo='aberto')=1","rollback do recurso")]);
  }
}
scenario(["alter sequence pg_temp.faces restart with 1;",
  "update public.fichas set dados=jsonb_set(dados,'{activeBuffs}',"+json([{id:"efeito-18",tipo_efeito:"bonus_proximo_ataque",nome:"Bônus",diceExpr:"d4"}])+") where id="+quote(sheet)+";",
  runAs(player),"select "+attack+";",admin,check("(select dados->'activeBuffs' from public.fichas where id="+quote(sheet)+")='[]'::jsonb","compromisso do bônus único"),
  "do $$begin update public.fichas set dados=jsonb_set(dados,'{activeBuffs}',"+json([{id:"efeito-18",tipo_efeito:"bonus_proximo_ataque",flatValue:2}])+") where id="+quote(sheet)+"; raise exception 'Bônus reapareceu'; exception when sqlstate 'PT409' then null; end$$;"]);
const worn={...data,defesa:"18",defenseIndices6B:[0,1,2],originalChambers:[8,7,6,5,3,2],"chamber-0":"5","chamber-1":"7","chamber-2":"6"};
script.push(check("com13_integridade.defesa_jogador("+json(worn)+")=18","Defesa após fadiga"),
  refuse("com13_integridade.defesa_jogador("+json({...worn,defesa:"21"})+")","55000"));
script.push("rollback;");
// Duas conexões independentes exigem fixtures comprometidas e a proposta instalada
// no laboratório descartável. O ensaio comum mantém o rollback global.
async function concurrency() {
  const assert=require("node:assert/strict"), {spawn}=require("node:child_process");
  const {args}=require("./bl-com03-postgres.cjs");
  assert.equal(query("select to_regprocedure('public.resolver_ataque(uuid,uuid,jsonb)') is not null"),"t","Instale a proposta no laboratório antes do ensaio concorrente.");
  const saved=query([...seedStatements,"insert into com13_integridade.mesas_6b_ativo values("+qRoom+");",
    "insert into com13_integridade.mesas_com18 values("+qRoom+");",...startCombat,"select p from pedido;","commit;"].join("\n"));
  const payload=JSON.parse(saved.trim().split(/\r?\n/).at(-1));
  const ids=[randomUUID(),randomUUID()];
  function resolve(id,command) {
    return new Promise((finish,reject)=>{
      const child=spawn("docker",args,{windowsHide:true}); let out="",err="";
      child.stdout.on("data",b=>out+=b); child.stderr.on("data",b=>err+=b);
      child.on("error",reject); child.on("close",code=>finish({code,out,err,id}));
      child.stdin.end("begin;"+runAs(player)+"select "+(typeof command==="string"?command:"public.resolver_ataque("+[qRoom,quote(id),json(payload)]+")")+";commit;");
    });
  }
  try {
    if(process.argv.includes("--ataque-recarga")){
      query("begin;"+recognizeGun.join("\n")+"commit;");
      Object.assign(payload,{arma:"pistola",modalidade:"arma_curta"});
      const reload="public.recarregar_arma_ficha("+[qRoom,quote(sheet),quote(ids[1]),0,"'pistola'","'arma_curta'",
        quote(payload.combate),quote(actor),1,payload.versaoAcao,payload.versaoCombate]+")";
      const results=await Promise.all([resolve(ids[0]),resolve(ids[1],reload)]);
      assert.equal(results.filter(x=>x.code===0).length,1,JSON.stringify(results));
      assert.match(results.find(x=>x.code!==0).err,/55P03|PT409|40001/);
      const receipts=JSON.parse(query("select json_agg(op_id) from com13_integridade.recibos_6b_ficha where ficha_id="+quote(sheet)));
      assert.deepEqual(receipts,[results.find(x=>!x.code).id]);
      const saldo=Number(query("select dados#>>'{inventoryItems,1,ammoCurrent}' from public.fichas where id="+quote(sheet)));
      assert.ok(results[0].code===0 ? saldo===6 : [7,8].includes(saldo));
      console.log(JSON.stringify({caso:"ataque contra recarga",mesa:room,ator:player,ops:ids,versaoAcao:payload.versaoAcao,
        versaoCombate:payload.versaoCombate,saldoAntes:7,saldoDepois:saldo,recibos:receipts,sqlstate:results.map(x=>x.code?x.err.match(/55P03|PT409|40001/)[0]:"00000")}));
      return;
    }
    const results=await Promise.all(ids.map(resolve));
    const winners=results.filter(x=>x.code===0);
    assert.equal(winners.length,1,JSON.stringify(results));
    assert.match(results.find(x=>x.code!==0).err,/PT409|40001|55P03/);
    assert.equal(query("select count(*) from com13_integridade.ataques_confirmados where mesa="+qRoom),"1");
    assert.equal(query("select count(*) from com13_integridade.recibos_6b_ficha where ficha_id="+quote(sheet)),"1");
    const replay=await resolve(winners[0].id);
    assert.equal(replay.code,0,replay.err); assert.equal(JSON.parse(replay.out.trim()).recuperado,true);
  } finally {
    query("begin;"+runAs(gm)+"select public.gerenciar_combate("+qRoom+",'encerrar',("+c+"->>'versao')::bigint,null,null,("+c+"->>'id')::uuid);"+
      admin+"delete from public.mesas where id="+qRoom+"; delete from auth.users where id in ("+[player,gm,other,outsider].map(quote)+");commit;");
  }
}
if(process.argv.includes("--concorrencia")) concurrency().catch(e=>{console.error(e);process.exitCode=1;});
else { query(script.join("\n")); console.log("COM-18 · cenários PostgreSQL concluídos"); }

