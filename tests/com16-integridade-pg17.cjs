// Ensaio destrutivo somente sobre fixtures novas no banco descartável com16_teste.
const {args: pgArgs} = require("./bl-com03-postgres.cjs");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");

const [mesa, mapa, ficha, token, gm, jogador, outro] = Array.from({length: 7}, randomUUID);
const alvo = "public.operar_6b_individual(uuid,uuid,bigint,uuid,text,integer[],uuid,uuid,integer,bigint,jsonb)";
const quote = value => "'" + String(value).replaceAll("'", "''") + "'";
function sql(commands) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", pgArgs, {windowsHide: true});
    let out = "", err = "";
    child.stdout.on("data", data => out += data);
    child.stderr.on("data", data => err += data);
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve(out.trim()) : reject(new Error(err)));
    child.stdin.end(commands);
  });
}
function como(user, cmd) {
  return "begin; set local role authenticated; set local request.jwt.claim.sub=" + quote(user) + "; " + cmd + "; commit;";
}
const estado = async () => JSON.parse(await sql("select dados from public.fichas where id=" + quote(ficha)));
const combate = async () => JSON.parse(await sql("select combate_ativo from public.mesas where id=" + quote(mesa)));
const recibos = async () => Number(await sql("select count(*) from com13_integridade.recibos_6b_ficha where ficha_id=" + quote(ficha)));
async function main() {
  assert.match(await sql("show server_version"), /^17\./);
  assert.equal(await sql("select current_database()"), "com16_teste");
  assert.equal(await sql("select has_function_privilege('authenticated'," + quote(alvo) + ",'execute')"), "t");
  assert.equal(await sql("select has_table_privilege('authenticated','com13_integridade.recibos_6b_ficha','select')"), "f");
  const data={originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],activeConditions:[],
    hasPerformedInitialReload:true,iniciativa:"65",tipo_ficha:"jogador",campoParticular:"preservar"};
  data.originalChambers.forEach((v,i)=>data["chamber-"+i]=String(v));
  for (const user of [gm,jogador,outro]) {
    const email = user + "@example.invalid";
    await sql("insert into auth.users(id,email) values (" + quote(user) + "," + quote(email) + "); " +
      "insert into public.usuarios(id,username,email) values (" + [user,user.slice(0,8),email].map(quote) + ") on conflict(id) do nothing");
  }
  const map = [{id:mapa,slot:1,nome:"COM16",grid_cols:24}];
  await sql("insert into public.mesas(id,nome,codigo_convite,mestre_id,mapas,mapa_ativo_jogadores_id) values (" +
    [mesa,"COM16",mesa.slice(0,6),gm,JSON.stringify(map),mapa].map(quote) + "); " +
    "insert into public.membros_mesa(mesa_id,usuario_id,cargo) values ("+[mesa,jogador,"jogador"].map(quote)+"),("+[mesa,outro,"jogador"].map(quote)+"); "+
    "insert into public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) values (" +
    [ficha,mesa,jogador,"COM16","4","Atirador",JSON.stringify(data)].map(quote) + "); " +
    "insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,grid_x,grid_y,iniciativa,visible_to_players) values ("+
    [token,mesa,mapa,"player",ficha,jogador,"COM16","2","2","65","true"].map(quote)+"); ");
  const invoke=(type,indices,v,op=randomUUID(),args={},extra={})=>{
    const p=Object.entries({...extra,p_args:JSON.stringify(args)}).map(([k,value])=>k+"=>"+quote(value));
    return "select public.operar_6b_individual("+[quote(mesa),quote(ficha),v,quote(op),quote(type),
      "array["+indices.join(",")+"]::integer[]",...p].join(",")+")";
  };
  const run=(q,who=jogador)=>sql(como(who,q));
  const mutate=async(type,indices=[],args={})=>JSON.parse(await run(invoke(type,indices,(await estado()).versao6B || 0,randomUUID(),args)));
  const race=async(a,b)=>{
    const outcomes=await Promise.allSettled([run(a),run(b)]);
    assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
    assert.match(outcomes.find(x=>x.status==="rejected").reason.message,/PT409|55P03/);
    return JSON.parse(outcomes.find(x=>x.status==="fulfilled").value);
  };
  await assert.rejects(run(invoke("CONSUMO",[0],0)),/55000/);
  assert.equal(await run("select public.protocolo_6b_ativo("+quote(mesa)+")"),"f");
  await sql("insert into com13_integridade.mesas_6b_ativo values ("+quote(mesa)+")");
  await assert.rejects(run(invoke("CONSUMO",[1],0),outro),/42501/);
  await assert.rejects(run(invoke("CONSUMO",[1],0).replace(mesa,randomUUID())),/42501/);
  const activeStatus="select public.protocolo_6b_ativo("+quote(mesa)+")";
  assert.equal(await run(activeStatus),"t");
  await assert.rejects(run("select public.protocolo_6b_ativo("+quote(randomUUID())+")"),/42501/);
  const ids=[randomUUID(),randomUUID()];
  const requests=ids.map(id=>invoke("CONSUMO",[5],0,id));
  const first=await race(...requests);
  assert.deepEqual(first.valores,[1]);
  console.log("PASS duas sessões disputam a posição e o bônus vem da ficha persistida");
  const win=ids.indexOf(first.opId);
  assert.equal(JSON.parse(await run(requests[win])).replay,true);
  assert.equal((await estado()).versao6B,1);
  await assert.rejects(run(invoke("CONSUMO",[4],0,first.opId)),/PT409/);
  const read="select public.ler_6b_individual("+[mesa,ficha,first.opId].map(quote)+")";
  assert.deepEqual(JSON.parse(await run(read)).recibo,first);
  await assert.rejects(run(read,outro),/42501/);
  await race(invoke("CONSUMO",[4],1),invoke("CONDICAO",[],1,randomUUID(),{nome:"Fatigado",grau:10}));
  await mutate("CONDICAO",[],{nome:"Fatigado",grau:10});
  let d=await estado();
  assert.deepEqual(d.damagedChambers,[0]); assert.equal(d.fatigueAbsorbed6B,8);
  assert.deepEqual(Array.from({length:6},(_,i)=>Number(d["chamber-"+i])),[0,4,4,3,2,1]);
  await mutate("CONDICAO",[],{nome:"Fatigado",grau:10});
  assert.deepEqual((await estado()).damagedChambers,[0]);
  await mutate("CONDICAO",[],{nome:"Fatigado",grau:0});
  assert.deepEqual((await estado()).damagedChambers,[0]);
  await mutate("CURA",[0]);
  await mutate("DANO",[3]); assert.deepEqual((await estado()).damagedChambers,[3]);
  await mutate("CURA",[3]); console.log("PASS fadiga em cascata, releitura, cura e ferimento convencional escolhido");
  await mutate("DEFESA",[0,1,2]);
  d=await estado();
  const available=[0,1,2,3,4,5].filter(i=>!d.usedChambers.includes(i));
  await mutate("CONSUMO",available);
  d=await estado();
  await race(invoke("DANO",[5],d.versao6B),invoke("RENOVAR",[],d.versao6B));
  d=await estado();
  if(d.usedChambers.length===6) await mutate("RENOVAR");
  const baseline=await estado();
  await assert.rejects(run("update public.fichas set dados="+quote(JSON.stringify(data))+" where id="+quote(ficha)),/PT409/);
  await run("update public.fichas set dados=dados||'{\"notas\":\"nota editada\"}'::jsonb where id="+quote(ficha));
  assert.equal((await estado()).campoParticular,"preservar");
  assert.equal((await estado()).versao6B,baseline.versao6B);
  await run("select public.gerenciar_combate("+quote(mesa)+",'iniciar',null,jsonb_build_array(jsonb_build_object('token_id',"+quote(token)+"::uuid,'modo','ficha','prioridade',1)))",gm);
  const before=await combate(), saved=await estado();
  const valid=[0,1,2,3,4,5].find(i=>!saved.usedChambers.includes(i)&&Number(saved["chamber-"+i])>0);
  const attack=invoke("ATAQUE",[valid],saved.versao6B,randomUUID(),{versaoCombate:before.versao,arma:"__unarmed__",modalidade:"corpo_a_corpo"},
    {p_combate:before.id,p_token:token,p_rodada:before.round,p_versao_acao:before.ordem[0].action_state.version});
  const receipts=await recibos();
  const faults=[
    ["before","update","public.mesas","new.id="+quote(mesa)+"::uuid","antes da reserva"],
    ["after","update","public.mesas","new.id="+quote(mesa)+"::uuid and (new.combate_ativo#>>'{ordem,0,action_state,reservedActions}')::int>0","após reserva"],
    ["after","update","public.mesas","new.id="+quote(mesa)+"::uuid and (new.combate_ativo#>>'{ordem,0,action_state,spentActions}')::int>"+before.ordem[0].action_state.spentActions,"após débito"],
    ["before","insert","com13_integridade.recibos_6b_ficha","new.ficha_id="+quote(ficha)+"::uuid","antes do recibo"],
    ["before","update","public.fichas","new.id="+quote(ficha)+"::uuid","antes da escrita do consumo"],
    ["after","update","public.fichas","new.id="+quote(ficha)+"::uuid","após escrita do consumo"]
  ];
  // Exercita falha após o débito e após a escrita da ficha, dentro da mesma transação.
  for (const [timing,event,table,condition,label] of faults) {
    const name="qa_6b_"+ficha.replaceAll("-","");
    await sql("create function public."+name+"() returns trigger language plpgsql as $$ begin raise exception 'falha controlada'; end $$; create trigger "+name+" "+timing+" "+event+" on "+table+" for each row when("+condition+") execute function public."+name+"()");
    try {
      await assert.rejects(run(attack),/falha controlada/);
      assert.deepEqual(await combate(),before); assert.deepEqual(await estado(),saved); assert.equal(await recibos(),receipts);
      console.log("PASS rollback "+label);
    } finally {await sql("drop trigger "+name+" on "+table+"; drop function public."+name+"()");}
  }
  const result=JSON.parse(await run(attack));
  assert.equal(result.acao.status,"committed"); assert.equal(JSON.parse(await run(attack)).replay,true);
  assert.equal((await combate()).ordem[0].action_state.spentActions,before.ordem[0].action_state.spentActions+1);
  console.log("PASS ataque ordinário, débito único, recibo e replay");
  const sceneOp=randomUUID(), instance=randomUUID(), clone=randomUUID();
  const scene=(id,name,ver)=>"select public.salvar_cena_6b("+[quote(mesa),quote(mapa),ver,quote(id),quote(JSON.stringify([{instanceId:instance,name}]))]+")";
  await run(scene(sceneOp,"Primeira edição",0),gm);
  await run(scene(sceneOp,"Primeira edição",0),gm);
  await assert.rejects(run(scene(sceneOp,"Outro pedido",0),gm),/PT409/);
  await assert.rejects(run(scene(randomUUID(),"Gravação obsoleta",0),gm),/PT409/);
  await assert.rejects(run(scene(randomUUID(),"Sem permissão",1)),/42501/);
  for (const id of [instance,clone]) await sql("insert into public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,display_name,grid_x,grid_y,iniciativa,visible_to_players) values ("+
    [randomUUID(),mesa,mapa,"creature",id,"Clone","3","2","10","true"].map(quote)+")");
  const init=id=>"select public.inicializar_6b_instancia("+[quote(mesa),quote(id),"array[8,6,4,4,4,4]",quote(randomUUID())]+",p_resultados_iniciais=>array[8,6,4,3,2,1])";
  for(const id of [instance,clone]) await run(init(id),gm);
  const fatId=randomUUID(), changeFat=(id,version,degree,op)=>"select public.ajustar_fadiga_6b_instancia("+[quote(mesa),quote(id),version,degree,quote(op)]+")";
  const x=JSON.parse(await run(changeFat(instance,1,10,fatId),gm));
  assert.deepEqual(x.resultados,[0,4,4,3,2,1]); assert.deepEqual(x.bloqueados,[0]); assert.equal(x.fatigueAbsorbed6B,8);
  assert.equal(JSON.parse(await run(changeFat(instance,1,10,fatId),gm)).idempotentReplay,true);
  await assert.rejects(run(changeFat(instance,1,0,fatId),gm),/PT409/);
  assert.deepEqual(JSON.parse(await run(changeFat(instance,2,0,randomUUID()),gm)).bloqueados,[0]);
  assert.deepEqual(JSON.parse(await run("select public.ler_6b_instancia("+quote(mesa)+","+quote(clone)+")",gm)).bloqueados,[]);
}
main().then(()=>console.log("PASS cena, isolamento de clones e idempotência de instância")).catch(error => { console.error(error); process.exitCode = 1; });
