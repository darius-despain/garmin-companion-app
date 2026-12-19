# Garmin Companion — context router

This file **composes with** `agentic-harness` rather than replacing it. When running inside an `agentic-harness` session, follow the harness startup routing and safeguards first:

1. Tool selection (`codex`, `antigravity`, `claude-code`, or `generic`)
2. `harness/CORE.md` (credential handling for `.env*`, local-first Git, zero-scan default, verification reporting, sanitized journal close-out)
3. Only the selected `harness/profiles/<tool>.md`
4. Optional project-local `AGENTS.local.md`

This file adds Garmin Companion context routing and never overrides credential, Git, or owner-approval safeguards.

## Context load order (lazy-loaded)

1. `docs/roadmap/ROADMAP.md` — milestone sequence, completion gates, and spec IDs.
2. Target `docs/specs/active/SPEC-XXX-*.md` + paired `.feature` (if present) and only its declared `dependencies`.
3. Referenced `docs/adr/ADR-XXX-*.md` — only IDs listed in the spec's `adrs_referenced`.
4. `docs/domain/GLOSSARY.md` and `docs/domain/ARCHITECTURE.md` — only sections covering `target_packages`.
5. `.agents/skills/ux-mock-review/SKILL.md` — when `ux_mock_required: true`.

## Upstream snapshot rules (Gemini Web GitHub imports)

- **Ignore `docs/specs/archive/` and `docs/specs/ideas/` by default** unless the user explicitly names a specific spec ID.
- Read this file, `docs/roadmap/ROADMAP.md`, `docs/domain/GLOSSARY.md`, `docs/domain/ARCHITECTURE.md`, `docs/adr/`, and `docs/specs/active/` to understand current state.
- Output new self-contained specs into `docs/specs/active/SPEC-XXX-short-title.md` (and optional `SPEC-XXX-short-title.feature`) using `docs/specs/TEMPLATE.md` and `docs/specs/TEMPLATE.feature`.
- Never reuse a spec ID. Existing IDs run through `SPEC-008` (legacy `GAR-001`–`GAR-008`); the next new spec ID starts at `SPEC-009`.
- Use `status: ready` only when scope and acceptance criteria are execution-ready; use `status: draft` when open decisions remain.

## Downstream execution and write-back rules (Antigravity)

- Before decomposing work, read `docs/roadmap/ROADMAP.md` and list `docs/specs/active/*.md`.
- Keep changes scoped to the target spec's `target_packages` and acceptance criteria. Start `SPEC-003` and `SPEC-004` with a UI mock using `.agents/skills/ux-mock-review/SKILL.md`.
- After verification passes:
  1. Check off `- [x] **SPEC-XXX**` in `docs/roadmap/ROADMAP.md` (ID-only reference; do not rewrite relative file paths).
  2. Update `docs/domain/GLOSSARY.md` and `docs/domain/ARCHITECTURE.md` **in place** (`< 200` lines each, current-state truth only; never append changelogs or temporary bug notes) when schemas, invariants, or module boundaries changed.
  3. Fill `## Close-Out Evidence`, set YAML `status: done`, and move the verified spec (and paired `.feature`, if present) from `docs/specs/active/` to `docs/specs/archive/`.

## Verification commands

- Standalone analytics e2e tests: `python3 tests/test_e2e_standalone.py` (currently 4 passing).
- Full pytest suite: `pytest -v` (note: `tests/test_app.py` fixture setup errors are tracked in `SPEC-002`).
- Diff hygiene: `git diff --check`.
