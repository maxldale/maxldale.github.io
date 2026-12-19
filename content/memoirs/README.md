# Memoirs Authoring Guide

Memoir chapters and dated entries live as plain Markdown files in `content/memoirs/*.md`. Files starting with `_` (such as `_template-chapter.md`, `_template-entry.md`, and `_template-foundational.md`) and `README.md` are skipped by the site builder.

## Frontmatter Fields

- `id` / `slug`: Lowercase `[a-z0-9-]` (1–64 chars, no leading or trailing `-`). Keep `id` stable once published; it is exported as a portable identifier (`data-memoir-id` and `memoirs/index.json`).
- `kind`: `chapter` (ordered by `order` ascending) or `entry` (ordered by `date` descending). Defaults to `entry`.
- `foundational`: `true` or `false` (default `false`). At most one memoir file may set `foundational: true`. When published (`living` or `published`), it is pinned in the **Foundational Anchor** slot at the top of `/memoirs/`, every subsequent chapter/entry links back to it (`↑ Foundational Anchor`), and `memoirs/index.json` exports top-level `foundational_id` and `foundational_path`.
- `status`:
  - `draft` — **Draft Preview**. Skipped by default builds; included only when `--include-drafts` is passed (with `noindex`).
  - `living` — **Living Book · Work in Progress**. Published and updated over time.
  - `published` — **Published**. Completed chapter or entry.
- `title`, `subtitle`, `date`, `updated`, `order`, `era`, `summary`, `tags`.

## Stable Anchors (`{#anchor}`)

Append `{#stable-id}` to any heading or paragraph to pin a permanent fragment ID (e.g. `# [Heading] {#early-days}`). Headings without an explicit override receive `sec-<slug>` and paragraphs receive `p-<n>`. Every heading and paragraph gets `#` and `Copy` controls.

## Cross-Links & Machine Index (`memoirs/index.json`)

Declare `cross_links` in frontmatter using `kind` (`chapter`, `entry`, `paper`, `project`, or `external`), `target`, optional `anchor`, and optional `label`. Memoir-to-memoir links automatically compute reverse `Referenced by` backlinks and are exported alongside anchors in `/memoirs/index.json` (`schema_v: 1`).

## Building Locally

```sh
cargo run --release --manifest-path tools/ssg/Cargo.toml -- --root . --out dist
# Include draft previews locally:
cargo run --release --manifest-path tools/ssg/Cargo.toml -- --root . --out dist --include-drafts
```
