use std::{fs::{self, OpenOptions}, io::Write, path::Path};
use tauri::Manager;
#[cfg(unix)]
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};

fn private_directory(path: &Path) -> Result<(), String> {
    if !path.exists() {
        let mut builder = fs::DirBuilder::new();
        #[cfg(unix)]
        builder.mode(0o700);
        builder.create(path).map_err(|e| format!("Could not create backup folder: {e}"))?;
    }
    let metadata = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err("The backup folder must be a real directory, not a symbolic link.".into());
    }
    #[cfg(unix)]
    fs::set_permissions(path, fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn write_backup(directory: &Path, filename: &str, bytes: &[u8]) -> Result<String, String> {
    if !filename.starts_with("KaiWriter-") || !filename.ends_with(".kwbackup") || filename.len() > 160 || !filename.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'.') {
        return Err("Invalid backup filename.".into());
    }
    if bytes.len() < 57 || bytes.len() > 60_000_057 || &bytes[..8] != b"KWBACKUP" || bytes[8] != 1 {
        return Err("Only protected KaiWriter backups can be saved here.".into());
    }
    private_directory(directory)?;
    let target = directory.join(filename);
    let temporary = directory.join(format!(".{filename}.partial"));
    let mut options = OpenOptions::new(); options.write(true).create_new(true);
    #[cfg(unix)]
    options.mode(0o600);
    let mut file = options.open(&temporary).map_err(|e| format!("Could not start backup: {e}"))?;
    let result = (|| -> Result<(), String> {
        file.write_all(bytes).map_err(|e| format!("Backup write failed: {e}"))?;
        file.sync_all().map_err(|e| format!("Backup could not be flushed to disk: {e}"))?;
        // Publish a complete file without replacing any previous backup.
        fs::hard_link(&temporary, &target).map_err(|e| format!("Could not complete backup: {e}"))?;
        fs::remove_file(&temporary).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        fs::File::open(directory).and_then(|f| f.sync_all()).map_err(|e| e.to_string())?;
        Ok(())
    })();
    if result.is_err() { let _ = fs::remove_file(&temporary); }
    result?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn save_protected_backup(app: tauri::AppHandle, filename: String, bytes: Vec<u8>) -> Result<String, String> {
    let home = app.path().home_dir().map_err(|e| e.to_string())?;
    let developer = home.join("Developer");
    if !developer.exists() { fs::create_dir(&developer).map_err(|e| e.to_string())?; }
    if fs::symlink_metadata(&developer).map_err(|e| e.to_string())?.file_type().is_symlink() {
        return Err("Developer is a symbolic link. Use Download encrypted copy instead.".into());
    }
    write_backup(&developer.join("KaiWriter Backups"), &filename, &bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn publishes_private_copies_without_overwriting_or_accepting_plaintext() {
        let directory = std::env::temp_dir().join(format!("kaiwriter-backup-test-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()));
        let mut bytes = vec![0; 57];bytes[..8].copy_from_slice(b"KWBACKUP");bytes[8]=1;
        let name="KaiWriter-test.kwbackup";
        let path=write_backup(&directory,name,&bytes).unwrap();
        assert_eq!(fs::read(&path).unwrap(),bytes);
        assert!(write_backup(&directory,name,&bytes).is_err());
        assert!(write_backup(&directory,"../escape.kwbackup",&bytes).is_err());
        assert!(write_backup(&directory,"KaiWriter-plain.kwbackup",b"private document").is_err());
        #[cfg(unix)] {assert_eq!(fs::metadata(&path).unwrap().permissions().mode() & 0o777,0o600);assert_eq!(fs::metadata(&directory).unwrap().permissions().mode() & 0o777,0o700);}
        fs::remove_dir_all(directory).unwrap();
    }
}
