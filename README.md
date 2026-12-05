# Timer Traker

A Pomodoro-style focus app: a timer with YouTube video, a task list, event countdowns and a calendar (lunar calendar, Vietnamese holidays).

```
promodo_app/
├─ frontend/    web app (Vite + plain JavaScript) — see frontend/README.md
├─ backend/     Python backend (not built yet) — see backend/README.md
└─ vercel.json  Vercel builds the frontend/ folder
```

## Run locally

Requires Node.js 20 or later.

```bash
cd frontend
npm install
npm run dev        # opens http://localhost:5173
```

Other commands (run inside `frontend/`):

| Command | What it does |
|---|---|
| `npm run build` | build to `frontend/dist/` |
| `npm run preview` | preview the build |
| `npm test` | run tests (Vitest) |
| `npm run lint` | lint the code (ESLint) |
| `npm run format` | format the code (Prettier) |

## Deploy

Vercel builds automatically on push to the `master` branch. The root `vercel.json` tells Vercel to install and build inside `frontend/`, then publish `frontend/dist`.
