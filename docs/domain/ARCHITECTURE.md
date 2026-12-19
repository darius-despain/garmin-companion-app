# Garmin Companion — architecture

> **Current-state only (< 200 lines).** Update or replace stale lines in place when modules, schemas, or boundaries change. Never append changelogs or temporary bug notes (rationale belongs in `docs/adr/`; bugs and planned work belong in `docs/specs/`).

## Module boundaries

Three root Python modules with strict one-way dependencies:

```text
app.py (Streamlit + Plotly UI)
  ├── garmin_client.py (Garmin Connect API, token YAML, SQLite schema)
  └── analytics.py     (pure Python stdlib domain calculations)
```

`analytics.py` has zero external dependencies, no I/O, and no UI imports.

## Module responsibilities and entry points

- **`garmin_client.py`**
  - Constants: `TOKEN_DIR` (`~/.garminconnect`), `TOKEN_FILE` (`tokens.yaml`), `DB_PATH` (`cache.db`), `TRAIL_RUN_TYPES`, `ROAD_RUN_TYPES`.
  - `TokenManager`: `save_tokens()`, `load_tokens()`, `clear_tokens()` backed by YAML.
  - `GarminClient`: wraps `garminconnect.Garmin`; `_ensure_db()` initializes SQLite tables (active cache read/write not yet wired).
  - Fetchers & auth: `authenticate()`, `fetch_sleep_data()`, `fetch_hrv_data()`, `fetch_rhr_data()`, `fetch_stress_data()`, `fetch_activities()`, `get_full_28_day_dataset()`, `logout()`.
  - Factory: `get_client(username, password)`.
- **`analytics.py`**
  - Value objects: `ReadinessStatus`, `ReadinessResult`, `ConditioningTrend`, `GapAnalysis`.
  - Calculations: `calculate_readiness_budget()`, `calculate_hrv_component()`, `calculate_rhr_component()`, `calculate_sleep_component()`, `calculate_aerobic_efficiency()`, `analyze_conditioning_trend()`, `diagnose_gaps()`.
  - Formatters: `format_conditioning_trend()`, `format_gap_analysis()`.
- **`app.py`**
  - Loads `.env` via `load_dotenv()`, configures Streamlit page, injects inline CSS.
  - Session state (`initialize_session_state()`): `garmin_client`, `dataset`, `last_update`, `error_message`.
  - Charts: `create_readiness_gauge()`, `create_trend_sparkline()`.
  - Entry point: `main()` renders sidebar auth/refresh controls and three dashboard sections (Daily Readiness Assessment, Weekly Conditioning Trend, Gap Analysis & Focus Area).

## Data flow

1. User starts Streamlit (`streamlit run app.py --server.address=0.0.0.0`).
2. `app.py` calls `garmin_client.get_client()` and `GarminClient.authenticate()` using YAML token or `.env`/sidebar credentials.
3. Refresh invokes `get_full_28_day_dataset()` and stores the result in `st.session_state.dataset`.
4. `app.py` passes the in-memory dataset to `analytics.{calculate_readiness_budget, analyze_conditioning_trend, diagnose_gaps}()`.
5. Plotly charts and Streamlit cards render the computed output.

## Current data envelopes and SQLite schema

| Entity | Fields |
| --- | --- |
| `SleepDay` | `date`, `sleep_duration_hours`, `sleep_score`, `light_sleep`, `deep_sleep`, `rem_sleep` |
| `HrvDay` | `date`, `hrv_value`, `hrv_status`, `hrv_baseline` |
| `RhrDay` | `date`, `resting_hr` |
| `StressDay` | `date`, `body_battery`, `stress` |
| `Activity` | `id`, `type`, `date`, `distance_km`, `duration_minutes`, `avg_hr`, `elevation_gain` |

SQLite tables initialized in `~/.garminconnect/cache.db`:
- `daily_metrics(date TEXT PRIMARY KEY, data TEXT NOT NULL, last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`
- `activities(id TEXT PRIMARY KEY, activity_type TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`

## Runtime constraints and test layout

- **Python:** 3.11+ declared (`requirements.txt`); 3.12 target for official Personal API client (`ADR-001`, `SPEC-002`).
- **Privacy & credentials:** Single-user local execution; `ADR-002` targets keeping credentials strictly in server-side env outside Git, UI, logs, and exports. Currently (pre-`SPEC-002`), `app.py` pre-populates sidebar login inputs from `.env` (`GARMIN_USERNAME`/`GARMIN_PASSWORD`) and `garmin_client.py` persists `token` and `username` in `~/.garminconnect/tokens.yaml`.
- **Tests:**
  - `tests/test_e2e_standalone.py`: stdlib `unittest` suite exercising `analytics.py` directly.
  - `tests/test_app.py`: pytest + `streamlit.testing.v1.AppTest` UI tests.
  - `tests/conftest.py`: 28-day synthetic dataset builder helpers.
- **Dependencies:** Declared in `requirements.txt` (`streamlit`, `plotly`, `pyyaml`, `python-dotenv`, `pandas`, `statistics`); `garminconnect` and `pytest` are imported directly.
