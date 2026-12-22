//! Deterministic, symlink-refusing directory walking and copying (fails closed on any symlink).

use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

/// Errors when `path` is a symlink; a missing path is fine.
pub fn refuse_symlink(path: &Path) -> Result<(), String> {
    match fs::symlink_metadata(path) {
        Ok(m) if m.file_type().is_symlink() => Err(format!("refusing symlink: {}", path.display())),
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("cannot inspect {}: {e}", path.display())),
    }
}

/// Directory entries in stable sorted order.
pub fn list_sorted(dir: &Path) -> Result<BTreeSet<PathBuf>, String> {
    let rd = fs::read_dir(dir).map_err(|e| format!("cannot read {}: {e}", dir.display()))?;
    let mut out = BTreeSet::new();
    for entry in rd {
        out.insert(entry.map_err(|e| format!("cannot read entry in {}: {e}", dir.display()))?.path());
    }
    Ok(out)
}

/// Copies `src` into `dst` (merging), refusing symlinks and special files. Missing `src` copies nothing.
/// Returns the number of regular files copied.
pub fn copy_tree(src: &Path, dst: &Path) -> Result<usize, String> {
    copy_tree_filtered(src, dst, |_| false)
}

/// Copies `src` into `dst` while skipping file names for which `skip` returns `true`.
pub fn copy_tree_filtered(src: &Path, dst: &Path, skip: fn(&str) -> bool) -> Result<usize, String> {
    let meta = match fs::symlink_metadata(src) {
        Ok(m) => m,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(0),
        Err(e) => return Err(format!("cannot inspect {}: {e}", src.display())),
    };
    if meta.file_type().is_symlink() { return Err(format!("refusing symlink: {}", src.display())); }
    if !meta.is_dir() { return Err(format!("not a directory: {}", src.display())); }
    fs::create_dir_all(dst).map_err(|e| format!("cannot create {}: {e}", dst.display()))?;
    let mut copied = 0;
    for entry in list_sorted(src)? {
        let Some(name) = entry.file_name() else { continue };
        if name == ".DS_Store" { continue; }
        let m = fs::symlink_metadata(&entry).map_err(|e| format!("cannot inspect {}: {e}", entry.display()))?;
        let target = dst.join(name);
        if m.file_type().is_symlink() {
            return Err(format!("refusing symlink: {}", entry.display()));
        } else if m.is_dir() {
            copied += copy_tree_filtered(&entry, &target, skip)?;
        } else if m.is_file() {
            if name.to_str().is_some_and(skip) { continue; }
            fs::copy(&entry, &target).map_err(|e| format!("cannot copy {}: {e}", entry.display()))?;
            copied += 1;
        } else {
            return Err(format!("refusing special file: {}", entry.display()));
        }
    }
    Ok(copied)
}
