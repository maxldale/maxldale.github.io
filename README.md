# Maxl Dale (`maxldale.com`)

Personal website, memoirs, research archive, and interactive demos built with the zero-dependency Rust static site assembler (`tools/ssg`) and Koban-compiled WASM modules (`specs/` → `site/koban-shell/`, `minted/`).

## Build & Verify

```sh
cargo test --manifest-path tools/ssg/Cargo.toml
cargo run --release --manifest-path tools/ssg/Cargo.toml -- --root . --out dist
node --test tests/*.test.mjs
koban emit site specs/site_shell.kbn --out site/koban-shell --check --json
```

## Layout

- `tools/ssg/` — Dependency-free Rust SSG assembling `public/`, `site/assets/`, `site/pages/`, `site/koban-shell/` and `minted/` (skipping nested `_headers` and `*.emit.json`), `content/memoirs/`, `content/research/`, and `content/governance/`.
- `specs/` — Declarative Koban specs (`site_shell.kbn`, `site_theme.kbn`, `project_modal.kbn`, `ci_pipeline.kbn`).
- `site/koban-shell/` & `minted/` — Emitted WASM shell and UI/style modules wired via `site/assets/koban-bridge.js`.
- `site/pages/` & `site/assets/_astro/` — Prebuilt HTML pages and legacy stylesheet/script bundles retained until full template migration.
- `content/` — Markdown sources for memoirs, governance, and research papers.
- `compat-routes.json` — Required-route manifest verified fail-closed on every build.
- `obsolete/astro-npm/v1/` — Archived legacy Astro/npm manifests and rollback notes.

---

© 2026 aThousandCarets, LLC. All rights reserved.
