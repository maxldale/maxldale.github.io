//! Required-route manifest (`compat-routes.json`), legacy redirect resolver, route-to-file mapper and verifier.

use std::fs;
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Compat {
    pub min_bytes: u64,
    pub routes: Vec<String>,
}

/// Parses `{"min_bytes": N, "routes": ["/a/", ...]}` without any parser dependency.
pub fn parse_compat(raw: &str) -> Result<Compat, String> {
    let after = |key: &str| -> Result<&str, String> {
        let at = raw.find(&format!("\"{key}\"")).ok_or_else(|| format!("missing \"{key}\""))? + key.len() + 2;
        raw[at..].trim_start().strip_prefix(':').map(str::trim_start).ok_or_else(|| format!("malformed \"{key}\""))
    };
    let digits: String = after("min_bytes")?.chars().take_while(char::is_ascii_digit).collect();
    let min_bytes = digits.parse().map_err(|_| "min_bytes must be a non-negative integer".to_string())?;
    let list = after("routes")?.strip_prefix('[').ok_or("routes must be an array")?;
    let mut routes = Vec::new();
    let (mut cur, mut in_str, mut esc) = (String::new(), false, false);
    for c in list.chars() {
        if in_str {
            match (esc, c) {
                (true, _) => { cur.push(c); esc = false; }
                (false, '\\') => esc = true,
                (false, '"') => { in_str = false; routes.push(std::mem::take(&mut cur)); }
                (false, _) => cur.push(c),
            }
        } else if c == '"' { in_str = true; } else if c == ']' { break; }
    }
    if let Some(bad) = routes.iter().find(|r| route_to_file(r).is_none()) { return Err(format!("invalid route: {bad}")); }
    Ok(Compat { min_bytes, routes })
}

use crate::koban_gen::{compat_redirect_policy as redir_pol, compat_route_policy as route_pol};

/// Legacy `/essay*` and `/essays*` routes map to `/pieces/...`; everything else has no redirect.
pub fn resolve_redirect(route: &str) -> Option<String> {
    for prefix in ["/essays/", "/essay/"] {
        if let Some(rest) = route.strip_prefix(prefix) {
            let slug = rest.trim_end_matches('/');
            let mut ctx = redir_pol::Context { has_prefix: true, ends_slash: route.ends_with('/'), slug_has_slash: slug.contains('/'), slug_empty: slug.is_empty() };
            return match redir_pol::try_step(redir_pol::State::INITIAL, redir_pol::Event::Classify, &mut ctx).ok()?.next {
                redir_pol::State::PiecesRoot => Some("/pieces/".into()),
                redir_pol::State::PiecesSlug => Some(format!("/pieces/{slug}/")),
                _ => None,
            };
        }
    }
    None
}

/// `/` -> `index.html`, `/404.html` -> `404.html`, `/a/b/` -> `a/b/index.html`; anything unsafe maps to `None`.
pub fn route_to_file(route: &str) -> Option<String> {
    let rest = route.strip_prefix('/').unwrap_or("");
    let mut ctx = route_pol::Context {
        starts_slash: route.starts_with('/'),
        has_bad_seq: rest.contains("..") || rest.contains('\\') || rest.contains("//"),
        is_empty: rest.is_empty(),
        ends_slash: rest.ends_with('/'),
        ends_html: rest.ends_with(".html"),
    };
    match route_pol::try_step(route_pol::State::INITIAL, route_pol::Event::MapRoute, &mut ctx).ok()?.next {
        route_pol::State::IndexHtml => Some("index.html".into()),
        route_pol::State::NestedIndex => Some(format!("{rest}index.html")),
        route_pol::State::HtmlFile => Some(rest.to_string()),
        _ => None,
    }
}

/// Fails closed unless every route exists as a regular file of at least `min_bytes`. Returns the verified count.
pub fn verify_compat_routes(out: &Path, compat: &Compat) -> Result<usize, String> {
    let mut problems = Vec::new();
    for route in &compat.routes {
        let ok = route_to_file(route).and_then(|f| fs::symlink_metadata(out.join(f)).ok()).is_some_and(|m| m.is_file() && m.len() >= compat.min_bytes);
        if !ok { problems.push(route.as_str()); }
    }
    if problems.is_empty() { Ok(compat.routes.len()) } else { Err(format!("compat verification failed for {} route(s): {}", problems.len(), problems.join(", "))) }
}
