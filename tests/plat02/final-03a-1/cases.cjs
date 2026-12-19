const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const fs=require('node:fs'),file=p=>fs.readFileSync(p,'utf8'),json=JSON.stringify
// Itens do catálogo da árvore local, conforme e2e/base.
function gear(id,list,qty=1,extra={}){
 let idx=JSON.parse(file('dist/data/equip/catalog-index.json')),row=Object.values(idx).flat().find(x=>x?.id===list)
 const src=JSON.parse(file('dist/data/equip/'+row.path)),{nome,...attrs}=(src.itens||src)[0]
 return {id,name:nome||attrs.modelo||list,group:row.group,listId:list,attrs,qty,originalAttrs:null,upgraded:false,storageLocation:'solto',equipped:false,...extra}
}
module.exports=async ctx=>{
 const {connect,db,phase,report,guard,candidate,hash,safe,sleep}=ctx
 const user={p:U(),b:U(),gm:U(),ex:U(),out:U()}
 const q=async(s,v,x=db)=>(await x.query(s,v)).rows
 const one=async(...args)=>(await q(...args))[0]
 const tests=report.tests=[]
 function test(name,pass,effect){
   tests.push({name,pass:!!pass,effect})
 }
 const audit=await connect('postgres'),a=await connect('authenticator'),b=await connect('authenticator')
 const sheet=id=>one("select id,usuario_id,mesa_id,dados,created_at::text,updated_at::text,nome_personagem from fichas where id=$1",[id],audit)
 const npcs=async m=>(await one("select npcs_mesa v from mesas where id=$1",[m],audit)).v
 const begin=async(x,who,revision)=>{
   await q('begin',[],x)
   await q('set local role authenticated',[],x)
   const token=json({role:'authenticated',sub:user[who]})
   await q("select set_config('request.jwt.claims',$1,true),set_config('request.headers',$2,true)",[token,json({'x-plat02-revision':revision})],x)
   ok((await one("select current_user='authenticated' and auth.uid()=$1 and (auth.jwt()->>'sub')::uuid=$1 and not (rolsuper or rolbypassrls) as ok from pg_roles where rolname=current_user",[user[who]],x)).ok)
 }
 phase('identidades')
 for(const id of Object.values(user))await q("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",[id,id+'@example.invalid',{username:id.slice(0,8)}])
 const med=gear('med','equipamentos_comuns'),npc=[{id:U(),nome:'Eco',inventoryItems:[med]},{id:U(),nome:'Eco',inventoryItems:[]}]
 const data={nome:'Eco',dinheiro:'800',firstPurchaseDiscountUsed:true,iniciativa:'65',inventoryItems:[med],'pericia-blefe-d6':true,originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],...Object.fromEntries([8,6,4,3,2,1].map((v,i)=>['chamber-'+i,String(v)])),tipo_ficha:'jogador'}
 async function room(provision=false,enabled=false,pair=false){
   const m=U(),p=U(),b=U()
   await q("insert into mesas(id,nome,mestre_id,codigo_convite,npcs_mesa) values($1,'Lab',$2,$3,$4)",[m,user.gm,U().slice(0,8),json(npc)])
   for(const who of ['p','b','gm','ex'])await q("insert into membros_mesa(mesa_id,usuario_id,cargo) values($1,$2,$3)",[m,user[who],who==='gm'?'mestre':'jogador'])
   await q("delete from membros_mesa where mesa_id=$1 and usuario_id=$2",[m,user.ex])
   for(const [id,u] of [[p,'p'],[b,'b']])await q("insert into fichas(id,mesa_id,usuario_id,nome_personagem,dados) values($1,$2,$3,'Eco',$4)",[id,m,user[u],{...data,mesa_id:m,inventoryItems:u==='p'?(pair?[med,{...med,id:'reserva2'}]:[med]):[]}])
   if(enabled)await q('insert into com13_integridade.mesas_6b_ativo(mesa_id) values($1)',[m]).then(()=>q('insert into com13_integridade.mesas_com18(mesa) values($1)',[m]))
   if(provision){
     const pack=(await one("select jsonb_object_agg(id::text,jsonb_build_object('titular',usuario_id,'itens',dados->'inventoryItems')) v from fichas where mesa_id=$1",[m])).v
     await q("select com13_integridade.plat02_provisionar($1,$2,$3,$4,true,true)",[m,U(),pack,enabled])
   }
   return {m,p,b}
 }
 phase('fixture45')
 const r=await room(),before=await sheet(r.p)
 const snap=async(x=db)=>{
  const list=[]
  for(const sql of [
   "select n.nspname,p.oid,p.proname,p.prosrc,p.proacl,p.proconfig,p.prosecdef from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','com13_integridade') order by p.oid",
   "select tgname,tgenabled,pg_get_triggerdef(oid) from pg_trigger where not tgisinternal order by oid",
   "select n.nspname,relname,relacl,relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','com13_integridade') order by n.nspname,relname",
   "select schemaname,indexname,indexdef from pg_indexes where schemaname in ('public','com13_integridade') order by 1,2",
   "select * from pg_policies where schemaname in ('public','com13_integridade','storage') order by schemaname,tablename,policyname",
   "select * from pg_publication_tables order by pubname,schemaname,tablename",
   "select table_name,column_name,grantee,privilege_type from information_schema.column_privileges where table_schema='public' order by 1,2,3,4",
   "select to_jsonb(t) from public.fichas t order by id","select to_jsonb(t) from public.mesas t order by id",
   "select to_jsonb(t) from com13_integridade.movimentos_equipamento t order by 1",
   "select to_regclass('supabase_migrations.schema_migrations') hist"]){
    const rows=await q(sql,[],x)
    list.push([rows.length,hash(json(rows))])
    if(rows[0]?.hist)list.push(hash(json(await q("select * from supabase_migrations.schema_migrations order by version",[],x))))
  }
  return list
 }
 phase('controle45')
 const base=await snap(),fingerprint=async()=>hash(json(await snap(audit)))
 report.reference=hash(json(base))
 const patch="update fichas set dados=$2 where id=$1 returning updated_at::text,dados"
 const empty={...before.dados,inventoryItems:[]}
 await begin(a,'p')
 const control=await one(patch,[r.p,empty],a)
 await q('rollback',[],a)
 test('45-sem-revisao',control?.dados.inventoryItems.length===0&&await fingerprint()===report.reference,control?.dados.inventoryItems.length)
 phase('precondicoes')
 const facts=await one(`select format_type(atttypid,atttypmod) as tipo,
 (select bool_and(updated_at is null or isfinite(updated_at)) from fichas) finite,
 (select bool_and(relrowsecurity) from pg_class where oid in ('fichas'::regclass,'mesas'::regclass)) rls,
 not exists(select from pg_publication_tables where schemaname='public' and tablename='fichas') privado,
 (select count(*)=2 from pg_attribute where (attrelid,attname) in (('public.fichas'::regclass,'dados'),('public.mesas'::regclass,'npcs_mesa')) and atttypid='jsonb'::regtype) docs
 from pg_attribute where attrelid='fichas'::regclass and attname='updated_at'`)
 report.facts=facts
 ok(facts.tipo==='timestamp with time zone'&&facts.finite&&facts.rls&&facts.privado&&facts.docs)
 const triggers=async x=>(await q("select tgname from pg_trigger where tgrelid='fichas'::regclass and not tgisinternal and tgtype&18=18 order by tgname",[],x)).map(t=>t.tgname)
 report.oldTriggers=await triggers(db)
 ok(report.oldTriggers.every(n=>n<'zzz_plat02_revisao'))
 const acl=async x=>q(`select proname,prosecdef,proowner::regrole::text owner,has_function_privilege('authenticated',oid,'execute') app,
 has_function_privilege('anon',oid,'execute') anon,has_function_privilege('service_role',oid,'execute') service
 from pg_proc where oid in ('com13_integridade.plat02_revisao_ficha()'::regprocedure,'public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb)'::regprocedure) order by proname`,[],x)
 async function install(end){
   await q('begin');await q(candidate)
   report.acl=await acl(db)
   ok.equal(report.acl.length,2)
   ok(report.acl.every((p,i)=>!p.anon&&!p.prosecdef&&p.app===(i===0)))
   ok.deepEqual(await triggers(db),[...report.oldTriggers,'zzz_plat02_revisao'])
   await q(end)
 }
 phase('rollback')
 await install('rollback')
 ok.equal(await fingerprint(),report.reference);test('rollback',true,report.reference)
 phase('commit')
 await install('commit')
 const after=await snap(audit)
 report.delta=after.map((x,i)=>json(x)!==json(base[i])?[i,x[0]-base[i][0]]:null).filter(Boolean)
 ok.deepEqual(report.delta,[[0,2],[1,1]])
 ok.deepEqual(await acl(audit),report.acl)
 phase('reversao')
 await q('begin')
 await q('drop trigger zzz_plat02_revisao on public.fichas; drop function com13_integridade.plat02_revisao_ficha(); drop function public.plat02_gravar_npcs_se_iguais(uuid,jsonb,jsonb)')
 await q('commit')
 ok.equal(await fingerprint(),report.reference);test('reversao',true,report.reference)
 phase('reinstalacao')
 await install('commit')
 ok.deepEqual(await acl(audit),report.acl)
 Object.assign(ctx,{test,q,one,user,audit,a,b,sheet,npcs,begin,room,r,before,patch,empty,med,npc,data})
 ctx.snap=snap
 ctx.trad=await room()
 if(process.argv[2]==='--sql-only'){
   await require('./corte.cjs')(ctx)
   return require('../final-03a/sql.cjs')(ctx)
 }
 await ctx.start(1)
 await require('./http.cjs')(ctx)
}
