# Locust Web UI

React/TypeScript single-page application providing the Locust dashboard — real-time charts, stats tables, swarm controls, and an HTML report export.

## Stack

- **React 19** with SWC (via `@vitejs/plugin-react-swc`)
- **TypeScript** (strict mode, ESNext target)
- **MUI 7** (Material UI) + Emotion for styling
- **Redux Toolkit** for state management
- **ECharts** for line charts
- **Vite 8** for dev server and bundling
- **Vitest 4** + Testing Library + MSW for testing

## Directory Structure

```
src/
├── components/       # UI components (DataTable, LineChart, SwarmForm, etc.)
├── pages/            # Top-level page components
├── redux/
│   ├── api/          # API call helpers (swarm.ts)
│   ├── slice/        # Redux slices (swarm, ui, theme, logViewer, etc.)
│   ├── store.ts      # Store configuration
│   └── hooks.ts      # Typed useSelector/useDispatch
├── hooks/            # Custom React hooks
├── constants/        # Shared constants
├── types/            # TypeScript type definitions
├── utils/            # Utility functions
├── styles/           # Global styles
├── test/             # Test utilities and MSW mocks
├── App.tsx           # Main app component
├── lib.tsx           # Library export entry (for npm package)
└── HtmlReport.tsx    # Standalone HTML report component
```

## Commands

```bash
yarn dev              # Dev server at localhost:4000 (opens dev.html)
yarn build            # Production build (UI + report) to dist/
yarn build:lib        # Library build for npm (locust-ui package)
yarn test             # Run vitest
yarn lint             # ESLint
yarn format           # Prettier write
yarn type-check       # tsc --noEmit
```

## Build Outputs

- `dist/index.html` + `dist/auth.html` — main UI (multi-page via Rollup input config)
- `dist/report.html` — self-contained HTML report (built with `vite-plugin-singlefile`)
- `lib/` — ES module library for npm publishing (`locust-ui` package)

## Path Aliases

`tsconfig.json` maps `*` to `src/*`, so imports like `import Foo from 'components/Foo'` resolve to `src/components/Foo`.

## Testing Patterns

- Tests live alongside components in `tests/` subdirectories or as `.test.ts(x)` files
- MSW handlers in `src/test/mocks/` intercept API calls
- `vitest-webgl-canvas-mock` handles ECharts canvas rendering in JSDOM

## Integration with Python Backend

The Flask server (`locust/web.py`) serves the built `dist/` directory. During development, run the Vite dev server (`yarn dev`) alongside a running Locust instance — `dev.html` provides the development entry point with mock data.

## Package Publishing

Published to npm as `locust-ui`. The `lib.tsx` entry exports React components for extending the UI externally. Peer dependencies: React, MUI, react-redux.
