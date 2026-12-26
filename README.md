# Sweety – Blood Glucose Tracker

*Small readings. Better understanding.*

Sweety is a full-stack web application that enables diabetes patients to securely record up to four blood glucose readings per day and review daily, month-to-date, and previous-month reports.

**Phases 01–07 are complete**, covering all mandatory backend, database, authentication, reporting, and frontend UI requirements.

## Technology Stack

- **Frontend:** React.js (Vite, JSX), Tailwind CSS v4, React Router, Axios, `lucide-react`
- **Backend:** Node.js, Express.js, dotenv, CORS, Helmet, `express-rate-limit`
- **Database:** PostgreSQL using the `pg` library (parameterized SQL queries)
- **Authentication:** `bcrypt` (12 salt rounds) and `jsonwebtoken` (HS256)
- **Backend Testing:** Jest, Supertest

## Completed Functionality

- User registration, login, current-user endpoint, and JWT Bearer protection (`HS256`, issuer/audience validation, rate limiting)
- PostgreSQL `users` and `readings` schema with named constraints, repeatable migration runner, and idempotent demo seed script
- Readings CRUD API (`POST`, `GET`, `GET /:id`, `PUT /:id`, `DELETE /:id`) with strict user ownership, calendar/timezone validation, chronological slot ordering, and 4-per-day/duplicate conflict handling
- Reporting APIs (`daily`, `month-to-date`, `monthly`) using PostgreSQL aggregates across individual readings
- Complete responsive React frontend: Login, Registration, Dashboard, Readings History, Reports, reusable Add/Edit modal form, Delete confirmation dialog, and Not-Found page

## Frontend Routes

| Route | Access | Description |
| --- | --- | --- |
| `/login` | Public | Email/password login with demo credentials panel |
| `/register` | Public | Registration matching backend validation rules |
| `/dashboard` | Protected | Personalized greeting, date selector, daily summary, progress bar, 4 slot cards |
| `/readings` | Protected | Full history with single-date & range filters, edit/delete actions |
| `/reports` | Protected | Daily, month-to-date, and previous-month reports with reference-date selector |
| `/` | Redirect | Redirects to `/dashboard` (or `/login` when signed out) |

## Authentication & Token Behavior

- Passwords require at least `8` characters and at most `72` UTF-8 bytes, hashed with `bcrypt` (12 rounds).
- The React frontend keeps the short-lived Bearer JWT **in application memory only** (`AuthContext` + Axios module variable) and **never** writes tokens or passwords to `localStorage`.
- **Browser refresh requires logging in again** because memory state resets on reload.
- Logging out clears the token, user profile, and private view state immediately.
- Already-issued JWTs remain valid until `JWT_EXPIRES_IN` expires (no server-side revocation list or refresh-token flow in this scope).
- HTTP `401` responses on protected calls clear the session and redirect to `/login`; failed login/registration attempts do **not** trigger expired-session notices.

## Reporting APIs (JWT-Protected)

All report endpoints default `date` to today in `APP_TIMEZONE` (`Asia/Kolkata`) when omitted, reject invalid/future/repeated/unsupported query params (`400`), set `Cache-Control: no-store`, and filter strictly by `req.user.id`.

- **`GET /api/reports/daily?date=YYYY-MM-DD`** — selected date summary + all 4 daily slots in chronological order (`reading: null` for unrecorded slots).
- **`GET /api/reports/month-to-date?date=YYYY-MM-DD`** — 1st of selected date's month through selected date (inclusive).
- **`GET /api/reports/monthly?date=YYYY-MM-DD`** — entire previous calendar month relative to selected date (handles Jan→Dec rollover and leap years).

### Calculation Rules

Aggregates run directly in PostgreSQL across **all individual readings** (not averages of daily averages):
- `MAX(value)` → `highest`
- `MIN(value)` → `lowest`
- `ROUND(AVG(value), 1)` → `average` (displayed with exactly one decimal place in the UI)
- `COUNT(*)` → `count`

Empty periods return HTTP `200` with `{ highest: null, lowest: null, average: null, count: 0 }` and the requested date range. Missing values display as `—`, never `0`.

## Readings & Health API Summary

- `GET /api/health` → `{ status: "ok", service: "sweety-api" }`
- `GET /api/health/db` → `{ status: "ok", database: "connected" }` (or `503`)
- `POST /api/auth/register` (`5/hr` rate limit) | `POST /api/auth/login` (`10/15m` rate limit) | `GET /api/auth/me`
- `POST /api/readings` | `GET /api/readings` (`?date=` or `?startDate=&endDate=`) | `GET /api/readings/:id` | `PUT /api/readings/:id` | `DELETE /api/readings/:id`

Time slots: `morning_fasting` (`Morning (fasting)`), `after_breakfast` (`After breakfast`), `after_lunch` (`After lunch`), `after_dinner` (`After dinner`).

## Local Setup

1. Create PostgreSQL databases `sweety` and `sweety_test`.
2. Copy `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`. Replace `YOUR_PASSWORD` and generate a secure `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
3. Install dependencies, migrate, and seed:
   ```bash
   cd server
   npm install
   npm run db:migrate
   npm run db:seed

   cd ../client
   npm install
   ```
4. Start backend (`http://localhost:5000`) and frontend (`http://localhost:3000`):
   ```bash
   # Terminal 1
   cd server && npm run dev

   # Terminal 2
   cd client && npm run dev
   ```

*(On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm.ps1`.)*

### Demo Credentials (Local Testing Only)

- **Email:** `demo@sweety.example`
- **Password:** `SweetyDemo@123`

## Test Commands

Run from `server/`:

```bash
npm test              # health/app tests (no DB or real JWT_SECRET required)
npm run test:db       # PostgreSQL schema constraint tests (sweety_test)
npm run test:auth     # authentication & JWT tests (sweety_test)
npm run test:readings # readings CRUD & ownership tests (sweety_test)
npm run test:reports  # reporting & date-boundary tests (sweety_test)
```

Frontend build from `client/`:

```bash
npm run build
```

## Known Limitations

- **In-memory JWT:** refreshing the browser clears authentication and requires signing in again.
- **Unpaginated history:** `GET /api/readings` currently returns all matching readings for the authenticated user without pagination.
- **Charts deferred:** Recharts visualizations are not included in this phase.
- **No medical classification:** readings are displayed objectively in `mg/dL` without unsupported clinical status labels.
- **Single-process rate limiter:** `express-rate-limit` uses memory storage; `trust proxy` remains disabled until deployment behind a reverse proxy.
- **HTTPS required in production.**
- **No regulatory compliance claim:** this project is a technical assessment demo.
