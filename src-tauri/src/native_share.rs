#[cfg(target_os = "macos")]
thread_local! {static PICKER: std::cell::RefCell<Option<objc2::rc::Retained<objc2_app_kit::NSSharingServicePicker>>> = const {std::cell::RefCell::new(None)};}

/// Opens a system chooser only. The user selects the recipient in macOS.
#[tauri::command]
pub async fn share_document(window: tauri::WebviewWindow, name: String, bytes: Vec<u8>) -> Result<(), String> {
 if bytes.len()>25*1024*1024 {return Err("Choose a document smaller than 25 MB.".into());}
 let filename=std::path::Path::new(&name).file_name().and_then(|v|v.to_str()).ok_or("Invalid filename")?;
 if filename!=name || filename=="." || filename==".." {return Err("Invalid filename".into());}
 let allowed=["pdf","docx","txt","png","jpg","jpeg","webp","html","md","odt","epub","eml","xlsx","csv"];
 if !allowed.contains(&filename.rsplit('.').next().unwrap_or("").to_lowercase().as_str()){return Err("This file type cannot be shared from the desktop app.".into());}
 #[cfg(target_os = "macos")]
 {
  use objc2::{MainThreadMarker,AnyThread,msg_send};
  use objc2::rc::Retained;
  use objc2_app_kit::{NSSharingServicePicker,NSView};
  use objc2_foundation::{NSArray,NSString,NSURL,NSRect,NSPoint,NSSize,NSRectEdge};
  let folder=std::env::temp_dir().join(format!("kaiwriter-share-{}-{}",std::process::id(),std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e|e.to_string())?.as_nanos()));
  std::fs::create_dir(&folder).map_err(|e|e.to_string())?;
  let path=folder.join(filename);std::fs::write(&path,bytes).map_err(|e|e.to_string())?;
  let handle=window.clone();let (send,receive)=std::sync::mpsc::channel();
  window.run_on_main_thread(move||{
   let result=(|| ->Result<(),String>{
    let _mtm=MainThreadMarker::new().ok_or("Sharing needs the main thread")?;
    let pointer=handle.ns_view().map_err(|e|e.to_string())?;
    if pointer.is_null(){return Err("The app window is unavailable".into());}
    let view=unsafe{&*(pointer as *const NSView)};
    let url=NSURL::fileURLWithPath(&NSString::from_str(&path.to_string_lossy()));
    let items=NSArray::from_slice(&[&*url]);
    let picker:Retained<NSSharingServicePicker>=unsafe{msg_send![NSSharingServicePicker::alloc(),initWithItems:&*items]};
    let bounds=view.bounds();let rect=NSRect::new(NSPoint::new((bounds.size.width-80.0).max(0.0),bounds.size.height-60.0),NSSize::new(32.0,32.0));
    picker.showRelativeToRect_ofView_preferredEdge(rect,view,NSRectEdge::MinY);
    PICKER.with(|current|*current.borrow_mut()=Some(picker));Ok(())
   })();let _=send.send(result);
  }).map_err(|e|e.to_string())?;
  receive.recv().map_err(|e|e.to_string())?
 }
 #[cfg(not(target_os = "macos"))]
 {let _=(window,bytes);Err("Native sharing is currently available on macOS.".into())}
}
