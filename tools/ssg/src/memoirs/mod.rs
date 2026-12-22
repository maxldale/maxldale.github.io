//! Pure-Rust `/memoirs/` compiler: reads `content/memoirs/*.md`, builds graph, emits HTML + JSON.

pub mod escape;
pub mod frontmatter;
pub mod graph;
pub mod index_json;
pub mod inline;
pub mod markdown;
pub mod meta_types;
pub mod render;
pub mod shell;

use std::cmp::Reverse;
use std::collections::HashSet;
use std::fs;
use std::path::Path;

use crate::fs_safe;
use frontmatter::{parse_frontmatter, MemoirKind, MemoirStatus};
use graph::{build_graph, MemoirDoc};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct MemoirsReport {
    pub entries: usize,
    pub drafts_skipped: usize,
    pub backlinks: usize,
}

use crate::koban_gen::content_skip_policy as skip_pol;

fn should_skip_file(name: &str) -> bool {
    let mut ctx = skip_pol::Context {
        is_ds_store: name == ".DS_Store",
        starts_under: name.starts_with('_'),
        is_readme: name.eq_ignore_ascii_case("README.md"),
        ends_md: name.ends_with(".md"),
    };
    !matches!(
        skip_pol::try_step(skip_pol::State::INITIAL, skip_pol::Event::FilterDoc, &mut ctx).map(|t| t.next),
        Ok(skip_pol::State::Include)
    )
}

pub fn compile(root: &Path, staged: &Path, include_drafts: bool) -> Result<MemoirsReport, String> {
    let src_dir = root.join("content/memoirs");
    fs_safe::refuse_symlink(&src_dir)?;
    let (mut docs, mut seen_ids, mut seen_slugs, mut drafts_skipped, mut has_foundational) =
        (Vec::new(), HashSet::new(), HashSet::new(), 0usize, false);
    if src_dir.exists() {
        if !src_dir.is_dir() { return Err(format!("not a directory: {}", src_dir.display())); }
        for path in fs_safe::list_sorted(&src_dir)? {
            fs_safe::refuse_symlink(&path)?;
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            if name == ".DS_Store" || should_skip_file(name) { continue; }
            if !fs::symlink_metadata(&path).map_err(|e| format!("cannot inspect {}: {e}", path.display()))?.is_file() {
                return Err(format!("refusing non-file in content/memoirs: {}", path.display()));
            }
            let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            let raw = fs::read_to_string(&path).map_err(|e| format!("cannot read {}: {e}", path.display()))?;
            let (meta, body) = parse_frontmatter(&raw, stem)?;
            if !seen_ids.insert(meta.id.clone()) { return Err(format!("duplicate memoir id: {}", meta.id)); }
            if !seen_slugs.insert(meta.slug.clone()) { return Err(format!("duplicate memoir slug: {}", meta.slug)); }
            if meta.foundational {
                if has_foundational { return Err("duplicate foundational memoir: at most one allowed".into()); }
                has_foundational = true;
            }
            if meta.status == MemoirStatus::Draft && !include_drafts { drafts_skipped += 1; continue; }
            let rendered = markdown::render_markdown(body);
            let url_path = format!("/memoirs/{}/", meta.slug);
            docs.push(MemoirDoc { meta, path: url_path, rendered });
        }
    }
    let graph = build_graph(&docs)?;
    let root_doc = docs.iter().find(|d| d.meta.foundational);
    let mut chapters: Vec<&MemoirDoc> = docs.iter().filter(|d| !d.meta.foundational && d.meta.kind == MemoirKind::Chapter).collect();
    chapters.sort_by(|a, b| a.meta.order.unwrap_or(i32::MAX).cmp(&b.meta.order.unwrap_or(i32::MAX)).then_with(|| a.meta.slug.cmp(&b.meta.slug)));
    let mut entries: Vec<&MemoirDoc> = docs.iter().filter(|d| !d.meta.foundational && d.meta.kind == MemoirKind::Entry).collect();
    entries.sort_by(|a, b| Reverse(a.meta.date.as_deref().unwrap_or("")).cmp(&Reverse(b.meta.date.as_deref().unwrap_or(""))).then_with(|| a.meta.slug.cmp(&b.meta.slug)));
    let mut ordered: Vec<&MemoirDoc> = Vec::with_capacity(docs.len());
    if let Some(r) = root_doc { ordered.push(r); }
    ordered.extend(chapters.iter().copied());
    ordered.extend(entries.iter().copied());
    let out_dir = staged.join("memoirs");
    fs::create_dir_all(&out_dir).map_err(|e| format!("cannot create memoirs dir: {e}"))?;
    fs::write(out_dir.join("index.html"), render::render_index(root_doc, &chapters, &entries)).map_err(|e| format!("cannot write memoirs/index.html: {e}"))?;
    fs::write(out_dir.join("index.json"), index_json::render_index_json(&ordered, &graph)).map_err(|e| format!("cannot write memoirs/index.json: {e}"))?;
    for doc in &docs {
        let dir = out_dir.join(&doc.meta.slug);
        fs::create_dir_all(&dir).map_err(|e| format!("cannot create memoir dir: {e}"))?;
        fs::write(dir.join("index.html"), render::render_entry(doc, root_doc, &graph)).map_err(|e| format!("cannot write memoir page: {e}"))?;
    }
    Ok(MemoirsReport { entries: docs.len(), drafts_skipped, backlinks: graph.backlinks.values().map(Vec::len).sum() })
}
