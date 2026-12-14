// Synthetic backend. Exercises the actual browser modules without a client key.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const root = path.resolve(__dirname, "../../dist");
const temp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "plat03-persistence-"));
async function run() {
  const result = document.getElementById("result");
  const passed = [];
  function check(ok, name) { if (!ok) throw Error(name); passed.push(name); }
  try {
    for (const name of ["config", "state", "ui", "dice", "modal", "cylinder", "skills", "combat", "storage",
      "equipment", "equipCatalog", "gameData", "catalogModal", "inventoryUI", "magiasUI", "characterManager",
      "individual6B", "homeScreen", "mesaScreen", "mesaMaps", "turnTracker", "mesaTokenStatus", "mesaNotes", "mesaDeliveries", "stash"]) {
      await import("/js/" + name + ".js");
    }
    const OS = window.OS, s = OS.activeMesaState;
    OS.$ = id => document.getElementById(id);
    const { confirmSaves, atRest } = await import("/js/updateSafety.js");
    const ticks = () => new Promise(r => setTimeout(r, 0));
    let remote = { id: "sheet", dados: { nome: "Sintetica" }, updated_at: "1" };
    let ack = false, uploaded = false, notes, npc, scene, release, conflict = false;
    function query(table) {
      let values;
      const q = {
        eq: () => q, is: () => q, select: () => q, maybeSingle: () => q, order: () => q,
        update(v) { values = v; return q; },
        then(resolve) {
          if (table === "itens_entregues_pendentes") return resolve({data:ack ? [] : [
            {id:"receipt", quantidade:2, item_data:{nome:"Caderno", group:"material",listId:"material"}}
          ]});
          if (table === "fichas") {
            if (values && conflict) return resolve(conflict===true ? {data:null} : {error:{code:conflict},status:409});
            if (values) remote = { ...remote, ...structuredClone(values) };
            return resolve({data:structuredClone(remote)});
          }
          if (table === "mesas" && values?.notas_mestre) {
            notes = values.notas_mestre;
            return resolve({data:[{notas_mestre_versao:2}]});
          }
          if (table === "mesas" && values?.npcs_mesa) {
            npc = values.npcs_mesa;
            return resolve({data:{id:"room"}});
          }
          resolve({data:[]});
        }
      };
      return q;
    }
    OS.getSupabaseClient = () => ({
      from:query,
      rpc:async (name, args) => {
        if (name === "plat02_ler_stash") return {data:{habilitado:false,protegido:false,xerife:s.isMestre}};
        if (name === "confirmar_entrega_item") {
          if (!remote.dados.inventoryItems?.some(i => i.id === "receipt" && i.qty === 2)) throw Error("early ack");
          ack = true;
        }
        if (name === "salvar_cena_6b") {
          scene = structuredClone(args);
          return new Promise(r => { release = () => r({data:4}); });
        }
        return {data:[]};
      },
      storage:{from:()=>({
        upload:async (key, file) => {uploaded = key.startsWith("user/") && file.size > 0;return {data:{path:key}};},
        getPublicUrl:()=>({data:{publicUrl:location.origin + "/portrait.png"}})
      })}
    });
    OS.authSession = {userId:"user"};
    OS.isAuthenticated = () => true;
    OS.getCurrentUserId = async () => "user";
    OS.loadMesaTokens = async () => {};
    OS.renderMesaCombat = OS.renderMesaNpcsList = OS.renderMesaFloatingPopups = OS.renderMesaSceneCards = () => {};
    OS.renderMesasMock = OS.switchMesaSidebarTab = OS.renderMesaMapTokens = () => {};
    OS.renderSkills(); OS.renderCombat(); OS.initCylinder();
    OS.isReadOnlySheet = false;
    OS.$("nome").value = "Sintetica";
    OS.setCharacterMoney(41.75);
    Object.assign(s,{mesaId:"room",currentUserId:"user",playerFichaId:"sheet",isMestre:false,_ownPlayerSheetDados:{...remote.dados}});
    await OS.processMesaDeliveries();
    check(ack && !s.deliveryError && Number(remote.dados.dinheiro)===41.75,
      "entrega salva antes do recibo e saldo persistido "+JSON.stringify([ack,s.deliveryError,remote.dados.dinheiro]));
    await OS.processMesaDeliveries();
    check(OS.collectInventoryState().filter(i=>i.id==="receipt").length===1,"entrega sem duplicidade");
    const confirmed = structuredClone(remote.dados.inventoryItems);
    remote.dados.inventoryItems = [{id:"external",qty:1}];
    OS.addInventoryItem({nome:"Mapa"},1,"material","material",null,"solto");
    OS.renderInventory();
    check(!(await OS.saveActivePlayerMesaSheet()) && remote.dados.inventoryItems[0].id==="external","conflito real de inventário preserva remoto");
    remote.dados.inventoryItems = confirmed;
    conflict=true;
    check(await OS.onSheetSavedHook(OS.collectState())===false,"ficha vinculada sem linha confirmada");
    for (const code of ["55P03","PT409"]) {
      conflict=code;
      const draft=JSON.stringify(OS.collectInventoryState());
      check(!await OS.onSheetSavedHook(OS.collectState()) && !await OS.leaveMesaScreen() &&
        s.mesaId==="room" && JSON.stringify(OS.collectInventoryState())===draft, code+" mantém visita e rascunho");
    }
    conflict=false;
    check(await OS.onSheetSavedHook(OS.collectState())===true,"ficha vinculada confirmada");
    OS.setCharacterMoney(52);
    OS.scheduleSave();
    await OS.leaveMesaScreen();
    check(!OS.saveTimer && !s.mesaId && Number(remote.dados.dinheiro)===52,"saída aguarda debounce da ficha vinculada");
    const png = await new Promise(r => document.createElement("canvas").toBlob(r));
    const url = await OS.uploadCharacterPortraitFile(new File([png],"pic.png",{type:"image/png"}),{skipSheetApply:true});
    check(uploaded && url?.includes("portrait.png"),"upload de retrato");
    Object.assign(s,{mesaId:"room",currentUserId:"user",isMestre:true,playerFichaId:null,mesa:{id:"room",notas_mestre:[]},activeMapId:"map",sceneBaseVersion:3,
      gmEditingSheet:{mode:"mesa-npc",mesaNpcId:"npc"},npcsMesa:[{mesaNpcId:"npc",name:"Antes",data:{}}]});
    const map=s.activeMapId;
    s.activeMapId=null;
    s.sceneCreatures=[];
    OS.persistMesaSceneImmediateLocal();
    await OS.restoreMesaSceneState({id:"room",versao_cena_6b:3,cena_ativa:[]});
    check(!s.sceneWrite && !scene,"espelho idêntico não grava antes de carregar mapa");
    s.activeMapId=map;
    const item = await OS.saveActiveGmEditedSheet({nome:"Depois",isCriatura:false});
    check(item && npc?.[0].name==="Depois","editor do Xerife");
    s.gmEditingSheet=null;
    OS.initMesaNotes();
    OS.createMesaNote("arquivo","Nota",null);
    const field=document.querySelector("#mesa-notes-popups textarea");
    field.value="Mudanca"; field.dispatchEvent(new Event("input"));
    check(OS.hasPendingMesaNotes(),"notas pendentes");
    s.sceneCreatures=[{instanceId:"instance",data:{nome:"Teste"}}];
    OS.scheduleMesaSceneSave();
    const leaving=OS.leaveMesaScreen();
    await ticks(); await ticks();
    check(notes?.[0].conteudo==="Mudanca" && !OS.hasPendingMesaNotes(),"notas confirmadas na saída");
    check(scene?.p_mapa==="map" && scene.p_cena[0].instanceId==="instance" && s.mesaId==="room","aguardou cena antes de limpar mapa");
    release();
    await leaving;
    check(!s.activeMapId && !s.mesaId && !s.sceneWrite && !s.sceneSaveTimer,"saída limpa após gravação");
    try { await confirmSaves(); } catch (e) {
      throw Error("safety "+JSON.stringify({rest:atRest(),timer:!!OS.saveTimer,delivery:s.deliveryError,
        markers:Object.keys(localStorage).filter(k=>k.startsWith("oeste.")),modal:document.querySelector(".modal-overlay.open, dialog[open]")?.id,
        conflict:s.sceneVersionConflict,updates:Object.keys(s.pendingLocalTokenUpdates||{}).length}));
    }
    Object.assign(s,{mesaId:"room",activeMapId:"map",currentUserId:"user",isMestre:true});
    OS.scheduleSave();
    OS.invalidateMesaAuthority(true);
    check(!OS.activeCharacterFilename && !s.mesaId && !s.currentUserId && !s.activeMapId && !OS.saveTimer,"invalidação de contexto");
    result.textContent="PASS: "+passed.join(" | ");
  } catch(error) { result.textContent="FAIL: "+error.stack+" | "+passed.join(" | "); }
}
const html = fs.readFileSync(path.join(root,"index.html"),"utf8")
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")
  .replace("</body>",'<pre id="result"></pre><script type="module">('+run.toString()+')();</script></body>');
const server=http.createServer((req,res)=>{
  if(req.url==="/test")return res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:"}).end(html);
  const file=path.resolve(root,"."+req.url.split("?")[0]);
  if(!file.startsWith(root+path.sep)||file.endsWith("supabaseConfig.js")||!fs.existsSync(file))return res.writeHead(404).end();
  res.writeHead(200,{"Content-Type":file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"application/octet-stream"}).end(fs.readFileSync(file));
});
server.listen(0,"127.0.0.1",async()=>{
  try{
    const result=await require("../browser-harness.cjs")("http://127.0.0.1:"+server.address().port+"/test",temp,path.join(temp,"test.png"));
    console.log(result);
    if(!result.startsWith("PASS:")) process.exitCode=1;
  } finally {server.close();}
});
