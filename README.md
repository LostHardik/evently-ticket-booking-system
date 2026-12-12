# Ticketly

Event ticket booking system for the Incubyte assessment. The project uses a React, TypeScript, HTML5, CSS3 and Tailwind frontend, with an Express, TypeScript and PostgreSQL backend in progress.

## Current status

The frontend has been reset to a minimal React and Tailwind starter so its screens can be built one at a time. The Express API currently has a health endpoint; database-backed authentication and bookings are a later phase.

## Run locally

Requires Node.js 22 or later. From the repository root:

```bash
npm install
npm run dev
```

Open http://localhost:5173. The page is intentionally blank until the first frontend screen is added.

To run the API separately:

```bash
copy backend\.env.example backend\.env
npm run dev:api
```

The API health endpoint is http://localhost:4000/api/health. PostgreSQL configuration is documented in `backend/.env.example`; the database integration is not implemented yet.


## My AI Usage

I used OpenAI Codex to inspect the assessment and set up the TypeScript workspaces and dependencies. I reset the initial frontend draft to prepare for building the requested screens one at a time. Commits involving AI assistance should include an AI co-author trailer, and complete assessment chat exports should be placed in `prompts/` before submission.

## Assessment progress

- Frontend screens: pending, to be built one at a time.
- PostgreSQL-backed API, token authentication, admin authorization, automated tests, screenshots, and test report: pending.
