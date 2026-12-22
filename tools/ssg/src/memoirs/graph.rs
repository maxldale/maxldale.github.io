//! Memoir link graph: catalog lookup, cross-link validation, foundational root, and backlinks.

use std::collections::{BTreeMap, HashMap, HashSet};

use super::escape::{is_safe_href, is_valid_id};
use super::frontmatter::{DeclaredLink, MemoirMeta};
use super::markdown::RenderedBody;
use crate::koban_gen::memoir_graph_policy as graph_pol;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemoirDoc { pub meta: MemoirMeta, pub path: String, pub rendered: RenderedBody }

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedLink { pub kind: String, pub target: String, pub href: String, pub label: String, pub anchor: Option<String> }

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MemoirGraph {
    pub foundational_slug: Option<String>,
    pub forward: BTreeMap<String, Vec<ResolvedLink>>,
    pub backlinks: BTreeMap<String, Vec<ResolvedLink>>,
}

pub fn catalog_match(href: &str) -> Option<(&'static str, &'static str)> {
    let base = if href.starts_with("/#") { href } else { href.split('#').next().unwrap_or(href) };
    match base {
        "/research/deterministic-valid-state-manifolds/" => Some(("paper", "White Paper: Deterministic Valid-State Manifolds")),
        "/demos/collatz/" => Some(("project", "Project: Collatz Explorer")),
        "/#projects" => Some(("project", "Project: Projects Constellation")),
        "/pieces/" => Some(("writing", "Writing: Pieces")),
        _ => None,
    }
}

fn push_backlink(backlinks: &mut BTreeMap<String, Vec<ResolvedLink>>, target_slug: &str, src: &MemoirDoc, anchor: Option<String>) {
    if target_slug == src.meta.slug { return; }
    let list = backlinks.entry(target_slug.to_string()).or_default();
    if list.iter().any(|b| b.target == src.meta.slug && b.anchor == anchor) { return; }
    list.push(ResolvedLink {
        kind: src.meta.kind.as_str().into(), target: src.meta.slug.clone(),
        href: src.path.clone(), label: src.meta.title.clone(), anchor,
    });
}

fn resolve_declared(link: &DeclaredLink, src: &MemoirDoc, by_key: &HashMap<&str, &MemoirDoc>, graph: &mut MemoirGraph) -> Result<Option<ResolvedLink>, String> {
    let kind = link.kind.trim().to_ascii_lowercase();
    let is_memoir_ref = matches!(kind.as_str(), "chapter" | "entry");
    let is_ext_or_cat = matches!(kind.as_str(), "paper" | "project" | "external");
    let mut ctx = graph_pol::Context {
        anchor_ok: link.anchor.as_deref().is_none_or(is_valid_id), is_memoir_ref, is_ext_or_cat,
        target_valid: if is_memoir_ref { is_valid_id(&link.target) } else { is_safe_href(&link.target) },
        is_external: kind == "external", is_https: link.target.starts_with("https://"),
    };
    match graph_pol::try_step(graph_pol::State::INITIAL, graph_pol::Event::ResolveKind, &mut ctx).map_err(|e| format!("{e}"))?.next {
        graph_pol::State::ErrAnchor => Err(format!("invalid cross_link anchor: {}", link.anchor.as_deref().unwrap_or(""))),
        graph_pol::State::ErrTarget => Err(format!("invalid memoir target slug: {}", link.target)),
        graph_pol::State::ErrUnsafe => Err(format!("unsafe cross_link target: {}", link.target)),
        graph_pol::State::MemoirLink => {
            let Some(&tgt) = by_key.get(link.target.as_str()) else { return Ok(None); };
            let suffix = link.anchor.as_ref().map(|a| format!("#{a}")).unwrap_or_default();
            push_backlink(&mut graph.backlinks, &tgt.meta.slug, src, link.anchor.clone());
            Ok(Some(ResolvedLink { kind: tgt.meta.kind.as_str().into(), target: tgt.meta.slug.clone(), href: format!("{}{suffix}", tgt.path), label: link.label.clone().unwrap_or_else(|| tgt.meta.title.clone()), anchor: link.anchor.clone() }))
        }
        graph_pol::State::ExternalLink | graph_pol::State::CatalogLink => {
            let suffix = link.anchor.as_ref().filter(|_| !link.target.contains('#')).map(|a| format!("#{a}")).unwrap_or_default();
            let cat = catalog_match(&link.target);
            let label = link.label.clone().or_else(|| cat.map(|(_, l)| l.to_string())).unwrap_or_else(|| link.target.clone());
            Ok(Some(ResolvedLink { kind: cat.map(|(k, _)| k).unwrap_or(kind.as_str()).into(), target: link.target.clone(), href: format!("{}{suffix}", link.target), label, anchor: link.anchor.clone() }))
        }
        _ => Err(format!("invalid cross_link kind: {kind}")),
    }
}

pub fn build_graph(docs: &[MemoirDoc]) -> Result<MemoirGraph, String> {
    let by_key: HashMap<&str, &MemoirDoc> = docs.iter().flat_map(|d| [(d.meta.slug.as_str(), d), (d.meta.id.as_str(), d)]).collect();
    let root = docs.iter().find(|d| d.meta.foundational);
    let mut graph = MemoirGraph { foundational_slug: root.map(|d| d.meta.slug.clone()), ..Default::default() };
    for doc in docs {
        let mut fwd = Vec::new();
        for link in &doc.meta.cross_links { if let Some(res) = resolve_declared(link, doc, &by_key, &mut graph)? { fwd.push(res); } }
        for url in &doc.rendered.inline_links {
            if let Some(rest) = url.strip_prefix("/memoirs/") {
                let (p, anc) = rest.split_once('#').map_or((rest, None), |(p, a)| (p, Some(a.to_string())));
                let slug = p.trim_end_matches('/');
                if let Some(&tgt) = (!slug.is_empty()).then(|| by_key.get(slug)).flatten() {
                    fwd.push(ResolvedLink { kind: tgt.meta.kind.as_str().into(), target: tgt.meta.slug.clone(), href: url.clone(), label: tgt.meta.title.clone(), anchor: anc.clone() });
                    push_backlink(&mut graph.backlinks, &tgt.meta.slug, doc, anc);
                }
            } else if let Some((k, label)) = catalog_match(url) {
                fwd.push(ResolvedLink { kind: k.into(), target: url.clone(), href: url.clone(), label: label.into(), anchor: None });
            } else if url.starts_with("https://") || url.starts_with('/') {
                let k = if url.starts_with("https://") { "external" } else { "site" };
                fwd.push(ResolvedLink { kind: k.into(), target: url.clone(), href: url.clone(), label: url.clone(), anchor: None });
            }
        }
        if let Some(r) = root.filter(|r| r.meta.slug != doc.meta.slug) {
            if !fwd.iter().any(|l| l.target == r.meta.slug) {
                fwd.push(ResolvedLink { kind: r.meta.kind.as_str().into(), target: r.meta.slug.clone(), href: r.path.clone(), label: r.meta.title.clone(), anchor: None });
            }
            if !graph.backlinks.get(&r.meta.slug).is_some_and(|list| list.iter().any(|b| b.target == doc.meta.slug)) {
                push_backlink(&mut graph.backlinks, &r.meta.slug, doc, None);
            }
        }
        let mut seen = HashSet::new();
        fwd.retain(|l| seen.insert(l.href.clone()));
        graph.forward.insert(doc.meta.slug.clone(), fwd);
    }
    Ok(graph)
}
