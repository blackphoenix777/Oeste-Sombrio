//! Commands for the main window. No client-supplied target, URL, headers or proxy.
use crate::{update_http, update_origin, NEXT_LAUNCH, UPDATE_BUSY};
use serde_json::{json, Value};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use std::time::Duration;
use tauri::{ipc::Channel, Manager, Resource, Webview};
use tauri_plugin_updater::{RemoteRelease, RemoteReleaseInner, Update, UpdaterExt};

const TARGET: &str = "windows-x86_64-nsis";
const ORIGIN: &str = "Installation not confirmed";
const CHANNEL: &str = "Outside update channel";
const PACKAGE: &str = "Incompatible package";
struct Offer {
    update: Update,
    started: AtomicBool,
    verified: Mutex<Option<Vec<u8>>>,
}
impl Resource for Offer {}

fn check_installation(w: &Webview) -> Result<(), String> {
    if w.label() != "main" || !update_origin::eligible(&w.package_info().version.to_string()) {
        return Err(ORIGIN.into());
    }
    Ok(())
}

fn check_asset(update: &Update) -> Result<(), String> {
    let release: RemoteRelease =
        serde_json::from_value(update.raw_json.clone()).map_err(|_| PACKAGE)?;
    let RemoteReleaseInner::Static { platforms } = release.data else {
        return Err(PACKAGE.into());
    };
    if platforms.len() != 1
        || !platforms.contains_key(TARGET)
        || update.signature.trim().is_empty()
        || !update_http::asset(&update.download_url, &update.version)
    {
        return Err(PACKAGE.into());
    }
    Ok(())
}

#[tauri::command]
pub async fn channel_check(webview: Webview) -> Result<Option<Value>, String> {
    check_installation(&webview)?;
    let config = webview.config().plugins.0.get("updater").ok_or(CHANNEL)?;
    let cfg: tauri_plugin_updater::Config =
        serde_json::from_value(config.clone()).map_err(|_| CHANNEL)?;
    if !cfg.require_signed_version
        || cfg.dangerous_accept_invalid_certs
        || cfg.dangerous_accept_invalid_hostnames
        || cfg.dangerous_insecure_transport_protocol
        || cfg.endpoints.len() != 1
        || !update_http::initial(&cfg.endpoints[0])
    {
        return Err(CHANNEL.into());
    }
    let route = update_http::Route::default();
    let transport = route.clone();
    let client = webview
        .updater_builder()
        .endpoints(cfg.endpoints)
        .map_err(|_| CHANNEL)?
        .target(TARGET)
        .timeout(Duration::from_secs(30))
        .no_proxy()
        .version_comparator(|current, release| release.version > current)
        .configure_client(move |client| transport.configure(client))
        .build()
        .map_err(|_| CHANNEL)?;
    let Some(update) = client.check().await.map_err(|_| CHANNEL)? else {
        return Ok(None);
    };
    check_asset(&update)?;
    if !route.matches(&update.version) {
        return Err(PACKAGE.into());
    }
    let mut result = json!({"version":update.version,"currentVersion":update.current_version,"body":update.body});
    let rid = webview.resources_table().add(Offer {
        update,
        started: AtomicBool::new(false),
        verified: Mutex::new(None),
    });
    result["rid"] = json!(rid);
    Ok(Some(result))
}

fn guarded(w: &Webview, rid: u32) -> Result<std::sync::Arc<Offer>, String> {
    check_installation(w)?;
    if !UPDATE_BUSY.load(Ordering::SeqCst) {
        return Err("Update not active".into());
    }
    let offer = w.resources_table().get::<Offer>(rid).map_err(|_| PACKAGE)?;
    check_asset(&offer.update)?;
    Ok(offer)
}

#[tauri::command]
pub async fn channel_download(
    webview: Webview,
    rid: u32,
    on_event: Channel<Value>,
) -> Result<(), String> {
    let offer = guarded(&webview, rid)?;
    if offer.started.swap(true, Ordering::SeqCst) {
        return Err(PACKAGE.into());
    }
    let mut update = offer.update.clone();
    update.timeout = Some(Duration::from_secs(600));
    let mut first = true;
    let bytes = update
        .download(
            |n, length| {
                if first {
                    first = false;
                    let _ =
                        on_event.send(json!({"event":"Started","data":{"contentLength":length}}));
                }
                let _ = on_event.send(json!({"event":"Progress","data":{"chunkLength":n}}));
            },
            || {
                let _ = on_event.send(json!({"event":"Finished"}));
            },
        )
        .await
        .map_err(|e| match e {
            tauri_plugin_updater::Error::SignedVersionMismatch { .. }
            | tauri_plugin_updater::Error::MissingSignedVersion => "signed for version",
            tauri_plugin_updater::Error::Minisign(_)
            | tauri_plugin_updater::Error::Base64(_)
            | tauri_plugin_updater::Error::SignatureUtf8(_) => "signature",
            _ => "Transfer failed",
        })?;
    *offer.verified.lock().map_err(|_| PACKAGE)? = Some(bytes);
    Ok(())
}

#[tauri::command]
pub fn channel_install(webview: Webview, rid: u32) -> Result<(), String> {
    let offer = guarded(&webview, rid)?;
    let dir = webview.path().app_local_data_dir().map_err(|_| PACKAGE)?;
    let marker = NEXT_LAUNCH.get().ok_or(PACKAGE)?;
    let expected = format!("{}\n{}", offer.update.version, marker);
    if std::fs::read_to_string(dir.join("update-expected.txt")).map_err(|_| PACKAGE)? != expected {
        return Err(PACKAGE.into());
    }
    let bytes = offer
        .verified
        .lock()
        .map_err(|_| PACKAGE)?
        .take()
        .ok_or(PACKAGE)?;
    let update = offer.update.clone().restart_after_install(true);
    update.verify(&bytes).map_err(|_| "signature")?;
    update
        .install(&bytes)
        .map_err(|_| "Installer refused".into())
}
