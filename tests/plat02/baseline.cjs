// Apenas cluster descartável. Pré-história sintética, sem restauração de backups.
const {db,file,root,hash,cand}=require('./env.cjs'),fs=require('fs'),path=require('path')
const dir='supabase/migrations/',m=fs.readdirSync(path.join(root,dir)).filter(s=>s.endsWith('.sql')).sort()
if(m.length!==39)throw Error('base')
const pre=`
create table storage.buckets(id text primary key,name text,public bool,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key,bucket_id text,name text,owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
create table public.mesas(id uuid primary key default gen_random_uuid(), nome varchar,descricao text,sistema varchar,mestre_id uuid not null,created_at timestamptz default now(),updated_at timestamptz default now(),codigo_convite varchar unique,cena_ativa jsonb, combate_ativo jsonb, sessao_atual int default 1);
create table public.membros_mesa(mesa_id uuid references public.mesas on delete cascade,usuario_id uuid,cargo text,created_at timestamptz default now(),primary key(mesa_id,usuario_id));
create table public.fichas(id uuid primary key default gen_random_uuid(),usuario_id uuid not null,mesa_id uuid references public.mesas on delete set null,nome_personagem text,nivel integer default 1,classe text,retrato_url text,dados jsonb not null default '{}',created_at timestamptz default now(),updated_at timestamptz default now());
create table public.eventos_mesa(id uuid primary key default gen_random_uuid(),usuario_id uuid,mesa_id uuid references public.mesas on delete cascade,tipo text,dados jsonb,visivel_para text,created_at timestamptz default now());
create table public.usuarios(id uuid primary key,nome text);
create function public.handle_new_user() returns trigger language plpgsql security definer as $$begin insert into public.usuarios values(new.id,'lab');return new;end$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create function public.rls_auto_enable() returns event_trigger language plpgsql security definer set search_path='' as $$declare t record;begin for t in select * from pg_event_trigger_ddl_commands() where schema_name='public' and object_type='table' and command_tag='CREATE TABLE' loop execute format('alter table %s enable row level security',t.object_identity); end loop; end$$;
create function public.is_mestre_da_mesa(p uuid) returns boolean language sql security definer stable set search_path='' as $$select exists(select from public.mesas where id=p and mestre_id=auth.uid())$$;
create function public.iniciar_nova_sessao_mesa(p uuid) returns jsonb language plpgsql security definer as $$begin if not public.is_mestre_da_mesa(p) then raise insufficient_privilege;end if; update public.mesas set sessao_atual=sessao_atual+1 where id=p;return '{}'::jsonb;end$$;
create function public.entrar_mesa_por_codigo(p text) returns jsonb language sql security definer set search_path='' as $$select '{}'::jsonb$$;
alter table public.mesas enable row level security;
alter table public.fichas enable row level security;
alter table public.membros_mesa enable row level security;
alter table public.eventos_mesa enable row level security;
alter table public.usuarios enable row level security;
create policy mesas_select_member_or_mestre on public.mesas for select using(mestre_id=auth.uid());
create policy mesas_edit on public.mesas for update to authenticated using(mestre_id=auth.uid());
create policy membros_delete_self_or_mestre on public.membros_mesa for delete using(usuario_id=auth.uid() or public.is_mestre_da_mesa(mesa_id));
create policy membros_select_own_or_mestre on public.membros_mesa for select using(usuario_id=auth.uid() or public.is_mestre_da_mesa(mesa_id));
create policy eventos_select_visiveis on public.eventos_mesa for select using(usuario_id=auth.uid());
create policy eventos_insert_own on public.eventos_mesa for insert with check(usuario_id=auth.uid());
create policy cria on public.fichas for insert to authenticated with check(usuario_id=auth.uid());
create policy edita on public.fichas for update to authenticated using(usuario_id=auth.uid()) with check(usuario_id=auth.uid());
create policy apaga on public.fichas for delete to authenticated using(usuario_id=auth.uid());
alter publication supabase_realtime add table public.fichas;
`
;(async()=>{
const a=await db('supabase_admin'),x=await db()
let phase='pre',sql=''
const q=async s=>{sql=s;return x.query(s)}
try{
 if(!process.argv.includes("after-pre")){
 if((await x.query("select to_regclass('public.mesas') v")).rows[0].v)throw Error('nonempty')
 await a.query("grant create on schema storage to postgres")
 await q("begin")
 await q(pre)
 await q('commit')
 await q("create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE') execute function public.rls_auto_enable()")
 }
 let evidence=[]
 for(let [j,name] of m.entries()){
  phase=name
  let src=file(dir+name),error=null
  if(j===36||j===37){
   await q("savepoint guarded")
   try{await q(src)}catch(e){
    error=e.message
    await q("rollback to guarded")
    console.log(name,error)
    if(!/^F[12]: contrato divergente em public\.(handle_new_user|entrar_mesa_por_codigo)/i.test(error))throw e
    // Somente efeitos de ACL/search_path do arquivo, sem simular aprovação da guarda.
    let effects=src.slice(src.lastIndexOf('if etapa=0 then')+15).split('end if;')[0].trim()
    if(!/^(alter function|revoke execute)/i.test(effects))throw Error(effects.slice(0,80))
    await q(effects)
   }
  }else { if(j===35) await q('begin'); await q(src) }
  evidence.push({name,sha256:hash(fs.readFileSync(path.join(root,dir+name))),error})
 }
 console.log('publicação',(await q('select tablename from pg_publication_tables where pubname=\'supabase_realtime\'')).rows)
 if(process.argv[2]==='commit'){
  await q('commit')
  fs.writeFileSync(path.join(__dirname,'base.json'),JSON.stringify(evidence))
 }else await q("rollback")
}catch(e){console.log(phase,e.code,e.message,e.position,sql.slice(Math.max(0,e.position-70),Number(e.position)+130));await x.query('rollback');process.exitCode=1}
finally{await x.end();await a.end()}
})()
