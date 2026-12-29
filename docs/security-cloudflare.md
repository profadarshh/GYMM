# Production security checklist

The API already uses parameterized PostgreSQL queries, strict JSON limits, Helmet headers, same-origin JSON writes, secure HttpOnly sessions, QR payload validation, and layered rate limits. Password-reset requests are additionally limited to two requests per email in a rolling 24-hour window in the database.

Put the custom domains behind Cloudflare (orange cloud), then add these rules:

1. SSL/TLS mode: **Full (strict)**; enable Always Use HTTPS.
2. WAF managed rules: enable the Cloudflare Managed Ruleset.
3. Rate limiting: `/api/auth/*` at 10 requests/minute per IP, and `/api/*` at 300 requests/minute per IP. Use a challenge or block action.
4. Bot Fight Mode: enable it for the API hostname.
5. Cache: do not cache `/api/*`, `/healthz`, sessions, or notification responses.
6. Keep Render origin access restricted to Cloudflare if the Render plan and network setup support origin locking.

Cloudflare absorbs volumetric traffic; the application limiter remains necessary for authenticated abuse and per-account reset limits.
