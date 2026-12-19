# Architecture Decision Records

Durable architectural choices and their rationale live here. Keep `docs/domain/` limited to current-state facts.

| ID | Title | Status |
| --- | --- | --- |
| [ADR-001](ADR-001-official-garmin-personal-api.md) | Use Garmin's official Personal API on Python 3.12 | Accepted |
| [ADR-002](ADR-002-local-first-sqlite-and-privacy-exports.md) | Local-first SQLite storage and privacy-filtered manual exports | Accepted |
| [ADR-003](ADR-003-streamlit-plotly-and-ux-mock-first.md) | Streamlit + Plotly UI with UX-mock-first delivery | Accepted |

## Template (`ADR-XXX-short-title.md`)

```markdown
# ADR-XXX — Decision title

- **Status:** Proposed | Accepted | Superseded by ADR-YYY
- **Date:** YYYY-MM-DD

## Context

What problem, constraint, or trade-off motivates this decision?

## Decision

What approach are we adopting?

## Consequences

- Positive outcomes
- Costs, limits, or follow-up work
```
