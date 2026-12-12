# Evently

Event ticket booking system for the Incubyte assessment. The project uses a React, TypeScript, HTML5, CSS3 and Tailwind frontend, with an Express, TypeScript and PostgreSQL backend in progress.

## Current status

Phases F1–F5 include a responsive customer homepage at `/`, event details at `/events/:eventId`, personal booking history at `/my-bookings`, and login and registration pages at `/login` and `/register`. Event cards, search, filters, details, booking, and cancellation controls work with supplied collections and callbacks. The actual application reports that event, authentication, booking, and cancellation services are not connected; it does not show sample records or create bookings. The Express API currently has a health endpoint only.

## Run locally

Requires Node.js 22 or later. From the repository root:

```bash
npm install
npm run dev
```

Open http://localhost:5173 for the homepage. My Bookings is at http://localhost:5173/my-bookings. Login and registration are at http://localhost:5173/login and http://localhost:5173/register.

To verify the frontend:

```bash
npm run test -w frontend
npm run lint -w frontend
npm run build -w frontend
```

To run the API separately:

```bash
copy backend\.env.example backend\.env
npm run dev:api
```

The API health endpoint is http://localhost:4000/api/health. PostgreSQL configuration is documented in `backend/.env.example`; the database integration is not implemented yet.

The root `npm test` script also invokes backend tests. Backend test setup is outside the frontend phases, so use the frontend test command above for these phases.

## Event discovery contract

An event has an ID, unique event code, name, venue, category, ISO 8601 `dateTime`, `ticketPrice`, and `availableSeats`. `ticketPrice` is a number of Indian rupees (INR), including optional paise; the future API must preserve this representation. Event dates and times display in UTC. Date filters use inclusive UTC calendar dates. The frontend accepts supplied collections, loading and error states, and an optional retry callback. Until the real event API is connected, the homepage remains in the not-connected state and booking actions remain unavailable.

## Booking interface

Event details resolve from a supplied event collection, including when `/events/:eventId` is opened directly. The booking panel accepts an explicit authentication status and an optional asynchronous booking callback. Its request contains only `{ eventId, tickets }`, matching the assessment's ticket-count field; the future API uses the event ID in the route and sends `{ tickets }` in the request body. A successful callback must supply a confirmed booking ID, event name, ticket count, total price, and status before the interface displays confirmation. The displayed total is an estimate calculated in integer paise; the backend must validate inventory, authentication, and the authoritative price. The sign-in link carries a generated internal `returnTo` path for future authentication integration; login does not yet complete authentication or consume that path.


## Booking history and cancellation interface

`/my-bookings` accepts an explicit authentication status and a `BookingHistoryState` (`not-connected`, `loading`, `error`, or `available`). The available state must contain only records belonging to the authenticated customer; the backend must enforce this. A history record extends the F4 confirmation with event ID, venue, optional category, event start, unit price at booking, creation time, and confirmed or cancelled status. The card displays the stored `totalPrice` rather than recalculating it from the current event price. Records display newest first without mutating the supplied collection.

All, Upcoming, Past events, and Cancelled are presentation filters. A confirmed event is past at its exact start time. Cancellation is offered only for a confirmed future booking when an asynchronous `onCancel` callback is supplied. The callback receives `{ bookingId }` and returns either `{ ok: true, booking }` with the authoritative cancelled record or `{ ok: false, reason }`. The UI updates only after a matching cancelled record is returned. Supported failure reasons are `AUTH_REQUIRED`, `BOOKING_NOT_FOUND`, `NOT_PERMITTED`, `ALREADY_CANCELLED`, `EVENT_STARTED`, and `REQUEST_FAILED`. The backend must authenticate the customer, verify ownership and eligibility, and atomically cancel the record and restore reserved seats. No cancellation API or authentication provider is connected yet. The sign-in link carries the fixed internal `/my-bookings` return destination for future integration.

## My AI Usage

I used OpenAI Codex to inspect the assessment, set up the TypeScript workspaces, and build Phase F1's login and registration pages. Codex helped write the behavior tests before each form, implement validation and responsive styling, and review shared code. In Phase F2, Codex wrote and ran homepage and navigation behavior tests before implementing the customer layout, homepage, styling, and route changes. In Phase F3, Codex checked the assessment contract, wrote and ran tests for event cards, availability, filtering, and discovery states, then implemented those features through three RED/GREEN cycles. In Phase F4, Codex wrote and ran tests for event details, ticket quantities, and booking result states before implementing each stage. In Phase F5, Codex wrote and ran RED tests for booking history, filters and eligibility, and cancellation confirmation and submission, then implemented and verified each GREEN stage. Codex also reviewed focus behavior and updated the feature contract documentation. I have not added a personal reflection on the AI-assisted workflow; the project owner should write that in their own words before submission.

Every AI-assisted commit for this work includes the required co-author trailer. Complete original conversation exports are still needed in `prompts/` before assessment submission. I cannot export the complete original chat history from this environment, so the project owner must add the exact exports or complete copies without summarizing them.

## Assessment progress

- Phase F1 login and registration pages: implemented; backend integration pending.
- Phase F2 homepage, header and navigation: implemented.
- Phase F3 event discovery interface: implemented for supplied collections; real event API and booking integration pending.
- Phase F4 event details and booking interface: implemented for supplied event and booking service responses; real authentication and booking API pending.
- Phase F5 personal booking history, filters, and cancellation interface: implemented for supplied records and callback responses; real authentication and cancellation API pending.
- PostgreSQL-backed API, token authentication, admin authorization, automated tests, screenshots, and test report: pending.
