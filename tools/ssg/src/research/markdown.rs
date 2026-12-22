//! Block-level Markdown renderer for research white papers with Onion-Model `<details>` layers.

use std::collections::HashSet;

use crate::koban_gen::research_layer_policy as layer_pol;
use crate::memoirs::escape::{html_escape, slugify, split_anchor_override};
use crate::memoirs::inline::{plain_text, render_inline};
use crate::memoirs::markdown::{Anchor, RenderedBody};

use super::table::{is_table_start, render_table};

fn alloc_id(base: &str, used: &mut HashSet<String>) -> String {
    if used.insert(base.to_string()) { return base.to_string(); }
    for n in 2.. { let cand = format!("{base}-{n}"); if used.insert(cand.clone()) { return cand; } }
    unreachable!()
}

fn anchor_tools(id: &str, label: &str) -> String {
    let (eid, elabel) = (html_escape(id), html_escape(label));
    format!(" <span class=\"memoir-anchor-tools\"><a class=\"memoir-anchor\" href=\"#{eid}\" aria-label=\"Link to {elabel}\">#</a><button type=\"button\" class=\"memoir-copy\" data-copy-anchor=\"#{eid}\" aria-label=\"Copy link to {elabel}\">Copy</button></span>")
}

fn parse_heading(line: &str) -> Option<(u8, &str)> {
    let h = line.bytes().take_while(|&b| b == b'#').count();
    (1..=4).contains(&h).then(|| line[h..].strip_prefix(' ').map(|r| ((h + 1) as u8, r))).flatten()
}

fn is_hr(line: &str) -> bool {
    let t = line.trim(); t.len() >= 3 && (t.bytes().all(|b| b == b'-') || t.bytes().all(|b| b == b'*'))
}

fn ordered_item(line: &str) -> Option<&str> {
    let t = line.trim_start(); let n = t.bytes().take_while(u8::is_ascii_digit).count();
    (n > 0).then(|| t[n..].strip_prefix(". ")).flatten()
}

fn unordered_item(line: &str) -> Option<&str> {
    let t = line.trim_start(); t.strip_prefix("- ").or_else(|| t.strip_prefix("* "))
}

fn is_block_start(line: &str) -> bool {
    let t = line.trim_start();
    t.is_empty() || t.starts_with("```") || parse_heading(line).is_some()
        || is_hr(line) || t.starts_with('>') || unordered_item(line).is_some() || ordered_item(line).is_some()
}

fn render_list(lines: &[&str], i: &mut usize, ordered: bool, links: &mut Vec<String>) -> String {
    let tag = if ordered { "ol" } else { "ul" };
    let mut html = format!("<{tag}>\n");
    while *i < lines.len() {
        let Some(first) = (if ordered { ordered_item(lines[*i]) } else { unordered_item(lines[*i]) }) else { break };
        let mut buf = first.trim().to_string();
        *i += 1;
        while *i < lines.len() && lines[*i].starts_with("  ") && !is_block_start(lines[*i]) {
            buf.push(' '); buf.push_str(lines[*i].trim()); *i += 1;
        }
        html.push_str(&format!("  <li>{}</li>\n", render_inline(&buf, links)));
    }
    html.push_str(&format!("</{tag}>\n"));
    html
}

pub fn render_markdown(body: &str) -> RenderedBody {
    let lines: Vec<&str> = body.lines().collect();
    let (mut out, mut anchors, mut inline_links) = (String::new(), Vec::new(), Vec::new());
    let (mut used, mut h2_seen, mut layer_st, mut i) = (HashSet::new(), 0usize, layer_pol::State::INITIAL, 0usize);
    while i < lines.len() {
        let line = lines[i];
        if line.trim().is_empty() { i += 1; continue; }
        if line.starts_with("```") {
            let mut code = String::new(); i += 1;
            while i < lines.len() && !lines[i].starts_with("```") { code.push_str(lines[i]); code.push('\n'); i += 1; }
            if i < lines.len() { i += 1; }
            out.push_str(&format!("<pre><code>{}</code></pre>\n", html_escape(&code)));
        } else if is_table_start(&lines, i) { out.push_str(&render_table(&lines, &mut i, &mut inline_links)); }
        else if let Some((lvl, rest)) = parse_heading(line) {
            let (clean, ovr) = split_anchor_override(rest);
            let label = plain_text(clean);
            let base = ovr.map(str::to_string).unwrap_or_else(|| { let s = slugify(&label); if s.is_empty() { "section".into() } else { format!("sec-{s}") } });
            let id = alloc_id(&base, &mut used);
            let (eid, inner, tools) = (html_escape(&id), render_inline(clean, &mut inline_links), anchor_tools(&id, &label));
            if lvl == 3 { h2_seen += 1; }
            let mut lctx = layer_pol::Context { is_h3: lvl == 3, second_plus: h2_seen >= 2 };
            let next_st = layer_pol::try_step(layer_st, layer_pol::Event::Heading, &mut lctx).map(|t| t.next).unwrap_or(layer_st);
            if lvl == 3 && h2_seen >= 2 {
                if layer_st == layer_pol::State::Inside { out.push_str("</div>\n</details>\n"); }
                out.push_str(&format!("<details class=\"wp-layer\" open>\n<summary class=\"wp-layer-summary\" id=\"{eid}\"><span class=\"wp-layer-title\">{inner}</span></summary>\n<div class=\"wp-layer-body\">\n<div class=\"wp-layer-actions\">{tools}</div>\n"));
            } else { out.push_str(&format!("<h{lvl} id=\"{eid}\">{inner}{tools}</h{lvl}>\n")); }
            layer_st = next_st;
            anchors.push(Anchor { id, kind: "heading".into(), label, level: lvl });
            i += 1;
        } else if is_hr(line) { out.push_str("<hr />\n"); i += 1; } else if line.starts_with('>') {
            let mut q = Vec::new();
            while i < lines.len() && lines[i].starts_with('>') { q.push(lines[i].trim_start_matches('>').trim_start()); i += 1; }
            out.push_str(&format!("<blockquote><p>{}</p></blockquote>\n", render_inline(&q.join(" "), &mut inline_links)));
        } else if unordered_item(line).is_some() || ordered_item(line).is_some() {
            out.push_str(&render_list(&lines, &mut i, ordered_item(line).is_some(), &mut inline_links));
        } else {
            let mut p = Vec::new();
            while i < lines.len() && !is_block_start(lines[i]) && !is_table_start(&lines, i) { p.push(lines[i].trim()); i += 1; }
            out.push_str(&format!("<p>{}</p>\n", render_inline(&p.join(" "), &mut inline_links)));
        }
    }
    if layer_st == layer_pol::State::Inside && layer_pol::try_step(layer_st, layer_pol::Event::Eof, &mut layer_pol::Context::default()).is_ok_and(|t| t.next == layer_pol::State::Outside) { out.push_str("</div>\n</details>\n"); }
    RenderedBody { html: out, anchors, inline_links }
}
