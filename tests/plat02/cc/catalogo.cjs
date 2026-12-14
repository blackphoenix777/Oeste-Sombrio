const {connect,out}=require('./pg.cjs')
;(async()=>{const x=await connect()
try{
 await x.query('begin read only')
 const {rows}=await x.query(`select proname,pg_get_function_identity_arguments(oid) args,pg_get_function_result(oid) ret,
  prosecdef,proconfig,pg_get_userbyid(proowner) owner,encode(sha256(convert_to(pg_get_functiondef(oid),'UTF8')),'hex') ddl,
  encode(sha256(convert_to(prosrc,'UTF8')),'hex') corpo,
  (select array_agg(case when grantee=0 then 'PUBLIC' else pg_get_userbyid(grantee)::text end order by grantee)
  from aclexplode(p.proacl)) acl from pg_proc p where pronamespace='public'::regnamespace and proname in
  ('handle_new_user','rls_auto_enable','is_mestre_da_mesa','iniciar_nova_sessao_mesa','entrar_mesa_por_codigo','entrar_na_mesa_por_codigo') order by proname`)
 const cat=JSON.parse(require('./pg.cjs').file('database/com22a-privacidade-privilegios/14-evidencias-f1-f2.json')).cat0.fn
 const digest=rows.map(f=>{let h=cat.find(t=>t.proname===f.proname);return {funcao:f.proname,ddlAntesF1:f.ddl===h.ddl,corpoAntesF1:f.corpo===h.corpo,aclSintetica:f.acl,configSintetica:f.proconfig}})
 console.log(digest.map(d=>[d.funcao,d.ddlAntesF1,d.corpoAntesF1]))
 await x.query('commit')
 out('cc01',digest)
}finally{await x.end()}})()
