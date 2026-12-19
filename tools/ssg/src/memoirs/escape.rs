//! Context-safe HTML/JSON escaping, ID validation, URL safety, and anchor-override splitting.

pub fn html_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

pub fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '<' | '>' | '&' | '\u{2028}' | '\u{2029}' => out.push_str(&format!("\\u{:04x}", c as u32)),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            _ => out.push(c),
        }
    }
    out
}

pub fn is_valid_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && !s.starts_with('-')
        && !s.ends_with('-')
        && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub fn slugify(s: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = true;
    for c in s.chars() {
        if c.is_ascii_alphanumeric() {
            out.push(c.to_ascii_lowercase());
            prev_dash = false;
        } else if !prev_dash {
            out.push('-');
            prev_dash = true;
        }
    }
    if out.ends_with('-') { out.pop(); }
    out
}

pub fn is_safe_href(href: &str) -> bool {
    if href.is_empty() || href.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return false;
    }
    if href.starts_with('/') {
        return !href.starts_with("//") && !href.contains("//") && !href.contains("..") && !href.contains('\\');
    }
    if let Some(frag) = href.strip_prefix('#') {
        return !frag.is_empty() && frag.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_');
    }
    if let Some(rest) = href.strip_prefix("https://") {
        let host = rest.split('/').next().unwrap_or("");
        return !host.is_empty() && !rest.contains('\\') && !href.contains('"') && !href.contains('<') && !href.contains('>');
    }
    false
}

/// Splits trailing `{#stable-id}` if valid, returning `(trimmed_text, Some(id))`.
pub fn split_anchor_override(text: &str) -> (&str, Option<&str>) {
    let trimmed = text.trim_end();
    let Some(no_brace) = trimmed.strip_suffix('}') else { return (trimmed, None); };
    let Some(idx) = no_brace.rfind("{#") else { return (trimmed, None); };
    let id = &no_brace[idx + 2..];
    if is_valid_id(id) {
        (no_brace[..idx].trim_end(), Some(id))
    } else {
        (trimmed, None)
    }
}
