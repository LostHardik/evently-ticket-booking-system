# Evently final test report

Executed 13 December 2026 (Asia/Kolkata) against committed revision `22630f9`, before this documentation update. Node.js `v22.17.1`; PostgreSQL server `17.12`. Tests use Vitest, Testing Library, Supertest, Prisma, and isolated `evently_test`. The full browser workflow and screenshots were not verified.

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
