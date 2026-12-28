# Muscle Factory audit

| Severity | Finding | Action |
|---|---|---|
| Critical | Prototype credentials and browser-local state were unsuitable for real access | Server sessions, hashed passwords, owner and member authorization, persistent PostgreSQL records |
| High | Temporary password could lead to ambiguous activation and status changes | Single-use setup, mandatory password change and session invalidation, pending status regression test |
| High | Duplicate check-ins, QR reuse after rotation and location checks required server enforcement | Unique daily record, current QR check, location validation and audited manual actions |
| High | Multiple local instances made roster results misleading | Documented one Compose origin, imported 20 members and two visits, verified persistence after replacement |
| Medium | Search rerendering disrupted input | Only the results region changes during typing, with a 150 ms debounce |
| Medium | Same-tab password links, stale feedback and local favicon HTTPS redirect | Hash navigation handling, feedback clearing and development-only CSP adjustment |
| Medium | Narrow layouts and dense tables | Responsive roster, collapsible navigation, member bottom bar, light and dark modes |

Legacy accounts were imported without old password hashes. Use Forgot password for active accounts and resend invitations for pending ones. Legacy plan terms need review. The local QA Monthly plan, Kavya Sharma and the earlier mock records are intentional test data.

## Remaining work before production

Verify live provider configuration, physical devices, exact gym location, plan terms, backups and hosting. Date-filtered attendance uses PostgreSQL. Membership status reports use the latest membership against the selected end date and do not reconstruct historical account status. The roster and history are loaded in memory per session. Benchmark realistic volumes before scaling. Read TEST_REPORT.md and SECURITY.md for coverage and limitations.
