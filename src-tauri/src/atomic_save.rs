
pub fn atomic_save(path:&std::path::Path,bytes:&[u8])->Result<(),String>{
 use std::io::Write;
 let parent=path.parent().ok_or("Invalid save directory")?;
 let nonce=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e|e.to_string())?.as_nanos();
 let temporary=parent.join(format!(".kaiwriter-save-{}-{nonce}.tmp",std::process::id()));
 let result=(||->std::io::Result<()>{
  let mut options=std::fs::OpenOptions::new();options.write(true).create_new(true);
  #[cfg(unix)]{use std::os::unix::fs::OpenOptionsExt;options.mode(0o600);}
  let mut file=options.open(&temporary)?;file.write_all(bytes)?;file.sync_all()?;drop(file);
  std::fs::rename(&temporary,path)?;Ok(())
 })();
 if result.is_err(){let _=std::fs::remove_file(&temporary);}
 result.map_err(|error|format!("Could not save your copy. The existing file was left intact: {error}"))
}
#[cfg(test)]
mod tests{
 use super::atomic_save;
 #[test]fn replaces_only_with_complete_bytes(){let dir=std::env::temp_dir().join(format!("kaiwriter-atomic-{}",std::process::id()));std::fs::create_dir_all(&dir).unwrap();let path=dir.join("copy.docx");std::fs::write(&path,b"old").unwrap();atomic_save(&path,b"complete new copy").unwrap();assert_eq!(std::fs::read(&path).unwrap(),b"complete new copy");assert_eq!(std::fs::read_dir(&dir).unwrap().count(),1);std::fs::remove_dir_all(&dir).unwrap();}
 #[test]fn leaves_existing_target_intact_when_replace_fails(){let dir=std::env::temp_dir().join(format!("kaiwriter-atomic-failure-{}",std::process::id()));std::fs::create_dir_all(&dir).unwrap();let target=dir.join("folder");std::fs::create_dir_all(&target).unwrap();std::fs::write(target.join("original"),b"keep").unwrap();assert!(atomic_save(&target,b"new").is_err());assert_eq!(std::fs::read(target.join("original")).unwrap(),b"keep");assert_eq!(std::fs::read_dir(&dir).unwrap().count(),1);std::fs::remove_dir_all(&dir).unwrap();}
}
