# Sweety – Blood Glucose Tracker

*Small readings. Better understanding.*

Sweety is a full-stack web application that allows diabetes patients to securely record up to four blood glucose readings per day, view daily, month-to-date, and previous-month reports with trend charts, manage in-app reading reminders, and share read-only access with assigned doctors.

Built as a Junior Full Stack Developer technical assessment project for **Kenpath**.

> **Disclaimer:** This is a technical assessment project using synthetic data. It is **not** a clinically validated medical application and makes no regulatory compliance claims.

## Features Overview

### Mandatory Features (Implemented & Verified)
- **Authentication & Authorization:** Registration (patient-only), login, current user endpoint, `bcrypt` (12 salt rounds), `HS256` JWTs (`sub`: UUID only, issuer/audience/expiration checks), IP rate limiting, and `Cache-Control: no-store` on all private responses.
- **Glucose Readings CRUD:** Create, list, read, update, and delete readings scoped strictly to the authenticated user (`40–600` integer `mg/dL`, real non-future `APP_TIMEZONE` calendar dates, 4 chronological slots).
- **Database Integrity:** PostgreSQL `CHECK` and `UNIQUE (user_id, reading_date, slot)` constraints guarantee a maximum of 4 readings per user per day even under concurrent requests.
- **Reporting APIs:** Daily (with all 4 slots), month-to-date, and full previous-month summaries computed in PostgreSQL (`MAX`, `MIN`, `ROUND(AVG, 1)`, `COUNT`) across **all individual readings**.
- **Responsive Healthcare UI:** Login, Registration, Dashboard, Readings History, Reports, Add/Edit Modal, Delete Confirmation Dialog, Not-Found Page, verified across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`) with zero overflow.

### Optional / Bonus Features Status

| Optional Feature | Implementation | Verification Status |
| --- | --- | --- |
| Pagination (`GET /api/readings?page=&limit=`) | Backend + Readings History UI (`default=20`, `max=100`, backward-compatible) | Implemented & verified |
| Recharts Glucose Trend Chart | Responsive daily-average line chart on Reports & Doctor views (gaps on missing dates) | Implemented & verified (live screenshots captured) |
| Frontend Unit/Component Tests | Vitest + React Testing Library + `@testing-library/user-event` (`13` tests) | Implemented & verified |
| Docker Compose Support | `db`, `redis`, `server`, `worker`, `client` with health checks & volumes | **Implemented & live-verified** (all 5 containers built, healthy, migrations ran, frontend/backend integrated) |
| Redis Report Caching | Versioned O(1) cache keys per user + TTL + atomic `INCR` invalidation + graceful DB fallback (zero `KEYS` command) | **Implemented & live-verified** (`TTL: 300`, expiration, invalidation `ver1→ver2`, user isolation, & fallback tests) |
| BullMQ Background Reminders | Separate `worker.js`, retry/backoff, stable job IDs, DB deduplication, in-app notifications & preferences UI | **Implemented & live-verified** (real worker execution, dedup, reading-exists skip, & retry verified in Docker) |
| Doctor Role & Assigned Patients | RBAC (`patient` / `doctor`), read-only assigned-patient endpoints, search, patient reports & trend chart | Implemented, integration-tested (`5` tests), & browser-verified (screenshots captured) |

## Technology Stack

- **Frontend:** React 19 (Vite 8, JSX), Tailwind CSS v4, React Router 7, Axios, `lucide-react`, Recharts
- **Backend:** Node.js, Express 5, `pg`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `dotenv`, `express-rate-limit`
- **Database:** PostgreSQL (`users`, `readings`, `doctor_patients`, `reminder_preferences`, `notifications`, `schema_migrations`)
- **Caching & Jobs:** Redis (`ioredis`) & BullMQ (`bullmq`)
- **Testing:** Jest & Supertest (backend — `70` tests), Vitest & React Testing Library (frontend — `13` tests)
- **Containerization:** Docker & Docker Compose (optional)

## Architecture

```mermaid
flowchart LR
  User["Browser (React + Vite + Tailwind v4)"] -->|HTTP JSON + In-Memory Bearer JWT| API["Express API (:5000)"]
  API --> Guards["requireAuth / requireRole / Rate Limiters / Validators"]
  Guards --> Services["Auth / Reading / Report / Reminder / Doctor Services"]
  Services -->|Parameterized SQL via pg Pool| DB[("PostgreSQL")]
  Services <-->|Versioned Cache (TTL + INCR, DB fallback)| Redis[("Redis")]
  Worker["BullMQ Reminder Worker (src/worker.js)"] <-->|Job Queue (stable jobId, retries)| Redis
  Worker -->|Idempotent In-App Notifications| DB
```

## Redis Caching & BullMQ Reminder Design

### Report Caching (`server/src/services/reportCacheService.js`)
- Each user has an atomic version counter key: `sweety:report:ver:<userId>`.
- Reports cache under: `sweety:report:v<version>:<userId>:<reportType>:<date>` with `EX REPORT_CACHE_TTL` (default `300s`).
- Reading mutations (`POST`/`PUT`/`DELETE /api/readings`) call `INCR sweety:report:ver:<userId>` — **O(1)**, **no blocking `KEYS` command**, and prevents concurrent pre-mutation reads from writing stale data under the active version key.
- When `REDIS_ENABLED=false` or Redis throws/disconnects, reads fall back transparently to PostgreSQL and the app continues running.

### Background Reminders (`server/src/worker.js` + `server/src/services/reminderService.js`)
- Patients configure `enabled`, four `HH:MM` slot times, and IANA `timezone` at `/reminders`.
- Reminders are delivered **strictly as in-app notifications** (no fake email, SMS, or push delivery).
- The worker checks enabled preferences on a 60-second schedule, enqueues idempotent BullMQ jobs (stable IDs `reminder__<userId>__<date>__<slot>`, 3 attempts with exponential backoff), skips slots that already have a logged reading, and enforces `UNIQUE (user_id, notification_date, slot)` in PostgreSQL so duplicates are impossible.

## Role-Based Access Control (RBAC)

- Roles: `patient` (default for all existing users and all public signups) and `doctor` (provisioned only via controlled seed script/admin SQL).
- Public `POST /api/auth/register` rejects any client-supplied `role` field (`400`) to prevent role escalation.
- `requireRole('doctor')` verifies the live role from PostgreSQL on every `/api/doctor/*` request (`403` for patients).
- Doctors have **read-only** access strictly to explicitly assigned rows in `doctor_patients` (`404` for unassigned UUIDs, no write routes exposed).

## Local Setup

### Prerequisites
- Node.js 20+, npm 10+, PostgreSQL 13+
- Optional: Redis 7+ (for live report caching & BullMQ worker) and Docker Desktop

### 1. Database & Environment
Create databases `sweety` and `sweety_test`:
```sql
CREATE DATABASE sweety;
CREATE DATABASE sweety_test;
```

Copy `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`:
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/sweety
TEST_DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/sweety_test
JWT_SECRET=replace_with_a_secure_random_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:3000
APP_TIMEZONE=Asia/Kolkata
REDIS_ENABLED=false
REDIS_URL=redis://localhost:6379
REPORT_CACHE_TTL=300
REMINDER_QUEUE_NAME=sweety-reminders
```

Generate a secure `JWT_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 2. Install, Migrate & Seed
```bash
cd server
npm install
npm run db:migrate
npm run db:seed

cd ../client
npm install
```

### 3. Run Locally
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd server && npm run dev

# Terminal 2 — Frontend UI (http://localhost:3000)
cd client && npm run dev

# Terminal 3 (Optional, requires Redis + REDIS_ENABLED=true)
cd server && npm run worker
```

### 4. Docker Compose (Optional)
```bash
export POSTGRES_PASSWORD="your_strong_local_password"
export JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
docker compose up --build
```

Explicit demo seeding inside Docker (non-production only):
```bash
docker compose exec -e NODE_ENV=development server node database/seed.js
```

## Demo Accounts (Synthetic Data, Local Testing Only)

| Role | Name | Email | Password | Notes |
| --- | --- | --- | --- | --- |
| Patient | Sweety Demo | `demo@sweety.example` | `SweetyDemo@123` | 155 synthetic readings, assigned to demo doctor, 2 sample unread reminders |
| Patient | Arjun Mehta | `patient2@sweety.example` | `SweetyPatient@123` | 60 synthetic readings, assigned to demo doctor |
| Patient | Neha Kapoor | `unassigned@sweety.example` | `SweetyPatient@123` | 20 synthetic readings, **unassigned** (demonstrates `404` rejection) |
| Doctor | Dr. Maya Nair | `doctor@sweety.example` | `SweetyDoctor@123` | Read-only access to assigned patients only |

## API Endpoint Reference

- **Health:** `GET /api/health` | `GET /api/health/db`
- **Auth:** `POST /api/auth/register` (`5/hr` limit) | `POST /api/auth/login` (`10/15m` limit) | `GET /api/auth/me`
- **Readings (Patient/Owner, JWT):** `POST /api/readings` | `GET /api/readings` (`?date=`, `?startDate=&endDate=`, `?page=&limit=`) | `GET /api/readings/:id` | `PUT /api/readings/:id` | `DELETE /api/readings/:id`
- **Reports (JWT, cached):** `GET /api/reports/daily?date=` | `GET /api/reports/month-to-date?date=` | `GET /api/reports/monthly?date=`
- **Reminders & Notifications (JWT):** `GET /api/reminders/preferences` | `PUT /api/reminders/preferences` | `GET /api/notifications` | `PATCH /api/notifications/:id/read` | `PATCH /api/notifications/read-all`
- **Doctor Portal (JWT + `doctor` role, read-only, assigned patients only):** `GET /api/doctor/patients?search=` | `GET /api/doctor/patients/:patientId` | `GET /api/doctor/patients/:patientId/readings` | `GET /api/doctor/patients/:patientId/reports/{daily,month-to-date,monthly}`

## Automated Test Results (**83 / 83 Passing**)

```bash
# Backend (cd server) — 70 / 70 passed
npm test              # health.test.js + reportCache.test.js → 5 / 5 passed
npm run test:db       # database.test.js                     → 11 / 11 passed
npm run test:auth     # auth.test.js                         → 20 / 20 passed
npm run test:readings # readings.test.js                     → 19 / 19 passed
npm run test:reports  # reports.test.js                      → 6 / 6 passed
npm run test:cache    # reportCache.test.js                  → 3 / 3 passed (subset of npm test)
npm run test:reminders# reminders.test.js                    → 4 / 4 passed
npm run test:doctor   # doctor.test.js                       → 5 / 5 passed

# Frontend (cd client) — 13 / 13 passed
npm run test:run      # Vitest + React Testing Library       → 13 / 13 passed (4 files)
npm run build         # Vite production bundle               → Passed
```

*(Note: `reportCache.test.js` runs inside both `npm test` and `npm run test:cache`; total unique passing tests across all suites is 70 backend + 13 frontend = **83**.)*

## Application Screenshots

Captured from the live running application via headless Chrome (`playwright-core`) using synthetic demo data:

| Screen | Screenshot |
| --- | --- |
| Login | ![Login](screenshots/01-login.png) |
| Register | ![Register](screenshots/02-register.png) |
| Patient Dashboard | ![Patient Dashboard](screenshots/03-patient-dashboard.png) |
| Add Reading Modal | ![Add Reading](screenshots/04-add-reading.png) |
| Edit Reading Modal | ![Edit Reading](screenshots/05-edit-reading.png) |
| Readings History (Paginated) | ![Readings History](screenshots/06-readings-history.png) |
| Daily Report | ![Daily Report](screenshots/07-daily-report.png) |
| Month-to-Date Report & Chart | ![Month-to-Date Report](screenshots/08-month-to-date-report.png) |
| Previous Month Report & Chart | ![Previous Month Report](screenshots/09-previous-month-report.png) |
| Reminder Preferences | ![Reminder Settings](screenshots/10-reminder-settings.png) |
| In-App Notifications | ![Notifications](screenshots/11-notifications.png) |
| Doctor Dashboard | ![Doctor Dashboard](screenshots/12-doctor-dashboard.png) |
| Doctor Patient Report (Read-Only) | ![Doctor Patient Report](screenshots/13-doctor-patient-report.png) |
| Mobile Dashboard (`390×844`) | ![Mobile Dashboard](screenshots/14-mobile-dashboard.png) |
| Mobile Reports (`390×844`) | ![Mobile Reports](screenshots/15-mobile-reports.png) |

## Assumptions & Known Limitations

- **In-memory JWT storage:** tokens stay strictly in React memory (`AuthContext` + Axios) and never in `localStorage`. **Refreshing the browser requires signing in again.**
- **Stateless JWT logout:** discarding the token ends the client session; issued tokens remain valid until `JWT_EXPIRES_IN` expires.
- **In-app reminders only:** no external email, SMS, or push delivery is performed.
- **Local runtime verification:** All 5 Docker Compose services (`db`, `redis`, `server`, `worker`, `client`), live Redis report caching/expiration/invalidation/isolation, and live BullMQ job delivery/deduplication/retries were verified end-to-end against running containers.
- **Note on seed counts:** The local Windows PostgreSQL instance retains the original `155` readings for `demo@sweety.example` (seeded on `2026-12-24`). A fresh `docker compose` seed run on `2026-12-26` populates synthetic readings through that date (`161` readings).
- **Audits:** Backend production deps (`npm audit --omit=dev`) and frontend prod/dev deps report **`0` vulnerabilities**. Backend dev dependencies report `18 moderate` advisories strictly in Jest's transitive dependency chain.
- **Timezone:** `APP_TIMEZONE` defaults to `Asia/Kolkata`.

## Future Improvements

- Refresh-token rotation using `HttpOnly` cookies.
- Code-splitting Recharts to trim initial JS chunk size.
- Automated Playwright E2E suite in GitHub Actions with PostgreSQL & Redis service containers.
- CSV/PDF export for monthly clinical summaries.
