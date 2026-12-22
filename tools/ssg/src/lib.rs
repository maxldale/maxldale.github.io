#![forbid(unsafe_code)]
//! Dependency-free static site assembler: stage, compile memoirs, verify required routes, swap.

pub mod compat;
pub mod fs_safe;
pub mod governance;
pub mod koban_gen;
pub mod memoirs;
pub mod redirect;
pub mod research;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

static SEQ: AtomicUsize = AtomicUsize::new(0);

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct BuildOptions {
    pub include_drafts: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct BuildReport {
    pub pages: usize,
    pub memoirs: usize,
    pub research_papers: usize,
    pub drafts_skipped: usize,
    pub redirects: usize,
    pub assets: usize,
    pub public_files: usize,
    pub compat_verified: usize,
    pub elapsed_ms: u128,
}

fn stage(root: &Path, staged: &Path, opts: BuildOptions) -> Result<BuildReport, String> {
    let mut report = BuildReport::default();
    fs::create_dir_all(staged).map_err(|e| format!("cannot create staging dir: {e}"))?;
    report.public_files = fs_safe::copy_tree(&root.join("public"), staged)?;
    report.assets = fs_safe::copy_tree(&root.join("site/assets"), staged)?;
    report.pages = fs_safe::copy_tree(&root.join("site/pages"), staged)?;
    for (src_rel, dst_rel) in [("site/koban-shell", "koban-shell"), ("minted", "minted"), ("koban_gen", "koban_gen")] {
        let src = root.join(src_rel);
        if src.is_dir() {
            fs_safe::refuse_symlink(&src)?;
            report.assets += fs_safe::copy_tree_filtered(&src, &staged.join(dst_rel), |name| {
                name == "_headers" || name.ends_with(".emit.json")
            })?;
        }
    }
    let mem = memoirs::compile(root, staged, opts.include_drafts)?;
    report.memoirs = mem.entries;
    report.drafts_skipped = mem.drafts_skipped;
    report.research_papers = research::compile(root, staged)?;
    report.pages += governance::compile(root, staged)?;
    fs_safe::refuse_symlink(&root.join("compat-routes.json"))?;
    let raw = fs::read_to_string(root.join("compat-routes.json")).map_err(|e| format!("cannot read compat-routes.json: {e}"))?;
    let compat = compat::parse_compat(&raw)?;
    for route in &compat.routes {
        let (Some(to), Some(file)) = (compat::resolve_redirect(route), compat::route_to_file(route)) else { continue };
        let path = staged.join(file);
        if let Some(dir) = path.parent() { fs::create_dir_all(dir).map_err(|e| format!("cannot create redirect dir: {e}"))?; }
        fs::write(&path, redirect::render_redirect(&to)?).map_err(|e| format!("cannot write redirect: {e}"))?;
        report.redirects += 1;
    }
    report.compat_verified = compat::verify_compat_routes(staged, &compat)?;
    Ok(report)
}

/// Assembles `root` into `out`. Nothing under `out` changes unless staging and verification both succeed.
pub fn build(root: &Path, out: &Path) -> Result<BuildReport, String> {
    build_with_options(root, out, BuildOptions::default())
}

/// Assembles `root` into `out` with explicit build options.
pub fn build_with_options(root: &Path, out: &Path, opts: BuildOptions) -> Result<BuildReport, String> {
    let start = Instant::now();
    fs_safe::refuse_symlink(root)?;
    fs_safe::refuse_symlink(out)?;
    if !root.is_dir() { return Err(format!("root is not a directory: {}", root.display())); }
    let parent: PathBuf = match out.parent() { Some(p) if !p.as_os_str().is_empty() => p.to_path_buf(), _ => PathBuf::from(".") };
    fs::create_dir_all(&parent).map_err(|e| format!("cannot create output parent: {e}"))?;
    let staged = parent.join(format!(".ssg-staging-{}-{}", std::process::id(), SEQ.fetch_add(1, Ordering::Relaxed)));
    let result = stage(root, &staged, opts).and_then(|report| {
        if fs::symlink_metadata(out).is_ok() { fs::remove_dir_all(out).map_err(|e| format!("cannot replace output: {e}"))?; }
        fs::rename(&staged, out).map_err(|e| format!("cannot publish output: {e}"))?;
        Ok(report)
    });
    if result.is_err() { let _ = fs::remove_dir_all(&staged); }
    result.map(|mut r| { r.elapsed_ms = start.elapsed().as_millis(); r })
}
