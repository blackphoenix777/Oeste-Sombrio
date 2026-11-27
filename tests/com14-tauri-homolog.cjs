// Shell real com frontend do checkout servido em loopback, perfil próprio e Auth de QA.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),http=require("node:http");
const {randomUUID}=require("node:crypto"),cp=require("node:child_process"),assert=require("node:assert/strict");
async function inWebview(contextPath,reportPath){
  const wait=async(test)=>{for(let i=0;i<150;i++){if(await test())return;await new Promise(r=>setTimeout(r,150));}throw Error("Estado esperado não apareceu");};
  let report;
  try {
    const context=await (await fetch(contextPath,{method:"POST"})).json();
    await wait(()=>window.OS?.getSupabaseClient?.()&&document.querySelector("#btn-login-submit")?.offsetWidth);
    if(!window.__TAURI_INTERNALS__||OS.SUPABASE_URL!=="https://igyupxczhczidfgtjiws.supabase.co")throw Error("Shell ou projeto incorreto");
    document.querySelector("#login-username").value=context.email;
    document.querySelector("#login-password").value=context.password;
    document.querySelector("#btn-login-submit").click();
    await wait(async()=> (await OS.getSupabaseClient().auth.getSession()).data.session?.user?.id===context.actor);
    await OS.openMesa(context.room);await OS.loadMesaCombat();OS.openMesaCombatTracker();OS.syncContextualActionBarSelection(context.token);
    const bar=()=>document.getElementById("mesa-action-bar-aim-box");
    await wait(()=>bar()?.dataset.aimDie==="d6");
    const s=OS.activeMesaState.combateAtivo;
    const ok=await OS.runMesaCombatAction("proximo",{p_versao:s.versao-1});
    const error=document.getElementById("mesa-tracker-feedback");
    if(ok||!error?.getClientRects().length||!error.textContent.includes("40001"))throw Error("Conflito real ausente ou invisível");
    const btn=[...bar().querySelectorAll("button")].find(x=>x.textContent==="Interromper mira");
    if(!btn)throw Error("Comando do Xerife ausente");
    let confirmed=false;const previous=window.confirm;
    window.confirm=msg=>{confirmed=msg.includes("Winchester")&&msg.includes("1d6");return confirmed;};
    try{btn.click();await wait(()=>bar()?.textContent.includes("Mira interrompida: ataque sofrido."));}finally{window.confirm=previous;}
    if(!confirmed)throw Error("Confirmação sem contexto");
    await OS.loadMesaCombat();if(bar().dataset.aimStatus!=="interrupted")throw Error("Estado divergente após releitura");
    report={ok:true,code:"40001",status:bar().dataset.aimStatus};
  } catch(e){report={ok:false,error:e.message};}
  await fetch(reportPath,{method:"POST",body:JSON.stringify(report)});
}
module.exports=async function desktop({pub,email,password,actor,room,token}){
  const origin="https://igyupxczhczidfgtjiws.supabase.co",root=path.resolve(__dirname,"../dist");
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),"com14-webview-"));
  const ctx="/ctx-"+randomUUID(),out="/out-"+randomUUID();let resolveReport,served=false;
  const report=new Promise(resolve=>{resolveReport=resolve;});let base;
  const server=http.createServer((req,res)=>{
    res.setHeader("Cache-Control","no-store");res.setHeader("Content-Security-Policy","default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' "+origin+" wss://igyupxczhczidfgtjiws.supabase.co ipc: http://ipc.localhost; form-action 'self'");
    const p=new URL(req.url,base).pathname;
    if(req.method==="POST"&&req.headers.origin===base){
      if(p===ctx&&!served){served=true;res.setHeader("Content-Type","application/json");res.end(JSON.stringify({email,password,actor,room,token}));return;}
      if(p===out){let text="";req.on("data",x=>{if(text.length<2000)text+=x});req.on("end",()=>{res.end();try{resolveReport(JSON.parse(text))}catch{resolveReport({ok:false,error:"Resultado ilegível"})}});return;}
    }
    if(req.method!=="GET"){res.writeHead(404);res.end();return;}
    const target=path.resolve(root,"."+(p==="/"?"/index.html":decodeURIComponent(p)));
    if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404);res.end();return;}
    let data=fs.readFileSync(target);
    if(target===path.join(root,"js/supabaseConfig.js"))data=data.toString().replace(/OS\.SUPABASE_URL = "[^"]+";/,'OS.SUPABASE_URL = "'+origin+'";').replace(/OS\.SUPABASE_ANON_KEY = "[^"]+";/,'OS.SUPABASE_ANON_KEY = "'+pub+'";');
    if(target===path.join(root,"index.html"))data=data.toString().replace("</body>","<script type='module'>("+inWebview.toString()+")("+JSON.stringify(ctx)+","+JSON.stringify(out)+");</script></body>");
    res.setHeader("Content-Type",({".html":"text/html;charset=utf-8",".js":"text/javascript;charset=utf-8",".json":"application/json",".css":"text/css",".png":"image/png",".svg":"image/svg+xml"})[path.extname(target)]||"application/octet-stream");res.end(data);
  });
  let proc,timer;
  try{
    await new Promise(r=>server.listen(0,"127.0.0.1",r));base="http://127.0.0.1:"+server.address().port;
    const config={identifier:"com.oestesombrio.qa.com14",build:{devUrl:base},app:{windows:[{label:"main",title:"COM-14 · Homologação QA",url:base}]},plugins:{updater:{endpoints:[]}}};
    cp.execFileSync("cargo",["build","--offline","--locked","--manifest-path",path.resolve(__dirname,"../src-tauri/Cargo.toml")],{env:{...process.env,QA_ADMIN_KEY:"",TAURI_CONFIG:JSON.stringify(config)},timeout:480000,stdio:"inherit"});
    const target=process.env.CARGO_TARGET_DIR||path.resolve(__dirname,"../src-tauri/target");
    proc=cp.spawn(path.join(target,"debug/app.exe"),[],{windowsHide:true,env:{...process.env,QA_ADMIN_KEY:"",APPDATA:scratch,LOCALAPPDATA:scratch,WEBVIEW2_USER_DATA_FOLDER:path.join(scratch,"webview")}});
    const result=await Promise.race([report,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Tempo limite do WebView de QA")),125000)})]);
    assert.ok(result.ok,result.error);console.log("PASS Tauri autenticado, 1d6, confirmação, interrupção, releitura e 40001 visível");
  } finally{
    clearTimeout(timer);
    if(proc&&proc.exitCode===null){const stopped=new Promise(r=>proc.once("exit",r));proc.kill();await stopped;}
    server.closeAllConnections();server.close();
    const resolved=fs.realpathSync(scratch);
    if(path.dirname(resolved).toLowerCase()!==fs.realpathSync(os.tmpdir()).toLowerCase()
       || !/^com14-webview-[a-zA-Z0-9]+$/.test(path.basename(resolved)))throw Error("Perfil temporário inesperado");
    try { fs.rmSync(resolved,{recursive:true,force:true,maxRetries:10,retryDelay:250}); }
    catch (error) {
      if(process.platform!=="win32" || !["EPERM","EBUSY","EACCES"].includes(error.code))throw error;
      cp.execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",
        "$ErrorActionPreference='Stop'; $dir=Get-Item -LiteralPath $env:COM14_SCRATCH; " +
        "if($dir.Parent.FullName -ine (Get-Item -LiteralPath $env:TEMP).FullName -or $dir.Name -cnotmatch '^com14-webview-[a-zA-Z0-9]+$' -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Perfil inesperado'}; " +
        "$match=[regex]::Escape($dir.Name)+'[\\\\/]'; " +
        "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Where-Object {$_.CommandLine -match $match} | ForEach-Object {Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue}; " +
        "if(@(Get-ChildItem -LiteralPath $dir.FullName -Recurse -Force -Attributes ReparsePoint).Count){throw 'Perfil redirecionado'}; Remove-Item -LiteralPath $dir.FullName -Recurse -Force"
      ],{env:{...process.env,COM14_SCRATCH:resolved,QA_ADMIN_KEY:""},windowsHide:true,timeout:20000});
    }
  }
};
