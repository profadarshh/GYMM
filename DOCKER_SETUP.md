# Docker Desktop

See [startup and access](README.md). All three services belong to muscle-factory. The app and inbox bind to loopback. PostgreSQL and SMTP are private to the Docker network. Do not use this Compose configuration for public hosting.

To troubleshoot, run docker compose ps and docker compose logs --tail 50 app. Check http://127.0.0.1:4174/api/health for database connectivity. Never share the expanded Compose config or .env contents.
