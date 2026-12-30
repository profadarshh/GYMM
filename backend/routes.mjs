import { Router } from 'express'
import { status, notifications, state, publicConfig } from './controllers/dashboard.mjs'
import { poster } from './controllers/qr.mjs'
import { signIn } from './controllers/auth.mjs'
import { action } from './controllers/actions.mjs'
import { avatar } from './controllers/avatar.mjs'
import { apiAccess, bucketLimit } from './middleware/access.mjs'
const api = Router()
api.use(bucketLimit({ capacity: 300, refillPerSecond: 5 }), apiAccess)
api.get('/health', status)
api.get('/public-config', publicConfig)
api.get('/avatar/:id', avatar)
api.get('/notifications', notifications)
api.get('/state', state)
api.get('/qr/:format', poster)
api.post(
  '/auth/:op',
  bucketLimit({ capacity: 12, refillPerSecond: 0.2 }),
  signIn,
)
api.post('/:op', action)
api.use((req, res) => res.sendStatus(404))
export default api
