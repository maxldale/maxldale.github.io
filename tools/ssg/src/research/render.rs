//! HTML renderers for `/research/` index and staged public white-paper pages.

use crate::memoirs::escape::html_escape;
use crate::memoirs::shell::THEME_INIT_SCRIPT;

use super::frontmatter::PaperDoc;
use super::series::{render_companion_table, render_crosslinks};

pub(crate) fn wrap_research_page(title: &str, description: &str, canonical_url: &str, body: &str) -> String {
    let (etitle, edesc, ecanon) = (html_escape(title), html_escape(description), html_escape(canonical_url));
    format!(
        "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\" />\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\" />\n  <link rel=\"manifest\" href=\"/manifest.webmanifest\" />\n  <link rel=\"icon\" type=\"image/svg+xml\" href=\"/favicon.svg\" />\n  <meta name=\"theme-color\" content=\"#101012\" />\n  <script>{THEME_INIT_SCRIPT}</script>\n  <meta name=\"description\" content=\"{edesc}\" />\n  <link rel=\"canonical\" href=\"{ecanon}\" />\n  <title>{etitle}</title>\n  <link rel=\"stylesheet\" href=\"/memoirs.css\" />\n  <link rel=\"stylesheet\" href=\"/research.css\" />\n  <script src=\"/memoirs.js\" defer></script>\n</head>\n<body>\n  <a href=\"#main-content\" class=\"skip-link\">Skip to main content</a>\n  <header class=\"memoirs-header\">\n    <nav aria-label=\"Main navigation\" class=\"memoirs-nav\">\n      <a href=\"/\" class=\"memoirs-brand\">maxldale</a>\n      <div class=\"memoirs-nav-links\">\n        <a href=\"/research/\" aria-current=\"page\">Research</a>\n        <a href=\"/memoirs/\">Memoirs</a>\n        <a href=\"/#projects\">Projects</a>\n        <a href=\"/\">Home</a>\n        <button type=\"button\" data-theme-toggle aria-pressed=\"false\" aria-label=\"Switch to Black Label OLED theme (shortcut: T)\" title=\"Toggle Black Label OLED theme (T)\" class=\"memoirs-theme-btn\">\n          <span aria-hidden=\"true\" class=\"memoirs-theme-dot\"></span>\n          <span data-theme-label>OLED</span>\n        </button>\n        <span data-theme-status role=\"status\" aria-live=\"polite\" class=\"sr-only\"></span>\n      </div>\n    </nav>\n  </header>\n  <main id=\"main-content\" tabindex=\"-1\" class=\"memoirs-main wp-main\">\n{body}\n  </main>\n  <footer class=\"memoirs-footer\">\n    <p>© 2026 Maxl Dale <span aria-hidden=\"true\">·</span> <a href=\"https://athousandcarets.com\" target=\"_blank\" rel=\"noopener noreferrer\">aThousandCarets, LLC</a> <span aria-hidden=\"true\">·</span> All rights reserved. <span aria-hidden=\"true\">·</span> <a href=\"https://athousandcarets.com/legal/privacy\" target=\"_blank\" rel=\"noopener noreferrer\">Privacy Notice</a> <span aria-hidden=\"true\">·</span> <a href=\"/status\">Status</a></p>\n  </footer>\n</body>\n</html>\n"
    )
}

fn paper_card(href: &str, title: &str, code: &str, version: &str, status: &str, summary: &str) -> String {
    format!(
        "<li class=\"memoir-card wp-card\"><a href=\"{}\" class=\"memoir-card-link\"><div class=\"memoir-card-top\"><span class=\"memoir-card-title\">{}</span><span class=\"memoir-kicker-row\"><span class=\"wp-code-badge\">{}</span><span class=\"wp-version-pill\">v{}</span><span class=\"memoir-badge\" data-status=\"published\">{}</span></span></div><p class=\"memoir-card-summary\">{}</p></a></li>",
        html_escape(href), html_escape(title), html_escape(code), html_escape(version), html_escape(status), html_escape(summary)
    )
}

pub fn render_index(papers: &[PaperDoc]) -> String {
    let mut cards = Vec::new();
    for p in papers.iter().filter(|d| d.meta.paper_id == "WP-00") {
        cards.push(paper_card(&p.path, &p.meta.title, &p.meta.paper_id, &p.meta.version, &p.meta.status, &p.meta.summary));
    }
    cards.push(paper_card(
        "/research/deterministic-valid-state-manifolds/",
        "Deterministic Valid-State Manifolds (Interactive Reader)",
        "Flagship",
        "0.5.0",
        "Interactive Reader",
        "Multi-depth public, builder, and formal white paper with live track/bumper simulation.",
    ));
    for p in papers.iter().filter(|d| d.meta.paper_id != "WP-00") {
        cards.push(paper_card(&p.path, &p.meta.title, &p.meta.paper_id, &p.meta.version, &p.meta.status, &p.meta.summary));
    }
    let table = render_companion_table();
    let body = format!(
        "    <header class=\"memoirs-intro\">\n      <div class=\"memoirs-kicker-row\"><span class=\"memoir-badge\" data-status=\"published\">Published Research</span></div>\n      <h1>Research &amp; White Papers</h1>\n      <p class=\"memoirs-lead\">Published white papers on compile-time valid-state manifolds, bijective tool grammars, creative publishing, and deterministic systems — paired with the 21-paper companion series and <a href=\"/governance/\">Foundational Governance Charter</a>.</p>\n    </header>\n    <section class=\"memoir-section\">\n      <h2>Flagship &amp; Published Papers</h2>\n      <ul class=\"memoir-list\" role=\"list\">\n{}\n      </ul>\n    </section>\n    {table}",
        cards.join("\n")
    );
    wrap_research_page("Research & White Papers | Maxl Dale", "Staged public white papers and companion research series by Maxl Dale.", "https://maxldale.com/research/", &body)
}

pub fn render_paper(paper: &PaperDoc, all: &[PaperDoc]) -> String {
    let m = &paper.meta;
    let toc_items: Vec<String> = paper.rendered.anchors.iter().filter(|a| a.kind == "heading").map(|a| {
        format!("<li class=\"memoir-toc-l{}\"><a href=\"#{}\">{}</a></li>", a.level, html_escape(&a.id), html_escape(&a.label))
    }).collect();
    let toc = if toc_items.is_empty() { String::new() } else {
        format!("<nav aria-label=\"Jump to section\" class=\"memoir-toc wp-toc\"><h2>Jump to Section</h2><ol>{}</ol></nav>", toc_items.join(""))
    };
    let crosslinks = render_crosslinks(paper, all);
    let body = format!(
        "    <article class=\"memoir-article wp-article\">\n      <p class=\"memoir-back-row\"><a href=\"/research/\" class=\"memoir-back-link\">← Research</a></p>\n      <header class=\"memoir-header\">\n        <div class=\"memoir-kicker-row\"><span class=\"wp-code-badge\">{}</span><span class=\"wp-version-pill\">v{}</span><span class=\"memoir-badge\" data-status=\"published\">{}</span><span class=\"memoir-meta\">{}</span></div>\n        <h1>{}</h1>\n        <p class=\"memoir-subtitle\">{}</p>\n      </header>\n      {toc}\n      <div class=\"memoir-body wp-body\">\n{}      </div>\n      {crosslinks}\n      <span class=\"sr-only\" role=\"status\" aria-live=\"polite\" data-memoir-status></span>\n    </article>",
        html_escape(&m.paper_id), html_escape(&m.version), html_escape(&m.status), html_escape(&m.date),
        html_escape(&m.title), html_escape(&m.summary), paper.rendered.html
    );
    wrap_research_page(&format!("{} — Research | Maxl Dale", m.title), &m.summary, &m.canonical, &body)
}
