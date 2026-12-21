const ok=require('node:assert/strict'),{randomUUID:U}=require('node:crypto')
const fs=require('node:fs'),file=p=>fs.readFileSync(p,'utf8'),json=JSON.stringify
// Itens do catálogo da árvore local, conforme e2e/base.
function gear(id,list,qty=1,extra={}){
 let idx=JSON.parse(file('dist/data/equip/catalog-index.json')),row=Object.values(idx).flat().find(x=>x?.id===list)
 const src=JSON.parse(file('dist/data/equip/'+row.path)),{nome,...attrs}=(src.itens||src)[0]
 return {id,name:nome||attrs.modelo||list,group:row.group,listId:list,attrs,qty,originalAttrs:null,upgraded:false,storageLocation:'solto',equipped:false,...extra}
}
exports.seed=async ctx=>{
 const {connect,db,phase,report}=ctx
 const user={p:U(),b:U(),gm:U()}
 const q=async(s,v,x=db)=>(await x.query(s,v)).rows
 const one=async(...args)=>(await q(...args))[0]
 report.tests=[]
 const audit=await connect('postgres')
 const sheet=id=>one("select id,usuario_id,mesa_id,dados,created_at::text,updated_at::text,nome_personagem from fichas where id=$1",[id],audit)
 const npcs=async m=>(await one("select npcs_mesa v from mesas where id=$1",[m],audit)).v
 phase('identidades')
 for(const id of Object.values(user))await q("insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",[id,id+'@example.invalid',{username:id.slice(0,8)}])
 const med=gear('med','equipamentos_comuns'),npc=[{id:U(),nome:'Eco',inventoryItems:[]},{id:U(),nome:'Eco',inventoryItems:[]}]
 const data={nome:'Eco',dinheiro:'800',firstPurchaseDiscountUsed:true,iniciativa:'65',inventoryItems:[med],'pericia-blefe-d6':true,originalChambers:[8,6,4,3,2,1],usedChambers:[],damagedChambers:[],fatigueZeroedChambers:[],...Object.fromEntries([8,6,4,3,2,1].map((v,i)=>['chamber-'+i,String(v)])),tipo_ficha:'jogador'}
 async function room(control=false){
   const m=U(),p=U(),b=U()
   await q("insert into mesas(id,nome,mestre_id,codigo_convite,npcs_mesa) values($1,'Lab',$2,$3,$4)",[m,user.gm,U().slice(0,8),json(npc)])
   for(const who of ['p','b','gm'])await q("insert into membros_mesa(mesa_id,usuario_id,cargo) values($1,$2,$3)",[m,user[who],who==='gm'?'mestre':'jogador'])
   for(const [id,u] of [[p,'p'],[b,'b']])await q("insert into fichas(id,mesa_id,usuario_id,nome_personagem,dados) values($1,$2,$3,'Eco',$4)",[id,m,user[u],{...data,mesa_id:m,inventoryItems:u==='p'?[{...med,id:control?'other':'med'}]:[]}])
   return {m,p,b}
 }
 const target=await room(),control=await room(true)
 return {user,q,one,sheet,npcs,audit,target,control,med,data}
}
exports.flow=async(ctx,f)=>{
 const {report,start,phase}=ctx
 phase('api')
 await start(1)
 await require('./routes.cjs')(ctx,f)
}
