# Release runbook

1. Provision a separate empty production database and tested encrypted backups. Keep development records, legacy tables, test users and Mailpit out of production.
2. Build the Dockerfile and run one app replica with production variables from ENVIRONMENT_SETUP.md. Use a TLS reverse proxy on a dedicated origin. Keep the database private, restrict direct access to the app, enforce per-client limits at the edge and test forwarded origin handling. The process also runs the delivery worker.
3. Back up before upgrades. Startup runs the SQL migrations under a transaction and advisory lock. Check the health endpoint, logs, record counts and credentials after startup. Initial owner creation runs once. Use the emailed reset link within 30 minutes, then test sign-in. Configure contact, plans, location and reminder days.
4. Generate the QR and download the A4 poster. Verify on physical phones at reception and beyond the configured boundary. Replacing a code invalidates existing posters. Test one real provider delivery with permission before inviting members.
5. Monitor delivery statuses and database size. Review failed sends before retrying. Keep the previous image for rollback and test restoration on a separate instance.

## Backup and restore

Use PostgreSQL tools with credentials supplied by a secret store. Run pg_dump -Fc -f gym.dump against the source database and pg_restore --exit-on-error --no-owner -d gym_restore gym.dump against a new empty database. Encrypt and restrict the archive. Compare counts and test login and attendance with outbound delivery isolated. Stop writes before switching databases. Never restore over the live database during a rehearsal.
