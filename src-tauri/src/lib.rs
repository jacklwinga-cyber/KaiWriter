mod atomic_save;
mod protected_backup;
mod native_share;
mod native_files;
use tauri::{Manager, Emitter, menu::{Menu, MenuItemBuilder, SubmenuBuilder}};
use std::{collections::VecDeque, sync::Mutex};
#[derive(Default)]
struct OpenFiles(Mutex<VecDeque<std::path::PathBuf>>);
#[derive(serde::Serialize)]
struct OpenFile { name: String, bytes: Vec<u8> }
#[tauri::command]
fn take_open_file(state: tauri::State<OpenFiles>) -> Result<Option<OpenFile>, String> {
  let path = state.0.lock().map_err(|_| "File queue unavailable")?.pop_front();
  let Some(path) = path else { return Ok(None); };
  let file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
  use std::io::Read;
  let mut bytes = Vec::new();
  file.take(25 * 1024 * 1024 + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
  if bytes.len() > 25 * 1024 * 1024 { return Err("Choose a file smaller than 25 MB.".into()); }
  Ok(Some(OpenFile { name: path.file_name().unwrap_or_default().to_string_lossy().into(), bytes }))
}
#[tauri::command]
fn native_update_policy(app: tauri::AppHandle) -> serde_json::Value {
  serde_json::json!({"enabled": option_env!("KAIWRITER_SIGNED_RELEASE") == Some("1"), "singleWindow": app.webview_windows().len() == 1})
}
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .manage(OpenFiles::default())
    .invoke_handler(tauri::generate_handler![native_update_policy, protected_backup::save_protected_backup, take_open_file, native_share::share_document, native_files::pick_document_file, native_files::save_document_file])
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .setup(|app| {
      #[cfg(desktop)]
      {
        app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
        app.handle().plugin(tauri_plugin_process::init())?;
      }
      #[cfg(desktop)]
      {
        let menu = Menu::default(app.handle())?;
        let mut file = SubmenuBuilder::new(app, "File");
        for (id, label, key) in [
          ("new", "New Document", "CmdOrCtrl+N"),
          ("template", "New from Template…", "CmdOrCtrl+Shift+P"),
          ("open", "Open…", "CmdOrCtrl+O"),
          ("recent", "Open Recent…", ""),
          ("close", "Close Document", "CmdOrCtrl+W"),
          ("save", "Save", "CmdOrCtrl+S"),
          ("saveas", "Save As…", "CmdOrCtrl+Shift+S"),
          ("save-template", "Save as Template…", ""),
          ("history", "Browse Version History…", ""),
          ("share", "Share…", ""),
          ("readonly", "Toggle Read-Only View", ""),
          ("compact", "Reduce File Size — Save Compact Copy…", ""),
          ("pagesetup", "Page Setup…", ""),
          ("print", "Print…", "CmdOrCtrl+P"),
          ("properties", "Properties…", ""),
          ("calendar", "Calendar…", ""),
          ("backup", "Export Protected Workspace Backup…", ""),
        ] {
          let mut item = MenuItemBuilder::with_id(format!("kw-{id}"), label);
          if !key.is_empty() { item = item.accelerator(key); }
          let built = item.build(app)?;
          file = file.item(&built);
          if ["recent", "save-template", "share", "compact", "print"].contains(&id) { file = file.separator(); }
        }
        let file = file.build()?;
        #[cfg(any(target_os = "macos", target_os = "windows"))]
        menu.remove_at(if cfg!(target_os = "macos") { 1 } else { 0 })?;
        menu.insert(&file, if cfg!(target_os = "macos") { 1 } else { 0 })?;
        app.set_menu(menu)?;
        app.on_menu_event(|app, event| { if let Some(action) = event.id().0.strip_prefix("kw-") { let _ = app.emit("file-menu", action); } });
      }

      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      #[cfg(target_os = "macos")]
      if let tauri::RunEvent::Opened { urls } = event {
        if let Ok(mut queue) = app.state::<OpenFiles>().0.lock() {
          for url in urls {
            if queue.len() >= 16 { break; }
            if let Ok(path) = url.to_file_path() { queue.push_back(path); }
          }
        }
        if let Some(window) = app.get_webview_window("main") { let _ = window.show(); let _ = window.set_focus(); }
      }
    });
}
