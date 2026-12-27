# Online Airtel tester deployment

Use a private preview and a separate database for testers. The current app records reservations and inquiries without collecting payment or sending outbound seller notifications. Approved sellers can view incoming reservations and new buyer inquiries in the seller center. Use sample phone numbers and non-sensitive listing photos. Keep the local database and local mail folder off the server.

## Project setup

1. Import the repository root into Vercel as one project with the Other preset. Use Node.js 22. Choose the staging branch `production` for the test project and leave `main` locked. Deploy the tested commit using a preview or staging branch after review. The repository supplies the install, build, output and rewrite settings in `vercel.json`.
2. Choose a stable HTTPS hostname for testers. Set the same exact origin in the environment for that deployment. A unique per-commit hostname will fail origin checks if it differs from the configured hostname. Share the stable URL and give testers access through the preview protection settings.
3. Configure a dedicated MongoDB replica set or sharded cluster, for example MongoDB Atlas. Use a limited application account with read, write and index creation access to the tester database. Allow the deployment's database network access. The local laptop database cannot serve a Vercel deployment.
4. Rotate the shared Atlas password and SMTP key, verify the sender in Brevo and set the following server environment values in Vercel. Redeploy after changing them.

| Variable | Value |
| --- | --- |
| MONGODB_URI | Connection URI including the tester database name |
| WEB_ORIGIN | Exact HTTPS site origin without a path or trailing slash |
| MAIL_MODE | smtp |
| SMTP_HOST | smtp-relay.brevo.com |
| SMTP_PORT | 587 |
| SMTP_SECURE | false, with required STARTTLS |
| SMTP_USER | Brevo SMTP login |
| SMTP_PASS | New private SMTP key |
| SMTP_FROM | Verified sender address |
| CLOUDINARY_CLOUD_NAME | Cloudinary account used for published images |
| ADMIN_TOTP_KEYS | Secret JSON mapping each lowercase admin email to a unique authenticator seed |

Keep secrets out of Git and client-side variables. The frontend calls relative /api/v1 paths. The API reuses connections, checks the database topology and initializes MongoDB indexes. Startup failures return HTTP 503. Check the deployment environment and function logs if that occurs.

## Connected release requirements

1. Rotate previously disclosed credentials at the providers. Use a separate database user for each environment with exactly one readWrite role on the named application database. Remove broad network access after configuring approved egress. The server checks the authenticated roles before binding Mongoose to a remote client.
2. Set CLOUDINARY_CLOUD_NAME and test an upload URL from that cloud. Other tenants and remote fetch URLs are rejected. Existing photos outside this cloud need migration.
3. Provision each administrator out of band. In a trusted secret manager create a different random 20-byte seed per account and encode it in 32 uppercase Base32 characters without padding. Register it in the administrator's authenticator with SHA-1, six digits and a 30-second period. Never reuse a seed across environments.
4. Store ADMIN_TOTP_KEYS as a server-only secret in the deployment and the trusted grant-admin process. Its shape is a JSON object keyed by normalized email, with the corresponding Base32 string as each value. Avoid command arguments and logs. Grant access only after verifying the account and enrollment. A missing or duplicate key prevents login. Changing the key invalidates existing admin sessions once the new configuration is running. For lost devices, verify identity independently, revoke access and replace the seed before restoring privileges.
5. Keep READ_ONLY_DEMO enabled on staging until these settings are ready. Verify connected mode on an isolated deployment with exact WEB_ORIGIN and secure cookies. Confirm that expired or previously used codes cannot start sessions, seller actions require approval, and no secret appears in client assets. Do not release to main automatically.

## Staging data

An empty staging database has no administrator or sample listings. Create a dedicated buyer account through signup and complete verification. A database operator can promote that verified account with `npm run grant-admin -- <email>` from the backend directory after confirming the target database. Sign in again at /admin. Review a separate seller application and publish a sample listing. Keep demo data isolated from production.

## Acceptance checks on the deployed URL

- Check /api/v1/health/db for JSON with connected true. Check /api/v1/listings?page=1&limit=6 for JSON with items and pagination. A fresh database starts empty. Add an approved seller and test listings, or use the existing seed command only against an isolated demo database.
- Open /signup with a fresh tester address. Verify that the link uses the deployed domain and that both code and link become unusable once signup succeeds. Confirm actual inbox delivery. Brevo acceptance alone does not prove delivery.
- Use a dedicated verified buyer for a staging admin. A trusted operator can run `npm run grant-admin -- <verified-buyer-email>` from backend using the staging database configuration. The public UI cannot assign admin privileges. Local administrator credentials do not migrate automatically.
- Verify /account, /seller and /admin on refresh and use separate buyer and admin sessions. Check that guests cannot fetch listing details, sellers cannot approve themselves and a second buyer cannot reserve an already held listing.
- Open /?page=2#explore with at least seven listings. Test Back, refresh, filtering and favorites. Disconnect the network, retry after recovery and confirm a single order appears. Use the same browser tab and identical form data for an uncertain submission.
- Check for HTTP 429 on repeated requests, correct HTTPS cookie behavior, server error rates and SMTP failures. Keep the pilot limited until the hosted checks pass. Verify data retention and recovery, account recovery, admin MFA and reservation cancellation before broader use.

## Developer checks

Run `npm run lint` and `npm test` in backend with a local MongoDB service. In frontend run `npm run lint`, `npm run build` and `npx playwright test`. Browser tests use temporary MongoDB databases, local test mail and dedicated ports 31972 and 4173.

For a production-mode integration check, start an isolated local single-node replica set named previewRS at port 27652 and run `node src/scripts/checkDeployment.js` from backend. The script creates and removes its own temporary database, tests the Node handler, shared rate counters, failed order rollback and concurrent retries. It does not deploy or send email.

## Retry and paging contract

- Send a distinct Idempotency-Key header for every new listing, inquiry, reservation, seller application or admin decision. Use 8–128 letters, digits, hyphens or underscores. Retry uncertain results with the same key and body. Different payloads for an existing operation return 409. Keys are scoped to the account and action. Older clients without a key retain the original behavior.
- The browser keeps a pending request key in session storage until a definitive result. It uses memory if storage is unavailable. A new tab, an edited request or a cleared session can start a separate operation. Sign-in creates a fresh session. Signup uses email uniqueness and a resend cooldown. Verification remains single-use.
- Listings support page and limit. Favorites filter by ids before pagination. Account activity takes orders, listings, incoming and inquiries as independent one-based page numbers. Reviews use page. Dashboards show 10 records per section and public lists show six. Pages can shift as other people create or update data.
## Read-only staging preview

Set READ_ONLY_DEMO=1 only on the staging deployment to serve the seven fictional samples without a database or SMTP. The function handles public browsing and guest status only. It returns 403 on private detail and all writes, and 503 with connected false on /api/v1/health/db. The browser stores favorites on the device. A database outage never switches a normal deployment to sample data.

To switch to connected staging, install the rotated credentials, confirm WEB_ORIGIN, remove READ_ONLY_DEMO, and redeploy the production Git branch to the staging project. Verify that /api/v1/health/db reports connected true before testing signup. Keep main locked.
