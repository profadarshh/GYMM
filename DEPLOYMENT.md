# Release runbook

## Render Blueprint checklist

1. Connect Render's GitHub app to the private `profadarshh/GYMM` repo. [Start the Blueprint](https://render.com/deploy?repo=https://github.com/profadarshh/GYMM) or choose **New → Blueprint** in the dashboard. Select `main` and the root `render.yaml`. Keep the repository root as the working directory.
2. Review the proposed single free Node web service in Singapore. The Blueprint does not create a database. Fill the five prompted values in Render. No deployment API tokens are needed when using the dashboard.

| Key | Value to enter |
| --- | --- |
| APP_URL | `https://gym.algions.com` with https and no trailing slash. Used for email links and allowed browser origin. |
| BACKEND_API_URL | Canonical HTTPS Render/API origin used only by the Vercel server-side gateway. `BACKEND_API_ORIGIN` and legacy `RENDER_API_ORIGIN` are accepted during migration, but this variable takes precedence. |
| REDIS_URL | Production Redis-compatible connection string. Required for shared rate limiting; production does not fall back to process-local limits. |
| DATABASE_URL | Dedicated Supabase PostgreSQL session pooler URI on port 5432, with URL-encoded password. |
| DATABASE_CA_FILE | Optional path to a Supabase root certificate. The repository includes a public fallback CA; set this only when using a custom certificate file. |
| ADMIN_EMAIL | Real owner inbox for the first password setup. |
| BREVO_API_KEY | Transactional email key from the local .env. |
| SENDER_EMAIL | Verified sender address from Brevo. |

3. Apply the Blueprint. Startup runs the database migrations, then queues a real owner setup email on a new database. Check the assigned Render URL with `/healthz` appended. Expect HTTP 200 and OK. Render serves the API and Vercel serves the Next.js frontend.
4. Set `BACKEND_API_URL` on Vercel to `https://apii.algions.com` (the gateway also accepts the legacy `RENDER_API_ORIGIN` during migration). Redeploy Vercel and test `/api/health` through the frontend. If the initial setup link expired, use Forgot password on the owner portal.
5. Code auto-deployment is off. Use **Manual Deploy → Deploy latest commit** for later releases. Blueprint configuration sync is separate. Change existing secrets through the service Environment page. Production does not allow Wi-Fi test check-ins. Configure the gym GPS before testing attendance.

## Vercel, Render and Supabase

The deployment is split by runtime. Vercel is the frontend deployment. Set its
Root Directory to `frontend`. It builds the Next.js application from the
frontend `app`, `public` and `scripts` directories. `.vercelignore` excludes the backend
MVC/API code, migrations, tests, Docker files, certificates and Render’s
blueprint from the Vercel upload.

Render is the backend deployment. Its `render.yaml` runs `backend/server.mjs`
from the repository root and does not serve the Next.js frontend. Keep the
Vercel project connected to the repository with the Vercel frontend build
configuration in `frontend/vercel.json`, and keep the Render service connected to
`render.yaml`. Set `BACKEND_API_URL` only in Vercel and `APP_URL` to the Vercel
origin only in Render.

Use the Vercel frontend configuration for the frontend build and the repository root only for Render’s backend service. Never publish .env files, secrets, local data, certificates or test account passwords. Provider access tokens belong only in the local ignored .env.deploy file. Revoke temporary tokens after provisioning.

1. Create a dedicated empty Supabase project. Copy the PostgreSQL **session** pooler connection string on port 5432. URL-encode the password. Keep gym_private outside exposed API schemas. Production connections validate TLS, set the timezone on connect and use gym_private. Set DATABASE_CA_FILE to a mounted CA file if the host requires one. Do not disable certificate verification.
2. Reserve the Vercel project and its stable production URL. Select the intended team and grant repository integration access only to GYMM. Set the Render service `APP_URL` to `https://gym.algions.com`.
3. Connect the private repository on Render. Use render.yaml and review the plan before creating resources. Set DATABASE_URL, ADMIN_EMAIL, BREVO_API_KEY and SENDER_EMAIL in Render's secret environment. Optional variables are in .env.production.example. Never configure the LAN listener in production. First startup creates the schema and sends the owner setup email. Request a new link after the frontend is available if needed.
4. On Vercel set the backend rewrite target to `https://apii.algions.com`. `vercel.json` builds the Next.js App Router and forwards `/api`, manifest and icon requests to the backend. Never put a database password or mail key on Vercel. Use a separate data environment for preview deployments. Review Vercel plan eligibility before commercial use.
5. Verify health, session cookies, owner reset and one approved member invitation through the production URL. Check QR permission flow on a phone. The free Render service can sleep, which delays the in-process worker. Use an always-running service for time-sensitive reminders. Confirm proxy rate limiting before release.

## Operations

1. Provision a separate empty production database and tested encrypted backups. Keep development records, legacy tables, test users and Mailpit out of production.
2. Build the Dockerfile and run one app replica with production variables from ENVIRONMENT_SETUP.md. Use a TLS reverse proxy on a dedicated origin. Keep the database private, restrict direct access to the app, enforce per-client limits at the edge and test forwarded origin handling. The process also runs the delivery worker.
3. Back up before upgrades. Startup runs the SQL migrations under a transaction and advisory lock. Check the health endpoint, logs, record counts and credentials after startup. Initial owner creation runs once. Use the emailed reset link within 30 minutes, then test sign-in. Configure contact, plans, location and reminder days.
4. Generate the QR and download the A4 poster. Verify on physical phones at reception and beyond the configured boundary. Replacing a code invalidates existing posters. Test one real provider delivery with permission before inviting members.
5. Monitor delivery statuses and database size. Review failed sends before retrying. Keep the previous image for rollback and test restoration on a separate instance.

## Backup and restore

Use PostgreSQL tools with credentials supplied by a secret store. Run pg_dump -Fc -f gym.dump against the source database and pg_restore --exit-on-error --no-owner -d gym_restore gym.dump against a new empty database. Encrypt and restrict the archive. Compare counts and test login and attendance with outbound delivery isolated. Stop writes before switching databases. Never restore over the live database during a rehearsal.

## Public gym name and password recovery

In the Vercel project for this domain, open Settings → Environment Variables. Set `GYM_NAME` to the exact public gym name for Production, then redeploy the frontend. The intro, sign-in form and browser title use it before login. If it is empty, the frontend reads `NEXT_PUBLIC_GYM_NAME`, then tries the public name from `/api/health`. It shows “Gym Portal” when no name is available. After authentication, the name saved in the owner’s gym settings takes precedence. Changing the Vercel value does not edit the database.

For owner and member login and Forgot password, configure the public `TURNSTILE_SITE_KEY` on Vercel and its matching private `TURNSTILE_SECRET_KEY` on Render. The gateway also accepts `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, or reads the public key from Render’s `/api/public-config` if both Vercel keys are blank. Allow the production hostname in the Cloudflare widget. Render checks the hostname against APP_URL and requires a matching login or forgot action. Deploy the frontend and backend together. Keep the secret on Render. Use a separate test widget for local development.
