# Configuration

Local Compose injects APP_URL, HOST, DATABASE_URL and MAILPIT_HOST. The local .env contains the PostgreSQL password. The setup helper creates it only if missing. Keep existing volumes paired with their original secrets. Set EMAIL_TRANSPORT=brevo for live transactional delivery. The app never falls back to the test inbox on errors. APP_URL controls both the allowed browser origin and every setup link. For remote access, first deploy behind HTTPS, then configure the public origin without a trailing slash. Reissue old invitations after changing origins. For isolated tests only, set EMAIL_TRANSPORT=mailpit and run docker compose --profile testing up -d. Anyone with access to the test inbox can read its setup links.

## Live service

Inject the keys from .env.production.example through the host's secret store. The Node process reads process.env. It does not automatically read environment files.

- NODE_ENV must be production. APP_URL must be the exact HTTPS origin with no trailing slash. HOST and PORT must match the private application listener.
- DATABASE_URL must point to a separate PostgreSQL database. Use certificate verification and a dedicated database account. The startup migration needs schema privileges. ADMIN_EMAIL is the verified owner address used on first startup. ADMIN_NAME sets the initial owner display name; the Gym Owner configures the gym name in Gym Settings after first sign-in.
- BREVO_API_KEY and a verified SENDER_EMAIL are required for live setup, reset and transactional mail. SENDER_NAME defaults to the gym name. REPLY_TO is optional.
- Copy apiKey, authDomain, projectId, storageBucket, messagingSenderId and appId from the Firebase web app into the matching FIREBASE_ fields. Copy the web push public key into VAPID_PUBLIC. The older FIREBASE_WEB JSON format is supported as a fallback.
- Save the Firebase Admin SDK service account JSON from the same project as C:\GYM\secrets\firebase-admin.json for local Docker. The secrets folder is mounted read-only. For production use application default credentials or a private read-only mount and set GOOGLE_APPLICATION_CREDENTIALS to the file path. Never paste the JSON into browser fields.
- PUSH_ENABLED=false disables push. Set true only to enable real Firebase sends. Run docker compose up -d app after editing .env. Enable push in the member profile and allow notifications.
- Set the actual contact email, address, latitude, longitude, radius, accuracy limit and reminder offsets in Settings. The gym location has not been inferred from a similarly named business.

Never commit secrets, .env.local, session data, mail, backups or service credentials. Rotate anything exposed. No paid subscription is required for local tests. Check provider quotas before launch.
