# Evently

Event ticket booking system for the Incubyte assessment. The project uses a React, TypeScript, HTML5, CSS3 and Tailwind frontend, an Express and TypeScript API, and PostgreSQL with Prisma.

## Current status

The React SPA and Express API are connected for registration, login, event discovery, booking, cancellation, and administrator event management. PostgreSQL stores all accounts, events, and bookings. All eleven mandatory assessment endpoints are implemented. Two small authenticated read endpoints support direct event details and a complete administrator dashboard. Browser verification remains unavailable because the browser access host could not open the local app.

## Run locally

Requires Node.js 22 or later. From the repository root:

```bash
npm install
npm run dev
```

Open http://localhost:5173. Register at `/register`, sign in at `/login`, then explore upcoming events. The backend requires a JWT for event reads, so sign in before browsing events. Bookings are at `/my-bookings`. An administrator provisioned with the secure command sees an Admin link and can manage events at `/admin/events`.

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

`GET http://localhost:5000/api/health` returns HTTP 200 with `{ "status": "ok" }`. It reports only that the API is running. Unknown routes return JSON 404; malformed JSON returns JSON 400; unexpected errors return a generic JSON 500 without internal details. Registration, login, administrator event mutations and seat additions, protected event reads, ticket booking, personal booking history, and cancellation are available.

Prisma defines `User` (unique email, USER or ADMIN role), `Event` (unique event code, UTC date/time, ticket price and seats), and `Booking` (user and event references, quantity, total price snapshot, CONFIRMED or CANCELLED status). Booking foreign keys restrict deletion of linked users or events. PostgreSQL CHECK constraints reject negative event prices, negative seats, nonpositive quantities, and negative booking totals. The shared Prisma client lives in `backend/src/database.ts`. Migration SQL is committed in `backend/prisma/migrations`; `db:migrate:deploy` applies it to development and `db:migrate:test` applies it to the separate test database. No seed records or administrator credentials are created.

Database prices and totals are **integer paise**. The existing frontend models use INR numbers; event mutation APIs convert at the boundary (INR to paise after decimal validation, paise to INR for responses). The frontend representation has not changed. Database timestamps use PostgreSQL `timestamptz`, while frontend date/time strings use UTC ISO 8601.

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

## Authentication and authorization (Phase B3)

Set `JWT_SECRET` in the ignored `backend/.env` to a random secret of at least 32 bytes. Generate one locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`, then paste it into the file; never commit it. `JWT_EXPIRES_IN=1h` sets one-hour access tokens and is the default if omitted. The value must be a positive duration using `s`, `m`, `h`, or `d` (for example, `30m`). The server refuses to start without a sufficiently long secret or with an invalid duration. Tokens use HS256, carry the user ID as `sub`, and expire automatically. Send them as `Authorization: Bearer TOKEN` on future protected routes.

`POST /api/auth/register` accepts `{ "name": "User name", "email": "user@example.com", "password": "user-password" }`. Name is trimmed; email is trimmed and lowercased; password is unchanged. Name must contain non-whitespace text, email must be valid, and password must contain at least eight characters and at most 72 UTF-8 bytes (the bcrypt limit). Public registration rejects any `role` field, stores a bcrypt hash, assigns `USER`, and returns HTTP 201 with `{ "user": { "id", "name", "email", "role" } }`. Invalid input returns 400; an email already registered after normalization returns 409. Neither password nor hash is returned.

`POST /api/auth/login` accepts `{ "email": "user@example.com", "password": "user-password" }`. Success returns HTTP 200 with `{ "user": { "id", "name", "email", "role" }, "accessToken": "..." }`. Invalid input returns 400. An unknown email or incorrect password returns the same 401 response: `INVALID_CREDENTIALS`. Token verification checks the signature, expiration, and current user in PostgreSQL. Reusable middleware attaches a typed safe user to the request; administrator middleware requires the database role `ADMIN` and returns 403 for authenticated `USER` accounts. There is no public administrator registration route or production demonstration route.

To create your own administrator locally, first configure and migrate the development database, then run `npm run admin:create -w backend` in an interactive terminal. Enter the name and email at the prompts; password input is hidden. The command validates the same credential rules, rejects duplicate emails without promoting existing users, and never creates a default account. It does not accept a password as a command-line argument. Automated tests use only `evently_test` and create temporary accounts that they remove afterward.

The frontend uses these endpoints. There is no refresh token, password reset, email verification, or OAuth.

## Administrator event APIs (Phase B4)

All three routes require `Authorization: Bearer TOKEN` for a current `ADMIN` user. A missing or invalid token returns 401; a signed-in `USER` returns 403. The frontend calls these routes through its authenticated API client.

`POST /api/events` accepts `eventCode`, `name`, `venue`, `category`, `dateTime`, `ticketPrice`, and `availableSeats`. For example:

```json
{"eventCode":"MUSIC-001","name":"Live concert","venue":"City Hall","category":"Music","dateTime":"2030-06-01T18:30:00.000Z","ticketPrice":12.34,"availableSeats":20}
```

Success returns 201 and `{ "event": { "id", "eventCode", "name", "venue", "category", "dateTime", "ticketPrice", "availableSeats" } }` with the actual stored event. The server generates `id`. Text is trimmed and event codes are uppercased; codes must be unique after normalization. Text fields must be nonblank strings. `dateTime` must be a valid UTC ISO 8601 timestamp ending in `Z`. Prices are finite, nonnegative INR numbers with at most two decimal places and are stored as integer paise. Seats must be a nonnegative integer. Both stored integers must fit PostgreSQL's signed 32-bit range. Invalid or unsupported fields return 400; duplicate codes return 409, including concurrent insert conflicts.

`PUT /api/events/:id` accepts the same fields **except `availableSeats`** and returns 200 with `{ "event": ... }`. All editable fields are required. The event may retain its own code; another event's code returns 409. `id`, `availableSeats`, and other unsupported fields return 400. This route never changes inventory. Seat increases use the dedicated add-seats endpoint. Existing booking rows and their stored total-price snapshots remain intact when event details or price change.

`DELETE /api/events/:id` returns an empty 204 response when an event has no bookings. A missing event returns 404. Any associated booking, including a cancelled booking, prevents deletion and returns 409 `EVENT_HAS_BOOKINGS`; PostgreSQL's restrictive foreign key enforces this even during concurrent activity. Historical bookings are never cascaded away.

Errors use `{ "error": { "code": "...", "message": "..." } }`. Invalid input returns 400 `INVALID_INPUT`; duplicate codes return 409 `DUPLICATE_CODE`. Unexpected failures return the existing generic 500 response.

## Protected event listing and search (Phases B5–B6)

`GET /api/events` lists events whose start time is strictly after the current instant. `GET /api/events/search` applies optional filters to the same upcoming set. Both require `Authorization: Bearer TOKEN` for a current user; missing or invalid tokens return 401. This corrects B5's earlier public-read assumption after review of the assessment's "Events (Protected)" heading. Both return 200 with `{ "events": [ ... ] }`, including `{ "events": [] }` when there are no matches. Each event has `id`, `eventCode`, `name`, `venue`, `category`, UTC ISO 8601 `dateTime`, `ticketPrice` in INR, and `availableSeats`. Sold-out upcoming events remain visible. Results are sorted by `dateTime` ascending and then `id` ascending.

Search parameters are `name` (case-insensitive partial name), `venue` (case-insensitive partial venue), `category` (exact, case-sensitive value), `fromDate`, `toDate`, `minPrice`, and `maxPrice`. For the existing frontend names, `search` aliases `name`, `startDate` aliases `fromDate`, and `endDate` aliases `toDate`. Do not send both names of one alias pair in the same request. All supplied filters combine with AND. Empty optional values are treated as absent. With no filters, search returns the same upcoming events as the listing route.

Examples: `GET /api/events/search?name=jazz&venue=hall` and `GET /api/events/search?category=Music&fromDate=2030-06-01&toDate=2030-06-30&minPrice=0&maxPrice=50.00`.

Dates use `YYYY-MM-DD` in UTC. `fromDate` begins at 00:00:00 UTC on that date; `toDate` includes the whole selected UTC date through an exclusive next-day boundary. Price boundaries are inclusive INR amounts with up to two decimal places; comparisons use integer paise in PostgreSQL. Malformed, repeated, reversed, negative, sub-paise, or out-of-range supported filters return 400 with `{ "error": { "code": "INVALID_FILTER", "message": "..." } }`. The database is queried directly; no demonstration events are created.

Implementation references: [bcrypt.js password limits](https://github.com/dcodeIO/bcrypt.js#security-considerations) and [jsonwebtoken signing and verification](https://github.com/auth0/node-jsonwebtoken#readme).

## Event discovery contract

An event has an ID, unique event code, name, venue, category, ISO 8601 `dateTime`, `ticketPrice`, and `availableSeats`. `ticketPrice` is a number of Indian rupees (INR), including optional paise; the API preserves this representation. Event dates and times display in UTC. Date filters use inclusive UTC calendar dates. An available card's Book tickets button opens its details page. A direct details URL loads through the authenticated `GET /api/events/:id` route.

## Transactional ticket booking (Phase B6)

`POST /api/events/:id/book` requires `Authorization: Bearer TOKEN` and a JSON body containing only `{ "tickets": 2 }`. The event ID comes from the URL and the user ID from the verified token. `tickets` must be a positive integer no greater than 2,147,483,647. Client-supplied user IDs, prices, totals, statuses, seats, and other fields are rejected with 400 `INVALID_TICKETS`.

Success returns 201 with `{ "booking": { "id", "userId", "eventId", "eventName", "tickets", "totalPrice", "bookedAt", "status": "confirmed" } }`. This is built from the stored `Booking` row, whose `ticketQuantity` and `CONFIRMED` status map to the frontend's `tickets` and `confirmed`. `totalPrice` is returned in INR; the database stores the original total in integer paise, so a later event price update does not change it.

Missing or invalid authentication returns 401. Invalid ticket counts and totals that would overflow PostgreSQL's signed 32-bit price field return 400. A missing event returns 404 `EVENT_NOT_FOUND`. Started events and insufficient seats return 409. A conflicting concurrent change returns 409 `BOOKING_CONFLICT`; unexpected failures return the generic 500 response without database details.

The API reads the event and conditionally decreases seats inside one PostgreSQL transaction. The decrease succeeds only if enough seats remain, the event has not started, and its price still matches the price read for this booking. PostgreSQL locks the event row during that update, so competing requests from separate server instances cannot both claim the final seat. If the event starts while the update waits for that lock, the API rechecks time and rolls back. The booking insert follows the decrease in the same transaction; if insertion fails, the decrease rolls back too. A known database write conflict returns 409 for the caller to retry. The API does not blindly retry an uncertain failure.

The implementation uses [Prisma 6 interactive transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions) and recognizes its documented [P2034 write-conflict error](https://www.prisma.io/docs/orm/v6/reference/error-reference).

Run `npm test -w backend -- --run src/events/booking.test.ts` for PostgreSQL booking integration tests. They use only the separate `TEST_DATABASE_URL` and clean up their fixtures.

## My Bookings and cancellation APIs (Phase B7)

`GET /api/bookings/me` requires `Authorization: Bearer TOKEN` and returns 200 with `{ "bookings": [ ... ] }`, or `{ "bookings": [] }` when the authenticated user has none. The user ID comes only from the verified token; query parameters cannot select another user. Each record contains `id`, `eventId`, `eventName`, `eventVenue`, `eventCategory`, `eventDateTime`, `tickets`, `unitPrice`, `totalPrice`, `createdAt`, and lowercase `status` (`confirmed` or `cancelled`). `createdAt` maps to the database's `bookedAt`. Records include past events and are ordered by `bookedAt` descending, then ID descending. Monetary values are INR, derived from the stored booking total and ticket quantity, so later event price changes do not rewrite history. No user credentials or other users' bookings are returned.

`POST /api/bookings/:id/cancel` requires the same token and returns 200 with `{ "booking": ... }` in that record format after success. The booking must belong to the authenticated user, still be `CONFIRMED`, and have an event start strictly after the current instant. Administrators have no ownership bypass. The endpoint ignores client-supplied quantities, event IDs, users, and statuses; it uses the stored booking and restores its original ticket count. The booking row, original total, and booking timestamp remain intact with status `CANCELLED`.

Missing or invalid authentication returns 401. A missing booking returns 404 `BOOKING_NOT_FOUND`; another user's booking returns 403 `NOT_PERMITTED`. An already cancelled booking or an event that has started returns 409 (`ALREADY_CANCELLED` or `EVENT_STARTED`). Inventory or database write conflicts return 409 `CANCELLATION_CONFLICT`. Unexpected failures return the generic 500 response without database details.

Cancellation reads the booking, then locks its event row in a Prisma transaction. With that row held, it rechecks the event time, changes the booking only when its status is still `CONFIRMED`, and adds the stored ticket quantity back to seats. Booking and cancellation both lock the event before changing a booking, so simultaneous operations follow the same order. The conditional status change makes one request win when two try to cancel the same booking; the loser cannot add seats again. If seat restoration fails, the status change rolls back. The event-time recheck also rejects a cancellation that waited on a row lock until the event started.

Run `npm test -w backend -- --run src/bookings/bookings.test.ts` for PostgreSQL history, ownership, cancellation, rollback, and concurrency tests. These use the separate `TEST_DATABASE_URL` and clean up their fixtures.

## Administrator seat additions and inventory audit (Phase B8)

`POST /api/events/:id/add-seats` requires `Authorization: Bearer TOKEN` for an `ADMIN` user and accepts only `{ "seats": 50 }`. `seats` must be a positive whole number within PostgreSQL's signed 32-bit range. Success returns 200 with `{ "event": { "id", "eventCode", "name", "venue", "category", "dateTime", "ticketPrice", "availableSeats" } }`; the inventory is read from the database after the increment. A sold-out upcoming event may receive new seats. Additions at or after the event start are rejected, matching booking and cancellation eligibility. Existing bookings and their original price totals remain unchanged.

Invalid input returns 400 `INVALID_SEATS`; missing or invalid authentication returns 401; non-admin users receive 403; a missing event returns 404 `EVENT_NOT_FOUND`. An addition that would exceed 2,147,483,647 available seats returns 409 `INVENTORY_LIMIT`; an event already started returns 409 `EVENT_STARTED`. A known concurrent write conflict returns 409 `INVENTORY_CONFLICT`. Errors use the API's `{ "error": { "code", "message" } }` format.

The API tells PostgreSQL to **increment** the stored seat count only if the resulting number fits the integer column and the event is still upcoming. It never reads a count, adds in JavaScript, then writes a replacement value. Booking uses a guarded decrement; cancellation conditionally changes the booking status and restores its stored quantity in one transaction. Ordinary event edits do not accept an inventory field. These operations use the same event row, so concurrent changes cannot silently overwrite each other. The addition transaction also checks whether the event started while waiting for a row lock and rolls the increment back if so.

Run `npm test -w backend -- --run src/events/addSeats.test.ts src/events/inventoryAudit.test.ts` to verify additions and mixed concurrent inventory operations in the separate test database. The audit covers concurrent additions, booking, cancellation, final-seat competition, near-limit increments, and ordinary edits. No frontend integration is included yet.

## Required API endpoints

| Method and path | Access | Implemented behavior |
| --- | --- | --- |
| `POST /api/auth/register` | Public | Register a `USER` |
| `POST /api/auth/login` | Public | Return a signed JWT |
| `POST /api/events` | ADMIN JWT | Create an event |
| `GET /api/events` | JWT | List upcoming events |
| `GET /api/events/search` | JWT | Search and filter upcoming events |
| `PUT /api/events/:id` | ADMIN JWT | Update details without changing inventory |
| `DELETE /api/events/:id` | ADMIN JWT | Delete an event without bookings |
| `POST /api/events/:id/book` | JWT | Book tickets transactionally |
| `POST /api/events/:id/add-seats` | ADMIN JWT | Increment available seats |
| `GET /api/bookings/me` | JWT | List the authenticated user's bookings |
| `POST /api/bookings/:id/cancel` | Owner JWT | Cancel once and restore seats |

## Booking interface

Event details resolve from a supplied event collection, including when `/events/:eventId` is opened directly. The booking panel accepts an explicit authentication status and an optional asynchronous booking callback. Its request contains only `{ eventId, tickets }`, matching the assessment's ticket-count field; future frontend integration will place the event ID in the route and send `{ tickets }` in the request body. A successful callback must supply a confirmed booking ID, event name, ticket count, total price, and status before the interface displays confirmation. The displayed total is an estimate calculated in integer paise; the backend validates inventory, authentication, and the authoritative price. The sign-in link carries a generated internal `returnTo` path for future authentication integration; login does not yet complete authentication or consume that path.


## Booking history and cancellation interface

`/my-bookings` accepts an explicit authentication status and a `BookingHistoryState` (`not-connected`, `loading`, `error`, or `available`). The available state must contain only records belonging to the authenticated customer; the backend enforces this. A history record extends the F4 confirmation with event ID, venue, optional category, event start, unit price at booking, creation time, and confirmed or cancelled status. The card displays the stored `totalPrice` rather than recalculating it from the current event price. Records display newest first without mutating the supplied collection.

All, Upcoming, Past events, and Cancelled are presentation filters. A confirmed event is past at its exact start time. Cancellation is offered only for a confirmed future booking. The UI updates only after the backend returns the cancelled record. The backend verifies ownership and eligibility and atomically restores reserved seats. A signed-out visitor can sign in and return to `/my-bookings`.

## Administrator interface

`/admin` and `/admin/events` share a responsive administrator layout and require supplied `authStatus: 'authenticated'` and `userRole: 'admin'` to render management content. Signed-out users receive a sign-in link with a safe internal return destination. Authenticated non-administrators see Access denied. These client-side checks are only presentation controls; the backend must independently authenticate and authorize administrator requests. No administrator account or role is hardcoded, and public registration cannot assign a role.

The `AdminEventState` interface accepts `not-connected`, `loading`, `error`, or `ready` with a supplied event collection and `complete` flag. Both admin routes reuse one semantic event table. Event statuses are derived from event start time and available seats. Dashboard totals display only for a complete collection; unavailable or partial data displays an em dash. The future backend needs a separate protected endpoint for a complete administrator event listing because the current event endpoint lists only upcoming events.

Phase F7 adds guarded creation at `/admin/events/new`, editing at `/admin/events/:eventId/edit`, and delete and add-seats dialogs from the event table. Create and edit share one validated form. Entered event date and time use UTC and become ISO 8601. Ticket prices use INR values with at most two decimal places. Creation accepts zero seats; seat additions require a positive integer. Updates never submit `availableSeats`; inventory increases use the dedicated add-seats route. Successful mutations update the displayed collection only from returned server data.

## Full-stack frontend integration (Phase B9)

Copy `frontend/.env.example` to the ignored `frontend/.env.local` and set `VITE_API_BASE_URL` to the API origin (normally `http://localhost:5000`). Only the public API URL belongs in Vite configuration. Keep `DATABASE_URL`, `TEST_DATABASE_URL`, and `JWT_SECRET` exclusively in ignored `backend/.env`. The API's `FRONTEND_ORIGIN` defaults to `http://localhost:5173`. Use `npm run db:migrate:deploy -w backend` for development and `npm run db:migrate:test -w backend` for the separate test database.

In separate terminals from the repository root, run `npm run dev:api` and `npm run dev`. Register a customer, sign in, and choose an upcoming event. Search and filters call PostgreSQL-backed queries. An available event opens a direct details route; choose a ticket quantity and confirm to create the booking. View and cancel eligible bookings at `/my-bookings`. Provision an administrator with `npm run admin:create -w backend`, sign in as that administrator, and use `/admin` and `/admin/events` to create, edit, delete, or add seats.

The frontend keeps the access token only in React memory. Reloading the page signs the user out; a refreshed protected event URL offers a sign-in link that returns to the same internal route. Login accepts only safe internal return paths. The token is removed on logout, on its expiry timer, and when a protected request returns 401. This avoids persistent browser token storage but does not replace a production session design. Backend role checks and ownership checks remain authoritative. There is no refresh-token flow.

The frontend calls the eleven mandatory routes: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/events`, `GET /api/events/search`, `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/book`, `POST /api/events/:id/add-seats`, `GET /api/bookings/me`, and `POST /api/bookings/:id/cancel`. Two authenticated reads support the existing UI: `GET /api/events/:id` loads a direct details URL, and administrator-only `GET /api/admin/events` includes past events so dashboard totals are accurate. Event and booking API amounts are INR numbers; PostgreSQL stores integer paise. Dates are UTC ISO strings and search date fields are UTC calendar dates.

Run `npm test`, `npm run test:coverage`, `npm run typecheck`, `npm run lint`, and `npm run build` at the root. The PostgreSQL HTTP workflow test is `npm test -w backend -- --run src/workflow.test.ts`. It requires the separate `_test` database and cleans up its own records. UI tests use controlled test-only Fetch responses; production code contains no mock events or users.

Known limits: the app has no payment processing, email verification, password reset, or refresh tokens. A network failure after submitting a booking can leave the outcome uncertain; check My Bookings before trying again. Browser verification and final application screenshots were blocked by an unavailable browser access host during B9.

### Manual browser verification

1. Use a designated disposable PostgreSQL database for this manual pass; point both the API's `DATABASE_URL` and the administrator command at that same database. Start PostgreSQL, apply migrations, and start the API and frontend with the commands above. Open `http://localhost:5173/register`, register a new customer, and sign in. Verify the customer sees My Bookings but no Admin link; opening `/admin` directly should show Access denied.
2. In a separate terminal run `npm run admin:create -w backend` against the same disposable database and enter a unique administrator name, email, and password. Sign out as the customer and sign in as that administrator. Create an upcoming event with a unique code, price, and seats at `/admin/events/new`; confirm it appears on the dashboard and Manage Events page.
3. Sign out and sign in as the customer. Find the new event on `/`, search by name, then combine category, venue, UTC date, and INR price filters. Clear all filters. Open its details page and refresh the browser; use the sign-in return link if the in-memory session was cleared.
4. Book two tickets. Confirm the reference and server total, then check that available seats decreased by two. Open My Bookings, confirm the reference and original total, cancel with the confirmation dialog, and verify the booking remains visible as Cancelled and the seats return once.
5. Sign in as the administrator. Add seats and verify the returned inventory, edit event details without changing seats, and confirm the customer sees the new details. Try deleting the event with booking history and verify the server refuses. Create a separate unbooked event, delete it with confirmation, and verify it disappears.
6. Sign out and verify protected routes request sign-in. With the API stopped, try signing in and verify the connection error. Restart the API and sign in again. Capture desktop and mobile screenshots after completing the workflow.

## My AI Usage

I used OpenAI Codex to inspect the assessment, set up the TypeScript workspaces, and build Phase F1's login and registration pages. Codex helped write the behavior tests before each form, implement validation and responsive styling, and review shared code. In Phase F2, Codex wrote and ran homepage and navigation behavior tests before implementing the customer layout, homepage, styling, and route changes. In Phase F3, Codex checked the assessment contract, wrote and ran tests for event cards, availability, filtering, and discovery states, then implemented those features through three RED/GREEN cycles. In Phase F4, Codex wrote and ran tests for event details, ticket quantities, and booking result states before implementing each stage. In Phase F5, Codex wrote and ran RED tests for booking history, filters and eligibility, and cancellation confirmation and submission, then implemented and verified each GREEN stage. In Phase F6, Codex wrote and ran RED tests for administrator access, layout, event table, statistics, and data states before implementing each GREEN stage. Codex also reviewed the assessment's administrator requirements and updated the interface contract documentation. In Phase F7, Codex read the assessment, wrote and ran separate RED tests for creating, editing, deleting, and adding seats, implemented each GREEN stage with local commits, added validation and access tests, and audited frontend and backend contracts. In Phase B1, Codex reviewed the existing starter, wrote and ran failing Supertest tests before implementing the health route and request handling, simplified dependencies, and verified the built API over HTTP. I have not added a personal reflection on the AI-assisted workflow; the project owner should write that in their own words before submission.

In Phase B2, Codex checked PostgreSQL connectivity and Prisma compatibility, wrote and ran model tests before creating the schema, then wrote and ran integrity tests before adding SQL CHECK constraints. Codex prepared the two databases, applied committed migrations, and documented the setup. In Phase B3, Codex wrote and ran failing PostgreSQL-backed tests for registration, login, protected routes, and local administrator creation before implementing each feature. Codex added bcrypt password hashing, signed JWTs, role checks against the database, and the administrator command. In Phase B4, Codex wrote and ran PostgreSQL-backed RED tests for event creation, update, and deletion before implementing each API, then checked data persistence, authorization, booking price snapshots, and restrictive deletion. In Phase B5, Codex wrote and ran RED tests for event listing and search before implementing the Prisma queries, validated UTC date and paise filters, and checked the existing frontend query names. In Phase B6, Codex corrected read-route authorization after checking the assessment, wrote and ran RED tests for booking success, rejection, and a lock-wait expiry race, implemented transactional booking, and verified rollback and concurrent PostgreSQL requests. In Phase B7, Codex wrote and ran RED tests for user booking history and owner-only cancellation, implemented the routes, and added passing PostgreSQL concurrency and rollback tests. Codex verified the cancellation test file repeatedly and documented the transaction and ownership rules. In Phase B8, Codex wrote and ran RED tests for administrator seat addition, implemented the guarded increment, then wrote and repeatedly ran passing PostgreSQL concurrency tests across additions, booking, cancellation, and ordinary edits. Codex audited the eleven required endpoints and documented their access rules.

In Phase B9, Codex wrote and ran RED integration tests for the Fetch client, authentication, event reads, booking, history, and administrator dashboard, then connected the frontend to the actual API contracts. Codex added two narrowly scoped read endpoints with PostgreSQL-backed RED tests and a complete isolated HTTP workflow test, checked the assessment, and ran static and build verification. The project owner has not yet provided a personal reflection; they should add their own account of how AI affected their workflow before submission.

Every AI-assisted commit for this work includes the required co-author trailer. Five original saved Codex session files are preserved unchanged in `prompts/`. The current session is still active and cannot yet be captured as a complete record; after it ends, the project owner must export or copy its complete original record, along with any other assessment conversations not already present. Do not replace them with summaries.

Several Phase F7 commits have an extra `-m` line before the co-author trailer because of PowerShell argument handling. Their trailers are present, but the exact blank-line format requested by the assessment was not met. The commit history has been preserved as requested.

The Phase B4 RED and GREEN commits also contain the required trailer, but Git's default message cleanup collapsed two empty lines before the trailer to one. These commits were not rewritten. The B4 documentation commit uses verbatim cleanup to retain two empty lines.

The B8 inventory audit test commit also has the required AI trailer with one empty line before it. Its history has been preserved; the B8 RED and GREEN commits retain the requested two empty lines.

## Assessment progress

- Phases F1–F7: customer and administrator interfaces implemented.
- Phases B1–B8: PostgreSQL, authentication, all eleven mandatory REST endpoints, transactional inventory, and concurrency tests implemented.
- Phase B9: frontend integrated with the real API; isolated PostgreSQL HTTP workflow verified. Browser verification and final screenshots remain outstanding because the browser access host was unavailable.
- Original conversation records: five saved Codex sessions are in `prompts/`; the current session and any other missing assessment sessions still need complete original exports after they end. See [TEST_REPORT.md](TEST_REPORT.md).
