# Evently

Event ticket booking system for the Incubyte assessment. The project uses a React, TypeScript, HTML5, CSS3 and Tailwind frontend, an Express and TypeScript API, and PostgreSQL with Prisma.

## Current status

Phases F1–F7 include a responsive customer homepage at `/`, event details at `/events/:eventId`, personal booking history at `/my-bookings`, login and registration pages at `/login` and `/register`, and guarded administrator management pages. Customer and administrator views work with supplied collections and callbacks. The actual application reports that authentication, event, booking, cancellation, and administrator event services are not connected; it does not show sample records or create bookings. The Express API currently has a health endpoint only. See [FRONTEND_AUDIT.md](FRONTEND_AUDIT.md) for feature and backend contract status.

## Run locally

Requires Node.js 22 or later. From the repository root:

```bash
npm install
npm run dev
```

Open http://localhost:5173 for the homepage. My Bookings is at http://localhost:5173/my-bookings. Login and registration are at http://localhost:5173/login and http://localhost:5173/register. The homepage Admin button opens `/admin-preview`, a read-only layout preview with no administrator identity or event data. Administrator routes are `/admin` and `/admin/events`; until authentication is connected, they show the authentication-unavailable state. Their authorized views are verified with test-only props.

To verify the frontend:

```bash
npm run test -w frontend -- --maxWorkers=2
npm run lint -w frontend
npm run build -w frontend
```

## Backend and database foundation (Phases B1-B2)

The backend uses Node.js 22, Express, TypeScript, CORS, Vitest, Supertest, Prisma 6.19, and a local PostgreSQL server. Install PostgreSQL 17 or another version supported by Prisma, then create two separate empty databases using a PostgreSQL login with `CREATEDB` permission:

```sql
CREATE DATABASE evently;
CREATE DATABASE evently_test;
```

From the repository root, install dependencies, copy the example configuration, and set your own PostgreSQL credentials in the untracked `backend/.env`:

```bash
copy backend\.env.example backend\.env
npm run db:validate -w backend
npm run db:generate -w backend
npm run db:migrate:deploy -w backend
npm run db:migrate:test -w backend
npm run dev:api
```

On macOS or Linux, use `cp backend/.env.example backend/.env`. `DATABASE_URL` must point to `evently`; `TEST_DATABASE_URL` must point to the separate `evently_test` database. Both use the standard `postgresql://USER:PASSWORD@localhost:5432/DATABASE?schema=public` form. The test migration command checks that the destination ends in `_test` and differs from the development database. Never put real credentials in the example file or Git. The API defaults to port 5000 and accepts browser requests from `http://localhost:5173`; `PORT` and `FRONTEND_ORIGIN` remain optional. To run both services, run `npm run dev` and `npm run dev:api` in separate terminals.

`GET http://localhost:5000/api/health` returns HTTP 200 with `{ "status": "ok" }`. It reports only that the API is running. Unknown routes return JSON 404; malformed JSON returns JSON 400; unexpected errors return a generic JSON 500 without internal details. The database schema exists, but the API has no authentication, event, or booking endpoints yet.

Prisma defines `User` (unique email, USER or ADMIN role), `Event` (unique event code, UTC date/time, ticket price and seats), and `Booking` (user and event references, quantity, total price snapshot, CONFIRMED or CANCELLED status). Booking foreign keys restrict deletion of linked users or events. PostgreSQL CHECK constraints reject negative event prices, negative seats, nonpositive quantities, and negative booking totals. The shared Prisma client lives in `backend/src/database.ts`. Migration SQL is committed in `backend/prisma/migrations`; `db:migrate:deploy` applies it to development and `db:migrate:test` applies it to the separate test database. No seed records or administrator credentials are created.

Database prices and totals are **integer paise**. The existing frontend models use INR numbers; future API code must convert at the boundary (INR to paise by multiplying by 100 with decimal validation, paise to INR by dividing by 100). The frontend representation has not changed. Database timestamps use PostgreSQL `timestamptz`, while frontend date/time strings use UTC ISO 8601.

Run the checks from the repository root:

```bash
npm test
npm run test:coverage
npm run typecheck
npm run lint
npm run build
npm start
```

`npm test` checks both workspaces. Database tests use only `TEST_DATABASE_URL` and delete their own fixtures; they do not reset either database. `npm start` runs the built API, so run `npm run build` first. For backend-only commands, add `-w backend`, for example `npm run test:coverage -w backend`.

See [TEST_REPORT.md](TEST_REPORT.md) for the latest verified frontend and backend results.

## Event discovery contract

An event has an ID, unique event code, name, venue, category, ISO 8601 `dateTime`, `ticketPrice`, and `availableSeats`. `ticketPrice` is a number of Indian rupees (INR), including optional paise; the future API must preserve this representation. Event dates and times display in UTC. Date filters use inclusive UTC calendar dates. The frontend accepts supplied collections, loading and error states, and an optional retry callback. When event data is supplied, an available card's Book tickets button opens its details page. Until the real event API is connected, the homepage remains in the not-connected state and booking confirmation is unavailable.

## Booking interface

Event details resolve from a supplied event collection, including when `/events/:eventId` is opened directly. The booking panel accepts an explicit authentication status and an optional asynchronous booking callback. Its request contains only `{ eventId, tickets }`, matching the assessment's ticket-count field; the future API uses the event ID in the route and sends `{ tickets }` in the request body. A successful callback must supply a confirmed booking ID, event name, ticket count, total price, and status before the interface displays confirmation. The displayed total is an estimate calculated in integer paise; the backend must validate inventory, authentication, and the authoritative price. The sign-in link carries a generated internal `returnTo` path for future authentication integration; login does not yet complete authentication or consume that path.


## Booking history and cancellation interface

`/my-bookings` accepts an explicit authentication status and a `BookingHistoryState` (`not-connected`, `loading`, `error`, or `available`). The available state must contain only records belonging to the authenticated customer; the backend must enforce this. A history record extends the F4 confirmation with event ID, venue, optional category, event start, unit price at booking, creation time, and confirmed or cancelled status. The card displays the stored `totalPrice` rather than recalculating it from the current event price. Records display newest first without mutating the supplied collection.

All, Upcoming, Past events, and Cancelled are presentation filters. A confirmed event is past at its exact start time. Cancellation is offered only for a confirmed future booking when an asynchronous `onCancel` callback is supplied. The callback receives `{ bookingId }` and returns either `{ ok: true, booking }` with the authoritative cancelled record or `{ ok: false, reason }`. The UI updates only after a matching cancelled record is returned. Supported failure reasons are `AUTH_REQUIRED`, `BOOKING_NOT_FOUND`, `NOT_PERMITTED`, `ALREADY_CANCELLED`, `EVENT_STARTED`, and `REQUEST_FAILED`. The backend must authenticate the customer, verify ownership and eligibility, and atomically cancel the record and restore reserved seats. No cancellation API or authentication provider is connected yet. The sign-in link carries the fixed internal `/my-bookings` return destination for future integration.

## Administrator interface

`/admin` and `/admin/events` share a responsive administrator layout and require supplied `authStatus: 'authenticated'` and `userRole: 'admin'` to render management content. Signed-out users receive a sign-in link with a safe internal return destination. Authenticated non-administrators see Access denied. These client-side checks are only presentation controls; the backend must independently authenticate and authorize administrator requests. No administrator account or role is hardcoded, and public registration cannot assign a role.

The `AdminEventState` interface accepts `not-connected`, `loading`, `error`, or `ready` with a supplied event collection and `complete` flag. Both admin routes reuse one semantic event table. Event statuses are derived from event start time and available seats. Dashboard totals display only for a complete collection; unavailable or partial data displays an em dash. The future backend needs a protected endpoint for a complete administrator event listing because the assessment's public event endpoint lists only upcoming events.

Phase F7 adds guarded creation at `/admin/events/new`, editing at `/admin/events/:eventId/edit`, and delete and add-seats dialogs from the event table. Create and edit share one validated form. Entered event date and time use UTC and become ISO 8601. Ticket prices use INR values with at most two decimal places. Creation accepts zero seats; seat additions require a positive integer. Updates never submit `availableSeats`; inventory increases use the dedicated add-seats callback. Successful mutations update the displayed collection only from returned service data. With no callback, each operation explains that its service is unconnected. The public read-only preview has no mutation actions.

## My AI Usage

I used OpenAI Codex to inspect the assessment, set up the TypeScript workspaces, and build Phase F1's login and registration pages. Codex helped write the behavior tests before each form, implement validation and responsive styling, and review shared code. In Phase F2, Codex wrote and ran homepage and navigation behavior tests before implementing the customer layout, homepage, styling, and route changes. In Phase F3, Codex checked the assessment contract, wrote and ran tests for event cards, availability, filtering, and discovery states, then implemented those features through three RED/GREEN cycles. In Phase F4, Codex wrote and ran tests for event details, ticket quantities, and booking result states before implementing each stage. In Phase F5, Codex wrote and ran RED tests for booking history, filters and eligibility, and cancellation confirmation and submission, then implemented and verified each GREEN stage. In Phase F6, Codex wrote and ran RED tests for administrator access, layout, event table, statistics, and data states before implementing each GREEN stage. Codex also reviewed the assessment's administrator requirements and updated the interface contract documentation. In Phase F7, Codex read the assessment, wrote and ran separate RED tests for creating, editing, deleting, and adding seats, implemented each GREEN stage with local commits, added validation and access tests, and audited frontend and backend contracts. In Phase B1, Codex reviewed the existing starter, wrote and ran failing Supertest tests before implementing the health route and request handling, simplified dependencies, and verified the built API over HTTP. I have not added a personal reflection on the AI-assisted workflow; the project owner should write that in their own words before submission.

In Phase B2, Codex checked PostgreSQL connectivity and Prisma compatibility, wrote and ran model tests before creating the schema, then wrote and ran integrity tests before adding SQL CHECK constraints. Codex prepared the two databases, applied committed migrations, and documented the setup.

Every AI-assisted commit for this work includes the required co-author trailer. Five original saved Codex session files are preserved unchanged in `prompts/`. The current session is still active and cannot yet be captured as a complete record; after it ends, the project owner must export or copy its complete original record, along with any other assessment conversations not already present. Do not replace them with summaries.

Several Phase F7 commits have an extra `-m` line before the co-author trailer because of PowerShell argument handling. Their trailers are present, but the exact blank-line format requested by the assessment was not met. The commit history has been preserved as requested.

## Assessment progress

- Phase F1 login and registration pages: implemented; backend integration pending.
- Phase F2 homepage, header and navigation: implemented.
- Phase F3 event discovery interface: implemented for supplied collections; real event API and booking integration pending.
- Phase F4 event details and booking interface: implemented for supplied event and booking service responses; real authentication and booking API pending.
- Phase F5 personal booking history, filters, and cancellation interface: implemented for supplied records and callback responses; real authentication and cancellation API pending.
- Phase F6 administrator dashboard and event listing: implemented for supplied role and event data; real authentication and protected administrator API pending.
- Phase F7 administrator create, edit, delete and add-seats interface: implemented for supplied callbacks; real authenticated API and database integration pending.
- Phase B1 minimal Express API, request handling, tests, and run scripts: implemented; business endpoints are deferred to later backend phases.
- Phase B2 PostgreSQL and Prisma schema, migrations, integrity constraints, and test database: implemented; no data APIs yet.
- PostgreSQL-backed API endpoints, token authentication, backend admin authorization, screenshots, and original AI conversation exports: pending. The test report is in [TEST_REPORT.md](TEST_REPORT.md).
