# Verification on 28 Dec 2026

## Repeatable checks

Run docker compose exec -T -e GYM_TEST_DB=local app npm test after building. This runs three Node tests including one integration suite against a new randomly named database on the local Compose server. It drops only that test database. Without GYM_TEST_DB=local the integration suite skips.

Use a separate test stack with EMAIL_TRANSPORT=mailpit and the testing profile for this browser test. To rerun browser onboarding, open playwright-cli -s=gymqa open http://127.0.0.1:4174/?portal=admin, sign into the local owner account in that browser session, then run playwright-cli -s=gymqa run-code --filename=tests/browser.js. This creates a persistent test member and enables QA Monthly if absent. Use only with local test data. The script reads Mailpit and captures local screenshots. Close that browser session after testing.

## Results

- Build succeeded. Three Node tests passed with zero failures or skips on Docker. Covered salted password validation, safe serialization, ownership, origin rejection, setup replay, private notes, restrictions, plan changes, leap-year and end-of-month expiry, renewal, extension, QR formats, stale and inaccurate GPS, distance, expired membership, duplicate attendance, manual entry and audit, corrections, suspension, reactivation, password change and logout.
- Chromium onboarding passed. Added Kavya Sharma, received the invitation in Mailpit, confirmed no session before setup, checked mismatched confirmation and visibility controls, changed password, rejected the temporary password and logged in. Verified a single search result for MF-80A3DCCF after container replacement. Verified both final local passwords.
- Search passed slow and rapid typing, focus and caret assertions, 20 characters, phone, email, backspace, editing, clipboard paste and clearing. The test was adjusted to restore the actual first character when testing a different email prefix.
- Separate browser test database passed generated QR decoding with a simulated camera and GPS, duplicate rejection and camera denial. Same-tab setup was fixed and retested. Tested CSV and XLSX downloads and Chromium print-to-PDF generation. PDF reports use the print dialog. QR posters have a direct PDF download.
- Checked member pages at 320, 375, 430, 768, 1024 and 1440 pixels and admin pages at 320, 390, 768, 1024 and 1440 pixels. Inspected rendered owner roster, mobile member home and dark mobile owner dashboard. Layout automation checked horizontal overflow and member dialog width.

## Not verified

Real Brevo delivery, Firebase background and foreground delivery, physical Android and iOS installation, real camera focus and GPS permission recovery, long-running reminder schedules, every export filter combination, production backups, load and penetration testing remain unverified. Local captured messages do not prove external delivery. No live mail was sent.
