# Assessment compliance checklist

Audited 13 December 2026 against the four-page original Incubyte assessment. Phase B11 reran the tests against committed revision `2befddd` before its documentation update. `PASS` means there is executed test or inspected repository evidence; `FAIL` means a required deliverable is currently missing; `NOT VERIFIED` means the available evidence cannot establish the result. See [TEST_REPORT.md](TEST_REPORT.md) for measured commands and durations.

| Requirement | Status | Evidence or remaining check |
| --- | --- | --- |
| Required Node.js/TypeScript API and PostgreSQL | PASS | Express routes, Prisma PostgreSQL schema and two committed migrations; 165 PostgreSQL-backed backend tests passed. |
| Eleven mandatory methods and paths | PASS | Route suites and `backend/src/workflow.test.ts` executed successfully; API table below. |
| Event/booking JWT protection and backend ADMIN checks | PASS | `authenticate` and `requireAdmin` on routes; role and token cases in auth, event, booking, and workflow tests. |
| Registration, login, bcrypt hashes, safe responses, secure admin provisioning | PASS | `backend/src/auth` implementation and auth/admin creation tests; live registration rejected `role: ADMIN` with HTTP 400. A local development admin login returned `ADMIN` and accessed the protected admin route. |
| Unique event identifiers/codes and duplicate rejection | PASS | Prisma unique constraints and HTTP create/update tests. |
| Ticket validation, future event, inventory, price snapshot | PASS | Booking route tests verify bad counts, past/start races, insufficient seats, unchanged inventory on failure, and stored total. |
| Owner-only cancellation, history, single seat restoration | PASS | Booking history/cancellation tests, including concurrent repeat and rollback. |
| Admin seat addition and concurrent inventory consistency | PASS | Four PostgreSQL concurrency files passed 61/61 three times; transaction rollback tests passed. |
| Booking-preserving event deletion | PASS | HTTP 204 tests verify booked events disappear from listings while their booking history and eligible cancellation remain available. Unbooked events are physically removed. |
| React/Tailwind single-page frontend connected to API | PASS | 177 frontend component/integration tests, Fetch client, production build, and source audit. |
| Frontend loading/empty/success/error states and route guards | PASS | Component and integration suites cover authentication, discovery, details, booking, history, and admin flows; production source has no mock event feed or admin bypass. |
| Complete browser flow, mobile layout, keyboard accessibility | NOT VERIFIED | Browser host and native UI pipe were unavailable again in B11; manual browser steps in `TEST_REPORT.md`. |
| Actual final application screenshots | FAIL | No screenshots captured. Capture the documented set from a running app before submission. |
| Environment isolation and ignored secrets | PASS | `.env` files are ignored; database suites require a separate `_test` URL and confirm database name. No actual `.env`, dependencies, build, or coverage directories are tracked. |
| Input validation, SQL injection resistance, safe errors and CORS | PASS | Route tests cover invalid fields; Prisma parameterizes queries except fixed internal SQL in tests/migrations; Express returns generic 500 without stack trace; CORS was checked with the configured origin in the live HTTP run. |
| Clean code/static quality | PASS | Frontend and backend TypeScript checks and ESLint passed; package manifests and production source were reviewed for unused imports, fake auth, debug output and unnecessary runtime dependencies. No stable production code was rewritten without a defect. |
| Historical secret scan | NOT VERIFIED | Full Git patch scan found no tracked actual `.env` or obvious private key/token. Three original prompt exports contain credential-like local PostgreSQL example URLs; whether those credentials were ever live is unverified. The active conversation contains a database credential. Review/redact permitted sensitive content and rotate affected credentials before publication. |
| Fresh committed-source installation | PASS | A later clone of committed source passed `npm ci --ignore-scripts`, explicit Prisma generation with Windows' trusted CA, migrations on two new disposable databases, full tests, production builds, and startup of both services. The first ordinary install attempt and an incorrectly configured CORS test run are documented in `TEST_REPORT.md`. |
| Actual frontend/API startup and database restart persistence | PASS | B10 started Vite and the built API against `evently_test`, completed the customer/admin HTTP workflow, restarted the API, and confirmed event and booking history persistence. Fixtures were removed. |
| Tests, coverage, typecheck, lint, build, Prisma validation | PASS | B11 rerun: 177 frontend and 165 backend tests passed; coverage and all listed static/build commands passed; 61 concurrency tests passed on each of three runs. The later registration update passed 178 frontend tests, coverage, typecheck, lint, and build. Test database was empty afterward. See test report. |
| README and measured test report | PASS | Root `README.md` documents setup, architecture, API, rules, limitations, and `My AI Usage`; `TEST_REPORT.md` records measured B10 results. |
| Complete original AI conversations | FAIL | Five original Codex JSONL files in `prompts/` match saved source files byte for byte. The active assessment session cannot yet be exported complete; any separate ChatGPT assessment sessions must also be identified and exported if used. |
| Project owner's personal AI reflection | PASS | The owner supplied their own reflection during B11; README now includes it without inventing independent review claims. |
| AI co-author trailers | PASS | All 128 pre-B11 commits contain a co-author trailer. |
| Exact two-blank-line trailer spacing in history | FAIL | 81 pre-B11 commits do not match the exact spacing; history was not rewritten. Rewriting requires explicit approval. |
| New repository first committed after assessment receipt | NOT VERIFIED | First commit: `d4a4936`, 12 December 2026 17:56:32 +05:30. Assessment receipt timestamp and repository provenance were not available. |
| Public repository or Git bundle submission | FAIL | Neither was created or published, per the B10 stop condition. |

## Mandatory endpoint evidence

All event and booking routes require a JWT. The customer-facing event reads allow `USER` and `ADMIN`; mutations below marked admin enforce `ADMIN` on the server. The HTTP workflow uses an isolated PostgreSQL database and persists state through a second connection.

| Endpoint | Result | Test evidence |
| --- | --- | --- |
| `POST /api/auth/register` | PASS | Auth suite and HTTP workflow: fields, 201, safe user, role denial, duplicate email. |
| `POST /api/auth/login` | PASS | Auth suite and workflow: 200 token, bad credentials 401. |
| `POST /api/events` | PASS | Event suite and workflow: admin 201, customer 403, validation/duplicate 400/409. |
| `GET /api/events` | PASS | Listing suite and workflow: protected upcoming list. |
| `GET /api/events/search` | PASS | Listing suite and workflow: name, venue, category, date and price filters. |
| `PUT /api/events/:id` | PASS | Event suite and workflow: admin edit, duplicate rejection, inventory unchanged. |
| `DELETE /api/events/:id` | PASS | Event suite and workflow: admin 204, linked booking 409. |
| `POST /api/events/:id/book` | PASS | Booking suite and workflow: ticket validation, 201 booking, guarded decrement, rollback. |
| `POST /api/events/:id/add-seats` | PASS | Add-seats suite and workflow: admin increment, validation, concurrency. |
| `GET /api/bookings/me` | PASS | Booking suite and workflow: authenticated owner history, confirmed/cancelled records. |
| `POST /api/bookings/:id/cancel` | PASS | Cancellation suite and workflow: owner, before start, status, single restoration. |

## Submission actions

1. Run the application in a browser, follow the manual workflow in `TEST_REPORT.md`, capture real desktop/mobile screenshots, and link only files that exist.
2. Export the active complete original AI session and any other missing assessment session into `prompts/`. Redact only permitted sensitive data; rotate any credential exposed in a conversation before publication.
3. Confirm assessment receipt time and repository provenance. Decide whether to request an approved Git history repair for the 81 spacing violations; do not rewrite history without approval.
4. Re-run checks after any changes, then obtain approval before creating a Git bundle or publishing to GitHub.

The historical content scan flagged credential-like local PostgreSQL URLs in three original exports: `prompts/rollout-2026-12-12T02-04-58-01a266d0-ed2e-76e3-ab0d-828344474cfc.jsonl`, `prompts/rollout-2026-12-12T02-20-54-01a266df-82a6-7b91-9ca7-620771f6e429.jsonl`, and `prompts/rollout-2026-12-12T17-18-08-01a26a14-f6b8-7200-823a-c77294c08385.jsonl`. They may be examples; whether any value was live is unverified. No value is reproduced here. The active conversation also contains a database credential, so publication must wait for review and rotation. History was not rewritten.
