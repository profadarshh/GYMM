# Muscle Factory

[![Deploy backend to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/profadarshh/GYMM)

Use [the Render Blueprint checklist](DEPLOYMENT.md#render-blueprint-checklist) before deploying. The button creates the API only. Supabase and Vercel are configured separately.

## Owner workflows

- **Members** supports server-side search, filters and batches of 50. New registrations and renewals with a positive plan price create one invoice due on the day of issue. Older memberships, free plans, assignments and extensions do not generate invoices.
- **Billing** records payments already received. It does not debit customers. Open an invoice to record partial payments or print receipts. An unpaid invoice can be voided without cancelling the membership.
- **Attendance** allows re-entry after checkout. Owners can check out visits from Attendance or Insights. Enable **Settings → Gym settings → Member checkout** to let members check themselves out on Home or in visit details. The default is admin only. An open check-in counts toward occupancy for that gym day only. The background worker closes missed checkouts from the previous day at midnight India time and excludes estimated durations from the average.
- **Reports → Renewals** lists completed renewal events. **Expirations** uses current expiry dates.
- **Insights → Needs attention** shows up to 100 follow-ups. Enable reminders to send optional in-app inbox notices. The hourly worker checks for 7 and 15 days of inactivity on a current plan and overdue balances. It respects the member alert preference and sends at most one of these notices per day. Existing expiry notifications have a separate schedule.
- **Insights → Staff access** lets owners select an existing active account. Reception permits scanning other members’ QR codes. Reporting permits viewing aggregate metrics including payment totals. Staff sign in as members and open the relevant page from the sidebar or **More**. To revoke both permissions, set both to **No access** and select **Remove access**. Staff should refresh after a permission change.

Deploy the API with migration 019 before the new frontend. Backend startup applies migrations automatically. No new environment variables are needed. If rolling back, retain the session-aware attendance writer because earlier versions expect one attendance row per member per day.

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

## Staff management

Owners open **Staff management** from the sidebar or **More** on mobile. Select **Add staff**, enter a name, a unique email and a phone number, and assign Reception, Reporting or both. The invitation email includes a 24-hour activation link and a temporary password. Staff set their own password and sign in using **Staff** or `/staff`. No membership, invoice or personal check-in is created.

Reception can scan member QR codes and confirm the member photo. Reporting can view aggregate attendance and payment totals. Neither permission grants member administration or billing access. Changing a standalone employee’s permissions ends their current session. **Disable login** revokes access and outstanding invitations. Select a disabled employee and assign permissions to send a fresh invitation.

Existing members can still use **Link existing member** and sign in through **Member**. Removing their extra permissions leaves their membership intact.

Deploy the backend with migration `020_staff_accounts.sql` before using the new portal. Invitations use the existing email configuration.
