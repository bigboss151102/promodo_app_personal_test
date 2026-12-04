# Frontend

Vite + plain JavaScript (no framework), split into components.

## Structure

```
frontend/
├─ index.html            page shell: <div data-slot="…"> elements that components mount their HTML into
├─ src/
│  ├─ main.js            startup: load data → mount HTML → bind events → first render
│  ├─ core/              dom ($, $$, esc, mount) · storage (localStorage) · bus (event bus) · api (backend calls)
│  ├─ data/              data layer: settings / events / tasks (*.repo.js) + storage backends (adapters/)
│  ├─ i18n/              t('key') · strings.js (Vietnamese/English string table)
│  ├─ lib/               pure logic, with tests: date/time, lunar calendar, holidays, events, YouTube links
│  ├─ services/          sounds (bell, ticking), browser notifications, event reminders
│  ├─ ui/                shared UI pieces: toast, form errors, date picker (flatpickr), popup
│  ├─ components/
│  │  ├─ header/         analog clock, today's date, Settings button
│  │  ├─ tabs/           main tab bar
│  │  ├─ pomodoro/       timer (ring, session marks) · tasks · music (YouTube, ⚙ menu) · theater (Theater mode)
│  │  ├─ countdown/      countdown panel + list · Add event popup
│  │  ├─ calendar/       Month · Year · Week/Day (time-grid) · day details · drag and drop
│  │  ├─ events/         event display and actions shared by Countdown and Calendar
│  │  ├─ settings/       Settings dialog (panels/ = one per tab) · theme · background · backup
│  │  └─ shortcuts/      keyboard shortcuts
│  └─ styles/            shared CSS + index.css (imports all CSS in order)
└─ tests/                tests for src/lib (Vitest)
```

Each component usually has 3 files side by side: `name.html` (template), `name.css`, `name.js`. The `.js` file has:

- `mountX()` mounts the template into `<div data-slot="…">`.
- `initX()` binds events (clicks, bus listeners…).

Both are called in `main.js`.

## Conventions

**Components talk to each other through `core/bus.js`**, not by importing each other to trigger a re-render. For example, when an event is added, the repo emits `events:changed`, and Countdown and Calendar re-render themselves. The list of bus events in use is at the top of `core/bus.js`.

**User data is read/written only through `src/data/*.repo.js`**, never by calling `localStorage` directly.
- Reads: synchronous functions (data is kept in memory).
- Writes: update memory, emit an event, then save in the background via `data/source.js`.
- Browser-only state (open tab, video position…) uses `core/storage.js`.

**Display text** always uses `t('key')`; add new strings to `i18n/strings.js` (in both Vietnamese and English). Static text in HTML uses the `data-i18n`, `data-i18n-ph` (placeholder) and `data-i18n-title` attributes.

**User-entered text** must go through `esc()` before being inserted into `innerHTML`.

**CSS:** when adding a new `.css` file, register it in `src/styles/index.css`. The order there is the order of application; later files override earlier ones.

**Record IDs:** new records use UUIDs (`lib/id.js`). Older data has numeric IDs, so compare IDs with `sameId()`.

## Adding a new component (e.g. `stats`)

1. Create `src/components/stats/stats.html`, `stats.css`, `stats.js` (export `mountStats`, `initStats`).
2. Add `<div data-slot="stats"></div>` to `index.html` (or to the parent component's template).
3. Call `mountStats()` and `initStats()` in `src/main.js`.
4. Add `@import '../components/stats/stats.css';` to `src/styles/index.css`.
5. To re-render when the language changes: `on('lang:changed', render)`.

## Connecting the backend

Set in `.env` (see `.env.example`):

```
VITE_DATA_SOURCE=http
VITE_API_URL=https://api.example.com   # leave empty when running locally
```

With `npm run dev`, Vite proxies `/api` requests to `http://localhost:8000`. The required API is described in `src/data/adapters/http.js` and `../backend/README.md`.
