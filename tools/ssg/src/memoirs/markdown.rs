//! Block-level Markdown renderer with stable heading/paragraph anchors and copy controls.

use std::collections::HashSet;

use super::escape::{html_escape, slugify, split_anchor_override};
use super::inline::{plain_text, render_inline};
use crate::koban_gen::memoir_block_policy as blk_pol;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Anchor { pub id: String, pub kind: String, pub label: String, pub level: u8 }

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct RenderedBody { pub html: String, pub anchors: Vec<Anchor>, pub inline_links: Vec<String> }

fn alloc_id(base: &str, used: &mut HashSet<String>) -> String {
    if used.insert(base.to_string()) { return base.to_string(); }
    for n in 2.. {
        let cand = format!("{base}-{n}");
        if used.insert(cand.clone()) { return cand; }
    }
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
    let t = line.trim();
    t.len() >= 3 && (t.bytes().all(|b| b == b'-') || t.bytes().all(|b| b == b'*'))
}

fn ordered_item(line: &str) -> Option<&str> {
    let n = line.bytes().take_while(u8::is_ascii_digit).count();
    (n > 0).then(|| line[n..].strip_prefix(". ")).flatten()
}

fn is_block_start(line: &str) -> bool {
    line.trim().is_empty() || line.starts_with("```") || parse_heading(line).is_some()
        || is_hr(line) || line.starts_with('>') || line.starts_with("- ")
        || line.starts_with("* ") || ordered_item(line).is_some()
}

fn render_list(lines: &[&str], i: &mut usize, ordered: bool, links: &mut Vec<String>) -> String {
    let tag = if ordered { "ol" } else { "ul" };
    let mut html = format!("<{tag}>\n");
    while *i < lines.len() {
        let item = if ordered { ordered_item(lines[*i]) } else { lines[*i].strip_prefix("- ").or_else(|| lines[*i].strip_prefix("* ")) };
        let Some(text) = item else { break };
        html.push_str(&format!("  <li>{}</li>\n", render_inline(text, links)));
        *i += 1;
    }
    html.push_str(&format!("</{tag}>\n"));
    html
}

pub fn render_markdown(body: &str) -> RenderedBody {
    let lines: Vec<&str> = body.lines().collect();
    let (mut out, mut anchors, mut inline_links) = (String::new(), Vec::new(), Vec::new());
    let (mut used, mut para_seq, mut i) = (HashSet::new(), 0usize, 0usize);
    while i < lines.len() {
        let line = lines[i];
        let mut bctx = blk_pol::Context {
            is_empty: line.trim().is_empty(), is_fence: line.starts_with("```"), is_heading: parse_heading(line).is_some(),
            is_hr: is_hr(line), is_quote: line.starts_with('>'), is_list: line.starts_with("- ") || line.starts_with("* ") || ordered_item(line).is_some(),
        };
        let bkind = blk_pol::try_step(blk_pol::State::INITIAL, blk_pol::Event::ClassifyBlock, &mut bctx).map(|t| t.next).unwrap_or(blk_pol::State::Para);
        match bkind {
            blk_pol::State::Empty => i += 1,
            blk_pol::State::Fence => {
                let mut code = String::new(); i += 1;
                while i < lines.len() && !lines[i].starts_with("```") { code.push_str(lines[i]); code.push('\n'); i += 1; }
                if i < lines.len() { i += 1; }
                out.push_str(&format!("<pre><code>{}</code></pre>\n", html_escape(&code)));
            }
            blk_pol::State::Heading => if let Some((lvl, rest)) = parse_heading(line) {
                let (clean, ovr) = split_anchor_override(rest);
                let label = plain_text(clean);
                let base = ovr.map(str::to_string).unwrap_or_else(|| { let s = slugify(&label); if s.is_empty() { "section".into() } else { format!("sec-{s}") } });
                let id = alloc_id(&base, &mut used);
                out.push_str(&format!("<h{lvl} id=\"{}\">{}{}</h{lvl}>\n", html_escape(&id), render_inline(clean, &mut inline_links), anchor_tools(&id, &label)));
                anchors.push(Anchor { id, kind: "heading".into(), label, level: lvl });
                i += 1;
            },
            blk_pol::State::Hr => { out.push_str("<hr />\n"); i += 1; }
            blk_pol::State::Quote => {
                let mut q = Vec::new();
                while i < lines.len() && lines[i].starts_with('>') { q.push(lines[i].trim_start_matches('>').trim_start()); i += 1; }
                out.push_str(&format!("<blockquote><p>{}</p></blockquote>\n", render_inline(&q.join(" "), &mut inline_links)));
            }
            blk_pol::State::List => out.push_str(&render_list(&lines, &mut i, ordered_item(line).is_some(), &mut inline_links)),
            _ => {
                let mut p = Vec::new();
                while i < lines.len() && !is_block_start(lines[i]) { p.push(lines[i].trim()); i += 1; }
                let joined = p.join(" "); let (clean, ovr) = split_anchor_override(&joined);
                let base = ovr.map(str::to_string).unwrap_or_else(|| { para_seq += 1; format!("p-{para_seq}") });
                let id = alloc_id(&base, &mut used);
                out.push_str(&format!("<p id=\"{}\">{}{}</p>\n", html_escape(&id), render_inline(clean, &mut inline_links), anchor_tools(&id, &format!("paragraph {id}"))));
                anchors.push(Anchor { id, kind: "paragraph".into(), label: plain_text(clean), level: 0 });
            }
        }
    }
    RenderedBody { html: out, anchors, inline_links }
}
