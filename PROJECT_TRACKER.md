# Online Airtel
Phase 1: React + Vite landing page prototype committed. Strict MERN planned; Express and MongoDB deferred. Demo listings only.
Phase 1.1: ESLint, dependency audit and Vite build passed on 1a2d32f; CodeQL pending at last check.
Phase 1.2: Added desktop/mobile Playwright functional and axe accessibility tests and CI lockfile artifact. Local npm install, ESLint, Vite build, and 4 Playwright tests passed on feature/landing-page. playwright.config.ts starts the Vite preview server automatically, and frontend CI is pinned to ubuntu-24.04. External image verification and branch protection pending. No merge or deployment without owner approval.

## Phase 2: Node.js + Express Backend Skeleton

- Initialized a modular Node.js + Express backend in `backend/`.
- Added secure middleware for CORS, Helmet, JSON parsing, and Morgan logging.
- Added `GET /api/v1/health` with status and server timestamp.
- Added environment placeholders and protected `backend/.env` from commits.
- Added backend lint, test, and server smoke-check CI.
- Local install, lint, tests, and server startup verification passed.
