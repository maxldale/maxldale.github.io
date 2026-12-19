//! Clean, deterministic HTML redirect page (meta refresh + canonical + script, escaped for both contexts).

const ORIGIN: &str = "https://maxldale.com";

fn html_escape(s: &str) -> String {
    s.chars().fold(String::new(), |mut out, c| {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
        out
    })
}

fn js_escape(s: &str) -> String {
    s.chars().fold(String::new(), |mut out, c| {
        match c {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '<' | '>' | '&' | '\'' | '\u{2028}' | '\u{2029}' => out.push_str(&format!("\\u{:04x}", c as u32)),
            _ => out.push(c),
        }
        out
    })
}

/// Renders the redirect page for the site-relative target `to` (for example `/pieces/story/`).
pub fn render_redirect(to: &str) -> Result<String, String> {
    if !to.starts_with('/') || to.starts_with("//") { return Err("redirect target must be site-relative".into()); }
    let (h, j) = (html_escape(to), js_escape(to));
    Ok(format!(
        "<!doctype html>\n<html lang=\"en\" style=\"--surface-ground: #101012; --ink-secondary: #c8c2b9; --accent-amber: #d99b4e;\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    \
<meta name=\"robots\" content=\"noindex, nofollow\" />\n    <meta http-equiv=\"refresh\" content=\"0;url={h}\" />\n    <link rel=\"canonical\" href=\"{ORIGIN}{h}\" />\n    <title>Redirecting…</title>\n    \
<style>\n      body {{ margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--surface-ground); color: var(--ink-secondary); font-family: system-ui, -apple-system, sans-serif; font-size: 0.9rem; }}\n      \
a {{ color: var(--accent-amber); text-underline-offset: 0.22em; }}\n    </style>\n    <script>\n      window.location.replace(\"{j}\" + window.location.search + window.location.hash);\n    </script>\n  </head>\n  \
<body>\n    <p>Redirecting to <a href=\"{h}\">{h}</a>…</p>\n  </body>\n</html>\n"
    ))
}
