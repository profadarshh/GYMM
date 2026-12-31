# Muscle Factory

[![Deploy backend to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/profadarshh/GYMM)

Use [the Render Blueprint checklist](DEPLOYMENT.md#render-blueprint-checklist) before deploying. The button creates the API only. Supabase and Vercel are configured separately.

## Source layout

- `frontend` is the complete Next.js App Router application. Its `app` directory contains the authenticated owner/member shells and screen components, while `frontend/app/lib/api.ts` is the typed same-origin API client.
- `backend/routes.mjs` maps HTTP endpoints to controllers. The controllers handle requests and transactions. Models own database queries and application rules. Middleware validates access. Services process delivery jobs.
- `frontend` contains the complete Next.js frontend and its own package manifest. `backend` contains the MVC/API service. `migrations` contains the shared PostgreSQL schema. Run backend and test commands from the repository root. Run frontend commands from `frontend`, or use the root `npm run build` wrapper.
- Local Docker serves both halves on one origin. See [deployment instructions](DEPLOYMENT.md) for the Vercel, Render and Supabase split.

Single-gym attendance and membership management for Muscle Factory. The local stack uses Node 24.12+, PostgreSQL 17 and configurable transactional email. Gym dates use Asia/Kolkata and prices use INR.

## Start locally

For same-Wi-Fi phone testing, see [LAN setup](LAN_SETUP.md). Use npm run lan to start that mode instead of the default Compose command.

Install Docker Desktop with Linux containers and Node 24.12+ (use `.nvmrc`). In the repository root run

```powershell
node scripts/setup-local.mjs
docker compose up -d --build
docker compose ps
```

[Owner](http://127.0.0.1:4174/?portal=admin) · [Member](http://127.0.0.1:4174/?portal=member)

This installation uses live Brevo delivery. Set APP_URL to your deployed HTTPS origin before inviting remote members. Only the host computer can open loopback links. Check Notifications → Delivery history for provider acceptance or failure. The optional testing profile runs [Mailpit](http://127.0.0.1:8026).

Use the exact origin shown. Ports 4173 and 8025 on the host belong to the previous setup. The Docker project is muscle-factory. The named gym_postgres volume survives container replacement. Use docker compose stop and docker compose start. Removing volumes destroys data.

For a fresh database with live email, set ADMIN_EMAIL to a real address before first startup. Reserved test addresses cannot receive real reset links. On a fresh database the owner receives a setup link at ADMIN_EMAIL (local default shivam@example.com). For a new link use Forgot password. On this existing test installation the two verified accounts are in the ignored .env.local file. Those values are a local reference only. Password changes in the UI do not update the file.

Create or enable a plan before adding members. Members receive a one-use setup link and temporary password. After choosing a new password, sign in again. In Members, clear filters or refresh to see other sessions' changes. Review imported plans before enabling them. Go to Settings at the gym to configure location, then generate and print the QR.

For local source checks use npm ci and npm run build. For testing see TEST_REPORT.md. For hosting see ENVIRONMENT_SETUP.md, SECURITY.md and DEPLOYMENT.md.
