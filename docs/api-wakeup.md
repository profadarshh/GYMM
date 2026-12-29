# API wake-up

The workflow calls the public Render health endpoint every ten minutes, including when started manually from GitHub Actions.

Ten-minute scheduling can consume roughly 4,320 runner minutes per 30 days if each run uses its full timeout. GitHub can delay scheduled jobs, and the workflow cannot guarantee an always-awake backend. Render's 750 free instance hours are shared across services.

An external HTTP monitor can instead call `https://apii.algions.com/healthz` every ten minutes if you already have a suitable free monitor. No database credentials are needed. A timer inside the sleeping backend cannot wake itself.
