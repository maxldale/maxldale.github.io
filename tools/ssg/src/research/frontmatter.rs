//! Frontmatter parser and metadata types for staged public research white papers.

use crate::memoirs::escape::is_valid_id;
use crate::memoirs::markdown::RenderedBody;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PaperMeta {
    pub slug: String,
    pub paper_id: String,
    pub version: String,
    pub date: String,
    pub status: String,
    pub title: String,
    pub summary: String,
    pub canonical: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PaperDoc {
    pub meta: PaperMeta,
    pub path: String,
    pub rendered: RenderedBody,
}

fn unquote(s: &str) -> String {
    let t = s.trim();
    let q = t.len() >= 2 && ((t.starts_with('"') && t.ends_with('"')) || (t.starts_with('\'') && t.ends_with('\'')));
    if q { t[1..t.len() - 1].to_string() } else { t.to_string() }
}

pub fn parse_paper<'a>(raw: &'a str, fallback_slug: &str) -> Result<(PaperMeta, &'a str), String> {
    let after = raw.strip_prefix("---\n").or_else(|| raw.strip_prefix("---\r\n")).ok_or("missing opening ---")?;
    let (mut off, mut end) = (0usize, None);
    for line in after.split_inclusive('\n') {
        if line.trim_end_matches(&['\r', '\n'][..]) == "---" { end = Some((off, off + line.len())); break; }
        off += line.len();
    }
    let (end_hdr, body_start) = end.ok_or("missing closing ---")?;
    let mut meta = PaperMeta {
        slug: String::new(), paper_id: String::new(), version: String::new(), date: String::new(),
        status: String::new(), title: String::new(), summary: String::new(), canonical: String::new(),
    };
    for raw_line in after[..end_hdr].lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') { continue; }
        let Some((k, v)) = trimmed.split_once(':') else { return Err(format!("invalid research frontmatter: {trimmed}")); };
        match k.trim() {
            "slug" => meta.slug = unquote(v),
            "paper_id" => meta.paper_id = unquote(v),
            "version" => meta.version = unquote(v),
            "date" => meta.date = unquote(v),
            "status" => meta.status = unquote(v),
            "title" => meta.title = unquote(v),
            "summary" => meta.summary = unquote(v),
            "canonical" => meta.canonical = unquote(v),
            _ => {}
        }
    }
    if meta.slug.is_empty() { meta.slug = fallback_slug.to_string(); }
    if !is_valid_id(&meta.slug) { return Err(format!("invalid research slug: {}", meta.slug)); }
    if meta.paper_id.is_empty() || meta.version.is_empty() || meta.title.trim().is_empty() {
        return Err("research frontmatter requires paper_id, version, and title".into());
    }
    if !meta.canonical.starts_with("https://") {
        return Err(format!("invalid research canonical URL: {}", meta.canonical));
    }
    Ok((meta, &after[body_start..]))
}
