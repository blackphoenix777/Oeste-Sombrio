const fs=require('fs'),ok=require('assert/strict'),{db,hash}=require('./env.cjs')
const {snap,health,delta}=require('./stage.cjs'),{cli,save,push,folder}=require('./cli.cjs'),map=require('./map.json')
const register=async (x,i,original=false)=>{
 const a=await db('supabase_admin')
 const pre=await snap(x),stamp=map[i-1].name.slice(0,14)
 ok.equal(pre.history.length,i-1);ok(/^\d{14}$/.test(stamp))
 await a.query(`begin;
 create schema dep02;
 create table dep02.log(t xid8 default pg_current_xact_id(),cmd text,ms numeric);
 create function dep02.trace() returns event_trigger language plpgsql security definer set search_path='' as $$
 begin insert into dep02.log(cmd,ms) values(tg_tag,extract(epoch from clock_timestamp())*1000);end $$;
 create event trigger dep02_watch on ddl_command_end when tag in ('ALTER TABLE','CREATE INDEX','CREATE TRIGGER','CREATE FUNCTION') execute function dep02.trace();
 create function dep02.block() returns trigger language plpgsql security definer set search_path='' as $$
 declare n int; first_tx xid8;
 begin
 if new.version='${stamp}' then
 select count(*), (array_agg(t order by ms))[1] into n,first_tx from dep02.log where ${original?'true':"cmd='CREATE FUNCTION'"};
 raise exception 'DEP02_REG_DDL_%_TX_%_HIST_%',n,first_tx,pg_current_xact_id();
 end if;
 return new;end $$;
 create trigger dep02_fault before insert on supabase_migrations.schema_migrations for each row execute function dep02.block();
 truncate dep02.log;commit`)
 const injected=await snap(x)
 const r=await cli(push)
 const failed=await snap(x)
 const m=(r.err+r.out).match(/DEP02_REG_DDL_(\d+)_TX_(\d+)_HIST_(\d+)/)
 const log=(await a.query("select cmd,count(*) from dep02.log group by 1 order by 1")).rows
 await a.query('begin;drop event trigger dep02_watch;drop trigger dep02_fault on supabase_migrations.schema_migrations;drop schema dep02 cascade;commit')
 await a.end()
 const post=await snap(x)
 const result={i,original,start:r.start,ms:r.ms,exit:r.exit,marker:m?.[0],committed:log,pre:pre.summary,injected:injected.summary,failed:failed.summary,post:post.summary,delta:delta(pre.cat,post.cat),services:health()}
 save((original?'orig':'reg')+i,result)
 console.log(i,r.exit,m?.[0],post.summary.n,result.delta.added.length,result.delta.changed.length)
 if(!m){console.log(r.err.slice(-600));throw Error('sem confirmação de injeção')}
 ok(r.exit&&+m[1]>0);ok.deepEqual(pre.history,post.history)
 if(!original||m[2]===m[3]){ok.deepEqual(failed,injected);ok.deepEqual(pre,post);ok.equal(m[2],m[3]);return true}
 ok.notEqual(pre.summary.catalog,post.summary.catalog)
 return false
}
if(require.main===module)(async()=>{
 const x=await db()
 try{console.log('atômica?',await register(x,40,true))}finally{await x.end()}
})()
module.exports={register}
