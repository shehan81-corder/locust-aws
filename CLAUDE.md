# Locust

Locust is a developer-friendly, Python-based load testing framework with a web UI. Users define test scenarios as Python code using `User` classes, and Locust orchestrates distributed load generation with real-time stats and charting.

## Architecture

- **Python package** (`locust/`): Core load testing engine using gevent for concurrency
- **Web UI** (`locust/webui/`): React/TypeScript frontend served by Flask backend
- **pytest plugin** (`pytest_locust/`): Enables running locustfiles as pytest tests

### Key modules

| Module | Purpose |
|--------|---------|
| `main.py` | CLI entrypoint, argument parsing, environment setup |
| `runners.py` | LocalRunner, MasterRunner, WorkerRunner orchestration |
| `dispatch.py` | User spawning/distribution logic |
| `web.py` | Flask web server, REST API endpoints |
| `stats.py` | Request statistics collection and reporting |
| `env.py` | Environment class tying runners, web, events together |
| `event.py` | Event hooks system |
| `user/` | User, HttpUser, TaskSet, wait_time definitions |
| `contrib/` | Protocol-specific users (FastHTTP, MQTT, DNS, MongoDB, etc.) |
| `rpc/` | ZeroMQ-based master/worker communication |
| `opentelemetry.py` | Optional OpenTelemetry instrumentation |

## Tech Stack

- **Python**: >=3.10, using gevent for coroutine-based concurrency
- **Web backend**: Flask + Flask-Login + Flask-CORS, served via gevent pywsgi
- **IPC**: ZeroMQ (pyzmq) + msgpack for master-worker communication
- **HTTP clients**: requests (default), geventhttpclient (FastHttpUser)
- **Frontend**: React 19, TypeScript, MUI 7, Redux Toolkit, ECharts, Vite

## Development Setup

```bash
# Python (uses uv for package management)
uv sync                          # install dependencies
pytest locust/test               # run tests
make test                        # same as above

# Frontend (uses yarn 4)
cd locust/webui
yarn install
yarn dev                         # dev server on port 4000
yarn build                       # production build to dist/
yarn test                        # vitest
yarn lint                        # eslint
yarn type-check                  # tsc
```

Root-level `package.json` provides convenience scripts: `yarn webui:install`, `yarn webui:build`, etc.

## Testing

- **Python tests**: `pytest locust/test/` — unit tests for runners, stats, HTTP clients, web API, etc.
- **Frontend tests**: `vitest` with `@testing-library/react` and `msw` for API mocking
- **CI**: GitHub Actions (`.github/workflows/tests.yml`) runs lint, mypy, pytest on Python 3.10-3.14, webui build/test/lint/type-check, Docker image verification

## Linting & Formatting

- **Python**: `ruff` (linter + formatter), line length 120, target py310. Import ordering enforces `locust` as first section (for gevent monkey-patching).
- **Type checking**: `mypy` (Python), `tsc --noEmit` (TypeScript)
- **Pre-commit**: ruff + ruff-format + yarn lint on webui files
- **Frontend**: eslint + prettier

## Build & Release

- Build system: `hatchling` with `hatch-vcs` (version from git tags)
- `uv build` produces sdist+wheel, triggers frontend build via custom hatch hook
- Docker images: `Dockerfile.ci` (base), `Dockerfile.otel` (with OpenTelemetry)
- Publishing: PyPI (twine), npm (`locust-ui` package), Docker Hub (`locustio/locust`)

## Conventions

- Gevent monkey-patching happens at import time in `locust/__init__.py` — locust must be imported before standard library networking modules
- The `locust` import section in isort config ensures this ordering in locustfiles
- Entry point: `locust.main:main` (CLI command `locust`)
- Optional dependencies: `otel`, `milvus`, `mqtt`, `dns`, `qdrant`
