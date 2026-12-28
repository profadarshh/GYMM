import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { status, notifications, state } from './controllers/dashboard.mjs'
import { poster } from './controllers/qr.mjs'
import { signIn } from './controllers/auth.mjs'
import { action } from './controllers/actions.mjs'
import { apiAccess } from './middleware/access.mjs'
const api = Router()
api.use(rateLimit({ limit: 300, windowMs: 60000 }), apiAccess)
api.get('/health', status)
api.get('/notifications', notifications)
api.get('/state', state)
api.get('/qr/:format', poster)
api.post('/auth/:op', rateLimit({ limit: 20, windowMs: 60000 }), signIn)
api.post('/:op', action)
api.use((req, res) => res.sendStatus(404))
export default api
