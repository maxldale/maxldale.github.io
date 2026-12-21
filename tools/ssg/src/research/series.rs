//! Companion series manifest and cross-link box renderer for `/research/`.

use crate::memoirs::escape::html_escape;

use super::frontmatter::PaperDoc;

pub const COMPANION_SERIES: &[(&str, &str, &str)] = &[
    ("WP #1", "Deterministic Specification Compilation & Mechanical Anti-Fraud Gates", "https://athousandcarets.com/research/deterministic-specification-compilation/"),
    ("WP #2", "Compute-Once Deterministic Software Collapse & Closed-Loop Curation", "https://athousandcarets.com/research/compute-once-software-collapse/"),
    ("WP #3", "Generator-Only Languages, Strangler Bridges & Proof-Backed Context", "https://athousandcarets.com/research/generator-only-languages-strangler/"),
    ("WP #4", "Fractal State-Space Composition & Quotient Compression", "https://athousandcarets.com/research/fractal-state-space-quotient/"),
    ("WP #5", "Zero-Copy Semantic Knowledge Engines & Privacy-Scoped Shards", "https://athousandcarets.com/research/zero-copy-semantic-knowledge/"),
    ("WP #7", "Deterministic Graph Layout & Pure-SVG Verification", "https://athousandcarets.com/research/deterministic-graph-layout-svg/"),
    ("WP #8", "Instant Tiered Web & Local Loops", "https://athousandcarets.com/research/instant-tiered-web-and-local-loops/"),
    ("WP #9", "Offline Continuity & Rolling Last-Known-Good Snapshots", "https://athousandcarets.com/research/offline-continuity-rolling-lkg/"),
    ("WP #10", "Sovereign Compute & Browser-Adaptive Shells", "https://athousandcarets.com/research/sovereign-compute-adaptive-shells/"),
    ("WP #11", "Zero-Email From-Scratch Public Intake Services", "https://athousandcarets.com/research/zero-email-from-scratch-services/"),
    ("WP #12", "Local-First Personal Workspaces", "https://athousandcarets.com/research/local-first-personal-workspaces/"),
    ("WP #13", "Capability-Bounded Local Automation", "https://athousandcarets.com/research/capability-bounded-local-automation/"),
    ("WP #14", "Bounded Multi-Agent Orchestration & Context Genetics", "https://athousandcarets.com/research/bounded-multi-agent-orchestration/"),
    ("WP #15", "Lucky 10,000 Clarity Contract & Guided Onboarding", "https://athousandcarets.com/research/lucky-10000-clarity-contract/"),
    ("WP #17", "Pure-Rust & WASM Personal Apps", "https://athousandcarets.com/research/pure-rust-wasm-personal-apps/"),
    ("WP #18", "Subset Artifactory & k-Anonymous Ergonomics Telemetry", "https://athousandcarets.com/research/subset-artifactory-k-anon-telemetry/"),
    ("WP #19", "Low-Stakes Canary Playgrounds", "https://athousandcarets.com/research/low-stakes-canary-playgrounds/"),
    ("WP #20", "Wandering Path Craft & Stewardship", "https://athousandcarets.com/research/wandering-path-craft-stewardship/"),
    ("WP #21", "Repairable Zero-Cloud Hardware", "https://athousandcarets.com/research/repairable-zero-cloud-hardware/"),
    ("WP #22", "Clean-Room Post-Monolith Rewrites", "https://athousandcarets.com/research/clean-room-post-monolith-rewrites/"),
    ("WP #23", "Two-Lane Intake & Vickrey Priority Review", "https://athousandcarets.com/research/two-lane-intake-vickrey-review/"),
];

pub fn render_companion_table() -> String {
    let mut rows = String::new();
    for &(code, title, url) in COMPANION_SERIES {
        rows.push_str(&format!(
            "<tr><td><span class=\"wp-code-badge\">{code}</span></td><td><a href=\"{url}\" target=\"_blank\" rel=\"noopener noreferrer\">{}</a></td><td>athousandcarets.com</td></tr>\n",
            html_escape(title)
        ));
    }
    format!(
        "<section class=\"memoir-section\">\n<h2>Companion Series (athousandcarets.com)</h2>\n<div class=\"wp-table-wrap\">\n<table>\n<thead><tr><th scope=\"col\">Paper</th><th scope=\"col\">Title</th><th scope=\"col\">Host</th></tr></thead>\n<tbody>\n{rows}</tbody>\n</table>\n</div>\n</section>"
    )
}

pub fn render_crosslinks(paper: &PaperDoc, all: &[PaperDoc]) -> String {
    let mut items = String::from(
        "<li><a href=\"/research/deterministic-valid-state-manifolds/\">Flagship v0.5 Interactive Reader: Deterministic Valid-State Manifolds</a></li>\n",
    );
    for other in all.iter().filter(|p| p.meta.slug != paper.meta.slug) {
        items.push_str(&format!(
            "<li><a href=\"{}\">{}: {} (v{})</a></li>\n",
            html_escape(&other.path),
            html_escape(&other.meta.paper_id),
            html_escape(&other.meta.title),
            html_escape(&other.meta.version)
        ));
    }
    items.push_str("<li><a href=\"https://athousandcarets.com/research/\" target=\"_blank\" rel=\"noopener noreferrer\">Companion Series Hub: athousandcarets.com/research/</a></li>\n");
    for idx in [0usize, 4, 5] {
        let (code, title, url) = COMPANION_SERIES[idx];
        items.push_str(&format!(
            "<li><a href=\"{url}\" target=\"_blank\" rel=\"noopener noreferrer\">{code}: {}</a></li>\n",
            html_escape(title)
        ));
    }
    format!(
        "<aside class=\"memoir-connections wp-crosslinks\" aria-label=\"Series Cross-Links\">\n  <section><h2>Series Cross-Links</h2><ul class=\"memoir-links-list\" role=\"list\">\n{items}  </ul></section>\n</aside>"
    )
}
