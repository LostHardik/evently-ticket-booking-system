# Frontend and Phase B1 test report

Verified locally on 12 December 2026.

| Check | Result |
| --- | --- |
| Frontend Vitest (`npm run test -w frontend -- --maxWorkers=2`) | 20 files passed, 160 tests passed, 0 failed |
| Frontend ESLint (`npm run lint --workspace frontend`) | Passed |
| Frontend TypeScript (`npx tsc -b --pretty false`) | Passed |
| Frontend production build (`npm run build --workspace frontend`) | Passed |
| Backend Vitest and Supertest (`npm run test -w backend`) | 1 file passed, 6 tests passed, 0 failed |
| Backend coverage (`npm run test:coverage -w backend`) | `app.ts`: 100% statements, branches, functions, lines; all backend files: 78.12% statements and lines because `server.ts` is not unit-tested |
| Backend TypeScript build (`npm run build -w backend`) | Passed |
| Backend typecheck (`npm run typecheck -w backend`) | Passed |
| Backend ESLint (`npm run lint -w backend`) | Passed |
| Built API HTTP smoke check (`GET http://localhost:5000/api/health`) | HTTP 200, JSON `{ "status": "ok" }` |
| Desktop and mobile screenshots | Not captured: the browser access host and native computer-use pipe were unavailable |

The four F7 RED stages were run before implementation and failed as expected for create, edit, delete, and add seats. Each later GREEN stage passed its targeted tests and the frontend suite. The current frontend suite also verifies that a card's Book tickets action opens event details. The full frontend test run passed all 160 tests.

For B1, the health RED test failed with 404 instead of 200, then passed after implementation. The request-handling RED stage had four expected failures (JSON 404, malformed JSON 400, safe JSON 500, allowed-origin CORS) and two passing tests; all six passed after implementation. The health HTTP check used the built server. No database or business endpoint tests are claimed.
