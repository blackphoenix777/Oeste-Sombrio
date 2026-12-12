// Exige as propostas revisadas já instaladas no mesmo laboratório isolado do BL-COM-03.
const assert=require("node:assert/strict");
const {randomUUID}=require("node:crypto");
const {spawn}=require("node:child_process");
const {query,args}=require("./bl-com03-postgres.cjs");
const {seed,room,map,gm,player,other,extern,sheet,pc,tokenNpc,hit,crit,miss,fumble,hitTwo,q,j,as,check,refuse}=require("./com19-confirmacao-pg17.cjs");
const R=q(room), admin="reset role;", fresh=randomUUID(), op=randomUUID(), conf=randomUUID();
const list="public.listar_consequencias_ataque("+R+")";
const get=id=>"(public.historico_ataques("+R+","+q(id)+")#>'{itens,0}')";
const intervene=(id,rev,type,uuid=op,reason="Evidência privada")=>"public.intervir_ataque("+[R,q(id),q(uuid),rev,q(type),q(reason),"'Aviso autorizado'"]+")";
const wound=(rev=0)=>"public.confirmar_consequencia_ataque("+[R,q(fresh),q(conf),"'ficha'",0,0,rev]+")";
const copy=(id,model)=>"insert into com13_integridade.ataques_confirmados(mesa,operacao,ator,defensor_uid,pedido,resultado) select mesa,"+
  q(id)+",ator,defensor_uid,pedido,resultado from com13_integridade.ataques_confirmados where mesa="+R+" and operacao="+q(model)+";";
const setup=seed+"insert into com13_integridade.mesas_com20 values("+R+");"+copy(fresh,crit);
const count="(select count(*) from com13_integridade.intervencoes where mesa="+R+")";
const tests=[];
const scenario=(...s)=>tests.push("savepoint exemplo;",...s,"rollback to exemplo;release exemplo;");
const reconcile=id=>"public.reconciliar_pedido_painel("+R+","+q(id)+")";
scenario(as(player),refuse(reconcile(op),"42501"),as(gm),
  check(reconcile(op)+"->>'confirmado'='false'","pedido ausente encerrado"),
  refuse(intervene(fresh,0,"anotar"),"PT409"),admin,check(count+"=0","entrega atrasada sem efeito"));
scenario(as(gm),"select "+intervene(fresh,0,"anotar")+";",
  check(reconcile(op)+"->>'confirmado'='true'","resposta perdida recuperada"),
  check(reconcile(op)+"->>'confirmado'='true'","reconciliação repetida"),admin,check(count+"=1","evento único"));
scenario(as(player),refuse(intervene(fresh,0,"cancelar"),"42501"),refuse("public.historico_intervencoes("+R+","+q(hit)+")","42501"),
  as(extern),refuse(get(hit),"42501"),as(gm),refuse(intervene(fresh,0,"editar_total"),"PT409"),refuse(intervene(fresh,0,"anotar",op,"  \t "),"22023"),
  admin,"update public.mesas set mestre_id="+q(other)+" where id="+R+";",as(gm),refuse(intervene(fresh,0,"cancelar"),"42501"));
scenario(as(gm),check(get(hit)+"->>'estado'='conciliar'","legado ambíguo"),"select "+intervene(hit,0,"reconhecer_tratada")+";",
  "select "+intervene(hitTwo,0,"reconhecer_pendente",randomUUID())+";",as(player),
  check("not exists(select from jsonb_array_elements("+list+"->'itens') x where x->>'resolucao'="+q(hit)+")","tratado fora da fila"),
  check(get(hitTwo)+"->>'estado'='pendente'","reconciliação documentada"));
scenario(as(gm),"select "+intervene(fresh,0,"corrigir")+";select "+intervene(fresh,0,"corrigir")+";",
  refuse(intervene(fresh,0,"cancelar"),"PT409"),as(player),refuse(wound(),"PT409"),
  check("position('Evidência privada' in "+get(fresh)+"::text)=0 and "+get(fresh)+"->>'aviso'='Aviso autorizado'","sigilo"),
  "select "+wound(1)+";",as(gm),refuse(intervene(fresh,2,"cancelar",randomUUID()),"PT409"),
  "select "+intervene(fresh,2,"anotar",randomUUID())+";",as(player),"select "+wound(1)+";",
  check(get(fresh)+"->>'estado'='confirmada' and "+get(fresh)+"->>'criticoPendente'='true'","crítico e replay"));
scenario("create temp table original as select resultado from com13_integridade.ataques_confirmados where operacao="+q(fresh)+";",
  as(gm),"select "+intervene(fresh,0,"cancelar")+";",as(player),refuse(wound(),"PT409"),
  check(get(fresh)+"->>'estado'='cancelada'","cancelamento visível"),admin,
  check("(select resultado from original)=(select resultado from com13_integridade.ataques_confirmados where operacao="+q(fresh)+")","resultado e custos"));
scenario(as(gm),"select "+intervene(fumble,0,"anotar")+";",check(get(fumble)+"->>'classificacao'='falha_critica' and "+get(fumble)+"->>'estado'='sem_dano' and "+get(fumble)+"->>'criticoPendente'='true'","falha crítica sem efeito"),
  admin,check("not exists(select from com13_integridade.ferimentos_ataque where mesa="+R+")","sem ferimento automático"));
scenario("create function pg_temp.falhar() returns trigger language plpgsql as $$begin raise exception 'falha no sinal' using errcode='P7020';end$$;",
  "create trigger falha_sinal before insert or update on public.mesa_combate_sinais for each row execute function pg_temp.falhar();",
  as(gm),refuse(intervene(fresh,0,"cancelar"),"P7020"),admin,check(count+"=0","rollback do evento"));
scenario("insert into com13_integridade.ataques_confirmados(mesa,operacao,ator,defensor_uid,pedido,resultado,confirmado_em) "+
  "select mesa,gen_random_uuid(),ator,defensor_uid,pedido,resultado,'2026-01-01'::timestamptz from com13_integridade.ataques_confirmados,generate_series(1,220) where operacao="+q(fresh)+";",
  as(player),check("jsonb_array_length("+list+"->'itens')=221","pendência antiga em mesa grande"),
  "create temp table pagina_fila as select public.listar_consequencias_ataque("+R+",null,null,17) p;",
  check("(select (p->>'total')::int=221 and (p->>'aConfirmar')::int=221 and jsonb_array_length(p->'itens')=17 and (p->>'mais')::boolean from pagina_fila)","contagem independente da página"),
  "create temp table fila_seguinte as select public.listar_consequencias_ataque("+R+",(p#>>'{itens,16,momento}')::timestamptz,(p#>>'{itens,16,resolucao}')::uuid,17) p from pagina_fila;",
  check("(select jsonb_array_length(p->'itens')=17 from fila_seguinte) and not exists(select v->>'resolucao' from pagina_fila,jsonb_array_elements(p->'itens') v intersect select v->>'resolucao' from fila_seguinte,jsonb_array_elements(p->'itens') v)","cursor da fila sem repetição"),
  "create temp table primeira as select public.historico_ataques("+R+",p_limite=>17) p;",
  "create temp table segunda as select public.historico_ataques("+R+",p_limite=>17,p_antes=>(p#>>'{itens,16,momento}')::timestamptz,p_desempate=>(p#>>'{itens,16,resolucao}')::uuid) p from primeira;",
  check("(select jsonb_array_length(p->'itens')=17 from segunda) and not exists(select x->>'resolucao' from primeira,jsonb_array_elements(p->'itens') x intersect select x->>'resolucao' from segunda,jsonb_array_elements(p->'itens') x)","cursor sem repetição"));
tests.push(check("not has_table_privilege('authenticated','com13_integridade.intervencoes','SELECT') and not exists(select from pg_publication_tables where schemaname='com13_integridade' and tablename in ('intervencoes','intencoes_reacao'))","privacidade"));

const intent=randomUUID(), result=randomUUID(), req="reacao-"+randomUUID();
const C="(select combate_ativo from public.mesas where id="+R+")";
const cv="("+C+"->>'versao')::bigint", cid="("+C+"->>'id')::uuid";
const actor="(select e from jsonb_array_elements("+C+"->'ordem') e where e->>'token_id'="+q(pc)+")";
const av="("+actor+"#>>'{action_state,version}')::bigint";
const approval="public.aprovar_reacao_ataque("+[R,cid,q(map),1,q(pc),q(tokenNpc),q(req),q(intent),cv,av]+")";
const initiate=[
  as(gm),"select public.salvar_cena_6b("+[R,q(map),0,q(randomUUID()),"(select jsonb_set(cena_ativa,'{0,data,defesa}','\"1\"') from public.mesas where id="+R+")", "null","null"]+");",
  admin,"update public.mesa_tokens set iniciativa=35,visible_to_players=true where id="+q(tokenNpc)+";",as(gm),
  "select public.gerenciar_combate("+R+",'iniciar',null,"+j([{token_id:tokenNpc,modo:"ficha",prioridade:1},{token_id:pc,modo:"ficha",prioridade:2}])+");",
  "create temp table id_combate as select "+cid+" id;grant select on id_combate to authenticated;",
  as(player),"select public.gerenciar_reacao_combate("+[R,"(select id from id_combate)",q(pc),"'request_early_reaction'",q(randomUUID())]+",p_request_id=>"+q(req)+");",
  as(gm),"create temp table contexto as select "+cid+" combate,"+cv+" vc,"+av+" va;grant select on contexto to authenticated;"];
// O jogador lê somente pela projeção pública. Capturar as versões do pedido de ataque na fixture como administrador.
const approveStable=approval.replace(cv,"(select vc from contexto)").replace(av,"(select va from contexto)").replace(cid,"(select combate from contexto)");
const prepare="create temp table pedido as select "+j({mapa:map,rodada:1,atacante:pc,alvo:tokenNpc,ficha:sheet,
  instancia:require("./com19-confirmacao-pg17.cjs").npc,intencao:intent,arma:"__unarmed__",modalidade:"corpo_a_corpo",indices:[1],versao6B:0,
  posicoes:[0,2,1,2],linhaDeVisao:false})+"||jsonb_build_object('combate',"+cid+",'versaoCombate',"+cv+",'versaoAcao',"+av+") p;grant select on pedido to authenticated;";
const resolve=(uuid)=>"public.resolver_ataque("+[R,q(uuid),"(select p from pedido)"]+")";
scenario(...initiate,check(reconcile(intent)+"->>'confirmado'='false'","aprovação ausente encerrada"),refuse(approveStable,"PT409"),
  admin,check("not exists(select from com13_integridade.intencoes_reacao where mesa="+R+")","aprovação tardia sem débito"));
scenario(...initiate,"select "+approveStable+";",check(reconcile(intent)+"->>'confirmado'='true'","aprovação recuperável sem novo débito"));
scenario(...initiate,"select "+approveStable+"; select "+approveStable+";",admin,prepare,as(player),
  "select "+resolve(result)+";select "+resolve(result)+";",refuse(resolve(randomUUID()),"PT409"),admin,
  check("("+actor+"#>>'{action_state,spentActions}')::int=1 and (select resolucao from com13_integridade.intencoes_reacao where intencao="+q(intent)+")="+q(result)+"::uuid","um débito e uma resolução"));
scenario(...initiate,"select public.gerenciar_reacao_combate("+[R,cid,q(pc),"'approve_early_reaction'",q(randomUUID())]+",p_request_id=>"+q(req)+");",
  refuse(approveStable,"PT409"),admin,check("not exists(select from com13_integridade.intencoes_reacao where mesa="+R+")","aprovação histórica ambígua"));
if(!process.argv.includes("--com21")) scenario(...initiate,"select "+approveStable+";",admin,prepare,as(gm),"select public.gerenciar_combate("+R+",'encerrar',"+cv+",p_combate_id=>"+cid+");",
  as(player),refuse(resolve(result),"PT409"));

if (process.argv.includes("--com21")) {
  scenario("delete from com13_integridade.ataques_confirmados where mesa="+R+";",...initiate,"select "+approveStable+";",as(gm),
    refuse("public.gerenciar_combate("+R+",'encerrar',"+cv+",p_combate_id=>"+cid+")","PT409"),admin,
    "do $$begin delete from com13_integridade.mesas_com20 where mesa="+R+";raise exception 'Saída com débito';exception when sqlstate 'PT409' then null;end$$;",
    check("exists(select from com13_integridade.intencoes_reacao where intencao="+q(intent)+" and resolucao is null)","Débito pendente preservado"));
  scenario(...initiate,"select "+approveStable+";",refuse(intervene(fresh,0,"anotar",intent),"PT409"),
    admin,check(count+"=0","aprovação não pode identificar uma intervenção"));
  scenario(...initiate,"select "+intervene(fresh,0,"anotar",intent)+";",refuse(approveStable,"PT409"),
    admin,check("not exists(select from com13_integridade.intencoes_reacao where mesa="+R+")","colisão reverte aprovação"));
  scenario(...initiate,"select "+approveStable+";",admin,prepare,
    "create function pg_temp.recusar_sinal() returns trigger language plpgsql as $$begin raise exception 'sinal indisponível' using errcode='P7021';end$$;",
    "create trigger falha_sinal_pago before insert or update on public.mesa_combate_sinais for each row execute function pg_temp.recusar_sinal();",
    as(player),refuse(resolve(result),"P7021"),admin,
    check("exists(select from com13_integridade.intencoes_reacao where intencao="+q(intent)+" and resolucao is null) and not exists(select from com13_integridade.ataques_confirmados where operacao="+q(result)+")","falha no sinal preserva a intenção paga"),
    check("("+actor+"#>>'{action_state,spentActions}')::int=1","aprovação anterior continua debitada uma vez"));
}

function worker(user,expr) {
  return new Promise((resolve,reject)=>{
    const child=spawn("docker",args,{windowsHide:true});let err="";child.stdout.resume();child.stderr.on("data",b=>err+=b);
    child.on("error",reject);child.on("close",code=>resolve({code,err}));child.stdin.end("begin;"+as(user)+"select "+expr+";commit;");
  });
}
async function race() {
  for(const type of ["cancelar","corrigir","duas intervenções"]) {
    query("begin;"+setup+"commit;");
    try {
      const pair=type==="duas intervenções"?[[gm,intervene(fresh,0,"corrigir")],[gm,intervene(fresh,0,"cancelar",randomUUID())]]:
        [[player,wound()],[gm,intervene(fresh,0,type)]];
      const results=await Promise.all(pair.map(([u,e])=>worker(u,e)));
      assert.equal(results.filter(x=>x.code===0).length,1,JSON.stringify(results));assert.match(results.find(x=>x.code!==0).err,/PT409/);
      assert.equal(query("select "+count+"+(select count(*) from com13_integridade.ferimentos_ataque where mesa="+R+");"),"1");
      console.log(JSON.stringify({caso:type,mesa:room,resolucao:fresh,atores:pair.map(p=>p[0]),revisaoInicial:0,sqlstate:results.map(x=>x.code?"PT409":"00000"),efeitosConfirmados:1}));
    } finally {
      query("begin;delete from public.mesas where id="+R+";delete from auth.users where id in ("+[gm,player,other,extern].map(q)+");commit;");
    }
  }
  query("begin;"+setup+"commit;");
  try {
    const command=intervene(fresh,0,"anotar");
    const results=await Promise.all([worker(gm,command),worker(gm,reconcile(op))]);
    assert.ok(results.some(r=>r.code===0));
    for(const r of results.filter(r=>r.code!==0)) assert.match(r.err,/PT409/);
    const settled=JSON.parse(query("begin;"+as(gm)+"select "+reconcile(op)+";commit;"));
    assert.equal(query("select "+count+";"),settled.confirmado?"1":"0");
    if(settled.confirmado) query("begin;"+as(gm)+"select "+command+";commit;");
    else query("begin;"+as(gm)+refuse(command,"PT409")+"commit;");
    assert.equal(query("select "+count+";"),settled.confirmado?"1":"0");
  } finally {
    query("begin;delete from public.mesas where id="+R+";delete from auth.users where id in ("+[gm,player,other,extern].map(q)+");commit;");
  }
}
if(process.argv.includes("--concorrencia"))race().catch(e=>{console.error(e);process.exitCode=1;});
else query(["begin;",setup,...tests,"rollback;"].join("\n"));
