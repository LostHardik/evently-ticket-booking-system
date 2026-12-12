# Frontend and backend test report

Verified locally on 12 December 2026.

| Check | Result |
| --- | --- |
| Frontend Vitest (`npm run test -w frontend -- --maxWorkers=2`) | 20 files passed, 160 tests passed, 0 failed |
| Frontend ESLint (`npm run lint --workspace frontend`) | Passed |
| Frontend TypeScript (`npx tsc -b --pretty false`) | Passed |
| Frontend production build (`npm run build --workspace frontend`) | Passed |
| Backend Vitest, Supertest and PostgreSQL (`npm run test -w backend`) | 7 files passed, 124 tests passed, 0 failed |
| Backend coverage (`npm run test:coverage -w backend`) | 124 tests passed; all backend files: 84.05% statements and lines, 91.77% branches, 90.47% functions; event routes: 94.32% statements and lines, 94.03% branches; server startup and the interactive administrator CLI are not unit-tested |
| Backend TypeScript build (`npm run build -w backend`) | Passed |
| Backend typecheck (`npm run typecheck -w backend`) | Passed |
| Backend ESLint (`npm run lint -w backend`) | Passed |
| Built API HTTP smoke check (`GET http://localhost:5000/api/health`) | HTTP 200, JSON `{ "status": "ok" }` |
| Prisma validation and client generation | Passed with Prisma 6.19.0 |
| PostgreSQL migrations | Both committed migrations applied to `evently` and `evently_test`; subsequent deploys reported no pending migrations |
| Database isolation and cleanup | B4–B6 tests used only `evently_test` and cleaned their own fixtures. Leftover B4 fixtures from an early failed cleanup were removed from the isolated test database; the development database was not modified. Backend test files run sequentially so shared database fixtures cannot overlap. |
| Local administrator command | Refused noninteractive input; an interactive invalid-input run prompted for name/email, hid password input, and created no account. No real administrator was created. |
| Dependency audit (`npm audit --omit=dev`) | Reported 4 high-severity transitive advisories through the pinned Prisma 6 tooling; no auth-package advisory appeared in that report |
| Desktop and mobile screenshots | Not captured: the browser access host and native computer-use pipe were unavailable |

The four F7 RED stages were run before implementation and failed as expected for create, edit, delete, and add seats. Each later GREEN stage passed its targeted tests and the frontend suite. The current frontend suite also verifies that a card's Book tickets action opens event details. The full frontend test run passed all 160 tests.

For B1, the health RED test failed with 404 instead of 200, then passed after implementation. The request-handling RED stage had four expected failures (JSON 404, malformed JSON 400, safe JSON 500, allowed-origin CORS) and two passing tests; all six passed after implementation. The health HTTP check used the built server. No business endpoint tests are claimed.

For B2 Cycle A, three tests initially failed because the `User`, `Event`, and `Booking` models did not exist. After the schema and initial migration, all nine backend tests passed. Cycle B added integrity tests: five numeric checks initially failed because invalid rows were accepted, while uniqueness, foreign keys, enums, restrictive deletion, and persistence already passed. After the SQL CHECK migration, all 20 backend tests passed. The database tests use `evently_test` and clean up their own fixtures; the development database contains no artificial records. No business endpoints are implemented yet.

For B3, registration RED had 9 failures (404); GREEN passed 29 total backend tests. Login/JWT RED had 6 failures (404); GREEN passed 35. Authentication middleware RED had 9 failures (501 from a fail-closed stub); GREEN passed 44. Administrator creation RED had 2 failures and 4 already-passing rejection cases; GREEN passed 50. Four additional input/configuration tests raised the final count to 54. A coverage run started alongside the frontend suite had one test timeout under load; a standalone rerun passed all 54 tests and produced the coverage numbers above. The frontend rerun passed all 160 tests and the production build passed. No administrator account or business endpoint was created.

For B4, creation RED had 15 expected failures (404); GREEN passed 69 backend tests. Update RED had 3 expected failures (404) and one already-passing missing-event case; GREEN passed 73 after correcting test fixture code casing. Delete RED had 3 expected failures (404) and one already-passing missing-event case; GREEN passed 77. A precision regression RED then failed one case because a tiny fraction of a paise was accepted; GREEN passed all 78 tests after decimal validation was tightened. The final backend coverage run passed all 78 tests. Backend typecheck, lint, and build passed; frontend tests passed all 160 tests across 20 files, and frontend lint and build passed. B4 APIs use the separate PostgreSQL test database and do not connect the frontend.

For B5, the upcoming listing RED run had 2 expected 404 failures; GREEN passed all 80 backend tests. Search/filter RED had 18 expected failures with 2 existing listing tests passing. The first search implementation left 3 assertions failing because the earlier listing test fixtures remained in the same test file; the test setup now clears those fixtures before search cases. A subsequent empty optional date test failed once and passed after empty values were treated as absent. The final full backend run and coverage run passed all 100 tests. Backend typecheck, lint, and production build passed. Frontend tests passed all 160 tests across 20 files, and frontend lint and build passed. No frontend code was changed for B5.

For B6, a review of the assessment's "Events (Protected)" heading led to a separate authorization correction: one new RED test failed because unauthenticated listing returned 200, then GREEN passed all 101 backend tests after requiring JWTs on listing and search. Successful-booking RED had 2 expected 404 failures; GREEN passed 103 backend tests. Invalid-booking RED had 15 failures with the 2 successful-booking cases passing; GREEN passed 118 after validation and conflict handling. The first transaction/concurrency tests passed without a code change. A lock-wait expiry test initially passed because a Supertest request had not actually started; after starting the request while the row was locked, it failed with 201 instead of 409. The fix rechecks event time after the conditional update and rolls back if it has started. The final booking file passed all 23 tests on five repeated runs. A test-only PostgreSQL trigger forced a booking insert failure and verified that seat inventory remained unchanged and no booking row appeared. Competing requests through separate Prisma clients confirmed exactly one winner for the last seat, while sufficient inventory allowed both bookings. The final full backend test and coverage runs passed 124 tests. Backend typecheck, lint, and build passed; frontend tests passed all 160 tests across 20 files, and frontend lint and build passed.
