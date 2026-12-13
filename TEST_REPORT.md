# Evently test report

## GitHub Actions · 13 December 2026

**377 tests passed across 38 files. No tests failed or were skipped.** These results come from [run 49114191596](https://github.com/LostHardik/evently-ticket-booking-system/actions/runs/49114191596) on [commit `03caaaa`](https://github.com/LostHardik/evently-ticket-booking-system/commit/03caaaa7c9d7771a447036a3e63104949673d915). Both jobs passed lint, type checking and production builds.

| Suite and job log | Files | Passed | Vitest duration | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Frontend](https://github.com/LostHardik/evently-ticket-booking-system/actions/runs/49114191596/job/151080602715) | 26 | 196 | 34.36 s | 94.88% | 92.71% | 95.00% | 94.88% |
| [Backend](https://github.com/LostHardik/evently-ticket-booking-system/actions/runs/49114191596/job/151080602469) | 12 | 181 | 17.46 s | 76.98% | 89.15% | 81.81% | 76.98% |

The [workflow](.github/workflows/ci.yml) ran on Ubuntu 24.04 with Node.js 22.23.5, npm 10.9.9 and Vitest 3.2.7. Each job installed dependencies from the root lockfile and ran its workspace's coverage suite. The backend job generated Prisma Client, validated the schema and applied all four migrations to separate PostgreSQL 17 development and test databases.

The 181 backend tests include 23 booking tests, 15 booking history and cancellation tests, 15 seat addition tests and 8 inventory audit tests. They exercise price snapshots, concurrent seat updates, cancellation ownership, rollback and events starting during a lock wait.

### Reading the coverage change

The [earlier CI run at `a888304`](https://github.com/LostHardik/evently-ticket-booking-system/actions/runs/49110004629) also passed 377 tests. Backend line coverage fell from 84.51% to 76.98% after the deployment scripts entered the coverage report. Vitest recorded zero coverage for the 32 lines of `build-vercel.mjs` and the 49 lines of `check-deployment.mjs`. Both remain in the reported totals.

### Live checks

**3 of 3 passed** against [Evently on Vercel](https://evently-ticket-booking-system.vercel.app/). These checks ran separately from the 377 Vitest tests. They verified that a direct visit to the login route serves the compiled frontend without a localhost API address, that the health endpoint responds and the event list requires authentication, and that demo sign-in can read events while its token cannot read regular events. The checks did not create or cancel any bookings.

### Reproduce the checks

Follow the [local setup](README.md#run-locally) first. Use a dedicated test database ending in `_test`. Run the following in the repository root.

```sh
npm run lint
npm run typecheck
npm run test:coverage
npm run build
node backend/scripts/check-deployment.mjs https://evently-ticket-booking-system.vercel.app
```

---

## Earlier local verification

The following results are historical snapshots from 13 December 2026, Asia/Kolkata. The local environment used Windows, Node.js 22.17.1, npm 10.9.2, PostgreSQL 17.12, Prisma 6.19.0, Vitest 3.2.7 and Chrome 158.0.8127.108. Baseline `4d2e3f5` ran in the working checkout. The coverage audit at `aa62ad3` ran in a separate local Git clone.

### Demo access and category-based event covers

Before the local port and image upload changes, **359 tests in 38 files** passed with no failures or skips. Both workspaces passed lint, type checking and production builds.

| Suite | Files | Passed | Seconds | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Frontend | 26 | 189 | 228.36 | 94.96% | 93.06% | 94.85% | 94.96% |
| Backend | 12 | 170 | 70.07 | 84.61% | 90.29% | 89.65% | 84.61% |

The first focused run failed three demo API tests and five frontend tests. The passing tests cover both login paths, token isolation, role checks, repeat seeding, reset, rejection of the regular schema and category image fallback. Tests used a separate PostgreSQL test database.

Headless Chrome verified both demo logins, nine upcoming events, the sold-out control, filtering, booking, cancellation and administrator seat additions. Checks at 375, 768 and 1440 CSS pixels found no page overflow. Hover zoom was present with standard settings and absent with reduced motion. The eight README images were refreshed from these demo flows.

## Earlier frontend polish verification

Six of 37 focused tests failed at `fe53f3b` before the navigation and form accessibility fixes. All 37 passed at `0654682`. The full frontend run passed **183 tests in 26 files** in 103.74 seconds. Frontend lint, type checking and the production build passed. The coverage figures below predate this UI pass.

Headless Chrome rendered 17 pages and states at each of 375, 768 and 1440 CSS pixels against a disposable PostgreSQL database. At `868e0a6`, the event table and document fit each width. Keyboard checks covered opening the admin menu, navigating its links, restoring focus on Escape and reaching the Add seats confirmation at 375 × 320. The eight screenshot files were refreshed, including a separate 390 × 844 mobile capture.

## Earlier full-stack coverage audit

`npm run test:coverage` runs both complete suites once using V8 coverage. Times below are Vitest durations. All four runs had zero failed and zero skipped tests.

| Revision | Suite | Files | Passed | Seconds | Statements | Branches | Functions | Lines |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | Frontend | 26 | 178 | 143.72 | 94.09% | 92.82% | 94.48% | 94.09% |
| Baseline | Backend | 11 | 165 | 52.70 | 86.04% | 90.61% | 91.30% | 86.04% |
| Final | Frontend | 26 | 181 | 138.33 | 94.69% | 92.95% | 94.57% | 94.69% |
| Final | Backend | 11 | 166 | 33.70 | 86.09% | 90.87% | 92.00% | 86.09% |

Both revisions passed `npm run lint`, `npm run typecheck`, `npm run build` and `npm run db:validate -w backend`. The [assessment matrix](ASSESSMENT_CHECKLIST.md) maps routes and UI behavior to tests.

### Regression evidence

- Before the fixes, 4 of 29 focused tests failed. Booking and cancellation controls stayed available on idle pages after the event started, and Explore Events from details failed to navigate within the signed-in app. The same 29 passed after the fixes.
- The first date-fixture cleanup tried to install fake timers over an already mocked date. After separating the clock setups, all 68 focused frontend tests passed.
- Running the original API handling suite with a different allowed origin exposed one hardcoded test assumption. The revised tests check both default and custom origins and explicitly reject the displaced default. The 15 combined API handling and inventory tests passed with the alternate origin.

### PostgreSQL and transactions

The final run included all 61 cases in `events/booking.test.ts`, `bookings/bookings.test.ts`, `events/addSeats.test.ts` and `events/inventoryAudit.test.ts` under `backend/src`. This count includes validation and ordinary operation tests. Distinct customers competed for one seat. Concurrent cancellation restored the quantity once, two additions produced 150 from 100, and mixed operations produced 61 from 50 − 7 + 5 + 13. Tests cover price changes, inventory-preserving edits, integer limits and event starts during lock waits.

Database triggers forced booking insertion and seat restoration failures. Assertions verified rollback of inventory and booking status. Lock tests use short timed waits, so a busy machine can vary the exact interleaving. Run the backend suite serially as configured.

### Clean setup and live verification

- A local clone installed from the updated root lockfile with `npm ci --no-audit --prefer-offline` and the Windows system CA enabled. No existing dependency directory was copied. The cached npm downloads were allowed. A separate audit ran in the working checkout.
- Fresh ignored configuration used a random JWT secret, ports 5096 and 5196, and two new local databases. Prisma generation, validation and both documented migration commands passed. All three migrations applied to each empty database. The suite used the separate database ending in `_test`. The interactive `npm run admin:create -w backend` command succeeded.
- Against the compiled API, the live HTTP check registered and authenticated a customer, denied customer creation of events, provisioned and logged in an administrator, created and edited an event, rejected a duplicate, listed three events, filtered by each of the five criteria, and checked details. Fractional and excess quantities left 35 seats intact. Two tickets at ₹450 saved ₹900 and left 33 seats. A non-owner received 403, the owner restored 35, and a repeat received 409. Booking and cancellation after start both returned 409. Adding five seats produced 40. Deletion returned 204 for a separate event. After restarting the API, 40 seats and two cancelled bookings persisted.
- Automated headless Chrome used Vite and the live API. Registration, login, search, category and venue filters, sold-out state, ticket selection, confirmation, My Bookings, cancellation, Explore Events, logout, protected links, admin sign-in, create, edit, add seats and delete worked. Refreshing the admin page required sign-in again. The mobile viewport was 390 × 844. The filter toggle expanded and the list fit the screen. Desktop pages were checked at 1440 pixels and the admin table at 1660 pixels. Narrow tables have internal horizontal scrolling.
- Tab moved focus and Escape restored the cancellation trigger. Captured forms had labels or accessible names. An initial layout assertion compared viewport width including the scrollbar against content width. Comparing document client and scroll widths resolved that measurement error. Screenshots were visually inspected. These are automated browser checks with manual image review. Physical devices, screen readers, other browsers and exhaustive keyboard traversal remain unverified.
- Disposable databases and their temporary environment files were removed. This earlier local audit did not include GitHub Actions or deployment. The results at the top of this report cover those later checks.
