//! Dependency-free JSON writer for `memoirs/index.json`.

use super::escape::json_escape;
use super::graph::{MemoirDoc, MemoirGraph, ResolvedLink};
use super::markdown::Anchor;

fn jstr(s: &str) -> String { format!("\"{}\"", json_escape(s)) }

fn jopt(s: &Option<String>) -> String {
    match s { Some(v) => jstr(v), None => "null".into() }
}

fn write_anchor(a: &Anchor) -> String {
    format!(
        "{{\"id\":{},\"kind\":{},\"label\":{},\"level\":{}}}",
        jstr(&a.id), jstr(&a.kind), jstr(&a.label), a.level
    )
}

fn write_link(l: &ResolvedLink) -> String {
    format!(
        "{{\"kind\":{},\"target\":{},\"href\":{},\"label\":{},\"anchor\":{}}}",
        jstr(&l.kind), jstr(&l.target), jstr(&l.href), jstr(&l.label), jopt(&l.anchor)
    )
}

fn write_arr<T>(items: &[T], fmt: impl Fn(&T) -> String) -> String {
    let inner: Vec<String> = items.iter().map(fmt).collect();
    format!("[{}]", inner.join(","))
}

pub fn render_index_json(docs: &[&MemoirDoc], graph: &MemoirGraph) -> String {
    let root = graph.foundational_slug.as_deref().and_then(|s| docs.iter().copied().find(|d| d.meta.slug == s));
    let root_id = root.map(|d| d.meta.id.clone());
    let root_path = root.map(|d| d.path.clone());
    let mut entries = Vec::with_capacity(docs.len());
    for doc in docs {
        let m = &doc.meta;
        let fwd = graph.forward.get(&m.slug).map(Vec::as_slice).unwrap_or(&[]);
        let back = graph.backlinks.get(&m.slug).map(Vec::as_slice).unwrap_or(&[]);
        let order = m.order.map_or_else(|| "null".into(), |n| n.to_string());
        entries.push(format!(
            concat!(
                "    {{\n",
                "      \"id\": {},\n      \"slug\": {},\n      \"kind\": {},\n",
                "      \"title\": {},\n      \"subtitle\": {},\n      \"status\": {},\n",
                "      \"foundational\": {},\n      \"date\": {},\n      \"updated\": {},\n      \"order\": {},\n",
                "      \"era\": {},\n      \"summary\": {},\n      \"path\": {},\n",
                "      \"tags\": {},\n      \"anchors\": {},\n",
                "      \"forward_links\": {},\n      \"backlinks\": {}\n    }}"
            ),
            jstr(&m.id), jstr(&m.slug), jstr(m.kind.as_str()),
            jstr(&m.title), jopt(&m.subtitle), jstr(m.status.as_str()),
            m.foundational, jopt(&m.date), jopt(&m.updated), order,
            jopt(&m.era), jopt(&m.summary), jstr(&doc.path),
            write_arr(&m.tags, |t| jstr(t)),
            write_arr(&doc.rendered.anchors, write_anchor),
            write_arr(fwd, write_link),
            write_arr(back, write_link)
        ));
    }
    format!(
        "{{\n  \"schema_v\": 1,\n  \"origin\": \"https://maxldale.com\",\n  \"section\": \"memoirs\",\n  \"living_book\": true,\n  \"foundational_id\": {},\n  \"foundational_path\": {},\n  \"entries\": [\n{}\n  ]\n}}\n",
        jopt(&root_id), jopt(&root_path), entries.join(",\n")
    )
}
