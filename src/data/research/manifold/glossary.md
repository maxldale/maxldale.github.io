## Glossary for Curious Readers

| Term | Plain-English Meaning |
| :--- | :--- |
| **Admissibility Boundary** | A strict gatekeeper that only allows previously verified or freshly tested transitions to take effect—stopping everything else before state changes. |
| **Ambient Nondeterminism** | Hidden background variables—like live clocks, random sorting, or CPU timing quirks—that cause the same program to behave slightly differently across runs. |
| **Bijective Dual-Surface Grammar** | A shared core representation that maps 1-to-1 (with zero lost detail) into both ultra-compact machine codes and clear, honest plain-English summaries. |
| **Capability Boundary** | An explicit, written permission slip telling a piece of code exactly which files, clocks, random seeds, or devices it is allowed to touch—and banning everything else. |
| **Content-Addressed Digest (SHA-256)** | A deterministic mathematical fingerprint computed from exact bytes. Change a single letter or bit, and the fingerprint scrambles completely—making accidental drift or silent tampering obvious. |
| **Feature Gate vs. Pipeline Blocker** | Separating "not ready to turn on yet" (like unpublished billing or draft legal text behind a safe off-switch) from "actually broken" (failing tests or security bugs that must halt everything). |
| **Four-Rung Release Ladder** | Moving updates through ordered safety checks—from local workbench, to short-lived clean test runner, to staging preview, to live production—while pushing every caught mistake downward so earlier rungs block it automatically next time. |
| **Local Merkle DAG** | A tamper-evident log where each verified step includes the cryptographic fingerprint of the step before it, giving math-backed auditability without global blockchain mining or consensus overhead. |
| **Partial Evaluation** | Pre-computing everything already known at build time (like a pipeline's wiring and static checks) so the running program skips redundant setup work later. |
| **Proof-Backed Context Bundle** | A compact structural map of code or documents tagged with cryptographic digests per file and line range, sparing AI tools and reviewers from re-reading raw files from top to bottom. |
| **Valid-State Manifold** | The tiny, structured "safe road network" of legal, reachable states inside the astronomically huge space of all raw bit patterns a computer could theoretically hold. |
| **Zero-Copy Memory Mapping (mmap)** | Letting a running program read verified read-only tables straight from prebuilt memory without spending time copying or re-parsing text. |
