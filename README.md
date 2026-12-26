# Sweety – Blood Glucose Tracker

*Small readings. Better understanding.*

Sweety is a full-stack web application that enables diabetes patients to securely record up to four blood glucose readings per day and review daily, month-to-date, and previous-month reports.

Built as a Junior Full Stack Developer technical assessment project for Kenpath.

## Implemented Features

### Core Assignment Features
- **Secure Authentication:** User registration, login, and protected routes using `bcrypt` (12 salt rounds) and `HS256` JWTs (`sub`: user UUID only, issuer/audience verification, expiration).
- **Daily Glucose Readings CRUD:** Create, list, view, edit, and delete readings scoped strictly to the authenticated user.
- **Business Validation & Constraints:**
  - Whole-number glucose values between `40` and `600` mg/dL (no coercion or decimal rounding).
  - Real non-future calendar dates evaluated in `APP_TIMEZONE` (`Asia/Kolkata` default).
  - Four fixed chronological slots: `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.
  - Maximum of 4 readings per user per day enforced at both application and PostgreSQL constraint levels (`CHECK` + `UNIQUE (user_id, reading_date, slot)`).
  - Friendly `409 Conflict` precedence (daily limit message prioritized when a day already has 4 readings; slot-specific message otherwise).
- **Reports:** Daily (with all 4 slots), month-to-date, and full previous-month summaries using PostgreSQL aggregates (`MAX`, `MIN`, `ROUND(AVG, 1)`, `COUNT`) across all individual readings.
- **Responsive Healthcare UI:** Login, Registration, Dashboard (progress bar + 4 slot cards), Readings History (date & date-range filters), Reports, reusable Add/Edit modal, Delete confirmation dialog, and Not-Found page.

### Bonus Features Implemented
- **Optional Pagination:** `GET /api/readings?page=1&limit=20` (default `limit=20`, max `100`, backward-compatible unpaginated mode when omitted) integrated into the Readings History page with Previous/Next controls and page reset on filter changes.
- **Glucose Trend Line Chart:** Responsive Recharts chart on the Reports page for Month-to-date and Previous-month views showing daily average glucose values (`mg/dL`) with gaps on dates without readings (never plotted as `0`).
- **Frontend Test Suite:** Vitest + React Testing Library tests covering auth validation, login/protected routes, reading form validation/errors/submission, report empty states, and delete confirmation dialogs.
- **Docker Compose Configuration:** Optional containerized setup (`db`, `server`, `client` with PostgreSQL persistent volume, health checks, and nginx SPA serving). *Note: runtime execution was not verified on the author's machine because the Docker Desktop daemon was not running; `docker compose config` syntax validation passed.*

## Technology Stack

- **Frontend:** React 19 (Vite 8, JSX), Tailwind CSS v4, React Router 7, Axios, `lucide-react`, Recharts
- **Backend:** Node.js, Express 5, `pg`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `dotenv`, `express-rate-limit`
- **Database:** PostgreSQL
- **Testing:** Jest & Supertest (backend), Vitest & React Testing Library (frontend)
- **Containerization:** Docker & Docker Compose (optional)

## Architecture

```mermaid
flowchart LR
  User["Browser (React + Vite + Tailwind v4)"] -->|HTTP JSON + Bearer JWT in memory| API["Express API (:5000)"]
  API --> Auth["requireAuth + Rate Limiters + Validators"]
  Auth --> Services["Auth / Reading / Report Services"]
  Services -->|Parameterized SQL via pg Pool| DB[("PostgreSQL (sweety)")]
```

## Project Structure

```text
sweety-glucose-tracker/
├── client/
│   ├── src/
│   │   ├── components/       # Button, InputField, StatCard, ReadingForm, ConfirmDialog, GlucoseTrendChart, etc.
│   │   ├── constants/        # Slot identifiers, labels, glucose bounds
│   │   ├── context/          # In-memory AuthContext
│   │   ├── layouts/          # AppLayout, Sidebar, Header
│   │   ├── pages/            # Login, Register, Dashboard, Readings, Reports, NotFound
│   │   ├── services/         # Axios instance + auth/reading/report API wrappers
│   │   ├── test/             # Vitest setup + component tests
│   │   └── utils/            # Timezone date helpers & formatters
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── database/
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql
│   │   ├── migrate.js
│   │   └── seed.js
│   ├── src/
│   │   ├── config/           # env.js, db.js
│   │   ├── constants/        # readingSlots.js
│   │   ├── controllers/      # health, auth, reading, report
│   │   ├── middleware/       # requireAuth, rateLimiter, notFound, errorHandler
│   │   ├── routes/           # health, auth, reading, report
│   │   ├── services/         # auth, reading, report
│   │   ├── utils/            # dateUtils, jwt, readingConstants
│   │   ├── validators/       # auth, reading, report
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/                # health, database, auth, readings, reports, testDb helper
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── screenshots/
├── compose.yaml
├── .gitignore
└── README.md
```

## Prerequisites

- **Local setup:** Node.js 20+, npm 10+, PostgreSQL 13+
- **Optional Docker setup:** Docker Desktop with Docker Compose v2+

## PostgreSQL Setup

Create the development and test databases:

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

## Environment Configuration

Copy the example files and fill in your local values (real `.env` files are excluded from Git):

**Backend (`server/.env.example` → `server/.env`)**
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/sweety
TEST_DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/sweety_test
JWT_SECRET=replace_with_a_secure_random_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:3000
APP_TIMEZONE=Asia/Kolkata
```

Generate a cryptographically secure `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The backend refuses to start if `JWT_SECRET` is missing, shorter than 32 characters, or uses a placeholder value.

**Frontend (`client/.env.example` → `client/.env`)**
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

## Database Migrations & Demo Seed

Run from `server/`:

```bash
npm install
npm run db:check     # verify PostgreSQL connectivity (SELECT 1)
npm run db:migrate   # apply SQL migrations transactionally (repeatable)
npm run db:seed      # insert demo user + synthetic readings (non-production only)
```

*(On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.)*

## Running Locally (Without Docker)

```bash
# Terminal 1 — Backend (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:3000)
cd client
npm install
npm run dev
```

## Running with Docker Compose (Optional)

Set required secrets in your shell (or a local untracked `.env` next to `compose.yaml`), then start:

```bash
export POSTGRES_PASSWORD="your_strong_local_password"
export JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
docker compose up --build
```

The backend container runs `node database/migrate.js && node src/server.js` after PostgreSQL passes its health check. Demo seeding is intentionally manual (only for non-production environments):

```bash
docker compose exec -e NODE_ENV=development server node database/seed.js
```

> **Note:** On the author's environment, `docker compose config` syntax validation passed, while container runtime startup was not tested because the Docker Desktop daemon was not running.

## Demo Login Credentials (Local Testing Only)

- **Email:** `demo@sweety.example`
- **Password:** `SweetyDemo@123`

The demo seed creates 155 synthetic readings spanning the previous and current calendar months (including 4-reading days, partial days, and empty days). Do not use demo credentials in production or treat synthetic values as medical advice.

## API Endpoint Reference

### Health
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | App liveness (`{ status: "ok", service: "sweety-api" }`) |
| `GET` | `/api/health/db` | Public | PostgreSQL connectivity (`200` connected / `503` unavailable) |

### Authentication (`Cache-Control: no-store`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public (`5/hr` limit) | Create account (`201`, no auto-login) |
| `POST` | `/api/auth/login` | Public (`10/15m` limit) | Return HS256 JWT + safe user profile (`200`) |
| `GET` | `/api/auth/me` | Bearer JWT | Return current authenticated user (`200`) |

### Readings (All JWT-Protected, `Cache-Control: no-store`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/readings` | Create reading (`date`, `slot`, integer `value` `40–600`) |
| `GET` | `/api/readings` | List user readings (optional `?date=`, `?startDate=&endDate=`, `?page=&limit=`) |
| `GET` | `/api/readings/:id` | Fetch single owned reading (`404` if missing or owned by another user) |
| `PUT` | `/api/readings/:id` | Full update (refreshes `updated_at`, preserves `created_at`) |
| `DELETE` | `/api/readings/:id` | Delete owned reading (`DELETE ... RETURNING`) |

When `page` or `limit` is passed (`page ≥ 1`, `limit 1–100`, default `20`), the response includes:
```json
{
  "readings": [],
  "count": 0,
  "pagination": { "page": 1, "limit": 20, "totalCount": 0, "totalPages": 0 }
}
```
Requests without `page` or `limit` continue returning `{ readings, count }`.

### Reports (All JWT-Protected, `Cache-Control: no-store`)
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/reports/daily?date=YYYY-MM-DD` | Summary + all 4 slots in chronological order (`null` if missing) |
| `GET` | `/api/reports/month-to-date?date=YYYY-MM-DD` | Summary (1st of month through `date`) + `dailySeries` |
| `GET` | `/api/reports/monthly?date=YYYY-MM-DD` | Full previous month summary (handles Jan→Dec & leap years) + `dailySeries` |

Averages are calculated in PostgreSQL across **all individual readings** (`ROUND(AVG(value), 1)`). Missing dates in `dailySeries` have `average: null` so charts render gaps rather than zeros. Empty reports return `200` with `{ highest: null, lowest: null, average: null, count: 0 }`.

## Testing & Build Results

**Backend (`cd server`)**
```bash
npm test              # health.test.js      → 2 / 2 passed (no DB or real JWT_SECRET needed)
npm run test:db       # database.test.js    → 11 / 11 passed (sweety_test)
npm run test:auth     # auth.test.js        → 20 / 20 passed (sweety_test)
npm run test:readings # readings.test.js    → 19 / 19 passed (sweety_test, includes pagination)
npm run test:reports  # reports.test.js     → 6 / 6 passed (sweety_test, includes dailySeries)
```

**Frontend (`cd client`)**
```bash
npm run test:run      # Vitest + RTL        → 11 / 11 passed (3 test files)
npm test              # Vitest watch mode
npm run build         # Vite production build succeeded
```

**Total:** **69 / 69 tests passing** (58 backend + 11 frontend).

## Screenshots

Automated browser capture was blocked because Chrome remote debugging (`DevToolsActivePort`) was not enabled in this environment. No placeholder images were added. Capture the following screenshots locally in `screenshots/` using `demo@sweety.example`:
- [ ] `login.png` — Login page (`/login`)
- [ ] `register.png` — Registration page (`/register`)
- [ ] `dashboard.png` — Desktop dashboard (`/dashboard`)
- [ ] `add-reading.png` — Add reading modal open
- [ ] `readings-history.png` — Readings history with pagination (`/readings`)
- [ ] `reports-chart.png` — Reports page showing trend chart (`/reports`)
- [ ] `mobile-dashboard.png` — Dashboard at `390×844` mobile viewport

## Assumptions and Known Limitations

- **In-memory JWT storage:** tokens are kept strictly in React memory (`AuthContext` + Axios) and never in `localStorage`. **Refreshing the browser requires logging in again.**
- **Stateless JWT logout:** client logout discards the token; already-issued JWTs remain valid until `JWT_EXPIRES_IN` expires (no server-side revocation list or refresh tokens).
- **Timezone:** `APP_TIMEZONE` defaults to `Asia/Kolkata` and governs "today" for future-date validation and default report dates.
- **No medical classification:** readings are displayed objectively in `mg/dL` without clinical status labels or medical advice.
- **Intentionally excluded:** Redis caching, BullMQ background jobs, and doctor roles are omitted to avoid unnecessary complexity for this assessment.
- **Security notices:** HTTPS is required in production. `trust proxy` is disabled until deployed behind a known reverse proxy. `express-rate-limit` uses an in-memory store (single-process). Backend `npm audit --omit=dev` and client `npm audit` report `0` vulnerabilities; backend dev dependencies have `18 moderate` advisories in Jest's transitive dependency chain.
- **Not a compliance claim:** this is a technical assessment demonstration and does not claim HIPAA, GDPR, or clinical regulatory compliance.

## Future Improvements

- Refresh-token rotation with `HttpOnly` cookies (so browser reloads stay signed in securely).
- CSV/PDF export for monthly reports.
- Code-splitting Recharts to reduce initial JS bundle size.
- Shared rate-limit store (e.g., Redis) when scaling horizontally behind a reverse proxy.
- Automated Playwright end-to-end tests in CI.
