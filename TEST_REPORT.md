# Evently final test report

## Phase B12 local CI verification (13 December 2026)

The new `.github/workflows/ci.yml` has not run on GitHub. Locally, a root `npm ci` passed after stopping the running Vite process, which had locked a Windows native module during the first attempt. Prisma client generation passed using `NODE_OPTIONS=--use-system-ca`; the initial ordinary generation attempt failed Windows certificate verification. Prisma validation passed, and migration deployment found no pending migrations in either the development `evently` or isolated `evently_test` databases. The workflow YAML parsed locally with PyYAML; this does not execute GitHub Actions.

| Check | Actual local result |
| --- | --- |
| Frontend coverage suite | 26 files, 178 passed, 0 failed or skipped; 94.09% statements/lines, 92.81% branches, 94.48% functions |
| Backend coverage suite | 11 files, 165 passed, 0 failed or skipped; 86.04% statements/lines, 90.46% branches, 91.30% functions |
| Frontend and backend lint | Both passed |
| Frontend and backend type checks | Both passed |
| Frontend and backend production builds | Both passed |
| Coverage report paths | `frontend/coverage/index.html` and `backend/coverage/index.html` exist locally |
| GitHub Actions | NOT RUN; repository has no remote |

The backend coverage run includes PostgreSQL booking, cancellation, rollback, and inventory concurrency tests against `evently_test`. The workflow uses disposable PostgreSQL service credentials and creates `evently_test` separately; the local commands retained the existing ignored database configuration.

## Booked-event deletion follow-up (13 December 2026)

The administrator deletion change was tested against the isolated `evently_test` PostgreSQL database. The backend first failed the new booked-event cases (2 failures), and the frontend first failed the new confirmation-copy case (1 failure). After implementation, the targeted backend suites passed 26/26 and targeted frontend suite passed 4/4. The full rerun passed 165/165 backend tests and 178/178 frontend tests, with zero failures or skips. Frontend and backend type checks, lint, production builds, and Prisma schema validation passed. The new migration was applied successfully to both `evently_test` and the development `evently` database. A concurrent first attempt at the full backend suite had setup timeouts under simultaneous test/build load; it was stopped and rerun alone, when all 165 tests passed. Coverage was not rerun for this follow-up, so the percentages below remain the earlier B11 measurements.

The new HTTP tests verify that deletion returns 204 for an event with bookings, removes it from public and admin event reads, rejects new booking/editing/seat additions, retains customer booking history, and still permits eligible cancellation. An unbooked event is physically deleted.

## Phase B11 verification

Executed 13 December 2026 (Asia/Kolkata) against committed revision `2befddd`, before the B11 documentation update. Tests use Vitest, Testing Library, Supertest, Prisma, and isolated PostgreSQL `evently_test`. The most recently measured runtime versions were Node.js `v22.17.1` and PostgreSQL server `17.12` in B10. No production source changed in B11.

| Check | Actual B11 result | Duration |
| --- | --- | --- |
| `npm test` | Frontend 26 files, 177 passed; backend 11 files, 165 passed; 0 failed or skipped | 81.83 s command; frontend Vitest 46.41 s, backend 28.63 s |
| `npm run test:coverage` | Frontend 177 passed; backend 165 passed; 0 failed or skipped | 166.40 s command; frontend Vitest 115.39 s, backend 41.37 s |
| `npm run typecheck` | Both workspaces passed | 24.45 s |
| `npm run lint` | Both workspaces passed | 25.71 s |
| `npm run build` | Both production builds passed | 29.45 s |
| `npm run db:validate -w backend` | Prisma schema valid | 9.67 s |
| Four critical PostgreSQL concurrency files, repeated three times | 61/61 tests passed in each run; 0 failed or skipped | Vitest 15.98 s, 15.05 s, 15.89 s; commands 20.51 s, 19.23 s, 20.41 s |

| B11 all-files coverage | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| Frontend | 94.09% | 92.95% | 94.48% | 94.09% |
| Backend | 86.06% | 90.96% | 91.30% | 86.06% |

The PostgreSQL route and HTTP workflow suites passed again, covering all eleven mandatory endpoints, authorization, booking/cancellation inventory, and persistence through a second connection. The repeated concurrency files include booking and cancellation rollback, competing final-seat bookings, concurrent cancellation, and mixed inventory operations. A read-only check after the B11 runs found zero users, events, and bookings in the isolated test database. B11 did not perform a new live-service workflow; that B10 result is recorded below. The browser host and native UI pipe were unavailable again in B11, so desktop/mobile rendering, keyboard behavior, the full browser workflow, and actual screenshots remain unverified. The earlier clean-install failure was revisited in the follow-up below.

## Clean-clone and running-app follow-up

On 13 December 2026, the already running Evently frontend and API returned HTTP 200 at `http://localhost:5173/` and `http://localhost:5000/api/health`. A validly shaped login for an unknown account returned the expected HTTP 401, confirming the API could query PostgreSQL. `frontend/.env.local` was created from the public example and remains Git-ignored.

A clone of committed revision `62cb939` contained no copied `.env` file or database records. The first ordinary install attempt did not produce a trustworthy result because its temporary cleanup encountered a locked directory. A second lockfile install with `npm ci --ignore-scripts` passed in 33.96 seconds. Node.js with `--use-system-ca` successfully verified Prisma's engine download over HTTPS without disabling TLS checks. With that trusted CA setting, explicit `npm run db:generate -w backend`, committed migrations against two new disposable PostgreSQL databases, `npm test`, `npm run build`, built API startup, and Vite startup all passed. The clone tests used the separate new `_test` database.

The first clone test run had one CORS assertion failure because the verification process supplied a temporary `FRONTEND_ORIGIN` different from the documented origin expected by the existing test. The verification environment was corrected; the full clone test command then passed without changing application code or tests. Both disposable databases were dropped, and their verification ports closed. Automatic approval review rejected recursive removal of the temporary clone outside the workspace, so that clone remains outside the repository and is not tracked. Browser access remained unavailable, so this startup check is HTTP verification, not a screenshot or visual check.

## Local administrator and registration clarification

The registration page now explains that signup creates a customer account and administrators use separately provisioned accounts. A frontend RED test failed because the explanation was absent, then passed after the UI copy was added. The focused authentication file passed 5/5 tests; the full frontend suite passed 178/178 tests across 26 files, with 0 failed or skipped. Frontend typecheck, lint, and production build passed. A subsequent frontend coverage run passed 178/178 tests in 118.39 seconds of Vitest time (121.85 seconds command time), with 94.09% statements/lines, 92.82% branches, and 94.48% functions. Backend production code was unchanged; the latest backend suite result remains the B11 165/165 pass above.

A local administrator was created in the development database with a generated password stored only in Git-ignored `backend/.env.local`. Live login returned the `ADMIN` role, and the protected `GET /api/admin/events` returned HTTP 200. A separate live public registration attempt carrying `role: ADMIN` returned HTTP 400 without creating an account. This local account is for development access and is not seeded by the repository.

## Phase B10 baseline

Executed 13 December 2026 (Asia/Kolkata) against committed revision `22630f9`, before its documentation update. Node.js `v22.17.1`; PostgreSQL server `17.12`. The full browser workflow and screenshots were not verified.

| Check | Command | Result | Duration |
| --- | --- | --- | --- |
| Frontend tests | `npm run test -w frontend` | 26 files; 177 passed, 0 failed, 0 skipped | Vitest 40.00 s; command 44.19 s |
| Frontend coverage | `npm run test:coverage -w frontend` | 177 passed, 0 failed, 0 skipped | Vitest 111.10 s; command 114.49 s |
| Backend tests | `npm run test -w backend` | 11 files; 165 passed, 0 failed, 0 skipped | Vitest 35.76 s; command 38.74 s |
| Backend coverage | `npm run test:coverage -w backend` | 165 passed, 0 failed, 0 skipped | Vitest 52.23 s; command 56.89 s |
| Frontend typecheck, lint, build | `npm run typecheck -w frontend`; `npm run lint -w frontend`; `npm run build -w frontend` | All passed | 11.94 s; 12.78 s; 15.57 s |
| Backend typecheck, lint, build | `npm run typecheck -w backend`; `npm run lint -w backend`; `npm run build -w backend` | All passed | 7.65 s; 6.58 s; 9.08 s |
| Prisma schema | `npm run db:validate -w backend` | Passed | 6.77 s |
| Concurrency repeat | `npm run test -w backend -- src/events/booking.test.ts src/bookings/bookings.test.ts src/events/addSeats.test.ts src/events/inventoryAudit.test.ts` | 4 files, 61/61 passed on each of 3 runs | 10.58 s, 11.09 s, 10.57 s Vitest; 13.29 s, 12.85 s, 12.89 s commands |
| Live services and HTTP workflow | Built API and Vite against isolated PostgreSQL `evently_test` | Frontend/API startup, CORS, customer/admin workflow, restart persistence, role/JWT checks passed; fixtures removed | Not timed separately |

| Coverage | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| Frontend, all files | 94.09% | 92.96% | 94.48% | 94.09% |
| Backend, all files | 86.06% | 90.96% | 91.30% | 86.06% |

## Integration and business rule evidence

- `backend/src/workflow.test.ts` passed a full HTTP workflow against PostgreSQL: customer registration/login, secure administrator creation/login, role denial, event create/list/search/details, booking and inventory deduction, My Bookings, one cancellation and exact restoration, seat addition, update, restricted deletion, eligible deletion, invalid JWT rejection, and persistence through a second Prisma connection. Route suites cover the eleven required methods and paths, validation, statuses, and authorization. This is an HTTP integration test, not a browser test.
- `backend/src/events/booking.test.ts` verifies final-seat competition, simultaneous bookings with sufficient inventory, booking price snapshots, event-start checks, and rollback when booking insertion fails. `backend/src/bookings/bookings.test.ts` verifies owner-only cancellation, cancellation once, event-start checks, concurrent cancellations, concurrent booking/cancellation, and rollback when seat restoration fails.
- `backend/src/events/addSeats.test.ts` and `backend/src/events/inventoryAudit.test.ts` verify concurrent additions, booking/addition/cancellation combinations, exact inventory totals, integer limits, and event-start lock waits. All 61 tests across these four files passed on three consecutive runs.
- Database tests connect only to a URL ending in `_test`, require it to differ from `DATABASE_URL`, confirm the connected database name, and delete only fixtures they created. Development data was not reset.
- A separate B10 live-service check started the built API and Vite, registered and logged in a customer, securely created/logged in an administrator, checked role denial, created/listed/searched/opened an event, booked, inspected history/inventory, cancelled once, added seats, edited, checked deletion restriction and eligible deletion, restarted the API, confirmed event and cancelled-booking persistence, and rejected an invalid JWT. It used `evently_test` and removed its fixtures. Frontend HTTP 200 was checked; this does not verify browser interactions or logout UI.

## Manual verification and limitations

- Browser automation was unavailable in B9 and again in B10: the browser access host and native UI pipe were unavailable. No actual application screenshots were captured. Component tests, HTTP tests, and server responses do not prove desktop/mobile rendering or keyboard flow.
- A disposable clone from committed files passed `npm ci`. `npm run db:generate -w backend` then failed while downloading the Prisma schema engine because this machine could not verify the download certificate. Fresh migrations, builds, and service startup could not be checked in that clone. The disposable clone and databases were removed; TLS verification was not disabled.
- The frontend access token is held in memory; a page reload signs the user out. The login route retains a safe return path. There is no refresh token, payment processing, password reset, or email verification in the assessment scope.
- The administrator CLI and server startup code are exercised through local commands but do not have direct unit coverage; backend route and business logic coverage is higher than the all-files value.
- No generated coverage directory is committed.

### Manual browser steps still required

Use a disposable `_test` database and the documented setup commands. Register and sign in as a customer, then capture login, registration, populated upcoming events, search/filter results, event details and ticket selection, successful booking, My Bookings, and cancelled booking. Provision and sign in as an administrator using `npm run admin:create -w backend` with the disposable database URL; capture dashboard, Manage Events, create/edit forms, and Add Seats. Check keyboard navigation and focus, validation errors, 401/403 handling, and narrow mobile layout. Verify inventory before/after booking, cancellation, and seat addition. Do not include credentials or tokens in screenshots.
