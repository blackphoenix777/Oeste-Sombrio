'use strict'
const ok=require('node:assert/strict')
module.exports=({doc,proof,sql,base,catalog,H})=>{
 const x=JSON.parse(sql('clone133qa',"set search_path=pg_catalog;set timezone='UTC';"+base+" select "+catalog))
 const c=doc.catalog
 const h=s=>H(JSON.stringify(s))
 const norm=arr=>arr.map(h).sort()
 const cmp=(a,b)=>{const A=new Set(norm(a)),B=new Set(norm(b));return [A.difference(B).size,B.difference(A).size]}
 const diff={}
 for(const k of Object.keys(c))diff[k]=cmp(c[k],x[k])
 proof.comparison=diff
 const names=s=>s.filter(o=>o.tab?.startsWith('public.')||o.tab?.startsWith('com13_integridade.'))
 const rights=a=>a
 proof.rights=cmp(rights(c.acl),rights(x.acl))
 proof.bodies=cmp(c.fn.map(f=>[f.name,f.args,f.owner,f.body,f.prosecdef,f.proconfig]),x.fn.map(f=>[f.name,f.args,f.owner,f.body,f.prosecdef,f.proconfig]))
 const pub=v=>v.filter(r=>r.pubname==='supabase_realtime')
 proof.realtime=cmp(pub(c.pubtables),pub(x.pubtables))
 proof.policy=cmp(names(c.pol),names(x.pol))
 proof.links=cmp(c.links,x.links)
 proof.history=sql('clone133qa',"select encode(sha256(convert_to(jsonb_agg(jsonb_build_array(version,name,statements) order by version)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations")
 console.log('compare',diff,proof.rights,proof.bodies,proof.realtime,proof.policy)
 for(const k of ['acl','pol','fn','pubtables','cons','trg','columns','relations']){
  const src=new Set(norm(c[k])),dst=new Set(norm(x[k]))
  const a=c[k].filter(y=>!dst.has(h(y))),b=x[k].filter(y=>!src.has(h(y)))
  const diffFields=new Set()
  for(const r of a){
   const match=b.find(y=>['name','args','tab','obj','priv','grantee','pubname','tablename'].every(t=>y[t]===r[t]))
   if(match)for(const n of Object.keys(r))if(JSON.stringify(r[n])!==JSON.stringify(match[n]))diffFields.add(n)
  }
  if(a.length||b.length)console.log(k,[...diffFields],a.slice(0,4).map(y=>y.name||y.obj||y.tablename),b.slice(0,4).map(y=>y.name||y.obj||y.tablename))
 }
 const no=(a,field)=>a.map(v=>{const b={...v};delete b[field];return b})
 const same=(a,b)=>ok(cmp(a,b).every(v=>!v))
 for(const [group,field] of Object.entries({fn:'proacl',relations:'relacl',namespaces:'nspacl',members:'grantor'}))same(no(c[group],field),no(x[group],field))
 const logical=a=>a.map(v=>({...v,pos:a.filter(w=>w.tab===v.tab&&w.pos<=v.pos).length}))
 same(logical(c.columns),logical(x.columns))
 same(c.pub.filter(v=>v.name==='supabase_realtime'),x.pub)
 same(pub(c.pubtables),x.pubtables)
 const changes=new Set()
 for(const r of c.roles){
  const l=x.roles.find(v=>v.name===r.name);ok(l)
  for(const field of Object.keys(r))if(h(r[field])!==h(l[field]))changes.add(field)
 }
 proof.roleDifferences=Array.from(changes)
 console.log('role attributes',proof.roleDifferences)
 const reference={cat:{},details:{}},restored={cat:{},details:{}}
 for(const [db,obj] of [[c,reference],[x,restored]])for(const [key,entries] of [['ck',db.cons],['trg',db.trg]]){
  for(const {tab,name,ddl,...more} of entries){
   const id=key+':'+tab+'.'+name
   ok(!obj.details[id])
   obj.details[id]={...more,[key==='ck'?'pg_get_constraintdef':'pg_get_triggerdef']:ddl}
   obj.cat[id]=h(obj.details[id])
  }
 }
 const expected=structuredClone(reference)

   const transforms=[]
   for(const [k,attr,op] of [
     ['ck:public.mesa_6b_instancia.mesa_6b_instancia_dados_check','pg_get_constraintdef',' AND '],
     ['ck:public.mesa_tokens.mesa_tokens_owner_type_check','pg_get_constraintdef','cast'],
     ...['public.membros_mesa.com22a_membro_edicao','public.mesa_tokens.trg_com14_movimento','public.mesas.com21_inicio_turno'].map(n=>['trg:'+n,'pg_get_triggerdef',' OR '])
   ]){
    if(reference.cat[k]===restored.cat[k])continue
    const row=expected.details[k],s=row[attr]
    if(op==='cast'){
     const a="(ARRAY['player'::character varying, 'creature'::character varying])::text[]"
     const b="ARRAY[('player'::character varying)::text, ('creature'::character varying)::text]"
     ok(s.includes(a));row[attr]=s.replace(a,b)
    }else{
     const prefix=op===' AND '?'CHECK (':' WHEN ('
     const first=s.indexOf(prefix)+prefix.length
     const end=s.lastIndexOf(op)-1
     ok(s.includes(prefix)&&s.split(op).length===3&&s[first]==='('&&s[end]===')')
     ok(!s.includes(op===' AND '?' OR ':' AND '))
     let depth=1,start=end
     while(depth>0&&start>first){
      start--
      depth+=Number(s[start]===')')-Number(s[start]==='(')
     }
     ok(depth===0&&/^\(*$/.test(s.slice(first,start))&&start<s.indexOf(op))
     row[attr]=s.slice(0,start)+s.slice(start+1,end)+s.slice(end+1)
    }
    ok(h(row)===h(restored.details[k]))
    expected.cat[k]=h(row)
    transforms.push({object:k,kind:op.trim(),source:reference.cat[k],destination:expected.cat[k]})
   }

 ok(h(Object.entries(expected.cat).sort())===h(Object.entries(restored.cat).sort()))
 proof.rewrites=transforms.map(v=>v.object)
 for(const k of ['acl','ext','idx','pol','seq','event','links','types','defaults','seqowned','seqstate'])same(c[k],x[k])
 ok(proof.history===doc.meta.history)
 for(const k of ['rights','bodies','realtime','policy','links'])ok(proof[k].every(v=>!v))
}
