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
    assert!(rep.compat_verified >= 33 && rep.redirects >= 20 && rep.pages >= 17 && rep.assets >= 15, "{rep:?}");
    for f in ["dist/status/index.html", "dist/demos/collatz/index.html", "dist/research/deterministic-valid-state-manifolds/index.html"] {
        assert!(repo_root.join(f).is_file(), "{f}");
    }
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
