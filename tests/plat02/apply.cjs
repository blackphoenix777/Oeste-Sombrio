const {file,db,cand,hash,root}=require('./env.cjs'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const source=process.argv[2]||path.join(root,cand),sql=fs.readFileSync(source,'utf8')
const save=(name,data)=>fs.writeFileSync(path.join(__dirname,name+'.json'),JSON.stringify(data,null,2))
;(async()=>{
const x=await db()
let q=async s=>(await x.query(s)).rows
let snap=async()=>({
functions:await q("select p.oid,p.oid::regprocedure::text id,p.proowner::regrole::text dono,prosecdef,proconfig,proacl,pg_get_functiondef(p.oid) ddl,prosrc corpo,(select jsonb_agg(to_jsonb(d) order by d.refobjid,d.objid) from pg_depend d where (d.classid='pg_proc'::regclass and d.objid=p.oid) or (d.refclassid='pg_proc'::regclass and d.refobjid=p.oid)) deps from pg_proc p where proname in ('handle_new_user','is_mestre_da_mesa','iniciar_nova_sessao_mesa','rls_auto_enable','entrar_na_mesa_por_codigo','entrar_mesa_por_codigo','verificar_origem_ficha') order by proname"),
pub:await q("select * from pg_publication_tables where pubname='supabase_realtime' order by tablename"),
pol:await q("select * from pg_policies where schemaname='public' and tablename='fichas' order by policyname"),
trig:await q("select tgname,pg_get_triggerdef(oid) def from pg_trigger where tgname like 'com22a%' order by tgname"),
priv:await q("select proacl,pg_get_functiondef(oid) def from pg_proc where proname like 'com22a%' order by proname"),
acl:await q("select relacl from pg_class where oid='public.fichas'::regclass"),
grants:await q("select proname,array_agg(a.grantee::regrole::text order by a.grantee) as roles from pg_proc p cross join lateral aclexplode(proacl) a where proname in ('handle_new_user','is_mestre_da_mesa','iniciar_nova_sessao_mesa','rls_auto_enable','entrar_na_mesa_por_codigo','entrar_mesa_por_codigo') group by proname order by proname")
})
try{
 let b=await snap(),before=structuredClone(b),f=b.functions.at(-1)
 assert.equal(b.pub.length,9);assert.equal(b.pol.length,4);assert.equal(b.trig.length,8);assert.equal(b.priv.length,3)
 assert.equal(b.grants.flatMap(x=>x.roles).length,15)
 assert.equal(f.id,'com13_integridade.verificar_origem_ficha()')
 let start='if new.mesa_id is null or not exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then return new; end if;',end='perform from public.mesas where id=new.mesa_id for share nowait;'
 let i=f.corpo.indexOf(start),j=f.corpo.indexOf(end)
 assert(i>=0&&j>i)
 let expected=f.corpo.slice(0,i)+`if new.mesa_id is null then return new; end if;
 if not exists(select from com13_integridade.mesas_com18 where mesa=new.mesa_id) then
   if not exists(select from com13_integridade.stash_controle where mesa=new.mesa_id) then return new; end if;
 else`+f.corpo.slice(i+start.length,j)+'end if; '+f.corpo.slice(j)
 try{await q(sql.replace(/commit;\s*$/i,()=>"do $$begin raise exception 'fim controlado';end$$;commit;"));throw Error('missing abort')}catch(e){await q('rollback');if(e.message!=='fim controlado')throw e}
 assert.deepEqual(await snap(),before);assert.equal((await q("select to_regclass('com13_integridade.stash_controle') c"))[0].c,null)
 await q(sql)
 const after=await snap(),g=after.functions.at(-1)
 let dif={source:hash(sql),rollback:true,anchors:[i,j],line:[i,j].map(n=>f.corpo.slice(0,n).split('\n').length),body:[hash(f.corpo),hash(g.corpo)],ddl:[hash(f.ddl),hash(g.ddl)],economic:hash(f.corpo.slice(i+start.length,j)),inventory:hash(f.corpo.slice(j)),pub:after.pub.map(v=>v.tablename),acl:b.grants,policies:b.pol.length,triggers:b.trig.length,private:b.priv.length}
 f.ddl=f.ddl.replace(f.corpo,expected);f.corpo=expected;assert.deepEqual(after,b)
 await q("select com13_integridade.plat02_precondicoes()")
 dif.access=await q("select proname,prosecdef,proconfig,proacl,has_function_privilege('authenticated',oid,'execute') as auth,has_function_privilege('anon',oid,'execute') as anon from pg_proc where left(proname,7)='plat02_' order by proname")
 dif.objects=await q("select relname,relrowsecurity,relacl from pg_class where relname in ('stash_controle','movimentos_equipamento','equipamentos')")
 dif.indexes=await q("select indexname from pg_indexes where indexname like 'plat02%' or indexname like 'stash_controle%'")
 await q("notify pgrst,'reload schema'")
 save('catalog',dif)
 console.log('OK',dif.source,dif.body,dif.line,dif.access.length)
} catch(e){console.log(e.code,e.message.slice(0,390),e.position,e.where?.slice(0,280),sql.slice(+e.position-55,+e.position+80));process.exitCode=1}finally{await x.end()}
})()
