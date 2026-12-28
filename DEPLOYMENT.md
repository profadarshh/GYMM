# Release runbook

## Vercel, Render and Supabase

Use the repository root for both builds. Never publish .env files, secrets, local data, certificates or test account passwords. Provider access tokens belong only in the local ignored .env.deploy file. Revoke temporary tokens after provisioning.

1. Create a dedicated empty Supabase project. Copy the PostgreSQL **session** pooler connection string on port 5432. URL-encode the password. Keep gym_private outside exposed API schemas. Production connections validate TLS, set the timezone on connect and use gym_private. Set DATABASE_CA_FILE to a mounted CA file if the host requires one. Do not disable certificate verification.
2. Reserve the Vercel project and its stable production URL. Select the intended team and grant repository integration access only to GYMM. Set the Render service APP_URL to that exact HTTPS origin without a trailing slash.
3. Connect the private repository on Render. Use render.yaml and review the plan before creating resources. Set DATABASE_URL, ADMIN_EMAIL, BREVO_API_KEY and SENDER_EMAIL in Render's secret environment. Optional variables are in .env.production.example. Never configure the LAN listener in production. First startup creates the schema and sends the owner setup email. Request a new link after the frontend is available if needed.
4. On Vercel set RENDER_API_ORIGIN to the exact HTTPS onrender.com origin. vercel.ts builds frontend/dist and forwards /api, manifest and icon requests to the backend. Never put a database password or mail key on Vercel. Use a separate data environment for preview deployments. Review Vercel plan eligibility before commercial use.
5. Verify health, session cookies, owner reset and one approved member invitation through the production URL. Check QR permission flow on a phone. The free Render service can sleep, which delays the in-process worker. Use an always-running service for time-sensitive reminders. Confirm proxy rate limiting before release.

## Operations

1. Provision a separate empty production database and tested encrypted backups. Keep development records, legacy tables, test users and Mailpit out of production.
2. Build the Dockerfile and run one app replica with production variables from ENVIRONMENT_SETUP.md. Use a TLS reverse proxy on a dedicated origin. Keep the database private, restrict direct access to the app, enforce per-client limits at the edge and test forwarded origin handling. The process also runs the delivery worker.
3. Back up before upgrades. Startup runs the SQL migrations under a transaction and advisory lock. Check the health endpoint, logs, record counts and credentials after startup. Initial owner creation runs once. Use the emailed reset link within 30 minutes, then test sign-in. Configure contact, plans, location and reminder days.
4. Generate the QR and download the A4 poster. Verify on physical phones at reception and beyond the configured boundary. Replacing a code invalidates existing posters. Test one real provider delivery with permission before inviting members.
5. Monitor delivery statuses and database size. Review failed sends before retrying. Keep the previous image for rollback and test restoration on a separate instance.

## Backup and restore

Use PostgreSQL tools with credentials supplied by a secret store. Run pg_dump -Fc -f gym.dump against the source database and pg_restore --exit-on-error --no-owner -d gym_restore gym.dump against a new empty database. Encrypt and restrict the archive. Compare counts and test login and attendance with outbound delivery isolated. Stop writes before switching databases. Never restore over the live database during a rehearsal.
