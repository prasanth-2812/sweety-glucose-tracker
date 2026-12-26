# Sweety – Blood Glucose Tracker

Sweety is a full-stack web application that will allow diabetes patients to securely record up to four blood glucose readings per day and view daily, month-to-date, and previous-month reports.

This repository is being built incrementally. **Phase 03 (secure user authentication and authorization API)** is currently implemented.

## Technology Stack

**Implemented (Phases 01–03)**
- **Frontend:** React.js (Vite, JSX), Tailwind CSS v4, React Router, Axios (temporary health-check landing page only)
- **Backend:** Node.js, Express.js, dotenv, CORS, Helmet, `express-rate-limit`
- **Database:** PostgreSQL using the `pg` library (parameterized SQL queries)
- **Authentication:** `bcrypt` (12 salt rounds) and `jsonwebtoken` (HS256)
- **Backend Testing:** Jest, Supertest

**Planned for upcoming phases**
- **Readings & Reports API:** CRUD routes, validation, daily/MTD/previous-month reports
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
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   └── healthController.js
│   │   ├── middleware/
│   │   │   ├── errorHandler.js
│   │   │   ├── notFound.js
│   │   │   ├── rateLimiter.js
│   │   │   └── requireAuth.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   └── healthRoutes.js
│   │   ├── services/
│   │   │   └── authService.js
│   │   ├── utils/
│   │   │   ├── dateUtils.js
│   │   │   ├── jwt.js
│   │   │   └── readingConstants.js
│   │   ├── validators/
│   │   │   └── authValidator.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── auth.test.js
│   │   ├── database.test.js
│   │   ├── health.test.js
│   │   └── testDb.js
│   ├── .env.example
│   └── package.json
├── screenshots/
├── .gitignore
└── README.md
```

## Prerequisites

- Node.js 20 or newer (uses `node --watch` for backend development mode)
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

## PostgreSQL Database Setup

Create the development database (`sweety`) and dedicated test database (`sweety_test`):

```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

## Environment Configuration

Copy the example environment files and update values locally (real `.env` files are ignored by Git):

**Backend (`server/.env.example` -> `server/.env`)**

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

**Generating a secure `JWT_SECRET`**

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The backend refuses to start the HTTP server (`server/src/server.js`) if `JWT_SECRET` is missing, shorter than 32 characters, or uses a placeholder value.

**Frontend (`client/.env.example` -> `client/.env`)**

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

> **Note on `APP_TIMEZONE`:** `Asia/Kolkata` is a provisional configurable default for calendar-date boundaries. `server/src/config/db.js` configures `pg` to return PostgreSQL `DATE` values (OID `1082`) as raw `YYYY-MM-DD` strings to avoid accidental UTC shifts.

## Authentication Architecture

- **Controllers (`authController.js`)**: handle HTTP requests, status codes, `Cache-Control: no-store`, and responses.
- **Validators (`authValidator.js`)**: validate registration and login inputs before touching the database.
- **Services (`authService.js`)**: hash/verify passwords with `bcrypt`, execute parameterized SQL queries, enforce unique-email conflict handling (`23505` -> `409`), and issue JWTs.
- **JWT Helper (`utils/jwt.js`)**: signs and verifies HS256 tokens with consistent issuer (`sweety-api`), audience (`sweety-client`), expiration (`JWT_EXPIRES_IN`), and UUID `sub` claim only (no passwords, hashes, or medical data in token payloads).
- **Middleware (`requireAuth.js`)**: reads `Authorization: Bearer <token>`, verifies signature/algorithm/issuer/audience/expiration/UUID `sub`, and attaches `req.user = { id }`.
- **Rate Limiting (`rateLimiter.js`)**: protects login (`10` attempts / `15 min` per IP) and registration (`5` attempts / `1 hour` per IP), returning HTTP `429` when exceeded.

### Password Validation & Hashing

- Minimum `8` characters, maximum `72` UTF-8 bytes (`bcrypt` ignores bytes beyond 72).
- Passwords are **never** trimmed, lowercased, or logged.
- Passwords are hashed with `bcrypt` using **12 salt rounds**.
- Unknown-email logins perform a dummy `bcrypt.compare` against a lazily generated 12-round hash and return the exact same `401` message as an incorrect password.

### Planned Frontend Token Handling

In future frontend phases, the short-lived Bearer token will be kept **in application memory only** and cleared on logout (no `localStorage` persistence). Refreshing the browser will require logging in again under this approach. Refresh tokens and server-side token blacklists are intentionally omitted for this assessment scope.

## Authentication API Endpoints

All authentication responses set `Cache-Control: no-store` and never include `password_hash`.

### `POST /api/auth/register`

Creates a new account (does **not** auto-login).

Request:
```json
{
  "name": "Example User",
  "email": "user@example.com",
  "password": "Example@123"
}
```

Response (`201 Created`):
```json
{
  "message": "Account created successfully.",
  "user": {
    "id": "generated-user-uuid",
    "name": "Example User",
    "email": "user@example.com"
  }
}
```

Errors: `400` (validation error, with field details), `409` (`An account with this email already exists.`), `429` (rate limit exceeded).

### `POST /api/auth/login`

Request:
```json
{
  "email": "user@example.com",
  "password": "Example@123"
}
```

Response (`200 OK`):
```json
{
  "message": "Login successful.",
  "token": "signed-jwt-token",
  "user": {
    "id": "user-uuid",
    "name": "Example User",
    "email": "user@example.com"
  }
}
```

Errors: `400` (validation error), `401` (`Invalid email or password.`), `429` (rate limit exceeded).

### `GET /api/auth/me` (Protected)

Header: `Authorization: Bearer <token>`

Response (`200 OK`):
```json
{
  "user": {
    "id": "user-uuid",
    "name": "Example User",
    "email": "user@example.com",
    "createdAt": "2026-12-24T12:00:17.509Z"
  }
}
```

Errors: `401` (missing, malformed, expired, invalid token, or deleted user).

## Database Schema & Commands

See `server/database/migrations/001_initial_schema.sql` for the `users` and `readings` schema (`users.id` → `readings.user_id` with `ON DELETE CASCADE`, `CHECK` constraints for glucose `40`–`600` and the four valid slots, and `UNIQUE (user_id, reading_date, slot)`).

Run from `server/`:

```bash
npm run db:check     # verify PostgreSQL connectivity (SELECT 1)
npm run db:migrate   # apply pending SQL migrations transactionally
npm run db:seed      # insert local demo user and synthetic readings (non-production only)
```

### Demo Credentials (Local Development Only)

- **Name:** Sweety Demo
- **Email:** `demo@sweety.example`
- **Password:** `SweetyDemo@123`

> For local demonstration only. Do not use in production or treat synthetic readings as medical advice. The seed script refuses to run when `NODE_ENV=production`.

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
npm test          # app health tests (no DB or real JWT_SECRET required)
npm run test:db   # PostgreSQL schema constraint tests (sweety_test only)
npm run test:auth # auth & JWT integration tests (sweety_test only)
```

Both `test:db` and `test:auth` share `server/tests/testDb.js`, which refuses to run against any database other than `sweety_test` or matching `DATABASE_URL`.

## Security Assumptions and Limitations

- **HTTPS required in production** to protect credentials and Bearer tokens in transit.
- **Stateless JWT logout:** client-side logout discards the token in memory; an already-issued JWT remains valid until expiration (`JWT_EXPIRES_IN`) because there is no server-side revocation list or refresh-token flow in this scope.
- **In-memory rate limiting:** `express-rate-limit` uses the default memory store (suitable for a single server process). `trust proxy` is intentionally left disabled until deployment behind a known reverse proxy.
- **No regulatory compliance claim:** this project is a technical assessment demo and does not claim HIPAA, GDPR, or clinical/medical device compliance.
- **JSON body limit:** request bodies are capped at `10kb`.

## Current Implementation Status

**Completed (Phases 01–03)**
- Separated `client/` and `server/` structure, Express app/server split, Helmet, origin-scoped CORS, JSON size limit (`10kb`), centralized 404/error middleware
- PostgreSQL pool (`pg`), `DATE` string parser, migrations (`db:migrate`), idempotent timezone-aware demo seed (`db:seed`), `db:check`
- `GET /api/health` and `GET /api/health/db`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `requireAuth` middleware, HS256 JWT helper, `bcrypt` hashing (12 rounds), rate limiting, startup `JWT_SECRET` validation
- Tests: `health.test.js`, `database.test.js`, and `auth.test.js`
- React + Vite + Tailwind CSS v4 baseline with temporary health-check landing page

**Not yet implemented**
- Blood glucose reading CRUD APIs and `APP_TIMEZONE` future-date validation
- Daily, month-to-date, and previous-month report APIs and charts
- Frontend login, registration, dashboard, reading forms, and report screens
- Frontend test suite (Vitest and React Testing Library)
