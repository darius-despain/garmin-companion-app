# Garmin Companion roadmap

Help decide how hard to train and what to work on next, with running as the first sport and a training history that includes other workouts.

Folder location (`docs/specs/ideas/`, `docs/specs/active/`, `docs/specs/archive/`) and YAML `status:` are the single source of truth for spec state. Reference specs by stable ID here rather than fragile relative file paths. Next new spec ID: `SPEC-009`.

## Delivery sequence

- [ ] **SPEC-002** — Personal API and local sync: Key-based sync is verified against Garmin Connect and the app saves activity and recovery data locally.
- [ ] **SPEC-003** — Training exports and charts (depends on `SPEC-002`; UX mock kickoff required): The charts and CSV and JSON downloads use the same local date range, sport filters, and coverage.
- [ ] **SPEC-004** — Running load, strength, and technique guidance (depends on `SPEC-002`, `SPEC-003`; UX mock kickoff required): The advice cites dated evidence and handles mixed, stale, or insufficient data. Deliver running load and efficiency first, then add strength and technique context.
- [ ] **Later** — In-app model review: Revisit direct model calls once the manual export workflow is useful and provider handling is understood.

At the kickoff of `SPEC-003` and `SPEC-004`, start with a UI mock. Walk through the main and limited-data scenarios at desktop and phone widths, agree on the behavior, and use those scenarios to verify implementation. See [UX mock review skill](../../.agents/skills/ux-mock-review/SKILL.md).

## Unscheduled ideas

Unscheduled specs live in `docs/specs/ideas/` and are ignored by default during upstream snapshots and active execution:

- [ ] **SPEC-001** — Readable VS Code–inspired dark theme
- [ ] **SPEC-006** — Training balance by run segment (depends on `SPEC-002`)
- [ ] **SPEC-007** — Daily breathing practice consistency
- [ ] **SPEC-008** — Run heart-rate quality and fitness trends (depends on `SPEC-002`)
