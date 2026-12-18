// Execução pela raiz da worktree. Apenas no cluster efêmero de lab.cjs.
// Reconstrução e guardas extraídas de HIST-02 (ver12, hist) e DEP-02 (format).
const fs=require('node:fs')
const prefix="database/plat02-stash/"
const data=JSON.parse(fs.readFileSync(prefix+'11-estruturas.json'))
const crypto=require('crypto'),assert=require('node:assert/strict')
const hash=x=>crypto.createHash("sha256").update(x).digest("hex")
const check=(a,b)=>{if(a!==b)throw Error('divergencia de hashes')}
const cc='database/com22a-privacidade-privilegios/'
const cat=JSON.parse(fs.readFileSync(cc+'14-evidencias-f1-f2.json')).cat0.fn
const f1=fs.readFileSync("supabase/migrations/20261214025821_com22a_f1.sql","utf8").replaceAll('\r','')
const f2=fs.readFileSync("supabase/migrations/20261214025824_com22a_f2.sql","utf8").replaceAll('\r','')
check(hash(f1),'d565066c3e3fb635f3e5874db8de521af03ebf426e394303f3d0eea01241e0ce')
check(hash(f2),'3c4c663be2c6ee914f10f34fcc3648dc631014ff2987ce9187fcfa8e4c0f8ec5')
const delta=" SET search_path TO 'pg_catalog', 'public', 'pg_temp'\n"
const recovered=[]
for(const {assinatura,definicao} of data.extracao.fontes){
 const c=data.metadados.contratos.find(t=>t.assinatura===assinatura)
 const ref=cat.find(t=>t.proname===c.proname)
 const body=definicao.split('AS $function$')[1].split('$function$')[0]
 check(hash(body),c.corpo);check(hash(body),ref.corpo);check(hash(definicao),c.ddl)
 if(!f1.includes(ref.ddl)||!f1.includes(ref.corpo))throw Error('guard')
 let original=definicao
 if(c.proname==='handle_new_user'||c.proname==='iniciar_nova_sessao_mesa'){
   const header=definicao.split("AS $function$")[0]
   check(header.split(delta).length,2)
   const pre=c.proname==='handle_new_user'?'':" SET search_path TO 'public', 'pg_temp'\n"
   original=header.replace(delta,pre)+definicao.slice(header.length)
   check(original.replace(pre+"AS $function$",delta+"AS $function$"),definicao)
 }
 check(hash(original),ref.ddl)
 recovered.push({original,crlf:(body.match(/\r\n/g)||[]).length,assinatura,bytes_corpo:Buffer.byteLength(body),bytes_ddl:Buffer.byteLength(definicao),bytes_anterior:Buffer.byteLength(original),sha256_anterior:hash(original)})
}
check(recovered.length,5)
const ok=assert,file=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
const hist=JSON.parse(file(cc+'14-evidencias-f1-f2.json'))
const prior=JSON.parse(file(cc+'15-evidencias-f1.json')).before
const pick=(s,a,b)=>{ok(s.includes(a)&&s.includes(b));return s.slice(s.indexOf(a),s.indexOf(b))}
const fixture=file('tests/plat02/baseline.cjs')
const tables=pick(fixture,"create table public.mesas","create function public.handle_new_user")
 .replace('tipo text,dados jsonb','tipo text,conteudo jsonb,dados jsonb')
 .replace('usuarios(id uuid primary key,nome text','usuarios(id uuid primary key,username text,email text,nome text')
const policies=pick(fixture,'alter table public.mesas enable','\n`\n;(async')
const trigger=pick(fixture,'create trigger on_auth_user_created','create function public.rls_auto_enable')

const event=data.metadados.evento[0]
ok.deepEqual([event],prior.evt)
ok.deepEqual(event,['ensure_rls','O','ddl_command_end',['CREATE TABLE','CREATE TABLE AS','SELECT INTO'],'postgres'])
const map=file(prefix+'14-mapa-migracoes.tsv')
check(hash(map),'46342fffaff265629cfd251ec06be740a730dc25f3a72007be28dc59154461b6')
const plan=map.trimEnd().split('\n').slice(1).map((line,index)=>{
 const [pos,path,,,size,sha,bytes,digest,,a,b]=line.split('\t')
 check(+pos,index+1)
 const source=file(path)
 check(Buffer.byteLength(source),+size)
 check(hash(source),sha)
 let sql=source
 if(index>=39){
   check(source.match(/^begin;$/gm)?.length,1)
   check(source.match(/^commit;$/gm)?.length,1)
   sql=source.replace(/^begin;$/m,'').replace(/^commit;$/m,'')
   const add=(buf,i,s)=>Buffer.concat([buf.subarray(0,i),Buffer.from(s),buf.subarray(i)])
   check(hash(add(add(Buffer.from(sql),+a,'begin;'),+b,'commit;')),sha)
 }
 check(hash(sql),digest)
 check(Buffer.byteLength(sql),+bytes)
 if(index>=35)ok(!/^\s*(begin|commit);/im.test(sql))
 return sql
})
check(plan.length,45)
const candidate=file(prefix+'final-02/revisao.sql')
check(hash(candidate),'718bb5c7020dcd5b470b2091ffcfec3dac04d52bb566a2b5f9ce2f3d413decab')
ok(!/^\s*(begin|commit|rollback);/im.test(candidate))
async function prepare({connect,authPass,phase,report,guard}){
 const admin=await connect('supabase_admin'), x=await connect('postgres')
 const q=async(s,v)=>(await x.query(s,v)).rows
 phase('dependencias')
 ok(/^[0-9a-f]{48}$/.test(authPass))
 report.initial=(await q(`select version() as pg,to_regclass('auth.users') users,to_regprocedure('auth.uid()') uid,
 to_regclass('storage.buckets') buckets,to_regclass('storage.objects') objects,
 to_regprocedure('storage.foldername(text)') folder,exists(select from pg_publication where pubname='supabase_realtime') publication`))[0]
 const init=report.initial
 ok(init.users && init.uid)
 // A imagem sem GoTrue pode conter só o contrato antigo, com claim individual.
 const auth=(await q("select prosrc like '%request.jwt.claims%' modern,prosrc like '%request.jwt.claim.sub%' legacy from pg_proc where oid='auth.uid()'::regprocedure"))[0]
 report.uid=auth
 if(!auth.modern){
   ok(auth.legacy)
   // tests/com13-pg17-validation.cjs, mesmas claims e coerção estrita.
   await admin.query(`CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $f$
      SELECT coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb)->>'sub', '')
      )::uuid;
    $f$`)
 }
 // tests/plat02/a2/base.cjs, auth.jwt() é usado no autorizador de A e B2.
 report.jwtProvided=(await q("select to_regprocedure('auth.jwt()') is not null present"))[0].present
 if(!report.jwtProvided)await admin.query(`create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$`)
 await admin.query("alter role authenticator password '"+authPass+"'")
 await admin.query("create schema if not exists storage authorization supabase_admin; grant usage,create on schema storage to postgres; create extension if not exists plpgsql_check schema extensions")
 if(!init.publication)await admin.query('create publication supabase_realtime')
 if(!init.buckets && !init.objects && !init.folder)await q(`
create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key,bucket_id text,name text,owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
 `)
 let task
 phase('pre-historia')
  ok.equal((await q("select current_user='postgres' and to_regclass('public.mesas') is null and to_regclass('storage.objects') is not null and to_regclass('auth.users') is not null as ok"))[0].ok,true)
  await q('begin')
  task='tabelas'
  await q(tables)
  for(const row of recovered){
   task=row.assinatura
   ok(!(await q('select to_regprocedure($1) as e',[row.assinatura]))[0].e)
   await q(row.original)
   const check=(await q("select pg_get_functiondef($1::regprocedure) as ddl,prosrc,proowner::regrole::text as owner from pg_proc where oid=$1::regprocedure",[row.assinatura]))[0]
   ok.equal(hash(check.ddl),row.sha256_anterior)
   ok.equal(hash(check.prosrc),data.metadados.contratos.find(r=>r.assinatura===task).corpo)
   ok.equal(check.owner,'postgres')
   const acl=hist.cat0.fn.find(f=>f.proname===task.split('.')[1].split('(')[0]).acl
   ok(acl.length===5&&acl.every(([role,from,g])=>from==='postgres'&&!g&&['-','postgres','anon','authenticated','service_role'].includes(role)))
   await q('grant execute on function '+task+' to '+acl.map(a=>a[0]==='-'?'public':a[0]).join(','))
  }
  task='vínculos'
  await q(trigger)
  await q(policies)
  await q("create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE','CREATE TABLE AS','SELECT INTO') execute function public.rls_auto_enable()")
  await q('commit')
 for(const [i,sql] of plan.entries()){
   phase('mapa-'+(i+1))
   if(i%10===0)await guard()
   if(i>=35)await q('begin')
   await q(sql)
   if(i>=35)await q('commit')
   report.map=i+1
 }
 return x
}
module.exports={prepare,hash,candidate}
if(require.main===module)console.log('Fontes e hashes OK',plan.length,recovered.length,hash(candidate))
