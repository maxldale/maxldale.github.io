//! Pure-Rust `/research/` & `/white-papers/` compiler: reads `content/research/*.md`, emits HTML + redirect.

pub mod frontmatter;
pub mod markdown;
pub mod render;
pub mod series;
pub mod table;

use std::collections::HashSet;
use std::fs;
use std::path::Path;

use crate::fs_safe;
use crate::redirect::render_redirect;
use frontmatter::{parse_paper, PaperDoc};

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

pub fn compile(root: &Path, staged: &Path) -> Result<usize, String> {
    let src_dir = root.join("content/research");
    fs_safe::refuse_symlink(&src_dir)?;
    let (mut papers, mut seen_slugs) = (Vec::new(), HashSet::new());
    if src_dir.exists() {
        if !src_dir.is_dir() { return Err(format!("not a directory: {}", src_dir.display())); }
        for path in fs_safe::list_sorted(&src_dir)? {
            fs_safe::refuse_symlink(&path)?;
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
            if name == ".DS_Store" || should_skip_file(name) { continue; }
            if !fs::symlink_metadata(&path).map_err(|e| format!("cannot inspect {}: {e}", path.display()))?.is_file() {
                return Err(format!("refusing non-file in content/research: {}", path.display()));
            }
            let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            let raw = fs::read_to_string(&path).map_err(|e| format!("cannot read {}: {e}", path.display()))?;
            let (meta, body) = parse_paper(&raw, stem)?;
            if !seen_slugs.insert(meta.slug.clone()) { return Err(format!("duplicate research slug: {}", meta.slug)); }
            let rendered = markdown::render_markdown(body);
            let url_path = format!("/research/{}/", meta.slug);
            papers.push(PaperDoc { meta, path: url_path, rendered });
        }
    }
    papers.sort_by(|a, b| a.meta.paper_id.cmp(&b.meta.paper_id).then_with(|| a.meta.slug.cmp(&b.meta.slug)));
    let out_dir = staged.join("research");
    fs::create_dir_all(&out_dir).map_err(|e| format!("cannot create research dir: {e}"))?;
    fs::write(out_dir.join("index.html"), render::render_index(&papers)).map_err(|e| format!("cannot write research/index.html: {e}"))?;
    for paper in &papers {
        let dir = out_dir.join(&paper.meta.slug);
        fs::create_dir_all(&dir).map_err(|e| format!("cannot create paper dir: {e}"))?;
        fs::write(dir.join("index.html"), render::render_paper(paper, &papers)).map_err(|e| format!("cannot write paper page: {e}"))?;
    }
    let wp_dir = staged.join("white-papers");
    fs::create_dir_all(&wp_dir).map_err(|e| format!("cannot create white-papers dir: {e}"))?;
    fs::write(wp_dir.join("index.html"), render_redirect("/research/")?).map_err(|e| format!("cannot write white-papers/index.html: {e}"))?;
    Ok(papers.len())
}
