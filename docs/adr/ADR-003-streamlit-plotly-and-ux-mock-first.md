# ADR-003 — Streamlit + Plotly UI with UX-mock-first delivery

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Garmin Companion is a personal Python dashboard viewed on desktop and mobile over a local network. Implementing charts, filters, recommendations, and export flows directly in Streamlit before aligning on states and sparse-data behavior creates avoidable rework.

## Decision

- Keep Streamlit and Plotly as the presentation layer, keeping analytical logic isolated in pure Python (`analytics.py`).
- Begin user-facing feature specs (`SPEC-003`, `SPEC-004`, and UI-heavy ideas) with a clickable local HTML UI mock reviewed at desktop and phone widths using `.agents/skills/ux-mock-review/SKILL.md`.
- Carry agreed happy-path and limited-data states directly into implementation and verification.

## Consequences

- Preserves a lightweight Python-only stack with zero frontend build pipeline.
- Front-loads layout, readability, and missing-data edge-case agreement before coding.
- Early standalone UX review work (`SPEC-005`) was folded directly into `SPEC-003` and `SPEC-004` kickoffs.
