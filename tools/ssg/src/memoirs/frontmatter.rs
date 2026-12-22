//! YAML-subset frontmatter parser (`--- ... ---`) for memoir entries and chapters.

use super::escape::is_valid_id;
pub use super::meta_types::{DeclaredLink, MemoirKind, MemoirMeta, MemoirStatus};
use crate::koban_gen::memoir_meta_policy as meta_pol;

fn unquote(s: &str) -> String {
    let t = s.trim();
    let q = t.len() >= 2 && ((t.starts_with('"') && t.ends_with('"')) || (t.starts_with('\'') && t.ends_with('\'')));
    if q { t[1..t.len() - 1].to_string() } else { t.to_string() }
}

fn opt_str(s: &str) -> Option<String> { let v = unquote(s); (!v.is_empty()).then_some(v) }

fn apply_link_kv(cur: &mut DeclaredLink, k: &str, v: &str) {
    match k {
        "kind" => cur.kind = unquote(v),
        "target" => cur.target = unquote(v),
        "anchor" => cur.anchor = opt_str(v),
        "label" => cur.label = opt_str(v),
        _ => {}
    }
}

fn parse_link_line(links: &mut Vec<DeclaredLink>, raw_line: &str, trimmed: &str) -> bool {
    if let Some(item) = trimmed.strip_prefix("- ") {
        links.push(DeclaredLink { kind: String::new(), target: String::new(), anchor: None, label: None });
        let cur = links.last_mut().expect("pushed");
        if let Some(inner) = item.trim().strip_prefix('{').and_then(|x| x.strip_suffix('}')) {
            for part in inner.split(',') { if let Some((k, v)) = part.split_once(':') { apply_link_kv(cur, k.trim(), v); } }
            return true;
        }
        if let Some((k, v)) = item.split_once(':') { apply_link_kv(cur, k.trim(), v); }
        return true;
    }
    if raw_line.starts_with("  ") {
        if let (Some(cur), Some((k, v))) = (links.last_mut(), trimmed.split_once(':')) { apply_link_kv(cur, k.trim(), v); return true; }
    }
    false
}

pub fn parse_frontmatter<'a>(raw: &'a str, fallback_slug: &str) -> Result<(MemoirMeta, &'a str), String> {
    let after = raw.strip_prefix("---\n").or_else(|| raw.strip_prefix("---\r\n")).ok_or("missing opening ---")?;
    let (mut off, mut end) = (0usize, None);
    for line in after.split_inclusive('\n') {
        if line.trim_end_matches(&['\r', '\n'][..]) == "---" { end = Some((off, off + line.len())); break; }
        off += line.len();
    }
    let (end_hdr, body_start) = end.ok_or("missing closing ---")?;
    let mut meta = MemoirMeta {
        id: String::new(), slug: String::new(), kind: MemoirKind::Entry, title: String::new(),
        subtitle: None, status: MemoirStatus::Draft, date: None, updated: None, order: None,
        foundational: false, era: None, summary: None, tags: Vec::new(), cross_links: Vec::new(),
    };
    let mut section = "";
    for raw_line in after[..end_hdr].lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') { continue; }
        if section == "tags" && trimmed.starts_with("- ") { if let Some(t) = opt_str(&trimmed[2..]) { meta.tags.push(t); } continue; }
        if section == "cross_links" && parse_link_line(&mut meta.cross_links, raw_line, trimmed) { continue; }
        section = "";
        let Some((k, v)) = trimmed.split_once(':') else { return Err(format!("invalid frontmatter: {trimmed}")); };
        let (key, val) = (k.trim(), v.trim());
        match key {
            "id" => meta.id = unquote(val),
            "slug" => meta.slug = unquote(val),
            "title" => meta.title = unquote(val),
            "subtitle" => meta.subtitle = opt_str(val),
            "date" => meta.date = opt_str(val),
            "updated" => meta.updated = opt_str(val),
            "era" => meta.era = opt_str(val),
            "summary" => meta.summary = opt_str(val),
            "kind" => {
                let raw_k = unquote(val).to_ascii_lowercase();
                let mut ctx = meta_pol::Context { is_chapter: raw_k == "chapter", is_entry: raw_k == "entry", ..Default::default() };
                meta_pol::try_step(meta_pol::State::INITIAL, meta_pol::Event::ParseKind, &mut ctx).map_err(|e| format!("{e}"))?.next
                    .ne(&meta_pol::State::Invalid).then_some(()).ok_or_else(|| format!("invalid memoir kind: {raw_k}"))?;
                meta.kind = if raw_k == "chapter" { MemoirKind::Chapter } else { MemoirKind::Entry };
            }
            "status" => {
                let raw_s = unquote(val).to_ascii_lowercase();
                let mut ctx = meta_pol::Context { is_draft: raw_s == "draft", is_living: raw_s == "living", is_published: raw_s == "published", ..Default::default() };
                meta.status = match meta_pol::try_step(meta_pol::State::INITIAL, meta_pol::Event::ParseStatus, &mut ctx).map_err(|e| format!("{e}"))?.next {
                    meta_pol::State::StatusDraft => MemoirStatus::Draft,
                    meta_pol::State::StatusLiving => MemoirStatus::Living,
                    meta_pol::State::StatusPublished => MemoirStatus::Published,
                    _ => return Err(format!("invalid memoir status: {raw_s}")),
                };
            }
            "foundational" => meta.foundational = match unquote(val).to_ascii_lowercase().as_str() {
                "true" => true, "false" => false,
                other => return Err(format!("invalid foundational flag: {other}")),
            },
            "order" if !val.is_empty() => meta.order = Some(unquote(val).parse::<i32>().map_err(|_| format!("invalid order: {val}"))?),
            "tags" if val.is_empty() => section = "tags",
            "tags" => meta.tags = val.strip_prefix('[').and_then(|x| x.strip_suffix(']')).unwrap_or(val).split(',').map(unquote).filter(|t| !t.is_empty()).collect(),
            "cross_links" if val.is_empty() => section = "cross_links",
            _ => {}
        }
    }
    if meta.slug.is_empty() { meta.slug = fallback_slug.to_string(); }
    if meta.id.is_empty() { meta.id = meta.slug.clone(); }
    if !is_valid_id(&meta.slug) || !is_valid_id(&meta.id) { return Err("invalid memoir id or slug".into()); }
    if meta.title.trim().is_empty() { return Err("memoir title must not be empty".into()); }
    if meta.cross_links.iter().any(|l| l.target.trim().is_empty()) { return Err("cross_link missing target".into()); }
    Ok((meta, &after[body_start..]))
}
