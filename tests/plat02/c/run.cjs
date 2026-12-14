const {db,verify,file}=require('./env.cjs'),fs=require('fs'),mod=process.argv[2];
(async()=>{verify('db');let x=await db(),y=await db()
try{const res=await require('./'+mod+'.cjs')(x,y);fs.writeFileSync(mod+'-results.json',JSON.stringify(res,null,2)); console.log(mod,res.length,'OK')}
catch(e){console.log(e.code,e.message.slice(0,330),e.where?.slice(0,450),e.stack.split('\n').filter(x=>x.includes('.cjs')).slice(-4));process.exitCode=1}finally{await x.end();await y.end()}})()
