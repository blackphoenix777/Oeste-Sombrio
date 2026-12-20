use tauri::{Manager, Resource, Webview, ipc::Channel};
use tauri_plugin_updater::Update;
use serde_json::{Value,json};
use std::io::Write;

struct Inert(Vec<u8>);
impl Resource for Inert {}

#[tauri::command]
pub async fn qa_download(webview: Webview, rid:u32, on_event:Channel<Value>, timeout:u64) -> Result<u32,String> {
    let old=webview.resources_table().get::<Update>(rid).map_err(|_|"rid")?;
    let mut update=(*old).clone();
    update.timeout=Some(std::time::Duration::from_millis(timeout.min(15000)));
    let mut first=true;
    let bytes=update.download(|n,len|{
        if first {
            first=false;
            let _=on_event.send(json!({"event":"Started","data":{"contentLength":len}}));
        }
        let _=on_event.send(json!({"event":"Progress","data":{"chunkLength":n}}));
    },||{let _=on_event.send(json!({"event":"Finished"}));}).await.map_err(|e| e.to_string())?;
    Ok(webview.resources_table().add(Inert(bytes)))
}

#[tauri::command]
pub fn qa_install(webview:Webview,update_rid:u32,bytes_rid:u32,restart_after_install:bool)->Result<(),String>{
    let dir=webview.path().app_local_data_dir().map_err(|_|"dir")?;
    let mut audit=std::fs::OpenOptions::new().create(true).append(true).open(dir.join("qa.txt")).map_err(|_|"audit")?;
    writeln!(audit,"called").map_err(|_|"audit")?;
    let update=webview.resources_table().get::<Update>(update_rid).map_err(|_|"update")?;
    let data=webview.resources_table().get::<Inert>(bytes_rid).map_err(|_|"data")?;
    update.verify(&data.0).map_err(|_|"signature")?;
    if data.0!=vec![65u8;131072] || !restart_after_install || !super::UPDATE_BUSY.load(std::sync::atomic::Ordering::SeqCst)
        || !std::fs::read_to_string(dir.join("update-expected.txt")).map_err(|_|"receipt")?.starts_with("1.4.11\n--oeste-update="){
        return Err("guard".into());
    }
    writeln!(audit,"verified").map_err(|_|"audit")?;
    if dir.join("refuse").exists(){return Err("QA refusal".into())}
    writeln!(audit,"inert").map_err(|_|"audit")?;
    Ok(())
}

#[test]
fn asset_policy(){
    let suffix="/blackphoenix777/Oeste-Sombrio/releases/download/v1.4.11/Dark.West.Character.Sheet_1.4.11_x64-setup.exe";
    for (prefix,pass) in [("https://github.com",true),("http://github.com",false),("https://github.com.invalid",false),("https://user@github.com",false),("https://github.com:8443",false)] {
        let r=serde_json::from_value(json!({"version":"1.4.11","platforms":{"windows-x86_64-nsis":{"url":format!("{prefix}{suffix}"),"signature":"fixture"}}})).unwrap();
        assert_eq!(super::official_asset(&r),pass);
    }
}
