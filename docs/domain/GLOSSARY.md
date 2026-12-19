# Garmin Companion — domain glossary

> **Current-state only (< 200 lines).** Update or replace stale entries in place when behavior changes. Never append changelogs or temporary bug notes (rationale belongs in `docs/adr/`; bugs and planned work belong in `docs/specs/`).

## Product and scope

- **Garmin Companion:** Personal, single-user, local-first web app for evaluating running readiness, conditioning trends, and training recovery gaps using Garmin Connect data.
- **Dataset envelope:** 28-day dictionary returned by `GarminClient.get_full_28_day_dataset()` containing keyed daily maps (`sleep`, `hrv`, `rhr`, `stress`, `body_battery`) and categorized `activities` (`trail`, `road`).

## Readiness and recovery metrics

- **Readiness Budget:** Weighted `0–100` score computed by `analytics.calculate_readiness_budget()` from three components: HRV (`40%`), resting heart rate (`30%`), and sleep (`30%`). Missing inputs currently default to a neutral `50.0` component score.
- **`ReadinessStatus`:** Daily readiness tier (`analytics.py`), classified on the unrounded composite score before rounding to 1 decimal:
  - `PUSH`: `score >= 75`
  - `CRUISE`: `45 <= score < 75`
  - `RECOVER`: `score < 45`
- **HRV (RMSSD):** Overnight heart rate variability value paired with status and baseline in `HrvDay`.
- **RHR (Resting Heart Rate):** Daily resting heart rate in bpm (`RhrDay.resting_hr`).
- **Sleep Day (`SleepDay`):** Daily sleep record with duration (hours), Garmin sleep score, and light/deep/REM stage fields.
- **Stress & Body Battery (`StressDay`):** Daily stress score and Body Battery summary keyed by date.

## Conditioning and gap analysis

- **Aerobic Efficiency:** Current index computed by `analytics.calculate_aerobic_efficiency()` as `pace / (avg_hr - resting_hr)` (pace in `min/km`; uses `max(40, avg_hr - 50)` when `resting_hr` is `None`, while `analyze_conditioning_trend()` supplies `avg_rhr = 50` when no positive RHR exists).
- **Conditioning Trend (`ConditioningTrend`):** Comparison of recent runs (`d >= max(dates) - 7 days`, inclusive) against prior baseline runs in `analytics.analyze_conditioning_trend()`:
  - `Improving`: change `>= +5%`
  - `Slumping`: change `<= -5%`
  - `Holding`: between `-5%` and `+5%` (single-window runs with zero baseline currently fall through to `Holding` with `baseline=0`, `change_pct=0`)
  - `No Data`: zero valid runs with computed efficiency
- **Gap Analysis (`GapAnalysis`):** Prioritized recovery/training rules evaluated by `analytics.diagnose_gaps()`:
  - `sleep_deficit` (priority score `90`)
  - `high_stress` / High Parasympathetic Suppression (`85`)
  - `recovery_deficit` (`80`)
  - `hrv_decline` (`60`)
  - `rhr_elevated` (`55`)

## Activities and terrain

- **Activity Type Filters:** `TRAIL_RUN_TYPES` and `ROAD_RUN_TYPES` (`garmin_client.py`) classify running activities fetched into the current dataset.
- **Terrain Separation:** Road, trail, and treadmill runs are distinct environments and must not be pooled indiscriminately in comparable-run efficiency checks.

## Data provenance and privacy terms

- **Local Calendar Date:** `YYYY-MM-DD` date key in the athlete's local day frame for daily wellness and activity records.
- **Missing vs. Zero vs. Confirmed Rest:** Absent data (not synced or unavailable) is distinct from a recorded zero and from a user-confirmed rest day.
- **Privacy-Filtered Export:** Exported summary JSON/CSV payloads exclude credentials, account identifiers, activity titles/notes, exact start times, GPS coordinates, and raw FIT files by default.
