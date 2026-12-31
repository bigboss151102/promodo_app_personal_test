# Timer Traker Backend (FastAPI + SQLAlchemy + Google SSO + Cloud Sync + Ranking)

FastAPI backend providing **Google SSO Authentication**, **per-user Cloud Sync** (`/api/data/{key}`), **anti-cheat Focus Reports & UTF-8 BOM CSV export**, and **Opt-in Ranking Leaderboard** (`Week / Month / Year`).

## Architecture

```
backend/
├─ app/
│  ├─ main.py            FastAPI factory, strict CORS whitelist, security headers, router mount
│  ├─ config.py          Pydantic Settings (.env) + production security validators
│  ├─ db.py              SQLAlchemy 2.0 engine (SQLite w/ FK pragma or PostgreSQL)
│  ├─ security.py        JWT access tokens, SHA-256 refresh hashing, Google ID token verifier
│  ├─ rate_limit.py      Sliding-window rate limiter with 429 + Retry-After
│  ├─ models/            users, oauth_accounts, user_sessions, user_kv_data, focus_sessions, user_daily_stats
│  ├─ schemas/           Pydantic v2 request/response contracts
│  ├─ services/          auth_service (rotation + reuse detection), report_service (anti-cheat + ranking)
│  └─ routers/           health, auth, data, reports, ranking
├─ alembic/              Database migrations (SQLite & PostgreSQL)
├─ tests/                Pytest security, auth, sync, anti-cheat & ranking test suite
├─ pyproject.toml
├─ requirements.txt
└─ .env.example
```

## Quick Start (Local Development)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env
# Optional: set GOOGLE_CLIENT_ID in backend/.env and VITE_GOOGLE_CLIENT_ID in frontend/.env
uvicorn app.main:app --reload --port 8000
```

- Interactive Swagger docs: `http://localhost:8000/docs`
- Frontend `npm run dev` automatically proxies `/api/*` to `http://localhost:8000`.

### Enabling Google Sign-In locally

Without a Google Client ID the login dialog shows "VITE_GOOGLE_CLIENT_ID is not configured" and the app keeps working in Guest mode (data stays in the browser).

1. In [Google Cloud Console](https://console.cloud.google.com/) → *APIs & Services* → *Credentials* → *Create credentials* → **OAuth client ID** → type **Web application**.
   - *Authorized JavaScript origins*: `http://localhost:5173` (add your deployed frontend domain later). Nothing else, never `*`.
   - If asked, configure the *OAuth consent screen* as **External / Testing** and add your own email as a test user.
2. `frontend/.env`: `VITE_GOOGLE_CLIENT_ID=<id>.apps.googleusercontent.com`
3. `backend/.env`: `GOOGLE_CLIENT_ID=<same id>` (the two values must match, otherwise the API answers `audience mismatch`).
4. Start the backend (`uvicorn app.main:app --reload --port 8000`) and restart `npm run dev` (Vite only reads `.env` at startup).

The Client ID is public by nature, but never commit `.env` files or the local `timer_traker.db` (both are git-ignored): the database holds real account data.

### Reverse proxy & rate limiting

`TRUSTED_PROXY_COUNT` (default `0`) controls whether `X-Forwarded-For` is trusted for per-IP rate limits. Set it to the number of reverse proxies in front of the API (e.g. `1` on Render/Railway). Leave it `0` when the API is reachable directly, otherwise clients could spoof their IP.

### PostgreSQL Production Setup & Migrations

```bash
pip install -e ".[postgres]"
export APP_ENV=production
export DATABASE_URL="postgresql+psycopg://user:password@host:5432/timer_traker"
export JWT_SECRET="<generate-random-64-char-secret>"
export GOOGLE_CLIENT_ID="<your-client-id>.apps.googleusercontent.com"
export CORS_ORIGINS="https://your-frontend.vercel.app"
export COOKIE_SECURE=true
export COOKIE_SAMESITE=none   # use 'lax' if proxying /api on the same domain via Vercel rewrites
alembic upgrade head
```

> **CSP note:** If your production backend runs on a separate domain (not proxied under `/api`), add your backend origin to `connect-src` in `vercel.json`.

## API Endpoints

| Group | Method & Path | Description |
|---|---|---|
| **Health** | `GET /api/health` | Service liveness check |
| **Auth** | `POST /api/auth/google` | Verify Google ID token (`google-auth`), upsert user, set HttpOnly refresh cookie, return short-lived JWT |
| **Auth** | `POST /api/auth/refresh` | Rotate HttpOnly refresh token (with token-family reuse detection) |
| **Auth** | `POST /api/auth/logout` | Revoke refresh session & clear cookie |
| **Auth** | `GET /api/auth/me` | Return current authenticated user |
| **Auth** | `PATCH /api/auth/me` | Update display name, `rankingOptIn`, and public nickname (`publicName`) |
| **Auth** | `DELETE /api/auth/me` | Permanently delete account & cascade-erase all user records (GDPR / Decree 13/2023/NĐ-CP) |
| **Cloud Sync** | `GET /api/data` | Fetch all synced keys for current user |
| **Cloud Sync** | `GET /PUT /DELETE /api/data/{key}` | Per-user KV sync (`settings`, `countdownEvents`, `countdownActive`, `pomoTasks`, `pomoTaskActive`, `pomoSessions`, `pomoTaskDoneLog`, `pomoDone`, `pomoCycle`) |
| **Reports** | `POST /api/reports/sessions` | Sync single or batch Pomodoro sessions with server-side anti-cheat validation |
| **Reports** | `DELETE /api/reports/sessions/{id}` | Delete a session and recompute daily stats |
| **Reports** | `GET /api/reports/summary?type=week\|month\|year` | Aggregated KPIs, buckets, streak, and task breakdown |
| **Reports** | `GET /api/reports/export?type=week\|month\|year\|all` | Download RFC-4180 CSV with UTF-8 BOM |
| **Ranking** | `GET /api/ranking?period=week\|month\|year&limit=50` | Public opt-in leaderboard + `myRank` (never exposes email) |

## Security & Compliance Highlights

- **Google ID Token Verification:** Server verifies signature, `aud`, `iss`, `exp`, and `email_verified` via `google-auth`.
- **Token Hygiene:** Short-lived JWT Access Token (20m, in-memory on client); opaque Refresh Token stored as SHA-256 hash in DB with `HttpOnly` cookie, rotation on every refresh, and full token-family revocation on reuse.
- **Anti-IDOR & Payload Safeguards:** All `/api/data/{key}` and `/api/reports/*` queries are strictly scoped by authenticated `current_user.id`; allowlisted keys only; 1 MB payload cap (`413`); embedded `data:image/` base64 blobs rejected (`400`).
- **Anti-Cheat Ranking:** Enforces `60s <= duration <= 10800s`, wall-clock elapsed duration check, no future timestamps, non-overlapping focus intervals, idempotent session IDs, and 24h/day maximum focus cap.
- **Privacy & Legal:** Opt-in ranking (`ranking_opt_in = false` by default) with nickname-only display, public Privacy Policy & Terms of Service modal, and one-click cascading account deletion (`DELETE /api/auth/me`).

## Testing & Linting

```bash
cd backend
.venv/bin/pytest -v
.venv/bin/ruff check app tests alembic
```
