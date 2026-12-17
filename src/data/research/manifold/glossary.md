## Glossary for Curious Readers

| Term | Plain-English Meaning |
| :--- | :--- |
| **Admissibility Boundary** | A strict gatekeeper that only allows previously verified or freshly tested transitions to take effect—stopping everything else before state changes. |
| **Ambient Nondeterminism** | Hidden background variables—like live clocks, random sorting, or CPU timing quirks—that cause the same program to behave slightly differently across runs. |
| **Bijective Dual-Surface Grammar** | A shared core representation that maps 1-to-1 (with zero lost detail) into both ultra-compact machine codes and clear, honest plain-English summaries. |
| **Capability Boundary** | An explicit, written permission slip telling a piece of code exactly which files, clocks, random seeds, memory/CPU ceilings, OS floor, chip architecture, or disk bounds it is allowed to use—and banning everything else. |
| **Content-Addressed Digest (SHA-256)** | A deterministic mathematical fingerprint computed from exact bytes. Change a single letter or bit, and the fingerprint scrambles completely—making accidental drift or silent tampering obvious. |
| **Feature Gate vs. Pipeline Blocker** | Separating "not ready to turn on yet" (like unpublished billing or draft legal text behind a safe off-switch) from "actually broken" (failing tests or security bugs that must halt everything). |
| **Four-Rung Release Ladder** | Moving updates through ordered safety checks—from local workbench, to short-lived clean test runner, to staging preview, to live production—while pushing every caught mistake downward so earlier rungs block it automatically next time. |
| **Generated-Only State Machines** | Synthesizing valid-state transition tables mechanically from verified input/output contracts rather than writing state logic by hand, pairing every generated module with a tamper-evident mint certificate. |
| **Hard Non-Crash Safety Floor** | Combining upfront pre-flight checks, hard memory/CPU/storage caps, and non-destructive atomic file swaps so production tools halt a faulty user-space task cleanly without crashing hardware or the OS. |
| **Local Merkle DAG** | A tamper-evident log where each verified step includes the cryptographic fingerprint of the step before it, giving math-backed auditability without global blockchain mining or consensus overhead. |
| **Partial Evaluation** | Pre-computing everything already known at build time (like a pipeline's wiring and static checks) so the running program skips redundant setup work later. |
| **Proof-Backed Context Bundle** | A compact structural map of code or documents tagged with cryptographic digests per file and line range, sparing AI tools and reviewers from re-reading raw files from top to bottom. |
| **Strangler Bridge** | A thin zero-dependency adapter introducing clean, atomic deterministic primitives step by step into existing codebases—replacing fragile legacy helpers one pipeline at a time instead of via risky big-bang rewrites. |
| **Valid-State Manifold** | The compact, finite interior of legal, reachable states inside the astronomically huge space of all raw bit patterns a computer could theoretically hold. |
| **Zero-Copy Memory Mapping (mmap)** | Letting a running program read verified read-only tables straight from prebuilt memory without spending time copying or re-parsing text. |

### New in v0.5

| Term | Plain-English Meaning |
| :--- | :--- |
| **Proof of Execution (PoE)** | A compact, tamper-evident boundary stamp binding an accepted transition's input digest, envelope, and Merkle root so downstream stages verify work in constant time. |
| **Clean-Room Sandboxed Connector** | A cross-OS client bridge built strictly from public-safe contracts so member software never touches internal studio tooling or private workspaces. |
| **Three-Part Clarity Contract** | A plain-English standard grounded in the Lucky 10,000 ethos: state what a rule does, show a concrete example, and explain why it protects the reader. |
