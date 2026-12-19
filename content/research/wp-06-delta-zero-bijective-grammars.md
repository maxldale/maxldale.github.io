---
slug: delta-zero-bijective-grammars
paper_id: WP-06
version: 0.3.0
date: 2026-12
status: Staged Public Release
title: Delta-Zero: Audience-Aligned Writing & Bijective Tool Grammars
summary: Mutual-fidelity prose calibration and 1:1 bijective tool grammars over one typed Canonical Action IR.
canonical: https://maxldale.com/research/delta-zero-bijective-grammars/
---
# Delta-Zero: Audience-Aligned Writing & Bijective Tool Grammars

**Author:** Maximilian Dale — aThousandCarets, LLC  
**Type:** Technical White Paper #6 (v0.3.0 — Pre-Promoted Feasible Draft)  
**Date:** December 2026  
**Status:** Staged Public Release (Cross-Linked Series)  
**Canonical Location:** `maxldale.com/research/delta-zero-bijective-grammars`  
**Series Anchor:** Companion to [*Deterministic Valid-State Manifolds*](https://maxldale.com) (`maxldale.com`, v0.6.3), [WP #1](https://athousandcarets.com/research/deterministic-specification-compilation), [WP #5](https://athousandcarets.com/research/zero-copy-semantic-knowledge), and [WP #7](https://athousandcarets.com/research/deterministic-graph-layout-svg)  

---

## 5-Second Overview (Plain English)

Miscommunication shows up in two places every day: clear writing gets misread when two people carry different background, and capable software tools waste time when they force humans and automated helpers to share one awkward format. **Delta-Zero** narrows both gaps using the same idea. For writing, optional reader profiles adapt synthetic drafts cleanly while leaving your own manual words untouched. For tools, dense machine shorthand and calm plain-English views both compile from **one typed, SHA-256-pinned action blueprint** with zero guesswork in the display path.

---

## Abstract

"Broken telephone" occurs wherever intent crosses a context boundary—whether from an author to a reader with different background assumptions, or from an operator to a software tool optimized for the wrong audience. This paper presents **Delta-Zero**, a unified alignment architecture built around **mutual-fidelity bridging** and **bijective surface divergence**. On the authoring side, restraint-first personal familiarity profiles adapt synthetic drafts across explicit audience lenses with transparent deltas while preserving direct human writing verbatim and forbidding covert persuasion. On the tooling side, dense machine shorthand and calm "English-ish" human surfaces diverge cleanly at presentation time yet converge 100% onto a single typed, SHA-256-pinned **Canonical Action IR**. Rendering human audit lines uses a **pure compiled lookup table (`0` LLM calls in the rendering path)** paired with an explicit fail-closed warning badge on any unknown opcode, plus an offline dictionary optimizer gated by a strict 1:1 bijection proof. On the December 2026 baseline, **`29` verified codebook entries** pass **`38/38` codebook checks** and **`109/109` grammar and engine checks** (**`147/147`** total).

---

## §1 Mutual-Fidelity Bridging for Human Writing

One draft rarely fits every reader equally well. Yet automated "rewriters" often destroy trust in two opposite ways: they flatten a writer's honest voice into generic boilerplate, or they tune phrasing toward engagement dark patterns. Delta-Zero anchors audience adaptation on three structural rules:

1. **Restraint-First Familiarity Profiles:** Optional familiarity profiles record preferred plain-language phrasing, technical depth, and terms to avoid. Synthetic drafts may be calibrated freely across lenses, whereas **direct manual human prose stays protected under strict restraint**—never silently rewritten unless explicitly requested.
2. **Transparent, Inspectable Deltas:** Every adaptation presents side-by-side diffs and explains *why* a phrase shifted for a target reader, keeping the human author in full command of the final words.
3. **Zero-Manipulation Red Line:** Calibration targets **mutual-fidelity bridging**—aligning vocabulary, pacing, and upfront framing so honest intent lands accurately without covert persuasion or manufactured urgency.

| Audience Lens | Common Misalignment (`Delta > 0`) | Mutual-Fidelity Calibration (`Delta -> 0`) |
| :--- | :--- | :--- |
| **Individual Peer** | Unspoken context or buried question | Warm, direct framing with one clear request |
| **Working Group** | Ambiguous ownership and tangled chronology | Shared terms, crisp scope boundaries, named next owners |
| **Public Reader** | Internal acronyms and unexplained shorthand | Plain-English outcomes, self-contained background |
| **Executive Reviewer** | Process buildup before risk and decision scope | Lead with outcome, blast radius, options, and decision needed |
| **Skeptical Reviewer** | Hand-waved claims or missing failure cases | Lead with invariants, falsifiable proof, and known limits |

---

## §2 Flipped Ergonomics: Divergence Over One Canonical Action IR

Flipping the exact same lens onto software CLIs, web dashboards, and desktop tools exposes a persistent design trap: **humans and automated agents fail in opposite ways**. Structured verbose flags and dense JSON keep automated workflows deterministic, yet overwhelm a human scanning quickly. Conversely, forgiving conversational prose helps humans orient calmly, yet introduces fatal parsing ambiguity for automated runners.

Delta-Zero resolves this tension by **diverging at the surface** and **converging 100% on one typed, SHA-256-pinned Canonical Action IR**—driven empirically by zero-PII structural friction signals (repeated retry clusters, flag-order slips, schema parse retries, and right-click UI friction reports) rather than guesswork:

```text
Machine Shorthand (token-frugal) <── 1:1 bijective ──> Canonical Action IR <── compiled lookup ──> Human Surface ("English-ish" I/O)
                                                        (typed, SHA-256)
                                                               │
                                                               └── deterministic projection ──> Locale & Role Views (0 prose drift)
```

| Surface Dimension | Machine Surface (Shorthand & JSON) | Human Surface ("English-ish" & Calm) |
| :--- | :--- | :--- |
| **Receipts & Logs** | Compact aliases, typed JSONL fields, stable exit codes | Plain-English summaries, clean alignment, progressive detail |
| **Inputs & Defaults** | Strict schemas, explicit enums, zero silent coercion | Safe defaults, visual scope chips, dry-run previews |
| **Help & Guardrails** | Machine-readable capability bounds & constraints | Concise *why* explanations and clear recovery paths |
| **Error Handling** | Typed error class and exact retry boundary | Calm plain-English explanation + safe rollback handle |

Every surface compiles down to—and renders back from—the exact same Canonical Action IR, ensuring identical safety gates, validation rules, and execution semantics regardless of whether a person clicked a button or an automated helper invoked a compact CLI verb.

---

## §3 Zero-Hallucination Codebook & Bijective Proof Gate

Auditing what a system actually ran allows **zero semantic drift (`0.0` hallucination tolerance)**. If an operator reads a reassuring plain-English audit line that silently diverges from the executed command, operational trust collapses. Three mechanical invariants hold the line:

### §3.1 Zero LLM Calls in the Human Rendering Path

- **Pure Compiled Lookup (`render_human(ir)`):** Every human-readable UI row, action receipt, and transcript line renders through a deterministic compiled lookup table straight from the executed Canonical Action IR, never via a generative model.
- **1-Click Raw Proof:** Every rendered human line carries its codebook digest and exposes the exact verbatim Canonical Action IR and SHA-256 proof one click away.
- **Fail-Closed Unknown Handling:** Any unmapped opcode, schema mismatch, or unknown slot triggers an explicit **raw-IR warning badge** showing the exact unrendered payload rather than inventing plausible wording.

### §3.2 Offline Zstd-Style Codebook Optimizer

To shrink token overhead for automated runners without losing audit clarity, an offline optimizer mines historical IR traces for frequent verb/flag patterns and proposes compact aliases. Before any alias enters a versioned, SHA-256-pinned codebook, it must pass a **mechanical 1:1 bijection gate**:

```text
1. Round-trip identity:   decode(encode_shorthand(ir)) == exact Canonical Action IR
2. Unambiguous human map: render_human(ir) remains collision-free across all codebook entries
3. Fail-closed rejection: Any lossy fold or opcode collision is rejected at build time
```

Because archived session logs pin their originating codebook SHA-256 digest, historical audits render identically across future codebook upgrades.

### §3.3 Worked Translation & Composable Adapter Layers

```text
1. Machine shorthand:  "promo Q-OK rev=12"
2. Canonical IR:       { op: "promote_item", id: "Q-OK", expected_rev: 12, sha256: "9c4e...a1" }
3. Compiled Human UI:  "Promoted Q-OK (revision 12) [Proof: 9c4e...a1]"
4. Unmapped opcode:    "[RAW IR · UNMAPPED: op=legacy_nudge rev=12]"  (fail-closed warning badge)
```

Two composable build layers keep adoption incremental across tools:
1. **Generic IR Adapter Primitives:** Shared scaffolding that binds one typed Canonical Action IR schema into both compact machine shorthand and compiled plain-English summaries, plus opt-in structural friction signals.
2. **Tool-Specific Surface Connectors:** Tailored adapters layered onto interactive dashboards, visual workspaces, and keyboard-driven consoles where card layouts, dry-run previews, and token-tight agent loops justify bespoke tuning over the shared IR core.

---

## §4 Verified Baseline (December 2026)

| Verification Suite | Measured Result | Scope & Conditions |
| :--- | :--- | :--- |
| **Verified Bijective Codebook** | **`29` pinned entries** | Maps compact machine verbs/slots 1:1 to typed Canonical Action IR |
| **Codebook Round-Trip Checks** | **`38 / 38` passing** | Enforces exact bijection and fail-closed unknown-opcode badges |
| **Grammar & Engine Suite** | **`109 / 109` passing** | Validates IR compilation, compiled human rendering, and scope invariants |
| **Combined Baseline Total** | **`147 / 147` passing** | Deterministic locally; `0` LLM calls in rendering path |

---

## §5 Open `1.0.0` Gates & Cross-Links

Graduating this paper from `v0.3.0` to `1.0.0` requires clearing four concrete release gates:

1. **Raw Logs & Pinned SHAs:** Attach raw verification logs and pinned release commit SHAs for the `38/38` codebook and `109/109` grammar suites.
2. **Transcript Replay Benchmark (`TBD`):** Publish end-to-end replay benchmarks across multi-version archived codebook digests.
3. **Binary String & Determinism Audit:** Complete the vetted literal binary string audit and verify `0`-diff cross-platform lookup tables.
4. **Compliance Sign-Off:** Final public-boundary review confirming clean-room separation and zero personal-profile leaks.

- **Flagship Thesis:** [*Deterministic Valid-State Manifolds*](https://maxldale.com) (`maxldale.com`, v0.6.3)
- **WP #1:** [*Deterministic Specification Compilation & Mechanical Anti-Fraud Gates*](https://athousandcarets.com/research/deterministic-specification-compilation)
- **WP #2:** [*Compute-Once Deterministic Software Collapse & Closed-Loop Curation*](https://athousandcarets.com/research/compute-once-software-collapse)
- **WP #3:** [*Generator-Only Languages, Strangler Bridges & Proof-Backed Context*](https://athousandcarets.com/research/generator-only-languages-strangler)
- **WP #4:** [*Fractal State-Space Composition & Quotient Compression*](https://athousandcarets.com/research/fractal-state-space-quotient)
- **WP #5:** [*Zero-Copy Semantic Knowledge Engines & Privacy-Scoped Shards*](https://athousandcarets.com/research/zero-copy-semantic-knowledge)
- **WP #7:** [*Deterministic Graph Layout & Pure-SVG Verification*](https://athousandcarets.com/research/deterministic-graph-layout-svg)
- **WP #8:** [*Instant Tiered Web & Local Loops*](https://athousandcarets.com/research/instant-tiered-web-and-local-loops)
- **WP #9:** [*Offline Continuity, LKG Shells & Multi-Copy Rolling Cutovers*](https://athousandcarets.com/research/offline-continuity-rolling-lkg)

---

*© 2026 aThousandCarets, LLC. All rights reserved.*
