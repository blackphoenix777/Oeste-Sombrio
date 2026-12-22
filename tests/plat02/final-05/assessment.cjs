'use strict'
const {open,paths,stamp}=require('./capture.cjs'),{query,root,H}=require('./read.cjs')
const fs=require('fs'),path=require('path'),ok=require('node:assert/strict')
const proof=require('./'+stamp+'.json'),manifest=JSON.parse(open(paths[1],proof.manifest)),doc=JSON.parse(open(paths[1],manifest.db)),c=doc.catalog
const folder='database/plat02-stash/final-05/units'
const units=fs.readdirSync(folder).sort().map(f=>fs.readFileSync(path.join(folder,f),'utf8'))
const deps=[...new Set(units.flatMap(s=>Array.from(s.matchAll(/'([\w.]+\([^']*\))'::regprocedure/g),m=>m[1])).filter(x=>!x.includes('plat02')))].sort()
ok(deps.length===11&&deps.every(x=>/^[\w.,() ]+$/.test(x)))
const checks=deps.map(sig=>{
 const name=sig.split('(')[0],list=c.fn.filter(f=>f.name===name),found=list.filter(f=>name+'('+f.args.split(', ').map(a=>a.slice(a.indexOf(' ')+1)).join(',')+')'===sig)
 ok(found.length===1&&found[0].owner==='postgres')
 const f=found[0]
 return {signature:sig,body:f.body,ddl:H(f.ddl),overloads:list.length,definer:f.prosecdef}
})
const q=`with dep as (select unnest(array[${deps.map(x=>"'"+x+"'").join(',')}]) as sig)
select current_setting('transaction_read_only') ro,current_setting('server_version') pg,current_user as dbrole,statement_timestamp() utc,
 (select ssl from pg_stat_ssl where pid=pg_backend_pid()) tls,not pg_is_in_recovery() prim,
 (select count(*) from dep join pg_proc p on p.oid=to_regprocedure(dep.sig) where proowner='postgres'::regrole) deps,
 (select jsonb_agg(encode(sha256(convert_to(prosrc,'UTF8')),'hex') order by sig collate "C") from dep join pg_proc p on p.oid=to_regprocedure(dep.sig)) as bodies,
 (select encode(sha256(convert_to(jsonb_agg(jsonb_build_array(version,name,statements) order by version)::text,'UTF8')),'hex') from supabase_migrations.schema_migrations) as history,
 (select count(*) from public.mesas) rooms,(select count(*) from public.fichas) sheets,
 (select count(*) from public.mesas where case when combate_ativo is null or combate_ativo='null'::jsonb or combate_ativo->'ativo'='false'::jsonb then false else true end) combat,
 (select count(*) from public.itens_entregues_pendentes where not entregue) deliveries,
 (select count(*) from com13_integridade.recargas_em_combate where estado='pendente') reloads,
 (select count(*) from com13_integridade.operacoes_luneta where transacao_pendente is not null) scopes,
 (select count(*) from com13_integridade.intencoes_reacao where resolucao is null) reactions,
 (select count(*) from public.usuarios u left join auth.users a on a.id=u.id where a.id is null) profile_orphans,
 (select count(*) from public.membros_mesa m left join public.mesas s on s.id=m.mesa_id left join public.usuarios u on u.id=m.usuario_id where s.id is null or u.id is null) member_orphans,
 (select count(*) from public.fichas f left join public.usuarios u on u.id=f.usuario_id left join public.mesas m on m.id=f.mesa_id where u.id is null or f.mesa_id is not null and m.id is null) sheet_orphans,
 (select count(*) from public.fichas f where f.mesa_id is not null and not exists(select from public.membros_mesa m where m.mesa_id=f.mesa_id and m.usuario_id=f.usuario_id)) unlinked,
 (select count(*) from (select from public.membros_mesa group by mesa_id,usuario_id having count(*)>1) t) duplicates,
 (select count(*) from com13_integridade.equipamentos e left join public.fichas f on f.id=e.ficha where not e.retirado and e.ficha is not null and (f.id is null or f.mesa_id is distinct from e.mesa)) custody,
 (select count(*) from public.mesa_tokens t left join public.fichas f on f.id=t.owner_ref where t.owner_type='player' and (f.id is null or t.mesa_id is distinct from f.mesa_id)) tokens,
 (select count(*) from com13_integridade.movimentos_equipamento where pedido->>'acao'='plat02_stash') prior_stash,
 (select count(*) from pg_stat_activity where pid<>pg_backend_pid() and datname=current_database() and backend_xid is not null) other_xids,
 (select count(*) from pg_locks where mode='AccessExclusiveLock' and pid<>pg_backend_pid()) exclusive,
 (select count(*) from storage.objects) objects,(select count(*) from storage.buckets) buckets`
const a=query(q)[0]
ok(a.tls&&a.prim&&a.ro==='on'&&a.history===proof.history&&a.deps===11)
ok(checks.every((x,i)=>x.body===a.bodies[i]))
delete a.bodies
const p=c.pol.filter(r=>['public.fichas','public.mesas','public.mesa_combate_sinais'].includes(r.tab))
const policies=p.map(r=>({table:r.tab,cmd:r.cmd,roles:r.roles,sha:H(JSON.stringify(r))}))
const pubs=c.pubtables.filter(r=>r.pubname==='supabase_realtime')
const signal=pubs.find(t=>t.tablename==='mesa_combate_sinais')
ok(signal.attnames.join(',')==='mesa_id,revisao'&&!signal.rowfilter)
ok(pubs.length===9&&!c.pubtables.some(t=>t.tablename==='fichas'))
const rls=c.relations.filter(t=>['public.mesas','public.fichas','public.mesa_combate_sinais'].includes(t.name)).every(t=>t.rls)
const partial=[...c.fn,...c.relations,...c.trg,...c.idx,...c.cons,...c.pol].filter(v=>/plat02|ret01|stash_controle/i.test(v.name)).length
const grants=c.acl.filter(g=>g.obj==='public.fichas'&&['anon','authenticated','PUBLIC'].includes(g.grantee)).map(g=>g.grantee+' '+g.priv)
const com22=c.trg.filter(v=>v.name.startsWith('com22a')&&v.enabled==='O').length
const history=doc.data['supabase_migrations.schema_migrations'].map(r=>r.version+'_'+r.name).sort()
ok(history.length===39&&history.at(-1)==='20261214112618_com22a_b')
const stats={a,checks,partial,com22,rls,policies,grants,unvalidated:c.cons.filter(x=>!x.convalidated).length,publications:pubs.map(t=>t.tablename),signal:true,sheetsPublished:false,last:history.at(-1)}
console.log(a,{partial,com22,rls,grants,policies:policies.length,unvalidated:stats.unvalidated})
fs.writeFileSync(path.join(root,'assessment.json'),JSON.stringify(stats,null,2)+'\n',{flag:'wx'})
