# Evently · Event Ticket Booking System

**[Open Evently](https://evently-ticket-booking-system.vercel.app/)** · [Try the demo](https://evently-ticket-booking-system.vercel.app/login) · [Screenshots](#screenshots) · [Local setup](#run-locally) · [API](#api-and-booking-rules) · [Test results](#verification) · [My AI Usage](#my-ai-usage)

Evently is a full-stack ticket booking application built for the Incubyte Software Craftsperson Apprentice assessment. Customers can find upcoming events, reserve tickets and cancel before the start time. Administrators can publish events, upload cover images and add seats. PostgreSQL transactions keep seat counts consistent when customers book or cancel at the same time.

## Try the live demo

Open the [sign-in page](https://evently-ticket-booking-system.vercel.app/login) and choose a role. Neither demo account needs a password.

| Role | What to try |
| --- | --- |
| **Demo User** | Filter upcoming events by date or price, choose a ticket quantity, confirm the booking and find it in **My Bookings**. |
| **Demo Admin** | Open **Manage Events** to create or edit an event, preview a cover image, add seats or delete an event. |

The demo accounts share sample events and bookings. Use fictional data only. Demo Admin can change these shared events. Registered accounts use separate application tables.

## Screenshots

Select a screenshot to view it at full size. The customer and administrator screens were captured in Chrome with test accounts. The two cover previews were captured in Edge during upload testing.

### Find an event

| Desktop event list | Mobile event list |
| --- | --- |
| [![Upcoming events with availability, prices and booking buttons](docs/screenshots/events.png)](docs/screenshots/events.png) | [![Evently on a mobile screen with the Filters button and an event card](docs/screenshots/mobile.png)](docs/screenshots/mobile.png) |

### Book and manage tickets

| Sign in | Search and filter |
| --- | --- |
| [![Sign-in form and both demo roles](docs/screenshots/login.png)](docs/screenshots/login.png) | [![Event results narrowed by the selected filters](docs/screenshots/filters.png)](docs/screenshots/filters.png) |
| **Choose two tickets** | **Confirm the booking** |
| [![Event details and quantity controls for two tickets](docs/screenshots/tickets.png)](docs/screenshots/tickets.png) | [![Booking confirmation and updated seat availability](docs/screenshots/confirmation.png)](docs/screenshots/confirmation.png) |
| **My Bookings** | **Manage Events** |
| [![Customer booking with cancellation available](docs/screenshots/bookings.png)](docs/screenshots/bookings.png) | [![Administrator event table with edit, add seats and delete actions](docs/screenshots/admin.png)](docs/screenshots/admin.png) |

### Upload an event cover

| Desktop form | Mobile form |
| --- | --- |
| [![Desktop preview of a cricket cover with Replace image and Remove image controls](docs/screenshots/cover-editor.png)](docs/screenshots/cover-editor.png) | [![Mobile preview with image actions below the cricket cover](docs/screenshots/cover-editor-mobile.png)](docs/screenshots/cover-editor-mobile.png) |

## Hosted application

Vercel serves the React build and forwards `/api/*` and `/demo/api/*` to the Express app through [api/handler.mjs](api/handler.mjs). Both use the same origin. Neon PostgreSQL stores application data in `public` and demo data in `evently_demo`.

The deployment uses the repository root, Node.js 22 and [vercel.json](vercel.json). Configure `DATABASE_URL` for runtime queries, `DATABASE_URL_UNPOOLED` for migrations, a unique `JWT_SECRET` of at least 32 random bytes and `DEMO_ENABLED=true` in the Vercel production environment. Keep credentials out of Git and browser variables.

The [build script](backend/scripts/build-vercel.mjs) generates Prisma Client and builds both workspaces. Production builds apply migrations and seed missing demo records without resetting bookings. Deployments are manual. From a linked checkout, run `vercel deploy --prod` to publish a new version.

To check the live login page, API access controls and demo database reads without creating or changing bookings, run this from the repository root.

```sh
node backend/scripts/check-deployment.mjs https://evently-ticket-booking-system.vercel.app
```

## Run locally

The two npm workspaces share one root lockfile. The verified environment used Node.js 22.17.1, npm 10.9.2 and PostgreSQL 17.12 on Windows. Use a current Node 22 release and PostgreSQL 17 to match CI. The API uses Express 4, TypeScript and Prisma 6.19. The React 19 frontend uses React Router, HTML5, CSS, Tailwind 4 and Vite 6.

### 1. Install and configure

To start from a fresh checkout in PowerShell, run these commands. If you already have the repository, start at `npm ci` in the root directory. Keep any existing environment files.

```powershell
git clone https://github.com/LostHardik/evently-ticket-booking-system.git
cd evently-ticket-booking-system
npm ci
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
```

If Windows rejects the Prisma download certificate, use `$env:NODE_OPTIONS = '--use-system-ca'` in the same terminal before installing and generating Prisma. Keep TLS verification enabled.

Use pgAdmin or psql with a local database owner to create two empty databases.

```sql
CREATE DATABASE evently;
CREATE DATABASE evently_test;
```

Edit the ignored files locally. URL-encode special characters in database credentials.

| File                  | Variable                 | Value                                                             |
| --------------------- | ------------------------ | ----------------------------------------------------------------- |
| `backend/.env`        | `DATABASE_URL`           | `postgresql://USER:PASSWORD@localhost:5432/evently?schema=public` |
|                       | `TEST_DATABASE_URL`      | Same connection format with the separate database `evently_test`  |
|                       | `JWT_SECRET`             | A fresh random secret of at least 32 bytes                        |
|                       | `PORT`, `JWT_EXPIRES_IN` | `5000`, `1h`                                                      |
|                       | `FRONTEND_ORIGIN`        | `http://localhost:5173` or the exact browser origin you use       |
| `frontend/.env.local` | `VITE_API_BASE_URL`      | `http://localhost:5000`                                           |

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

Run the two servers in separate terminals from the repository root.

| Terminal | Command | Default URL |
| --- | --- | --- |
| Backend | `npm run dev:api` | [API health](http://localhost:5000/api/health) |
| Frontend | `npm run dev` | [Evently](http://localhost:5173) |

If you change the backend `PORT`, set `VITE_API_BASE_URL` to the matching URL and restart the frontend. The health endpoint checks HTTP availability only.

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

## API and booking rules

Send `Authorization: Bearer TOKEN` on event and booking routes. Invalid or expired tokens receive 401. The server checks the current database role and returns 403 for an unauthorized mutation. Errors use `{ "error": { "code": "...", "message": "..." } }`.

| Method and path                  | Access        | Main request and result                                                                            |
| -------------------------------- | ------------- | -------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`        | Public        | `{name,email,password}`; 201 safe user                                                             |
| `POST /api/auth/login`           | Public        | `{email,password}`; 200 safe user and access token                                                 |
| `POST /api/events`               | Admin         | Code, name, venue, category, UTC `dateTime`, INR `ticketPrice`, `availableSeats`; 201 event        |
| `GET /api/events`                | Signed in     | 200 upcoming events                                                                                |
| `GET /api/events/search`         | Signed in     | Optional name, venue, category, `fromDate`, `toDate`, `minPrice`, `maxPrice`; 200 upcoming matches |
| `PUT /api/events/:id`            | Admin         | All editable event fields; excludes inventory; 200 event                                           |
| `DELETE /api/events/:id`         | Admin         | 204; removes unbooked events and hides booked events while preserving booking history              |
| `POST /api/events/:id/book`      | Signed in     | `{ "tickets": 2 }`; 201 confirmed booking                                                          |
| `POST /api/events/:id/add-seats` | Admin         | `{ "seats": 50 }`; 200 updated event                                                               |
| `GET /api/bookings/me`           | Signed in     | 200 own confirmed and cancelled bookings                                                           |
| `POST /api/bookings/:id/cancel`  | Booking owner | 200 cancelled booking                                                                              |

The frontend also uses `GET /api/events/:id` for detail links and `GET /api/admin/events` for the administrator list including past events.

- Event codes are trimmed, uppercased and unique. A duplicate create or edit returns 409. The API stores money as integer paise and accepts INR with up to two decimal places.
- Booking requires a positive whole quantity, a future event and sufficient seats. The transaction checks the current price and inventory when deducting seats, then stores the booking total. Later edits cannot change this total or overwrite inventory.
- Only the owner can cancel a confirmed booking before its start. The transaction changes status and restores the booked seats once. Cancelled records stay in history.
- Evently uses UTC dates for filtering and administration. It allows past event records and limits seat additions to future events. Administrators remove unbooked events permanently. Deleting an event with bookings hides it from listings, detail links and new purchases. Its code stays reserved, existing bookings keep their status and eligible cancellations remain available.

## Verification

The [GitHub Actions run for `03caaaa`](https://github.com/LostHardik/evently-ticket-booking-system/actions/runs/49114191596) passed **377 tests across 38 files** on 13 December 2026. Both workspaces also passed lint, type checking and production builds.

| Suite | Tests passed | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend | 196 | 94.88% | 92.71% | 95.00% | 94.88% |
| Backend | 181 | 76.98% | 89.15% | 81.81% | 76.98% |

The backend suite exercises concurrent bookings, cancellations, seat additions and transaction rollback against PostgreSQL. To run the checks locally, prepare the separate test database first, then run the following from the repository root.

```powershell
npm test
npm run test:coverage
npm run lint
npm run typecheck
npm run build
```

The [test report](TEST_REPORT.md) explains the coverage change and records three separate live deployment checks. The [assessment audit](ASSESSMENT_CHECKLIST.md) maps requirements to evidence. After building, `npm start` runs the compiled API. The static frontend in `frontend/dist/` needs a web server with an SPA fallback to `index.html`.

## Continuous Integration

[Evently CI](.github/workflows/ci.yml) runs on pushes and pull requests to `master` and supports manual runs. Independent Node 22 jobs install from the root lockfile, lint, type check, test with coverage and build. The backend job creates two temporary PostgreSQL 17 databases, generates and validates Prisma, and migrates both databases. Open [GitHub Actions](https://github.com/LostHardik/evently-ticket-booking-system/actions) for job logs and the `frontend-coverage` and `backend-coverage` artifacts.

## My AI Usage

I used AI tools extensively throughout the development of Evently to assist with requirement analysis, project planning, implementation, testing, debugging, documentation and code quality improvements. My approach was to use AI as a development collaborator while keeping the assessment requirements, simplicity, maintainability and correctness as the primary objectives.

### AI Tools Used

| AI Tool      | Purpose                                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT      | Requirement analysis, architecture planning, UI design guidance, implementation prompts, business rule analysis, testing strategies and assessment compliance |
| OpenAI Codex | Code implementation, test development, debugging, refactoring, database integration, documentation and Git operations                                         |
| Claude | I used Claude for one prompt. I still need the original conversation to verify its specific contribution. |

### 1. ChatGPT

I used ChatGPT primarily as a planning assistant and technical guide throughout the project.

#### Requirement Analysis

- Analysed the original Incubyte Event Ticket Booking System assessment.
- Identified mandatory API endpoints, frontend functionality and business rules.
- Distinguished mandatory requirements from optional enhancements.
- Reviewed the assessment's TDD, clean code, Git and AI usage policies.

#### Project Planning and Architecture

- Divided the application into incremental frontend and backend development phases.
- Planned the architecture using React, TypeScript, Tailwind CSS, Express, Prisma and PostgreSQL.
- Discussed database relationships between users, events and bookings.
- Planned JWT authentication and role-based authorization.
- Evaluated architectural decisions with an emphasis on simplicity and maintainability.

#### Frontend Development Guidance

- Planned the visual design and user experience of Evently.
- Used a ticket-booking platform as visual inspiration while developing Evently's own identity.
- Planned registration, login, event listing, search, filtering, booking, booking history and administrator interfaces.
- Defined responsive layouts, validation requirements, loading states, error states and accessibility considerations.
- Avoided unnecessary features that were outside the assessment requirements.

#### Backend Development Guidance

- Planned the implementation of all eleven mandatory REST API endpoints.
- Discussed input validation, authentication, authorization and error handling.
- Analysed ticket booking and cancellation business rules.
- Explored database transactions and concurrency issues to prevent overbooking and duplicate seat restoration.
- Planned PostgreSQL persistence and database integrity constraints.

#### Prompt Engineering

Rather than requesting the entire application in a single prompt, I divided development into smaller, feature-oriented phases.

ChatGPT helped prepare detailed implementation prompts containing:

- Feature requirements.
- Expected behaviour.
- Business rules.
- Edge cases.
- Testing requirements.
- Clean code guidelines.
- Git commit instructions.
- AI attribution requirements.
- Documentation requirements.
- Explicit restrictions against unnecessary dependencies and features.

These prompts were then provided to Codex for implementation.

#### Testing and Quality Assurance Guidance

- Planned meaningful test cases for mandatory functionality.
- Discussed the Red-Green-Refactor development workflow.
- Identified important edge cases involving invalid ticket quantities, insufficient seats, duplicate event codes, unauthorized operations and repeated cancellations.
- Planned concurrency and transaction rollback tests.
- Prepared final code quality, security and assessment compliance audit instructions.

### 2. OpenAI Codex

I used OpenAI Codex as the primary AI-assisted implementation tool within the development environment.

Codex was used to assist with the following activities:

#### Application Implementation

- Frontend component and page development.
- Backend REST API implementation.
- PostgreSQL and Prisma integration.
- Authentication and authorization.
- Event management functionality.
- Ticket booking and cancellation logic.
- Frontend and backend integration.
- Input validation and error handling.

#### Test-Driven Development

Codex was instructed to follow a disciplined Red-Green-Refactor workflow, particularly for backend business logic.

The intended workflow was:

1. Write a test describing the expected behaviour.
2. Execute the test and observe the expected failure.
3. Implement the minimum functionality required to satisfy the test.
4. Execute the test again.
5. Refactor the implementation where necessary while preserving behaviour.
6. Record meaningful development changes through Git commits.

Codex also assisted with developing unit tests, integration tests, regression tests and database-related test cases.

The repository's actual test suite, test report and Git history provide the evidence of the development process.

#### Debugging and Integration

Codex was used to assist with identifying and resolving implementation issues, reviewing API contracts, integrating frontend and backend functionality, and investigating test failures.

#### Code Quality and Refactoring

I instructed Codex to prioritize:

- Meaningful naming conventions.
- Small, focused functions.
- Clear separation of responsibilities.
- Readable business logic.
- Practical application of SOLID principles.
- Removal of proven unused code and files.
- Avoidance of unnecessary abstractions.
- Minimal dependencies.
- Preservation of existing functionality during refactoring.

The objective was not to maximize the amount of generated code, but to produce a maintainable application appropriate for the scope of the assessment.

#### Documentation and Development Workflow

Codex also assisted with:

- Project setup instructions.
- Environment configuration.
- Database migration instructions.
- API documentation.
- Test reporting.
- Git commit preparation.
- Continuous integration configuration.
- Repository cleanup and submission readiness checks.

### 3. My Role in AI-Assisted Development

Although AI assisted extensively with implementation, I was responsible for directing the development process and making project-level decisions.

My contributions included:

- Defining the scope of the application according to the assessment.
- Selecting the technology stack.
- Choosing PostgreSQL as the persistent database.
- Deciding to develop the frontend first, followed by the backend and integration.
- Directing the visual design and user experience.
- Dividing development into manageable feature-based phases.
- Providing requirements and constraints to the AI tools.
- Rejecting unnecessary features, libraries and architectural complexity.
- Directing the final code quality and assessment compliance review.
- Checking the application through its working user interface.

I recognize that AI-generated implementation does not remove my responsibility for understanding the code, validating its behaviour and explaining the technical decisions behind it.

### 4. Responsible AI Usage

Throughout development, I established the following guidelines for AI assistance:

- Do not introduce features outside the assessment without a clear justification.
- Prefer simple and readable implementations over unnecessarily complex architecture.
- Do not use hardcoded application data as a substitute for database persistence.
- Do not bypass authentication or authorization.
- Preserve database integrity and transaction safety.
- Do not fabricate test results, coverage metrics or development history.
- Do not remove meaningful tests simply to reduce the size of the repository.
- Preserve original AI conversations, including mistakes, debugging discussions and changes in decisions.
- Attribute AI contributions through Git co-author trailers as required by the assessment.

These guidelines were intended to ensure that AI supported software quality rather than merely accelerating code generation.

### 5. Reflection on AI's Impact on My Workflow

Using ChatGPT and Codex significantly changed my approach to developing a full-stack application. Instead of spending most of my time generating boilerplate or searching for individual implementation details, I could focus more on understanding requirements, planning features, evaluating technical decisions and organizing the development workflow.

One important lesson from this project was that AI can generate code quickly, but generating more code does not necessarily produce better software. AI can introduce unnecessary abstractions, redundant files, additional dependencies and implementation decisions that are not required by the problem.

For this reason, I emphasized simplicity throughout development and requested a final repository audit focused on readability, maintainability and the removal of unnecessary code.

Another important lesson was the difference between an application appearing to work and an application being correct under different conditions. Ticket booking, for example, requires more than reducing the available seat count. It also requires validation, authorization, persistent booking records, transaction safety and protection against concurrent requests.

The project helped me explore how frontend functionality, backend business logic, database constraints and automated testing work together to support application correctness.

I also learned that AI suggestions must be evaluated against the original requirements. An AI-generated solution may be technically possible but unnecessarily complicated or inconsistent with the intended business rules.

AI was particularly useful for breaking a large problem into smaller tasks and identifying edge cases that might otherwise be overlooked. However, I recognize the importance of independently understanding the generated implementation rather than accepting every suggestion without examination.

In future projects, I would place even greater emphasis on reviewing smaller code changes immediately after generation, understanding the implementation before moving to the next feature, and identifying unnecessary complexity earlier in the development process.

Overall, AI helped accelerate development and provided valuable technical guidance. This experience reinforced my understanding that responsible AI-assisted software development requires clear requirements, disciplined testing, critical thinking, transparency and ownership of the final result.

### 6. AI Conversation History and Transparency

The [conversation archive](prompts/) contains five original [Codex sessions](prompts/Codex/) and [one ChatGPT share link](prompts/ChatGPT/shared-links.txt). The ChatGPT history still needs verification. The Claude conversation and the active Codex session are outstanding. Credentials must be redacted before sharing further records.

Codex also helped deploy the application to Vercel, configure Neon PostgreSQL and verify the live demo. All 170 commits through `03caaaa` credit Codex. Of those, 83 have one blank line before the first co-author trailer where the assessment requested two. The [co-authorship audit](ASSESSMENT_CHECKLIST.md#q-co-authorship) identifies the affected commits and explains what can be verified about ChatGPT and Claude. The original commit messages remain intact.

**My reflection** — I decided how the application should work and described the flow to AI. AI created the implementation, and I verified the result. Working this way helped me learn how to design the architecture and research the project.
