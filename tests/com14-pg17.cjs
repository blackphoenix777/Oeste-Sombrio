// Somente dados sintéticos. Cada chamada psql abre uma sessão independente.
const {execFileSync, spawn} = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {buildSupabaseCompatBootstrap} = require("./com13-pg17-validation.cjs");
const root = path.resolve(__dirname,"..");
const name = "os-com14-" + process.pid;
const pg = ["exec","-i",name,"psql","-XqAt","-U","postgres","-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose"];
const docker = (args,input) => execFileSync("docker",args,{input,encoding:"utf8",timeout:45000,stdio:["pipe","pipe","pipe"]}).trim();
const sql = q => docker(pg,q);
const file = f => sql(fs.readFileSync(path.join(root,f),"utf8").replace(/\r\n/g,"\n"));
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const quote = s => "'" + String(s).replaceAll("'","''") + "'";
const id = () => quote(randomUUID());
const [m,map,f,t,fo,to,gm,player,other,external] = Array.from({length:10},id);
const as = (who,cmd) => "BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub="+who+"; "+cmd+"; COMMIT;";
const read = () => JSON.parse(sql("SELECT combate_ativo FROM public.mesas WHERE id="+m));
const item = (s,token=t) => s.ordem.find(i=>quote(i.token_id)===token).action_state;
const state = () => item(read()).aimState;
const current = () => quote(read().id);
const rpc = (fn,args) => "SELECT public."+fn+"("+args.join(",")+")";
const invest = (s,operation="invest",scoped=false) => rpc("gerenciar_mira_combate",[m,quote(s.id),t,quote(operation),id(),"'arma_longa'","'w1'","'Winchester'",String(scoped)]);
const interrupt = (s,reason="narrativa",op=id()) => {
  const aim=item(s).aimState;
  return rpc("interromper_mira_xerife",[m,quote(s.id),t,quote(aim.generation),quote(aim.weaponId),op,s.versao,quote(reason)]);
};
const advance = s => rpc("gerenciar_combate",[m,"'proximo'",s.versao,"NULL","NULL",quote(s.id)]);
const turn = () => sql(as(gm,advance(read())));
const end = () => {const s=read(); sql(as(gm,rpc("gerenciar_combate",[m,"'encerrar'",s.versao,"NULL","NULL",quote(s.id)])))};
const start = () => sql(as(gm,rpc("gerenciar_combate",[m,"'iniciar'","NULL","jsonb_build_array(jsonb_build_object('token_id',"+t+"::uuid,'modo','ficha','prioridade',1),jsonb_build_object('token_id',"+to+"::uuid,'modo','ficha','prioridade',2))"])));
const aim = (op,scoped) => sql(as(player,invest(read(),op,scoped)));
function refused(fn,code) {assert.throws(fn,e=>e.stderr?.includes(code),code);}
const log = s => console.log("PASS",s);
const migration="supabase/migrations/20261127120000_com14_persistencia_interrupcao_mira.sql";
const rollback="database/com14-persistencia-mira/rollback-12-1.sql";
function fixture() {
  const inventory=[{id:"w1",name:"Winchester",group:"armas",listId:"espingardas_de_repeticao",equipped:true,storageLocation:"solto",qty:1},{id:"s1",name:"Luneta Aprimorada",group:"equipamentos",listId:"equipamentos_comuns",storageLocation:"solto",qty:1}];
  const data = v=>quote(JSON.stringify({iniciativa:String(v),inventoryItems:inventory,"pericia-atletismo-d8":true}));
  for(const [idx,user] of [gm,player,other,external].entries()){
    const email=quote("com14-"+idx+"@example.invalid");
    sql("INSERT INTO auth.users(id,email) VALUES ("+user+","+email+"); INSERT INTO public.usuarios(id,username,email) VALUES ("+user+",'p14_"+idx+"',"+email+") ON CONFLICT (id) DO NOTHING");
  }
  sql("INSERT INTO public.mesas(id,nome,codigo_convite,mestre_id,mapas,mapa_ativo_jogadores_id) VALUES ("+[m,"'QA COM14'","'QA14'",gm,"jsonb_build_array(jsonb_build_object('id',"+map+"::uuid,'slot',1,'nome','QA','grid_cols',24))",map].join(",")+"); INSERT INTO public.membros_mesa(mesa_id,usuario_id,cargo) VALUES ("+m+","+player+",'jogador'),("+m+","+other+",'jogador')");
  for(const [sheet,token,owner,n,pos] of [[f,t,player,65,2],[fo,to,other,10,3]]){
    sql("INSERT INTO public.fichas(id,mesa_id,usuario_id,nome_personagem,nivel,classe,dados) VALUES ("+[sheet,m,owner,"'QA'",4,"'Atirador'",data(n)].join(",")+"); INSERT INTO public.mesa_tokens(id,mesa_id,mapa_id,owner_type,owner_ref,owner_user_id,display_name,grid_x,grid_y,iniciativa,visible_to_players) VALUES ("+[token,m,map,"'player'",sheet,owner,"'QA'",pos,2,n,true].join(",")+")");
  }
}
function checks() {
  start(); aim("invest"); aim("invest");
  const original=state().generation;
  assert.ok(original); assert.equal(state().aimDie,"d6");turn();assert.equal(state().generation,original);
  assert.ok(!item(read(),to).aimState);turn();assert.equal(item(read()).spentActions,0);
  assert.equal(item(read()).reservedActions,0);assert.equal(state().generation,original);
  aim("invest");aim("invest");assert.equal(state().aimDie,"d10");turn();turn();aim("invest");
  assert.equal(state().aimDie,"d12");refused(()=>aim("invest"),"22023");log("turnos, rodadas, orçamento, isolamento, d6/d10/d12 e teto");
  const s=read(), req=interrupt(s), spent=item(s).spentActions;
  for(const user of [player,other,external])refused(()=>sql(as(user,req)),"42501");
  refused(()=>sql(as(gm,rpc("interromper_mira_xerife",[m,id(),t,quote(state().generation),"'w1'",id(),s.versao,"'narrativa'"]))),"PT409");
  sql(as(gm,req));sql(as(gm,req));assert.equal(state().status,"interrupted");assert.equal(item(read()).spentActions,spent);
  aim("invest");assert.notEqual(state().generation,original);sql(as(gm,req));assert.equal(state().status,"active");
  refused(()=>sql(as(gm,interrupt(s))),"PT409");log("autorização, identidade, idempotência e evento tardio");
  for(const motivo of ["ataque_sofrido","deslocamento_forcado","recarga","troca_arma","acao_incompativel","incapacitacao","perda_concentracao","narrativa","movimento"]){
    const a=read();sql(as(gm,interrupt(a,motivo)));assert.equal(state().interruptionReason,motivo);assert.equal(item(read()).spentActions,item(a).spentActions);turn();turn();aim("invest");
    log("motivo manual "+motivo);
  }
  const stable=state().generation;
  sql(as(gm,"UPDATE public.mesa_tokens SET grid_x=grid_x+1 WHERE id="+to));assert.equal(state().generation,stable);
  sql(as(player,"UPDATE public.fichas SET dados=dados||'{\"activeConditions\":[{\"nome\":\"Veneno\"},{\"nome\":\"Sangramento\"}]}' WHERE id="+f));
  assert.equal(state().status,"active");
  sql(as(gm,"UPDATE public.mesa_tokens SET grid_x=grid_x+1 WHERE id="+t));assert.equal(state().interruptionReason,"movimento");
  for(const condition of ["Paralisado","Inconsciente"]){
    aim("invest");sql(as(player,"UPDATE public.fichas SET dados=jsonb_set(dados,'{activeConditions}',"+quote(JSON.stringify([{nome:condition}]))+"::jsonb) WHERE id="+f));assert.equal(state().interruptionReason,"incapacitacao");
  }
  log("movimento efetivo, movimento inimigo, condições incapacitantes e danos sem interrupção");
  sql(as(player,"UPDATE public.fichas SET dados=jsonb_set(dados,'{activeConditions}','[]') WHERE id="+f));
  turn();turn();aim("invest");sql(as(player,"UPDATE public.fichas SET dados=jsonb_set(dados,'{inventoryItems,0,equipped}','false') WHERE id="+f));assert.equal(state().interruptionReason,"troca_arma");
  sql(as(player,"UPDATE public.fichas SET dados=jsonb_set(dados,'{inventoryItems,0,equipped}','true') WHERE id="+f));
  end(); start();assert.ok(!item(read()).aimState);end();
  sql(as(player,rpc("gerenciar_acoplamento_luneta_ficha",[f,"'install'","'s1'","'w1'",id()])));
  start();for(const die of ["d6","d8","d10","d12"]){aim("invest",true);assert.equal(state().aimDie,die);turn();turn();}
  aim("consume",true);turn();turn();assert.ok(!state());end();log("troca efetiva, fim, acoplamento, progressão aprimorada e ausência de ressurreição");
}
// A mantém a transação aberta após aplicar a primeira operação. B concorre em outra sessão.
// O coordenador solta A quando B encontra NOWAIT ou aparece esperando o lock no catálogo.
async function overlap(winner, challenger) {
  const tag = "race14_" + randomUUID().replaceAll("-","");
  function connection() {
    const proc=spawn("docker",pg,{stdio:["pipe","pipe","pipe"]});
    const run={proc,out:"",err:"",done:false};
    proc.stdout.on("data",b=>{run.out+=b});proc.stderr.on("data",b=>{run.err+=b});
    run.closed=new Promise(resolve=>proc.on("close",code=>{run.done=true;resolve(code)}));
    return run;
  }
  const a=connection(),b=connection();
  try {
    a.proc.stdin.write(winner.replace(/; COMMIT;$/,"; SELECT 'HOLD14';")+"\n");
    for(let i=0;i<150&&!a.out.includes("HOLD14")&&!a.done;i++)await sleep(40);
    assert.ok(a.out.includes("HOLD14"),a.err);
    b.proc.stdin.end("SET application_name="+quote(tag)+"; "+challenger+"\n");
    let waiting=false;
    for(let i=0;i<50&&!b.done&&!waiting;i++) {
      waiting=sql("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE application_name="+quote(tag)+" AND cardinality(pg_blocking_pids(pid))>0)")==="t";
      if(!waiting&&!b.done)await sleep(40);
    }
    assert.ok(waiting||b.done,"segunda sessão não observada");
    a.proc.stdin.end("COMMIT;\n");
    assert.equal(await a.closed,0,a.err);
    const code=await b.closed;
    if(code)assert.match(b.err,/PT409|22023|40001|55P03/,b.err);
    return {code,waiting};
  } finally {a.proc.stdin.end();b.proc.stdin.end();}
}
function transport(){
  const adapter="supabase/migrations/20261127180000_com14_conflito_versao_cliente.sql";
  const undo="database/com14-persistencia-mira/rollback-conflito-cliente.sql";
  file(adapter);
  start();const s=read();
  const obsolete=rpc("gerenciar_combate_cliente",[m,"'proximo'",s.versao-1,"NULL","NULL",quote(s.id)]);
  sql(as(gm,"DO $$ DECLARE msg text; det text; BEGIN PERFORM "+obsolete.slice(7)+";RAISE EXCEPTION 'Conflito ausente'; EXCEPTION WHEN SQLSTATE 'PGRST' THEN GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT,det=PG_EXCEPTION_DETAIL; IF (msg::jsonb->>'code',det::jsonb->>'status') IS DISTINCT FROM ('40001','409') THEN RAISE EXCEPTION 'Transporte inesperado'; END IF; END $$"));
  refused(()=>sql(as(gm,obsolete.replace("gerenciar_combate_cliente","gerenciar_combate"))),"40001");
  assert.equal(read().versao,s.versao);sql(as(gm,advance(s).replace("gerenciar_combate","gerenciar_combate_cliente")));
  end();file(undo);assert.equal(sql("SELECT to_regprocedure('public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid)') IS NULL"),"t");
  file(adapter);assert.equal(sql("SELECT has_function_privilege('anon','public.gerenciar_combate_cliente(uuid,text,bigint,jsonb,uuid,uuid)','execute')"),"f");
  log("RPC legada 40001, adaptador 409/40001, avanço legítimo, rollback e reaplicação");
}
function preservationEvents(){
  start();aim("invest");const initial=state();
  const same=()=>{const a=state();assert.equal(a.status,"active");assert.equal(a.generation,initial.generation);};
  const targetSql=invest(read()).replace(/\)$/,",p_target_token_id=>"+to+")");
  sql(as(player,targetSql));same();assert.equal(quote(state().targetTokenId),to);
  // Outra sessão materializa o snapshot, sem escrever ação ou recalcular o dado.
  const reconnect=JSON.parse(sql(as(player,rpc("obter_combate_publico",[m]))));
  assert.equal(item(reconnect.combate).aimState.aimDie,"d6");
  for(const nome of ["Veneno","Sangramento"]){
    const d={activeConditions:[{nome}],damagedChambers:[nome==="Veneno"?1:2]};
    sql(as(player,"UPDATE public.fichas SET dados=dados||"+quote(JSON.stringify(d))+"::jsonb WHERE id="+f));same();
  }
  const unchanged=sql(as(external,"UPDATE public.mesa_tokens SET grid_x=grid_x+1 WHERE id="+t+" RETURNING id"));
  assert.equal(unchanged,"");same();
  sql(as(gm,"UPDATE public.mesa_tokens SET grid_x=grid_x WHERE id="+t));same();
  // Cada descrição abaixo usa a decisão manual do Xerife. A identidade da geração é conferida em cada caso.
  for(const [label,reason] of [["ataque válido que errou","ataque_sofrido"],["ataque com outra arma","acao_incompativel"],["tônico","acao_incompativel"],["elixir","acao_incompativel"]]){
    const s=read();sql(as(gm,interrupt(s,reason)));assert.equal(state().interruptionReason,reason);
    assert.equal(item(read()).spentActions,item(s).spentActions);turn();turn();aim("invest");log(label);
  }
  end();log("alvo opcional e seleção, reconexão, dano de veneno e sangramento, movimento recusado e sem deslocamento");
}
function integratedRegressions(){
  // Esta ficha vinculada já foi criada e acoplada pela RPC durante checks().
  const before=JSON.parse(sql("SELECT dados FROM public.fichas WHERE id="+f));
  const legacy=JSON.parse(JSON.stringify(before));
  delete legacy._scopeBindingAudit;delete legacy._scopeBindingOps;
  const storedFields=["id","name","qty","group","listId","equipped","storageLocation","attrs","upgraded","originalAttrs"];
  legacy.inventoryItems = legacy.inventoryItems.map(entry => Object.fromEntries(
    storedFields.filter(key => Object.hasOwn(entry,key)).map(key => [key,entry[key]])
  ));
  sql(as(player,"UPDATE public.fichas SET dados="+quote(JSON.stringify(legacy))+" WHERE id="+f));
  const after=JSON.parse(sql("SELECT dados FROM public.fichas WHERE id="+f));
  assert.deepEqual(after.inventoryItems,before.inventoryItems);
  assert.deepEqual(after._scopeBindingOps,before._scopeBindingOps);
  assert.equal(sql("SELECT has_schema_privilege('authenticated','com13_integridade','usage')"),"f");
  const res=JSON.parse(sql(as(gm,rpc("ler_6b_xerife",[m,"'aberto'"]))));
  assert.ok(Array.isArray(res.dados));log("salvamento legado, vínculo 1:1, recibos privados e leitura Xerife 6B");
  sql(as(player,"UPDATE public.fichas SET mesa_id=NULL WHERE id="+f));
  start();aim("invest",true);
  const expected=state().generation;
  sql(as(gm,"DELETE FROM public.membros_mesa WHERE mesa_id="+m+" AND usuario_id="+player));
  refused(()=>sql(as(player,"DELETE FROM public.fichas WHERE id="+f)),"22023");
  refused(()=>sql(as(player,invest(read(),"invest",true))),"42501");
  assert.equal(state().generation,expected);
  end();sql("INSERT INTO public.membros_mesa(mesa_id,usuario_id,cargo) VALUES ("+m+","+player+",'jogador')");
  log("ex-participante e proteção M6 sobre a ficha pessoal");
}
function transactionalEvents(){
  start();aim("invest",true);
  const action=(operation,type,resId)=>rpc("gerenciar_acao_combate",[m,current(),t,quote(operation),id(),quote(type),"NULL",resId?quote(resId):"NULL"]);
  const reserved=type=>JSON.parse(sql(as(player,action("reserve",type)))).result.reservationId;
  const original=state().generation;
  const declared=reserved("atacar");sql(as(player,action("cancel","atacar",declared)));
  assert.equal(state().generation,original);assert.equal(state().status,"active");
  const reload=reserved("recarregar");assert.equal(state().status,"active");
  sql(as(player,action("commit","recarregar",reload)));assert.equal(state().interruptionReason,"recarga");
  turn();turn();aim("invest",true);
  const reaction=(operation,opp)=>"SELECT public.gerenciar_reacao_combate(p_mesa_id=>"+m+",p_combate_id=>"+current()+",p_token_id=>"+t+",p_operacao=>"+quote(operation)+",p_op_id=>"+id()+",p_action_type=>'ataque_oportunidade',p_target_token_id=>"+to+",p_reach_meters=>1.5,p_passive_skill_confirmed=>true,p_range_confirmed=>true"+(opp?",p_opportunity_id=>"+quote(opp):"")+")";
  const open=()=>JSON.parse(sql(as(gm,reaction("open_opportunity")))).result.opportunityId;
  let opp=open();assert.equal(state().status,"active");sql(as(gm,reaction("close_opportunity",opp)));assert.equal(state().status,"active");
  opp=open();sql(as(player,reaction("execute_opportunity_reaction",opp)));assert.equal(state().interruptionReason,"oportunidade_corpo_a_corpo");
  turn();turn();aim("invest",true);
  const snapshot=read(),a=item(snapshot).aimState;
  const call="SELECT com14.interromper("+[m,quote(snapshot.id),t,quote(a.generation),quote(a.weaponId),id(),snapshot.versao,"'ataque_sofrido'","'resolucao_servidor'"].join(",")+")";
  assert.equal(sql("SELECT has_schema_privilege('authenticated','com14','usage') OR has_table_privilege('authenticated','com14.interrupcoes','select')"),"f");
  refused(()=>sql(as(player,call)),"42501");sql("BEGIN;"+call+";ROLLBACK");assert.equal(state().status,"active");sql(call);assert.equal(state().status,"interrupted");
  log("declaração cancelada, recarga confirmada, oportunidade aberta/recusada/executada e núcleo transacional COM-18");
  end();
}
async function disputes() {
  for(const kind of ["consumo","investimento","rodada","duplicada","nova_mira","encerrar"]){
    for(const reverse of [false,true]){
      start();aim("invest",true);
      let s=read(); const request=interrupt(s), gmReq=as(gm,request);
      let first=gmReq,second;
      if(kind==="consumo")second=as(player,invest(s,"consume",true));
      if(kind==="investimento")second=as(player,invest(s,"invest",true));
      if(kind==="duplicada")second=gmReq;
      if(kind==="rodada"){
        turn();s=read();
        // Na última posição da rodada é o outro combatente quem pode investir.
        first=as(other,invest(s,"invest",false).replace(t,to));
        second=as(gm,advance(s));
      }
      if(kind==="nova_mira"){
        // O investimento novo sucede o consumo legítimo da geração antiga.
        aim("consume",true);first=gmReq;second=as(player,invest(read(),"invest",true));
      }
      if(kind==="encerrar")second=as(gm,rpc("gerenciar_combate",[m,"'encerrar'",s.versao,"NULL","NULL",quote(s.id)]));
      // A ordem em que o evento obsoleto perde é observada após o primeiro fim/consumo.
      if(kind==="nova_mira"&&!reverse){
        const observed=as(gm,"SELECT id FROM public.mesas WHERE id="+m+" FOR UPDATE; DO $$ BEGIN PERFORM "+request.slice(7)+"; RAISE EXCEPTION 'Evento antigo aceito'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END $$");
        await overlap(observed,second);
        if(state().status==="consumed")sql(second);
      }else{
        const result=await overlap(reverse?second:first,reverse?first:second);
        if(kind==="consumo")assert.equal(state().status,reverse?"consumed":"interrupted");
        if(kind==="investimento"){
          const v=state();assert.ok(v.status==="interrupted"||v.status==="active");
          if(reverse){assert.equal(v.generation,item(s).aimState.generation);assert.equal(v.actionsInvested,2);}
          else if(v.status==="active")assert.notEqual(v.generation,item(s).aimState.generation);
        }
        if(kind==="rodada"){assert.equal(state().generation,item(s).aimState.generation);if(reverse)assert.equal(read().round,s.round+1);}
        if(kind==="duplicada"){assert.equal(state().status,"interrupted");assert.equal(read().versao,s.versao+1);}
        if(kind==="encerrar"&&reverse){assert.equal(sql("SELECT combate_ativo IS NULL FROM public.mesas WHERE id="+m),"t");}
        console.log("  ",kind,reverse?"B/A":"A/B",result.waiting?"espera observada":"segunda sessão respondeu com A aberta");
      }
      if(kind==="nova_mira"){assert.equal(state().status,"active");assert.notEqual(state().generation,item(s).aimState.generation);}
      if(sql("SELECT combate_ativo IS NOT NULL FROM public.mesas WHERE id="+m)==="t")end();
    }
    log("concorrência "+kind);
  }
}
async function main(){
  docker(["run","--rm","-d","--network","none","--name",name,"--tmpfs","/var/lib/postgresql/data","-e","POSTGRES_HOST_AUTH_METHOD=trust","postgres:17","-c","listen_addresses="]);
  try {
    for(let i=0;i<60;i++){try{sql("SELECT 1");break}catch{await sleep(250)}}
    assert.match(sql("SHOW server_version"),/^17\./);sql(buildSupabaseCompatBootstrap());
    file("database/homologacao-com05-com08/00-schema-base-homologacao.sql");
    sql("GRANT SELECT,INSERT,UPDATE,DELETE ON public.fichas,public.mesa_tokens,public.membros_mesa,public.eventos_mesa,public.usuarios TO authenticated; GRANT SELECT,UPDATE ON public.mesas TO authenticated; GRANT SELECT ON public.mesa_token_status,public.mesa_combate_sinais,public.mesa_mapa_sinais TO authenticated");
    const versions=["20261116210603","20261117151310","20261118101800","20261118153000","20261119120000","20261119170000","20261119200000","20261119203000","20261119210000","20261124200000","20261125120000"];
    for(const v of versions){const dir="supabase/migrations";file(dir+"/"+fs.readdirSync(path.join(root,dir)).find(x=>x.startsWith(v)));}
    const defs="SELECT md5(string_agg(prosrc,E'\\n' ORDER BY oid)) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN ('gerenciar_mira_combate','gerenciar_combate','gerenciar_acao_combate','gerenciar_reacao_combate')";
    const baseline=sql(defs);file(migration);fixture();transport();
    if(process.argv.includes("--transporte")) return;
    preservationEvents();
    if(process.argv.includes("--preservacao")) return;
    checks();transactionalEvents();integratedRegressions();await disputes();
    const n=sql("SELECT count(*) FROM com14.interrupcoes");assert.ok(Number(n)>0);
    file(rollback);assert.equal(sql(defs),baseline);assert.equal(sql("SELECT count(*) FROM com14_recuperacao.interrupcoes"),n);
    file(migration);assert.equal(sql("SELECT count(*) FROM com14.interrupcoes"),n);
    start();aim("invest",true);sql(as(gm,interrupt(read())));assert.equal(state().status,"interrupted");end();
    log("rollback, recibos, reaplicação e nova interrupção");
  } finally {docker(["rm","-f",name]);}
}
main().catch(e=>{console.error(e.stderr||e.stack);process.exitCode=1});
