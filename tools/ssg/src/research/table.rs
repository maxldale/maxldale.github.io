//! Zero-dependency GFM pipe-table parser and responsive HTML table renderer.

use crate::memoirs::inline::render_inline;

fn split_pipe_row(line: &str) -> Vec<String> {
    let trimmed = line.trim();
    let inner = trimmed.strip_prefix('|').unwrap_or(trimmed);
    let inner = inner.strip_suffix('|').unwrap_or(inner);
    let (mut cells, mut cur, mut in_code, mut esc) = (Vec::new(), String::new(), false, false);
    for ch in inner.chars() {
        if esc {
            cur.push(ch);
            esc = false;
        } else if ch == '\\' {
            esc = true;
        } else if ch == '`' {
            in_code = !in_code;
            cur.push(ch);
        } else if ch == '|' && !in_code {
            cells.push(cur.trim().to_string());
            cur.clear();
        } else {
            cur.push(ch);
        }
    }
    cells.push(cur.trim().to_string());
    cells
}

use crate::koban_gen::table_align_policy as align_pol;

fn parse_align(cell: &str) -> Option<&'static str> {
    let t = cell.trim();
    let core = t.trim_start_matches(':').trim_end_matches(':');
    let mut ctx = align_pol::Context {
        core_valid: !core.is_empty() && core.bytes().all(|b| b == b'-'),
        colon_left: t.starts_with(':'),
        colon_right: t.ends_with(':'),
    };
    match align_pol::try_step(align_pol::State::INITIAL, align_pol::Event::ClassifyAlign, &mut ctx).ok()?.next {
        align_pol::State::Center => Some("center"),
        align_pol::State::Right => Some("right"),
        align_pol::State::Left => Some("left"),
        align_pol::State::Plain => Some(""),
        _ => None,
    }
}

pub fn is_table_start(lines: &[&str], i: usize) -> bool {
    if i + 1 >= lines.len() || !lines[i].contains('|') || !lines[i + 1].contains('|') {
        return false;
    }
    let head = split_pipe_row(lines[i]);
    let delim = split_pipe_row(lines[i + 1]);
    !head.is_empty() && delim.len() >= head.len() && delim.iter().all(|c| parse_align(c).is_some())
}

fn align_attr(align: &str) -> &'static str {
    match align {
        "left" => " data-align=\"left\"",
        "center" => " data-align=\"center\"",
        "right" => " data-align=\"right\"",
        _ => "",
    }
}

pub fn render_table(lines: &[&str], i: &mut usize, links: &mut Vec<String>) -> String {
    let headers = split_pipe_row(lines[*i]);
    let aligns: Vec<&str> = split_pipe_row(lines[*i + 1]).into_iter().map(|c| parse_align(&c).unwrap_or("")).collect();
    *i += 2;
    let mut out = String::from("<div class=\"wp-table-wrap\">\n<table>\n<thead><tr>");
    for (idx, cell) in headers.iter().enumerate() {
        let attr = align_attr(aligns.get(idx).copied().unwrap_or(""));
        out.push_str(&format!("<th scope=\"col\"{attr}>{}</th>", render_inline(cell, links)));
    }
    out.push_str("</tr></thead>\n<tbody>\n");
    while *i < lines.len() && lines[*i].contains('|') && !lines[*i].trim().is_empty() {
        let row = split_pipe_row(lines[*i]);
        out.push_str("<tr>");
        for idx in 0..headers.len() {
            let cell = row.get(idx).map(String::as_str).unwrap_or("");
            let attr = align_attr(aligns.get(idx).copied().unwrap_or(""));
            out.push_str(&format!("<td{attr}>{}</td>", render_inline(cell, links)));
        }
        out.push_str("</tr>\n");
        *i += 1;
    }
    out.push_str("</tbody>\n</table>\n</div>\n");
    out
}
