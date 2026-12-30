# Security controls and limits

Passwords use salted scrypt. Session tokens are random, stored as digests, and sent in HTTP-only SameSite cookies with Secure in production. Normal sessions last eight hours and remembered sessions last 30 days. Password changes and status changes cancel sessions. Setup links expire, are stored as digests in the token table and are invalidated on completion or reissue. Temporary sign-in confers no dashboard session.

Production API rate limiting uses the shared Redis-compatible `REDIS_URL`; if Redis is unavailable, protected requests fail closed rather than silently reverting to process-local limits. The production script policy no longer permits `unsafe-inline`; the remaining inline style exception is retained for the reference UI and should be removed when that stylesheet is fully externalized.

Server checks enforce role, account status, origin, JSON content, membership dates, QR validity, GPS freshness, accuracy and radius. A database constraint prevents multiple check-ins per gym date. Manual attendance and corrections require reasons. Member responses exclude private notes. Queries use parameters. Helmet and request limits are enabled.

## Operational risks

- An invitation carries both temporary password and link in the same inbox. This is single-channel verification. Protect mail and database access. Queued and failed deliveries can contain the full message until sent or cancelled. Restrict backups, Mailpit, Playwright files and local test credentials. The active QR payload is retained for printing.
- Browser coordinates and camera sources can be simulated. A permanent QR can be photographed. These controls cannot prove physical presence. Monitor anomalies, rotate exposed codes and review manual overrides.
- Run behind HTTPS. Review reverse proxy limits because process-local throttling can group clients behind one proxy. No independent security review or load certification has been performed. Keep dependencies patched.
- Legacy local records were preserved for recovery. Never migrate the old mock credentials or database into live service.
