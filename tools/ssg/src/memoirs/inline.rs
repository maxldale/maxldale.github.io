//! Safe inline markdown renderer (`code`, **bold**, *italic*, [label](url)) and plain-text extractor.

use super::escape::{html_escape, is_safe_href};

fn find_link(s: &str) -> Option<(&str, &str, usize)> {
    let after_open = s.strip_prefix('[')?;
    let mid = after_open.find("](")?;
    let label = &after_open[..mid];
    if label.contains('\n') || label.contains('[') { return None; }
    let rest = &after_open[mid + 2..];
    let end = rest.find(')')?;
    let url = &rest[..end];
    if url.contains('\n') { return None; }
    Some((label, url, 1 + mid + 2 + end + 1))
}

pub fn render_inline(input: &str, inline_links: &mut Vec<String>) -> String {
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < input.len() {
        let rest = &input[i..];
        if let Some(after) = rest.strip_prefix('`') {
            if let Some(end) = after.find('`') {
                out.push_str("<code>");
                out.push_str(&html_escape(&after[..end]));
                out.push_str("</code>");
                i += 1 + end + 1;
                continue;
            }
        }
        if let Some((label, url, consumed)) = find_link(rest) {
            let label_html = render_inline(label, inline_links);
            if is_safe_href(url) {
                inline_links.push(url.to_string());
                let href = html_escape(url);
                if url.starts_with("https://") {
                    out.push_str(&format!("<a href=\"{href}\" target=\"_blank\" rel=\"noopener noreferrer\">{label_html}</a>"));
                } else {
                    out.push_str(&format!("<a href=\"{href}\">{label_html}</a>"));
                }
            } else {
                out.push_str(&label_html);
            }
            i += consumed;
            continue;
        }
        if let Some(after) = rest.strip_prefix("**") {
            if let Some(end) = after.find("**") {
                if end > 0 {
                    out.push_str("<strong>");
                    out.push_str(&render_inline(&after[..end], inline_links));
                    out.push_str("</strong>");
                    i += 2 + end + 2;
                    continue;
                }
            }
        }
        if let Some(after) = rest.strip_prefix('*') {
            if let Some(end) = after.find('*') {
                if end > 0 && !after.starts_with(' ') {
                    out.push_str("<em>");
                    out.push_str(&render_inline(&after[..end], inline_links));
                    out.push_str("</em>");
                    i += 1 + end + 1;
                    continue;
                }
            }
        }
        let ch = rest.chars().next().expect("non-empty");
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
        i += ch.len_utf8();
    }
    out
}

pub fn plain_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < input.len() {
        let rest = &input[i..];
        if let Some((label, _, consumed)) = find_link(rest) {
            out.push_str(&plain_text(label));
            i += consumed;
        } else if let Some(after) = rest.strip_prefix("**") {
            i += if after.contains("**") { 2 } else { 1 };
        } else if rest.starts_with('`') || rest.starts_with('*') {
            i += 1;
        } else {
            let ch = rest.chars().next().expect("non-empty");
            out.push(ch);
            i += ch.len_utf8();
        }
    }
    out
}
