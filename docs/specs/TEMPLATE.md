---
id: SPEC-XXX
legacy_id: null
title: Short descriptive title
status: ready # idea | draft | ready | in-progress | blocked | done | cancelled
priority: unassigned # high | medium | low | unassigned
target_packages:
  - garmin_client.py
  - analytics.py
  - app.py
adrs_referenced: []
dependencies: []
ux_mock_required: false
feature_file: SPEC-XXX-short-title.feature # or null
---

# SPEC-XXX — Short descriptive title

## Problem & Goal

State the problem and desired outcome clearly, linking relevant source files.

## Constraints & Non-Goals

- List scope boundaries, privacy/data invariants, and what is out of scope.

## Acceptance Criteria

- Observable, testable criterion 1.
- Observable, testable criterion 2, including stale, missing, or limited-data behavior.

## Verification & Coverage

- Automated checks to run or add (`python3 tests/test_e2e_standalone.py`, `pytest -v`).
- Manual or UI checks at desktop and phone widths when applicable.

## Close-Out Evidence

Filled before moving from `docs/specs/active/` to `docs/specs/archive/`:

- Verified revision:
- Checks run and results:
- Domain doc sync: `none` | updated files
