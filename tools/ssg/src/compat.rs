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

/// Legacy `/essay*` and `/essays*` routes map to `/pieces/...`; everything else has no redirect.
pub fn resolve_redirect(route: &str) -> Option<String> {
    for prefix in ["/essays/", "/essay/"] {
        if let Some(rest) = route.strip_prefix(prefix) {
            let slug = rest.trim_end_matches('/');
            if !route.ends_with('/') || slug.contains('/') { return None; }
            return Some(if slug.is_empty() { "/pieces/".into() } else { format!("/pieces/{slug}/") });
        }
    }
    None
}

/// `/` -> `index.html`, `/404.html` -> `404.html`, `/a/b/` -> `a/b/index.html`; anything unsafe maps to `None`.
pub fn route_to_file(route: &str) -> Option<String> {
    let rest = route.strip_prefix('/')?;
    if rest.contains("..") || rest.contains('\\') || rest.contains("//") { return None; }
    if rest.is_empty() { return Some("index.html".into()); }
    if rest.ends_with('/') { return Some(format!("{rest}index.html")); }
    rest.ends_with(".html").then(|| rest.to_string())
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
