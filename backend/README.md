# Backend (Python) — not built yet

This folder is reserved for the backend. The frontend currently stores data in the browser (localStorage) and runs on its own.

## Suggestions

- **Framework:** FastAPI. It generates API docs (Swagger) at `/docs`, which the frontend can use as the reference for integration.
- **Structure:**
  ```
  backend/
  ├─ app/
  │  ├─ main.py          creates the FastAPI app, CORS, mounts routers
  │  ├─ routers/         API groups (data, auth…)
  │  ├─ models/          data tables
  │  └─ schemas/         input/output types (Pydantic)
  ├─ tests/
  ├─ pyproject.toml      (or requirements.txt)
  └─ .env.example
  ```
- **Run locally** on port 8000: `uvicorn app.main:app --reload --port 8000`. The frontend's `npm run dev` then proxies `/api` requests here.

## API the frontend expects

The frontend already has an API layer in `frontend/src/data/adapters/http.js`. Enable it with `VITE_DATA_SOURCE=http`. The first version only needs to store and read by key:

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/data/{key}` | returns the stored JSON, `404` if none |
| `PUT` | `/api/data/{key}` | stores the JSON in the body |
| `DELETE` | `/api/data/{key}` | deletes it |

`key`: `settings`, `countdownEvents`, `countdownActive`, `pomoTasks`, `pomoTaskActive`.

**Data:**
- Events have the shape `{ id, emoji, name, date, time?, end?, endDate?, createdAt, updatedAt }`.
- Tasks have the shape `{ id, name, est, act, done, createdAt, updatedAt }`.
- New records use a UUID as `id`; older records may use a number.

**Auth:** once accounts exist, the frontend sends the token in the `Authorization: Bearer …` header (`setToken()` in `frontend/src/core/api.js`).

**Lunar calendar and holidays:** if the backend needs to compute these (for example, to send holiday reminders), use the tests in `frontend/tests/lunar.test.js` and `holidays.test.js` as reference data for the Python version.
