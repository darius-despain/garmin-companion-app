---
id: SPEC-001
legacy_id: GAR-001
title: Readable VS Code–inspired dark theme
status: idea
priority: unassigned
target_packages:
  - app.py
adrs_referenced:
  - ADR-003
dependencies: []
ux_mock_required: false
feature_file: null
---

# SPEC-001 — Readable VS Code–inspired dark theme

- **Legacy ID:** GAR-001
- **Status:** idea; deferred to a separate task.
- **Source:** user request in chat, 2026-10-09; originally migrated from `BACKLOG.md`.
- **Dependencies:** none identified.

## Problem

Some existing text is not readable.

## Desired outcome

A dark, VS Code–like theme with consistently readable, high-contrast text across the dashboard, sidebar, forms, alerts, metrics, charts, and interactive states.

## Proposed acceptance criteria

- Measure text/background contrast, including muted labels and chart text.
- Target at least 4.5:1 for normal text and 3:1 for large text.
- Check desktop and mobile layouts.

## Scope note

No styling implementation was included in the browser-session test work.
