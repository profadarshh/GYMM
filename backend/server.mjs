import express from 'express'
import { createServer } from 'node:https'
import { readFileSync } from 'node:fs'
import helmet from 'helmet'
import { fileURLToPath } from 'node:url'
import next from 'next'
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
app.use(checkHost)
app.use(
  helmet({
    strictTransportSecurity: prod ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        ...(!prod ? { 'upgrade-insecure-requests': null } : {}),
        'connect-src': ["'self'", 'https://*.googleapis.com', 'https://challenges.cloudflare.com'],
        'script-src': ["'self'", "'unsafe-inline'", 'https://challenges.cloudflare.com', ...(!prod ? ["'unsafe-eval'"] : [])],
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
    res.sendStatus(rows.length ? 200 : 503)
  } catch {
    res.sendStatus(503)
  }
})
app.use('/api', api)
app.get('/manifest.webmanifest', async (req, res) => {
  const [{ name, brand_color }] = await query('select name,brand_color from gym_settings')
  res
    .type('application/manifest+json')
    .send(
      JSON.stringify({
        name,
        short_name: name,
        start_url: '/?portal=member',
        display: 'standalone',
        id: '/?portal=member',
        scope: '/',
        orientation: 'portrait-primary',
        prefer_related_applications: false,
        categories: ['fitness', 'lifestyle'],
        theme_color: brand_color || '#C5F529',
        background_color: '#f3f6f4',
        icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      }),
    )
})
app.get('/icon.svg', (req, res) =>
  res
    .type('svg')
    .send(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#086347"/><path stroke="white" stroke-width="9" fill="none" d="M20 39V20H39M61 20H80V39M80 61V80H61M39 80H20V61M30 50H70"/></svg>',
    ),
)
app.get('/favicon.ico', (req, res) => res.redirect('/icon.svg'))
const nextApp = next({ dev: !prod, dir: fileURLToPath(new URL('../', import.meta.url)) })
await nextApp.prepare()
const nextHandler = nextApp.getRequestHandler()
app.use((req, res, nextMiddleware) => {
  Promise.resolve(nextHandler(req, res)).catch(nextMiddleware)
})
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
