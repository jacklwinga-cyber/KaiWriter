use crate::atomic_save::atomic_save;
use tauri::Manager;
#[derive(serde::Serialize)]
pub struct PickedFile {name:String,bytes:Vec<u8>}
#[derive(serde::Serialize)]
pub struct SavedFile {path:String,fallback:bool}

#[tauri::command]
pub async fn pick_document_file(window:tauri::WebviewWindow)->Result<Option<PickedFile>,String>{
 #[cfg(target_os="macos")]{
  use objc2::{msg_send,rc::Retained};use objc2_app_kit::{NSOpenPanel,NSModalResponseOK};
  let (send,receive)=std::sync::mpsc::channel();
  window.run_on_main_thread(move||{let result=(||->Result<Option<std::path::PathBuf>,String>{unsafe{
   let raw:*mut NSOpenPanel=msg_send![objc2::class!(NSOpenPanel),openPanel];
   let panel=Retained::retain(raw).ok_or("macOS could not open its file window. Drag a file into Edit / OCR, or use the web app.")?;
   panel.setCanChooseFiles(true);panel.setCanChooseDirectories(false);panel.setAllowsMultipleSelection(false);
   if panel.runModal()!=NSModalResponseOK{return Ok(None);}
   Ok(panel.URL().and_then(|url|url.path()).map(|path|std::path::PathBuf::from(path.to_string())))
  }})();let _=send.send(result);}).map_err(|e|e.to_string())?;
  let Some(path)=receive.recv().map_err(|e|e.to_string())?? else{return Ok(None)};
  use std::io::Read;let file=std::fs::File::open(&path).map_err(|e|e.to_string())?;let mut bytes=Vec::new();file.take(25*1024*1024+1).read_to_end(&mut bytes).map_err(|e|e.to_string())?;
  if bytes.len()>25*1024*1024{return Err("Choose a file smaller than 25 MB.".into())}
  Ok(Some(PickedFile{name:path.file_name().unwrap_or_default().to_string_lossy().into(),bytes}))
 }
 #[cfg(not(target_os="macos"))]{let _=window;Err("Use the system file chooser on this platform.".into())}
}

#[tauri::command]
pub async fn save_document_file(window:tauri::WebviewWindow,name:String,bytes:Vec<u8>)->Result<Option<SavedFile>,String>{
 if name.is_empty()||name.len()>220||name.contains('/')||name.contains('\\')||name=="."||name==".."||bytes.len()>60*1024*1024{return Err("Invalid save filename or file is too large.".into())}
 #[cfg(target_os="macos")]{
  use objc2::{msg_send,rc::Retained};use objc2_app_kit::{NSSavePanel,NSModalResponseOK};use objc2_foundation::{NSString,NSURL,NSArray};
  let downloads=window.app_handle().path().download_dir().map_err(|e|e.to_string())?;let title=name.clone();let (send,receive)=std::sync::mpsc::channel();
  window.run_on_main_thread(move||{let result=(||->Result<Option<Option<std::path::PathBuf>>,String>{unsafe{
   let raw:*mut NSSavePanel=msg_send![objc2::class!(NSSavePanel),savePanel];
   let Some(panel)=Retained::retain(raw) else{return Ok(Some(None));};
   panel.setNameFieldStringValue(&NSString::from_str(&title));
   if panel.runModal()!=NSModalResponseOK{return Ok(None)};
   let path=panel.URL().and_then(|url|url.path()).ok_or("No save location selected")?;
   Ok(Some(Some(std::path::PathBuf::from(path.to_string()))))
  }})();let _=send.send(result);}).map_err(|e|e.to_string())?;
  let Some(selected)=receive.recv().map_err(|e|e.to_string())?? else{return Ok(None)};
  let fallback=selected.is_none();let path=if let Some(path)=selected{atomic_save(&path,&bytes)?;path}else{
   use std::io::Write;use std::os::unix::fs::OpenOptionsExt;
   let original=std::path::Path::new(&name);let stem=original.file_stem().unwrap_or_default().to_string_lossy();let extension=original.extension().map(|v|format!(".{}",v.to_string_lossy())).unwrap_or_default();let mut result=None;
   for index in 0..1000 {let path=downloads.join(if index==0{name.clone()}else{format!("{stem} ({index}){extension}")});match std::fs::OpenOptions::new().write(true).create_new(true).mode(0o600).open(&path){Ok(mut output)=>{output.write_all(&bytes).and_then(|_|output.sync_all()).map_err(|e|e.to_string())?;result=Some(path);break;},Err(e) if e.kind()==std::io::ErrorKind::AlreadyExists=>continue,Err(e)=>return Err(e.to_string())}}
   result.ok_or("Could not create a unique file in Downloads")?
  };
  if fallback {let reveal=path.clone();window.run_on_main_thread(move||{let url=NSURL::fileURLWithPath(&NSString::from_str(&reveal.to_string_lossy()));objc2_app_kit::NSWorkspace::sharedWorkspace().activateFileViewerSelectingURLs(&NSArray::from_slice(&[&*url]));}).map_err(|e|e.to_string())?;}
  Ok(Some(SavedFile{path:path.to_string_lossy().into(),fallback}))
 }
 #[cfg(not(target_os="macos"))]{let _=(window,name,bytes);Err("Use the system save dialog on this platform.".into())}
}
