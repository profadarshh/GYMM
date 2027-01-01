# Opening advertisement

Open **Owner dashboard → Manage popup**. Choose one of three slots. Drafts, inactive and live ads all use a slot. Deleting one frees its slot. Visitors can browse live ads together in one dialog. Choose a static JPEG, PNG or WebP up to 5 MiB, with sides between 32 and 8192 pixels and at most 24 million pixels. Save the draft, review the stored preview, then publish. Only use artwork intended for public viewing, including before login.

Saving a replacement retires the existing image immediately. Publish makes the draft active. Deactivate keeps the image private for later activation. Republish issues a new publication ID. Dismissals are scoped to the set of live publication IDs and the current tab's session storage. A refresh can show a newly published version. Ordinary navigation does not check for updates. Storage-disabled browsers may repeat the prompt after a reload.

Deploy the backend first. Startup runs migrations 016 and 019 on the existing advertisements table. Set APP_URL to the exact browser origin on both services. Use the existing BACKEND_API_URL and shared INTERNAL_API_SECRET configuration. With R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY present, the backend uses private R2 objects under advertisements/. Otherwise it stores normalized WebP data in PostgreSQL. Never make the bucket public. Monitor server logs for cleanup failures after replacement or deletion. The opening screen allows access on retrieval or decoding failure after at most six seconds of ad loading.

GET /api/popup returns active metadata. Supply image=<publication> for WebP bytes. Adding preview=1 requires an owner session and also permits draft retrieval by ID. POST /api/popup-upload accepts application/octet-stream with X-Popup-Id set to the current ID or none and X-Popup-Slot set to 1, 2 or 3. POST /api/popup takes JSON with slot, id and action (publish, activate, deactivate, delete). The management UI uses same-origin session cookies. Audit events contain metadata only.

## Integration test

Use a disposable PostgreSQL instance with database URL postgresql://popupqa@127.0.0.1:55473/slotsqa and an empty gym. The suite modifies and deletes the popup, seeds a test member and creates short-lived sessions. Keep staging credentials out of this environment.

Set DATABASE_URL as above and APP_URL=http://127.0.0.1:3108, ADMIN_EMAIL=owner@example.test, BACKEND_API_URL=http://127.0.0.1:4188. Run `node frontend/scripts/extract-reference.mjs`. Start `node backend/server.mjs` with PORT=4188 and development defaults. In another terminal run `npm --prefix frontend run dev -- -H 127.0.0.1 -p 3108`. With the same DATABASE_URL, PLAYWRIGHT_BASE_URL=http://127.0.0.1:3108 and GYM_POPUP_QA=1 run:

    npm run test:e2e -- --project=chromium-desktop --project=firefox-desktop --project=webkit-desktop

Each engine creates additional mobile, tablet and desktop contexts. For live R2 verification use a dedicated test bucket and compare the served bytes to the stored object instead of the suite's PostgreSQL data URL assertion.
