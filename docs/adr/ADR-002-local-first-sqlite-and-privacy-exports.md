# ADR-002 — Local-first SQLite storage and privacy-filtered manual exports

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Health and activity metrics are personal data. Fetching multi-week histories live on every UI load creates unnecessary API traffic and fails offline. Sending raw Garmin payloads or credentials directly to hosted LLMs introduces privacy and operational risk before the data contract is proven useful.

## Decision

- Persist synced activities and daily wellness records locally in SQLite so viewing, charting, and exporting work offline from the last successful sync.
- Keep credentials strictly outside source control, UI output, logs, and exports.
- Start with manual, privacy-filtered CSV ZIP and versioned Training Summary JSON downloads (excluding credentials, account IDs, titles/notes, exact start times, GPS, and raw FIT by default) paired with a copyable prompt before evaluating direct in-app LLM calls.

## Consequences

- Fast offline rendering, repeatable analytics, and strict single-user privacy.
- Direct in-app LLM integration is deferred until the manual export workflow proves valuable.
- Active SQLite reads/writes and export pipelines are tracked in `SPEC-002` and `SPEC-003`.
