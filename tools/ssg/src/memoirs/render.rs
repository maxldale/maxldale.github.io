//! HTML renderers for `/memoirs/` index and individual memoir chapter/entry pages.

use super::escape::html_escape;
use super::frontmatter::{MemoirKind, MemoirStatus};
use super::graph::{MemoirDoc, MemoirGraph, ResolvedLink};
use super::shell::wrap_page;

fn render_card(doc: &MemoirDoc) -> String {
    let m = &doc.meta;
    let meta = [m.era.as_deref(), m.date.as_deref()].into_iter().flatten().map(html_escape).collect::<Vec<_>>().join(" · ");
    let meta_html = if meta.is_empty() { String::new() } else { format!("<p class=\"memoir-card-meta\">{meta}</p>") };
    let sum_html = m.summary.as_deref().map(|s| format!("<p class=\"memoir-card-summary\">{}</p>", html_escape(s))).unwrap_or_default();
    let root_pill = if m.foundational { "<span class=\"memoir-badge\" data-foundational=\"true\">Foundational Anchor</span>" } else { "" };
    format!(
        "<li class=\"memoir-card\"><a href=\"{}\" class=\"memoir-card-link\"><div class=\"memoir-card-top\"><span class=\"memoir-card-title\">{}</span><span class=\"memoir-kicker-row\">{root_pill}<span class=\"memoir-badge\" data-status=\"{}\">{}</span></span></div>{meta_html}{sum_html}</a></li>",
        html_escape(&doc.path), html_escape(&m.title), m.status.as_str(), html_escape(m.status.badge_label())
    )
}

fn render_list_section(heading: &str, items: &[&MemoirDoc], empty_msg: &str) -> String {
    let inner = if items.is_empty() {
        format!("<p class=\"memoir-empty\">{}</p>", html_escape(empty_msg))
    } else {
        let cards: Vec<String> = items.iter().map(|d| render_card(d)).collect();
        format!("<ul class=\"memoir-list\" role=\"list\">\n{}\n</ul>", cards.join("\n"))
    };
    format!("<section class=\"memoir-section\">\n<h2>{}</h2>\n{inner}\n</section>", html_escape(heading))
}

pub fn render_index(root_doc: Option<&MemoirDoc>, chapters: &[&MemoirDoc], entries: &[&MemoirDoc]) -> String {
    let root_slice: Vec<&MemoirDoc> = root_doc.into_iter().collect();
    let root_html = render_list_section("Foundational Anchor", &root_slice, "Foundational anchor slot reserved — not yet published.");
    let chap_html = render_list_section("Chapters", chapters, "No chapters published yet — growing in progress.");
    let entry_html = render_list_section("Entries", entries, "No dated entries published yet.");
    let body = format!(
        "    <header class=\"memoirs-intro\">\n      <div class=\"memoirs-kicker-row\"><span class=\"memoir-badge\" data-status=\"living\">Living Book · Work in Progress</span></div>\n      <h1>Memoirs</h1>\n      <p class=\"memoirs-lead\">A living book of chapters and dated notes grown over time — built quietly in public, with honest gaps left open until written.</p>\n    </header>\n    {root_html}\n    {chap_html}\n    {entry_html}\n    <section class=\"memoir-section memoir-connected\">\n      <h2>Connected Writing &amp; Projects</h2>\n      <ul class=\"memoir-links-list\" role=\"list\">\n        <li><a href=\"/pieces/\">Writing: Pieces</a></li>\n        <li><a href=\"/research/deterministic-valid-state-manifolds/\">White Paper: Deterministic Valid-State Manifolds</a></li>\n        <li><a href=\"/demos/collatz/\">Project: Collatz Explorer</a></li>\n        <li><a href=\"/#projects\">Project: Projects Constellation</a></li>\n      </ul>\n    </section>"
    );
    wrap_page("Memoirs | Maxl Dale", "Living memoirs and dated notes by Maxl Dale.", "/memoirs/", false, &body)
}

fn render_link_items(links: &[ResolvedLink], empty_msg: &str) -> String {
    if links.is_empty() { return format!("<p class=\"memoir-empty\">{}</p>", html_escape(empty_msg)); }
    let items: Vec<String> = links.iter().map(|l| {
        let ext = if l.href.starts_with("https://") { " target=\"_blank\" rel=\"noopener noreferrer\"" } else { "" };
        let anc = l.anchor.as_deref().map(|a| format!(" <span class=\"memoir-link-anchor\">#{}</span>", html_escape(a))).unwrap_or_default();
        format!("<li><a href=\"{}\"{ext}>{}</a>{anc}</li>", html_escape(&l.href), html_escape(&l.label))
    }).collect();
    format!("<ul class=\"memoir-links-list\" role=\"list\">{}</ul>", items.join(""))
}

pub fn render_entry(doc: &MemoirDoc, root_doc: Option<&MemoirDoc>, graph: &MemoirGraph) -> String {
    let m = &doc.meta;
    let id = html_escape(&m.id);
    let kind_label = match m.kind { MemoirKind::Chapter => "Chapter", MemoirKind::Entry => "Entry" };
    let mut facts = vec![kind_label.to_string()];
    if let Some(ref e) = m.era { facts.push(html_escape(e)); }
    if let Some(ref d) = m.date { facts.push(format!("Written {}", html_escape(d))); }
    if let Some(ref u) = m.updated { facts.push(format!("Updated {}", html_escape(u))); }
    let sub_html = m.subtitle.as_deref().map(|s| format!("<p class=\"memoir-subtitle\">{}</p>", html_escape(s))).unwrap_or_default();
    let tags_html = if m.tags.is_empty() { String::new() } else {
        let t: Vec<String> = m.tags.iter().map(|x| format!("<li class=\"memoir-tag\">{}</li>", html_escape(x))).collect();
        format!("<ul class=\"memoir-tags\" role=\"list\">{}</ul>", t.join(""))
    };
    let headings: Vec<String> = doc.rendered.anchors.iter().filter(|a| a.kind == "heading").map(|a| {
        format!("<li class=\"memoir-toc-l{}\"><a href=\"#{}\">{}</a></li>", a.level, html_escape(&a.id), html_escape(&a.label))
    }).collect();
    let toc_html = if headings.is_empty() { String::new() } else {
        format!("<nav aria-label=\"Table of contents\" class=\"memoir-toc\"><h2>Contents</h2><ol>{}</ol></nav>", headings.join(""))
    };
    let root_badge = if m.foundational { "<span class=\"memoir-badge\" data-foundational=\"true\">Foundational Anchor</span>" } else { "" };
    let root_nav = match root_doc.filter(|r| !m.foundational && r.meta.slug != m.slug) {
        Some(r) => format!(" · <a href=\"{}\" class=\"memoir-back-link\">↑ Foundational Anchor</a>", html_escape(&r.path)),
        None => String::new(),
    };
    let fwd = graph.forward.get(&m.slug).map(Vec::as_slice).unwrap_or(&[]);
    let back = graph.backlinks.get(&m.slug).map(Vec::as_slice).unwrap_or(&[]);
    let desc = m.summary.as_deref().or(m.subtitle.as_deref()).unwrap_or(&m.title);
    let body = format!(
        "    <article class=\"memoir-article\" data-memoir-id=\"{id}\">\n      <p class=\"memoir-back-row\"><a href=\"/memoirs/\" class=\"memoir-back-link\">← Memoirs</a>{root_nav}</p>\n      <header class=\"memoir-header\">\n        <div class=\"memoir-kicker-row\">{root_badge}<span class=\"memoir-badge\" data-status=\"{}\">{}</span><span class=\"memoir-portable-id\" title=\"Portable memoir ID\">id:{id}</span></div>\n        <h1>{}</h1>\n        {sub_html}\n        <p class=\"memoir-meta\">{}</p>\n        {tags_html}\n      </header>\n      {toc_html}\n      <div class=\"memoir-body\">\n{}      </div>\n      <aside class=\"memoir-connections\" aria-label=\"Connected reading and backlinks\">\n        <section><h2>Connected reading</h2>{}</section>\n        <section><h2>Referenced by</h2>{}</section>\n      </aside>\n      <span class=\"sr-only\" role=\"status\" aria-live=\"polite\" data-memoir-status></span>\n    </article>",
        m.status.as_str(), html_escape(m.status.badge_label()), html_escape(&m.title),
        facts.join(" · "), doc.rendered.html,
        render_link_items(fwd, "No linked pages yet."),
        render_link_items(back, "No memoir references yet.")
    );
    wrap_page(&format!("{} — Memoirs | Maxl Dale", m.title), desc, &doc.path, m.status == MemoirStatus::Draft, &body)
}
