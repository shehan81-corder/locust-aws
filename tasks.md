# Implementation Tasks — Persistent Test History

Spec: [`specs/history.md`](specs/history.md)

---

## Task 1: Database module (`locust/history.py`)

**Scope:** Create the SQLite database module with schema creation, versioned migrations, and all CRUD functions. This is the foundation — pure data layer, no integration with runners or web yet.

**Layers:** Python — new file `locust/history.py`

**Dependencies:** None (first task)

**Deliverables:**
- `init_db(path)` — create DB file, run migrations, return connection
- `create_run(conn, metadata)` → run_id
- `finalize_run(conn, run_id, end_time, status, stats_entries)`
- `mark_interrupted_runs(conn)` — set `status='interrupted'` on any `status='running'`
- `append_time_series(conn, run_id, snapshot)`
- `get_runs(conn, limit, offset, host_filter, label_filter)` → list of run summaries
- `get_run(conn, run_id)` → metadata + stats_entries
- `get_run_series(conn, run_id)` → list of time-series rows
- `delete_run(conn, run_id)`
- `update_run_label(conn, run_id, label)`
- `enforce_max_runs(conn, max_runs)` — delete oldest runs exceeding cap
- Schema version check + sequential migration runner

**Verification:**
- Unit tests against an in-memory SQLite DB (`:memory:`)
- Test schema creation from scratch (version = latest)
- Test migration from v0 → v1 (simulate future migration path)
- Test each CRUD function: create, read, finalize, delete
- Test `mark_interrupted_runs` correctly transitions only `running` rows
- Test `enforce_max_runs` deletes oldest, preserves newest, cascades to child tables
- Test that `stats_entries` and `time_series` are deleted when a run is deleted (FK cascade)

**Contract interfaces (for test-first development):**
```python
# Testers can write tests against these signatures before implementation
def init_db(db_path: str) -> sqlite3.Connection
def create_run(conn, *, start_time: float, user_classes: list[str], target_host: str, locustfile: str, label: str | None = None) -> int
def finalize_run(conn, run_id: int, *, end_time: float, status: str, peak_users: int, stats_entries: list[dict]) -> None
def mark_interrupted_runs(conn) -> int  # returns count updated
def append_time_series(conn, run_id: int, *, timestamp: float, user_count: int, total_rps: float, total_fail_per_sec: float, avg_response_time: float, p50_response_time: float, p95_response_time: float) -> None
def get_runs(conn, *, limit: int = 25, offset: int = 0, host: str | None = None, label: str | None = None) -> list[dict]
def get_run(conn, run_id: int) -> dict | None
def get_run_series(conn, run_id: int) -> list[dict]
def delete_run(conn, run_id: int) -> bool
def update_run_label(conn, run_id: int, label: str) -> bool
def enforce_max_runs(conn, max_runs: int) -> int  # returns count deleted
```

---

## Task 2: CLI flags and initialization

**Scope:** Add `--no-history`, `--history-db`, and `--history-max-runs` to the argument parser. Initialize the DB on startup (unless disabled). Wire the connection into the `Environment` object so other code can access it.

**Layers:** Python — `locust/argument_parser.py`, `locust/env.py`, `locust/main.py`

**Dependencies:** Task 1

**Deliverables:**
- Three new CLI arguments registered in the argument parser
- `Environment` gains a `history_db` attribute (the connection, or `None` if disabled)
- `main.py` calls `init_db()` and `mark_interrupted_runs()` at startup
- `main.py` respects `--no-history` (skips all DB initialization)
- Default path is `./locust_history.db` relative to CWD

**Verification:**
- Test argument parsing: defaults, explicit values, `--no-history` sets flag
- Test that `Environment` has `history_db = None` when `--no-history` is passed
- Test that `init_db` is called with the correct path from `--history-db`
- Integration test: start locust with `--no-history`, confirm no `.db` file created
- Integration test: start locust with `--history-db /tmp/test.db`, confirm file at that path

---

## Task 3: Run lifecycle integration

**Scope:** Hook into the runner lifecycle so that starting/stopping a test creates and finalizes run records.

**Layers:** Python — `locust/runners.py` (or event hooks in `locust/event.py`)

**Dependencies:** Task 1, Task 2

**Deliverables:**
- On test start (`spawning_complete` or swarm start): call `create_run()`, store `current_run_id` on the environment
- On test stop: call `finalize_run()` with end time, final stats, and peak users
- On test stop: call `enforce_max_runs()` if `--history-max-runs` is set
- The optional "Run description" field is passed from the `/swarm` POST body into `create_run()`
- Works for `LocalRunner` and `MasterRunner` (not `WorkerRunner`)

**Verification:**
- Unit test: mock DB, start a runner, assert `create_run` called with correct metadata
- Unit test: stop a runner, assert `finalize_run` called with correct stats snapshot
- Unit test: verify `WorkerRunner` does NOT trigger any history calls
- Integration test: run a short test (e.g., `--run-time 3s`), inspect DB for one completed run
- Integration test: run two back-to-back tests, confirm two distinct runs in DB
- Test the "label" field flows from swarm POST → `create_run`

---

## Task 4: Time-series recording

**Scope:** Persist stats snapshots to the DB every 5 seconds during a running test.

**Layers:** Python — `locust/stats.py` (hook into `update_stats_history()`)

**Dependencies:** Task 1, Task 3 (a run must exist to write series against)

**Deliverables:**
- After `update_stats_history()` appends to the in-memory `history` list, also call `append_time_series()` with the same data
- Only writes if history is enabled (`environment.history_db is not None`)
- Only writes if a run is active (`environment.current_run_id is not None`)

**Verification:**
- Unit test: mock DB, run stats update cycle, assert `append_time_series` called with correct values
- Integration test: run a 15-second test, confirm ≥2 time-series rows in DB for that run
- Test that no writes occur when `--no-history` is active
- Test that timestamps in DB match the in-memory history timestamps

---

## Task 5: REST API endpoints

**Scope:** Add all `/history/*` routes to the Flask app.

**Layers:** Python — `locust/web.py` (or new `locust/web_history.py` blueprint)

**Dependencies:** Task 1, Task 2 (needs DB connection on environment)

**Deliverables:**
- `GET /history/runs` — paginated list with optional `?limit`, `?offset`, `?host`, `?label` query params
- `GET /history/runs/<id>` — full run detail (metadata + stats_entries)
- `GET /history/runs/<id>/series` — time-series array
- `DELETE /history/runs/<id>` — delete run, return 204 or 404
- `PATCH /history/runs/<id>` — update label from JSON body, return 200 or 404
- All endpoints return 404 JSON if history is disabled

**Verification:**
- Contract tests against each endpoint using Flask test client with a pre-seeded DB:
  - `GET /history/runs` returns correct pagination, respects filters
  - `GET /history/runs/1` returns full metadata + stats_entries
  - `GET /history/runs/1/series` returns ordered time-series
  - `GET /history/runs/999` returns 404
  - `DELETE /history/runs/1` returns 204, subsequent GET returns 404
  - `PATCH /history/runs/1` with `{"label": "new"}` updates and returns 200
  - All endpoints return 404 when history is disabled
- Test response JSON shapes match the spec schema

**Contract interfaces (response shapes for frontend test authors):**
```json
// GET /history/runs
{
  "runs": [
    {"id": 1, "label": null, "start_time": 1720000000.0, "end_time": 1720003600.0, "status": "stopped", "peak_users": 100, "target_host": "http://example.com", "locustfile": "locustfile.py", "user_classes": ["WebUser"], "total_rps": 450.2, "total_fail_percent": 1.2, "duration": 3600.0}
  ],
  "total": 42
}

// GET /history/runs/<id>
{
  "id": 1, "label": "baseline", "start_time": ..., "end_time": ..., "status": "stopped",
  "peak_users": 100, "user_classes": ["WebUser"], "target_host": "...", "locustfile": "...",
  "stats_entries": [
    {"name": "/api/users", "method": "GET", "num_requests": 5000, "num_failures": 12, "avg_response_time": 45.2, "min_response_time": 5.0, "max_response_time": 1200.0, "median_response_time": 38.0, "p95_response_time": 120.0, "p99_response_time": 450.0, "avg_content_length": 1024.0, "requests_per_sec": 83.3, "failures_per_sec": 0.2}
  ]
}

// GET /history/runs/<id>/series
{
  "series": [
    {"timestamp": 1720000000.0, "user_count": 10, "total_rps": 50.0, "total_fail_per_sec": 0.5, "avg_response_time": 42.0, "p50_response_time": 38.0, "p95_response_time": 110.0}
  ]
}
```

---

## Task 6: Frontend — History list page

**Scope:** New "History" tab in the nav bar with a paginated table of past runs.

**Layers:** TypeScript/React — `src/pages/History/`, Redux slice, nav registration

**Dependencies:** Task 5 (API must be defined; can develop against MSW mocks matching contract)

**Deliverables:**
- New route and nav tab "History" added to the app
- `HistoryList` component: MUI DataTable showing runs (ID, label, start time, duration, peak users, host, RPS, failure %)
- Pagination controls (server-side via `?limit&offset`)
- Optional filter inputs for host and label
- Clicking a row navigates to the detail view (Task 7)
- Loading and empty states

**Verification:**
- Component test: renders table with mocked API response
- Component test: pagination controls trigger correct API calls
- Component test: filter inputs append query params
- Component test: empty state shown when no runs exist
- Component test: handles API error gracefully
- Visual: tab appears in nav, table is styled consistently with existing Statistics tab

---

## Task 7: Frontend — Run detail page

**Scope:** Detail view for a single historical run: metadata header, re-rendered charts, and stats table.

**Layers:** TypeScript/React — `src/pages/History/RunDetail/`, reuse existing chart/table components

**Dependencies:** Task 5, Task 6 (for navigation)

**Deliverables:**
- `RunDetail` component at route `/history/runs/:id`
- Metadata header: label (editable inline), start/end time, duration, peak users, host, status
- Charts (reuse `LineChart` component): RPS, response times (p50/p95), user count — rendered from `/history/runs/<id>/series` data
- Stats table (reuse `StatsTable` component or similar): per-endpoint stats from the run detail response
- Back button to return to list
- Loading and 404 states

**Verification:**
- Component test: renders metadata from mocked run detail response
- Component test: charts receive correct data arrays from series endpoint
- Component test: stats table renders all endpoint rows
- Component test: 404 state when run doesn't exist
- Component test: inline label edit triggers PATCH call

---

## Task 8: Frontend — Run management (delete + edit label)

**Scope:** UI actions for deleting runs and editing labels.

**Layers:** TypeScript/React — modifications to Task 6 and Task 7 components

**Dependencies:** Task 5, Task 6, Task 7

**Deliverables:**
- Delete button on each row in the history list (with confirmation dialog)
- Delete triggers `DELETE /history/runs/<id>`, removes row from table on success
- Inline label edit in the detail view triggers `PATCH /history/runs/<id>`
- Optional: "Run description" text field added to the swarm form (passed in POST `/swarm` body)

**Verification:**
- Component test: delete button shows confirmation, calls DELETE, removes row
- Component test: label edit calls PATCH with correct body, updates display
- Component test: swarm form includes optional description field
- Integration test: create run with label via swarm form, verify it appears in history list

---

## Dependency Graph

```
Task 1 (DB module)
  ├── Task 2 (CLI + init)
  │     ├── Task 3 (Run lifecycle)
  │     │     └── Task 4 (Time-series recording)
  │     └── Task 5 (API endpoints)
  │           ├── Task 6 (Frontend: list)
  │           │     ├── Task 7 (Frontend: detail)
  │           │     └── Task 8 (Frontend: management)
  │           └── Task 7
```

## Suggested Execution Order

1. **Task 1** — DB module (can start immediately)
2. **Task 2** — CLI flags (after Task 1)
3. **Task 3 + Task 5** — Lifecycle + API (parallel, both depend on Task 1+2)
4. **Task 4** — Time-series (after Task 3)
5. **Task 6** — Frontend list (after Task 5, or develop against mocks in parallel)
6. **Task 7 + Task 8** — Frontend detail + management (after Task 6)
