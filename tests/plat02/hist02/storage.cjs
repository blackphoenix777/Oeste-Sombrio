const {id,run,verify,jwt,pwd}=require('./env.cjs')
verify('db')
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const key=role=>{let x=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+7200});return x+'.'+require('crypto').createHmac('sha256',jwt).update(x).digest('base64url')}
run('storage','supabase/storage-api:v1.98.7',5000,{ANON_KEY:key('anon'),SERVICE_KEY:key('service_role'),PGRST_JWT_SECRET:jwt,AUTH_JWT_SECRET:jwt,POSTGREST_URL:'http://'+id('rest')+':3000',DATABASE_URL:'postgres://supabase_storage_admin:'+pwd+'@'+id('db')+':5432/postgres',FILE_SIZE_LIMIT:'8388608',STORAGE_BACKEND:'file',FILE_STORAGE_BACKEND_PATH:'/var/lib/storage',TENANT_ID:'stub',REGION:'local',GLOBAL_S3_BUCKET:'local',ENABLE_IMAGE_TRANSFORMATION:'false',DATABASE_POOL_SIZE:'4',LOG_LEVEL:'error',NODE_OPTIONS:'--max-old-space-size=144'},240,['--tmpfs','/var/lib/storage:rw,size=32m,mode=1777'])
