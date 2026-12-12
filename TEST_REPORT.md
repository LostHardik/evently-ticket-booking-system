# Frontend and backend test report

Verified locally on 12 December 2026.

| Check | Result |
| --- | --- |
| Frontend Vitest (`npm run test -w frontend -- --maxWorkers=2`) | 20 files passed, 160 tests passed, 0 failed |
| Frontend ESLint (`npm run lint --workspace frontend`) | Passed |
| Frontend TypeScript (`npx tsc -b --pretty false`) | Passed |
| Frontend production build (`npm run build --workspace frontend`) | Passed |
| Backend Vitest, Supertest and PostgreSQL (`npm run test -w backend`) | 2 files passed, 20 tests passed, 0 failed |
| Backend coverage (`npm run test:coverage -w backend`) | 20 tests passed; all backend files: 69.44% statements and lines, 81.81% branches, 50% functions; `app.ts` 100% and `database.ts`/`server.ts` 0% because their behavior is exercised through database and HTTP integration checks rather than direct imports |
| Backend TypeScript build (`npm run build -w backend`) | Passed |
| Backend typecheck (`npm run typecheck -w backend`) | Passed |
| Backend ESLint (`npm run lint -w backend`) | Passed |
| Built API HTTP smoke check (`GET http://localhost:5000/api/health`) | HTTP 200, JSON `{ "status": "ok" }` |
| Prisma validation and client generation | Passed with Prisma 6.19.0 |
| PostgreSQL migrations | Both committed migrations applied to `evently` and `evently_test`; subsequent deploys reported no pending migrations |
| Database isolation and cleanup | Both databases have `User`, `Event`, and `Booking`; all three tables held 0 records in each database after tests |
| Desktop and mobile screenshots | Not captured: the browser access host and native computer-use pipe were unavailable |

The four F7 RED stages were run before implementation and failed as expected for create, edit, delete, and add seats. Each later GREEN stage passed its targeted tests and the frontend suite. The current frontend suite also verifies that a card's Book tickets action opens event details. The full frontend test run passed all 160 tests.

For B1, the health RED test failed with 404 instead of 200, then passed after implementation. The request-handling RED stage had four expected failures (JSON 404, malformed JSON 400, safe JSON 500, allowed-origin CORS) and two passing tests; all six passed after implementation. The health HTTP check used the built server. No business endpoint tests are claimed.

For B2 Cycle A, three tests initially failed because the `User`, `Event`, and `Booking` models did not exist. After the schema and initial migration, all nine backend tests passed. Cycle B added integrity tests: five numeric checks initially failed because invalid rows were accepted, while uniqueness, foreign keys, enums, restrictive deletion, and persistence already passed. After the SQL CHECK migration, all 20 backend tests passed. The database tests use `evently_test` and clean up their own fixtures; the development database contains no artificial records. No business endpoints are implemented yet.
