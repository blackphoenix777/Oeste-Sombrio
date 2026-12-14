const {D,verify,id,db,pwd,jwt,base,run}=require('./env.cjs')
;(async()=>{
 verify('db')
 let a=await db('supabase_admin')
 await a.query("create schema if not exists _realtime authorization supabase_admin")
 for(let role of ['supabase_auth_admin','authenticator'])await a.query("alter role "+role+" password '"+pwd+"'")
 await a.query("create extension if not exists plpgsql_check schema extensions")
 console.log((await a.query("select * from pg_create_logical_replication_slot('plat02check','wal2json',true)")).rows)
 await a.end()

 const url=user=>'postgres://'+user+':'+pwd+'@'+id('db')+':5432/postgres'
 if(process.argv[2]!=='rt'){
 if(process.argv[2]==='auth'){verify('auth');D('stop',id('auth'));D('rm','-v',id('auth'))}
 run('auth','supabase/gotrue:v2.199.0',9999,{GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:url('supabase_auth_admin'),GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:'9999',API_EXTERNAL_URL:'http://127.0.0.1:56382',GOTRUE_SITE_URL:'http://127.0.0.1:56382',GOTRUE_JWT_SECRET:jwt,GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',GOTRUE_EXTERNAL_EMAIL_ENABLED:'true',GOTRUE_MAILER_AUTOCONFIRM:'true',GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED:'true',GOTRUE_RATE_LIMIT_EMAIL_SENT:'100',GOTRUE_RATE_LIMIT_ANONYMOUS_USERS:'100'},120)
 if(process.argv[2]==='auth')return
 run('rest','postgrest/postgrest:v14.18',3000,{PGRST_DB_URI:url('authenticator'),PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:jwt,PGRST_DB_POOL:'5'},120)
 }else if(D('inspect',id('rt'),'--format','{{index .Config.Labels "suite"}} {{.State.Status}}')==='plat02-b1697378 exited') D('rm','-v',id('rt'))
 run('rt','supabase/realtime:v2.177.1',4000,{PORT:'4000',DB_HOST:id('db'),DB_PORT:'5432',DB_NAME:'postgres',DB_USER:'supabase_admin',DB_PASSWORD:pwd,DB_AFTER_CONNECT_QUERY:'SET search_path TO _realtime',DB_ENC_KEY:'supabaserealtime',METRICS_JWT_SECRET:jwt,API_JWT_SECRET:jwt,SECRET_KEY_BASE:base,ERL_AFLAGS:'+S 2:2 +SDcpu 1 +SDio 1 -proto_dist inet_tcp',DNS_NODES:"''",RLIMIT_NOFILE:'10000',APP_NAME:'realtime',SEED_SELF_HOST:'true',RUN_JANITOR:'false',DB_POOL_SIZE:'3',SELF_HOST_TENANT_NAME:'realtime-dev',DISABLE_TELEMETRY:'true'},360,['--hostname','realtime-dev.supabase-realtime'])
})().catch(e=>{console.log(e.message.replaceAll(pwd,'***'));process.exit(1)})
