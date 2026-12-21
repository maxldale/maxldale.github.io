//! Static `/governance/` canonical charter compiler.

use std::fs;
use std::path::Path;

use crate::research::{markdown::render_markdown, render::wrap_research_page};

pub fn compile(root: &Path, staged: &Path) -> Result<usize, String> {
    let src = root.join("content/governance/charter.md");
    if !src.is_file() {
        return Ok(0);
    }
    let raw = fs::read_to_string(&src).map_err(|e| format!("cannot read charter.md: {e}"))?;
    let rendered = render_markdown(&raw);
    let body = format!(
        "    <article class=\"memoir-article wp-article\">\n      <p class=\"memoir-back-row\"><a href=\"/research/\" class=\"memoir-back-link\">← Research</a></p>\n      <header class=\"memoir-header\">\n        <div class=\"memoir-kicker-row\"><span class=\"wp-code-badge\">Charter</span><span class=\"wp-version-pill\">v1.0.0</span><span class=\"memoir-badge\" data-status=\"published\">Published</span><span class=\"memoir-meta\">December 2026</span></div>\n        <h1>Foundational Governance Charter</h1>\n        <p class=\"memoir-subtitle\">Five plain-English design and engineering commitments across every aThousandCarets, LLC tool and site.</p>\n      </header>\n      <div class=\"memoir-body wp-body\">\n{}      </div>\n      <span class=\"sr-only\" role=\"status\" aria-live=\"polite\" data-memoir-status></span>\n    </article>",
        rendered.html
    );
    let html = wrap_research_page(
        "Foundational Governance Charter | Maxl Dale",
        "Canonical Foundational Governance Charter (v1.0.0) for Maxl Dale and aThousandCarets, LLC.",
        "https://maxldale.com/governance/",
        &body,
    );
    let out_dir = staged.join("governance");
    fs::create_dir_all(&out_dir).map_err(|e| format!("cannot create governance dir: {e}"))?;
    fs::write(out_dir.join("index.html"), html).map_err(|e| format!("cannot write governance/index.html: {e}"))?;
    Ok(1)
}
