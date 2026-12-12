// Exclusivo do PostgreSQL descartável já preparado com BL-COM-03 e COM-18A.
const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {randomUUID} = require("node:crypto");
const {query,args} = require("./bl-com03-postgres.cjs");
const fs = require("node:fs"), path = require("node:path");
const q = x => "'" + String(x).replaceAll("'","''") + "'";
const j = x => q(JSON.stringify(x))+"::jsonb";
const ids = Array.from({length:22},()=>randomUUID());
const [room,map,gm,player,other,extern,sheet,pc,npc,boss,tokenBoss,tokenNpc,hit,crit,miss,fumble,hitNPC,hitBoss,op,clone,cloneToken,hitTwo] = ids;
const R=q(room), as=u=>"set local role authenticated;set local request.jwt.claim.sub="+q(u)+";", admin="reset role;";
const check=(p,msg)=>"do $$begin if ("+p+") is distinct from true then raise exception "+q(msg)+";end if;end$$;";
const refuse=(expr,code)=>"do $$begin perform "+expr+";raise exception 'Aceitação indevida';exception when sqlstate "+q(code)+" then null;end$$;";
const list="public.listar_consequencias_ataque("+R+")";
const row=id=>"(select v from jsonb_array_elements("+list+"->'itens') v where v->>'resolucao'="+q(id)+")";
const confirm=(id=hit,uuid=op,source="ficha",version=0,index=0)=>
  "public.confirmar_consequencia_ataque("+[R,q(id),q(uuid),q(source),version,index]+")";
const sql=[];
const data={tipo_ficha:"jogador",originalChambers:[8,6,4,3,2,1],consumedChambers:[0],damagedChambers:[],
  usedChambers:[0],fatigueZeroedChambers:[],hasPerformedInitialReload:true,activeConditions:[],iniciativa:"9",defesa:"15"};
data.originalChambers.forEach((val,i)=>data["chamber-"+i]=String(val));
const scene=[{instanceId:npc,sourceId:"molde",data:{tipo_ficha:"npc",hasOwn6B:false,damagedChambers:[]}},
  {instanceId:clone,sourceId:"molde",data:{tipo_ficha:"npc",hasOwn6B:false,damagedChambers:[]}},
  {instanceId:boss,data:{tipo_ficha:"monstro",hasOwn6B:true,damagedChambers:[]}}];
for(const u of [gm,player,other,extern]) {
  const mail=u+"@example.invalid";
  sql.push("insert into auth.users(id,email) values("+[u,mail].map(q)+");",
    "insert into public.usuarios(id,username,email) values("+[u,u.slice(0,8),mail].map(q)+") on conflict(id) do nothing;");
}
sql.push("insert into public.mesas(id,nome,codigo_convite,mestre_id,mapas,mapa_ativo_jogadores_id,cena_ativa) values("+
  [R,"'COM19'",q(room.slice(0,6)),q(gm),j([{id:map,slot:1,nome:"Mesa",grid_cols:24}]),q(map),j(scene)]+");",
  "insert into public.membros_mesa(mesa_id,usuario_id,cargo) values("+[R,q(player),"'jogador'"]+"),("+[R,q(other),"'jogador'"]+");",
  "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values("+
  [q(sheet),R,q(player),"'Jogador'",4,"'Atirador'",j(data)]+");");
for (const [x,[id,ref,type,visible]] of [[pc,sheet,"player",true],[tokenNpc,npc,"creature",false],[tokenBoss,boss,"creature",true],[cloneToken,clone,"creature",true]].entries()) {
  sql.push("insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,grid_x,grid_y,iniciativa,visible_to_players) values("+
    [q(id),R,q(map),q(type),q(ref),type==="player"?q(player):"null",q(type),x,2,7,visible]+");");
}
sql.push("insert into public.mesa_6b_instancia(mesa_id,instance_id,mapa_id,token_id,versao,dados,consumidos,usados) values("+
  [R,q(boss),q(map),q(tokenBoss),1,"array_fill(6,array[9])","array[8]","array[8]"]+");",
  "insert into com13_integridade.mesas_6b_ativo values("+R+");insert into com13_integridade.mesas_com18 values("+R+");",
  "insert into com13_integridade.mesas_com19 values("+R+");");
for (const [id,classification,target,inst] of [[hit,"acerto",pc,npc],[crit,"acerto_critico",pc,npc],[miss,"falha",pc,npc],
    [fumble,"falha_critica",pc,npc],[hitNPC,"acerto",tokenNpc,npc],[hitBoss,"acerto",tokenBoss,boss],[hitTwo,"acerto",pc,npc]]) {
  const defPC=target===pc;
  const result={mesa:room,mapa:map,combate:room,alvo:target,instancia:inst,ficha:sheet,atacante:defPC?tokenNpc:pc,rodada:1,
    classificacao:classification,consequencia:classification.startsWith("acerto")?"pendente":"nenhuma",total:12,
    pericia:{faces:[4]},custos:{acao:1}};
  sql.push("insert into com13_integridade.ataques_confirmados(mesa,operacao,ator,defensor_uid,pedido,resultado) values("+
    [R,q(id),q(defPC?gm:player),defPC?q(player):"null","'{}'",j(result)]+");");
}
const hasGate=query("select to_regprocedure('public.listar_consequencias_ataque(uuid)') is not null")==="t";
const ddl=hasGate?"":fs.readFileSync(path.join(__dirname,"../database/com19-confirmacao-dividida/02-proposta-confirmacao.sql"),"utf8")
  .replace(/^begin;\s*$/im,"").replace(/commit;\s*$/i,"");
const seed=sql.join("\n");
const tests=[];
const scenario=(...s)=>tests.push("savepoint caso;",...s,"rollback to caso;release caso;");
const receipt="(select count(*) from com13_integridade.ferimentos_ataque where mesa="+R+")";
const dados="(select dados from public.fichas where id="+q(sheet)+")";
tests.push(check("not has_table_privilege('authenticated','com13_integridade.ferimentos_ataque','select')","privacidade"),
  check("(select count(*)>0 and not bool_or(has_function_privilege('anon',p.oid,'execute')) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='confirmar_consequencia_ataque')","RPC anônima"),
  check("not exists(select from pg_publication_tables where schemaname='com13_integridade' and tablename='ferimentos_ataque')","Realtime"),
  "create temp table originais as select operacao,resultado from com13_integridade.ataques_confirmados where mesa="+R+";");
scenario(as(other),check(list+"->'itens'='[]'::jsonb","isolamento do membro"),refuse(confirm(),"42501"),
  as(extern),refuse(list,"42501"),as(gm),refuse(confirm(),"42501"),as(player),refuse(confirm(hitNPC),"42501"),
  check(row(hit)+"->>'atacante' is null","atacante oculto"),check("not ("+row(hitBoss)+" ? 'vitalidade')","posições privadas"),
  check(row(miss)+"->>'estado'='sem_dano' and "+row(fumble)+"->>'classificacao'='falha_critica'","falhas sem dano"),
  refuse(confirm(miss),"55000"),refuse(confirm(fumble),"55000"),refuse(confirm().replace(R,q(randomUUID())),"42501"));
scenario(as(player),check(row(hit)+"->>'estado'='pendente' and "+row(crit)+"->>'estado'='pendente'","vários ataques"),
  "select "+confirm()+";select "+confirm()+";",refuse(confirm(hit,randomUUID()),"PT409"),refuse(confirm(hit,op,"ficha",0,1),"PT409"),
  refuse(confirm(crit,randomUUID(),"ficha",0,1),"PT409"),refuse(confirm(crit,randomUUID(),"ficha",1,0),"PT409"),
  refuse(confirm(crit,op,"ficha",1,1),"PT409"),check(row(crit)+"->>'estado'='pendente'","segunda resolução preservada"),
  "select "+confirm(crit,randomUUID(),"ficha",1,1)+";",check(row(crit)+"->>'estado'='confirmada' and ("+row(crit)+"->>'criticoPendente')::boolean","crítico incompleto"),
  admin,check(receipt+"=2 and "+dados+"->'damagedChambers'='[0,1]'::jsonb and "+dados+"->'consumedChambers'='[0]'::jsonb","consumo e ferimento"),
  check("not exists(select operacao,resultado from originais except select operacao,resultado from com13_integridade.ataques_confirmados where mesa="+R+")","imutabilidade"));
scenario("create temp table revisao_anterior as select coalesce((select revisao from public.mesa_combate_sinais where mesa_id="+R+"),0) as n;",
  as(player),"select "+confirm()+";",as(gm),check(row(hit)+"->>'estado'='confirmada' and not ("+row(hit)+" ?| array['vitalidade','confirmacao'])","situação para o atacante"),
  admin,check("(select revisao from public.mesa_combate_sinais where mesa_id="+R+")>(select n from revisao_anterior)","sinal autorizado"));
scenario("update public.mesa_tokens set owner_ref="+q(randomUUID())+" where id="+q(tokenNpc)+";",as(gm),
  check(row(hitNPC)+"->>'estado'='impedida'","token remapeado"),refuse(confirm(hitNPC,op,"cena"),"PT409"));
scenario("create function pg_temp.recusar() returns trigger language plpgsql as $$begin raise exception 'falha injetada' using errcode='P7019';end$$;",
  "create trigger falhar before insert on com13_integridade.ferimentos_ataque for each row execute function pg_temp.recusar();",
  as(player),refuse(confirm(),"P7019"),admin,check(dados+"->'damagedChambers'='[]'::jsonb and "+receipt+"=0","rollback"),
  check("not exists(select from com13_integridade.recibos_6b_ficha where ficha_id="+q(sheet)+")","rollback COM-16"));
scenario("delete from public.mesa_tokens where id="+q(tokenNpc)+";",as(gm),
  check(row(hitNPC)+"->>'estado'='impedida'","token removido"),refuse(confirm(hitNPC,op,"cena"),"PT409"));
// Reproduz um registro histórico com titular anterior sem substituir a identidade
// de uma ficha existente, protegida pelo trigger da versão pública.
const historicOwnerHit=randomUUID();
scenario("insert into com13_integridade.ataques_confirmados(mesa,operacao,ator,defensor_uid,pedido,resultado) "+
  "select mesa,"+q(historicOwnerHit)+",ator,"+q(other)+",pedido,resultado from com13_integridade.ataques_confirmados where mesa="+R+" and operacao="+q(hit)+";",
  as(other),refuse(confirm(historicOwnerHit),"42501"),as(player),"select "+confirm(historicOwnerHit)+";",
  admin,check(receipt+"=1","titular atual revalidado com ficha e token concordantes"));
const sceneVersion="(select versao_cena_6b from public.mesas where id="+R+")";
const otherMap=randomUUID(), otherToken=randomUUID();
const moveClone="update public.mesa_tokens set mapa_id="+q(otherMap)+" where id="+q(cloneToken)+";";
const cloneChange="(select jsonb_set(cena_ativa,'{1,data,damagedChambers}','[0]'::jsonb) from public.mesas where id="+R+")";
const editClone="public.salvar_cena_6b("+[R,q(map),sceneVersion,q(randomUUID()),cloneChange,q(npc),q(tokenNpc)]+")";
scenario("update public.mesas set mapas=mapas||"+j([{id:otherMap,slot:2,nome:"Pátio",grid_cols:24}])+" where id="+R+";",
  "insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,display_name,grid_x,grid_y,iniciativa,visible_to_players) values("+
    [q(otherToken),R,q(otherMap),"'creature'",q(npc),"'Mesma instância'",1,1,1,true]+");",
  moveClone,as(gm),refuse(editClone,"42501"),
  "select "+confirm(hitNPC,op,"cena",sceneVersion,0)+";",admin,
  check("(select cena_ativa#>'{0,data,damagedChambers}'='[0]'::jsonb and cena_ativa#>'{1,data,damagedChambers}'='[]'::jsonb from public.mesas where id="+R+")",
    "ferimento único com duas representações e clone protegido em outro mapa"));
scenario(as(gm),refuse(confirm(hitBoss,op,"cena",1,8),"PT409"),
  "select "+confirm(hitBoss,op,"instancia",1,8)+";",admin,
  check("(select bloqueados=array[8] and consumidos=array[8] from public.mesa_6b_instancia where mesa_id="+R+" and instance_id="+q(boss)+")","Boss com nove posições"));
for (const classe of ["npc","veterano","criatura"]) {
  scenario("select xerife_6b.sincronizar_token_status_instancia(i) from public.mesa_6b_instancia i where mesa_id="+R+";",as(gm),"select public.salvar_cena_6b("+[R,q(map),sceneVersion,q(randomUUID()),
    "(select jsonb_set(cena_ativa,'{0,data,classe}',"+j(classe)+") from public.mesas where id="+R+")",q(npc),q(tokenNpc)]+");",
    "select "+confirm(hitNPC,op,"cena",sceneVersion,0)+";",admin,
    check("(select cena_ativa#>'{0,data,damagedChambers}'='[0]'::jsonb and cena_ativa#>'{1,data,damagedChambers}'='[]'::jsonb from public.mesas where id="+R+")","vida por instância"),
    check("(select six_b_total=9 from public.mesa_token_status where token_id="+q(tokenBoss)+")","barra do Boss preservada"),
    check("not exists(select from xerife_6b.conjuntos where mesa_id="+R+")","saldo compartilhado"));
}
for(const type of ["CONDICAO","RENOVAR"]) {
  const args=type==="CONDICAO"?",p_args=>"+j({nome:"Fatigado",grau:2}):"";
  const exhaust=type==="RENOVAR" ? "select public.operar_6b_individual("+[R,q(sheet),0,q(randomUUID()),"'CONSUMO'","array[1,2,3,4,5]"]+");" : "";
  scenario(as(player),exhaust,"select public.operar_6b_individual("+[R,q(sheet),exhaust?1:0,q(randomUUID()),q(type),"'{}'::integer[]"]+args+");",
    refuse(confirm(),"PT409"),admin,check(receipt+"=0","mudança do 6B invalida seleção · "+type));
}
async function race() {
  // O modo concorrente requer a proposta instalada no laboratório antes das sessões independentes.
  assert.ok(hasGate,"Instale a proposta COM-19 no laboratório descartável antes do ensaio concorrente.");
  function worker(expr) {
    return new Promise((resolve,reject)=>{
      const proc=spawn("docker",args,{windowsHide:true}); let err="";
      proc.stdout.resume(); proc.stderr.on("data",b=>err+=b); proc.on("error",reject);
      proc.on("close",code=>resolve({code,expr,err})); proc.stdin.end("begin;"+as(player)+"select "+expr+";commit;");
    });
  }
  for(const mode of ["mesma resolução","dois ataques","fadiga","renovação"]) {
    query("begin;"+seed+"commit;");
    try {
      const v=mode==="renovação"?1:0;
      if(v) query("begin;"+as(player)+"select public.operar_6b_individual("+[R,q(sheet),0,q(randomUUID()),"'CONSUMO'","array[1,2,3,4,5]"]+");commit;");
      const first=confirm(hit,randomUUID(),"ficha",v,0);
      const competing=mode==="renovação"?"public.operar_6b_individual("+[R,q(sheet),v,q(randomUUID()),"'RENOVAR'","'{}'::int[]"]+")":
        mode==="fadiga"?"public.operar_6b_individual("+[R,q(sheet),v,q(randomUUID()),"'CONDICAO'","'{}'::int[]"]+",p_args=>"+j({nome:"Fatigado",grau:2})+")":
        confirm(mode==="dois ataques"?hitTwo:hit,randomUUID(),"ficha",v,0);
      const results=await Promise.all([worker(first),worker(competing)]);
      const wins=results.filter(x=>x.code===0);
      assert.equal(wins.length,1,JSON.stringify(results)); assert.match(results.find(x=>x.code!==0).err,/PT409|55P03|40001/);
      assert.equal((await worker(wins[0].expr)).code,0);
      assert.equal(query("select "+dados+"->>'versao6B';"),String(v+1));
      assert.equal(query("select "+receipt+";"),wins[0].expr.startsWith("public.confirmar_")?"1":"0");
    } finally {
      query("begin;delete from public.mesas where id="+R+";delete from auth.users where id in ("+[gm,player,other,extern].map(q)+");commit;");
    }
  }
}
module.exports={seed,room,map,gm,player,other,extern,sheet,pc,npc,tokenNpc,hit,crit,miss,fumble,hitTwo,q,j,as,check,refuse};
if(require.main===module) {
  if(process.argv.includes("--concorrencia")) race().catch(e=>{console.error(e);process.exitCode=1;});
  else query(["begin;",ddl,seed,...tests,"rollback;"].join("\n"));
}
