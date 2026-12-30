import express from 'express'
import { createServer } from 'node:https'
import { readFileSync } from 'node:fs'
import helmet from 'helmet'
import { prod, env, lan } from './config.mjs'
import { query } from './database.mjs'
import { migrate } from './migrate.mjs'
import { tick } from './services/delivery.mjs'
import { checkHost, errors } from './middleware/access.mjs'
import api from './routes.mjs'
const r2Origin = env.R2_PUBLIC_URL ? new URL(env.R2_PUBLIC_URL).origin : null
await migrate()
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', prod ? 1 : false)
app.use(checkHost)
app.use(
  helmet({
    strictTransportSecurity: prod ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        ...(!prod ? { 'upgrade-insecure-requests': null } : {}),
        'connect-src': ["'self'", 'https://*.googleapis.com', 'https://challenges.cloudflare.com'],
        'script-src': ["'self'", 'https://challenges.cloudflare.com', ...(!prod ? ["'unsafe-eval'"] : [])],
        'worker-src': ["'self'", 'blob:'],
        'frame-src': ["'self'", 'https://www.openstreetmap.org', 'https://challenges.cloudflare.com'],
        'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org', ...(r2Origin ? [r2Origin] : [])],
      },
    },
  }),
    express.json({ limit: '192kb', strict: true }),
)
// Keep platform readiness probes independent of per-client API limits.
app.get('/healthz', async (_req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    const rows = await query('select 1 from gym_settings limit 1')
    if (!rows.length) return res.status(503).json({ status: 'unready' })
    res.json({ status: 'ok' })
  } catch {
    res.status(503).json({ status: 'unready' })
  }
})
app.use('/api', api)
app.use((_req, res) => res.status(404).json({ code: 'NOT_FOUND', error: 'Not found' }))
app.use(errors)
app.listen(env.PORT || 4173, env.HOST || '127.0.0.1')
if (lan)
  createServer(
    {
      key: readFileSync('/run/gym-tls/server.key'),
      cert: readFileSync('/run/gym-tls/server.pem'),
      minVersion: 'TLSv1.2',
    },
    app,
  ).listen(4444, '0.0.0.0')
tick()
setInterval(tick, 10000)
