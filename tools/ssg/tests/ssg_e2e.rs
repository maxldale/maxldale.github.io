use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use maxldale_ssg::compat::{parse_compat, resolve_redirect, route_to_file, verify_compat_routes};
use maxldale_ssg::redirect::render_redirect;

static SEQ: AtomicUsize = AtomicUsize::new(0);

fn tmp(tag: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("ssg-e2e-{tag}-{}-{}", std::process::id(), SEQ.fetch_add(1, Ordering::Relaxed)));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    d
}

fn page(label: &str) -> String { format!("<!doctype html><html><body>{label}{}</body></html>", " padding".repeat(40)) }

fn write(path: &Path, body: &str) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, body).unwrap();
}

const COMPAT: &str = "{\n  \"min_bytes\": 200,\n  \"routes\": [\"/\", \"/404.html\", \"/pieces/\", \"/pieces/story/\", \"/essay/\", \"/essay/story/\", \"/essays/\", \"/essays/story/\"]\n}";

fn site(tag: &str) -> PathBuf {
    let r = tmp(tag);
    write(&r.join("compat-routes.json"), COMPAT);
    write(&r.join("public/robots.txt"), "User-agent: *\n");
    write(&r.join("public/.DS_Store"), "junk");
    write(&r.join("site/assets/_astro/app.js"), "console.log(1);");
    for (f, l) in [("index.html", "home"), ("404.html", "missing"), ("pieces/index.html", "pieces"), ("pieces/story/index.html", "story")] { write(&r.join("site/pages").join(f), &page(l)); }
    r
}

#[test]
fn builds_pages_assets_public_redirects_and_verifies_compat() {
    let root = site("ok");
    let out = root.join("dist");
    write(&out.join("stale.txt"), "old");
    let r = maxldale_ssg::build(&root, &out).expect("build");
    assert_eq!((r.pages, r.redirects, r.assets, r.public_files, r.compat_verified), (4, 4, 1, 1, 8));
    assert!(!out.join("stale.txt").exists() && !out.join(".DS_Store").exists(), "old output replaced, junk skipped");
    assert!(out.join("_astro/app.js").is_file() && out.join("robots.txt").is_file());
    let redirect = fs::read_to_string(out.join("essay/story/index.html")).unwrap();
    for want in ["http-equiv=\"refresh\" content=\"0;url=/pieces/story/\"", "href=\"https://maxldale.com/pieces/story/\"", "noindex, nofollow", "window.location.replace(\"/pieces/story/\" + window.location.search + window.location.hash)"] {
        assert!(redirect.contains(want), "missing {want}");
    }
    assert!(fs::read_to_string(out.join("essays/index.html")).unwrap().contains("url=/pieces/\""));
    assert_eq!(fs::read_dir(&root).unwrap().filter(|e| e.as_ref().unwrap().file_name().to_string_lossy().starts_with(".ssg-staging")).count(), 0, "staging cleaned");
    assert_eq!(maxldale_ssg::build(&root, &out).unwrap().compat_verified, 8, "rebuild is idempotent");
}

#[test]
fn missing_or_tiny_route_fails_closed_and_leaves_existing_output_untouched() {
    let root = site("missing");
    fs::remove_file(root.join("site/pages/pieces/story/index.html")).unwrap();
    let out = root.join("dist");
    write(&out.join("keep.txt"), "previous build");
    let err = maxldale_ssg::build(&root, &out).unwrap_err();
    assert!(err.contains("/pieces/story/"), "{err}");
    assert_eq!(fs::read_to_string(out.join("keep.txt")).unwrap(), "previous build");
    write(&root.join("site/pages/pieces/story/index.html"), "tiny");
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("/pieces/story/"));
    assert!(fs::read_dir(&root).unwrap().all(|e| !e.unwrap().file_name().to_string_lossy().starts_with(".ssg-staging")));
}

#[cfg(unix)]
#[test]
fn symlinks_are_refused_everywhere() {
    use std::os::unix::fs::symlink;
    let root = site("sym");
    let outside = tmp("outside");
    write(&outside.join("secret.html"), "secret");
    symlink(outside.join("secret.html"), root.join("site/pages/leak.html")).unwrap();
    let out = root.join("dist");
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("refusing symlink"));
    assert!(!out.exists(), "nothing published on refusal");
    fs::remove_file(root.join("site/pages/leak.html")).unwrap();
    symlink(&outside, root.join("public/linked-dir")).unwrap();
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("refusing symlink"));
    fs::remove_file(root.join("public/linked-dir")).unwrap();
    let link_root = tmp("linkroot").join("r");
    symlink(&root, &link_root).unwrap();
    assert!(maxldale_ssg::build(&link_root, &tmp("o").join("dist")).unwrap_err().contains("refusing symlink"));
    let link_out = tmp("linkout").join("dist");
    symlink(&outside, &link_out).unwrap();
    assert!(maxldale_ssg::build(&root, &link_out).unwrap_err().contains("refusing symlink"));
}

#[test]
fn redirect_page_escapes_html_and_js_contexts_and_is_not_tiny() {
    let page = render_redirect("/pieces/x/\"><script>alert(1)</script>'\\\n").unwrap();
    assert!(page.len() >= 200 && !page.contains("<script>alert"), "{page}");
    assert!(page.contains("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&#39;"));
    assert!(page.contains("\\u003cscript\\u003ealert(1)\\u003c/script\\u003e\\u0027\\\\\\n"));
    assert!(render_redirect("/pieces/").unwrap().len() >= 200);
    for bad in ["https://evil.example/", "//evil.example/", "javascript:alert(1)", ""] { assert!(render_redirect(bad).is_err(), "{bad}"); }
}

#[test]
fn compat_parsing_redirect_resolution_and_route_mapping() {
    let c = parse_compat(COMPAT).unwrap();
    assert_eq!((c.min_bytes, c.routes.len()), (200, 8));
    assert!(parse_compat("{\"min_bytes\":1}").is_err() && parse_compat("{\"min_bytes\":1,\"routes\":[\"no-slash\"]}").is_err() && parse_compat("{\"min_bytes\":1,\"routes\":[\"/../x/\"]}").is_err());
    for (from, to) in [("/essay/", "/pieces/"), ("/essays/", "/pieces/"), ("/essay/a-b/", "/pieces/a-b/"), ("/essays/a-b/", "/pieces/a-b/")] { assert_eq!(resolve_redirect(from).as_deref(), Some(to), "{from}"); }
    for none in ["/", "/pieces/x/", "/essay/a/b/", "/essay/x", "/essayist/"] { assert_eq!(resolve_redirect(none), None, "{none}"); }
    assert_eq!(route_to_file("/").as_deref(), Some("index.html"));
    assert_eq!(route_to_file("/404.html").as_deref(), Some("404.html"));
    assert_eq!(route_to_file("/a/b/").as_deref(), Some("a/b/index.html"));
    assert!(route_to_file("/a").is_none() && route_to_file("a/").is_none() && route_to_file("/a//b/").is_none());
    let d = tmp("verify");
    assert!(verify_compat_routes(&d, &c).unwrap_err().contains("8 route(s)"));
}

#[test]
fn builds_real_site_into_dist_when_present() {
    let repo_root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().parent().unwrap();
    if !(repo_root.join("site/pages/index.html").is_file() && repo_root.join("compat-routes.json").is_file()) { return; }
    let rep = maxldale_ssg::build(repo_root, &repo_root.join("dist")).expect("real site build");
    eprintln!("SSG_BUILD_REPORT pages={} redirects={} assets={} public={} compat={} elapsed_ms={}", rep.pages, rep.redirects, rep.assets, rep.public_files, rep.compat_verified, rep.elapsed_ms);
    assert!(rep.compat_verified >= 38 && rep.research_papers >= 2 && rep.redirects >= 20 && rep.pages >= 17 && rep.assets >= 15, "{rep:?}");
    for f in ["dist/status/index.html", "dist/demos/collatz/index.html", "dist/research/deterministic-valid-state-manifolds/index.html", "dist/research/index.html", "dist/research/deterministic-valid-state-manifolds-v06/index.html", "dist/research/delta-zero-bijective-grammars/index.html", "dist/white-papers/index.html", "dist/research.css", "dist/memoirs/index.html", "dist/memoirs/index.json"] {
        assert!(repo_root.join(f).is_file(), "{f}");
    }
    let res_css = fs::read_to_string(repo_root.join("dist/research.css")).unwrap();
    assert!(!res_css.contains("0.72rem") && res_css.contains("0.75rem") && res_css.contains("forced-colors") && res_css.contains("prefers-reduced-motion"));
    let res_idx = fs::read_to_string(repo_root.join("dist/research/index.html")).unwrap();
    for &(_, _, url) in maxldale_ssg::research::series::COMPANION_SERIES {
        assert!(url.ends_with('/') && res_idx.contains(&format!("href=\"{url}\"")), "companion link missing trailing /: {url}");
    }
    let real_wp00 = fs::read_to_string(repo_root.join("dist/research/deterministic-valid-state-manifolds-v06/index.html")).unwrap();
    assert_no_interactive_in_summary(&real_wp00);
    for banned in ["Drop-In Delta", "Drop-In Merge Checklist", "(single-screen modules)"] {
        assert!(!real_wp00.contains(banned), "WP-00 leaked {banned}");
    }
    assert!(real_wp00.contains("v0.5 to v0.6.3 Revision Summary"));
    assert_no_interactive_in_summary(&fs::read_to_string(repo_root.join("dist/research/delta-zero-bijective-grammars/index.html")).unwrap());
    let mem_html = fs::read_to_string(repo_root.join("dist/memoirs/index.html")).unwrap();
    for mark in ["<main", "<footer", "aThousandCarets, LLC", "Living Book · Work in Progress", "Memoirs | Maxl Dale"] {
        assert!(mem_html.contains(mark), "memoirs/index.html lacks {mark}");
    }
    let mem_json = fs::read_to_string(repo_root.join("dist/memoirs/index.json")).unwrap();
    assert!(mem_json.contains("\"schema_v\": 1") && mem_json.contains("\"section\": \"memoirs\""));
    let mut stack = vec![repo_root.join("site/pages")];
    let mut checked = 0;
    while let Some(dir) = stack.pop() {
        for entry in fs::read_dir(&dir).unwrap() {
            let p = entry.unwrap().path();
            if p.is_dir() { stack.push(p); continue; }
            if p.extension().is_none_or(|e| e != "html") { continue; }
            let rel = p.strip_prefix(repo_root.join("site/pages")).unwrap();
            let built = fs::read_to_string(repo_root.join("dist").join(rel)).unwrap();
            if built.contains("http-equiv=\"refresh\"") { continue; }
            for landmark in ["<main", "<footer", "aThousandCarets, LLC"] { assert!(built.contains(landmark), "{} lacks {landmark}", rel.display()); }
            checked += 1;
        }
    }
    assert!(checked >= 10, "landmark walk covered {checked} pages");
}

#[test]
fn memoirs_draft_living_published_filtering() {
    let root = site("mem-filter");
    write(&root.join("content/memoirs/_template-entry.md"), "---\nid: tmpl\ntitle: T\nstatus: living\n---\nBody");
    write(&root.join("content/memoirs/README.md"), "# Guide\n");
    write(&root.join("content/memoirs/draft-note.md"), "---\nid: draft-note\nslug: draft-note\nkind: entry\ntitle: Secret Draft\nstatus: draft\ndate: 2026-12-01\n---\nDraft body.");
    write(&root.join("content/memoirs/chap-one.md"), "---\nid: chap-one\nslug: chap-one\nkind: chapter\ntitle: Chapter One\nstatus: living\norder: 1\n---\nLiving text.");
    write(&root.join("content/memoirs/pub-note.md"), "---\nid: pub-note\nslug: pub-note\nkind: entry\ntitle: Pub Note\nstatus: published\ndate: 2026-12-02\n---\nPublished text.");
    let out = root.join("dist");
    let r1 = maxldale_ssg::build(&root, &out).expect("default build");
    assert_eq!((r1.memoirs, r1.drafts_skipped), (2, 1));
    assert!(!out.join("memoirs/draft-note/index.html").exists());
    assert!(!out.join("memoirs/_template-entry/index.html").exists());
    assert!(out.join("memoirs/chap-one/index.html").is_file());
    let json1 = fs::read_to_string(out.join("memoirs/index.json")).unwrap();
    assert!(!json1.contains("draft-note") && json1.contains("chap-one") && json1.contains("pub-note"));

    let r2 = maxldale_ssg::build_with_options(&root, &out, maxldale_ssg::BuildOptions { include_drafts: true }).expect("drafts build");
    assert_eq!((r2.memoirs, r2.drafts_skipped), (3, 0));
    let draft_html = fs::read_to_string(out.join("memoirs/draft-note/index.html")).unwrap();
    assert!(draft_html.contains("Draft Preview") && draft_html.contains("noindex"));
}

#[test]
fn memoirs_anchors_copy_buttons_backlinks_and_catalog() {
    let root = site("mem-graph");
    write(&root.join("content/memoirs/early.md"), "---\nid: early-id\nslug: early\nkind: chapter\ntitle: Early Chapter\nstatus: living\norder: 1\n---\n# Opening {#custom-anchor}\n\nFirst paragraph.\n\n## Auto Heading\n\nSecond paragraph.");
    write(&root.join("content/memoirs/later.md"), "---\nid: later-id\nslug: later\nkind: entry\ntitle: Later Note\nstatus: published\ndate: 2026-12-10\ncross_links:\n  - kind: chapter\n    target: early\n    anchor: custom-anchor\n  - kind: paper\n    target: /research/deterministic-valid-state-manifolds/\n---\nSee [Pieces](/pieces/) and [Ext](https://example.com/ref).");
    let out = root.join("dist");
    maxldale_ssg::build(&root, &out).expect("graph build");
    let early_html = fs::read_to_string(out.join("memoirs/early/index.html")).unwrap();
    for want in ["id=\"custom-anchor\"", "id=\"sec-auto-heading\"", "id=\"p-1\"", "data-copy-anchor=\"#custom-anchor\"", "Referenced by", "/memoirs/later/", "#custom-anchor", "data-memoir-id=\"early-id\""] {
        assert!(early_html.contains(want), "early missing {want}");
    }
    let later_html = fs::read_to_string(out.join("memoirs/later/index.html")).unwrap();
    for want in ["White Paper: Deterministic Valid-State Manifolds", "Writing: Pieces", "target=\"_blank\" rel=\"noopener noreferrer\""] {
        assert!(later_html.contains(want), "later missing {want}");
    }
    let json = fs::read_to_string(out.join("memoirs/index.json")).unwrap();
    assert!(json.contains("\"forward_links\":") && json.contains("\"backlinks\":") && json.contains("\"anchor\":\"custom-anchor\""));
}

#[test]
fn memoirs_rejects_unsafe_urls_xss_duplicates_and_symlinks() {
    let root = site("mem-safe");
    write(&root.join("content/memoirs/xss.md"), "---\nid: xss\nslug: xss\ntitle: \"<script>alert(1)</script>\"\nstatus: published\n---\nText [click](javascript:alert(1)) and <img src=x>.");
    let out = root.join("dist");
    maxldale_ssg::build(&root, &out).expect("xss escaped");
    let html = fs::read_to_string(out.join("memoirs/xss/index.html")).unwrap();
    assert!(!html.contains("<script>alert") && !html.contains("href=\"javascript:") && html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));

    write(&root.join("content/memoirs/bad-link.md"), "---\nid: bad-link\nslug: bad-link\ntitle: Bad\nstatus: published\ncross_links:\n  - kind: external\n    target: javascript:alert(1)\n---\nBody");
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("unsafe cross_link target"));
    fs::remove_file(root.join("content/memoirs/bad-link.md")).unwrap();

    write(&root.join("content/memoirs/dup.md"), "---\nid: xss\nslug: dup\ntitle: Dup\nstatus: published\n---\nBody");
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("duplicate memoir id"));
    fs::remove_file(root.join("content/memoirs/dup.md")).unwrap();

    #[cfg(unix)]
    {
        let outside = tmp("mem-outside");
        write(&outside.join("leak.md"), "---\nid: leak\nslug: leak\ntitle: Leak\nstatus: published\n---\nBody");
        std::os::unix::fs::symlink(outside.join("leak.md"), root.join("content/memoirs/leak.md")).unwrap();
        assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("refusing symlink"));
    }
}

#[test]
fn memoirs_foundational_anchor_enforces_uniqueness_and_wires_auto_links() {
    let root = site("mem-root");
    write(&root.join("content/memoirs/foundation.md"), "---\nid: root-id\nslug: foundation\nkind: chapter\norder: 0\nfoundational: true\ntitle: The Root\nstatus: living\n---\n# Premise {#core-premise}\n\nRoot text.");
    write(&root.join("content/memoirs/chapter-two.md"), "---\nid: ch2\nslug: chapter-two\nkind: chapter\norder: 2\ntitle: Chapter Two\nstatus: published\n---\nImplicitly linked.");
    write(&root.join("content/memoirs/anchored-note.md"), "---\nid: n1\nslug: anchored-note\nkind: entry\ndate: 2026-12-15\ntitle: Anchored Note\nstatus: published\ncross_links:\n  - kind: chapter\n    target: foundation\n    anchor: core-premise\n---\nExplicitly anchored.");
    let out = root.join("dist");
    maxldale_ssg::build(&root, &out).expect("foundational build");
    let idx_html = fs::read_to_string(out.join("memoirs/index.html")).unwrap();
    assert!(idx_html.contains("Foundational Anchor") && idx_html.contains("/memoirs/foundation/"));
    let root_html = fs::read_to_string(out.join("memoirs/foundation/index.html")).unwrap();
    assert!(root_html.contains("data-foundational=\"true\"") && root_html.contains("Chapter Two") && root_html.contains("Anchored Note") && root_html.contains("#core-premise"));
    let ch2_html = fs::read_to_string(out.join("memoirs/chapter-two/index.html")).unwrap();
    assert!(ch2_html.contains("↑ Foundational Anchor") && ch2_html.contains("The Root"));
    let json = fs::read_to_string(out.join("memoirs/index.json")).unwrap();
    assert!(json.contains("\"foundational_id\": \"root-id\"") && json.contains("\"foundational_path\": \"/memoirs/foundation/\"") && json.contains("\"foundational\": true"));

    write(&root.join("content/memoirs/second-root.md"), "---\nid: root-2\nslug: second-root\nfoundational: true\ntitle: Second Root\nstatus: draft\n---\nDup.");
    assert!(maxldale_ssg::build(&root, &out).unwrap_err().contains("duplicate foundational memoir"));
}

fn assert_no_interactive_in_summary(html: &str) {
    let (mut rest, mut count) = (html, 0usize);
    while let Some(start) = rest.find("<summary") {
        let after = &rest[start..];
        let gt = after.find('>').expect("summary open tag");
        let end = after[gt + 1..].find("</summary>").expect("closing </summary>");
        let inner = &after[gt + 1..gt + 1 + end];
        assert!(!inner.contains("<a ") && !inner.contains("<button "), "interactive child inside <summary>: {inner}");
        count += 1;
        rest = &after[gt + 1 + end + 10..];
    }
    assert!(count >= 1, "expected at least one <summary>");
    assert!(html.contains("<div class=\"wp-layer-actions\">"), "missing .wp-layer-actions");
}

#[test]
fn research_builds_wp00_wp06_index_tables_details_and_redirect() {
    let root = site("research");
    write(&root.join("content/research/wp00.md"), "---\nslug: deterministic-valid-state-manifolds-v06\npaper_id: WP-00\nversion: 0.6.3\ndate: 2026-12\nstatus: Staged Public Release\ntitle: Manifolds Addendum\nsummary: Backfill summary.\ncanonical: https://maxldale.com/research/deterministic-valid-state-manifolds-v06/\n---\n# Title\n\n## Overview\n\nIntro.\n\n## Empirical Table\n\n| Suite | Result |\n| :--- | ---: |\n| Verifier | 0 divergences |\n");
    write(&root.join("content/research/wp06.md"), "---\nslug: delta-zero-bijective-grammars\npaper_id: WP-06\nversion: 0.3.0\ndate: 2026-12\nstatus: Staged Public Release\ntitle: Delta-Zero\nsummary: Bijective grammars.\ncanonical: https://maxldale.com/research/delta-zero-bijective-grammars/\n---\n# Delta-Zero\n\n## Overview\n\nPlain English.\n\n## Baseline\n\n| Check | Pass |\n| :--- | :--- |\n| Codebook | 38/38 |\n");
    let out = root.join("dist");
    let rep = maxldale_ssg::build(&root, &out).expect("research build");
    assert_eq!(rep.research_papers, 2);
    let idx = fs::read_to_string(out.join("research/index.html")).unwrap();
    for want in ["Research &amp; White Papers", "v0.6.3", "v0.3.0", "WP-00", "WP-06", "<table>", "athousandcarets.com/research/"] {
        assert!(idx.contains(want), "research/index.html missing {want}");
    }
    for &(_, _, url) in maxldale_ssg::research::series::COMPANION_SERIES {
        assert!(url.ends_with('/') && idx.contains(&format!("href=\"{url}\"")), "companion link missing trailing /: {url}");
    }
    let wp00 = fs::read_to_string(out.join("research/deterministic-valid-state-manifolds-v06/index.html")).unwrap();
    for want in ["v0.6.3", "WP-00", "<div class=\"wp-table-wrap\">", "<table>", "<thead>", "<tbody>", "data-align=\"right\"", "<details class=\"wp-layer\" open>"] {
        assert!(wp00.contains(want), "wp00 missing {want}");
    }
    assert_no_interactive_in_summary(&wp00);
    let wp06 = fs::read_to_string(out.join("research/delta-zero-bijective-grammars/index.html")).unwrap();
    assert!(wp06.contains("v0.3.0") && wp06.contains("WP-06") && wp06.contains("<table>") && wp06.contains("<details class=\"wp-layer\" open>"));
    assert_no_interactive_in_summary(&wp06);
    let redir = fs::read_to_string(out.join("white-papers/index.html")).unwrap();
    assert!(redir.contains("url=/research/\"") && redir.contains("https://maxldale.com/research/"));
}
