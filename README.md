# Sweety – Blood Glucose Tracker

Sweety is a full-stack web application that will allow diabetes patients to securely record up to four blood glucose readings per day and view daily, month-to-date, and previous-month reports.

This repository is being built incrementally. **Phase 04 (glucose readings CRUD, business validation, and user-level authorization)** is currently implemented.

## Technology Stack

**Implemented (Phases 01–04)**
- **Frontend:** React.js (Vite, JSX), Tailwind CSS v4, React Router, Axios (temporary health-check landing page only)
- **Backend:** Node.js, Express.js, dotenv, CORS, Helmet, `express-rate-limit`
- **Database:** PostgreSQL using the `pg` library (parameterized SQL queries)
- **Authentication:** `bcrypt` (12 salt rounds) and `jsonwebtoken` (HS256)
- **Backend Testing:** Jest, Supertest

**Planned for upcoming phases**
- **Reports API:** daily, month-to-date, and previous-month aggregations
- **Frontend Screens:** Login, registration, dashboard, reading forms, reports, charts (Recharts)
- **Frontend Testing:** Vitest and React Testing Library

## Project Structure

```text
sweety-glucose-tracker/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   └── HomePage.jsx
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   └── healthService.js
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── database/
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql
│   │   ├── migrate.js
│   │   └── seed.js
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── constants/
│   │   │   └── readingSlots.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── healthController.js
│   │   │   └── readingController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   ├── notFound.js
│   │   │   ├── rateLimiter.js
│   │   │   └── requireAuth.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── healthRoutes.js
│   │   │   └── readingRoutes.js
│   │   ├── services/
│   │   │   ├── authService.js
│   │   │   └── readingService.js
│   │   ├── utils/
│   │   │   ├── dateUtils.js
│   │   │   ├── jwt.js
│   │   │   └── readingConstants.js
│   │   ├── validators/
│   │   │   ├── authValidator.js
│   │   │   └── readingValidator.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── auth.test.js
│   │   ├── database.test.js
│   │   ├── health.test.js
│   │   ├── readings.test.js
│   │   └── testDb.js
│   ├── .env.example
│   └── package.json
├── screenshots/
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- PostgreSQL 13 or newer

## Initial Installation

```bash
cd server
npm install

cd ../client
npm install
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm.ps1`.

## PostgreSQL Setup & Environment

Create the development and test databases:

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env` (real `.env` files are ignored by Git):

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

Generate a secure `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The backend refuses to start if `JWT_SECRET` is missing, shorter than 32 characters, or uses a placeholder value.

## Supported Time Slots

| Internal `slot` value | User-facing label | Chronological order |
| --- | --- | --- |
| `morning_fasting` | Morning (fasting) | 1 |
| `after_breakfast` | After breakfast | 2 |
| `after_lunch` | After lunch | 3 |
| `after_dinner` | After dinner | 4 |

All definitions, labels, and SQL ordering expressions live in `server/src/constants/readingSlots.js`.

## Readings API Endpoints (Protected)

Every `/api/readings` endpoint requires `Authorization: Bearer <token>`, sets `Cache-Control: no-store`, and scopes all SQL queries strictly to `req.user.id`.

### `POST /api/readings`

Request:
```json
{
  "date": "2026-12-24",
  "slot": "morning_fasting",
  "value": 112
}
```

Response (`201 Created`):
```json
{
  "message": "Reading added successfully.",
  "reading": {
    "id": "reading-uuid",
    "date": "2026-12-24",
    "slot": "morning_fasting",
    "value": 112,
    "createdAt": "2026-12-24T06:30:00.000Z",
    "updatedAt": "2026-12-24T06:30:00.000Z"
  }
}
```

### `GET /api/readings`

Optional query parameters:
- `date=YYYY-MM-DD`
- `startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` (inclusive; cannot be combined with `date`)

Sorted by `reading_date DESC`, then chronological slot order (`morning_fasting` → `after_breakfast` → `after_lunch` → `after_dinner`).

Response (`200 OK`):
```json
{
  "readings": [],
  "count": 0
}
```

### `GET /api/readings/:id`

Response (`200 OK`): `{ "reading": { ... } }`  
Errors: `400` (`Invalid reading ID.`), `404` (`Reading not found.` for missing or other users' readings).

### `PUT /api/readings/:id`

Full-update semantics: `date`, `slot`, and `value` are all required. Never modifies `id`, `user_id`, or `created_at`; refreshes `updated_at` using PostgreSQL `NOW()`.

Response (`200 OK`): `{ "message": "Reading updated successfully.", "reading": { ... } }`

### `DELETE /api/readings/:id`

Response (`200 OK`): `{ "message": "Reading deleted successfully." }`

## Validation Rules & Conflict Precedence

- **Glucose value (`value`):** required JSON finite integer between `40` and `600` inclusive (no string/boolean coercion, no rounding). The future frontend must convert valid numeric form inputs to a JSON number before submitting.
  - Missing: `Please enter a glucose value.`
  - Invalid: `Value must be between 40 and 600 mg/dl.`
- **Date (`date`):** required exact `YYYY-MM-DD` real calendar date (leap-year aware), not later than today in `APP_TIMEZONE` (`Asia/Kolkata` default). `pg` returns `DATE` (OID `1082`) as raw `YYYY-MM-DD` strings to avoid UTC shifts.
  - Missing: `Please select a date.`
  - Invalid: `Please enter a valid date.`
  - Future: `Date cannot be in the future.`
- **Slot (`slot`):** required exact match to one of the four allowed identifiers.
  - Missing: `Please select a time slot.`
  - Invalid: `Please select a valid time slot.`
- **Unexpected fields:** rejected with `400` (clients cannot supply `userId`, `user_id`, `id`, or timestamps).
- **Daily capacity & duplicate constraint (`409 Conflict`):**
  - PostgreSQL enforces `CHECK (slot IN (...))` and `UNIQUE (user_id, reading_date, slot)`, guaranteeing at most four readings per user per day even under concurrent requests.
  - **Conflict-message precedence:** when a target date already has four readings (excluding the current reading during edits), the API returns `"You can add only 4 readings per day."` even if the chosen slot is also occupied. On a date with fewer than four readings, a duplicate slot returns `"You already have a/an <Slot Label> reading for this date."` (e.g., `"You already have an After lunch reading for this date."`).
  - Race conditions that hit PostgreSQL `23505` (`uq_readings_user_date_slot`) re-query committed state to return the matching friendly `409` message.

## Authentication API Summary

All auth responses set `Cache-Control: no-store` and never return `password_hash`:
- `POST /api/auth/register` (`5 / 1 hr` rate limit) → `201`, no auto-login
- `POST /api/auth/login` (`10 / 15 min` rate limit) → `200`, returns HS256 JWT (`sub`: UUID only) + safe user profile
- `GET /api/auth/me` (protected) → `200`, current user profile

Passwords require `8`+ chars and `≤ 72` UTF-8 bytes, hashed with `bcrypt` (12 rounds). Planned frontend auth will store the Bearer token in memory only (cleared on logout; refresh requires re-login).

## Database & Demo Commands

Run from `server/`:

```bash
npm run db:check     # verify PostgreSQL connectivity (SELECT 1)
npm run db:migrate   # apply pending SQL migrations transactionally
npm run db:seed      # insert local demo user and synthetic readings (non-production only)
```

Local demo credentials (`demo@sweety.example` / `SweetyDemo@123`) are for local demonstration only.

## Running the Application

```bash
# Backend (http://localhost:5000)
cd server
npm run dev       # development mode (node --watch)
npm start         # production mode

# Frontend (http://localhost:3000)
cd client
npm run dev       # Vite dev server
npm run build     # production build
```

## Health-Check Endpoints

- `GET /api/health` → `200 OK`: `{ "status": "ok", "service": "sweety-api" }`
- `GET /api/health/db` → `200 OK`: `{ "status": "ok", "database": "connected" }` (or `503` if unavailable)

## Running Tests

Run from `server/`:

```bash
npm test              # app health tests (no DB or real JWT_SECRET required)
npm run test:db       # PostgreSQL schema constraint tests (sweety_test only)
npm run test:auth     # authentication integration tests (sweety_test only)
npm run test:readings # readings CRUD & authorization tests (sweety_test only)
```

All database-dependent suites reuse `server/tests/testDb.js`, which refuses to run against any database other than `sweety_test` or matching `DATABASE_URL`.

## Assumptions and Limitations

- **Unpaginated list endpoint:** `GET /api/readings` currently returns all matching readings for the authenticated user without pagination (planned as an optional later enhancement).
- **Timezone:** `APP_TIMEZONE` defaults to `Asia/Kolkata` and governs "today" for future-date validation.
- **HTTPS required in production** to protect credentials and tokens in transit.
- **Stateless JWT logout:** no refresh tokens or server-side token blacklist in this scope.
- **No regulatory compliance claim:** this project is a technical assessment demo.

## Current Implementation Status

**Completed (Phases 01–04)**
- Separated `client/` and `server/` structure, Express app/server split, Helmet, origin-scoped CORS, `10kb` JSON body limit, centralized 404/error middleware
- PostgreSQL pool (`pg`), raw `DATE` string parser, migrations (`db:migrate`), idempotent demo seed (`db:seed`), `db:check`
- `GET /api/health` and `GET /api/health/db`
- Auth API (`register`, `login`, `me`), `requireAuth` middleware, HS256 JWT helper, `bcrypt` hashing, rate limiting, startup `JWT_SECRET` validation
- Readings CRUD API (`POST`, `GET`, `GET /:id`, `PUT /:id`, `DELETE /:id`) with strict ownership isolation, calendar/timezone validation, slot ordering, and 4-per-day/duplicate conflict handling
- Tests: `health.test.js`, `database.test.js`, `auth.test.js`, `readings.test.js`
- React + Vite + Tailwind CSS v4 baseline with temporary health-check landing page

**Not yet implemented**
- Daily, month-to-date, and previous-month report APIs and charts
- Frontend login, registration, dashboard, reading forms, and report screens
- Frontend test suite (Vitest and React Testing Library)
