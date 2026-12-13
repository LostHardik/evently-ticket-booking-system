# Evently

Evently is a ticket booking application for the Incubyte Software Craftsperson Apprentice assessment. Customers can search upcoming events, book tickets and cancel before the event starts. Administrators manage events and add seats. PostgreSQL stores users, events and booking history across restarts.

![Evently showing available and sold-out events](docs/screenshots/events.png)

## Run locally

The two npm workspaces share one root lockfile. The verified environment used Node.js 22.17.1, npm 10.9.2 and PostgreSQL 17.12 on Windows. Use a current Node 22 release and PostgreSQL 17 to match CI. The API uses Express 4, TypeScript and Prisma 6.19. The React 19 frontend uses React Router, HTML5, CSS, Tailwind 4 and Vite 6.

### 1. Install and configure

From the repository root in PowerShell, run the following on a fresh checkout.

```powershell
npm ci
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
```

If Windows rejects the Prisma download certificate, use `$env:NODE_OPTIONS = '--use-system-ca'` in the same terminal before installing and generating Prisma. Keep TLS verification enabled.

Use pgAdmin or psql with a local database owner to create two empty databases.

```sql
CREATE DATABASE evently;
CREATE DATABASE evently_test;
```

Edit the ignored files locally. URL-encode special characters in database credentials.

| File | Variable | Value |
| --- | --- | --- |
| `backend/.env` | `DATABASE_URL` | `postgresql://USER:PASSWORD@localhost:5432/evently?schema=public` |
| | `TEST_DATABASE_URL` | Same connection format with the separate database `evently_test` |
| | `JWT_SECRET` | A fresh random secret of at least 32 bytes |
| | `PORT`, `JWT_EXPIRES_IN` | `5000`, `1h` |
| | `FRONTEND_ORIGIN` | `http://localhost:5173` or the exact browser origin you use |
| `frontend/.env.local` | `VITE_API_BASE_URL` | `http://localhost:5000` |

Generate the secret locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Keep database credentials and JWT secrets out of the frontend.

### 2. Prepare PostgreSQL

```powershell
npm run db:generate -w backend
npm run db:validate -w backend
npm run db:migrate:deploy -w backend
npm run db:migrate:test -w backend
```

Use a dedicated test database ending in `_test`. The integration tests insert and remove fixtures and temporarily install triggers to verify rollback. The database user needs permission to create tables, functions and triggers in that schema.

### 3. Create an administrator and start the app

```powershell
npm run admin:create -w backend
```

Enter a name, unused email and password of at least eight characters and at most 72 UTF-8 bytes. The CLI hides the password and refuses to promote an existing account. Public registration always creates a customer. There is no default administrator.

Run `npm run dev:api` and `npm run dev` in separate terminals at the root. Open [Evently](http://localhost:5173) and check [API health](http://localhost:5000/api/health). The health endpoint checks HTTP availability only.

If Vite switches ports, open the local URL it prints. With `NODE_ENV=development`, the API also accepts HTTP origins on `localhost` and `127.0.0.1` for the ports in `DEV_FRONTEND_PORTS=5173,5174,5175`. Add both settings to older `backend/.env` files and restart the API. In production, set `NODE_ENV=production` and `FRONTEND_ORIGIN` to the exact deployed frontend origin. The API ignores the development port list in production.

Sign in with the administrator account and open **Admin → Manage Events → Create event**. Choose a future UTC time and positive seat count. Log out from the customer site, register a different account at `/register`, and sign in to book. **My Bookings** displays the server-confirmed result. Reloading the browser clears the in-memory access token. Sign in again to resume a protected route.

### Optional demo access

After preparing PostgreSQL, run `npm run demo:setup -w backend` from the repository root. This applies the existing migrations to a separate `evently_demo` schema in the configured database. The database role needs permission to create that schema. Setup adds two passwordless demo identities and nine future events, including limited availability and sold-out examples.

Set `DEMO_ENABLED=true` in `backend/.env` and `VITE_ENABLE_DEMO=true` in `frontend/.env.local`. Restart both servers or rebuild the frontend after changing its flag. Open [Sign in](http://localhost:5173/login), then select **Demo User** to browse and book or **Demo Admin** to manage the sample events. To switch roles, return to the customer site, log out and open Sign in again.

Anyone with access to the demo can change its shared events and bookings. Use fictional data only. Demo tokens are scoped to `/demo/api`. Regular accounts and inventory stay in the application schema. Leave both flags off when the demo is not needed.

Running setup again preserves bookings and skips existing event codes. To **clear all demo events and bookings** and reseed with fresh dates, run `npm run demo:setup -w backend -- --reset`. This command is for the demo schema only.

### Event cover images

In **Manage Events**, open **Create event** or **Edit event**. Under **Event image**, select a JPG, PNG or WebP file up to 5 MB. Check the 16:9 centre crop in the preview, then save. You can replace or remove a cover later. Events without a cover show a ticket illustration. The nine demo samples have [assigned photos](docs/event-photos.md).

The browser compresses the cover to WebP (up to 64 KiB). PostgreSQL stores the preview with the event. The original file stays on your device. The event API accepts an optional `coverImage` WebP data URL. Omit it to keep the current image or send `null` to remove it.

For an existing installation, stop the API, run `npm run db:generate -w backend`, `npm run db:migrate:deploy -w backend` and `npm run db:migrate:test -w backend`. If demo mode is enabled, also run `npm run demo:setup -w backend` without the reset flag. Restart the API.

## Screenshots

Captured in Chrome using a disposable PostgreSQL database and test accounts. Select any image to view it at full size.

| Sign in | Search and filters |
| --- | --- |
| ![Sign in](docs/screenshots/login.png) | ![Filter by category and venue](docs/screenshots/filters.png) |
| **Choose two tickets** | **Booking confirmed** |
| ![Select two tickets](docs/screenshots/tickets.png) | ![Confirmation with updated inventory](docs/screenshots/confirmation.png) |
| **My Bookings** | **Manage Events** |
| ![Booking with cancellation available](docs/screenshots/bookings.png) | ![Administrator event actions](docs/screenshots/admin.png) |

<details>
<summary>Mobile event list at 390 pixels</summary>

![Mobile event list](docs/screenshots/mobile.png)

</details>

## API and booking rules

Send `Authorization: Bearer TOKEN` on event and booking routes. Invalid or expired tokens receive 401. The server checks the current database role and returns 403 for an unauthorized mutation. Errors use `{ "error": { "code": "...", "message": "..." } }`.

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

The frontend also uses `GET /api/events/:id` for detail links and `GET /api/admin/events` for the administrator list including past events.

- Event codes are trimmed, uppercased and unique. A duplicate create or edit returns 409. The API stores money as integer paise and accepts INR with up to two decimal places.
- Booking requires a positive whole quantity, a future event and sufficient seats. The transaction checks the current price and inventory when deducting seats, then stores the booking total. Later edits cannot change this total or overwrite inventory.
- Only the owner can cancel a confirmed booking before its start. The transaction changes status and restores the booked seats once. Cancelled records stay in history.
- Evently uses UTC dates for filtering and administration. It allows past event records and limits seat additions to future events. Administrators remove unbooked events permanently. Deleting an event with bookings hides it from listings, detail links and new purchases. Its code stays reserved, existing bookings keep their status and eligible cancellations remain available.

## Verification

```powershell
npm test
npm run test:coverage
npm run lint
npm run typecheck
npm run build
```

The coverage command runs both suites. See the [measured test report](TEST_REPORT.md) and [assessment checklist](ASSESSMENT_CHECKLIST.md). After building, `npm start` runs the compiled API. The static frontend in `frontend/dist/` needs a web server with an SPA fallback to `index.html`.

## Continuous Integration

[Evently CI](.github/workflows/ci.yml) targets pushes and pull requests to `master` and supports manual dispatch. Independent Node 22 jobs install from the root lockfile, lint, type check, test with coverage and build. The backend job creates two temporary PostgreSQL 17 databases, generates and validates Prisma, and migrates both databases. In GitHub, open **Actions → Evently CI** for job logs, manual runs and the `frontend-coverage` and `backend-coverage` artifacts. Hosted execution remains unverified.

## My AI Usage

I used ChatGPT throughout planning and development to help build Evently. I described the application flow I wanted and used AI to turn it into working code. I also used Claude for one prompt. I still need the original conversation to verify Claude's specific contribution.

OpenAI Codex implemented React pages, Express routes and PostgreSQL transactions. It wrote and ran tests, debugged integration and concurrency issues, configured Prisma and CI, refactored code, captured application screenshots and prepared the documentation.

The [conversation archive](prompts/) contains five complete [Codex sessions](prompts/Codex/) and [one ChatGPT share link](prompts/ChatGPT/shared-links.txt). The active Codex session still needs to be saved after it ends. The ChatGPT history needs verification, and the Claude conversation is outstanding.

**My reflection** — I decided how the application should work and described the flow to AI. AI created the implementation, and I verified the result. Working this way helped me learn how to design the architecture and research the project.
