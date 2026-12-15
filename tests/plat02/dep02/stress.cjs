const {db,D,id}=require('./env.cjs'),{snap,health,rows,delta}=require('./stage.cjs'),{cli,save,push}=require('./cli.cjs')
const ok=require('assert/strict'),wait=t=>new Promise(r=>setTimeout(r,t))
async function find(x,sql){
 for(let i=0;i<170;i++){const [v]=await rows(x,sql);if(v)return v;await wait(40)}
 throw Error('fila ausente')
}
async function load(x){
 await x.query(`begin;
 insert into public.mesas(id,nome,mestre_id,codigo_convite) values ('00000000-0000-4000-8000-000000000014','dep02',gen_random_uuid(),'DEP02');
 insert into com13_integridade.equipamentos(mesa,arma,estado,retirado)
 select '00000000-0000-4000-8000-000000000014','item'||i,jsonb_build_object('id','item'||i,'name','Teste','qty',1+i%10),true from generate_series(1,3000) i;
 insert into com13_integridade.movimentos_equipamento(mesa,op,ator,pedido,resposta)
 select '00000000-0000-4000-8000-000000000014',gen_random_uuid(),gen_random_uuid(),'{"acao":"compra"}','{"ok":true}' from generate_series(1,12000);
 commit`)
}
async function lock(x){
 const b=await db(),c=await db()
 const pre=await snap(x)
 await b.query('begin;update com13_integridade.equipamentos set versao=versao+1 where arma=\'item1\'')
 const run=cli(push)
 const t=Date.now(),queued=await find(x,`select pid,mode,clock_timestamp() atime from pg_locks where relation='com13_integridade.equipamentos'::regclass and not granted and ${b.processID}=any(pg_blocking_pids(pid))`)
 const start=Date.now()
 await c.query('begin')
 const write=c.query("update com13_integridade.equipamentos set versao=versao+1 where arma='item2'").then(r=>({ms:Date.now()-start,n:r.rowCount}))
 const w=await find(x,`select mode,clock_timestamp() atime from pg_locks where pid=${c.processID} and not granted and ${queued.pid}=any(pg_blocking_pids(pid))`)
 const r=await run,writer=await write,finish=Date.now()
 for(const v of [b,c]){await v.query('rollback');await v.end()}
 const post=await snap(x)
 save('lock',{start:r.start,ms:r.ms,exit:r.exit,queued:queued.atime,mode:queued.mode,writerMode:w.mode,writer,queuedToReturn:finish-start,launchToQueue:start-t,lockTimeout:/lock timeout/i.test(r.err),recoveryMs:Date.now()-finish,pre:pre.summary,post:post.summary})
 ok(r.exit&&/lock timeout/i.test(r.err),r.err.slice(-330));ok.deepEqual(pre,post)
}
async function lossBefore(x){
 const a=await db('supabase_admin')
 const pre=await snap(x)
 await x.query(`create function supabase_migrations.dep_wait() returns trigger language plpgsql as $$begin perform pg_advisory_xact_lock(721441);return new;end$$;
 create trigger dep_wait before insert on supabase_migrations.schema_migrations for each row execute function supabase_migrations.dep_wait();
 select pg_advisory_lock(721441)`)
 const run=cli(push)
 const v=await find(x,`select pid from pg_locks where locktype='advisory' and not granted and objid=721441 and ${x.processID}=any(pg_blocking_pids(pid))`)
 const t=Date.now()
 ok((await rows(a,`select pg_terminate_backend(${v.pid},2000) as done`))[0].done)
 await a.end()
 const r=await run
 await x.query('select pg_advisory_unlock(721441);drop trigger dep_wait on supabase_migrations.schema_migrations;drop function supabase_migrations.dep_wait()')
 const post=await snap(x)
 save('lostBefore',{ms:r.ms,exit:r.exit,at:r.start,terminatedOnRegister:true,recoveryMs:Date.now()-t,pre:pre.summary,post:post.summary})
 ok(r.exit);ok.deepEqual(post,pre)
}
async function lossAfter(x,i){
 const net=require('net'),pre=await snap(x)
 let lost=false,at
 const server=net.createServer(client=>{
 const pg=net.connect(56381,'127.0.0.1'),close=()=>{pg.destroy();client.destroy()}
 for(const s of [pg,client]){s.on('error',close);s.on('close',close)}
 let buf=Buffer.alloc(0),insert=false
 client.pipe(pg)
 pg.on('data',chunk=>{
 buf=Buffer.concat([buf,chunk])
 while(buf.length>=5&&buf.length>=1+buf.readUInt32BE(1)){
  let len=1+buf.readUInt32BE(1),msg=buf.subarray(0,len);buf=buf.subarray(len)
  if(msg[0]===67&&msg.subarray(5).toString().startsWith('INSERT 0 1'))insert=true
  if(insert&&msg[0]===90&&msg[5]===73){lost=true;at=Date.now();return close()}
  if(!insert)client.write(msg)
 }
 })
 })
 await new Promise(r=>server.listen(56386,'127.0.0.1',r))
 const a=await cli(push,56386)
 server.close()
 const post=await snap(x),unit=post.history.at(-1)
 const report={i,start:a.start,ms:a.ms,exit:a.exit,lost,recoveryMs:Date.now()-at,before:pre.summary,after:post.summary,unit,delta:delta(pre.cat,post.cat),services:health()}
 save('fault'+i,report)
 ok(lost&&a.exit);ok.equal(post.history.length,i);ok.equal(unit.version,require('./map.json')[i-1].name.slice(0,14));ok.deepEqual(pre.history,post.history.slice(0,-1));ok.notEqual(pre.summary.catalog,post.summary.catalog);ok.deepEqual(pre.data,post.data)
}
async function timer(start){
 const a=await db('supabase_admin')
 try{
 if(start)await a.query(`create schema depclock;
 create table depclock.times(t timestamptz,ev text,idx text);
 create function depclock.log() returns event_trigger language plpgsql security definer set search_path='' as $$
 begin if tg_event='ddl_command_start' then insert into depclock.times values(clock_timestamp(),tg_event,null);
 else insert into depclock.times select clock_timestamp(),tg_event,object_identity from pg_event_trigger_ddl_commands() where object_type='index'; end if;end $$;
 create event trigger clk1 on ddl_command_start when tag in ('CREATE INDEX') execute function depclock.log();
 create event trigger clk2 on ddl_command_end when tag in ('CREATE INDEX') execute function depclock.log();`)
 else{
 const times=await rows(a,"select idx,extract(epoch from (t-prev))*1000 ms from (select *,lag(t) over (order by t) prev from depclock.times) r where idx is not null")
 save('indexes',times);console.log(times)
 await a.query('drop event trigger clk1;drop event trigger clk2;drop schema depclock cascade')
 }
 }finally{await a.end()}
}
const resources=()=>D('stats','--no-stream','--format','{{.Name}} {{.CPUPerc}} {{.MemUsage}}',...['db','rest','auth','rt','storage','peer'].map(id))
module.exports={load,lock,lossBefore,lossAfter,timer,resources}
