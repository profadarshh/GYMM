import { Router, raw } from 'express'
import { popup, managePopup, authorizeUpload } from './controllers/popup.mjs'
import { status, notifications, state, publicConfig } from './controllers/dashboard.mjs'
import { poster } from './controllers/qr.mjs'
import { signIn } from './controllers/auth.mjs'
import { action } from './controllers/actions.mjs'
import { details } from './controllers/dashboard.mjs'
import { avatar } from './controllers/avatar.mjs'
import { report } from './controllers/export.mjs'

import { apiAccess, bucketLimit } from './middleware/access.mjs'
const api = Router()
api.use(bucketLimit({ capacity: 300, refillPerSecond: 5, name: 'api' }), apiAccess)
api.get('/health', status)
api.get('/popup', popup)
api.post('/popup-upload', authorizeUpload, raw({type:'application/octet-stream', limit:'5mb', inflate:false}), managePopup)
api.post('/popup', managePopup)
api.get('/public-config', publicConfig)
api.get('/avatar/:id', avatar)
api.get('/notifications', notifications)
api.get('/state', state)
api.get(['/staff','/business','/attention','/directory','/renewals','/visits','/billing','/insights'],details)
api.get('/qr/:format', poster)

api.get('/export/:format', report)
api.post(
  '/auth/:op',
  bucketLimit({ capacity: 12, refillPerSecond: 0.2, name: 'auth' }),
  signIn,
)
api.post('/:op', action)
api.use((req, res) => res.sendStatus(404))
export default api
