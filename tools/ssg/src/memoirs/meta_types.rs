//! Metadata types for memoir chapters, entries, statuses, and declared cross-links.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MemoirKind {
    Chapter,
    Entry,
}

impl MemoirKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Chapter => "chapter",
            Self::Entry => "entry",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MemoirStatus {
    Draft,
    Living,
    Published,
}

impl MemoirStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Draft => "draft",
            Self::Living => "living",
            Self::Published => "published",
        }
    }

    pub fn badge_label(self) -> &'static str {
        match self {
            Self::Draft => "Draft Preview",
            Self::Living => "Living Book · Work in Progress",
            Self::Published => "Published",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeclaredLink {
    pub kind: String,
    pub target: String,
    pub anchor: Option<String>,
    pub label: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemoirMeta {
    pub id: String,
    pub slug: String,
    pub kind: MemoirKind,
    pub title: String,
    pub subtitle: Option<String>,
    pub status: MemoirStatus,
    pub date: Option<String>,
    pub updated: Option<String>,
    pub order: Option<i32>,
    pub foundational: bool,
    pub era: Option<String>,
    pub summary: Option<String>,
    pub tags: Vec<String>,
    pub cross_links: Vec<DeclaredLink>,
}
