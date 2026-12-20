//! Child of a byte-for-byte copy of update_http.rs. No HTTP calls here.
use super::{asset, initial, Route, Url};
use serde_json::{json, Value};
use tauri_plugin_updater::{Error, UpdaterExt};

fn read_input() -> Value {
    serde_json::from_reader(std::io::stdin().lock()).expect("invalid QA input")
}

#[test]
fn verify() {
    let fixture = read_input();
    let mut context = tauri::test::mock_context(tauri::test::noop_assets());
    context.config_mut().identifier = "local.qa.signatures".to_owned();
    context.config_mut().plugins.0.insert("updater".into(), json!({
        "pubkey":fixture["pubkey"], "requireSignedVersion":true,
        "endpoints":["https://127.0.0.1:1/inert"]
    }));
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context).unwrap();
    let client = app.updater_builder().target("windows-x86_64-nsis").no_proxy().build().unwrap();
    let run = |version:&str, signature:&str, bytes:&[u8]| {
        let manifest = json!({"version":version,"platforms":{"windows-x86_64-nsis":{
            "url":"https://127.0.0.1:1/sample.txt","signature":signature
        }}});
        let update = client.restore_update(manifest).unwrap().unwrap();
        match update.verify(bytes) {
            Ok(()) => "accepted",
            Err(Error::MissingSignedVersion) => "missingVersion",
            Err(Error::SignedVersionMismatch {..}) => "versionMismatch",
            Err(Error::Minisign(_)) => "minisign",
            Err(Error::Base64(_)) => "encoding",
            Err(_) => "other",
        }
    };
    if let Some(path) = fixture["historicalPath"].as_str() {
        let image = std::fs::read(path).unwrap();
        let result = run("1.4.10",fixture["signature"].as_str().unwrap(), &image);
        println!("RESULT={}",json!({"historical":result}));
        assert_eq!(result,"missingVersion");
        return;
    }
    let bytes = vec![65u8; 131072];
    let mut modified = bytes.clone();
    modified[123] ^= 1;
    let v = fixture["version"].as_str().unwrap();
    let sig = fixture["good"].as_str().unwrap();
    let rows = json!({
        "correct":run(v,sig,&bytes),
        "different":run("1.4.12",sig,&bytes),
        "withoutVersion":run(v,fixture["missing"].as_str().unwrap(),&bytes),
        "invalid":run(v,"!invalid!",&bytes),
        "changed":run(v,sig,&modified),
        "truncated":run(v,sig,&bytes[..1024]),
    });
    println!("RESULT={rows}");
    assert_eq!(rows,json!({"correct":"accepted","different":"versionMismatch",
        "withoutVersion":"missingVersion","invalid":"encoding","changed":"minisign","truncated":"minisign"}));
}

// Receives a complete route over stdin, never through arguments or files.
// Rebuild route state for each decision, including release-to-version binding.
fn allowed(data: &Value) -> bool {
    let route = Route::default();
    for kind in ["manifest","package"] {
        let Some(list) = data[kind].as_array() else { return kind=="package" };
        if list.is_empty() {return false;}
        let mut past = vec![];
        for item in list {
            let Some(text) = item["url"].as_str() else {return false};
            let Ok(url) = Url::parse(text) else {return false};
            if past.is_empty() {
                if kind=="manifest" {
                    if !initial(&url) {return false;}
                } else {
                    let Some(v)=data["version"].as_str() else {return false};
                    if !route.matches(v) || !asset(&url,v) {return false;}
                }
            } else if item["from"].as_u64()!=Some(302) || !route.follow(&past,&url) {
                return false;
            }
            past.push(url);
        }
    }
    true
}

#[test]
fn policy() {
    println!("RESULT={}",allowed(&read_input()));
}
