# ADR-001 — Use Garmin's official Personal API on Python 3.12

- **Status:** Accepted (Implementation tracked in `SPEC-002`)
- **Date:** 2026-11-21

## Context

The initial prototype relies on the unofficial `garminconnect` library with email/password login and locally saved legacy session tokens. Unofficial login flows are fragile, require handling account passwords directly, and make long-term read-only access harder to maintain.

## Decision

Keep Garmin Companion personal and read-only, and migrate ingestion to Garmin's official Personal API Python client on Python 3.12. Store the API key outside the repository under `GARMIN_PERSONAL_API_KEY`, exchange it for an OAuth2 bearer token, reuse the token until expiry, and renew automatically as needed. Remove password login and legacy environment settings after live smoke testing passes.

## Consequences

- Eliminates storing or prompting for Garmin account passwords.
- Ties runtime compatibility to Python 3.12 for the official client.
- Requires verifying pre-key historical data coverage and available workout fields during the `SPEC-002` live smoke test.
