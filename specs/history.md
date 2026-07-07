# Persistent Test History

## Overview

Add persistent run history to Locust so users can browse past test runs, view their stats/charts, and compare performance across runs — all without external tooling.

## Decisions

| # | Question | Decision |
|---|----------|----------|
| 1 | Storage backend | SQLite (`locust_history.db`) |
| 2 | What gets stored | Run metadata + per-endpoint summary stats + time-series |
| 3 | How recording is enabled | Always on by default; `--no-history` to disable, `--history-db <path>` to override location |
| 4 | Run identification | Auto-increment integer ID + optional user-provided label |
| 5 | Retention policy | Keep all runs indefinitely; `--history-max-runs <N>` for optional FIFO cap |
| 6 | UI access | New "History" tab in main nav |
| 7 | Distributed mode | Record on master only |
| 8 | API endpoints | RESTful: list, detail, series, delete, patch |
| 9 | Run lifecycle | Each Start→Stop cycle = one run; interrupted runs detected on next startup |
| 10 | Schema migrations | Version table + inline Python migration functions |

## Storage

### Backend

SQLite, chosen for zero-config, no external dependencies, and sufficient throughput for the write volume (~1 row/5s per endpoint).

### Default path

`./locust_history.db` in the working directory (next to the locustfile).

### CLI flags

| Flag | Default | Purpose |
|------|---------|---------|
| `--no-history` | false | Disable history recording entirely |
| `--history-db <path>` | `./locust_history.db` | Override database file location |
| `--history-max-runs <N>` | unlimited | Delete oldest runs when count exceeds N |

## Schema

### `schema_version`

| Column | Type |
|--------|------|
| version | INTEGER |

### `runs`

| Column | Type | Notes |
|--------|------|-------|
| id | INTEGER PRIMARY KEY | Auto-increment |
| label | TEXT | Optional user-provided description |
| start_time | REAL | Unix timestamp |
| end_time | REAL | NULL if interrupted |
| status | TEXT | `running`, `stopped`, `interrupted` |
| peak_users | INTEGER | |
| user_classes | TEXT | JSON array of class names |
| target_host | TEXT | |
| locustfile | TEXT | Filename/path |
| exit_code | INTEGER | NULL if not applicable |

### `stats_entries`

One row per endpoint per run (final snapshot).

| Column | Type |
|--------|------|
| id | INTEGER PRIMARY KEY |
| run_id | INTEGER FK → runs.id |
| name | TEXT |
| method | TEXT |
| num_requests | INTEGER |
| num_failures | INTEGER |
| avg_response_time | REAL |
| min_response_time | REAL |
| max_response_time | REAL |
| median_response_time | REAL |
| p95_response_time | REAL |
| p99_response_time | REAL |
| avg_content_length | REAL |
| requests_per_sec | REAL |
| failures_per_sec | REAL |

### `time_series`

One row per snapshot interval (every 5 seconds).

| Column | Type |
|--------|------|
| id | INTEGER PRIMARY KEY |
| run_id | INTEGER FK → runs.id |
| timestamp | REAL | Unix timestamp |
| user_count | INTEGER |
| total_rps | REAL |
| total_fail_per_sec | REAL |
| avg_response_time | REAL |
| p50_response_time | REAL |
| p95_response_time | REAL |

Indexes: `(run_id)` on both `stats_entries` and `time_series`.

## API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/history/runs` | GET | List runs (paginated: `?limit=25&offset=0`, filterable: `?host=`, `?label=`) |
| `/history/runs/<id>` | GET | Run metadata + per-endpoint stats |
| `/history/runs/<id>/series` | GET | Time-series data for charting |
| `/history/runs/<id>` | DELETE | Delete a run and its associated data |
| `/history/runs/<id>` | PATCH | Update label/description |

## Run Lifecycle

1. **Start:** POST `/swarm` → create new `runs` row with `status = 'running'`
2. **During:** Every 5s, append to `time_series` (piggybacks on existing `update_stats_history()`)
3. **Stop:** Finalize run: set `end_time`, `status = 'stopped'`, write `stats_entries` from final `StatsEntry` objects
4. **Crash recovery:** On startup, any run with `status = 'running'` is updated to `status = 'interrupted'`

## Distributed Mode

- Recording happens on the master process only
- Workers have no awareness of the history feature
- Consistent with existing CSV/HTML export behavior

## Schema Migrations

- `schema_version` table holds a single integer
- On startup, check version and run pending migrations sequentially
- Migrations are Python functions in an ordered list within the history module
- No external tools (Alembic, etc.)

## Web UI

### Phase 1: History list + detail

- New "History" tab in the top nav bar
- Table view: ID, label, start time, duration, peak users, host, total RPS, failure %
- Click a row → detail view showing:
  - Run metadata summary
  - Re-rendered charts from stored time-series
  - Full stats table (same format as live Statistics tab)
- Inline edit for run label
- Delete button per run

### Phase 2: Multi-run comparison

- Checkbox selection of 2+ runs in the history table
- "Compare" button → overlay view:
  - Superimposed time-series charts (normalized by elapsed time)
  - Side-by-side stats diff table with delta indicators

## Module Location

- `locust/history.py` — DB initialization, schema migrations, read/write functions
- API routes registered in `web.py` under the `/history` prefix
- Frontend: `src/pages/History/` with components for list, detail, and (phase 2) comparison
