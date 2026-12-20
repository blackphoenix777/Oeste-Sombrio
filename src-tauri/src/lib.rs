use std::fs;
use std::path::PathBuf;
use serde::{Serialize, Deserialize};
use std::time::SystemTime;
use tauri::{AppHandle, Manager};
use std::sync::atomic::{AtomicBool, Ordering};

// The Windows updater hides the window before ShellExecuteW, including on
// launch failure. Keep the close interlock outside the resource table it clears.
static UPDATE_BUSY: AtomicBool = AtomicBool::new(false);

// The updater forwards Tauri's current arguments via NSIS /ARGS or MSI
// LAUNCHAPPARGS. Rotate the correlation value on every boot. It grants no
// privileges and is never used to execute a command or select a package.
const REOPEN: &str = "--oeste-update=";
static NEXT_LAUNCH: std::sync::OnceLock<String> = std::sync::OnceLock::new();

#[cfg(windows)]
fn allow_boot(identifier: &str, version: &str) -> std::io::Result<bool> {
  let dir = std::env::var_os("LOCALAPPDATA")
    .ok_or_else(|| std::io::Error::other("LOCALAPPDATA indisponível"))?;
  let path = PathBuf::from(dir).join(identifier).join("update-expected.txt");
  let receipt = match fs::read_to_string(&path) {
    Ok(value) => value,
    Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(true),
    Err(e) => return Err(e),
  };
  if let Some((target, marker)) = receipt.split_once('\n') {
    if target == version && marker.starts_with(REOPEN) && std::env::args_os().skip(1).any(|arg| arg == marker) {
      return Ok(true);
    }
  }
  // Failed/cancelled installation: a later, explicit manual recovery only.
  // Never let the mere passage of time automatically start an older version.
  if fs::metadata(path)?.modified()?.elapsed().unwrap_or_default().as_secs() < 90 {
    return Ok(false);
  }
  #[link(name = "user32")]
  extern "system" {
    fn MessageBoxW(hwnd: *mut std::ffi::c_void, text: *const u16, caption: *const u16, flags: u32) -> i32;
  }
  let message: Vec<u16> = "Atualização sem confirmação. Só abra se o instalador já tiver terminado ou sido cancelado. Deseja abrir a versão instalada?\0".encode_utf16().collect();
  let title: Vec<u16> = "Atualização pendente\0".encode_utf16().collect();
  // MB_YESNO | MB_ICONWARNING | MB_DEFBUTTON2. Both strings live through the call.
  Ok(unsafe { MessageBoxW(std::ptr::null_mut(), message.as_ptr(), title.as_ptr(), 0x134) } == 6)
}

// The plugin exits without a WebView unload/flush. Persist only the expected
// version, synchronously, before handing off. Never execute data from this file.
#[tauri::command]
fn update_receipt(window: tauri::WebviewWindow, target: Option<String>) -> Result<Option<String>, String> {
  use std::io::Write;
  if window.label() != "main" {
    return Err("Janela inválida".into());
  }
  let dir = window.path().app_local_data_dir().map_err(|e| e.to_string())?;
  let path = dir.join("update-expected.txt");
  if let Some(version) = target {
    if !UPDATE_BUSY.load(Ordering::SeqCst) || version.is_empty() || version.len() > 128
        || !version.bytes().all(|b| b.is_ascii_alphanumeric() || b".+-".contains(&b)) {
      return Err("Versão inválida".into());
    }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let mut file = fs::OpenOptions::new().write(true).create_new(true).open(&path)
      .map_err(|e| e.to_string())?;
    let receipt = format!("{}\n{}", version, NEXT_LAUNCH.get().expect("startup marker"));
    if let Err(e) = file.write_all(receipt.as_bytes()).and_then(|_| file.sync_all()) {
      drop(file);
      let _ = fs::remove_file(path);
      return Err(e.to_string());
    }
    Ok(None)
  } else {
    match fs::read_to_string(&path) {
      Ok(version) => {
        fs::remove_file(path).map_err(|e| e.to_string())?;
        Ok(Some(version.lines().next().unwrap_or_default().to_owned()))
      }
      Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
      Err(e) => Err(e.to_string()),
    }
  }
}

#[tauri::command]
fn update_window_guard(window: tauri::WebviewWindow, active: bool, recover: bool) -> Result<(), String> {
  if window.label() != "main" {
    return Err("Janela inválida".into());
  }
  UPDATE_BUSY.store(active, Ordering::SeqCst);
  if !active && recover {
    window.show().map_err(|err| err.to_string())?;
    let _ = window.unminimize();
    let _ = window.set_focus();
  }
  Ok(())
}

// One lock per Windows profile and application identity. No stale PID file
// after a crash. The OS releases the lock when the updater exits the process.
#[cfg(windows)]
fn instance_lock(identifier: &str) -> std::io::Result<Option<fs::File>> {
  let base = std::env::var_os("LOCALAPPDATA")
    .ok_or_else(|| std::io::Error::other("LOCALAPPDATA indisponível"))?;
  let dir = PathBuf::from(base).join(identifier);
  fs::create_dir_all(&dir)?;
  let file = fs::OpenOptions::new().create(true).truncate(false).read(true).write(true)
    .open(dir.join("instance.lock"))?;
  match file.try_lock() {
    Ok(()) => Ok(Some(file)),
    Err(fs::TryLockError::WouldBlock) => Ok(None),
    Err(fs::TryLockError::Error(err)) => Err(err),
  }
}

#[derive(Serialize, Deserialize)]
pub struct CharacterMeta {
  name: String,
  filename: String,
  last_modified: String,
}

fn get_characters_dir(app: &AppHandle) -> Result<PathBuf, String> {
  let mut path = app
    .path()
    .app_data_dir()
    .map_err(|e| e.to_string())?;
  path.push("characters");
  if !path.exists() {
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
  }
  Ok(path)
}

#[tauri::command]
fn list_characters(app: AppHandle) -> Result<Vec<CharacterMeta>, String> {
  let dir = get_characters_dir(&app)?;
  let mut list = Vec::new();

  let entries = fs::read_dir(&dir).map_err(|e| e.to_string())?;
  for entry in entries {
    if let Ok(entry) = entry {
      let path = entry.path();
      if path.is_file() && path.extension().map_or(false, |ext| ext == "json") {
        let filename = path.file_name().unwrap().to_string_lossy().to_string();
        if filename == "itens_criados.json" || filename == "magias_criadas.json" { continue; }
        let name = filename.replace(".json", "").replace("_", " ");
        
        let metadata = fs::metadata(&path);
        let last_modified = if let Ok(meta) = metadata {
          if let Ok(modified) = meta.modified() {
            if let Ok(duration) = modified.duration_since(SystemTime::UNIX_EPOCH) {
              duration.as_secs().to_string()
            } else {
              "0".to_string()
            }
          } else {
            "0".to_string()
          }
        } else {
          "0".to_string()
        };

        list.push(CharacterMeta {
          name,
          filename,
          last_modified,
        });
      }
    }
  }
  
  list.sort_by(|a, b| b.last_modified.cmp(&a.last_modified));
  Ok(list)
}

#[tauri::command]
fn load_character(app: AppHandle, filename: String) -> Result<String, String> {
  let mut path = get_characters_dir(&app)?;
  path.push(&filename);
  fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_character(app: AppHandle, filename: String, data: String) -> Result<(), String> {
  let mut path = get_characters_dir(&app)?;
  path.push(&filename);
  fs::write(path, data).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_character(app: AppHandle, filename: String) -> Result<(), String> {
  let mut path = get_characters_dir(&app)?;
  path.push(&filename);
  if path.exists() {
    fs::remove_file(path).map_err(|e| e.to_string())?;
  }
  Ok(())
}

const NSIS_TARGET: &str = "windows-x86_64-nsis";

fn nsis_layout() -> bool {
  cfg!(all(windows, target_arch = "x86_64"))
    && matches!(tauri::utils::platform::bundle_type(), Some(tauri::utils::config::BundleType::Nsis))
    && std::env::current_exe().is_ok_and(|exe| {
      exe.file_name().is_some_and(|n| n == "DarkWest.exe")
        && exe.with_file_name("uninstall.exe").is_file()
    })
}

// Check the manifest's initial asset URL. The plugin still owns redirects.
fn official_asset(release: &tauri_plugin_updater::RemoteRelease) -> bool {
  use tauri_plugin_updater::RemoteReleaseInner;
  let v = &release.version;
  let RemoteReleaseInner::Static { platforms } = &release.data else { return false };
  if platforms.len() != 1 || !v.pre.is_empty() || !v.build.is_empty()
    || !release.signature(NSIS_TARGET).is_ok_and(|s| !s.trim().is_empty()) {
    return false;
  }
  let Ok(url) = release.download_url(NSIS_TARGET) else { return false };
  url.scheme() == "https" && url.host_str() == Some("github.com") && url.port().is_none()
    && url.username().is_empty() && url.password().is_none()
    && url.query().is_none() && url.fragment().is_none()
    && url.path() == format!("/blackphoenix777/Oeste-Sombrio/releases/download/v{v}/Dark.West.Character.Sheet_{v}_x64-setup.exe")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let context = tauri::generate_context!();
  #[cfg(windows)]
  if !allow_boot(&context.config().identifier, &context.package_info().version.to_string()).unwrap_or(false) {
    return;
  }
  #[cfg(windows)]
  let Some(_instance) = instance_lock(&context.config().identifier)
    .expect("Não foi possível proteger a instância do Oeste Sombrio") else { return };
  let stamp = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap_or_default().as_nanos();
  let marker = NEXT_LAUNCH.get_or_init(|| format!("{}{}-{}", REOPEN, std::process::id(), stamp));
  let mut env = tauri::Env::default();
  env.args_os.retain(|a| !a.to_string_lossy().starts_with(REOPEN));
  env.args_os.push(marker.into());
  tauri::Builder::default()
    .manage(env)
    .on_window_event(|window, event| {
      if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        if window.label() == "main" && UPDATE_BUSY.load(Ordering::SeqCst) {
          api.prevent_close();
        }
      }
    })
    .plugin(tauri_plugin_updater::Builder::new()
      .target(NSIS_TARGET)
      .default_version_comparator(|current, release| {
        release.version > current && nsis_layout() && official_asset(&release)
      })
      .build())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      update_window_guard,
      update_receipt,
      list_characters,
      load_character,
      save_character,
      delete_character
    ])
    .run(context)
    .expect("error while running tauri application");
}
