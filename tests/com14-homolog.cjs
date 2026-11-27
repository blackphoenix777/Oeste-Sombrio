// Executar somente após migração e recuperação verificadas. Credenciais entram pelo ambiente.
const { createClient } = require("@supabase/supabase-js");
const { randomBytes, randomUUID: uuid } = require("node:crypto");
const assert = require("node:assert/strict");
const project = "igyupxczhczidfgtjiws";
const url = "https://" + project + ".supabase.co";
assert.equal(process.env.COM14_QA_PROJECT, project);
const pub = process.env.QA_PUB, secret = process.env.QA_ADMIN_KEY;
assert.ok(pub?.startsWith("sb_publishable_") && secret?.startsWith("sb_secret_"));
const client = key => createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
const admin = client(secret).auth.admin;
const uid = uuid();
const accounts = [], rooms = [], sheets = [], channels = [];
const pass = label => console.log("PASS",label);
const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function get(q){const {data,error}=await q;if(error)throw new Error((error.code||error.status)+" "+error.message);return data;}
async function deny(q,code){const {error}=await q;assert.equal(error?.code,code);}
async function user(label) {
  const password=randomBytes(32).toString("base64url"),email="qa-com14-"+uid+"-"+label+"@example.invalid";
  const username="qa14_"+uid.slice(0,8)+"_"+label;
  const {user:u}=await get(admin.createUser({email,password,email_confirm:true,user_metadata:{username},app_metadata:{qa_run:uid}}));
  const row={id:u.id,email,password,c:client(pub)};accounts.push(row);
  const login=await get(row.c.auth.signInWithPassword({email,password}));
  assert.equal(login.user.id,u.id);assert.equal(login.user.role,"authenticated");return row;
}
async function room(g){
  const r={g,id:uuid(),map:uuid(),code:uuid().replaceAll("-","").slice(0,12).toUpperCase()};rooms.push(r);
  await get(g.c.from("mesas").insert({id:r.id,nome:"QA COM14 "+uid,mestre_id:g.id,codigo_convite:r.code,mapas:[{id:r.map,nome:"QA",slot:1,grid_cols:24}],mapa_ativo_jogadores_id:r.map}).select("id").single());return r;
}
const status=async(c,r)=>(await get(c.rpc("obter_combate_publico",{p_mesa_id:r.id}))).combate;
const op=(c,r,state,act)=>c.rpc("gerenciar_combate_cliente",{p_mesa_id:r.id,p_combate_id:state.id,p_versao:state.versao,p_acao:act});
async function watch(w,r){
  const received=[];
  await w.c.realtime.setAuth((await w.c.auth.getSession()).data.session.access_token);
  const ch=w.c.channel("com14-"+uuid()).on("postgres_changes",{event:"*",schema:"public",table:"mesa_combate_sinais",filter:"mesa_id=eq."+r.id},v=>received.push(v.new?.revisao));
  channels.push({c:w.c,ch});
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("Assinatura PostgreSQL não confirmada")),18000);
    ch.on("system",{},v=>{if(v.status==="ok"&&String(v.message).includes("PostgreSQL")){clearTimeout(timeout);resolve()}}).subscribe(s=>{if(s==="CHANNEL_ERROR"||s==="TIMED_OUT"){clearTimeout(timeout);reject(Error(s))}});
  });
  return {ch,received};
}
async function run(){
  const g=await user("xerife"),a=await user("titular"),b=await user("outra");const r=await room(g);await room(b);
  await get(a.c.rpc("entrar_na_mesa_por_codigo",{p_codigo:r.code}));
  const f=uuid(),t=uuid();sheets.push({id:f,owner:a});
  const inventory=[{id:"w1",name:"Winchester",qty:1,group:"armas",equipped:true,listId:"espingardas_de_repeticao",storageLocation:"solto"},{id:"s1",name:"Luneta Aprimorada",qty:1,group:"equipamentos",listId:"equipamentos_comuns",storageLocation:"solto"}];
  await get(a.c.from("fichas").insert({id:f,nome_personagem:"QA "+uid,nivel:4,classe:"Atirador",usuario_id:a.id,mesa_id:null,dados:{nome:"QA",iniciativa:"65",inventoryItems:inventory}}).select("id").single());
  await get(g.c.from("mesa_tokens").insert({id:t,mesa_id:r.id,mapa_id:r.map,owner_type:"player",owner_ref:f,owner_user_id:a.id,display_name:"QA",grid_x:2,grid_y:2,visible_to_players:true,iniciativa:65}).select("id").single());
  const start=()=>get(g.c.rpc("gerenciar_combate",{p_mesa_id:r.id,p_acao:"iniciar",p_participantes:[{token_id:t,modo:"ficha",prioridade:1}]}));
  let scoped=false;
  const aim=(s,operation="invest")=>a.c.rpc("gerenciar_mira_combate",{p_mesa_id:r.id,p_combate_id:s.id,p_token_id:t,p_operacao:operation,p_op_id:uuid(),p_weapon_category:"arma_longa",p_weapon_id:"w1",p_weapon_name:"Winchester",p_has_scope:scoped});
  const act=s=>s.ordem.find(row=>row.token_id===t).action_state;
  const interrupt=(w,s,reason="ataque_sofrido",key=uuid())=>w.c.rpc("interromper_mira_xerife",{p_mesa:r.id,p_combate:s.id,p_token:t,p_geracao:act(s).aimState.generation,p_arma:"w1",p_operacao:key,p_versao:s.versao,p_motivo:reason});
  const read=()=>status(g.c,r), next=async()=>get(op(g.c,r,await read(),"proximo")), end=async()=>get(op(g.c,r,await read(),"encerrar"));
  if(process.argv.includes("--desktop")){
    await start();await get(aim(await read()));await next();await get(aim(await read()));
    await require("./com14-tauri-homolog.cjs")({pub,email:g.email,password:g.password,actor:g.id,room:r.id,token:t});
    assert.equal(act(await status(a.c,r)).aimState.status,"interrupted");await end();return;
  }
  if(!process.argv.includes("--disputas")){
  const member=await watch(a,r),outside=await watch(b,r);
  await start();
  for(const die of ["d4","d6","d8","d10","d12"]){await get(aim(await read()));assert.equal(act(await read()).aimState.aimDie,die);await next();assert.equal(act(await read()).spentActions,0);}
  pass("persistência normal por cinco rodadas e teto");
  const s=await read();const key=uuid(),gen=act(s).aimState.generation;
  await deny(interrupt(a,s),"42501");await deny(interrupt(b,s),"42501");
  const err=await op(g.c,r,{...s,versao:s.versao-1},"proximo");assert.equal(err.error?.code,"40001");pass("40001 real, autorização de Xerife e isolamento entre mesas");
  await get(interrupt(g,s,"ataque_sofrido",key));await get(interrupt(g,s,"ataque_sofrido",key));
  assert.equal(act(await status(a.c,r)).aimState.interruptionReason,"ataque_sofrido");
  await get(aim(await read()));assert.notEqual(act(await read()).aimState.generation,gen);await deny(interrupt(g,s),"PT409");
  await get(g.c.from("mesa_tokens").update({grid_x:3}).eq("id",t).select("id").single());assert.equal(act(await read()).aimState.interruptionReason,"movimento");
  await deny(a.c.schema("com14").from("interrupcoes").select("operacao").limit(0),"PGRST106");
  await a.c.removeChannel(member.ch);await a.c.realtime.disconnect();
  const fresh={c:client(pub)};
  await get(fresh.c.auth.signInWithPassword({email:a.email,password:a.password}));
  const again=await watch(fresh,r);await next();
  for(let i=0;i<30&&!again.received.length;i++)await sleep(150);
  assert.ok(again.received.length&&member.received.length);assert.equal(outside.received.length,0);assert.equal(act(await status(fresh.c,r)).aimState?.status??"idle","idle");
  pass("interrupção, idempotência, movimento, reconexão e Realtime restrito");
  await end();
  }
  await get(a.c.rpc("gerenciar_acoplamento_luneta_ficha",{p_ficha_id:f,p_operacao:"install",p_scope_item_id:"s1",p_weapon_item_id:"w1",p_op_id:uuid()}));scoped=true;
  await start();for(const die of ["d6","d8","d10","d12"]){await get(aim(await read()));assert.equal(act(await read()).aimState.aimDie,die);await next();}await end();pass("luneta aprimorada entre rodadas");
  for(const kind of ["consumo","investimento","rodada","duplicada","nova_mira","encerrar"]){
    for(const reverse of [false,true]){
      await start();await get(aim(await read()));await next();const s=await read();const opId=uuid(),old=act(s).aimState.generation;
      assert.ok(act(s).initialBudget>act(s).spentActions,"pré-condição de ação disponível");
      if(kind==="nova_mira")await get(aim(s,"consume"));
      const left=()=>kind==="rodada"?aim(s):interrupt(g,s,"narrativa",opId);
      const right=()=>kind==="consumo"?aim(s,"consume"):kind==="investimento"||kind==="nova_mira"?aim(s):kind==="duplicada"?interrupt(g,s,"narrativa",opId):op(g.c,r,s,kind==="encerrar"?"encerrar":"proximo");
      const order=reverse?[right,left]:[left,right];
      const results=await Promise.all(order.map(send=>Promise.resolve(send())));
      assert.ok(results.some(v=>!v.error),kind+" "+results.map(v=>v.error?.code+" "+v.error?.message).join("/"));for(const res of results)if(res.error)assert.ok(["PT409","22023","40001","55P03"].includes(res.error.code),res.error.code);
      const fin=await read();
      if(kind==="nova_mira"){assert.equal(act(fin).aimState.status,"active");assert.notEqual(act(fin).aimState.generation,old);}
      if(kind==="duplicada"){assert.equal(fin.versao,s.versao+1);assert.equal(act(fin).aimState.status,"interrupted");}
      if(kind==="consumo")assert.ok(["consumed","interrupted"].includes(act(fin).aimState.status));
      if(kind==="investimento"&&act(fin).aimState.status==="active")assert.equal(act(fin).aimState.actionsInvested,act(fin).aimState.generation===old?2:1);
      if(kind==="rodada"){assert.equal(act(fin).aimState.generation,old);assert.ok(fin.round===s.round||fin.round===s.round+1);}
      if(fin){if(kind==="encerrar")assert.equal(act(fin).aimState.status,"interrupted");await end();}
      console.log("PASS disputa",kind,reverse?"B/A":"A/B",results.map(v=>v.error?.code??v.status).join("/"));
    }
  }
  await start();await get(aim(await read()));const s=await read();await get(g.c.from("membros_mesa").delete().eq("mesa_id",r.id).eq("usuario_id",a.id).select("id").single());
  await deny(interrupt(a,s),"42501");await deny(a.c.from("fichas").delete().eq("id",f),"22023");await end();pass("M6 e sessão de ex-participante");
}
async function clean(){
  for(const {c,ch} of channels){await c.removeChannel(ch);await c.realtime.disconnect();}
  for(const r of rooms){const row=await get(r.g.c.from("mesas").select("id,nome,mestre_id,combate_ativo").eq("id",r.id).maybeSingle());if(!row)continue;assert.equal(row.nome,"QA COM14 "+uid);assert.equal(row.mestre_id,r.g.id);if(row.combate_ativo)await get(op(r.g.c,r,row.combate_ativo,"encerrar"));}
  for(const {id,owner} of sheets){
    for(let attempt=0;;attempt++){
      const r=await owner.c.from("fichas").delete().eq("id",id).eq("usuario_id",owner.id);
      if(!r.error)break;
      if(r.error.code!=="PT409"||attempt>=3)throw Error(r.error.code+" "+r.error.message);
      await sleep(600*(attempt+1));
    }
  }
  for(const r of rooms)await get(r.g.c.from("mesas").delete().eq("id",r.id).eq("mestre_id",r.g.id));
  for(const w of accounts){w.c.realtime.disconnect();await get(w.c.auth.signOut({scope:"global"}));const {user:u}=await get(admin.getUserById(w.id));assert.equal(u.app_metadata.qa_run,uid);assert.equal(u.email,w.email);await get(admin.deleteUser(w.id));}
  console.log("Limpeza confirmada",accounts.length,"contas",rooms.length,"mesas",sheets.length,"fichas");
}
console.log("Rodada sintética",uid);
run().catch(e=>{console.error("Validação:",e.message);process.exitCode=1}).finally(clean).catch(e=>{
  console.error("Limpeza:",e.message);for(const w of accounts)w.c.realtime.disconnect();process.exitCode=1;
});
