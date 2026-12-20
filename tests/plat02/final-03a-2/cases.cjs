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
 phase('instalar')
 const sql=file('database/plat02-stash/final-03a-1/guarda.sql').replaceAll('\r','')
 ok.equal(hash(sql),'6f886c9b6d52658fef3f3786d3d59878585b595e87368c1c1fa4ec2d2bfb37da')
 report.sources={guard:hash(sql),revision:hash(candidate)}
 for(const name of ['sheetRevision','mesaScreen','homeScreen','storage','characterManager','vendor/supabase','rules/skill-progression']){
   const source=file('dist/js/'+name+'.js')
   report.sources[name]={raw:hash(source),lf:hash(source.replaceAll('\r\n','\n'))}
 }
 await q('begin')
 await q(candidate)
 await q(sql)
 await q('commit')
 report.triggers=await q(`select tgname,tgenabled,prosecdef from pg_trigger t join pg_proc p on p.oid=t.tgfoid
 where tgrelid in ('mesas'::regclass,'fichas'::regclass) and tgname in
 ('plat02_criacao_ficha','zzz_plat02_revisao','plat02_cas_npcs','plat02_saida','zz_plat02_projecao') order by 1`,[],audit)
 ok(report.triggers.length===5&&report.triggers.every(t=>t.tgenabled==='O'))
 const facts=await one("select not exists(select from pg_publication_tables where tablename='fichas') private, (select bool_and(relrowsecurity) from pg_class where oid in ('mesas'::regclass,'fichas'::regclass)) rls",[],audit)
 ok(facts.private&&facts.rls);report.facts=facts
 Object.assign(ctx,{test,q,one,user,audit,a,b,begin,sheet,npcs,room,med,npc,data})
 await ctx.start(1)
 await require('./http.cjs')(ctx)
}
