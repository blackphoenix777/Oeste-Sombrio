// Adapted from FINAL-03C.2. Built separately, never linked to the game.
mod update_http;

use serde_json::Value;
use std::fs;
use tauri_plugin_updater::{Error, UpdaterExt};

const TARGET: &str = "windows-x86_64-nsis";

fn main() {
    let config: Value = serde_json::from_str(include_str!("tauri.conf.json")).unwrap();
    let updater = &config["plugins"]["updater"];
    assert_eq!(updater["requireSignedVersion"], true);
    let mut context = tauri::test::mock_context(tauri::test::noop_assets());
    context.config_mut().identifier = "local.release.verifier".to_owned();
    context.config_mut().plugins.0.insert("updater".into(), updater.clone());
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context).unwrap();
    let client = app.updater_builder().target(TARGET).no_proxy().build().unwrap();

    let version = config["version"].as_str().unwrap();
    let name = format!("Dark.West.Character.Sheet_{version}_x64-setup.exe");
    let manifest: Value = serde_json::from_slice(&fs::read("latest.json").unwrap()).unwrap();
    let entry = &manifest["platforms"][TARGET];
    assert_eq!(manifest["platforms"].as_object().unwrap().len(), 1, "platform");
    assert_eq!(entry["signature"], fs::read_to_string(format!("{name}.sig")).unwrap(), "signature");
    let update = client.restore_update(manifest.clone()).unwrap().expect("no update");
    assert_eq!(update.signature, entry["signature"].as_str().unwrap());
    assert_eq!(update.download_url.as_str(), entry["url"].as_str().unwrap());
    let bytes = fs::read(&name).unwrap();
    if let Err(e) = update.verify(&bytes) {
        let reason = match e {
            Error::MissingSignedVersion => "MissingSignedVersion",
            Error::SignedVersionMismatch { .. } => "SignedVersionMismatch",
            Error::Minisign(_) => "Minisign",
            Error::Base64(_) => "Base64",
            _ => "verification failed",
        };
        eprintln!("{reason}");
        std::process::exit(1);
    }
    assert_eq!(update.version, version);
    assert_eq!(manifest["version"], version);
    assert!(update_http::asset(&update.download_url, version));
    println!("Update::verify OK {version}");
}
