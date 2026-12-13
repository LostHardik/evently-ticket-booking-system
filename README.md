# Evently

Evently is a full-stack event ticket booking system built for the Incubyte Software Craftsperson Apprentice assessment. Customers can find upcoming events, book available seats, view their bookings, and cancel before an event starts. Administrators can create, edit, and delete events and add seats. The application stores accounts, events, and bookings in PostgreSQL.

**Submission status:** local API and component tests pass; browser screenshots, complete AI conversation exports, and the project owner's AI reflection remain outstanding. See the [assessment checklist](ASSESSMENT_CHECKLIST.md) and [measured test report](TEST_REPORT.md).

## Stack and architecture

- Frontend: HTML5, CSS3, Tailwind CSS 4, React 19, TypeScript, Vite 6. React Router handles the single-page routes. A small Fetch client calls the API.
- Backend: Node.js 22, Express 4, TypeScript, Prisma 6, PostgreSQL 17, bcrypt, JWT. Route handlers validate input and use Prisma transactions for inventory changes.
- Testing: Vitest, Testing Library, Supertest, and isolated PostgreSQL integration tests. `frontend/` and `backend/` are npm workspaces; `backend/prisma/migrations/` contains the committed schema migrations; `prompts/` holds original saved AI session records.

The database has `User` (unique email, `USER` or `ADMIN` role), `Event` (generated ID, unique code, UTC start time, price, available seats, and optional deletion time), and `Booking` (user and event references, quantity, total price snapshot, booking time, status). Events with bookings are hidden instead of physically removed, preserving booking history and cancellation. An event code remains reserved after deletion when bookings exist. Prices are stored as integer paise and exposed as INR with up to two decimal places. SQL constraints reject negative prices/seats/totals and nonpositive booking quantities.

## Prerequisites and setup

Verified locally with Node.js `v22.17.1` and PostgreSQL server `17.12` on Windows. Use Node.js 22 or later and a Prisma 6 supported PostgreSQL version. You need a PostgreSQL login able to create databases. Run these commands from the repository root unless noted.

Create separate empty databases with your PostgreSQL administration tool:

```sql
CREATE DATABASE evently;
CREATE DATABASE evently_test;
```

Install dependencies and copy example configuration (PowerShell):

```powershell
npm ci
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

If Prisma's download fails certificate validation on Windows, keep TLS verification enabled and use the system trusted CA for this terminal. The following alternative was verified from a clean committed-source clone:

```powershell
$env:NODE_OPTIONS = '--use-system-ca'
npm ci --ignore-scripts
npm run db:generate -w backend
```

Continue with the migrations below. The explicit generate step replaces Prisma's skipped install script; the clean-clone tests and builds passed with this sequence.

Set `DATABASE_URL` and `TEST_DATABASE_URL` in ignored `backend/.env` to different PostgreSQL databases ending in `evently` and `evently_test`. Example form: `postgresql://USER:PASSWORD@localhost:5432/evently?schema=public`. Set `JWT_SECRET` to a random secret of at least 32 bytes. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. `JWT_EXPIRES_IN=1h`, `PORT=5000`, and `FRONTEND_ORIGIN=http://localhost:5173` are the documented defaults. Do not commit real credentials.

Set only the public API origin in ignored `frontend/.env.local`: `VITE_API_BASE_URL=http://localhost:5000`. The frontend must never receive database URLs or the JWT secret. If you use a different frontend port, also set `FRONTEND_ORIGIN` to that exact origin.

Apply the committed migrations to each database:

```powershell
npm run db:validate -w backend
npm run db:generate -w backend
npm run db:migrate:deploy -w backend
npm run db:migrate:test -w backend
```

The test migration command rejects a URL that is not a separate PostgreSQL `_test` database. Do not run destructive tests against the development database.

## Continuous Integration

The [Evently CI workflow](.github/workflows/ci.yml) runs on pushes to `master`, pull requests targeting `master`, and manual dispatch. Its independent frontend and backend jobs use Node.js 22 and the root npm lockfile. The frontend job lints, type checks, runs component tests with coverage, and builds. The backend job starts a temporary PostgreSQL 17 service, creates separate `evently` and `evently_test` databases, generates Prisma, applies the committed migrations, lints, type checks, runs PostgreSQL integration and concurrency tests with coverage, and builds. Both jobs upload their coverage directories as `frontend-coverage` and `backend-coverage` artifacts.

After the repository is published, open its **Actions** tab, select **Evently CI**, and inspect the run, job logs, and coverage artifacts. You can also choose **Run workflow** there. The workflow has only been checked locally; no GitHub Actions run has occurred yet.

Start the services in two terminals:

```powershell
npm run dev:api
```

```powershell
npm run dev
```

Open `http://localhost:5173`. The API health route is `http://localhost:5000/api/health`. For a production build, run `npm run build`, then `npm start` for the built API; the frontend static build is in `frontend/dist/` and needs a static host with an SPA route fallback.

## Use the application

Register at `/register`, sign in at `/login`, browse upcoming events, use search and filters, open event details, and book a positive whole number of tickets. My Bookings is at `/my-bookings`; cancellation is available for a confirmed booking before the event starts. The displayed confirmation and history come from the API.

Create an administrator only through the interactive command after configuring and migrating the intended database:

```powershell
npm run admin:create -w backend
```

It prompts for a name, email, and hidden password, creates a new `ADMIN`, and refuses to promote an existing customer. There is no default administrator or public admin registration. Sign in with that account to access `/admin` and `/admin/events` for event management.

Registration always creates a customer account. At sign in, the API returns the stored role and the interface shows the Admin link only for an `ADMIN` account. A local administrator has been provisioned for this development checkout; its email and locally configured password are in ignored `backend/.env.local`. That local file is not part of the repository or fresh installations. Replace the local password before using this database beyond development.

The browser holds the access token in React memory, so a page reload signs the user out. Protected links carry a safe internal return path to login. The API checks the signed HS256 JWT, expiry, current database user, administrator role, and booking owner; client route guards only control presentation. Invalid or expired tokens return 401. Public registration always creates `USER` and never returns password hashes.

## Required API

Send `Authorization: Bearer TOKEN` on every event and booking route. A missing/invalid token receives 401; a customer attempting an admin mutation receives 403. All errors use `{ "error": { "code": "...", "message": "..." } }`.

| Method and path | Access | Main request and result |
| --- | --- | --- |
| `POST /api/auth/register` | Public | `{name,email,password}`; 201 safe user |
| `POST /api/auth/login` | Public | `{email,password}`; 200 safe user and access token |
| `POST /api/events` | Admin | Code, name, venue, category, UTC `dateTime`, INR `ticketPrice`, `availableSeats`; 201 event |
| `GET /api/events` | Signed in | 200 upcoming events |
| `GET /api/events/search` | Signed in | Optional name, venue, category, `fromDate`, `toDate`, `minPrice`, `maxPrice`; 200 upcoming matches |
| `PUT /api/events/:id` | Admin | All editable event fields; excludes inventory; 200 event |
| `DELETE /api/events/:id` | Admin | 204; removes unbooked events and hides booked events while preserving booking history |
| `POST /api/events/:id/book` | Signed in | `{ "tickets": 2 }`; 201 confirmed booking |
| `POST /api/events/:id/add-seats` | Admin | `{ "seats": 50 }`; 200 updated event |
| `GET /api/bookings/me` | Signed in | 200 own confirmed and cancelled bookings |
| `POST /api/bookings/:id/cancel` | Booking owner | 200 cancelled booking |

Two additional authenticated reads support the interface: `GET /api/events/:id` for direct details, and admin-only `GET /api/admin/events` for a complete dashboard including past events.

Event codes are unique after uppercase normalization; duplicate creation or update returns 409. A booking requires a future event and enough seats. The booking transaction atomically decreases inventory and stores the current event price times quantity as a historical total; later price edits do not change it. A failed booking leaves inventory unchanged. Cancellation requires the owner, a confirmed booking, and a future event; one transaction marks it cancelled and restores seats exactly once. Seat additions use a guarded increment. Concurrent booking, cancellation, and addition tests check that inventory is not oversold or lost. Deleting a booked event hides it from listings, details, editing, new bookings, and seat additions; existing bookings stay in customer history and can still be cancelled before the event starts. Event updates cannot directly change seats. Prices, seats, and totals are bounded by the database integer range.

## Testing and evidence

```powershell
npm test
npm run test:coverage
npm run typecheck
npm run lint
npm run build
```

On 13 December 2026, the deletion follow-up passed 178 frontend and 165 backend tests, both type checks, lint checks, production builds, and Prisma validation. The most recent coverage measurements remain from B11: frontend 94.09% statements/lines, 92.95% branches, and 94.48% functions; backend 86.06% statements/lines, 90.96% branches, and 91.30% functions. Four concurrency test files passed 61/61 tests on each of three runs in B10; the B11 repeat is recorded in the [test report](TEST_REPORT.md), along with commands, durations, integration and rollback evidence, and limitations.

A later registration-clarity update passed 178 frontend tests, typecheck, lint, and build. Its frontend coverage was 94.09% statements/lines, 92.82% branches, and 94.48% functions. See the [test report](TEST_REPORT.md) for the measured follow-up.

A later clean-clone verification passed lockfile installation with install scripts skipped, explicit Prisma generation using the Windows trusted CA, both migrations, all tests, production builds, and startup of the built API and Vite. Actual browser access was unavailable, so responsive layout, keyboard behavior, complete UI flow, and required application screenshots still need manual verification. No screenshot file is referenced because none has been captured. Payment, password reset, email verification, token refresh, and deployment are outside this assessment scope.

## My AI Usage

The saved development records confirm use of **OpenAI Codex**. Codex read the assessment, helped set up the workspaces, wrote and ran RED tests before frontend and backend features, implemented the corresponding code, debugged integration and concurrency behavior, reviewed security and database rules, configured the GitHub Actions CI workflow, and prepared documentation and test reports. The Git history retains the RED/GREEN progression and AI co-author trailers. The five existing original Codex session exports are in `prompts/`; the current session and any other missing assessment sessions still need complete original exports. ChatGPT use separate from these Codex sessions has not been confirmed in the available records; the project owner should identify and preserve any such sessions if used.

**My reflection:** I learned how to design the architecture and research the project while working with AI.

Some historical commits have the AI trailer but lack the assessment's exact two-blank-line spacing. The history has not been rewritten. See the [assessment checklist](ASSESSMENT_CHECKLIST.md) for the remaining submission actions.
