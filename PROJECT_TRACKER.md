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

## Phase 3 — Marketplace and REST API · 2026-12-13

- React now queries Express for search, category, city, price, sorting and marketplace totals. Favorites persist in localStorage.
- GET /api/v1/listings supports search, category, city, minPrice, maxPrice and sort (newest, asc, desc). Returns items, stats, categories and cities. GET /api/v1/listings/:id returns one listing.
- POST /api/v1/listings accepts title, breed, category, ageMonths, weightKg, price, city, vaccinationStatus (Unknown or Vaccinated), seller.name and images (HTTPS URLs). The service assigns id, available status and unverified seller status.
- POST /api/v1/inquiries accepts listingId, type (Reserve or Inquire) and contact (sample Pakistani mobile number). Returns a pending receipt. No notifications, holds or payments.
- Replace backend/src/services/listingService.js with Mongoose queries preserving the response shapes and string ids. Listings and requests currently reset on restart. Farm verification, vet checks and photo authentication remain future work.
- Run npm ci and npm run dev in each app. VITE_API_URL defaults to http://localhost:3000/api/v1. Frontend preview at http://localhost:5173.
- Local verification passed for both linters, two Node tests, Vite production build and six Chromium tests including axe across desktop and mobile. Browser tests use a separate API on port 31972. CI retains ubuntu-24.04 and now runs both named projects after installing Chromium. Remote CI pending.

### Illustrative assets

Built-in imagegen prompts for the demo. These images do not document real animals.

- frontend/public/hero.png — Cinematic ultra wide pastoral banner photograph 3:1. A magnificent creamy white speckled Pakistani Cholistani zebu bull with large hump and floppy ears wearing a decorative traditional red embroidered noseband and colored beads, standing in green crops at warm golden-hour sunset. Head turned slightly toward viewer facing left, entire head and horns within middle vertical 60%, head at 72 percent across frame. Lush green fields and distant trees, hazy Punjab farm and mountains. Rich dark blurred green shadow on left half for negative space. Authentic premium documentary photography, no text or logos.
- frontend/public/livestock.png — Landscape 3:2 photographic contact sheet, exact grid 2 columns by 3 rows, six equal landscape photographs edge-to-edge absolutely no borders, gutters or text. Premium editorial livestock photography on Pakistani farms at golden hour, warm sunlight, rich natural colours, green fields, soft bokeh. Each panel a different single animal, centered medium portrait with whole head and shoulders visible and space above ears. Top left majestic red brown Sahiwal zebu bull wearing decorative red woven halter, top right white and brown long floppy eared Beetal goat. Middle left snowy white Kajli sheep black eye patches, middle right black Nili Ravi water buffalo curled horns. Bottom left tan one hump camel in sandy fields, bottom right white speckled Cholistani zebu bull. Extremely realistic fine fur detail.

## Phase 4 — Marketplace reservations · 2026-12-14

- Added hero search with minimum and maximum PKR prices, reserved listing badges, and distinct styling for unverified sellers. Favorites remain local to the browser.
- POST /api/v1/orders/reserve accepts { "listingId": "1", "contact": "03001234567" }. A successful response (201) contains id, listingId and pending status. The listing becomes reserved. Invalid contact returns 400, missing animal 404 and repeat reservation 409. Inquiries alone do not reserve animals.
- Demo holds last until the Express process restarts. No payment or notification is sent. For MongoDB, keep the listingService.js contract and use a conditional available-to-reserved update with order creation in one transaction.
- Frontend CI uses Ubuntu 24.04 and installs Chromium with OS dependencies before both Playwright projects. Both quality workflows now also run on staging pushes.
- Local checks passed for both linters, 2 backend tests, Vite build and 6 Chromium tests including axe on desktop and mobile.
- Release path for this phase is feature/engaging-ui-api-sync → development → production (staging). Main remains locked.

## Phase 5 ? MongoDB marketplace ? 2026-12-15

- Set MONGODB_URI in the ignored backend/.env. Local development uses mongodb://127.0.0.1:27017/online_airtel. Run npm ci, npm run seed and npm run dev in backend, then npm ci and npm run dev in frontend.
- GET /api/v1/health/db reports 200 when connected and 503 when disconnected. Listings use MongoDB IDs. Search, filters and sorting support page and limit (default 24, maximum 100) with pagination totals.
- Five verified demo farms and seven listings use the bundled illustrative photos. Repeating the seed preserves reservations. New farm submissions receive unverified placeholder identities until authentication is available.
- Reservations conditionally claim available animals. A successful receipt maps to a pending_payment order at the stored price. A repeat or sold animal returns 409. Inquiries persist separately. No payment is taken.
- Standalone MongoDB uses a conditional release on order-write failure. A crash between writes can leave an unmatched hold. Use transactions on a replica set before taking real payments.
- Local checks passed for both linters, Vite build, two backend tests and six desktop and mobile Playwright tests including axe. Tests use isolated databases. CI workflows include MongoDB. Remote CI remains unverified.
- Verified seven live listings at http://localhost:5173 and a persisted Marecha camel reservation after reload and reseeding. Local release path is feature/connect-mongodb to development to production (staging).

## Phase 6 ? Public marketplace pages ? 2026-12-15

- Added /breeds, /how-it-works and /help with shared responsive navigation, category links and a footer. Breed cards open filtered MongoDB listings. The directory covers the seven demo breeds.
- Buyer and seller guides, searchable questions, favorites and the listing form work without an account. The production host must serve index.html for frontend routes on direct visits.
- Next phase covers signup, login, session management, account recovery and listing ownership. Keep using sample data until access controls are ready.

## Phase 7 ? Account access and email verification ? 2026-12-15

- Visit /signup and enter an email address. The single-use link expires after 30 minutes. The recipient chooses a name, buyer or seller role and password before signing in at /login. /account displays the current session's profile. Email verification is separate from seller verification.
- MongoDB users store salted scrypt password hashes, email verification dates and hashes of verification and session tokens. Each account has one active seven-day session. Logging out invalidates that session.
- The local preview uses MAIL_MODE=local in backend/.env. Open the newest matching text file in backend/.mail and paste its link into the browser. These messages contain private links. Keep the folder outside all public web roots. Both the folder and .env are ignored by Git.
- For inbox delivery set MAIL_MODE=smtp, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM in backend/.env or the hosting provider's secret settings. Set WEB_ORIGIN to the exact frontend origin without a trailing slash. Restart Express after changing settings. SMTP uses TLS on port 465 or STARTTLS on port 587.
- In production set NODE_ENV=production, serve the UI over HTTPS and proxy /api/v1/auth to Express on the same origin. Configure the public marketplace VITE_API_URL separately. Verify sender delivery before inviting users. Multi-instance rate limiting and password recovery remain future work.
- Both linters, the Vite build, three backend tests and ten Playwright tests passed. Verified live authentication in online_airtel with a temporary user, then removed it. External SMTP delivery remains untested. Cart and marketplace ownership are unchanged.

## Phase 8 ? Account security and error handling ? 2026-12-15

- MongoDB account routes accept only the expected string fields. The server constructs database filters. Object and array inputs, extra fields, malformed JSON and bodies over 4 KiB are rejected. Passwords retain punctuation and spaces.
- Account routes run before public API logging and CORS. Structured warning events contain only a timestamp, scope, fixed event and error code. They indicate rejected input or requests, without attributing intent.
- Signup and login show predefined errors. Invalid credentials and unverified accounts share INVALID_LOGIN. RATE_LIMITED includes a Retry-After header. Login has limits per client address and per normalized account. Verification removes the link token from the address bar. Reopen the original email link if you refresh before finishing.
- Browser checks cover password hints, verification links, retry timers and login errors. Before deployment, configure the trusted proxy boundary and shared rate-limit storage, verify SMTP and review account enumeration through delivery timing. No production penetration test was performed.

## Phase 9 ? Account ownership, farm review and reservations ? 2026-12-15

- Signup writes a pending document to online_airtel.users. Email verification sets the name, role, salted password hash and emailVerifiedAt on that document. Login updates sessionHash and sessionExpires. Logout removes both session fields. GET /api/v1/auth/me uses the browser cookie to return the current profile. Passwords, token hashes and internal review history stay off the profile response.
- Open /account for the profile and recent reservations. The API reads the signed-in account ID for activity. Sellers can also reserve animals from other farms. POST /listings, /orders/reserve and /inquiries under /api/v1 all require login.
- At /seller, buyers and sellers may submit farm details. Publishing requires an approved application. The API assigns the seller identity and farm location from the approved profile. The seller sees their listings and incoming reservations. Activity panels show up to 50 recent records.
- At /admin, an admin checks farm details independently and approves or rejects applications. Rejections require feedback. Each review records the reviewer ID, timestamp, application ID and decision. New submissions receive a new application ID. Decisions apply only to pending applications and cannot be replayed against a resubmission.
- No live admin was assigned. When authorized, use a dedicated email-verified buyer account. A trusted database operator can run npm run grant-admin -- <verified-buyer-email> from backend. This invalidates the existing session. Sign in again. Public signup cannot create admins.
- Deployment change for this phase ? proxy all /api/v1 paths to Express on the same origin as the UI, before the index.html fallback. Local Vite uses AUTH_API_PORT (default 3000). WEB_ORIGIN must match the UI. The previous VITE_API_URL setting is obsolete.
- Production work remains for real email delivery, admin MFA, independent farm verification practices, payments, reservation recovery, proxy and rate-limit configuration, backups and replacing demo data. Do not use demo verification badges as evidence of an identity check.

## Phase 10 — Separate admin and marketplace access · 2026-12-16

- /signup verifies a new email before saving a buyer or seller profile and a salted scrypt password hash. /login opens /account. Local verification messages are in backend/.mail. Configure SMTP for real delivery.
- /admin has its own login and review queue. A local administrator was provisioned separately in MongoDB. Temporary credentials require replacement within 24 hours. Public signup cannot assign an administrator. No account credentials belong in this repository.
- Admin authentication uses POST /api/v1/auth/admin/login, POST /api/v1/auth/admin/activate for initial rotation, GET /api/v1/auth/admin/me and POST /api/v1/auth/admin/logout. The admin cookie lasts one hour. Marketplace sessions last seven days. The two roles can sign in independently in one browser.
- Each login checks the current MongoDB credential and role. Protected requests check a hashed session token, role, verification and expiration in MongoDB. Guests receive summary cards only. Listing details require a marketplace account.
- Both linters, the frontend build, seven backend tests and ten desktop/mobile browser tests passed locally. Live guest requests to listing details and the review queue returned 401. Admin MFA, real email delivery and account recovery remain deployment work.

## Phase 11 — Brevo verification · 2026-12-16

- Configure the ignored backend/.env using backend/.env.example. Set MAIL_MODE=smtp, SMTP_USER to the Brevo SMTP login, SMTP_PASS to a private SMTP key and SMTP_FROM to a verified sender address. Port 587 requires STARTTLS with SMTP_SECURE=false. Restart the backend after changes.
- From backend, run npm run mail:test to send one non-activating test message to SMTP_FROM, even when local delivery is selected. Check the Brevo transactional logs for delivery. No account or database change is required.
- Sign up with a new email to receive both a one-time link and six-digit code. On localhost open the link on the app computer or enter the code there. Set WEB_ORIGIN to the public HTTPS origin before deployment.
- Both methods expire after 30 minutes. Five code attempts are allowed per message. The link remains usable after that limit. Verification consumes both methods. Resending after 60 seconds replaces the previous code and link.
- Automated tests use local files or a mock transport. SMTP authentication was checked separately.

## Phase 12 — Tester readiness · 2026-12-17

- Added URL-based filters and pagination, listing deep links, saved-list filtering before paging, dashboard pagination, offline and timeout feedback, and recovery from interrupted submissions.
- Added MongoDB-backed idempotency for marketplace writes and review actions. Production uses transactional reservations, shared rate limits and a single Vercel API entry point.
- Verified both linters, Vite build, 11 backend tests and 20 browser tests. A temporary local replica set passed the production handler check including a forced order failure and concurrent retry.
- The hosted preview, its environment and deployed email delivery remain unverified. See VERCEL_TESTING.md before inviting testers.

## Phase 13 - Pre-deployment checks (2026-12-17)

- Fixed seller visibility for new inquiries, invalid price recovery, public browsing during session failures and the empty marketplace. Added public metadata, private-page indexing controls, WebP assets and browser security headers.
- Both linters, production build, 11 backend tests, 26 desktop/mobile Chromium tests and an isolated production replica-set run passed. Both npm audits reported zero known vulnerabilities.
- Read-only Atlas checks passed. Staging had zero listings, zero legacy inquiries and no verified administrator. The existing local preview showed seven listings. SMTP authentication passed without sending mail.
- Before onboarding testers, rotate shared credentials, configure staging access, verify a dedicated admin account, add sample data and test email delivery and the complete flow on the hosted preview. No deployment performed.

## Phase 14 - Staging release checks, 20 December 2026

- Applied the login recovery, TLS, Cloudinary and workspace rate-limit patches. Both linters, build, 12 backend tests and 28 Chromium checks passed.
- Atlas responded over verified TLS using its explicit seed list. The current network failed TXT resolution. Provision a dedicated least-privilege staging account and rotate previously disclosed credentials before enabling hosted tests.
- Keep tester invitations on hold until database health, mail verification, admin onboarding and seller activity pass on the hosted deployment.

## Read-only catalog preview

- Added an explicit READ_ONLY_DEMO=1 setting for the Vercel staging project. It uses the bundled seven sample animals and supports search, filters, favorites and pagination.
- Account creation, login, private details, administration and all writes remain disabled in this mode. No database or email credentials are required. See VERCEL_TESTING.md for the connected staging procedure.

## Phase 15 - Security release checks, 21 December 2026

- Added authenticator-app verification to admin sign-in and activation. Atomic time-step checks prevent replay. Existing sessions require the current key identifier.
- Enforced TLS and a single database-scoped readWrite role before initializing remote Mongoose models. Enforced the configured Cloudinary account on connected deployments.
- Added production origin enforcement for writes and earlier rate limits. The temporary replica test rejected a missing origin, rolled back a simulated failure and confirmed concurrent order replay.
- Keep the staging catalog read-only. Credential rotation, Atlas network rules, administrator provisioning and a connected hosted acceptance run still require verification. See VERCEL_TESTING.md.

## Phase 16 - Mobile login discovery

- The top-right Log in button keeps a visible text label and a minimum 44px tap target. On narrow screens the account form appears before any decorative image. Selling remains available from the footer and account workspace.
- Connected guest listing cards lead to login and carry the selected listing through the signup link. The read-only preview explains that access is paused and provides a Continue as guest action. It collects no credentials.
- Checked the top row at 320, 360, 390, 540, 768, 981, 1100 and 1440 pixels. Both linters, build, 16 backend tests and 34 Playwright checks passed.

## Phase 17 - Login and signup accessibility

- Added a first-row Sign up link next to Log in, with visible text and 44px minimum tap heights. Switching between routes keeps a valid listing selection. The preview shows a separate heading and guest option on each account route without requesting credentials.
- Verified header layout across 19 widths with 100 saved favorites and checked login and signup with axe at 320px. Keyboard tests cover focus order and Enter activation.

## 2026-12-21 Account access before browsing

- The connected homepage opens with Log in and Sign up. Listings require a user session in Express. Signed-out deep links and session outages do not expose the marketplace.
- READ_ONLY_DEMO=1 now displays a service notice and blocks guest listings. Keep it enabled until the staging project has a restricted Atlas user and rotated SMTP settings. Then disable demo mode, redeploy and verify real email delivery and login.
- Local lint and frontend build passed. All 16 backend tests and 36 desktop/mobile Playwright tests passed with isolated MongoDB and local verification mail.

## 2026-12-27 Staging startup and login

The staging Production alias returned demo=true. The stored READ_ONLY_DEMO value was 1. Changing it to 0 and redeploying the previous build exposed a separate startup 503. Check the latest deployment after every environment change.

- api/index.mjs handles explicit demo mode before startup. backend/src/demo.js returns demo=true and blocks writes. The normal handler initializes mail settings, MongoDB, topology and indexes before dispatch. Initialization errors return 503 with an allowlisted code. The Express errorHandler also masks unexpected server errors. Auth errors use authGuard instead.
- GET /api/v1/health/db checks a live ping after startup. On startup failure connected=false means readiness was not established. CONFIG_* may precede any database attempt. DB_AUTH indicates authentication failure. DB_ROLE requires checking access and the exact database name. DB_NETWORK indicates a DNS, connection or server selection failure. DB_INDEX means model initialization failed.
- GET /api/v1/auth/me returns 401 SESSION_REQUIRED for an anonymous visitor. App.jsx then shows Account.jsx. A 503 should display a retryable service notice. No JWT signing key is needed. Production uses a secure host-only session cookie and requires an exact WEB_ORIGIN match for POST.
- Production environment settings belong to the stable staging domain. Use isolated settings and the correct origin for a separate preview. Never copy secrets to frontend variables. Rotate provider credentials through the providers and redeploy after updating Vercel.
